import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { createUsageService, apply, API_PREFIX, VERSION, inject } from '../index.js'
import { RATE_ERROR } from '../lib/pricing.js'
import { createStore } from '../lib/store.js'

// Every host test passes an explicit temporary dataDir; no test ever reads or
// writes ~/.dsh, the real plugin store, or the real DSH credential store.
function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-usage-host-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function utc(day, hours = 0, minutes = 0, seconds = 0, ms = 0) {
  return Date.UTC(2026, 11, day, hours, minutes, seconds, ms)
}

function usage(input = 1000, output = 300, cacheRead = 2000, cacheWrite = 500) {
  return { inputTokens: input, outputTokens: output, cacheReadTokens: cacheRead, cacheWriteTokens: cacheWrite, totalTokens: input + output + cacheRead + cacheWrite }
}

function messageEvent(seq, time, overrides = {}) {
  const source = { kind: 'model', provider: overrides.provider ?? 'deepseek-account', model: overrides.model ?? 'deepseek-flash' }
  return {
    type: overrides.type ?? 'assistant/message',
    seq,
    time,
    data: {
      turn: 1,
      step: 1,
      message: { role: 'assistant', source },
      usage: Object.prototype.hasOwnProperty.call(overrides, 'usage') ? overrides.usage : usage(),
      stream: [],
    },
  }
}

function streamRequest(overrides = {}) {
  return {
    sessionId: 's1',
    provider: 'deepseek-account',
    model: 'deepseek-flash',
    messages: [{ role: 'user', content: 'hi' }],
    ...overrides,
  }
}

function chunkList() {
  return [
    { type: 'block-start', index: 0, blockType: 'text' },
    { type: 'text-delta', index: 0, text: 'hello' },
    { type: 'finish', reason: { kind: 'stop' } },
  ]
}

async function drain(iterable) {
  const out = []
  for await (const chunk of iterable) out.push(chunk)
  return out
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(predicate, timeoutMs = 1500) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return true
    await wait(5)
  }
  return Boolean(predicate())
}

function createCtx(services = {}) {
  const listeners = {}
  const routes = []
  const disposers = []
  const ctx = {
    logger: { warn() {}, info() {} },
    webServer: { register(route) { routes.push(route); return () => { route.disposed = true } } },
    effect(fn, label) { const dispose = fn(); if (typeof dispose === 'function') disposers.push({ dispose, label }) },
    on(name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); return () => {} },
    get(name) { return services[name] },
    routes,
    listeners,
    disposers,
    services,
  }
  return ctx
}

function makeReq({ method = 'GET', url = '/api/dsh-usage/state', body, headers = {} } = {}) {
  const raw = body === undefined
    ? Buffer.alloc(0)
    : Buffer.isBuffer(body)
      ? body
      : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body), 'utf8')
  const req = Readable.from(raw.length > 0 ? [raw] : [])
  req.method = method
  req.url = url
  req.headers = { 'content-type': 'application/json', 'content-length': String(raw.length), ...headers }
  return req
}

function makeRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(status, headers) { this.statusCode = status; this.headers = headers || {} },
    end(chunk) {
      if (chunk !== undefined) this.body = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
    },
  }
}

async function request(service, options = {}) {
  const req = makeReq(options)
  const res = makeRes()
  await service.handleRequest(req, res)
  let json = null
  try { json = JSON.parse(res.body) } catch { /* not JSON */ }
  return { status: res.statusCode, headers: res.headers, json, text: res.body }
}

function jsonResponse(status, payload) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      if (payload instanceof Error) throw payload
      return payload
    },
  }
}

const BALANCE_PAYLOAD = {
  is_available: true,
  balance_infos: [
    { currency: 'CNY', total_balance: '100.00', granted_balance: '10.00', topped_up_balance: '90.00' },
    { currency: 'USD', total_balance: '5.00', granted_balance: '0.00', topped_up_balance: '5.00' },
  ],
}

const GRANTED = {
  kind: 'api-key',
  endpoint: 'https://api.deepseek.com/user/balance',
  headers: { authorization: 'Bearer sk-super-secret' },
}

function authService(calls, granted = GRANTED) {
  return {
    async authorize(request, signal) {
      calls.push({ request, signal })
      return granted
    },
  }
}

// ── apply() wiring ──────────────────────────────────────────────────────────

test('apply: registers the prefix route, both listeners and cleans everything up', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({})
  assert.equal(VERSION, '1.0.2')
  assert.deepEqual(inject, ['webServer'])
  apply(ctx, { dataDir: dir, debounceMs: 5 })
  assert.equal(ctx.routes.length, 1)
  assert.equal(ctx.routes[0].kind, 'prefix')
  assert.equal(ctx.routes[0].path, API_PREFIX)
  assert.equal(API_PREFIX, '/api/dsh-usage')
  assert.equal(typeof ctx.routes[0].handler, 'function')
  assert.equal(ctx.listeners['session/event'].length, 1)
  assert.equal(ctx.listeners['llm/stream'].length, 1)
  assert.equal(ctx.disposers.length, 2)
  assert.equal(ctx.disposers[0].label, 'dsh-usage: HTTP API')

  await wait(10) // let the background backfill settle after start()
  const res = makeRes()
  await ctx.routes[0].handler(makeReq({ url: '/api/dsh-usage/state' }), res)
  assert.equal(res.statusCode, 200)
  const parsed = JSON.parse(res.body)
  assert.equal(parsed.ok, true)
  assert.equal(parsed.value.version, '1.0.2')
  assert.equal(parsed.value.totals.calls, 0)
  assert.equal(parsed.value.syncing, false, 'without sessionQuery the backfill finishes at once')

  for (const { dispose } of ctx.disposers) dispose()
  assert.equal(ctx.routes[0].disposed, true)
  assert.equal(fs.existsSync(path.join(dir, 'data.json')), false, 'an empty store writes nothing')
})

// ── Backfill ────────────────────────────────────────────────────────────────

