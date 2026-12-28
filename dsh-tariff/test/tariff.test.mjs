import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  UTC_EXPENSIVE_WINDOWS, WEEKDAY_ORDER, WEEKDAY_NAMES, TIMEZONE_PRESETS, VIEW_MODES, TARIFF_LABELS,
  isExpensiveAt, getNextTransition, getTariff, formatCountdown, formatOffset,
  resolveOffset, getZonedParts, formatClock, getScheduleForOffset,
} from '../lib/tariff.js'

const utc = (y, m, d, h = 0, mi = 0, s = 0, ms = 0) => Date.UTC(y, m - 1, d, h, mi, s, ms)
// 2026-01-05 is a Monday; dayOffset 0..4 = Mon..Fri, 5 = Sat, 6 = Sun, 7 = next Mon.
const utcOn = (dayOffset, h, mi = 0, s = 0, ms = 0) => utc(2026, 1, 5 + dayOffset, h, mi, s, ms)
const DAY = 86400000

test('constants describe the DeepSeek UTC schedule', () => {
  assert.deepEqual(UTC_EXPENSIVE_WINDOWS.map((w) => [w.start, w.end]), [[60, 240], [360, 600]])
  assert.equal(Object.isFrozen(UTC_EXPENSIVE_WINDOWS), true)
  assert.equal(Object.isFrozen(UTC_EXPENSIVE_WINDOWS[0]), true)
  assert.deepEqual([...WEEKDAY_ORDER], [1, 2, 3, 4, 5, 6, 0])
  assert.deepEqual({ ...WEEKDAY_NAMES }, { 0: 'Вс', 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб' })
  assert.deepEqual(TIMEZONE_PRESETS.map((z) => [z.id, z.offsetMinutes]), [['local', undefined], ['msk', 180], ['utc', 0]])
  assert.deepEqual([...VIEW_MODES], ['auto', 'expensive', 'cheap'])
  assert.deepEqual({ ...TARIFF_LABELS }, { cheap: 'Дешёвое время', expensive: 'Дорогое время' })
  assert.equal(new Date(utcOn(0, 1)).getUTCDay(), 1, 'fixture starts on Monday')
  assert.equal(new Date(utcOn(4, 1)).getUTCDay(), 5, 'fixture Friday is a weekday')
  assert.equal(new Date(utcOn(5, 1)).getUTCDay(), 6, 'fixture Saturday')
  assert.equal(new Date(utcOn(6, 1)).getUTCDay(), 0, 'fixture Sunday')
})

test('getTariff: weekday window boundaries are inclusive at start and exclusive at end', () => {
  for (let day = 0; day <= 4; day++) {
    const nextExpensive = day < 4 ? utcOn(day + 1, 1) : utcOn(7, 1)
    const cases = [
      [utcOn(day, 0, 0), 'cheap', 0.5, utcOn(day, 1)],
      [utcOn(day, 0, 59, 59, 999), 'cheap', 0.5, utcOn(day, 1)],
      [utcOn(day, 1, 0), 'expensive', 2, utcOn(day, 4)],
      [utcOn(day, 1, 0, 1), 'expensive', 2, utcOn(day, 4)],
      [utcOn(day, 3, 59, 59, 999), 'expensive', 2, utcOn(day, 4)],
      [utcOn(day, 4, 0), 'cheap', 0.5, utcOn(day, 6)],
      [utcOn(day, 5, 59, 59, 999), 'cheap', 0.5, utcOn(day, 6)],
      [utcOn(day, 6, 0), 'expensive', 2, utcOn(day, 10)],
      [utcOn(day, 9, 59, 59, 999), 'expensive', 2, utcOn(day, 10)],
      [utcOn(day, 10, 0), 'cheap', 0.5, nextExpensive],
      [utcOn(day, 12, 30), 'cheap', 0.5, nextExpensive],
      [utcOn(day, 23, 59, 59, 999), 'cheap', 0.5, nextExpensive],
    ]
    for (const [t, kind, multiplier, endsAt] of cases) {
      const r = getTariff(new Date(t))
      assert.equal(r.kind, kind, new Date(t).toISOString())
      assert.equal(r.multiplier, multiplier, new Date(t).toISOString())
      assert.equal(r.label, kind === 'cheap' ? 'Дешёвое время' : 'Дорогое время')
      assert.equal(r.endsAt, endsAt, 'endsAt for ' + new Date(t).toISOString())
      assert.equal(getNextTransition(t), endsAt)
      assert.equal(isExpensiveAt(t), kind === 'expensive')
    }
  }
})

test('getTariff: Saturday and Sunday are cheap all UTC day', () => {
  const mondayOneAm = utcOn(7, 1)
  for (const day of [5, 6]) {
    for (const [h, mi, s, ms] of [[0, 0, 0, 0], [0, 59, 59, 999], [1, 0, 0, 0], [3, 30, 0, 0], [4, 0, 0, 0], [6, 0, 0, 0], [9, 59, 59, 999], [10, 0, 0, 0], [23, 59, 59, 999]]) {
      const t = utcOn(day, h, mi, s, ms)
      const r = getTariff(t)
      assert.equal(r.kind, 'cheap', new Date(t).toISOString())
      assert.equal(r.multiplier, 0.5)
      assert.equal(r.label, 'Дешёвое время')
      assert.equal(r.endsAt, mondayOneAm, 'weekend waits for Monday 01:00 UTC')
      assert.equal(getNextTransition(t), mondayOneAm)
    }
  }
})

test('Friday after 10:00 UTC waits for Monday 01:00 UTC: 62:37:14 at 10:22:46', () => {
  const friday = utc(2026, 1, 9, 10, 22, 46)
  const next = utc(2026, 1, 12, 1, 0, 0)
  assert.equal(getNextTransition(friday), next)
  assert.equal(new Date(next).getUTCDay(), 1)
  assert.equal(next - friday, 225434000)
  assert.equal(next - friday, ((62 * 60 + 37) * 60 + 14) * 1000)
  assert.equal(formatCountdown(next - friday), '62:37:14')
  const tariff = getTariff(friday)
  assert.equal(tariff.kind, 'cheap')
  assert.equal(tariff.endsAt, next)

  assert.equal(formatCountdown(next - utc(2026, 1, 9, 10, 0, 0)), '63:00:00')
  assert.equal(formatCountdown(next - utc(2026, 1, 10, 0, 0, 0)), '49:00:00')
  assert.equal(formatCountdown(next - utc(2026, 1, 11, 0, 0, 0)), '25:00:00')
  assert.equal(formatCountdown(next - utc(2026, 1, 12, 0, 0, 0)), '01:00:00')
  assert.equal(getNextTransition(utc(2026, 1, 9, 10, 0, 0)), next, 'exactly 10:00 UTC is already cheap')
  assert.equal(getNextTransition(utc(2026, 1, 10, 12, 0, 0)), next)
  assert.equal(getNextTransition(utc(2026, 1, 11, 23, 59, 59, 999)), next)
  assert.equal(getNextTransition(utc(2026, 1, 12, 0, 0, 0)), utc(2026, 1, 12, 1, 0, 0))
  assert.equal(getNextTransition(utc(2026, 1, 12, 1, 0, 0)), utc(2026, 1, 12, 4, 0, 0), 'at a boundary the next transition is the following one')
})

test('getNextTransition agrees with a brute-force minute scan for a whole week', () => {
  const start = utc(2026, 1, 5)
  const transitions = []
  for (let m = 1; m <= 9 * 1440; m++) {
    const before = start + (m - 1) * 60000
    const at = start + m * 60000
    if (isExpensiveAt(before) !== isExpensiveAt(at)) transitions.push(at)
  }
  const inOneWeek = transitions.filter((t) => t > start && t <= start + 7 * DAY)
  const inEightDays = transitions.filter((t) => t > start && t <= start + 8 * DAY)
  assert.equal(inOneWeek.length, 20, 'four transitions on each of five weekdays')
  assert.equal(inEightDays.length, 24, 'the following Monday adds four more transitions')
  for (const t of inOneWeek) {
    assert.equal(new Date(t).getUTCDay() >= 1 && new Date(t).getUTCDay() <= 5, true)
    assert.equal([1, 4, 6, 10].includes(new Date(t).getUTCHours()), true, 'boundary at 01, 04, 06 or 10 UTC')
    assert.equal(new Date(t).getUTCMinutes(), 0)
    assert.equal(new Date(t).getUTCSeconds(), 0)
    assert.notEqual(isExpensiveAt(t - 1), isExpensiveAt(t))
    assert.equal(getNextTransition(t - 1), t, 'one millisecond before the boundary')
  }
  // Friday 10:00 → Monday 01:00 is the 21st transition; Monday adds three more.
  assert.equal(transitions.length, 28, 'nine days include Monday and Tuesday of the next week')
  assert.equal(transitions[19], utcOn(4, 10))
  assert.equal(transitions[20], utcOn(7, 1))
  assert.equal(transitions[21], utcOn(7, 4))
  assert.equal(transitions[22], utcOn(7, 6))
  assert.equal(transitions[23], utcOn(7, 10))
  assert.equal(transitions[24], utcOn(8, 1))

  for (let m = 0; m < 7 * 1440; m++) {
    const t = start + m * 60000
    const expected = transitions.find((x) => x > t)
    assert.equal(getNextTransition(t), expected, 'sample ' + new Date(t).toISOString())
    const tariff = getTariff(t)
    assert.equal(tariff.endsAt, expected)
    assert.equal(tariff.kind, isExpensiveAt(t) ? 'expensive' : 'cheap')
  }
})

test('state is decided by UTC, not by the local date of the timestamp', () => {
  // 01:30 Monday in UTC+3 is still Sunday 22:30 UTC → cheap.
  assert.equal(getTariff('2026-01-05T01:30:00+03:00').kind, 'cheap')
  // 04:30 Tuesday in UTC+3 is 01:30 UTC → expensive.
  assert.equal(getTariff('2026-01-06T04:30:00+03:00').kind, 'expensive')
  // 01:30 Saturday in UTC+3 is Friday 22:30 UTC → cheap.
  assert.equal(getTariff('2026-01-10T01:30:00+03:00').kind, 'cheap')
  // 02:00 Monday in UTC+3 is Sunday 23:00 UTC → cheap (local Monday morning is not a reason to be expensive).
  assert.equal(getTariff('2026-01-12T02:00:00+03:00').kind, 'cheap')
  // 05:00 Monday in UTC+3 is 02:00 UTC → expensive.
  const mondayMsk = getTariff('2026-01-12T05:00:00+03:00')
  assert.equal(mondayMsk.kind, 'expensive')
  assert.equal(mondayMsk.endsAt, utcOn(7, 4))
  // 23:30 Friday in UTC−5 is Saturday 04:30 UTC → cheap until Monday 01:00 UTC.
  const estFriday = getTariff('2026-01-09T23:30:00-05:00')
  assert.equal(estFriday.kind, 'cheap')
  assert.equal(estFriday.endsAt, utc(2026, 1, 12, 1))
  assert.equal(isExpensiveAt(utcOn(0, 1, 30)), true)
})

test('tariff logic does not depend on the process time zone', (t) => {
  const libUrl = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'tariff.js')).href
  const probeTimes = [utc(2026, 1, 9, 10, 22, 46), utc(2026, 1, 6, 1, 30), utc(2026, 1, 10, 12, 0), utc(2026, 1, 12, 2, 30)]
  const probe = [
    `import { getTariff, getNextTransition, getScheduleForOffset } from ${JSON.stringify(libUrl)}`,
    `const times = ${JSON.stringify(probeTimes)}`,
    `console.log(JSON.stringify({ offset: new Date(Date.UTC(2026, 6, 1)).getTimezoneOffset(), results: times.map((ts) => ({ tariff: getTariff(ts), next: getNextTransition(ts) })), schedule: getScheduleForOffset(180).intervalsText }))`,
  ].join('\n')
  const expected = {
    results: probeTimes.map((ts) => ({ tariff: getTariff(ts), next: getNextTransition(ts) })),
    schedule: getScheduleForOffset(180).intervalsText,
  }
  const localOffset = new Date(Date.UTC(2026, 6, 1)).getTimezoneOffset()
  let checked = 0
  for (const tz of ['UTC', 'America/New_York', 'Asia/Vladivostok']) {
    const res = spawnSync(process.execPath, ['--input-type=module', '-e', probe], { env: { ...process.env, TZ: tz }, encoding: 'utf8' })
    assert.equal(res.status, 0, 'probe failed for TZ=' + tz + ': ' + res.stderr)
    const out = JSON.parse(res.stdout.trim())
    if (out.offset === localOffset) continue // this runtime ignored TZ
    checked++
    assert.deepEqual(out.results, expected.results, 'different results under TZ=' + tz)
    assert.equal(out.schedule, expected.schedule, 'different schedule under TZ=' + tz)
  }
  t.diagnostic('TZ probes executed: ' + checked + ' of 3')
})

