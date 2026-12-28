import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'
import { API_PREFIX } from '../lib/core.js'

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(check, { timeout = 10000, interval = 40 } = {}) {
  const started = Date.now()
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() - started > timeout) throw new Error('waitFor timed out')
    await delay(interval)
  }
}

function makeReq(method, url, body, rawBody) {
  let payload = null
  if (rawBody !== undefined) payload = Buffer.from(rawBody)
  else if (body !== undefined) payload = Buffer.from(JSON.stringify(body))
  const req = new Readable({ read() {} })
  req.method = method
  req.url = url
  req.headers = payload ? { 'content-type': 'application/json', 'content-length': String(payload.length) } : {}
  if (payload) req.push(payload)
  req.push(null)
  return req
}

function makeRes() {
  const res = {
    statusCode: 0,
    headers: {},
    body: '',
    writableEnded: false,
    setHeader(key, value) { res.headers[String(key).toLowerCase()] = value },
    end(chunk) {
      if (chunk !== undefined) res.body += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
      res.writableEnded = true
    },
  }
  return res
}

function makeCtx(sessions) {
  const listeners = new Map()
  const state = { route: null, disposers: [] }
  const services = {
    sessions: {
      get(id) {
        const record = sessions[id]
        return record && record.live !== false ? record : null
      },
    },
    workingDirectory: { get: (session) => (session && session.cwd) || '' },
    sessionQuery: {
      async filterSessions(filters) {
        const id = filters && filters[0] && filters[0].values ? filters[0].values[0] : null
        const record = sessions[id]
        return record && record.storedHeader ? [{ header: record.storedHeader }] : []
      },
      async readTitle(id) {
        const record = sessions[id]
        return record && record.storedTitle ? { title: record.storedTitle } : undefined
      },
    },
  }
  const ctx = {
    logger: { warn() {}, error() {}, info() {} },
    webServer: { register(route) { state.route = route; return () => { state.route = null } } },
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, [])
      listeners.get(event).push(fn)
      return () => {
        const list = listeners.get(event) || []
        const index = list.indexOf(fn)
        if (index >= 0) list.splice(index, 1)
      }
    },
    get(name) { return services[name] },
    effect(fn) {
      const cleanup = fn()
      if (typeof cleanup === 'function') state.disposers.push(cleanup)
    },
  }
  return { ctx, listeners, state, services }
}

