// Host half of dsh-shield: a synchronous tool guard, output masking on
// tools/post-execute, persistent settings and the /api/dsh-shield endpoints.
import {
  ConfigError,
  PLUGIN_ID,
  VERSION,
  blockLogEntry,
  createGuard,
  createPostExecuteHandler,
  maskLogEntry,
} from './lib/core.js'
import { ShieldStore } from './lib/store.js'
import { resolveDataDir } from './lib/store.js'

export { PLUGIN_ID, VERSION, resolveDataDir }
export const API_PREFIX = '/api/dsh-shield'
export const inject = ['webServer', 'tools']

const BODY_LIMIT = 65_536

class HttpError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  })
  res.end(body)
}

function readJson(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let done = false
    const fail = (status, code, message) => {
      if (done) return
      done = true
      reject(new HttpError(status, code, message))
    }
    const headers = req && req.headers ? req.headers : {}
    const declared = Number(headers['content-length'] || 0)
    if (Number.isFinite(declared) && declared > limit) {
      let settled = false
      const tooLarge = () => {
        if (settled) return
        settled = true
        fail(413, 'too-large', 'Слишком большой запрос.')
      }
      req.on('data', () => {})
      req.on('end', tooLarge)
      req.on('error', tooLarge)
      req.on('aborted', tooLarge)
      try { req.resume() } catch { tooLarge() }
      return
    }
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      if (done) return
      total += chunk.length
      if (total > limit) {
        fail(413, 'too-large', 'Слишком большой запрос.')
        try { req.resume() } catch {}
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (done) return
      done = true
      try {
        if (total === 0) { resolve({}); return }
        let text = Buffer.concat(chunks).toString('utf8')
        if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
        let parsed
        try { parsed = JSON.parse(text) } catch { reject(new HttpError(400, 'bad-json', 'Некорректный JSON.')); return }
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new HttpError(400, 'bad-request', 'Ожидается JSON-объект.'))
          return
        }
        resolve(parsed)
      } catch (error) {
        reject(error instanceof HttpError ? error : new HttpError(400, 'bad-request', 'Некорректный запрос.'))
      }
    })
    req.on('error', () => fail(400, 'bad-request', 'Не удалось прочитать запрос.'))
    req.on('aborted', () => fail(400, 'bad-request', 'Запрос прерван.'))
  })
}

export function createShieldApiHandler(store, logger) {
  const knownRoutes = new Set(['/state', '/config', '/log/clear'])
  return async function dshShieldApi(req, res) {
    try {
      let url
      try { url = new URL(req && req.url ? req.url : '/', 'http://127.0.0.1') } catch {
        sendJson(res, 400, { ok: false, error: { code: 'bad-request', message: 'Некорректный адрес запроса.' } })
        return
      }
      const pathname = url.pathname || '/'
      if (!pathname.startsWith(API_PREFIX)) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'Маршрут не найден.' } })
        return
      }
      const route = pathname.slice(API_PREFIX.length).replace(/\/+$/, '') || '/'
      const method = String(req && req.method ? req.method : 'GET').toUpperCase()
      if (!knownRoutes.has(route)) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'Маршрут не найден.' } })
        return
      }
      if (method === 'GET' && route === '/state') {
        sendJson(res, 200, { ok: true, value: store.getState() })
        return
      }
      if (method === 'POST' && route === '/config') {
        const body = await readJson(req)
        try {
          store.updateConfig(body)
        } catch (error) {
          if (error instanceof ConfigError || (error && error.code === 'SHIELD_INVALID_CONFIG')) {
            sendJson(res, 400, { ok: false, error: { code: 'bad-config', message: error.message || 'Некорректные настройки.' } })
            return
          }
          throw error
        }
        sendJson(res, 200, { ok: true, value: store.getState() })
        return
      }
      if (method === 'POST' && route === '/log/clear') {
        await readJson(req)
        store.clearLog()
        sendJson(res, 200, { ok: true, value: store.getState() })
        return
      }
      sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'Метод не поддерживается.' } })
    } catch (error) {
      const status = error && Number.isInteger(error.status) ? error.status : 500
      if (status >= 500) {
        try { logger?.warn?.('dsh-shield: API request failed') } catch {}
      }
      if (!res.headersSent) {
        if (status === 400 || status === 413) {
          sendJson(res, status, { ok: false, error: { code: error.code || 'bad-request', message: error.message || 'Некорректный запрос.' } })
        } else {
          sendJson(res, 500, { ok: false, error: { code: 'internal', message: 'Внутренняя ошибка плагина «Щит».' } })
        }
      } else {
        try { res.end() } catch {}
      }
    }
  }
}

