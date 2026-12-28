// Host half of "Снимки" (dsh-snapshots): HTTP API under /api/dsh-snapshots,
// session -> project resolution, and the auto-snapshot hooks
// (agent/inbox/claimed primary, agent/pre-step step 1 fallback).
import {
  API_PREFIX,
  LIMITS,
  SnapshotError,
  briefError,
} from './lib/core.js'
import {
  SnapshotsEngine,
  createAutoSnapshotScheduler,
  detectBranch,
} from './lib/store.js'

export const name = 'dsh-snapshots'
export const inject = ['webServer']
export { API_PREFIX }

export function apply(ctx, config = {}) {
  const logger = ctx && ctx.logger ? ctx.logger : null
  const logWarn = (message) => {
    try { if (logger && typeof logger.warn === 'function') logger.warn('dsh-snapshots: ' + String(message).slice(0, 400)) } catch {}
  }
  const engine = new SnapshotsEngine({
    dataDir: config && typeof config.dataDir === 'string' ? config.dataDir : undefined,
    testTimeoutMs: config && Number(config.testTimeoutMs) > 0 ? Number(config.testTimeoutMs) : undefined,
  })
  const resolveSession = (rawSessionId) => resolveSessionProject(ctx, engine, rawSessionId)
  const stateFor = async (project, session) => {
    let branch = { git: false, branch: '' }
    try { branch = await detectBranch(project.cwd, { gitBin: engine.gitBin }) } catch {}
    return engine.getState(project, { session, branch: branch.branch, git: branch.git })
  }
  const scheduler = createAutoSnapshotScheduler({
    engine,
    resolveProject: async (sessionId) => (await resolveSession(sessionId)).project,
    onError: (error, sessionId, turn, source) => {
      logWarn('auto snapshot (' + String(source || 'hook') + ') failed: ' + briefError(error, 200))
    },
  })
  const handler = createHandler({ engine, resolveSession, stateFor, onError: logWarn })

  ctx.effect(() => {
    const disposers = []
    try {
      const disposeRoute = ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, handler })
      if (typeof disposeRoute === 'function') disposers.push(disposeRoute)
    } catch (error) {
      logWarn('web route registration failed: ' + briefError(error, 200))
    }
    try {
      // Primary trigger: an inbox message is claimed for a new agent turn.
      const disposeClaimed = ctx.on('agent/inbox/claimed', (payload) => {
        try {
          const sessionId = payload && payload.agent ? payload.agent.id : ''
          if (typeof sessionId !== 'string' || sessionId === '') return
          const turn = payload && Number.isInteger(payload.turn) ? payload.turn : null
          // Fire and forget: never await snapshot work inside the agent event.
          void scheduler.schedule(sessionId, turn, 'claimed')
        } catch (error) {
          logWarn('claimed hook failed: ' + briefError(error, 200))
        }
      })
      if (typeof disposeClaimed === 'function') disposers.push(disposeClaimed)
    } catch (error) {
      logWarn('agent/inbox/claimed subscription failed: ' + briefError(error, 200))
    }
    try {
      // Fallback: first step of a turn, in case claimed was not delivered.
      // The waterfall contract is preserved: next() is always called and its
      // result returned; scheduling is fire-and-forget and never throws.
      const disposePreStep = ctx.on('agent/pre-step', (payload, next) => {
        try {
          if (payload && payload.step === 1) {
            const sessionId = payload.agent ? payload.agent.id : ''
            if (typeof sessionId === 'string' && sessionId !== '') {
              const turn = Number.isInteger(payload.turn) ? payload.turn : null
              void scheduler.schedule(sessionId, turn, 'pre-step')
            }
          }
        } catch (error) {
          logWarn('pre-step hook failed: ' + briefError(error, 200))
        }
        return next()
      })
      if (typeof disposePreStep === 'function') disposers.push(disposePreStep)
    } catch (error) {
      logWarn('agent/pre-step subscription failed: ' + briefError(error, 200))
    }
    return () => {
      for (const dispose of disposers.reverse()) { try { dispose() } catch {} }
      try { engine.shutdown() } catch {}
    }
  }, 'dsh-snapshots: HTTP API and auto snapshot')
}