test('backfill: only DeepSeek assistant/message with usage, idempotent, one broken session does not stop the scan', async (t) => {
  const dir = tempDir(t)
  const snapshots = {
    s1: {
      session: { id: 's1' },
      events: [
        { type: 'user/message', seq: 2, time: utc(21, 1, 59), data: {} },
        messageEvent(3, utc(21, 2, 0), { usage: usage(100, 10, 0, 0) }), // expensive ×2
        messageEvent(4, utc(21, 2, 1), { provider: 'openai' }),
        messageEvent(5, utc(21, 2, 2), { provider: 'openrouter', model: 'deepseek-chat' }),
        messageEvent(6, utc(21, 2, 3), { usage: undefined }),
        messageEvent(7, utc(21, 5, 0), { provider: 'deepseek-official', model: 'deepseek-chat', usage: usage(50, 5, 10, 2) }), // cheap ×0.5
      ],
    },
    s2: {
      session: { id: 's2' },
      events: [messageEvent(1, utc(21, 0, 30), { usage: usage(10, 1, 0, 0) })], // cheap ×0.5
    },
  }
  const records = [{ header: { id: 's1' } }, { header: { id: 's2' } }, { header: { id: 's3' } }, { header: {} }]
  const readCalls = []
  const ctx = createCtx({
    sessionQuery: {
      listSessions: async () => records,
      readSession: async (id) => {
        readCalls.push(id)
        if (id === 's3') throw new Error('boom')
        return snapshots[id]
      },
    },
  })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, now: () => utc(21, 12) })
  t.after(() => service.dispose())
  const started = service.start()
  assert.equal(service.state().syncing, true, 'start() returns immediately and the state reports syncing')
  await started
  await service.whenSynced()
  const idle = service.state()
  assert.equal(idle.syncing, false)
  assert.deepEqual(idle.sync, { scanned: 4, total: 4, errors: 1 })
  assert.equal(idle.totals.calls, 3)
  const byKey = Object.fromEntries(service.store.getCalls().map((call) => [`${call.s}:${call.seq}`, call]))
  assert.equal(byKey['s1:3'].mult, 2)
  assert.equal(byKey['s1:3'].provider, 'deepseek-account')
  assert.equal(byKey['s1:7'].mult, 0.5)
  assert.equal(byKey['s1:7'].provider, 'deepseek-official')
  assert.equal(byKey['s2:1'].mult, 0.5)
  assert.equal(service.store.getWatermark('s1'), 7)
  assert.equal(service.store.getWatermark('s2'), 1)
  assert.equal(service.store.getWatermark('s3'), undefined)

  // Tokens: (100,10,0,0) + (50,5,10,2) + (10,1,0,0) = input 160, output 16, cacheRead 10, cacheWrite 2
  assert.deepEqual(idle.totals.tokens, { total: 188, input: 160, output: 16, cacheRead: 10, cacheWrite: 2, newInput: 162 })
  assert.ok(Math.abs(idle.totals.cacheHitRate - (10 / (10 + 160 + 2)) * 100) < 1e-12)

  // A second scan re-reads the sessions but never double-counts and keeps watermarks.
  readCalls.length = 0
  await service.backfill()
  assert.deepEqual(readCalls, ['s1', 's2', 's3'], 'the invalid header is skipped without a readSession call')
  assert.equal(service.state().totals.calls, 3)
  assert.equal(service.state().sync.errors, 1)
  assert.equal(service.store.flush(), true)
  const data = JSON.parse(fs.readFileSync(service.store.file, 'utf8'))
  assert.equal(data.calls.length, 3)
  assert.deepEqual(data.watermarks, { s1: 7, s2: 1 })
})

test('backfill: a missing sessionQuery is a calm no-op and never throws', async (t) => {
  const dir = tempDir(t)
  const logs = []
  const ctx = createCtx({})
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, logger: { warn: (m) => logs.push(m) } })
  t.after(() => service.dispose())
  await service.start()
  assert.equal(service.state().syncing, false)
  assert.equal(service.state().totals.calls, 0)
  assert.equal(logs.some((line) => line.includes('sessionQuery')), true)
  await service.backfill()
  assert.equal(service.state().syncing, false)
})

test('backfill: listSessions failure is counted, not thrown', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({ sessionQuery: { listSessions: async () => { throw new Error('disk unavailable') }, readSession: async () => ({ events: [] }) } })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5 })
  t.after(() => service.dispose())
  await service.backfill()
  assert.equal(service.state().syncing, false)
  assert.equal(service.state().totals.calls, 0)
  assert.equal(service.state().sync.errors, 1)
})

test('backfill never overwrites a live record whose tariff was fixed at request start', async (t) => {
  const dir = tempDir(t)
  let clock = utc(21, 0, 59, 30) // cheap
  const event = messageEvent(5, utc(21, 1, 0, 5)) // event time is in the expensive window
  const ctx = createCtx({
    sessionQuery: {
      listSessions: async () => [{ header: { id: 's1' } }],
      readSession: async () => ({ events: [event] }),
    },
  })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, now: () => clock })
  t.after(() => service.dispose())

  const stream = service.onLlmStream(streamRequest(), () => (async function* () { yield* chunkList() })())
  await drain(stream)
  clock = utc(21, 1, 0, 5)
  service.onSessionEvent({ id: 's1' }, event)
  assert.equal(service.store.getCalls()[0].mult, 0.5, 'live capture uses the tariff at request start')

  await service.backfill()
  assert.equal(service.store.getCallCount(), 1)
  assert.equal(service.store.getCalls()[0].mult, 0.5, 'the start-fixed live tariff survives the backfill')
  assert.equal(service.store.getWatermark('s1'), 5)
  assert.equal(service.state().totals.calls, 1)
})

// ── Live capture ────────────────────────────────────────────────────────────

