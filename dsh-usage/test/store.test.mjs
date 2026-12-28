import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createStore, resolveDataDir, DATA_VERSION, DATA_DIR_ENV, FILE_NAME } from '../lib/store.js'

// Every test works in its own fresh directory under os.tmpdir(); nothing here
// ever opens ~/.dsh or any real DSH data file.
function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-usage-store-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}

function sampleCall(seq, overrides = {}) {
  return {
    s: 's1',
    seq,
    t: 1000 + seq,
    provider: 'deepseek-account',
    model: 'deepseek-flash',
    u: { input: 100, output: 20, cacheRead: 300, cacheWrite: 5 },
    mult: 0.5,
    ...overrides,
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

test('resolveDataDir: explicit option wins, then DSH_USAGE_DATA_DIR, then ~/.dsh/dsh-usage', () => {
  const dir = path.join(os.tmpdir(), 'dsh-usage-explicit')
  assert.equal(resolveDataDir({ dataDir: dir }), path.resolve(dir))
  const fromEnv = path.join(os.tmpdir(), 'dsh-usage-from-env')
  assert.equal(resolveDataDir({ env: { [DATA_DIR_ENV]: fromEnv } }), path.resolve(fromEnv))
  assert.equal(resolveDataDir({ dataDir: '   ', env: { [DATA_DIR_ENV]: fromEnv } }), path.resolve(fromEnv))
  const fallback = resolveDataDir({ env: {} })
  assert.equal(fallback, path.join(os.homedir(), '.dsh', 'dsh-usage'))
  assert.equal(path.basename(fallback), 'dsh-usage')
})

test('addCall is idempotent by session id + event seq and ignores malformed records', (t) => {
  const dir = tempDir(t)
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => store.dispose())
  assert.equal(store.dir, path.resolve(dir))
  assert.equal(store.file, path.join(path.resolve(dir), FILE_NAME))
  assert.equal(store.getCallCount(), 0)
  assert.equal(store.addCall(sampleCall(1)), true)
  assert.equal(store.addCall(sampleCall(1)), false, 'same key must not double-count')
  assert.equal(store.addCall(sampleCall(1, { u: { input: 999, output: 0, cacheRead: 0, cacheWrite: 0 }, mult: 2 })), false)
  assert.equal(store.addCall(sampleCall(2)), true)
  assert.equal(store.addCall(sampleCall(2, { s: 's2' })), true, 'the same seq in another session is a different call')
  assert.equal(store.addCall(null), false)
  assert.equal(store.addCall({ s: 's3', seq: 1 }), false)
  assert.equal(store.addCall(sampleCall(3, { mult: 1 })), false)
  assert.equal(store.addCall(sampleCall(4, { u: { input: -1, output: 0, cacheRead: 0, cacheWrite: 0 } })), false)
  assert.equal(store.getCallCount(), 3)
  assert.equal(store.hasCall('s1:1'), true)
  assert.equal(store.hasCall('s1:99'), false)
  assert.equal(store.hasCall(sampleCall(2)), true)
  assert.deepEqual(store.getCalls().map((call) => `${call.s}:${call.seq}`).sort(), ['s1:1', 's1:2', 's2:2'])
  assert.equal(store.getCalls()[0].mult, 0.5, 'the first record wins')
})

test('flush writes an atomic, BOM-free data.json and a fresh store reloads the same records', (t) => {
  const dir = tempDir(t)
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  store.addCall(sampleCall(1))
  store.addCall(sampleCall(2, { mult: 2, provider: 'deepseek-official' }))
  store.setWatermark('s1', 2)
  store.setRates({ usdRub: 90.5, cnyRub: 13 })
  store.setBalance({ status: 'ok', isAvailable: true, infos: [{ currency: 'USD', total: 12.5, granted: 0, toppedUp: 12.5 }], updatedAt: 1_700_000_000_000 })
  assert.equal(store.dirty, true)
  assert.equal(store.flush(), true)
  assert.equal(store.dirty, false)
  assert.equal(fs.existsSync(store.file), true)
  const bytes = fs.readFileSync(store.file)
  assert.notDeepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'file must not start with a UTF-8 BOM')
  const data = JSON.parse(bytes.toString('utf8'))
  assert.equal(data.version, DATA_VERSION)
  assert.equal(data.calls.length, 2)
  assert.deepEqual(data.calls[1], sampleCall(2, { mult: 2, provider: 'deepseek-official' }))
  assert.deepEqual(data.watermarks, { s1: 2 })
  assert.deepEqual(data.settings, { usdRub: 90.5, cnyRub: 13 })
  assert.equal(data.balance.status, 'ok')
  assert.equal(data.balance.infos[0].total, 12.5)
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.endsWith('.tmp')), [], 'no temporary files are left behind')
  store.dispose()

  const reloaded = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => reloaded.dispose())
  assert.equal(reloaded.getCallCount(), 2)
  assert.deepEqual(reloaded.getCalls()[0], sampleCall(1))
  assert.equal(reloaded.getWatermark('s1'), 2)
  assert.equal(reloaded.getWatermark('missing'), undefined)
  assert.deepEqual(reloaded.getSettings(), { usdRub: 90.5, cnyRub: 13 })
  assert.equal(reloaded.getBalance().status, 'ok')
  assert.equal(reloaded.getBalance().infos[0].currency, 'USD')
  assert.equal(reloaded.addCall(sampleCall(1)), false, 'dedupe survives a restart')
})