/** Resolve a session id to its project through the live session or sessionQuery. */
async function resolveSessionProject(ctx, engine, rawSessionId) {
  const sessionId = typeof rawSessionId === 'string' ? rawSessionId.trim() : ''
  if (sessionId === '' || sessionId.length > 200) {
    throw new SnapshotError('bad-session', 'Не указан идентификатор сессии.', 400)
  }
  let session = null
  let cwd = ''
  let title = ''
  try { session = ctx.get('sessions')?.get?.(sessionId) || null } catch {}
  if (session) {
    try { cwd = ctx.get('workingDirectory')?.get?.(session) || '' } catch {}
    if (!cwd) { try { cwd = session.header && typeof session.header.cwd === 'string' ? session.header.cwd : '' } catch {} }
  }
  let query = null
  try { query = ctx.get('sessionQuery') || null } catch {}
  if ((!cwd || !title) && query) {
    if (!cwd && typeof query.filterSessions === 'function') {
      try {
        const rows = await query.filterSessions([{ kind: 'id', values: [sessionId] }])
        const row = Array.isArray(rows) ? rows[0] : null
        if (row && row.header && typeof row.header.cwd === 'string') cwd = row.header.cwd
      } catch {}
    }
    if (!title && typeof query.readTitle === 'function') {
      try {
        const snapshot = await query.readTitle(sessionId)
        if (snapshot && typeof snapshot.title === 'string') title = snapshot.title
        else if (typeof snapshot === 'string') title = snapshot
      } catch {}
    }
  }
  if (!title && session) {
    try {
      title = (typeof session.title === 'string' && session.title)
        || (session.header && typeof session.header.title === 'string' ? session.header.title : '')
        || ''
    } catch {}
  }
  if (cwd === '') {
    throw new SnapshotError('no-project', 'Не удалось определить папку проекта для сессии. Откройте сессию в проекте и повторите.', 400)
  }
  const project = engine.project(cwd)
  return { project, session: { id: sessionId, title: String(title || '').slice(0, 160) } }
}

function createHandler({ engine, resolveSession, stateFor, onError }) {
  const routes = {
    '/state': 'GET',
    '/snapshot': 'POST',
    '/rollback': 'POST',
    '/auto': 'POST',
    '/test-command': 'POST',
    '/test-run': 'POST',
    '/clear': 'POST',
  }

  return async (req, res) => {
    try {
      const method = String(req.method || 'GET').toUpperCase()
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      if (!url.pathname.startsWith(API_PREFIX)) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'Маршрут не найден.' } })
        return
      }
      let route = url.pathname.slice(API_PREFIX.length) || '/'
      if (route.length > 1 && route.endsWith('/')) route = route.slice(0, -1)
      const expected = routes[route]
      if (!expected) {
        sendJson(res, 404, { ok: false, error: { code: 'not-found', message: 'Маршрут не найден.' } })
        return
      }
      if (method !== expected) {
        try { res.setHeader('allow', expected) } catch {}
        sendJson(res, 405, { ok: false, error: { code: 'method-not-allowed', message: 'Метод не поддерживается. Используйте ' + expected + '.' } })
        return
      }

      if (route === '/state') {
        const { project, session } = await resolveSession(url.searchParams.get('sessionId') || '')
        const value = await stateFor(project, session)
        sendJson(res, 200, { ok: true, value })
        return
      }

      // Every POST route has a JSON body; the limit is 64 KB.
      const body = await readJsonBody(req)
      const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
      const withState = async (project, session, result) => {
        const value = await stateFor(project, session)
        if (result !== undefined) value.result = result
        return value
      }

      if (route === '/snapshot') {
        const { project, session } = await resolveSession(sessionId)
        const result = await engine.createSnapshot(project, { kind: 'manual' })
        const value = await withState(project, session, {
          created: result.created,
          message: result.message,
          snapshotId: result.snapshot ? result.snapshot.id : null,
        })
        sendJson(res, 200, { ok: true, value })
        return
      }

      if (route === '/rollback') {
        if (body.confirm !== true) throw new SnapshotError('confirm-required', 'Откат нужно подтвердить: confirm: true.', 400)
        const snapshotId = typeof body.snapshotId === 'string' ? body.snapshotId : ''
        if (snapshotId === '') throw new SnapshotError('bad-request', 'Не указан снимок для отката.', 400)
        const { project, session } = await resolveSession(sessionId)
        const result = await engine.rollback(project, snapshotId, { confirm: true })
        const value = await withState(project, session, {
          rolledBack: result.rolledBack,
          unchanged: result.unchanged,
          message: result.message,
          safetySnapshotId: result.safetySnapshotId,
          targetId: result.targetId,
          removed: result.removed,
          written: result.written,
        })
        sendJson(res, 200, { ok: true, value })
        return
      }

      if (route === '/auto') {
        if (typeof body.enabled !== 'boolean') throw new SnapshotError('bad-request', 'Поле enabled должно быть true или false.', 400)
        const enabled = await engine.setAutoSnapshot(body.enabled)
        if (sessionId !== '') {
          const { project, session } = await resolveSession(sessionId)
          const value = await withState(project, session, { enabled })
          sendJson(res, 200, { ok: true, value })
        } else {
          sendJson(res, 200, { ok: true, value: { autoSnapshot: enabled } })
        }
        return
      }

      if (route === '/test-command') {
        const { project, session } = await resolveSession(sessionId)
        const command = await engine.setTestCommand(project, body.command)
        const value = await withState(project, session, { command })
        sendJson(res, 200, { ok: true, value })
        return
      }

      if (route === '/test-run') {
        const { project, session } = await resolveSession(sessionId)
        const run = await engine.startTestRun(project)
        const value = await withState(project, session, { started: true, startedAt: run.startedAt })
        sendJson(res, 200, { ok: true, value })
        return
      }

      if (route === '/clear') {
        if (body.confirm !== true) throw new SnapshotError('confirm-required', 'Очистку нужно подтвердить: confirm: true.', 400)
        const { project, session } = await resolveSession(sessionId)
        const result = await engine.clear(project, { confirm: true })
        const value = await withState(project, session, { cleared: result.cleared, message: result.message })
        sendJson(res, 200, { ok: true, value })
        return
      }
    } catch (error) {
      let status = 500
      let code = 'internal'
      let message = 'Внутренняя ошибка плагина снимков. Попробуйте ещё раз.'
      if (error instanceof SnapshotError) {
        status = error.status || 400
        code = error.code || 'bad-request'
        message = error.message
      } else if (error && error.code === 'ENOENT') {
        status = 400
        code = 'no-project'
        message = 'Папка проекта не найдена или недоступна.'
      }
      if (status >= 500) {
        try { if (typeof onError === 'function') onError('request failed: ' + briefError(error, 300)) } catch {}
      }
      sendJson(res, status, { ok: false, error: { code, message } })
    }
  }
}