test('live session/event: records DeepSeek usage once, falls back to event-time tariff, ignores everything else', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({})
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, now: () => utc(21, 2, 0) })
  t.after(() => service.dispose())
  service.onSessionEvent({ id: 'live' }, messageEvent(10, utc(21, 2, 0))) // 02:00 UTC → ×2
  service.onSessionEvent({ id: 'live' }, messageEvent(10, utc(21, 2, 0))) // duplicate
  service.onSessionEvent({ id: 'live' }, messageEvent(11, utc(21, 5, 0), { usage: usage(0, 0, 0, 0) })) // 05:00 UTC → ×0.5
  service.onSessionEvent({ id: 'live' }, messageEvent(12, utc(21, 2, 0), { type: 'assistant/attempt' }))
  service.onSessionEvent({ id: 'live' }, messageEvent(13, utc(21, 2, 0), { provider: 'openai' }))
  service.onSessionEvent({ id: 'live' }, messageEvent(14, utc(21, 2, 0), { usage: { inputTokens: -1, outputTokens: 1 } }))
  service.onSessionEvent({ id: 'live' }, messageEvent(15, utc(21, 2, 0), { usage: undefined }))
  service.onSessionEvent({}, messageEvent(16, utc(21, 2, 0)))
  service.onSessionEvent(null, messageEvent(17, utc(21, 2, 0)))
  service.onSessionEvent({ id: 'live' }, null)
  service.onSessionEvent({ id: 'live' }, { type: 'assistant/message', seq: 18, time: utc(21, 2, 0), data: null })

  const state = service.state()
  assert.equal(state.totals.calls, 2)
  const calls = service.store.getCalls()
  assert.deepEqual(calls.map((call) => call.mult), [2, 0.5])
  assert.deepEqual(calls.map((call) => call.seq), [10, 11])
  assert.equal(calls[0].provider, 'deepseek-account')
  assert.equal(calls[0].u.cacheWrite, 500)
  assert.equal(calls[1].u.total, undefined, 'stored records keep only the four counters')

  // First call cost: (2000*0.028 + 1000*0.28 + 500*0.28 + 300*0.42)/1e6*2 = 0.001204 USD
  assert.ok(Math.abs(state.totals.usd - 0.001204) < 1e-12)
  assert.ok(Math.abs(state.totals.rub - 0.001204 * 83) < 1e-9)
  assert.equal(state.totals.tokens.total, 3800)
  assert.equal(state.totals.tokens.newInput, 1500)
  assert.equal(state.totals.tokens.cacheRead, 2000)
  assert.equal(state.totals.tokens.output, 300)
  assert.ok(Math.abs(state.totals.cacheHitRate - (2000 / 3500) * 100) < 1e-12)
})

test('llm/stream: transparent pass-through; tariff is taken from the request start, FIFO per route', async (t) => {
  const dir = tempDir(t)
  let clock = utc(21, 0, 59, 0) // cheap
  const ctx = createCtx({})
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, now: () => clock })
  t.after(() => service.dispose())

  const chunks = chunkList()
  const first = service.onLlmStream(streamRequest(), () => (async function* () { for (const c of chunks) yield c })())
  assert.equal(service.pendingCount, 1)
  const drained = await drain(first)
  assert.deepEqual(drained, chunks)
  assert.equal(drained[0], chunks[0], 'chunk objects are passed through untouched')
  assert.equal(drained[1].text, 'hello')

  clock = utc(21, 1, 0, 30) // expensive
  const second = service.onLlmStream(streamRequest({ model: 'deepseek-chat' }), () => (async function* () { yield* chunkList() })())
  await drain(second)
  clock = utc(21, 1, 0, 40)
  assert.equal(service.pendingCount, 2)

  // First message in the session belongs to the first (model deepseek-flash) start @ 00:59 → ×0.5.
  service.onSessionEvent({ id: 's1' }, messageEvent(1, utc(21, 1, 0, 40)))
  // Second message for deepseek-flash has no ticket left → event-time tariff ×2.
  service.onSessionEvent({ id: 's1' }, messageEvent(2, utc(21, 1, 0, 50)))
  // Message for deepseek-chat consumes the second ticket @ 01:00:30 → ×2.
  service.onSessionEvent({ id: 's1' }, messageEvent(3, utc(21, 1, 1, 0), { model: 'deepseek-chat' }))
  const calls = service.store.getCalls()
  assert.deepEqual(calls.map((call) => call.seq), [1, 2, 3])
  assert.deepEqual(calls.map((call) => call.mult), [0.5, 2, 2])
  assert.equal(service.pendingCount, 0)

  // FIFO when two starts share the same route before the message arrives.
  clock = utc(22, 0, 59, 0) // cheap
  await drain(service.onLlmStream(streamRequest(), () => (async function* () { yield* chunkList() })()))
  clock = utc(22, 1, 0, 20) // expensive
  await drain(service.onLlmStream(streamRequest(), () => (async function* () { yield* chunkList() })()))
  service.onSessionEvent({ id: 's1' }, messageEvent(4, utc(22, 1, 0, 30)))
  service.onSessionEvent({ id: 's1' }, messageEvent(5, utc(22, 1, 0, 40)))
  assert.deepEqual(service.store.getCalls().slice(3).map((call) => call.mult), [0.5, 2])
})

test('llm/stream: errors, upstream cancellation and expired tickets fall back to the event-time tariff', async (t) => {
  const dir = tempDir(t)
  let clock = utc(21, 0, 58, 0) // cheap
  const ctx = createCtx({})
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, now: () => clock })
  t.after(() => service.dispose())

  // Synchronous throw from next() is propagated unchanged and leaves no ticket.
  const syncError = new Error('next failed')
  assert.throws(() => service.onLlmStream(streamRequest(), () => { throw syncError }), (error) => error === syncError)
  assert.equal(service.pendingCount, 0)

  // An upstream stream error is propagated unchanged and drops the ticket.
  const upstreamError = new Error('upstream boom')
  const failing = service.onLlmStream(streamRequest(), () => (async function* () { yield chunkList()[0]; throw upstreamError })())
  await assert.rejects(async () => { for await (const chunk of failing) void chunk }, (error) => error === upstreamError)
  assert.equal(service.pendingCount, 0)

  // Consumer cancellation calls upstream return() and drops the ticket.
  let closed = false
  const cancellable = service.onLlmStream(streamRequest(), () => (async function* () {
    try { yield chunkList()[0]; yield chunkList()[1] } finally { closed = true }
  })())
  for await (const chunk of cancellable) { void chunk; break }
  assert.equal(closed, true)
  assert.equal(service.pendingCount, 0)

  // No ticket is left, so a message in the expensive window uses its own time.
  clock = utc(21, 1, 0, 10)
  service.onSessionEvent({ id: 's1' }, messageEvent(1, utc(21, 1, 0, 10)))
  assert.equal(service.store.getCalls()[0].mult, 2)

  // A normally finished ticket expires after 10 minutes instead of poisoning a later call.
  clock = utc(22, 0, 30, 0) // cheap
  await drain(service.onLlmStream(streamRequest(), () => (async function* () { yield* chunkList() })()))
  assert.equal(service.pendingCount, 1)
  clock = utc(22, 0, 41, 0) // 11 minutes later, still cheap
  service.onSessionEvent({ id: 's1' }, messageEvent(2, utc(22, 0, 41, 0)))
  assert.equal(service.pendingCount, 0)
  assert.equal(service.store.getCalls()[1].mult, 0.5, 'the expired ticket did not apply')

  // A cheap-looking stale ticket cannot mis-price an expensive message after expiry.
  clock = utc(23, 0, 50, 0) // cheap
  await drain(service.onLlmStream(streamRequest(), () => (async function* () { yield* chunkList() })()))
  clock = utc(23, 1, 5, 0) // expired, now expensive
  service.onSessionEvent({ id: 's1' }, messageEvent(3, utc(23, 1, 5, 0)))
  assert.equal(service.store.getCalls()[2].mult, 2)
  assert.equal(service.pendingCount, 0)
})