test('formatCountdown pads hours beyond 24 and rounds partial seconds up', () => {
  assert.equal(formatCountdown(0), '00:00:00')
  assert.equal(formatCountdown(-1), '00:00:00')
  assert.equal(formatCountdown(-225434000), '00:00:00')
  assert.equal(formatCountdown(NaN), '00:00:00')
  assert.equal(formatCountdown(Infinity), '00:00:00')
  assert.equal(formatCountdown(-Infinity), '00:00:00')
  assert.equal(formatCountdown(undefined), '00:00:00')
  assert.equal(formatCountdown('5000'), '00:00:00')
  assert.equal(formatCountdown(1), '00:00:01')
  assert.equal(formatCountdown(999), '00:00:01')
  assert.equal(formatCountdown(1000), '00:00:01')
  assert.equal(formatCountdown(1001), '00:00:02')
  assert.equal(formatCountdown(59999), '00:01:00')
  assert.equal(formatCountdown(60000), '00:01:00')
  assert.equal(formatCountdown(3599999), '01:00:00')
  assert.equal(formatCountdown(3600000), '01:00:00')
  assert.equal(formatCountdown(225434000), '62:37:14')
  assert.equal(formatCountdown(360000000), '100:00:00')
})

test('formatOffset prints UTC+0, signed hours and minutes', () => {
  assert.equal(formatOffset(0), 'UTC+0')
  assert.equal(formatOffset(-0), 'UTC+0')
  assert.equal(formatOffset(60), 'UTC+1')
  assert.equal(formatOffset(180), 'UTC+3')
  assert.equal(formatOffset(-300), 'UTC−5')
  assert.equal(formatOffset(330), 'UTC+5:30')
  assert.equal(formatOffset(-210), 'UTC−3:30')
  assert.equal(formatOffset(-30), 'UTC−0:30')
  assert.equal(formatOffset(45), 'UTC+0:45')
  assert.equal(formatOffset(765), 'UTC+12:45')
  assert.equal(formatOffset(840), 'UTC+14')
  assert.equal(formatOffset(-720), 'UTC−12')
  assert.equal(formatOffset(-300).includes('\u2212'), true, 'typographic minus for negative offsets')
  assert.equal(formatOffset(180.4), 'UTC+3', 'fractional minutes round')
  for (const bad of [NaN, Infinity, -Infinity, '180', null, undefined, {}]) {
    assert.throws(() => formatOffset(bad), TypeError)
  }
})