export function apply(ctx, config = {}) {
  const safeCtx = ctx && typeof ctx === 'object' ? ctx : {}
  const logger = safeCtx.logger || null
  let store
  try {
    store = new ShieldStore({ dataDir: resolveDataDir(config && typeof config === 'object' ? config : {}) })
  } catch {
    store = new ShieldStore({ dataDir: resolveDataDir({}) })
  }

  const getService = (name) => {
    try {
      if (typeof safeCtx.get === 'function') return safeCtx.get(name)
      return safeCtx[name]
    } catch {
      return undefined
    }
  }

  const resolveProjectCwd = (exec) => {
    try {
      let hostCwd = ''
      if (exec && exec.host && typeof exec.host.cwd === 'string') hostCwd = exec.host.cwd
      let sessionCwd = ''
      let session
      try {
        const agentId = exec && exec.agent ? exec.agent.id : undefined
        if (agentId) {
          const sessions = getService('sessions')
          if (sessions && typeof sessions.get === 'function') session = sessions.get(agentId)
        }
      } catch { session = undefined }
      const wd = getService('workingDirectory')
      if (session && wd && typeof wd.get === 'function') {
        try {
          const value = wd.get(session)
          if (typeof value === 'string') sessionCwd = value
        } catch {}
      }
      let defaultDir = ''
      if (wd && typeof wd.defaultDirectory === 'string') defaultDir = wd.defaultDirectory
      return hostCwd || sessionCwd || defaultDir || ''
    } catch {
      return ''
    }
  }

  const toolName = (exec) => {
    try { return exec && typeof exec.name === 'string' ? exec.name.slice(0, 80) : '' } catch { return '' }
  }
  const sessionId = (exec) => {
    try { return exec && exec.agent && typeof exec.agent.id === 'string' ? exec.agent.id.slice(0, 120) : '' } catch { return '' }
  }

  const guard = createGuard({
    getConfig: () => store.getConfig(),
    resolveCwd: resolveProjectCwd,
    onBlock: ({ exec, result }) => {
      store.addLog(blockLogEntry(result, { tool: toolName(exec), sessionId: sessionId(exec) }))
    },
  })

  const register = (fn, label) => {
    try {
      if (typeof safeCtx.effect === 'function') return safeCtx.effect(fn, label)
      return fn()
    } catch (error) {
      try { logger?.warn?.(`dsh-shield: ${label} registration failed`) } catch {}
      return undefined
    }
  }

  register(() => {
    const tools = getService('tools') || safeCtx.tools
    if (!tools || typeof tools.guard !== 'function') return undefined
    return tools.guard(guard)
  }, 'dsh-shield: tool guard')

  try {
    if (typeof safeCtx.on === 'function') {
      const postHandler = createPostExecuteHandler({
        getConfig: () => store.getConfig(),
        onMask: ({ exec, count, kinds }) => {
          store.addLog(maskLogEntry(count, kinds, { tool: toolName(exec), sessionId: sessionId(exec) }))
        },
      })
      safeCtx.on('tools/post-execute', postHandler)
    }
  } catch {
    try { logger?.warn?.('dsh-shield: output masking registration failed') } catch {}
  }

  register(() => {
    const webServer = (safeCtx && safeCtx.webServer) || getService('webServer')
    if (!webServer || typeof webServer.register !== 'function') return undefined
    return webServer.register({
      kind: 'prefix',
      path: API_PREFIX,
      handler: createShieldApiHandler(store, logger),
    })
  }, 'dsh-shield: HTTP API')

  return undefined
}
