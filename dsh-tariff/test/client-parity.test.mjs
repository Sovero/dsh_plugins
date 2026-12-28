import test from 'node:test'
import assert from 'node:assert/strict'
import * as lib from '../lib/tariff.js'
import { loadClient, readText } from './helpers.mjs'

const plain = (value) => JSON.parse(JSON.stringify(value))
const isTypeError = (error) => Boolean(error) && error.name === 'TypeError'
const clientTest = () => loadClient().plugin.__test

const OFFSETS = [
  -720, -705, -480, -345, -330, -300, -240, -210, -120, -90, -60, -45, -30,
  0, 30, 45, 60, 120, 180, 210, 240, 270, 330, 345, 420, 480, 525, 540, 570,
  600, 630, 660, 720, 765, 780, 810, 840, 870, 900,
]

function sampleTimes() {
  const times = []
  const base = Date.UTC(2026, 0, 5) // Monday
  const dayMinutes = [[0, 0], [0, 59], [1, 0], [3, 59], [4, 0], [5, 59], [6, 0], [9, 59], [10, 0], [10, 22], [12, 0], [23, 59]]
  for (let day = 0; day < 9; day++) {
    for (const [h, mi] of dayMinutes) {
      times.push(base + day * 86400000 + h * 3600000 + mi * 60000)
      times.push(base + day * 86400000 + h * 3600000 + mi * 60000 + 59999)
    }
  }
  for (let i = 0; i < 400; i++) times.push(Date.UTC(2026, 0, 1) + i * 1597321 + (i % 7) * 111)
  return times
}

test('client.js loads through window.__ModuleLoader__.load and requires only react', () => {
  const loaded = loadClient()
  assert.equal(loaded.definition.id, 'dsh-tariff')
  assert.equal(typeof loaded.definition.factory, 'function')
  assert.deepEqual(loaded.requested, ['react'])
  assert.deepEqual([...loaded.plugin.inject], ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])
  assert.equal(typeof loaded.plugin.apply, 'function')
  // The test hooks stay hidden from Object.keys/the host module table.
  assert.equal(Object.keys(loaded.plugin).includes('__test'), false)
  assert.equal(typeof loaded.plugin.__test, 'object')
  assert.equal(loaded.plugin.__test.VERSION, '1.0.1')
  assert.equal(loaded.definition.id, 'dsh-tariff')
  assert.equal(loaded.plugin.__test.ZONE_KEY, 'dsh-tariff:timezone')
  assert.equal(loaded.plugin.__test.MODE_KEY, 'dsh-tariff:mode')
  assert.deepEqual([...loaded.plugin.__test.ZONES], ['local', 'msk', 'utc'])
  assert.deepEqual([...loaded.plugin.__test.MODES], ['auto', 'expensive', 'cheap'])
})

test('client copy of the tariff logic matches lib/tariff.js on a date grid', () => {
  const c = clientTest()
  const times = sampleTimes()
  assert.ok(times.length > 600)
  for (const t of times) {
    assert.deepEqual(plain(c.getTariff(t)), plain(lib.getTariff(t)), 'getTariff at ' + new Date(t).toISOString())
    assert.equal(c.getNextTransition(t), lib.getNextTransition(t), 'getNextTransition at ' + new Date(t).toISOString())
    assert.equal(c.isExpensiveAt(t), lib.isExpensiveAt(t), 'isExpensiveAt at ' + new Date(t).toISOString())
  }
  for (const iso of ['2026-01-09T10:22:46Z', '2026-01-05T01:30:00+03:00', '2026-01-11T23:59:59.999-05:00']) {
    assert.deepEqual(plain(c.getTariff(iso)), plain(lib.getTariff(iso)))
  }
})