test('resolveOffset handles the named zones', () => {
  const ts = utc(2026, 1, 9, 10, 22, 46)
  assert.equal(resolveOffset('msk', ts), 180)
  assert.equal(resolveOffset('utc', ts), 0)
  assert.equal(resolveOffset('local', ts), -new Date(ts).getTimezoneOffset())
  assert.equal(resolveOffset('local', new Date(ts)), -new Date(ts).getTimezoneOffset())
  assert.equal(resolveOffset('unknown', ts), -new Date(ts).getTimezoneOffset())
  assert.equal(resolveOffset('msk'), 180)
  assert.equal(resolveOffset('utc'), 0)
  assert.throws(() => resolveOffset('msk', 'not a date'), TypeError)
})

test('getZonedParts and formatClock show wall time in a fixed offset', () => {
  const ts = utc(2026, 1, 5, 10, 22, 46)
  assert.equal(formatClock(ts, 180), '13:22:46')
  assert.equal(formatClock(ts, 0), '10:22:46')
  assert.equal(formatClock(ts, -300), '05:22:46')
  assert.equal(formatClock(ts, 330), '15:52:46')
  assert.equal(formatClock(ts, -210), '06:52:46')
  assert.equal(formatClock(ts, 870), '00:52:46')
  assert.equal(formatClock(ts), '10:22:46')
  assert.equal(formatClock(new Date(ts), 180), '13:22:46')
  assert.deepEqual({ ...getZonedParts(ts, 180) }, { year: 2026, month: 1, day: 5, weekday: 1, hours: 13, minutes: 22, seconds: 46, minutesOfDay: 802 })
  // 01:30 UTC Monday in UTC−5 is still Sunday 20:30.
  assert.deepEqual({ ...getZonedParts(utc(2026, 1, 5, 1, 30), -300) }, { year: 2026, month: 1, day: 4, weekday: 0, hours: 20, minutes: 30, seconds: 0, minutesOfDay: 1230 })
  // 22:00 UTC Monday in UTC+3 is already Tuesday 01:00.
  const nextDay = getZonedParts(utc(2026, 1, 5, 22, 0), 180)
  assert.equal(nextDay.day, 6)
  assert.equal(nextDay.weekday, 2)
  assert.equal(nextDay.hours, 1)
  assert.throws(() => getZonedParts(ts, 'x'), TypeError)
  assert.throws(() => getZonedParts(ts, NaN), TypeError)
  assert.throws(() => getZonedParts('bad', 0), TypeError)
})