test('llm/stream: non-DeepSeek routes and requests without a session pass straight through untouched', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({})
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5 })
  t.after(() => service.dispose())
  const raw1 = (async function* () { yield* chunkList() })()
  const returned1 = service.onLlmStream(streamRequest({ provider: 'openai' }), () => raw1)
  assert.equal(returned1, raw1, 'the original iterable is returned, not wrapped')
  const raw2 = (async function* () { yield* chunkList() })()
  const returned2 = service.onLlmStream(streamRequest({ sessionId: undefined }), () => raw2)
  assert.equal(returned2, raw2)
  const raw3 = (async function* () { yield* chunkList() })()
  const returned3 = service.onLlmStream(null, () => raw3)
  assert.equal(returned3, raw3)
  assert.equal(service.pendingCount, 0)
  assert.deepEqual(await drain(returned1), chunkList())
})

test('llm/stream: custom providers config includes the matched routes', async (t) => {
  const dir = tempDir(t)
  let clock = utc(21, 1, 30, 0) // expensive
  const ctx = createCtx({})
  const service = createUsageService(ctx, { providers: ['DeepSeek', 'my-gateway'] }, { dataDir: dir, debounceMs: 5, now: () => clock })
  t.after(() => service.dispose())
  await drain(service.onLlmStream(streamRequest({ provider: 'my-gateway', model: 'deepseek-v4' }), () => (async function* () { yield* chunkList() })()))
  service.onSessionEvent({ id: 's1' }, messageEvent(1, utc(21, 1, 31, 0), { provider: 'my-gateway', model: 'deepseek-v4' }))
  assert.equal(service.store.getCallCount(), 1)
  assert.equal(service.store.getCalls()[0].mult, 2)
  // An unconfigured non-matching route is ignored even when it mentions deepseek in the model.
  service.onSessionEvent({ id: 's1' }, messageEvent(2, utc(21, 1, 32, 0), { provider: 'openrouter', model: 'deepseek-chat' }))
  assert.equal(service.store.getCallCount(), 1)
})

// ── Balance ─────────────────────────────────────────────────────────────────

test('balance: no key → unavailable without any network request and never a fake zero', async (t) => {
  const dir = tempDir(t)
  let networkCalls = 0
  const ctx = createCtx({ credentials: { resolve: async () => undefined, set: async () => {} } })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, fetchImpl: async () => { networkCalls++; return jsonResponse(200, BALANCE_PAYLOAD) } })
  t.after(() => service.dispose())
  const balance = await service.refreshBalance()
  assert.equal(balance.status, 'unavailable')
  assert.equal(balance.reason, 'no-key')
  assert.equal(typeof balance.error, 'string')
  assert.equal(balance.error.length > 0, true)
  assert.equal('usd' in balance, false)
  assert.equal('rub' in balance, false)
  assert.equal(networkCalls, 0)
  const state = service.state()
  assert.equal(state.balance.status, 'unavailable')
  assert.equal(state.totals.rub, 0, 'spending totals stay real zeros, the balance is not zeroed')
})

test('balance: deepseekAuth path sends its headers to its endpoint, converts CNY/USD and never leaks the key', async (t) => {
  const dir = tempDir(t)
  const authCalls = []
  let credentialReads = 0
  let clock = utc(21, 12, 0)
  const fetchCalls = []
  let nextFetch = async (url, init) => jsonResponse(200, BALANCE_PAYLOAD)
  const ctx = createCtx({
    deepseekAuth: authService(authCalls),
    credentials: {
      resolve: async () => { credentialReads++; return { value: 'should-not-be-read', source: 'env' } },
      set: async () => {},
    },
  })
  const service = createUsageService(ctx, {}, {
    dataDir: dir, debounceMs: 5, now: () => clock,
    fetchImpl: (url, init) => { fetchCalls.push({ url, init }); return nextFetch(url, init) },
  })
  t.after(() => service.dispose())

  const view = await service.refreshBalance()
  assert.equal(view.status, 'ok')
  assert.equal(view.isAvailable, true)
  assert.equal(view.updatedAt, clock)
  assert.ok(Math.abs(view.usd - (5 + 1200 / 83)) < 1e-12)
  assert.ok(Math.abs(view.rub - 1615) < 1e-9)
  assert.ok(Math.abs(view.rub - view.usd * 83) < 1e-9)
  assert.equal(view.items.length, 2)
  assert.deepEqual(view.infos[0], { currency: 'CNY', total: 100, granted: 10, toppedUp: 90 })
  assert.equal(credentialReads, 0, 'the preferred auth service alone resolves the key')
  assert.equal(authCalls.length, 1)
  const authRequest = authCalls[0].request
  assert.deepEqual(authRequest, {
    consumer: 'dsh-usage',
    accepts: ['api-key'],
    billing: 'api-key',
    destination: { url: 'https://api.deepseek.com/user/balance' },
    apiKeyHeaders: ['authorization'],
  })
  assert.equal(authCalls[0].signal instanceof AbortSignal, true)
  assert.equal(fetchCalls.length, 1)
  assert.equal(fetchCalls[0].url, 'https://api.deepseek.com/user/balance')
  assert.equal(fetchCalls[0].init.method, 'GET')
  assert.equal(fetchCalls[0].init.redirect, 'error')
  assert.equal(fetchCalls[0].init.headers.authorization, 'Bearer sk-super-secret')
  assert.equal(fetchCalls[0].init.headers.accept, 'application/json')
  assert.equal(fetchCalls[0].init.signal instanceof AbortSignal, true)

  const state = service.state()
  assert.equal(state.balance.status, 'ok')
  assert.ok(Math.abs(state.balance.rub - 1615) < 1e-9)
  const serialized = JSON.stringify(state)
  assert.equal(serialized.includes('sk-super-secret'), false, 'the key never appears in state')
  assert.equal(serialized.includes('should-not-be-read'), false)

  // Editing rates recomputes the displayed balance immediately from the raw infos.
  const saved = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: { usdRub: 90, cnyRub: 15 } })
  assert.equal(saved.status, 200)
  // USD = 5 + 100*15/90 = 21.6666…; RUB = 5*90 + 100*15 = 1950 exactly.
  assert.ok(Math.abs(saved.json.value.balance.usd - (5 + 1500 / 90)) < 1e-12)
  assert.ok(Math.abs(saved.json.value.balance.rub - 1950) < 1e-9)
  assert.equal(fetchCalls.length, 1, 'a rate edit does not call the balance API')

  // Failure after success keeps the last good amounts and the last success time.
  clock = utc(21, 12, 5)
  nextFetch = async () => { throw new TypeError('fetch failed') }
  const networkError = await service.refreshBalance()
  assert.equal(networkError.status, 'error')
  assert.equal(networkError.reason, 'network')
  assert.equal(networkError.updatedAt, utc(21, 12, 0))
  assert.equal(networkError.failedAt, utc(21, 12, 5))
  assert.equal(networkError.infos.length, 2)
  assert.ok(Math.abs(networkError.rub - 1950) < 1e-9)

  nextFetch = async () => jsonResponse(401, {})
  const unauthorized = await service.refreshBalance()
  assert.equal(unauthorized.status, 'error')
  assert.equal(unauthorized.reason, 'auth')
  assert.equal(unauthorized.error.includes('401'), true)
  assert.equal(JSON.stringify(unauthorized).includes('sk-super-secret'), false)

  nextFetch = async () => jsonResponse(503, {})
  const serverError = await service.refreshBalance()
  assert.equal(serverError.status, 'error')
  assert.equal(serverError.reason, 'http')
  assert.equal(serverError.error.includes('503'), true)

  nextFetch = async () => jsonResponse(200, { unexpected: true })
  const payloadError = await service.refreshBalance()
  assert.equal(payloadError.status, 'error')
  assert.equal(payloadError.reason, 'payload')

  nextFetch = async () => jsonResponse(200, new SyntaxError('not json'))
  const brokenJson = await service.refreshBalance()
  assert.equal(brokenJson.reason, 'payload')
  assert.equal(brokenJson.error, 'DeepSeek вернул неожиданный ответ.')

  // The failure cache is persisted; a restart shows the same error without retrying.
  assert.equal(service.store.flush(), true)
  const data = JSON.parse(fs.readFileSync(service.store.file, 'utf8'))
  assert.equal(data.balance.status, 'error')
  assert.equal(data.balance.updatedAt, utc(21, 12, 0))
  assert.equal(fs.readFileSync(service.store.file, 'utf8').includes('sk-super-secret'), false, 'the key is never written to data.json')
})

