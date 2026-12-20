// Session-scoped camera relay: pairing tokens, the in-memory latest-frame
// buffer, durable image delivery into the session, and opt-in auto analysis.
import { randomBytes, randomUUID } from 'node:crypto'
import { makeQrRows } from './qr.js'

const DEFAULT_MANUAL_PROMPT = 'Посмотри на кадр с камеры и опиши, что на нём видно. Если есть важные детали или проблемы — назови их.'
const DEFAULT_AUTO_PROMPT = 'Кратко опиши, что видно на кадре. Сравни с предыдущими наблюдениями в истории, если они есть: выдели новые или изменившиеся детали. Если ничего значимого не изменилось, скажи об этом одной строкой.'

function clampNumber(value, min, max, fallback) {
  const num = Number(value)
  return Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : fallback
}

function errorFrom(error) {
  if (error && typeof error === 'object') {
    return { code: String(error.code || 'error'), message: String(error.message || error) }
  }
  return { code: 'error', message: String(error) }
}

function fail(code, message) {
  return { ok: false, error: { code, message } }
}

function extOf(mime) {
  if (mime === 'image/png') return 'png'
  if (mime === 'image/webp') return 'webp'
  if (mime === 'image/gif') return 'gif'
  return 'jpg'
}

export class CameraManager {
  constructor(options = {}) {
    this.agents = options.agents
    this.attachments = options.attachments || null
    this.llm = options.llm || null
    this.logger = options.logger || null
    this.openBrowser = typeof options.openBrowser === 'function' ? options.openBrowser : () => false
    this.resolveLan = typeof options.resolveLan === 'function' ? options.resolveLan : () => []
    this.config = {
      pairTtlMs: clampNumber(options.config?.pairTtlMs, 30_000, 30 * 60_000, 10 * 60_000),
      connectionTtlMs: clampNumber(options.config?.connectionTtlMs, 2_000, 60_000, 7_000),
      frameFreshMs: clampNumber(options.config?.frameFreshMs, 2_000, 120_000, 15_000),
      maxFrameBytes: clampNumber(options.config?.maxFrameBytes, 100_000, 4_000_000, 2_000_000),
      minAutoIntervalSec: clampNumber(options.config?.minAutoIntervalSec, 5, 300, 5),
      maxAutoIntervalSec: clampNumber(options.config?.maxAutoIntervalSec, 5, 3600, 3600),
      defaultAutoIntervalSec: clampNumber(options.config?.defaultAutoIntervalSec, 5, 3600, 10),
    }
    this.states = new Map()
    this.tokens = new Map()
    this.waiters = new Map()
    this.scheduler = null
    this.tickBusy = false
    this.disposed = false
    this.ports = null
    this.publicHost = typeof options.config?.publicHost === 'string' ? options.config.publicHost.trim() : ''
  }

  setPorts(ports) {
    this.ports = ports
  }

  log(level, message) {
    try { this.logger?.[level]?.(`camera-live: ${message}`) } catch {}
  }

  _newState(sessionId) {
    return {
      sessionId,
      epoch: 0,
      token: null,
      pair: null,
      client: null,
      frame: null,
      seq: 0,
      sending: false,
      lastSent: null,
      auto: {
        enabled: false,
        intervalSec: this.config.defaultAutoIntervalSec,
        instruction: '',
        status: 'idle',
        nextRunAt: null,
        lastRunAt: null,
        lastQueuedSeq: 0,
        lastError: null,
        busy: false,
        generation: 0,
      },
    }
  }

  _state(sessionId, create = false) {
    const id = String(sessionId || '').trim()
    if (!id) return undefined
    let state = this.states.get(id)
    if (!state && create) {
      state = this._newState(id)
      this.states.set(id, state)
    }
    return state
  }

  _invalidatePair(state) {
    if (state.token) this.tokens.delete(state.token)
    state.token = null
    state.pair = null
  }

  _disconnect(state) {
    state.client = null
    state.frame = null
    state.auto.enabled = false
    state.auto.status = 'idle'
    state.auto.nextRunAt = null
    state.auto.lastError = null
    state.auto.busy = false
    state.auto.lastQueuedSeq = 0
    state.auto.generation += 1
    this._invalidatePair(state)
    this._wakeWaiters(state.sessionId, null, true)
  }

