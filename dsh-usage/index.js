// Host half of dsh-usage ("Расход").
//
// Accounting:
//  • live:   ctx.on('session/event') — every DeepSeek `assistant/message` with
//            a valid usage becomes one record keyed by `<sessionId>:<seq>`.
//  • tariff: ctx.on('llm/stream') records the request start time and the UTC
//            tariff at that moment per (sessionId, provider, model); the next
//            matching assistant/message consumes it FIFO. Without a ticket the
//            tariff falls back to the event time (documented in README).
//  • history: ctx.get('sessionQuery').listSessions() + readSession(id) in the
//            background at start; historical records use the tariff of their
//            own event time, and per-session watermarks avoid rescanning old
//            events. Live records always win over a backfilled duplicate.
//
// HTTP API (prefix /api/dsh-usage):
//  GET  /state             — snapshot (totals, rates, prices, balance cache, sync flags)
//  POST /rates             — { usdRub?, cnyRub? } validate and persist user rates
//  POST /balance/refresh   — fetch https://api.deepseek.com/user/balance
//  POST /key               — { key } store DEEPSEEK_API_KEY in DSH credentials
//
// The API key is only passed through to the DSH credential service or to the
// DeepSeek Authorization header of the balance request. It is never logged,
// returned, or written to data.json.

import {
  isDeepSeekProvider,
  resolvePricing,
  validateRates,
  validateApiKey,
  parseUsageEvent,
  stampMultiplier,
  pendingKey,
  aggregate,
  parseBalance,
  convertBalance,
} from './lib/pricing.js'
import { createStore } from './lib/store.js'

export const inject = ['webServer']
export const API_PREFIX = '/api/dsh-usage'
export const VERSION = '1.0.1'

const BALANCE_URL = 'https://api.deepseek.com/user/balance'
const KEY_REF = 'DEEPSEEK_API_KEY'
const BODY_LIMIT = 65_536
const SMALL_BODY_LIMIT = 4_096
const PENDING_TTL_MS = 10 * 60 * 1000
const PENDING_MAX_PER_KEY = 32
const BALANCE_TIMEOUT_MS = 15_000

class HttpError extends Error {
  constructor(status, code, message, headers = {}) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.headers = headers
  }
}

class BalanceFailure extends Error {
  constructor(reason, message) {
    super(message)
    this.name = 'BalanceFailure'
    this.reason = reason
  }
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(body.length),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  })
  res.end(body)
}

function sendError(res, status, code, message, headers = {}) {
  sendJson(res, status, { ok: false, error: { code, message } }, headers)
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers && req.headers['content-length']) || 0
    if (declared > limit) {
      // Drain the declared body so the client can read our 413 instead of
      // seeing a connection reset while it is still writing.
      let failed = false
      const fail = () => {
        if (failed) return
        failed = true
        reject(new HttpError(413, 'payload-too-large', 'Слишком большой запрос.'))
      }
      req.on('data', () => {})
      req.on('end', fail)
      req.on('error', fail)
      req.on('aborted', fail)
      try { req.resume() } catch { /* stream may already be flowing */ }
      return
    }
    const chunks = []
    let total = 0
    let done = false
    const finish = (error, value) => {
      if (done) return
      done = true
      if (error) reject(error)
      else resolve(value)
    }
    req.on('data', (chunk) => {
      if (done) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.length
      if (total > limit) {
        finish(new HttpError(413, 'payload-too-large', 'Слишком большой запрос.'))
        try { req.resume() } catch { /* ignore */ }
        return
      }
      chunks.push(buffer)
    })
    req.on('end', () => finish(null, Buffer.concat(chunks)))
    req.on('error', () => finish(new HttpError(400, 'bad-request', 'Не удалось прочитать запрос.')))
    req.on('aborted', () => finish(new HttpError(400, 'bad-request', 'Запрос прерван.')))
  })
}