test('client copy matches lib for countdown, offset, clock and zoned parts', () => {
  // Give the fake browser the same current offset as the host, so "local"
  // comparisons are meaningful on any machine.
  const c = loadClient({ tzOffsetMinutes: new Date(Date.UTC(2026, 0, 9, 12)).getTimezoneOffset() }).plugin.__test
  const msValues = [0, 1, 999, 1000, 1001, 59999, 60000, 3599999, 3600000, 225433000, 225434000, 360000000, -1, -225434000, NaN, Infinity, -Infinity, undefined, '5000', null]
  for (const ms of msValues) assert.equal(c.formatCountdown(ms), lib.formatCountdown(ms), 'formatCountdown(' + String(ms) + ')')
  for (const offset of [...OFFSETS, 180.4, 179.6, -0]) assert.equal(c.formatOffset(offset), lib.formatOffset(offset), 'formatOffset(' + offset + ')')
  for (const bad of [NaN, Infinity, '180', null, undefined, {}]) {
    assert.throws(() => c.formatOffset(bad), isTypeError)
    assert.throws(() => lib.formatOffset(bad), isTypeError)
  }
  const times = [Date.UTC(2026, 0, 5, 10, 22, 46), Date.UTC(2026, 0, 5, 1, 30, 0), Date.UTC(2026, 0, 9, 23, 59, 59), Date.UTC(2026, 0, 11, 22, 0, 0), Date.UTC(2026, 0, 12, 1, 0, 0)]
  for (const t of times) {
    for (const offset of OFFSETS) {
      assert.deepEqual(plain(c.getZonedParts(t, offset)), plain(lib.getZonedParts(t, offset)), 'getZonedParts ' + t + ' ' + offset)
      assert.equal(c.formatClock(t, offset), lib.formatClock(t, offset), 'formatClock ' + t + ' ' + offset)
    }
    for (const zone of ['local', 'msk', 'utc', 'unknown']) {
      assert.equal(c.resolveOffset(zone, t), lib.resolveOffset(zone, t), 'resolveOffset ' + zone)
    }
  }
  assert.equal(c.resolveOffset('msk'), 180)
  assert.equal(c.resolveOffset('utc'), 0)
  for (const bad of ['not a date', null, NaN, {}]) {
    assert.throws(() => c.getTariff(bad), isTypeError)
    assert.throws(() => c.getNextTransition(bad), isTypeError)
    assert.throws(() => c.isExpensiveAt(bad), isTypeError)
  }
})

test('client copy of getScheduleForOffset is deep-equal to lib for every tested offset', () => {
  const c = clientTest()
  for (const offset of OFFSETS) {
    assert.deepEqual(plain(c.getScheduleForOffset(offset)), plain(lib.getScheduleForOffset(offset)), 'schedule at offset ' + offset)
  }
  assert.deepEqual(plain(c.getScheduleForOffset(180.4)), plain(lib.getScheduleForOffset(180.4)))
  for (const bad of [NaN, Infinity, '180', null, undefined, {}]) {
    assert.throws(() => c.getScheduleForOffset(bad), isTypeError)
    assert.throws(() => lib.getScheduleForOffset(bad), isTypeError)
  }
})