test('getScheduleForOffset(0): canonical UTC rows', () => {
  const s = getScheduleForOffset(0)
  assert.equal(s.offsetMinutes, 0)
  assert.equal(s.offsetLabel, 'UTC+0')
  assert.equal(s.simple, true)
  assert.equal(s.intervalsText, '01:00–04:00 · 06:00–10:00')
  assert.equal(s.weekdayText, 'Пн–Пт · Дорогое (×2)')
  assert.equal(s.weekendText, 'Сб–Вс — Дешёвое время весь день (×0.5)')
  assert.equal(s.outsideText, 'В будни вне этих окон — Дешёвое время (×0.5)')
  assert.equal(s.shiftNote, '')
  assert.equal(s.utcNote, 'Окна заданы по UTC: Пн–Пт · 01:00–04:00 · 06:00–10:00.')
  assert.equal(s.weekendAllCheap, true)
  assert.deepEqual([...s.freeDays], [6, 0])
  assert.deepEqual(s.groups.map((g) => ({ days: [...g.days], label: g.label, ranges: [...g.ranges], free: g.free })), [
    { days: [1, 2, 3, 4, 5], label: 'Пн–Пт', ranges: ['01:00–04:00', '06:00–10:00'], free: false },
    { days: [6, 0], label: 'Сб–Вс', ranges: [], free: true },
  ])
  assert.deepEqual(s.expensiveGroups[0].intervals.map((i) => [i.start, i.end]), [[60, 240], [360, 600]])
})