test('balance: falls back to credentials.resolve(\'DEEPSEEK_API_KEY\') when deepseekAuth is absent or yields nothing', async (t) => {
  const dir = tempDir(t)
  const refs = []
  const calls = []
  let nextFetch = async (url, init) => { calls.push({ url, init }); return jsonResponse(200, BALANCE_PAYLOAD) }
  const ctx = createCtx({
    credentials: {
      resolve: async (ref) => { refs.push(ref); return { value: '  sk-fallback  ', source: 'env' } },
    },
  })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, fetchImpl: (url, init) => nextFetch(url, init) })
  t.after(() => service.dispose())
  const view = await service.refreshBalance()
  assert.equal(view.status, 'ok')
  assert.deepEqual(refs, ['DEEPSEEK_API_KEY'])
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://api.deepseek.com/user/balance')
  assert.equal(calls[0].init.headers.authorization, 'Bearer sk-fallback')

  const dir2 = tempDir(t)
  const refs2 = []
  const authCalls = []
  const ctx2 = createCtx({
    deepseekAuth: authService(authCalls, null), // the auth service has no credential for this request
    credentials: { resolve: async (ref) => { refs2.push(ref); return { value: 'sk-second', source: 'env' } } },
  })
  const service2 = createUsageService(ctx2, {}, {
    dataDir: dir2, debounceMs: 5,
    fetchImpl: async (url, init) => { calls.push({ url, init }); return jsonResponse(200, BALANCE_PAYLOAD) },
  })
  t.after(() => service2.dispose())
  const view2 = await service2.refreshBalance()
  assert.equal(view2.status, 'ok')
  assert.equal(authCalls.length, 1)
  assert.deepEqual(refs2, ['DEEPSEEK_API_KEY'])
  assert.equal(calls[1].init.headers.authorization, 'Bearer sk-second')

  // A throwing deepseekAuth degrades to the credential reference as well.
  const dir3 = tempDir(t)
  const ctx3 = createCtx({
    deepseekAuth: { authorize: async () => { throw new Error('UNRESOLVED_CONNECTION') } },
    credentials: { resolve: async () => ({ value: 'sk-third', source: 'env' }) },
  })
  const service3 = createUsageService(ctx3, {}, {
    dataDir: dir3, debounceMs: 5,
    fetchImpl: async (url, init) => { calls.push({ url, init }); return jsonResponse(200, BALANCE_PAYLOAD) },
  })
  t.after(() => service3.dispose())
  const view3 = await service3.refreshBalance()
  assert.equal(view3.status, 'ok')
  assert.equal(calls[2].init.headers.authorization, 'Bearer sk-third')
})

test('balance: a throwing credential store is reported as unavailable, not as a crash', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({ credentials: { resolve: async () => { throw new Error('store locked') } } })
  const service = createUsageService(ctx, { dataDir: dir }, { dataDir: dir, debounceMs: 5, logger: { warn() {} } })
  t.after(() => service.dispose())
  const view = await service.refreshBalance()
  assert.equal(view.status, 'unavailable')
  assert.equal(view.reason, 'no-key')
})