  _lanAddress() {
    const addresses = this.resolveLan()
    if (this.publicHost) return this.publicHost
    return Array.isArray(addresses) && addresses.length > 0 ? addresses[0] : ''
  }

  _connected(state, now = Date.now()) {
    return Boolean(state.client && now - state.client.lastSeenAt <= this.config.connectionTtlMs)
  }

  _frameFresh(state, now = Date.now()) {
    return Boolean(state.frame && now - state.frame.at <= this.config.frameFreshMs)
  }

  publicStatus(sessionId) {
    const state = this._state(sessionId)
    const now = Date.now()
    if (!state) {
      return {
        sessionId: String(sessionId || ''), now,
        pair: null,
        client: { connected: false, connecting: false },
        frame: null, auto: null, lastSent: null, sending: false,
      }
    }
    if (state.pair && !state.pair.bound && state.pair.expiresAt <= now) {
      this._invalidatePair(state)
    }
    const connected = this._connected(state, now)
    const frame = state.frame
    const pair = state.pair ? {
      mode: state.pair.mode,
      url: state.pair.url,
      expiresAt: state.pair.expiresAt,
      qrRows: state.pair.qrRows || null,
      bound: state.pair.bound === true,
      expired: state.pair.bound !== true && state.pair.expiresAt <= now,
    } : null
    return {
      sessionId: state.sessionId,
      now,
      pair,
      client: {
        connected,
        connecting: Boolean(state.pair && !connected && (state.pair.bound || now < state.pair.expiresAt)),
        mode: state.client?.mode || state.pair?.mode || null,
        pairedAt: state.client?.pairedAt || null,
        lastSeenAt: state.client?.lastSeenAt || null,
        width: state.client?.width || null,
        height: state.client?.height || null,
      },
      frame: frame ? {
        seq: frame.seq,
        at: frame.at,
        width: frame.width,
        height: frame.height,
        bytes: frame.data.length,
        mediaType: frame.mediaType,
        fresh: now - frame.at <= this.config.frameFreshMs,
      } : null,
      auto: {
        enabled: state.auto.enabled,
        intervalSec: state.auto.intervalSec,
        instruction: state.auto.instruction,
        status: state.auto.status,
        nextRunAt: state.auto.nextRunAt,
        lastRunAt: state.auto.lastRunAt,
        lastError: state.auto.lastError,
      },
      lastSent: state.lastSent ? { ...state.lastSent } : null,
      sending: state.sending,
    }
  }

  async connect(sessionId, mode, { open = false, lang = '', startServer } = {}) {
    const id = String(sessionId || '').trim()
    if (!id) return fail('bad-session', 'Не указана сессия.')
    if (mode !== 'pc' && mode !== 'phone') return fail('bad-mode', 'Источник должен быть pc или phone.')
    if (typeof startServer !== 'function') return fail('no-server', 'Приём кадров не запущен.')
    const lanIp = this._lanAddress()
    if (mode === 'phone' && !lanIp) {
      return fail('no-lan', 'Не найден сетевой адрес компьютера в локальной сети. Подключите Wi-Fi/Ethernet или укажите publicHost в настройках плагина.')
    }
    let ports
    try {
      ports = await startServer(mode)
    } catch (error) {
      const info = errorFrom(error)
      this.log('warn', `не удалось запустить приём кадров: ${info.message}`)
      return fail('server-failed', `Не удалось запустить приём кадров: ${info.message}`)
    }
    if (!ports || !ports.httpPort || (mode === 'phone' && !ports.httpsPort)) return fail('server-failed', 'Приём кадров не запущен.')
    const state = this._state(id, true)
    // A new link replaces any previous pairing and clears an old preview.
    this._disconnect(state)
    state.epoch += 1
    const token = randomBytes(24).toString('base64url')
    const expiresAt = Date.now() + this.config.pairTtlMs
    const hostPart = mode === 'phone' ? (this.publicHost || lanIp) : '127.0.0.1'
    const port = mode === 'phone' ? ports.httpsPort : ports.httpPort
    const scheme = mode === 'phone' ? 'https' : 'http'
    const language = ['ru', 'en', 'zh'].includes(lang) ? lang : ''
    const url = `${scheme}://${hostPart}:${port}/pair${language ? `?lang=${language}` : ''}#${token}`
    const qr = mode === 'phone' ? makeQrRows(url) : null
    state.token = token
    state.pair = {
      mode,
      url,
      expiresAt,
      qrRows: qr ? qr.rows : null,
      qrSize: qr ? qr.size : 0,
      bound: false,
    }
    this.tokens.set(token, { sessionId: id, epoch: state.epoch, expiresAt })
    let opened = false
    if (open && mode === 'pc') opened = await this.openBrowser(url) === true
    return {
      ok: true,
      value: {
        sessionId: id,
        mode,
        url,
        expiresAt,
        opened,
        qrRows: state.pair.qrRows,
        qrSize: state.pair.qrSize,
        status: this.publicStatus(id),
      },
    }
  }

