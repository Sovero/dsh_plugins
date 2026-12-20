// Host half of dsh-camera-live. Registers:
//  - authenticated DSH HTTP endpoints used by the plugin panel;
//  - the `camera_live` model tool (status / look);
//  - the pairing listener used by the PC browser and smartphone capture page.
import { homedir } from 'node:os'
import { join } from 'node:path'
import z from '@deepseek-ai/schemastery'
import { CameraManager } from './camera-manager.js'
import { PairServer, lanAddresses } from './pair-server.js'
import { openExternal } from './open-browser.js'
import { sendJson, readJson } from './http-util.js'

export const inject = ['webServer', 'tools', 'agents', 'attachments']
export const API_PREFIX = '/camera-live-api'

export const Config = z.object({
  pairTtlMs: z.number().min(30_000).max(30 * 60_000).default(10 * 60_000)
    .description('Срок жизни ссылки/QR до подключения устройства, мс.'),
  connectionTtlMs: z.number().min(2_000).max(60_000).default(7_000)
    .description('Через сколько миллисекунд без кадров/heartbeat подключение считается потерянным.'),
  frameFreshMs: z.number().min(2_000).max(120_000).default(15_000)
    .description('Через сколько миллисекунд без нового кадра снимок считается устаревшим.'),
  maxFrameBytes: z.number().min(100_000).max(4_000_000).default(2_000_000)
    .description('Максимальный размер одного принятого кадра в байтах.'),
  minAutoIntervalSec: z.number().min(5).max(300).default(5)
    .description('Минимальный интервал автоанализа, секунд.'),
  maxAutoIntervalSec: z.number().min(5).max(3600).default(3600)
    .description('Максимальный интервал автоанализа, секунд.'),
  defaultAutoIntervalSec: z.number().min(5).max(3600).default(10)
    .description('Интервал автоанализа по умолчанию, секунд.'),
  publicHost: z.string().default('')
    .description('Необязательное имя/IP хоста для ссылки телефона вместо автоопределённого LAN-адреса.'),
})

function resolveDshHome() {
  return process.env.DSH_HOME && process.env.DSH_HOME.trim() !== '' ? process.env.DSH_HOME.trim() : join(homedir(), '.dsh')
}

function cameraStatusText(status, connected) {
  if (!connected) {
    return 'Камера не подключена к этой сессии. Пользователь может открыть панель «Камера» в поле ввода и нажать «Включить камеру ПК» или «Подключить телефон».'
  }
  const source = status.client?.mode === 'phone' ? 'смартфон' : 'камера ПК'
  const frame = status.frame
  if (!frame) return `Источник «${source}» подключён, но кадр ещё не получен.`
  const age = Math.max(0, Math.round((status.now - frame.at) / 1000))
  const fresh = frame.fresh ? 'свежий' : 'устарел'
  const auto = status.auto?.enabled ? `Автоанализ включён: каждые ${status.auto.intervalSec} с.` : 'Автоанализ выключен.'
  return `Источник: ${source}. Последний кадр №${frame.seq} (${frame.width}×${frame.height}), ${age} с назад, ${fresh}. ${auto}`
}

function buildTool(manager) {
  return {
    name: 'camera_live',
    description: [
      'Посмотреть в камеру, подключённую пользователем к этой сессии DSH (камера ПК или смартфон).',
      'Используй, когда пользователь просит «посмотри в камеру», «что сейчас видно», «проверь кадр» или ведёт наблюдение.',
      'Действие look возвращает модели настоящий свежий кадр как изображение; status — только состояние без изображения.',
      'Если кадр устарел или камера не подключена, скажи пользователю открыть панель «Камера» в поле ввода и включить источник.',
      'Не выдумывай содержимое кадра, пока не получил его через look. Видео целиком модели недоступно — только отдельные кадры.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['status', 'look'], description: 'status — состояние камеры без изображения; look — получить текущий свежий кадр.' },
        waitMs: { type: 'integer', minimum: 0, maximum: 30000, description: 'Только для look: сколько миллисекунд ждать новый кадр после последнего (0..30000). При 0 возвращается уже имеющийся свежий кадр.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          code: { type: 'string' },
          attachment: { type: 'object' },
          seq: { type: 'number' },
          capturedAt: { type: 'string' },
          width: { type: 'number' },
          height: { type: 'number' },
          ageMs: { type: 'number' },
        },
      },
      render(_args, value) {
        if (value && value.ok === true && value.attachment) {
          return [
            { type: 'text', text: `Кадр с камеры №${value.seq}, ${value.width}×${value.height}, снят ${new Date(value.capturedAt).toLocaleString('ru-RU')}.` },
            { type: 'image', attachment: value.attachment },
          ]
        }
        return [{ type: 'text', text: typeof value?.message === 'string' ? value.message : 'Камера недоступна.' }]
      },
    },
    presentCall(args) {
      return { card: 'generic', title: args?.action === 'look' ? 'Посмотреть в камеру' : 'Состояние камеры', kind: 'read' }
    },
    async execute(args, exec) {
      const sessionId = exec?.agent?.id
      const action = args?.action === 'look' ? 'look' : 'status'
      if (action === 'status') {
        if (!sessionId) return { ok: false, code: 'no-session', message: 'Нет активной сессии.' }
        const status = manager.publicStatus(sessionId)
        return { ok: true, message: cameraStatusText(status, status.client.connected) }
      }
      if (!sessionId) return { ok: false, code: 'no-session', message: 'Нет активной сессии.' }
      const result = await manager.getFrameForModel(sessionId, { waitMs: Number(args?.waitMs) || 0 })
      if (!result.ok) return { ok: false, code: result.error.code, message: result.error.message }
      return result.value
    },
  }
}