test('getScheduleForOffset(180): MSK shows 04:00–07:00 · 09:00–13:00', () => {
  const s = getScheduleForOffset(180)
  assert.equal(s.offsetMinutes, 180)
  assert.equal(s.offsetLabel, 'UTC+3')
  assert.equal(s.simple, true)
  assert.equal(s.intervalsText, '04:00–07:00 · 09:00–13:00')
  assert.equal(s.weekdayText, 'Пн–Пт · Дорогое (×2)')
  assert.equal(s.weekendText, 'Сб–Вс — Дешёвое время весь день (×0.5)')
  assert.equal(s.outsideText, 'В будни вне этих окон — Дешёвое время (×0.5)')
  assert.equal(s.shiftNote, '')
  assert.equal(s.weekendAllCheap, true)
  assert.deepEqual([...s.expensiveGroups[0].ranges], ['04:00–07:00', '09:00–13:00'])
  assert.deepEqual([...s.expensiveGroups[0].days], [1, 2, 3, 4, 5])
  assert.equal(s.groups.length, 2)
})

test('getScheduleForOffset: simple shifts keep canonical rows', () => {
  const cases = [
    [330, 'UTC+5:30', '06:30–09:30 · 11:30–15:30'],
    [345, 'UTC+5:45', '06:45–09:45 · 11:45–15:45'],
    [-60, 'UTC−1', '00:00–03:00 · 05:00–09:00'],
    [-45, 'UTC−0:45', '00:15–03:15 · 05:15–09:15'],
    [840, 'UTC+14', '15:00–18:00 · 20:00–24:00'],
  ]
  for (const [offset, label, intervals] of cases) {
    const s = getScheduleForOffset(offset)
    assert.equal(s.offsetLabel, label, 'offset label ' + offset)
    assert.equal(s.simple, true, 'simple for ' + offset)
    assert.equal(s.intervalsText, intervals, 'intervals for ' + offset)
    assert.equal(s.weekdayText, 'Пн–Пт · Дорогое (×2)')
    assert.equal(s.weekendText, 'Сб–Вс — Дешёвое время весь день (×0.5)')
    assert.equal(s.outsideText, 'В будни вне этих окон — Дешёвое время (×0.5)')
    assert.equal(s.shiftNote, '')
  }
})