  disconnect(sessionId) {
    const state = this._state(sessionId)
    if (!state) return { ok: true, value: { disconnected: true } }
    this._disconnect(state)
    return { ok: true, value: { disconnected: true, status: this.publicStatus(sessionId) } }
  }

  _tokenSession(token) {
    const entry = this.tokens.get(String(token || ''))
    if (!entry) return null
    const state = this.states.get(entry.sessionId)
    if (!state || state.epoch !== entry.epoch || state.token !== token) return null
    return state
  }

  // Validate the per-device credential carried by capture requests. The
  // pairing link binds to the first device that uses it and cannot be taken
  // over by another tab later.
  authorizeCapture({ token, deviceId }) {
    const state = this._tokenSession(token)
    if (!state || !state.pair) return { ok: false, status: 410, error: 'pair-expired', message: 'Ссылка больше не действует.' }
    if (!state.client) return { ok: false, status: 409, error: 'not-paired', message: 'Сначала подключите камеру.' }
    if (state.client.deviceId !== String(deviceId || '').trim()) {
      return { ok: false, status: 409, error: 'device-mismatch', message: 'Ссылка уже используется другим устройством. Создайте новую ссылку в DSH.' }
    }
    return { ok: true, state }
  }

  // Called by the pairing listener (not the authenticated DSH API).
  acceptPair({ token, deviceId }) {
    const state = this._tokenSession(token)
    if (!state || !state.pair) return { ok: false, status: 410, error: 'pair-expired', message: 'Ссылка больше не действует.' }
    const now = Date.now()
    const device = String(deviceId || '').trim()
    if (!device) return { ok: false, status: 400, error: 'bad-device', message: 'Не указан идентификатор устройства.' }
    if (state.pair.bound && state.client && state.client.deviceId !== device) {
      return { ok: false, status: 409, error: 'device-mismatch', message: 'Ссылка уже используется другим устройством. Создайте новую ссылку в DSH.' }
    }
    if (!state.pair.bound && state.pair.expiresAt <= now) {
      this._invalidatePair(state)
      return { ok: false, status: 410, error: 'pair-expired', message: 'Ссылка больше не действует.' }
    }
    if (!state.client) {
      state.client = {
        deviceId: device,
        mode: state.pair.mode,
        pairedAt: now,
        lastSeenAt: now,
        width: null,
        height: null,
      }
    } else {
      state.client.lastSeenAt = now
    }
    state.pair.bound = true
    return { ok: true, value: { mode: state.pair.mode } }
  }