export function apply(ctx, config = {}) {
  const logger = ctx.logger || null
  const dshHome = resolveDshHome()
  const dataDir = join(dshHome, 'camera-live')
  const manager = new CameraManager({
    agents: ctx.agents,
    attachments: ctx.attachments,
    llm: ctx.get?.('llm'),
    logger,
    openBrowser: openExternal,
    resolveLan: lanAddresses,
    config,
  })
  const pairServer = new PairServer(manager, {
    dataDir,
    logger,
    resolveLan: lanAddresses,
    maxFrameBytes: manager.config.maxFrameBytes,
  })

  ctx.effect(() => {
    manager.startScheduler()
    return () => {
      manager.dispose()
      void pairServer.close().catch(() => {})
    }
  }, 'camera-live: services')

  ctx.effect(() => ctx.tools.register(buildTool(manager)), 'camera-live: camera_live tool')

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    handler: async (req, res) => {
      try {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        const route = url.pathname.slice(API_PREFIX.length) || '/'
        const method = req.method || 'GET'
        if (method === 'GET' && route === '/state') {
          const sessionId = url.searchParams.get('sessionId') || ''
          if (!sessionId) { sendJson(res, 400, { ok: false, error: { code: 'bad-session', message: 'Не указана сессия.' } }); return }
          sendJson(res, 200, { ok: true, value: manager.publicStatus(sessionId) })
          return
        }
        if (method === 'GET' && route === '/frame') {
          const sessionId = url.searchParams.get('sessionId') || ''
          const state = manager.states.get(sessionId)
          const frame = state?.frame
          if (!frame) { sendJson(res, 404, { ok: false, error: { code: 'no-frame', message: 'Кадр ещё не получен.' } }); return }
          const requestedSeq = Number(url.searchParams.get('seq') || 0)
          if (requestedSeq !== 0 && requestedSeq !== frame.seq) {
            sendJson(res, 409, { ok: false, error: { code: 'stale-frame', message: 'Кадр уже обновлён.' } })
            return
          }
          res.writeHead(200, {
            'Content-Type': frame.mediaType,
            'Content-Length': String(frame.data.length),
            'Cache-Control': 'no-store, max-age=0',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Seq': String(frame.seq),
            'X-Frame-At': String(frame.at),
          })
          res.end(frame.data)
          return
        }
        if (method === 'POST') {
          const body = await readJson(req, 65_536)
          const sessionId = String(body.sessionId || '')
          let result
          if (route === '/connect') {
            result = await manager.connect(sessionId, body.mode, {
              open: body.open === true,
              lang: body.lang,
              startServer: (mode) => pairServer.ensureStarted({ phone: mode === 'phone' }),
            })
          } else if (route === '/disconnect') {
            result = manager.disconnect(sessionId)
          } else if (route === '/send') {
            result = await manager.send(sessionId, { prompt: body.prompt })
          } else if (route === '/auto') {
            result = manager.setAuto(sessionId, { enabled: body.enabled === true, intervalSec: body.intervalSec, instruction: body.instruction })
          } else {
            sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'Маршрут не найден.' } })
            return
          }
          sendJson(res, 200, result)
          return
        }
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'Метод не поддерживается.' } })
      } catch (error) {
        const status = Number(error && error.status) || 500
        if (status >= 500) {
          try { logger?.warn?.(`camera-live: API request failed: ${error?.message || error}`) } catch {}
        }
        if (!res.headersSent) sendJson(res, status, { ok: false, error: { code: status === 413 ? 'too-large' : status === 400 ? 'bad-request' : 'internal', message: status === 400 ? 'Некорректный запрос.' : status === 413 ? 'Слишком большой запрос.' : 'Внутренняя ошибка плагина камеры.' } })
        else { try { res.end() } catch {} }
      }
    },
  }), 'camera-live: HTTP API')

  try { logger?.info?.('camera-live: плагин загружен; камера ожидает подключения из панели сессии') } catch {}
}

export { CameraManager, PairServer, buildTool }