test('getScheduleForOffset: UTC−2 splits the first window across local midnight', () => {
  const s = getScheduleForOffset(-120)
  assert.equal(s.offsetLabel, 'UTC−2')
  assert.equal(s.simple, false)
  assert.equal(s.intervalsText, '00:00–02:00 · 04:00–08:00 · 23:00–24:00')
  assert.equal(s.weekdayText, 'Пн–Чт · Дорогое (×2); Пт · Дорогое (×2); Вс · Дорогое (×2)')
  assert.equal(s.weekendText, 'Сб — Дешёвое время весь день (×0.5)')
  assert.equal(s.outsideText, 'В остальное время — Дешёвое время (×0.5)')
  assert.equal(s.weekendAllCheap, false)
  assert.match(s.shiftNote, /соседний день/)
  assert.deepEqual(s.groups.map((g) => ({ days: [...g.days], label: g.label, ranges: [...g.ranges], free: g.free })), [
    { days: [1, 2, 3, 4], label: 'Пн–Чт', ranges: ['00:00–02:00', '04:00–08:00', '23:00–24:00'], free: false },
    { days: [5], label: 'Пт', ranges: ['00:00–02:00', '04:00–08:00'], free: false },
    { days: [6], label: 'Сб', ranges: [], free: true },
    { days: [0], label: 'Вс', ranges: ['23:00–24:00'], free: false },
  ])
  assert.deepEqual([...s.freeDays], [6])
})

test('getScheduleForOffset: UTC−5 moves windows to previous local days', () => {
  const s = getScheduleForOffset(-300)
  assert.equal(s.offsetLabel, 'UTC−5')
  assert.equal(s.simple, false)
  assert.equal(s.intervalsText, '01:00–05:00 · 20:00–23:00')
  assert.equal(s.weekdayText, 'Пн–Чт · Дорогое (×2); Пт · Дорогое (×2); Вс · Дорогое (×2)')
  assert.equal(s.weekendText, 'Сб — Дешёвое время весь день (×0.5)')
  assert.equal(s.outsideText, 'В остальное время — Дешёвое время (×0.5)')
  assert.equal(s.weekendAllCheap, false)
  assert.deepEqual(s.groups.map((g) => ({ days: [...g.days], label: g.label, ranges: [...g.ranges], free: g.free })), [
    { days: [1, 2, 3, 4], label: 'Пн–Чт', ranges: ['01:00–05:00', '20:00–23:00'], free: false },
    { days: [5], label: 'Пт', ranges: ['01:00–05:00'], free: false },
    { days: [6], label: 'Сб', ranges: [], free: true },
    { days: [0], label: 'Вс', ranges: ['20:00–23:00'], free: false },
  ])
})