async function readJsonBody(req, limit) {
  const raw = await readBody(req, limit)
  if (raw.length === 0) return {}
  let parsed
  try {
    parsed = JSON.parse(raw.toString('utf8'))
  } catch {
    throw new HttpError(400, 'bad-json', 'Некорректный JSON.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'bad-body', 'Ожидается JSON-объект.')
  }
  return parsed
}

function pickLogger(ctx) {
  try {
    const candidate = ctx ? ctx.logger : null
    if (candidate && typeof candidate.warn === 'function') return candidate
    if (typeof candidate === 'function') {
      const instance = candidate('dsh-usage')
      if (instance && typeof instance.warn === 'function') return instance
    }
  } catch { /* logging is optional */ }
  return null
}

/**
 * Build the usage service around a Cordis-like context. Exported separately
 * from apply() so tests can drive it with a fake ctx and a fake fetch.
 */
export function createUsageService(ctx, config = {}, options = {}) {
  const logger = options.logger || pickLogger(ctx)
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const fetchImpl = typeof options.fetchImpl === 'function'
    ? options.fetchImpl
    : (url, init) => fetch(url, init)
  const balanceUrl = typeof options.balanceUrl === 'string' && options.balanceUrl ? options.balanceUrl : BALANCE_URL
  const balanceTimeoutMs = Number.isFinite(options.balanceTimeoutMs)
    ? Math.max(100, Number(options.balanceTimeoutMs))
    : BALANCE_TIMEOUT_MS
  const cfg = config && typeof config === 'object' && !Array.isArray(config) ? config : {}

  const store = createStore({
    dataDir: options.dataDir !== undefined ? options.dataDir : cfg.dataDir,
    env: options.env,
    debounceMs: options.debounceMs,
    now,
    logger,
  })
  const pricing = resolvePricing(cfg, store.getSettings())
  const providers = pricing.providers

  function log(level, message) {
    try {
      const fn = logger && logger[level]
      if (typeof fn === 'function') fn.call(logger, 'dsh-usage: ' + message)
    } catch { /* logging must never break accounting */ }
  }

  function serviceGet(name) {
    try {
      return ctx && typeof ctx.get === 'function' ? ctx.get(name) : undefined
    } catch {
      return undefined
    }
  }

  // ── Live capture ──────────────────────────────────────────────────────────

  const pending = new Map()
  let disposed = false
  const shutdown = new AbortController()

  function pruneQueue(queue, at = now()) {
    while (queue.length > 0 && at - queue[0].startedAt > PENDING_TTL_MS) queue.shift()
  }

  function discardTicket(ticket) {
    if (!ticket) return
    const queue = pending.get(ticket.key)
    if (!queue) return
    const index = queue.indexOf(ticket)
    if (index >= 0) queue.splice(index, 1)
    if (queue.length === 0) pending.delete(ticket.key)
  }

  /** Synchronously remember when a DeepSeek model call starts. Never throws. */
  function recordStreamStart(request) {
    try {
      if (!request || typeof request !== 'object') return null
      const sessionId = typeof request.sessionId === 'string' ? request.sessionId : ''
      if (!sessionId) return null
      const provider = typeof request.provider === 'string' ? request.provider : ''
      const model = typeof request.model === 'string' ? request.model : ''
      if (!isDeepSeekProvider(provider, providers)) return null
      const key = pendingKey(sessionId, provider, model)
      let queue = pending.get(key)
      if (!queue) {
        queue = []
        pending.set(key, queue)
      }
      pruneQueue(queue)
      while (queue.length >= PENDING_MAX_PER_KEY) queue.shift()
      const ticket = { key, startedAt: now() }
      queue.push(ticket)
      return ticket
    } catch {
      return null
    }
  }

  /** FIFO: the oldest still-valid start for this (session, provider, model). */
  function takePendingStartedAt(sessionId, provider, model) {
    const key = pendingKey(sessionId, provider, model)
    const queue = pending.get(key)
    if (!queue || queue.length === 0) {
      if (queue) pending.delete(key)
      return null
    }
    pruneQueue(queue)
    const ticket = queue.shift()
    if (queue.length === 0) pending.delete(key)
    return ticket ? ticket.startedAt : null
  }

  /**
   * Waterfall around every streaming model call. We record the start time and
   * return a pass-through async generator: chunks, errors, cancellation and
   * upstream return() behave exactly like the original stream. A normally
   * finished call keeps its ticket for the following assistant/message; an
   * errored/aborted/abandoned stream drops it so it cannot mis-price a later
   * message. Bookkeeping failures never alter the stream.
   */
  function onLlmStream(request, next) {
    const ticket = recordStreamStart(request)
    let stream
    try {
      stream = next()
    } catch (error) {
      discardTicket(ticket)
      throw error
    }
    if (!ticket || !stream || typeof stream[Symbol.asyncIterator] !== 'function') return stream
    return (async function* dshUsagePassThrough() {
      let finished = false
      try {
        for await (const chunk of stream) yield chunk
        finished = true
      } finally {
        if (!finished) discardTicket(ticket)
      }
    })()
  }

  function onSessionEvent(session, event) {
    try {
      if (disposed) return
      if (!event || event.type !== 'assistant/message') return
      const sessionId = session && typeof session.id === 'string' ? session.id : ''
      if (!sessionId) return
      const parsed = parseUsageEvent(event, sessionId, providers)
      if (!parsed) return
      const startedAt = takePendingStartedAt(sessionId, parsed.provider, parsed.model)
      const at = startedAt !== null && Number.isFinite(startedAt) && startedAt <= parsed.t ? startedAt : parsed.t
      store.addCall(stampMultiplier(parsed, at))
    } catch {
      log('warn', 'failed to record assistant/message usage')
    }
  }

  // ── History backfill ──────────────────────────────────────────────────────

  let syncing = false
  let syncPromise = null
  let syncScanned = 0
  let syncTotal = 0
  let syncErrors = 0

  function ingestSnapshot(sessionId, snapshot) {
    if (disposed) return
    const events = snapshot && Array.isArray(snapshot.events) ? snapshot.events : []
    const previous = store.getWatermark(sessionId)
    const floor = typeof previous === 'number' ? previous : -1
    let lastSeq = floor
    let changed = false
    for (const event of events) {
      if (!event || event.type !== 'assistant/message') continue
      const seq = Number(event.seq)
      if (!Number.isFinite(seq)) continue
      if (seq > lastSeq) lastSeq = seq
      if (seq <= floor) continue
      const parsed = parseUsageEvent(event, sessionId, providers)
      if (!parsed) continue
      // History has no request-start time: use the tariff of the event itself.
      // An existing live record with a start-fixed tariff is never overwritten.
      if (store.addCall(stampMultiplier(parsed))) changed = true
    }
    if (lastSeq > floor && store.setWatermark(sessionId, lastSeq)) changed = true
    if (changed) store.scheduleSave()
  }

  /** Scan every known session in the background. Never rejects; errors are counted. */
  function backfill() {
    if (disposed) return Promise.resolve()
    if (syncing && syncPromise) return syncPromise
    syncing = true
    syncScanned = 0
    syncTotal = 0
    syncErrors = 0
    syncPromise = (async () => {
      const query = serviceGet('sessionQuery')
      if (!query || typeof query.listSessions !== 'function' || typeof query.readSession !== 'function') {
        log('warn', 'sessionQuery is unavailable; history backfill skipped')
        return
      }
      let records = []
      try {
        records = await query.listSessions(shutdown.signal)
      } catch {
        syncErrors++
        records = []
      }
      if (!Array.isArray(records)) records = []
      syncTotal = records.length
      for (const record of records) {
        if (disposed || shutdown.signal.aborted) break
        const sessionId = record && record.header && typeof record.header.id === 'string' ? record.header.id : ''
        if (!sessionId) {
          syncScanned++
          continue
        }
        try {
          const snapshot = await query.readSession(sessionId)
          if (disposed || shutdown.signal.aborted) break
          ingestSnapshot(sessionId, snapshot)
        } catch {
          // One unreadable session must not stop the rest of the scan.
          syncErrors++
        }
        syncScanned++
        // Let HTTP requests and live session events run between sessions.
        await new Promise((resolve) => setImmediate(resolve))
      }
    })().catch(() => {
      syncErrors++
      log('warn', 'history backfill failed')
    }).finally(() => {
      syncing = false
      if (!disposed) store.flush()
    })
    return syncPromise
  }

  // ── Balance ───────────────────────────────────────────────────────────────

  let refreshInFlight = null
  let autoKickTried = false

  function balanceView() {
    const cached = store.getBalance()
    if (cached) {
      const view = { ...cached }
      if (Array.isArray(cached.infos) && cached.infos.length > 0) {
        // Recompute equivalents from the raw infos so editing rates changes the
        // displayed balance immediately, without waiting for a new request.
        const converted = convertBalance(cached.infos, pricing)
        view.usd = converted.usd
        view.rub = converted.rub
        view.cny = converted.cny
        view.items = converted.items
      }
      return view
    }
    if (refreshInFlight) return { status: 'loading' }
    return { status: 'none' }
  }

  function state() {
    const totals = aggregate(store.getCalls(), pricing)
    return {
      version: VERSION,
      syncing,
      sync: { scanned: syncScanned, total: syncTotal, errors: syncErrors },
      rates: { usdRub: pricing.usdRub, cnyRub: pricing.cnyRub },
      prices: {
        cacheReadUsd: pricing.cacheReadUsd,
        inputUsd: pricing.inputUsd,
        outputUsd: pricing.outputUsd,
        cacheWriteUsd: pricing.cacheWriteUsd,
        priceNote: pricing.priceNote,
        providers: [...providers],
      },
      totals,
      balance: balanceView(),
      updatedAt: now(),
    }
  }

  /**
   * Resolve an authorization for the balance endpoint. Preferred path: the DSH
   * deepseekAuth service (api-key only, official destination enforced by it).
   * Fallback: credentials.resolve('DEEPSEEK_API_KEY') with a fixed official URL.
   */
  async function authorizedRequest(signal) {
    const auth = serviceGet('deepseekAuth')
    if (auth && typeof auth.authorize === 'function') {
      try {
        const granted = await auth.authorize({
          consumer: 'dsh-usage',
          accepts: ['api-key'],
          billing: 'api-key',
          destination: { url: balanceUrl },
          apiKeyHeaders: ['authorization'],
        }, signal)
        if (granted && granted.headers && typeof granted.headers === 'object') {
          const headers = { accept: 'application/json' }
          for (const [name, value] of Object.entries(granted.headers)) {
            if (typeof value === 'string' && /^[A-Za-z0-9-]+$/.test(name)) headers[name] = value
          }
          const url = typeof granted.endpoint === 'string' && granted.endpoint ? granted.endpoint : balanceUrl
          return { url, headers }
        }
      } catch {
        // Fall through to the plain credential reference (the same key source).
      }
    }
    const credentials = serviceGet('credentials')
    if (credentials && typeof credentials.resolve === 'function') {
      try {
        const resolved = await credentials.resolve(KEY_REF)
        const key = resolved && typeof resolved.value === 'string' ? resolved.value.trim() : ''
        if (key) {
          return { url: balanceUrl, headers: { accept: 'application/json', authorization: 'Bearer ' + key } }
        }
      } catch {
        // Treated as "no key".
      }
    }
    return null
  }

  async function requestBalance() {
    const timeout = AbortSignal.timeout(balanceTimeoutMs)
    const signal = typeof AbortSignal.any === 'function' ? AbortSignal.any([shutdown.signal, timeout]) : timeout
    const request = await authorizedRequest(signal)
    if (!request) {
      throw new BalanceFailure('no-key', 'Ключ DeepSeek API не найден. Сохраните ключ, чтобы видеть баланс.')
    }
    let response
    try {
      response = await fetchImpl(request.url, {
        method: 'GET',
        headers: request.headers,
        redirect: 'error',
        signal,
      })
    } catch (error) {
      if (shutdown.signal.aborted) throw new BalanceFailure('network', 'Запрос баланса отменён.')
      if (error && (error.name === 'TimeoutError' || error.name === 'AbortError') && timeout.aborted) {
        throw new BalanceFailure('timeout', 'Сервис баланса DeepSeek не ответил вовремя.')
      }
      throw new BalanceFailure('network', 'Не удалось связаться с api.deepseek.com. Проверьте подключение к интернету.')
    }
    const status = Number(response && response.status) || 0
    if (status === 401 || status === 403) {
      throw new BalanceFailure('auth', 'DeepSeek отклонил ключ (HTTP ' + status + '). Проверьте ключ DeepSeek API и сохраните его снова.')
    }
    if (!response || !response.ok) {
      throw new BalanceFailure('http', 'Сервис баланса DeepSeek ответил ошибкой (HTTP ' + status + ').')
    }
    let payload
    try {
      payload = await response.json()
    } catch {
      throw new BalanceFailure('payload', 'DeepSeek вернул неожиданный ответ.')
    }
    let parsed
    try {
      parsed = parseBalance(payload, pricing)
    } catch {
      throw new BalanceFailure('payload', 'DeepSeek вернул неожиданный ответ.')
    }
    return { isAvailable: parsed.isAvailable, infos: parsed.infos }
  }

  function recordBalanceSuccess(result) {
    if (disposed) return
    store.setBalance({ status: 'ok', isAvailable: result.isAvailable, infos: result.infos, updatedAt: now() })
  }

  function recordBalanceFailure(failure) {
    if (disposed) return
    const previous = store.getBalance()
    const next = {
      status: failure.reason === 'no-key' ? 'unavailable' : 'error',
      reason: failure.reason,
      error: failure.message,
      failedAt: now(),
    }
    // Keep the last successful amounts visible (flagged as stale by the error).
    if (previous && Array.isArray(previous.infos) && previous.infos.length > 0) {
      next.infos = previous.infos
      if (typeof previous.isAvailable === 'boolean') next.isAvailable = previous.isAvailable
      if (typeof previous.updatedAt === 'number') next.updatedAt = previous.updatedAt
    }
    store.setBalance(next)
  }

  /** One in-flight refresh at a time; concurrent callers await the same request. */
  function refreshBalance() {
    if (refreshInFlight) return refreshInFlight
    const run = (async () => {
      let outcome = null
      let failure = null
      try {
        outcome = await requestBalance()
      } catch (error) {
        failure = error instanceof BalanceFailure
          ? error
          : new BalanceFailure('network', 'Не удалось обновить баланс DeepSeek.')
      }
      if (!disposed) {
        if (outcome) recordBalanceSuccess(outcome)
        else if (failure) recordBalanceFailure(failure)
      }
      return balanceView()
    })()
    refreshInFlight = run.finally(() => { refreshInFlight = null })
    return refreshInFlight
  }

  /** First GET /state without any cached balance starts exactly one refresh. */
  function maybeAutoRefresh() {
    if (refreshInFlight || autoKickTried) return
    autoKickTried = true
    if (store.getBalance()) return
    void refreshBalance().catch(() => {})
  }

  async function saveKey(rawKey) {
    const validation = validateApiKey(rawKey)
    if (!validation.ok) throw new HttpError(400, 'bad-key', validation.error)
    const credentials = serviceGet('credentials')
    if (!credentials || typeof credentials.set !== 'function') {
      throw new HttpError(409, 'credentials-unavailable', 'Сервис учётных данных DSH недоступен: ключ сохранить нельзя.')
    }
    try {
      await credentials.set(KEY_REF, validation.value)
    } catch {
      throw new HttpError(500, 'key-save-failed', 'Не удалось сохранить ключ в хранилище DSH. Попробуйте ещё раз.')
    }
    autoKickTried = true
    // A refresh that started before the key was saved used the old credential
    // (or no key at all). Let it settle, then ask again with the new key.
    if (refreshInFlight) {
      try { await refreshInFlight } catch { /* the fresh request below is what matters */ }
    }
    await refreshBalance().catch(() => {})
    return state()
  }

  function setRates(body) {
    const result = validateRates(body, { usdRub: pricing.usdRub, cnyRub: pricing.cnyRub })
    if (!result.ok) throw new HttpError(400, 'bad-rates', result.error)
    pricing.usdRub = result.value.usdRub
    pricing.cnyRub = result.value.cnyRub
    store.setRates(result.value)
    return state()
  }

  // ── HTTP ──────────────────────────────────────────────────────────────────

  async function handleRequest(req, res) {
    try {
      const url = new URL(typeof req.url === 'string' ? req.url : '/', 'http://127.0.0.1')
      const route = url.pathname.slice(API_PREFIX.length).replace(/\/+$/, '') || '/'
      const method = String(req.method || 'GET').toUpperCase()

      if (route === '/state') {
        if (method !== 'GET') return sendError(res, 405, 'method-not-allowed', 'Метод не поддерживается.', { Allow: 'GET' })
        maybeAutoRefresh()
        return sendJson(res, 200, { ok: true, value: state() })
      }
      if (route === '/rates') {
        if (method !== 'POST') return sendError(res, 405, 'method-not-allowed', 'Метод не поддерживается.', { Allow: 'POST' })
        const body = await readJsonBody(req, BODY_LIMIT)
        return sendJson(res, 200, { ok: true, value: setRates(body) })
      }
      if (route === '/balance/refresh') {
        if (method !== 'POST') return sendError(res, 405, 'method-not-allowed', 'Метод не поддерживается.', { Allow: 'POST' })
        await readJsonBody(req, SMALL_BODY_LIMIT)
        await refreshBalance()
        return sendJson(res, 200, { ok: true, value: state() })
      }
      if (route === '/key') {
        if (method !== 'POST') return sendError(res, 405, 'method-not-allowed', 'Метод не поддерживается.', { Allow: 'POST' })
        const body = await readJsonBody(req, SMALL_BODY_LIMIT)
        return sendJson(res, 200, { ok: true, value: await saveKey(body.key) })
      }
      return sendError(res, 404, 'not-found', 'Маршрут не найден.')
    } catch (error) {
      if (error instanceof HttpError) {
        try { sendError(res, error.status, error.code, error.message, error.headers) } catch { /* response already gone */ }
        return
      }
      const code = error && (error.code || error.name) ? String(error.code || error.name).slice(0, 64) : 'error'
      log('warn', 'API request failed (' + code + ')')
      try { sendError(res, 500, 'internal', 'Внутренняя ошибка плагина.') } catch { /* response already gone */ }
    }
  }

  function start() {
    return backfill()
  }

  function dispose() {
    if (disposed) return
    disposed = true
    try { shutdown.abort() } catch { /* ignore */ }
    pending.clear()
    store.dispose()
  }

  function whenSynced() {
    return syncPromise || Promise.resolve()
  }

  return {
    store,
    pricing,
    state,
    refreshBalance,
    saveKey,
    setRates,
    handleRequest,
    onSessionEvent,
    onLlmStream,
    backfill,
    start,
    dispose,
    whenSynced,
    get pendingCount() {
      let count = 0
      for (const queue of pending.values()) count += queue.length
      return count
    },
  }
}

/**
 * Cordis plugin entry. Never blocks apply(): history backfill runs in the
 * background and all listeners are cheap, synchronous and fail-safe.
 */
export function apply(ctx, config = {}) {
  const service = createUsageService(ctx, config)
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    handler: (req, res) => service.handleRequest(req, res),
  }), 'dsh-usage: HTTP API')
  ctx.on('session/event', (session, event) => { service.onSessionEvent(session, event) })
  ctx.on('llm/stream', (request, next) => service.onLlmStream(request, next))
  ctx.effect(() => () => service.dispose(), 'dsh-usage: store and background work')
  service.start()
}