test('balance: one in-flight refresh is shared and the first GET /state without cache auto-refreshes exactly once', async (t) => {
  const dir = tempDir(t)
  const gate = deferred()
  const authCalls = []
  let fetchCount = 0
  const ctx = createCtx({
    deepseekAuth: authService(authCalls),
    credentials: { resolve: async () => undefined, set: async () => {} },
  })
  const service = createUsageService(ctx, {}, {
    dataDir: dir, debounceMs: 5,
    fetchImpl: async () => { fetchCount++; await gate.promise; return jsonResponse(200, BALANCE_PAYLOAD) },
  })
  t.after(() => service.dispose())

  const first = await request(service, { method: 'GET', url: '/api/dsh-usage/state' })
  assert.equal(first.status, 200)
  assert.equal(first.json.value.balance.status, 'loading', 'GET /state never blocks on the network')
  await wait(10)
  assert.equal(fetchCount, 1, 'the first GET started exactly one background refresh')
  assert.equal(authCalls.length, 1)

  const secondGet = await request(service, { method: 'GET', url: '/api/dsh-usage/state' })
  assert.equal(secondGet.json.value.balance.status, 'loading')
  await wait(10)
  assert.equal(fetchCount, 1, 'polling /state does not start additional refreshes')
  assert.equal(authCalls.length, 1)

  // A concurrent POST joins the same in-flight promise instead of issuing a second request.
  const pendingPost = request(service, { method: 'POST', url: '/api/dsh-usage/balance/refresh', body: {} })
  await wait(10)
  assert.equal(fetchCount, 1)
  gate.resolve()
  const post = await pendingPost
  const thirdGet = await request(service, { method: 'GET', url: '/api/dsh-usage/state' })
  assert.equal(post.status, 200)
  assert.equal(post.json.value.balance.status, 'ok')
  assert.equal(thirdGet.json.value.balance.status, 'ok')
  assert.equal(fetchCount, 1)

  // A cached balance survives a restart and no longer auto-refreshes.
  service.dispose()
  let newFetchCount = 0
  const freshAuthCalls = []
  const service2 = createUsageService(createCtx({
    deepseekAuth: authService(freshAuthCalls),
    credentials: { resolve: async () => undefined, set: async () => {} },
  }), {}, {
    dataDir: dir, debounceMs: 5,
    fetchImpl: async () => { newFetchCount++; return jsonResponse(200, BALANCE_PAYLOAD) },
  })
  t.after(() => service2.dispose())
  const afterRestart = await request(service2, { method: 'GET', url: '/api/dsh-usage/state' })
  assert.equal(afterRestart.json.value.balance.status, 'ok')
  await wait(20)
  assert.equal(newFetchCount, 0, 'a cached balance is not refreshed automatically')
  assert.equal(freshAuthCalls.length, 0)
})

test('balance: a failed automatic refresh is cached and is not retried in a loop', async (t) => {
  const dir = tempDir(t)
  let fetchCount = 0
  const ctx = createCtx({
    deepseekAuth: authService([], GRANTED),
    credentials: { resolve: async () => undefined, set: async () => {} },
  })
  const service = createUsageService(ctx, {}, {
    dataDir: dir, debounceMs: 5,
    fetchImpl: async () => { fetchCount++; return jsonResponse(500, {}) },
  })
  t.after(() => service.dispose())
  const first = await request(service, { method: 'GET', url: '/api/dsh-usage/state' })
  assert.equal(first.json.value.balance.status, 'loading')
  assert.equal(await waitFor(() => service.state().balance.status === 'error'), true)
  assert.equal(fetchCount, 1)
  for (let i = 0; i < 3; i++) {
    const again = await request(service, { method: 'GET', url: '/api/dsh-usage/state' })
    assert.equal(again.json.value.balance.status, 'error')
    assert.equal(again.json.value.balance.reason, 'http')
  }
  await wait(20)
  assert.equal(fetchCount, 1, 'repeated GET /state never retries a failed automatic refresh')
})

// ── API key form ────────────────────────────────────────────────────────────

test('POST /key: saves the trimmed key in credentials, refreshes the balance, never echoes or stores the key', async (t) => {
  const dir = tempDir(t)
  const saved = []
  let current = undefined
  const fetchCalls = []
  const ctx = createCtx({
    credentials: {
      resolve: async () => (current ? { value: current, source: 'stored' } : undefined),
      set: async (ref, value) => { saved.push({ ref, value }); current = value },
    },
  })
  const service = createUsageService(ctx, {}, {
    dataDir: dir, debounceMs: 5, now: () => utc(21, 12, 0),
    fetchImpl: async (url, init) => { fetchCalls.push({ url, init }); return jsonResponse(200, BALANCE_PAYLOAD) },
  })
  t.after(() => service.dispose())

  const withoutKey = await service.refreshBalance()
  assert.equal(withoutKey.status, 'unavailable')

  const secret = 'sk-new-key-123'
  const response = await request(service, { method: 'POST', url: '/api/dsh-usage/key', body: { key: `  ${secret}  ` } })
  assert.equal(response.status, 200)
  assert.equal(response.json.ok, true)
  assert.deepEqual(saved, [{ ref: 'DEEPSEEK_API_KEY', value: secret }])
  assert.equal(response.json.value.balance.status, 'ok')
  assert.equal(fetchCalls.length, 1)
  assert.equal(fetchCalls[0].init.headers.authorization, 'Bearer ' + secret)
  assert.equal(response.text.includes(secret), false, 'the response must not echo the key')
  assert.equal(response.json.value.balance.infos.length, 2)

  const invalid = await request(service, { method: 'POST', url: '/api/dsh-usage/key', body: { key: 'sk bad key' } })
  assert.equal(invalid.status, 400)
  assert.equal(invalid.json.error.code, 'bad-key')
  assert.equal(saved.length, 1, 'an invalid key never reaches the credential store')

  const empty = await request(service, { method: 'POST', url: '/api/dsh-usage/key', body: {} })
  assert.equal(empty.status, 400)
  assert.equal(empty.json.error.code, 'bad-key')

  const flush = service.store.flush()
  assert.equal(flush, true)
  const file = fs.readFileSync(service.store.file, 'utf8')
  assert.equal(file.includes(secret), false, 'the key is never written into data.json')
  assert.equal(file.includes('sk bad key'), false)
})

test('POST /key: a refresh already in flight for the old credential does not mask the new key', async (t) => {
  const dir = tempDir(t)
  const gate = deferred()
  let current = 'sk-old-key'
  let firstCall = true
  const fetchHeaders = []
  const ctx = createCtx({
    deepseekAuth: {
      async authorize() {
        // The first call resolves its header (the old key) before blocking, so
        // it stays an in-flight request with the old credential.
        const isFirst = firstCall
        if (firstCall) firstCall = false
        const headers = { authorization: 'Bearer ' + (isFirst ? 'sk-old-key' : current) }
        if (isFirst) await gate.promise
        return { kind: 'api-key', endpoint: 'https://api.deepseek.com/user/balance', headers }
      },
    },
    credentials: {
      resolve: async () => ({ value: current, source: 'stored' }),
      set: async (ref, value) => { current = value },
    },
  })
  const service = createUsageService(ctx, {}, {
    dataDir: dir, debounceMs: 5,
    fetchImpl: async (url, init) => {
      fetchHeaders.push(init.headers.authorization)
      return jsonResponse(init.headers.authorization === 'Bearer sk-new-key' ? 200 : 401, BALANCE_PAYLOAD)
    },
  })
  t.after(() => service.dispose())

  const started = service.refreshBalance() // in flight with the old key, waiting inside authorize
  await wait(5)
  const saving = request(service, { method: 'POST', url: '/api/dsh-usage/key', body: { key: 'sk-new-key' } })
  await wait(5)
  gate.resolve()
  const [oldView, saved] = await Promise.all([started, saving])
  assert.equal(oldView.status, 'error')
  assert.equal(oldView.reason, 'auth')
  assert.equal(saved.status, 200)
  assert.equal(saved.json.value.balance.status, 'ok')
  assert.deepEqual(fetchHeaders, ['Bearer sk-old-key', 'Bearer sk-new-key'], 'the new key gets its own fresh attempt')
  assert.equal(saved.text.includes('sk-new-key'), false)
})