test('getScheduleForOffset: UTC−12 and UTC+14:30 group local days truthfully', () => {
  const west = getScheduleForOffset(-720)
  assert.equal(west.offsetLabel, 'UTC−12')
  assert.equal(west.simple, false)
  assert.equal(west.weekdayText, 'Пн–Чт · Дорогое (×2); Вс · Дорогое (×2)')
  assert.equal(west.weekendText, 'Пт–Сб — Дешёвое время весь день (×0.5)')
  assert.equal(west.weekendAllCheap, false)
  assert.deepEqual(west.groups.map((g) => ({ days: [...g.days], label: g.label, ranges: [...g.ranges], free: g.free })), [
    { days: [1, 2, 3, 4], label: 'Пн–Чт', ranges: ['13:00–16:00', '18:00–22:00'], free: false },
    { days: [5, 6], label: 'Пт–Сб', ranges: [], free: true },
    { days: [0], label: 'Вс', ranges: ['13:00–16:00', '18:00–22:00'], free: false },
  ])
  assert.deepEqual([...west.freeDays], [5, 6])

  const east = getScheduleForOffset(870)
  assert.equal(east.offsetLabel, 'UTC+14:30')
  assert.equal(east.simple, false)
  assert.equal(east.weekendText, 'Вс — Дешёвое время весь день (×0.5)')
  assert.equal(east.weekendAllCheap, false)
  assert.deepEqual(east.groups.map((g) => ({ days: [...g.days], label: g.label, ranges: [...g.ranges], free: g.free })), [
    { days: [1], label: 'Пн', ranges: ['15:30–18:30', '20:30–24:00'], free: false },
    { days: [2, 3, 4, 5], label: 'Вт–Пт', ranges: ['00:00–00:30', '15:30–18:30', '20:30–24:00'], free: false },
    { days: [6], label: 'Сб', ranges: ['00:00–00:30'], free: false },
    { days: [0], label: 'Вс', ranges: [], free: true },
  ])
  assert.equal(east.intervalsText, '00:00–00:30 · 15:30–18:30 · 20:30–24:00')
})