test('client dictionaries contain the exact chip texts and every UI key', () => {
  const c = clientTest()
  assert.equal(c.RU.chipCheap, 'Дешёвое время · ×0.5')
  assert.equal(c.RU.chipExpensive, 'Дорогое время · ×2')
  assert.equal(c.RU.title, 'Тариф')
  assert.equal(c.RU.manual, 'Ручной просмотр')
  assert.equal(c.RU.manualPreview, 'Ручной предпросмотр')
  assert.equal(c.RU.untilExpensive, 'До дорогого времени:')
  assert.equal(c.RU.untilCheap, 'До дешёвого времени:')
  assert.equal(c.RU.zoneSection, 'ЧАСОВОЙ ПОЯС')
  assert.equal(c.RU.modeSection, 'РЕЖИМ ПРОСМОТРА')
  assert.equal(c.RU.scheduleTitle, 'РАСПИСАНИЕ')
  assert.equal(c.RU.expensiveRow, '{days} · Дорогое (×2)')
  assert.equal(c.RU.cheapAllDay, '{days} — Дешёвое время весь день (×0.5)')
  assert.equal(c.RU.cheapOutside, 'В будни вне этих окон — Дешёвое время (×0.5)')
  assert.equal(c.RU.cheapOutsideShifted, 'В остальное время — Дешёвое время (×0.5)')
  assert.equal(c.RU.utcNote, 'Окна заданы по UTC: Пн–Пт · 01:00–04:00 · 06:00–10:00.')
  assert.equal(c.RU.zoneLocal, 'Местное')
  assert.equal(c.RU.zoneMsk, 'МСК')
  assert.equal(c.RU.zoneUtc, 'UTC')
  assert.equal(c.EN.title, 'Tariff')
  assert.equal(c.EN.chipCheap, 'Cheap time · ×0.5')
  assert.equal(c.EN.chipExpensive, 'Expensive time · ×2')
  assert.equal(c.EN.zoneLocal, 'Local')
  assert.deepEqual(Object.keys(c.RU).sort(), Object.keys(c.EN).sort(), 'RU and EN expose the same keys')
  for (const dict of [c.RU, c.EN]) {
    for (const [key, value] of Object.entries(dict)) {
      assert.equal(typeof value, 'string', 'dictionary value is a string: ' + key)
      assert.ok(value.length > 0, 'dictionary value is not empty: ' + key)
      assert.notEqual(value, key, 'dictionary value is a real translation: ' + key)
    }
  }
  // Static keys read through tr(t, '...') in client.js must exist in both dictionaries.
  const source = readText('client.js')
  const staticKeys = new Set()
  for (const match of source.matchAll(/tr\(t, '([A-Za-z0-9]+)'\s*[,)]/g)) staticKeys.add(match[1])
  // Dynamic keys built from data.
  for (const k of ['zoneLocal', 'zoneMsk', 'zoneUtc', 'modeAuto', 'modeExpensive', 'modeCheap', 'chipCheap', 'chipExpensive', 'wd0', 'wd1', 'wd2', 'wd3', 'wd4', 'wd5', 'wd6']) staticKeys.add(k)
  assert.ok(staticKeys.size >= 25, 'found UI keys in the source')
  for (const key of staticKeys) {
    assert.equal(typeof c.RU[key], 'string', 'RU has key ' + key)
    assert.equal(typeof c.EN[key], 'string', 'EN has key ' + key)
  }
  // Every camelCase dictionary key is actually referenced by the client source.
  for (const key of Object.keys(c.RU)) {
    if (/^wd[0-6]$/.test(key)) continue // built dynamically as 'wd' + weekday
    const usedDirectly = source.includes("'" + key + "'") || source.includes('"' + key + '"')
    assert.equal(usedDirectly, true, 'dictionary key is used by client.js: ' + key)
  }
})

test('preferences are read from localStorage defensively and default to local/auto', () => {
  const storage = {}
  const loaded = loadClient({ storage })
  const c = loaded.plugin.__test
  assert.equal(c.readZone(), 'local')
  assert.equal(c.readMode(), 'auto')
  storage['dsh-tariff:timezone'] = 'msk'
  assert.equal(c.readZone(), 'msk')
  storage['dsh-tariff:timezone'] = 'utc'
  assert.equal(c.readZone(), 'utc')
  storage['dsh-tariff:timezone'] = 'local'
  assert.equal(c.readZone(), 'local')
  storage['dsh-tariff:timezone'] = 'mars/olympus'
  assert.equal(c.readZone(), 'local', 'unknown zone falls back to local')
  storage['dsh-tariff:timezone'] = ''
  assert.equal(c.readZone(), 'local')
  delete storage['dsh-tariff:timezone']

  for (const mode of ['expensive', 'cheap', 'auto']) {
    storage['dsh-tariff:mode'] = mode
    assert.equal(c.readMode(), mode)
  }
  storage['dsh-tariff:mode'] = 'turbo'
  assert.equal(c.readMode(), 'auto', 'unknown mode falls back to auto')
  storage['dsh-tariff:mode'] = 1
  assert.equal(c.readMode(), 'auto')

  const saved = loaded.sandbox.window.localStorage
  loaded.sandbox.window.localStorage = {
    getItem() { throw new Error('storage disabled') },
    setItem() { throw new Error('storage disabled') },
  }
  assert.equal(c.readZone(), 'local')
  assert.equal(c.readMode(), 'auto')
  loaded.sandbox.window.localStorage = saved
  assert.equal(c.readZone(), 'local')
})