  acceptFrame({ token, deviceId, data, mediaType, width, height }) {
    const auth = this.authorizeCapture({ token, deviceId })
    if (!auth.ok) return auth
    const state = auth.state
    if (!Buffer.isBuffer(data) || data.length === 0) return { ok: false, status: 400, error: 'bad-image', message: 'Пустой кадр.' }
    if (data.length > this.config.maxFrameBytes) return { ok: false, status: 413, error: 'too-large', message: 'Кадр слишком большой.' }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mediaType)) return { ok: false, status: 415, error: 'bad-image', message: 'Поддерживаются только JPEG, PNG и WebP.' }
    const now = Date.now()
    const w = Number(width)
    const h = Number(height)
    const decoded = decodeDimensions(data, mediaType)
    if (!decoded.width || !decoded.height) {
      return { ok: false, status: 400, error: 'bad-image', message: 'Не удалось распознать изображение или его размеры.' }
    }
    if ((Number.isFinite(w) || Number.isFinite(h)) && (w !== decoded.width || h !== decoded.height)) {
      return { ok: false, status: 400, error: 'bad-image', message: 'Размеры кадра не совпадают с изображением.' }
    }
    const fw = decoded.width
    const fh = decoded.height
    if (![fw, fh].every((value) => Number.isFinite(value) && value >= 1 && value <= 8192)) {
      return { ok: false, status: 400, error: 'bad-image', message: 'Некорректный размер кадра.' }
    }
    state.seq += 1
    state.frame = {
      data: Buffer.from(data),
      mediaType,
      width: fw,
      height: fh,
      at: now,
      seq: state.seq,
    }
    state.client.lastSeenAt = now
    state.client.width = fw
    state.client.height = fh
    this._wakeWaiters(state.sessionId, state.frame, false)
    return { ok: true, value: { seq: state.seq, auto: state.auto.enabled } }
  }

  heartbeat({ token, deviceId }) {
    const auth = this.authorizeCapture({ token, deviceId })
    if (!auth.ok) return auth
    const state = auth.state
    state.client.lastSeenAt = Date.now()
    return { ok: true, value: { seq: state.seq, auto: state.auto.enabled } }
  }

  stopFromCapture({ token, deviceId }) {
    const state = this._tokenSession(token)
    if (!state) return { ok: true, value: { stopped: true } }
    if (state.client && state.client.deviceId !== String(deviceId || '').trim()) {
      return { ok: false, status: 409, error: 'device-mismatch', message: 'Кадр пришёл от другой вкладки.' }
    }
    this._disconnect(state)
    return { ok: true, value: { stopped: true } }
  }

  _wakeWaiters(sessionId, frame, cancelled = false) {
    const set = this.waiters.get(sessionId)
    if (!set) return
    for (const waiter of [...set]) {
      try { waiter(frame, cancelled) } catch {}
    }
  }

  _waitForFrame(sessionId, predicate, timeoutMs) {
    return new Promise((resolve) => {
      let set = this.waiters.get(sessionId)
      if (!set) { set = new Set(); this.waiters.set(sessionId, set) }
      let done = false
      const finish = (frame) => {
        if (done) return
        done = true
        clearTimeout(timer)
        set.delete(check)
        if (set.size === 0) this.waiters.delete(sessionId)
        resolve(frame)
      }
      const check = (frame, cancelled) => {
        if (cancelled) finish(null)
        else if (frame && predicate(frame)) finish(frame)
      }
      const timer = setTimeout(() => finish(null), Math.max(1, timeoutMs))
      timer.unref?.()
      set.add(check)
    })
  }

  _autoRunCurrent(state, runToken) {
    return Boolean(!this.disposed && state && state.auto.enabled && state.auto.generation === runToken && this.states.get(state.sessionId) === state)
  }

  async _checkVision(agent) {
    const unknown = () => fail('vision-unsupported', 'Не удалось подтвердить, что выбранная модель принимает изображения. Выберите мультимодальную модель и повторите.')
    if (!this.llm || typeof this.llm.resolveModelInfo !== 'function') return unknown()
    let selection
    try {
      selection = agent.model && typeof agent.model.current === 'function' ? agent.model.current() : undefined
    } catch {
      return unknown()
    }
    if (!selection) return unknown()
    try {
      const info = await this.llm.resolveModelInfo(selection.provider, selection.model)
      if (Array.isArray(info?.inputModalities) && info.inputModalities.includes('image')) return null
      const modelName = selection.model ? ` (${selection.model})` : ''
      return fail('vision-unsupported', `Выбранная модель${modelName} не принимает изображения. Смените модель на мультимодальную и повторите.`)
    } catch {
      return unknown()
    }
  }

  async _sendFrame(state, { prompt = '', mode = 'manual', runToken = null } = {}) {
    if (state.sending) return fail('busy', 'Предыдущий кадр ещё отправляется. Подождите секунду.')
    const now = Date.now()
    if (!state.frame) return fail('no-frame', 'Кадр ещё не получен. Включите камеру и подождите пару секунд.')
    if (now - state.frame.at > this.config.frameFreshMs) {
      return fail('stale-frame', 'Последний кадр устарел. Убедитесь, что камера включена и передаёт изображение.')
    }
    if (!this.agents || typeof this.agents.get !== 'function') return fail('no-agent', 'Агент сессии недоступен.')
    const agent = this.agents.get(state.sessionId)
    if (!agent) return fail('no-agent', 'Сессия ещё не готова или закрыта. Откройте активную сессию и повторите.')
    if (!this.attachments || typeof this.attachments.saveImage !== 'function') {
      return fail('no-attachments', 'Хранилище вложений DSH недоступно — кадр нельзя передать модели.')
    }
    state.sending = true
    try {
      const cancelled = () => this.disposed || this.states.get(state.sessionId) !== state || (mode === 'auto' && !this._autoRunCurrent(state, runToken))
      if (cancelled()) return fail('cancelled', 'Отправка отменена.')
      const unsupported = await this._checkVision(agent)
      if (unsupported) {
        state.auto.lastError = unsupported.error.message
        if (mode === 'auto') state.auto.status = 'error'
        return unsupported
      }
      if (cancelled()) return fail('cancelled', 'Отправка отменена.')
      if (!state.frame) return fail('no-frame', 'Кадр ещё не получен. Включите камеру и подождите пару секунд.')
      if (Date.now() - state.frame.at > this.config.frameFreshMs) {
        return fail('stale-frame', 'Последний кадр устарел. Убедитесь, что камера включена и передаёт изображение.')
      }
      const frame = state.frame
      const name = `camera-${new Date(frame.at).toISOString().replace(/[:.]/g, '-')}-${frame.seq}.${extOf(frame.mediaType)}`
      const attachment = await this.attachments.saveImage({ data: new Uint8Array(frame.data), mediaType: frame.mediaType, name })
      if (cancelled()) return fail('cancelled', 'Отправка отменена.')
      const custom = String(prompt || '').trim().slice(0, 2000)
      let text
      if (mode === 'auto') {
        text = `Онлайн-анализ кадра с камеры. ${custom || DEFAULT_AUTO_PROMPT}`
      } else {
        text = `Кадр с камеры. ${custom || DEFAULT_MANUAL_PROMPT}`
      }
      const message = {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }, { type: 'image', attachment }],
        source: { kind: 'user' },
      }
      if (typeof agent.followup !== 'function') return fail('no-agent', 'Сессия не принимает новые сообщения.')
      if (this.agents.get(state.sessionId) !== agent) return fail('no-agent', 'Сессия закрылась во время отправки кадра.')
      agent.followup(message)
      state.lastSent = { at: Date.now(), seq: frame.seq, messageId: message.id }
      state.auto.lastRunAt = Date.now()
      state.auto.lastError = null
      state.auto.lastQueuedSeq = frame.seq
      if (mode === 'auto') {
        state.auto.status = 'queued'
        state.auto.nextRunAt = Date.now() + state.auto.intervalSec * 1000
      }
      return { ok: true, value: { accepted: true, messageId: message.id, seq: frame.seq, attachmentId: attachment.attachmentId }, message: 'Кадр отправлен ассистенту.' }
    } catch (error) {
      const info = errorFrom(error)
      state.auto.lastError = info.message
      if (mode === 'auto') state.auto.status = 'error'
      this.log('warn', `не удалось отправить кадр в сессию: ${info.message}`)
      return fail('send-failed', `Не удалось отправить кадр: ${info.message}`)
    } finally {
      state.sending = false
    }
  }

  async send(sessionId, options = {}) {
    const state = this._state(sessionId)
    if (!state) return fail('no-frame', 'Камера ещё не запускалась. Нажмите «Включить камеру ПК» или «Подключить телефон».')
    return this._sendFrame(state, { prompt: options.prompt, mode: 'manual' })
  }

  setAuto(sessionId, { enabled = false, intervalSec, instruction } = {}) {
    const state = this._state(sessionId, true)
    state.auto.generation += 1
    if (enabled) {
      const interval = Math.round(clampNumber(intervalSec, this.config.minAutoIntervalSec, this.config.maxAutoIntervalSec, this.config.defaultAutoIntervalSec))
      state.auto.enabled = true
      state.auto.intervalSec = interval
      state.auto.instruction = String(instruction || '').trim().slice(0, 2000)
      state.auto.status = 'waiting'
      state.auto.nextRunAt = Date.now() + interval * 1000
      state.auto.lastError = null
      state.auto.busy = false
    } else {
      state.auto.enabled = false
      state.auto.status = 'idle'
      state.auto.nextRunAt = null
      state.auto.lastError = null
      state.auto.busy = false
    }
    return { ok: true, value: { auto: this.publicStatus(sessionId).auto } }
  }

  startScheduler() {
    if (this.scheduler) return this.scheduler
    this.scheduler = setInterval(() => { void this._tick() }, 1000)
    this.scheduler.unref?.()
    return this.scheduler
  }

  stopScheduler() {
    if (this.scheduler) clearInterval(this.scheduler)
    this.scheduler = null
  }

  async _tick() {
    if (this.tickBusy || this.disposed) return
    this.tickBusy = true
    try {
      const now = Date.now()
      for (const state of this.states.values()) {
        if (state.pair && !state.pair.bound && state.pair.expiresAt <= now) this._invalidatePair(state)
        if (!state.auto.enabled || state.auto.busy) continue
        if (state.auto.nextRunAt !== null && now < state.auto.nextRunAt) continue
        state.auto.busy = true
        void this._maybeAuto(state, state.auto.generation)
      }
    } finally {
      this.tickBusy = false
    }
  }

  async _maybeAuto(state, runToken = state.auto.generation) {
    try {
      if (!this._autoRunCurrent(state, runToken)) return
      const agent = this.agents && typeof this.agents.get === 'function' ? this.agents.get(state.sessionId) : undefined
      if (!agent) {
        state.auto.status = 'waiting'
        state.auto.nextRunAt = Date.now() + 3000
        return
      }
      if (typeof agent.whenIdle === 'function') await agent.whenIdle()
      if (!this._autoRunCurrent(state, runToken)) return
      const now = Date.now()
      if (!this._frameFresh(state, now)) {
        state.auto.status = 'waiting'
        state.auto.nextRunAt = now + Math.min(2000, state.auto.intervalSec * 1000)
        return
      }
      if (state.frame.seq === state.auto.lastQueuedSeq) {
        state.auto.status = 'waiting'
        state.auto.nextRunAt = now + Math.min(2000, state.auto.intervalSec * 1000)
        return
      }
      state.auto.status = 'analyzing'
      const result = await this._sendFrame(state, { prompt: state.auto.instruction, mode: 'auto', runToken })
      if (!result.ok && this._autoRunCurrent(state, runToken)) {
        state.auto.nextRunAt = Date.now() + Math.min(5000, state.auto.intervalSec * 1000)
      }
    } catch (error) {
      if (this._autoRunCurrent(state, runToken)) {
        state.auto.status = 'error'
        state.auto.lastError = errorFrom(error).message
        state.auto.nextRunAt = Date.now() + state.auto.intervalSec * 1000
      }
    } finally {
      if (state.auto.generation === runToken) state.auto.busy = false
    }
  }

  async getFrameForModel(sessionId, { waitMs = 0 } = {}) {
    const state = this._state(sessionId)
    if (!state) return fail('no-frame', 'Камера не подключена к этой сессии. Откройте панель «Камера» в поле ввода и включите источник.')
    if (!this.agents || typeof this.agents.get !== 'function') return fail('no-agent', 'Агент сессии недоступен.')
    const agent = this.agents.get(sessionId)
    if (!agent) return fail('no-agent', 'Сессия ещё не готова или закрыта. Откройте активную сессию и повторите.')
    const wait = clampNumber(waitMs, 0, 30_000, 0)
    let frame = state.frame
    if (wait > 0) {
      const baseline = frame ? frame.seq : 0
      const next = await this._waitForFrame(sessionId, (f) => f.seq > baseline && Date.now() - f.at <= this.config.frameFreshMs, wait)
      if (!next) return fail('timeout', wait > 0 ? `Новый кадр не поступил за ${Math.round(wait / 1000)} с. Убедитесь, что камера включена и не стоит на паузе.` : 'Кадр не получен.')
      frame = next
    }
    if (!frame) return fail('no-frame', 'Кадр ещё не получен. Включите камеру и подождите пару секунд.')
    if (Date.now() - frame.at > this.config.frameFreshMs) return fail('stale-frame', 'Последний кадр устарел. Проверьте, что камера передаёт изображение.')
    const unsupported = await this._checkVision(agent)
    if (unsupported) return unsupported
    if (this.states.get(sessionId) !== state || !state.frame) return fail('no-frame', 'Камера отключилась. Включите источник и повторите.')
    frame = state.frame
    if (Date.now() - frame.at > this.config.frameFreshMs) return fail('stale-frame', 'Последний кадр устарел. Проверьте, что камера передаёт изображение.')
    if (!this.attachments || typeof this.attachments.saveImage !== 'function') return fail('no-attachments', 'Хранилище вложений недоступно.')
    try {
      const attachment = await this.attachments.saveImage({
        data: new Uint8Array(frame.data),
        mediaType: frame.mediaType,
        name: `camera-look-${frame.seq}.${extOf(frame.mediaType)}`,
      })
      if (this.states.get(sessionId) !== state || !state.frame) {
        return fail('no-frame', 'Камера отключилась во время сохранения кадра. Включите источник и повторите.')
      }
      return {
        ok: true,
        value: {
          ok: true,
          attachment,
          seq: frame.seq,
          capturedAt: new Date(frame.at).toISOString(),
          width: frame.width,
          height: frame.height,
          ageMs: Date.now() - frame.at,
        },
      }
    } catch (error) {
      return fail('send-failed', `Не удалось сохранить кадр: ${errorFrom(error).message}`)
    }
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stopScheduler()
    for (const state of this.states.values()) {
      state.auto.enabled = false
      state.auto.status = 'idle'
      state.auto.generation += 1
      state.auto.busy = false
      this._wakeWaiters(state.sessionId, null, true)
    }
    this.tokens.clear()
    this.states.clear()
    this.waiters.clear()
    this.tickBusy = false
  }
}