test('schedule matches UTC classification minute-by-minute for many offsets', () => {
  const offsets = [
    -720, -705, -480, -345, -330, -300, -240, -210, -120, -90, -60, -45, -30,
    0, 30, 45, 60, 120, 180, 210, 240, 270, 330, 345, 420, 480, 525, 540, 570,
    600, 630, 660, 720, 765, 780, 810, 840, 870, 900,
  ]
  const baseMondayLocal = utc(2026, 1, 5) // a Monday, used as local wall-clock zero
  for (const offset of offsets) {
    const sched = getScheduleForOffset(offset)
    const byWeekday = new Map()
    for (const group of sched.groups) {
      for (const weekday of group.days) {
        assert.equal(byWeekday.has(weekday), false, 'weekday listed once, offset ' + offset)
        byWeekday.set(weekday, group.intervals)
      }
    }
    assert.equal(byWeekday.size, 7, 'all seven local weekdays covered, offset ' + offset)
    let totalExpensive = 0
    for (let mondayIndex = 0; mondayIndex < 7; mondayIndex++) {
      const localWeekday = (mondayIndex + 1) % 7
      const intervals = byWeekday.get(localWeekday)
      for (let minute = 0; minute < 1440; minute++) {
        const wall = baseMondayLocal + mondayIndex * DAY + minute * 60000
        const actual = intervals.some((item) => minute >= item.start && minute < item.end)
        const expected = isExpensiveAt(wall - offset * 60000)
        if (actual !== expected) {
          assert.fail(`offset ${offset}, local weekday ${localWeekday}, minute ${minute}: schedule says ${actual}, UTC says ${expected}`)
        }
        if (actual) totalExpensive++
      }
    }
    assert.equal(totalExpensive, 5 * (180 + 240), 'locally expensive minutes per week, offset ' + offset)
    assert.equal(sched.simple, offset >= -60 && offset <= 840, 'simple range, offset ' + offset)
    assert.equal(sched.weekendAllCheap, [...sched.freeDays].includes(6) && [...sched.freeDays].includes(0), 'weekendAllCheap, offset ' + offset)
    assert.equal(sched.weekendText === '', sched.freeDays.length === 0, 'weekendText presence, offset ' + offset)
    assert.equal(sched.shiftNote === '', sched.simple, 'shiftNote only for shifted zones, offset ' + offset)
    if (sched.simple) {
      assert.equal(sched.weekendText, 'Сб–Вс — Дешёвое время весь день (×0.5)')
      assert.equal(sched.weekdayText, 'Пн–Пт · Дорогое (×2)')
      assert.equal(sched.outsideText, 'В будни вне этих окон — Дешёвое время (×0.5)')
    } else {
      assert.equal(sched.outsideText, 'В остальное время — Дешёвое время (×0.5)')
      assert.equal(sched.weekendText, sched.freeDays.length ? [...sched.freeGroups].map((g) => g.label).join(', ') + ' — Дешёвое время весь день (×0.5)' : '')
    }
    const seenRanges = []
    for (const group of sched.groups) {
      assert.equal(group.ranges.length, group.intervals.length)
      group.ranges.forEach((range, i) => {
        assert.match(range, /^\d{2}:\d{2}–\d{2}:\d{2}$/)
        const [start, end] = group.intervals[i] ? [group.intervals[i].start, group.intervals[i].end] : [NaN, NaN]
        assert.equal(range, String(Math.floor(start / 60)).padStart(2, '0') + ':' + String(start % 60).padStart(2, '0') + '–' + String(Math.floor(end / 60)).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0'))
        if (group.intervals[i]) seenRanges.push(range)
      })
    }
    assert.ok(sched.intervalsText.length > 0 || sched.expensiveGroups.length === 0, 'intervalsText is filled, offset ' + offset)
  }
})

test('schedule input validation and rounding', () => {
  for (const bad of [NaN, Infinity, -Infinity, '180', null, undefined, {}, []]) {
    assert.throws(() => getScheduleForOffset(bad), TypeError)
  }
  assert.equal(getScheduleForOffset(180.4).offsetMinutes, 180)
  assert.equal(getScheduleForOffset(179.6).offsetMinutes, 180)
  assert.equal(getScheduleForOffset(180.4).offsetLabel, 'UTC+3')
})

test('invalid dates are rejected; defaults and accepted inputs work', () => {
  for (const bad of ['not a date', '', '   ', new Date('invalid'), NaN, Infinity, null, {}, [], true, () => {}]) {
    assert.throws(() => getTariff(bad), TypeError, 'getTariff rejects ' + String(bad))
    assert.throws(() => getNextTransition(bad), TypeError, 'getNextTransition rejects ' + String(bad))
    assert.throws(() => isExpensiveAt(bad), TypeError, 'isExpensiveAt rejects ' + String(bad))
  }
  const now = Date.now()
  const live = getTariff()
  assert.ok(live.kind === 'cheap' || live.kind === 'expensive')
  assert.ok(live.endsAt > now - 1000)
  assert.ok(getNextTransition() > now - 1000)
  const byNumber = getTariff(utcOn(4, 10, 22, 46))
  assert.equal(byNumber.kind, 'cheap')
  assert.equal(byNumber.endsAt, utc(2026, 1, 12, 1))
  const byIso = getTariff('2026-01-09T10:22:46Z')
  assert.deepEqual(byIso, byNumber)
  const byOffsetString = getTariff('2026-01-09T13:22:46+03:00')
  assert.deepEqual(byOffsetString, byNumber)
  assert.equal(getNextTransition(new Date(utcOn(4, 10, 22, 46))), utc(2026, 1, 12, 1))
})