test('POST /key: no credentials service → 409, failing store → 500, both with a clear Russian message', async (t) => {
  const dir = tempDir(t)
  const withoutService = createUsageService(createCtx({}), { dataDir: dir }, { dataDir: dir, debounceMs: 5, logger: { warn() {} } })
  t.after(() => withoutService.dispose())
  const missing = await request(withoutService, { method: 'POST', url: '/api/dsh-usage/key', body: { key: 'sk-test-123' } })
  assert.equal(missing.status, 409)
  assert.equal(missing.json.ok, false)
  assert.equal(missing.json.error.code, 'credentials-unavailable')
  assert.equal(missing.json.error.message.length > 0, true)

  const dir2 = tempDir(t)
  const failing = createUsageService(createCtx({ credentials: { set: async () => { throw new Error('disk full') } } }), { dataDir: dir2 }, { dataDir: dir2, debounceMs: 5, logger: { warn() {} } })
  t.after(() => failing.dispose())
  const failed = await request(failing, { method: 'POST', url: '/api/dsh-usage/key', body: { key: 'sk-test-123' } })
  assert.equal(failed.status, 500)
  assert.equal(failed.json.error.code, 'key-save-failed')
  assert.equal(failed.text.includes('sk-test-123'), false)
  assert.equal(failed.text.includes('disk full'), false, 'internal error text is not leaked')
})

// ── Rates ───────────────────────────────────────────────────────────────────

test('POST /rates: validates, recalculates aggregates immediately, persists and survives a restart', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({})
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5, now: () => utc(21, 2, 0) })
  t.after(() => service.dispose())
  service.onSessionEvent({ id: 's1' }, messageEvent(1, utc(21, 2, 0))) // 0.001204 USD at ×2
  const initial = service.state()
  assert.equal(initial.rates.usdRub, 83)
  assert.equal(initial.rates.cnyRub, 12)
  assert.deepEqual(initial.prices, {
    cacheReadUsd: 0.028, inputUsd: 0.28, outputUsd: 0.42, cacheWriteUsd: 0.28,
    priceNote: '21.12.2026', providers: ['deepseek'],
  })
  assert.ok(Math.abs(initial.totals.usd - 0.001204) < 1e-12)
  assert.ok(Math.abs(initial.totals.rub - 0.001204 * 83) < 1e-9)

  const updated = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: { usdRub: 91.5, cnyRub: 13.5 } })
  assert.equal(updated.status, 200)
  assert.deepEqual(updated.json.value.rates, { usdRub: 91.5, cnyRub: 13.5 })
  assert.ok(Math.abs(updated.json.value.totals.rub - 0.001204 * 91.5) < 1e-12)
  assert.ok(Math.abs(updated.json.value.totals.cny - (0.001204 * 91.5) / 13.5) < 1e-12)
  assert.ok(Math.abs(updated.json.value.totals.usd - 0.001204) < 1e-12, 'USD cost does not depend on rates')

  const partial = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: { cnyRub: 14 } })
  assert.equal(partial.status, 200)
  assert.deepEqual(partial.json.value.rates, { usdRub: 91.5, cnyRub: 14 })

  const badBodies = [
    JSON.stringify({ usdRub: -1 }),
    JSON.stringify({ usdRub: 0 }),
    JSON.stringify({ cnyRub: 10001 }),
    JSON.stringify({ usdRub: 'abc' }),
    JSON.stringify({ usdRub: '' }),
    JSON.stringify({ usdRub: null }),
    JSON.stringify({ cnyRub: true }),
    '{"usdRub": 1e999, "cnyRub": 12}',
  ]
  for (const rawBody of badBodies) {
    const bad = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: rawBody })
    assert.equal(bad.status, 400, `expected 400 for ${rawBody}`)
    assert.equal(bad.json.ok, false)
    assert.equal(bad.json.error.code, 'bad-rates')
    assert.equal(bad.json.error.message, RATE_ERROR)
  }
  assert.deepEqual(service.state().rates, { usdRub: 91.5, cnyRub: 14 }, 'rejected updates leave the current rates untouched')

  assert.equal(service.store.flush(), true)
  const data = JSON.parse(fs.readFileSync(service.store.file, 'utf8'))
  assert.deepEqual(data.settings, { usdRub: 91.5, cnyRub: 14 })

  // Persisted user rates win over config defaults on the next start.
  const restarted = createUsageService(createCtx({}), { usdRub: 1, cnyRub: 1, inputUsd: 0.5 }, { dataDir: dir, debounceMs: 5 })
  t.after(() => restarted.dispose())
  const stateAfterRestart = restarted.state()
  assert.deepEqual(stateAfterRestart.rates, { usdRub: 91.5, cnyRub: 14 })
  assert.equal(stateAfterRestart.prices.inputUsd, 0.5)
  assert.equal(stateAfterRestart.prices.cacheWriteUsd, 0.5, 'cacheWrite follows the configured input price')
  assert.equal(stateAfterRestart.totals.calls, 1)
})