// Minimal image header reader: guarantees the upload is the declared raster
// and determines its true dimensions before it is shown as the current frame.
export function decodeDimensions(data, mediaType) {
  try {
    if (mediaType === 'image/png') {
      if (data.length < 24 || data[0] !== 0x89 || data[1] !== 0x50 || data[2] !== 0x4e || data[3] !== 0x47) return {}
      return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) }
    }
    if (mediaType === 'image/jpeg') {
      if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8) return {}
      let offset = 2
      while (offset + 9 < data.length) {
        if (data[offset] !== 0xff) { offset += 1; continue }
        const marker = data[offset + 1]
        offset += 2
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue
        if (offset + 2 > data.length) break
        const length = data.readUInt16BE(offset)
        if (length < 2 || offset + length > data.length) break
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
          return { height: data.readUInt16BE(offset + 3), width: data.readUInt16BE(offset + 5) }
        }
        offset += length
      }
      return {}
    }
    if (mediaType === 'image/webp') {
      if (data.length < 30 || data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP') return {}
      const chunk = data.toString('ascii', 12, 16)
      if (chunk === 'VP8X') return { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) }
      if (chunk === 'VP8 ') return { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff }
      if (chunk === 'VP8L') {
        const bits = data.readUInt32LE(21)
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
      }
      return {}
    }
  } catch {}
  return {}
}