test('writes are debounced, not done on every record', async (t) => {
  const dir = tempDir(t)
  const store = createStore({ dataDir: dir, debounceMs: 40 })
  t.after(() => store.dispose())
  store.addCall(sampleCall(1))
  store.addCall(sampleCall(2))
  assert.equal(fs.existsSync(store.file), false, 'no synchronous write on addCall')
  await wait(140)
  assert.equal(fs.existsSync(store.file), true, 'the debounced write lands on disk')
  const data = JSON.parse(fs.readFileSync(store.file, 'utf8'))
  assert.equal(data.calls.length, 2)
})

test('dispose flushes pending changes and turns mutations off', (t) => {
  const dir = tempDir(t)
  const store = createStore({ dataDir: dir, debounceMs: 60_000 })
  store.addCall(sampleCall(1))
  store.dispose()
  assert.equal(store.disposed, true)
  assert.equal(fs.existsSync(store.file), true)
  const data = JSON.parse(fs.readFileSync(store.file, 'utf8'))
  assert.equal(data.calls.length, 1)
  assert.equal(store.addCall(sampleCall(2)), false)
  store.dispose()
  assert.equal(store.getCallCount(), 1)
})

test('a corrupt data.json is moved to data.json.bak and the store starts empty', (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, FILE_NAME)
  const broken = '{ "version": 1, "calls": [ this is not JSON'
  fs.writeFileSync(file, broken, 'utf8')
  const logs = []
  const logger = { warn: (message) => logs.push(message) }
  const store = createStore({ dataDir: dir, debounceMs: 10_000, logger })
  t.after(() => store.dispose())
  assert.equal(store.getCallCount(), 0)
  assert.equal(fs.existsSync(file), false)
  assert.equal(fs.readFileSync(path.join(dir, 'data.json.bak'), 'utf8'), broken)
  assert.equal(logs.some((line) => line.includes('corrupt')), true)
  assert.equal(logs.some((line) => line.includes(broken)), false, 'the corrupt payload is not logged')

  store.addCall(sampleCall(1))
  assert.equal(store.flush(), true)
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(data.calls.length, 1)
  assert.equal(store.getCallCount(), 1)
})

test('non-object JSON and a stale .bak target are handled without throwing', (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, FILE_NAME)
  for (const broken of ['null', '[]', '"text"', '42']) {
    fs.writeFileSync(file, broken, 'utf8')
    fs.writeFileSync(path.join(dir, 'data.json.bak'), 'older backup', 'utf8')
    const store = createStore({ dataDir: dir, debounceMs: 10_000 })
    assert.equal(store.getCallCount(), 0)
    assert.equal(fs.readFileSync(path.join(dir, 'data.json.bak'), 'utf8'), broken, '.bak is replaced by the latest corrupt file')
    assert.equal(fs.existsSync(file), false)
    store.dispose()
  }
})

test('a corrupt file that cannot be renamed still yields an empty store', (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, FILE_NAME)
  fs.writeFileSync(file, '{broken', 'utf8')
  // Make data.json.bak a directory so both rmSync (force) and rename fail on Windows.
  fs.mkdirSync(path.join(dir, 'data.json.bak'))
  fs.writeFileSync(path.join(dir, 'data.json.bak', 'keep.txt'), 'x', 'utf8')
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => store.dispose())
  assert.equal(store.getCallCount(), 0)
  assert.equal(store.addCall(sampleCall(1)), true)
  // On Windows the locked/occupied .bak path makes renameSync throw EPERM; the
  // store must still save (directly or after retry) or at least never throw.
  assert.doesNotThrow(() => store.flush())
})