test('config: prices, providers and priceNote are configurable; invalid values fall back to defaults', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({})
  const service = createUsageService(ctx, {
    usdRub: 95, cnyRub: 13.5, inputUsd: 1, outputUsd: 2, cacheReadUsd: 0.1, priceNote: '01.01.2027', providers: ['DeepSeek', 'proxy'],
  }, { dataDir: dir, debounceMs: 5, now: () => utc(21, 5, 0) })
  t.after(() => service.dispose())
  service.onSessionEvent({ id: 's1' }, messageEvent(1, utc(21, 5, 0), {
    provider: 'proxy', model: 'deepseek-v4',
    usage: usage(1000000, 1000000, 1000000, 0),
  }))
  const state = service.state()
  assert.deepEqual(state.rates, { usdRub: 95, cnyRub: 13.5 })
  assert.deepEqual(state.prices, {
    cacheReadUsd: 0.1, inputUsd: 1, outputUsd: 2, cacheWriteUsd: 1,
    priceNote: '01.01.2027', providers: ['deepseek', 'proxy'],
  })
  // (1M cache * 0.1 + 1M input * 1 + 1M output * 2) / 1M * 0.5 = 1.55
  assert.ok(Math.abs(state.totals.usd - 1.55) < 1e-12)
  assert.ok(Math.abs(state.totals.rub - 1.55 * 95) < 1e-12)

  const bad = createUsageService(createCtx({}), { usdRub: -10, cnyRub: Number.NaN, inputUsd: -1, outputUsd: 'nope', cacheReadUsd: Infinity, priceNote: '', providers: [] }, { dataDir: tempDir(t), debounceMs: 5 })
  t.after(() => bad.dispose())
  const defaults = bad.state()
  assert.deepEqual(defaults.rates, { usdRub: 83, cnyRub: 12 })
  assert.equal(defaults.prices.inputUsd, 0.28)
  assert.equal(defaults.prices.outputUsd, 0.42)
  assert.equal(defaults.prices.cacheReadUsd, 0.028)
  assert.equal(defaults.prices.priceNote, '21.12.2026')
  assert.deepEqual(defaults.prices.providers, ['deepseek'])
})

// ── HTTP robustness ─────────────────────────────────────────────────────────

test('HTTP: 404, 405 with Allow, malformed JSON, non-object body and oversized bodies', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({ credentials: { resolve: async () => undefined, set: async () => {} } })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5 })
  t.after(() => service.dispose())

  const missing = await request(service, { method: 'GET', url: '/api/dsh-usage/nope' })
  assert.equal(missing.status, 404)
  assert.equal(missing.json.ok, false)
  assert.equal(missing.json.error.code, 'not-found')
  assert.equal(typeof missing.json.error.message, 'string')

  const wrongGet = await request(service, { method: 'GET', url: '/api/dsh-usage/rates' })
  assert.equal(wrongGet.status, 405)
  assert.equal(wrongGet.json.error.code, 'method-not-allowed')
  assert.equal(wrongGet.headers.Allow, 'POST')

  const wrongPost = await request(service, { method: 'POST', url: '/api/dsh-usage/state', body: {} })
  assert.equal(wrongPost.status, 405)
  assert.equal(wrongPost.headers.Allow, 'GET')

  const wrongKey = await request(service, { method: 'GET', url: '/api/dsh-usage/key' })
  assert.equal(wrongKey.status, 405)
  const wrongBalance = await request(service, { method: 'PUT', url: '/api/dsh-usage/balance/refresh' })
  assert.equal(wrongBalance.status, 405)
  assert.equal(wrongBalance.headers.Allow, 'POST')

  const badJson = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: '{not json' })
  assert.equal(badJson.status, 400)
  assert.equal(badJson.json.error.code, 'bad-json')
  assert.equal(badJson.headers['Cache-Control'], 'no-store')
  assert.equal(badJson.headers['Content-Type'], 'application/json; charset=utf-8')
  assert.equal(badJson.headers['X-Content-Type-Options'], 'nosniff')

  const arrayBody = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: '[1,2,3]' })
  assert.equal(arrayBody.status, 400)
  assert.equal(arrayBody.json.error.code, 'bad-body')

  const scalarBody = await request(service, { method: 'POST', url: '/api/dsh-usage/balance/refresh', body: '"text"' })
  assert.equal(scalarBody.status, 400)
  assert.equal(scalarBody.json.error.code, 'bad-body')

  const huge = await request(service, { method: 'POST', url: '/api/dsh-usage/rates', body: JSON.stringify({ usdRub: 83, cnyRub: 12, pad: 'x'.repeat(70_000) }) })
  assert.equal(huge.status, 413)
  assert.equal(huge.json.error.code, 'payload-too-large')
  assert.equal(huge.json.ok, false)

  const hugeKey = await request(service, { method: 'POST', url: '/api/dsh-usage/key', body: JSON.stringify({ key: 'k'.repeat(5_000) }) })
  assert.equal(hugeKey.status, 413)
  assert.equal(hugeKey.json.error.code, 'payload-too-large')

  const trailing = await request(service, { method: 'GET', url: '/api/dsh-usage/state/' })
  assert.equal(trailing.status, 200)
  assert.equal(trailing.json.ok, true)

  const emptyBody = await request(service, { method: 'POST', url: '/api/dsh-usage/rates' })
  assert.equal(emptyBody.status, 200)
  assert.deepEqual(emptyBody.json.value.rates, { usdRub: 83, cnyRub: 12 })

  const refreshEmpty = await request(service, { method: 'POST', url: '/api/dsh-usage/balance/refresh' })
  assert.equal(refreshEmpty.status, 200)
  assert.equal(refreshEmpty.json.value.balance.status, 'unavailable')
})

test('HTTP: unexpected internal failures become a safe 500 without leaking details', async (t) => {
  const dir = tempDir(t)
  const ctx = createCtx({ credentials: { resolve: async () => undefined, set: async () => {} } })
  const service = createUsageService(ctx, {}, { dataDir: dir, debounceMs: 5 })
  t.after(() => service.dispose())
  // Force an unexpected exception inside the route handler (the URL getter throws).
  const res = makeRes()
  const explodingReq = { get url() { throw new Error('secret internal detail') } }
  await service.handleRequest(explodingReq, res)
  assert.equal(res.statusCode, 500)
  const payload = JSON.parse(res.body)
  assert.deepEqual(payload, { ok: false, error: { code: 'internal', message: 'Внутренняя ошибка плагина.' } })
  assert.equal(res.body.includes('secret internal detail'), false)
})

// ── Isolation guarantee ─────────────────────────────────────────────────────

test('test suite isolation: every store lives under the OS temp directory, never in the real home', () => {
  const tmpRoot = path.resolve(os.tmpdir())
  const realDefault = path.resolve(path.join(os.homedir(), '.dsh', 'dsh-usage'))
  assert.notEqual(tmpRoot, realDefault)
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'dsh-usage-isolation-'))
  try {
    const store = createStore({ dataDir: dir, debounceMs: 10_000 })
    assert.equal(path.resolve(store.dir), path.resolve(dir))
    assert.equal(store.file.startsWith(tmpRoot + path.sep), true)
    assert.equal(store.file.startsWith(realDefault + path.sep), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