function readJsonBody(req, limit = LIMITS.httpBodyLimitBytes) {
  return new Promise((resolve, reject) => {
    const headers = req.headers || {}
    const declared = Number(headers['content-length'])
    if (Number.isFinite(declared) && declared > limit) {
      try { req.resume?.() } catch {}
      reject(new SnapshotError('body-too-large', 'Слишком большой запрос.', 413))
      return
    }
    const chunks = []
    let total = 0
    let done = false
    const fail = (error) => {
      if (done) return
      done = true
      reject(error)
      try { req.resume?.() } catch {}
    }
    req.on('data', (chunk) => {
      if (done) return
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buf.length
      if (total > limit) { fail(new SnapshotError('body-too-large', 'Слишком большой запрос.', 413)); return }
      chunks.push(buf)
    })
    req.on('end', () => {
      if (done) return
      done = true
      const text = Buffer.concat(chunks).toString('utf8').replace(/^\uFEFF/, '').trim()
      if (text === '') { resolve({}); return }
      let parsed
      try { parsed = JSON.parse(text) } catch { reject(new SnapshotError('bad-json', 'Некорректный JSON в запросе.', 400)); return }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) { reject(new SnapshotError('bad-request', 'Ожидался JSON-объект.', 400)); return }
      resolve(parsed)
    })
    req.on('error', () => fail(new SnapshotError('bad-request', 'Не удалось прочитать запрос.', 400)))
    req.on('aborted', () => fail(new SnapshotError('bad-request', 'Запрос прерван.', 400)))
  })
}

function sendJson(res, status, payload) {
  let body
  try {
    body = JSON.stringify(payload)
  } catch {
    status = 500
    body = JSON.stringify({ ok: false, error: { code: 'internal', message: 'Не удалось сформировать ответ.' } })
  }
  try {
    if (res.writableEnded) return
    res.statusCode = status
    if (typeof res.setHeader === 'function') {
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.setHeader('x-content-type-options', 'nosniff')
    }
    res.end(body)
  } catch {}
}