test('a UTF-8 BOM at the start of data.json is tolerated', (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, FILE_NAME)
  const payload = { version: 1, calls: [sampleCall(7)], watermarks: { s1: 7 }, settings: {}, balance: null }
  fs.writeFileSync(file, '\uFEFF' + JSON.stringify(payload), 'utf8')
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => store.dispose())
  assert.equal(store.getCallCount(), 1)
  assert.equal(store.getWatermark('s1'), 7)
  assert.equal(fs.existsSync(path.join(dir, 'data.json.bak')), false)
})

test('invalid stored records, watermarks, settings and balance are dropped individually', (t) => {
  const dir = tempDir(t)
  const file = path.join(dir, FILE_NAME)
  fs.writeFileSync(file, JSON.stringify({
    version: 99,
    calls: [sampleCall(1), { s: 'x', seq: 1, mult: 3, u: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } }, 'junk', sampleCall(1, { mult: 2 })],
    watermarks: { good: 5, bad: -1, text: '9', nan: null, float: 3.9 },
    settings: { usdRub: -5, cnyRub: '12', extra: 1 },
    balance: { status: 'ok', infos: [{ currency: 'EUR', total: 1 }] },
  }), 'utf8')
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => store.dispose())
  assert.equal(store.getCallCount(), 1, 'duplicate/invalid calls dropped, first valid kept')
  assert.equal(store.getCalls()[0].mult, 0.5)
  assert.equal(store.getWatermark('good'), 5)
  assert.equal(store.getWatermark('float'), 3)
  assert.equal(store.getWatermark('bad'), undefined)
  assert.equal(store.getWatermark('text'), undefined)
  assert.deepEqual(store.getSettings(), {}, 'string/out-of-range rates are not trusted from disk')
  assert.equal(store.getBalance(), null, 'an ok balance without usable infos is not a usable cache')
})

test('watermarks only move forward; rates and balance validation keep the cache safe', (t) => {
  const dir = tempDir(t)
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => store.dispose())
  assert.equal(store.setWatermark('s1', 10), true)
  assert.equal(store.setWatermark('s1', 5), false)
  assert.equal(store.setWatermark('s1', 10), false)
  assert.equal(store.setWatermark('s1', 12.7), true)
  assert.equal(store.getWatermark('s1'), 12)
  assert.equal(store.setWatermark('', 1), false)
  assert.equal(store.setWatermark('s1', -1), false)
  assert.equal(store.setWatermark('s1', Number.NaN), false)
  assert.deepEqual(store.getWatermarks(), { s1: 12 })

  assert.equal(store.setRates({ usdRub: 91, cnyRub: 13 }), true)
  assert.deepEqual(store.getSettings(), { usdRub: 91, cnyRub: 13 })
  store.setRates({ usdRub: -1, cnyRub: 0 })
  assert.deepEqual(store.getSettings(), { usdRub: 91, cnyRub: 13 }, 'invalid rates never overwrite good ones')

  assert.equal(store.setBalance({ status: 'ok', isAvailable: true, infos: [{ currency: 'CNY', total: 100, granted: 0, toppedUp: 100 }], updatedAt: 123 }), true)
  assert.equal(store.setBalance({ status: 'ok' }), false)
  assert.equal(store.getBalance().status, 'ok', 'an unusable update is ignored')
  assert.equal(store.setBalance({ status: 'error', reason: 'auth', error: 'нет', failedAt: 456, infos: [{ currency: 'CNY', total: 100, granted: 0, toppedUp: 100 }], updatedAt: 123 }), true)
  assert.equal(store.getBalance().status, 'error')
  assert.equal(store.getBalance().reason, 'auth')
  assert.equal(store.getBalance().failedAt, 456)
  assert.equal(store.getBalance().infos.length, 1)
  assert.equal(store.setBalance(null), true)
  assert.equal(store.getBalance(), null)
})

test('empty store writes nothing until a mutation and flush is a safe no-op', (t) => {
  const dir = tempDir(t)
  const store = createStore({ dataDir: dir, debounceMs: 10_000 })
  t.after(() => store.dispose())
  assert.equal(store.flush(), true)
  assert.equal(fs.existsSync(store.file), false)
  assert.equal(store.getCallCount(), 0)
})