test('HTTP API end-to-end: state, snapshot, auto hooks, rollback, tests, clear', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-snapshots-http-'))
  const projectDir = path.join(root, 'project')
  const dataDir = path.join(root, 'data')
  fs.mkdirSync(projectDir, { recursive: true })
  const realProject = fs.realpathSync.native ? fs.realpathSync.native(projectDir) : fs.realpathSync(projectDir)
  const put = (rel, content) => {
    const file = path.join(projectDir, ...rel.split('/'))
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
  }
  const read = (rel) => fs.readFileSync(path.join(projectDir, ...rel.split('/')), 'utf8')
  const exists = (rel) => fs.existsSync(path.join(projectDir, ...rel.split('/')))

  const sessions = {
    'sess-1': { live: true, cwd: projectDir, title: 'Сессия один' },
    'stored-1': { live: false, storedHeader: { cwd: projectDir }, storedTitle: 'Старая сессия' },
  }
  const { ctx, listeners, state } = makeCtx(sessions)
  apply(ctx, { dataDir })
  t.after(async () => {
    for (const dispose of state.disposers.reverse()) { try { dispose() } catch {} }
    await delay(60)
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try { fs.rmSync(root, { recursive: true, force: true }); break } catch { await delay(120) }
    }
  })

  assert.equal(state.route.kind, 'prefix')
  assert.equal(state.route.path, API_PREFIX)
  assert.equal(API_PREFIX, '/api/dsh-snapshots')
  const call = async (method, route, body, rawBody) => {
    const res = makeRes()
    await state.route.handler(makeReq(method, API_PREFIX + route, body, rawBody), res)
    let json = null
    try { json = JSON.parse(res.body) } catch {}
    return { status: res.statusCode, json, headers: res.headers }
  }
  const getState = async (sessionId = 'sess-1') => {
    const response = await call('GET', '/state?sessionId=' + encodeURIComponent(sessionId))
    assert.equal(response.status, 200, JSON.stringify(response.json))
    assert.equal(response.json.ok, true)
    return response.json.value
  }

  // ── Routing, validation and the honest empty state ────────────────────────
  assert.equal((await call('GET', '/state')).json.error.code, 'bad-session')
  assert.equal((await call('GET', '/state?sessionId=unknown')).status, 400)
  assert.equal((await call('GET', '/state?sessionId=unknown')).json.error.code, 'no-project')
  assert.equal((await call('GET', '/nope')).status, 404)
  const wrongMethod = await call('POST', '/state', {})
  assert.equal(wrongMethod.status, 405)
  assert.equal(wrongMethod.headers.allow, 'GET')
  assert.equal((await call('GET', '/snapshot')).status, 405)
  assert.equal((await call('GET', '/snapshot')).headers.allow, 'POST')
  assert.equal((await call('POST', '/snapshot', undefined, '{oops')).json.error.code, 'bad-json')
  assert.equal((await call('POST', '/snapshot', undefined, '[]')).json.error.code, 'bad-request')
  const tooBig = await call('POST', '/snapshot', undefined, JSON.stringify({ sessionId: 'sess-1', pad: 'x'.repeat(70000) }))
  assert.equal(tooBig.status, 413)
  assert.equal(tooBig.json.error.code, 'body-too-large')

  put('a.txt', 'v1\n')
  let value = await getState('sess-1')
  assert.equal(value.project.cwd, realProject)
  assert.equal(value.project.name, 'project')
  assert.equal(value.project.git, false, 'the temp project is not a git repository')
  assert.equal(value.project.branch, '')
  assert.equal(value.session.id, 'sess-1')
  assert.equal(value.session.title, 'Сессия один')
  assert.deepEqual(value.snapshots, [])
  assert.equal(value.changedCount, null)
  assert.equal(value.latestSnapshotId, null)
  assert.equal(value.autoSnapshot, true)
  assert.equal(value.testCommand, '')
  assert.equal(value.lastRun, null)
  assert.deepEqual(Object.keys(value.limits).sort(), ['maxFileBytes', 'maxFiles', 'maxTotalBytes', 'testTimeoutMs'])

  // The fallback through sessionQuery resolves cwd and title for a stored session.
  const stored = await getState('stored-1')
  assert.equal(stored.session.title, 'Старая сессия')
  assert.equal(stored.project.name, 'project')
  assert.equal(stored.project.cwd, realProject)

  // ── Manual snapshots and duplicates ───────────────────────────────────────
  const first = await call('POST', '/snapshot', { sessionId: 'sess-1' })
  assert.equal(first.status, 200, JSON.stringify(first.json))
  assert.equal(first.json.value.result.created, true)
  assert.equal(first.json.value.snapshots.length, 1)
  assert.equal(first.json.value.snapshots[0].kind, 'manual')
  assert.equal(first.json.value.changedCount, 0)
  const manualId = first.json.value.snapshots[0].id
  assert.equal(first.json.value.latestSnapshotId, manualId)

  const dup = await call('POST', '/snapshot', { sessionId: 'sess-1' })
  assert.equal(dup.json.value.result.created, false)
  assert.equal(dup.json.value.result.message, 'Изменений нет')
  assert.equal(dup.json.value.snapshots.length, 1)

  // ── Auto snapshot through agent/inbox/claimed ─────────────────────────────
  put('a.txt', 'v2\n')
  put('b.txt', 'new file\n')
  value = await getState('sess-1')
  assert.equal(value.changedCount, 2)

  assert.equal(listeners.get('agent/inbox/claimed').length, 1)
  const claimedHandler = listeners.get('agent/inbox/claimed')[0]
  assert.equal(claimedHandler({ agent: { id: 'sess-1' }, message: { text: 'go' }, turn: 1 }), undefined, 'the hook must return immediately')
  value = await waitFor(async () => {
    const current = await getState('sess-1')
    return current.snapshots[0] && current.snapshots[0].kind === 'auto' ? current : null
  })
  assert.equal(value.snapshots.length, 2)
  assert.equal(value.changedCount, 0)
  assert.equal(value.snapshots[0].label, 'Авто перед ходом агента')
  const autoId = value.snapshots[0].id

  // Same turn again (claimed + pre-step): no duplicate snapshot.
  claimedHandler({ agent: { id: 'sess-1' }, message: { text: 'go' }, turn: 1 })
  assert.equal(listeners.get('agent/pre-step').length, 1)
  const preStep = listeners.get('agent/pre-step')[0]
  const next = async () => ({ kind: 'enter', messages: ['ok'] })
  const decision = await preStep({ agent: { id: 'sess-1' }, messages: [], turn: 1, step: 1, signal: new AbortController().signal }, next)
  assert.deepEqual(decision, { kind: 'enter', messages: ['ok'] }, 'the waterfall next() must be called and its result returned')
  await delay(200)
  value = await getState('sess-1')
  assert.equal(value.snapshots.length, 2, 'duplicate turns must not create snapshots')

  // Pre-step step 1 is the fallback for a new turn and takes the snapshot itself.
  put('a.txt', 'v3\n')
  const fallback = await preStep({ agent: { id: 'sess-1' }, messages: [], turn: 2, step: 1, signal: new AbortController().signal }, next)
  assert.deepEqual(fallback, { kind: 'enter', messages: ['ok'] })
  value = await waitFor(async () => {
    const current = await getState('sess-1')
    return current.snapshots.length === 3 ? current : null
  })
  assert.equal(value.snapshots[0].kind, 'auto')
  assert.equal(value.changedCount, 0)

  // A later step of the same turn never schedules anything; unchanged trees are not snapshotted.
  await preStep({ agent: { id: 'sess-1' }, messages: [], turn: 3, step: 2, signal: new AbortController().signal }, next)
  claimedHandler({ agent: { id: 'sess-1' }, message: {}, turn: 4 })
  await delay(200)
  value = await getState('sess-1')
  assert.equal(value.snapshots.length, 3)

  // ── Auto toggle: POST /auto with and without a session ────────────────────
  let auto = await call('POST', '/auto', { sessionId: 'sess-1', enabled: false })
  assert.equal(auto.status, 200)
  assert.equal(auto.json.value.autoSnapshot, false)
  assert.equal(auto.json.value.result.enabled, false)
  put('a.txt', 'v4 dirty\n')
  claimedHandler({ agent: { id: 'sess-1' }, message: {}, turn: 5 })
  await delay(200)
  value = await getState('sess-1')
  assert.equal(value.autoSnapshot, false)
  assert.equal(value.snapshots.length, 3, 'auto snapshot is off')
  assert.equal(value.changedCount, 1)
  assert.equal((await call('POST', '/auto', { enabled: 'yes' })).json.error.code, 'bad-request')
  auto = await call('POST', '/auto', { enabled: true })
  assert.deepEqual(auto.json.value, { autoSnapshot: true })
  value = await getState('sess-1')
  assert.equal(value.autoSnapshot, true)
  await call('POST', '/auto', { sessionId: 'sess-1', enabled: false })

  // ── Two-step rollback: confirm is mandatory and checked on the host ───────
  assert.equal((await call('POST', '/rollback', { sessionId: 'sess-1', snapshotId: manualId })).json.error.code, 'confirm-required')
  assert.equal((await call('POST', '/rollback', { sessionId: 'sess-1', snapshotId: manualId, confirm: false })).json.error.code, 'confirm-required')
  assert.equal((await call('POST', '/rollback', { sessionId: 'sess-1', snapshotId: 'f'.repeat(40), confirm: true })).status, 404)
  assert.equal((await call('POST', '/rollback', { sessionId: 'sess-1', confirm: true })).json.error.code, 'bad-request')
  assert.equal(read('a.txt'), 'v4 dirty\n', 'nothing is changed before a valid confirmation')

  const rolled = await call('POST', '/rollback', { sessionId: 'sess-1', snapshotId: manualId, confirm: true })
  assert.equal(rolled.status, 200, JSON.stringify(rolled.json))
  assert.equal(rolled.json.value.result.rolledBack, true)
  assert.equal(rolled.json.value.result.targetId, manualId)
  assert.ok(rolled.json.value.result.safetySnapshotId)
  assert.equal(rolled.json.value.snapshots[0].kind, 'safety')
  assert.equal(rolled.json.value.snapshots[0].label, 'Перед откатом')
  assert.equal(rolled.json.value.snapshots[0].id, rolled.json.value.result.safetySnapshotId)
  assert.deepEqual(rolled.json.value.snapshots.map((entry) => entry.id), [
    rolled.json.value.result.safetySnapshotId,
    ...rolled.json.value.snapshots.slice(1).map((entry) => entry.id),
  ])
  assert.equal(rolled.json.value.snapshots[rolled.json.value.snapshots.length - 1].id, manualId)
  // The newest snapshot is now the safety snapshot of the pre-rollback state
  // (a.txt = "v4 dirty", b.txt present): two paths differ from the restored files.
  assert.equal(rolled.json.value.changedCount, 2)
  assert.equal(read('a.txt'), 'v1\n')
  assert.equal(exists('b.txt'), false)
  assert.equal(read('a.txt') === 'v4 dirty\n', false)

  // ── Test command, background run and result polling ───────────────────────
  let saved = await call('POST', '/test-command', { sessionId: 'sess-1', command: '  node -e "console.log(77)"  ' })
  assert.equal(saved.status, 200, JSON.stringify(saved.json))
  assert.equal(saved.json.value.testCommand, 'node -e "console.log(77)"')
  assert.equal((await call('POST', '/test-command', { sessionId: 'sess-1', command: 'x'.repeat(501) })).json.error.code, 'bad-command')
  assert.equal((await call('POST', '/test-command', { sessionId: 'sess-1', command: 123 })).json.error.code, 'bad-command')

  const run = await call('POST', '/test-run', { sessionId: 'sess-1' })
  assert.equal(run.status, 200, JSON.stringify(run.json))
  assert.equal(run.json.value.result.started, true)
  value = await waitFor(async () => {
    const current = await getState('sess-1')
    return current.lastRun && current.lastRun.status !== 'running' ? current : null
  })
  assert.equal(value.lastRun.status, 'passed')
  assert.equal(value.lastRun.exitCode, 0)
  assert.match(value.lastRun.output, /77/)
  assert.equal(value.lastRun.command, 'node -e "console.log(77)"')
  assert.ok(value.lastRun.durationMs >= 0)

  // One run per project: the second start is rejected with 409.
  await call('POST', '/test-command', { sessionId: 'sess-1', command: 'node -e "setTimeout(() => console.log(\'slow-done\'), 900)"' })
  const slow = await call('POST', '/test-run', { sessionId: 'sess-1' })
  assert.equal(slow.status, 200, JSON.stringify(slow.json))
  const conflict = await call('POST', '/test-run', { sessionId: 'sess-1' })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.json.error.code, 'run-in-progress')
  value = await waitFor(async () => {
    const current = await getState('sess-1')
    return current.lastRun && current.lastRun.status === 'passed' && /slow-done/.test(current.lastRun.output) ? current : null
  })
  assert.equal(value.lastRun.exitCode, 0)

  // ── Two-step clear: confirm is mandatory, settings survive ────────────────
  assert.equal((await call('POST', '/clear', { sessionId: 'sess-1' })).json.error.code, 'confirm-required')
  value = await getState('sess-1')
  assert.equal(value.snapshots.length, 4)
  const cleared = await call('POST', '/clear', { sessionId: 'sess-1', confirm: true })
  assert.equal(cleared.status, 200, JSON.stringify(cleared.json))
  assert.equal(cleared.json.value.result.cleared, 4)
  assert.equal(cleared.json.value.snapshots.length, 0)
  assert.equal(cleared.json.value.changedCount, null)
  assert.equal(cleared.json.value.testCommand, 'node -e "setTimeout(() => console.log(\'slow-done\'), 900)"')
  assert.equal(cleared.json.value.lastRun.status, 'passed')
  const projectKey = crypto.createHash('sha256').update(realProject).digest('hex')
  assert.equal(fs.existsSync(path.join(dataDir, 'repos', projectKey)), false, 'the shadow repo of this project is removed')
  assert.equal((await call('POST', '/clear', { sessionId: 'sess-1', confirm: true })).json.value.result.cleared, 0)

  // Clearing the test command disables running tests.
  saved = await call('POST', '/test-command', { sessionId: 'sess-1', command: '   ' })
  assert.equal(saved.json.value.testCommand, '')
  const noCommand = await call('POST', '/test-run', { sessionId: 'sess-1' })
  assert.equal(noCommand.status, 400)
  assert.equal(noCommand.json.error.code, 'no-command')

  // A new snapshot after clear works.
  const afterClear = await call('POST', '/snapshot', { sessionId: 'sess-1' })
  assert.equal(afterClear.json.value.result.created, true)
  assert.equal(afterClear.json.value.snapshots.length, 1)

  // ── Dispose removes the route and both hooks ──────────────────────────────
  for (const dispose of state.disposers.reverse()) dispose()
  assert.equal(state.route, null)
  assert.equal((listeners.get('agent/inbox/claimed') || []).length, 0)
  assert.equal((listeners.get('agent/pre-step') || []).length, 0)
})
