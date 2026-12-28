// Pure tariff logic for dsh-tariff (ESM, no DOM, no Node-only APIs).
//
// DeepSeek base schedule, defined strictly in UTC:
//   expensive (×2): Monday–Friday, [01:00, 04:00) and [06:00, 10:00) UTC
//   cheap (×0.5):   everything else, including Saturday and Sunday
//
// Whether a moment is expensive is decided only by the UTC weekday and UTC
// time of day, never by the local calendar of the machine running the code.

export const MINUTE_MS = 60000
export const DAY_MINUTES = 1440

/** Expensive windows as minutes from UTC midnight, Monday–Friday only. */
export const UTC_EXPENSIVE_WINDOWS = Object.freeze([
  Object.freeze({ start: 60, end: 240 }), // 01:00–04:00 UTC
  Object.freeze({ start: 360, end: 600 }), // 06:00–10:00 UTC
])

/** JS weekday numbers (0 = Sunday … 6 = Saturday) in Monday-first order. */
export const WEEKDAY_ORDER = Object.freeze([1, 2, 3, 4, 5, 6, 0])
export const WEEKDAY_NAMES = Object.freeze({ 0: 'Вс', 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб' })

export const TIMEZONE_PRESETS = Object.freeze([
  Object.freeze({ id: 'local', label: 'Местное' }),
  Object.freeze({ id: 'msk', label: 'МСК', offsetMinutes: 180 }),
  Object.freeze({ id: 'utc', label: 'UTC', offsetMinutes: 0 }),
])
export const VIEW_MODES = Object.freeze(['auto', 'expensive', 'cheap'])

export const TARIFF_LABELS = Object.freeze({ cheap: 'Дешёвое время', expensive: 'Дорогое время' })

function pad2(value) {
  return String(value).padStart(2, '0')
}

/** Accepts a Date, an epoch-ms number or a parseable date string. */
function toEpoch(value) {
  let ms
  if (typeof value === 'number') ms = value
  else if (typeof value === 'string' && value.trim() !== '') ms = Date.parse(value)
  else if (value && typeof value.getTime === 'function') ms = value.getTime()
  else throw new TypeError('dsh-tariff: date must be a valid Date, timestamp or date string')
  if (typeof ms !== 'number' || !Number.isFinite(ms)) throw new TypeError('dsh-tariff: invalid date')
  return ms
}

function assertOffset(offsetMinutes, name) {
  if (typeof offsetMinutes !== 'number' || !Number.isFinite(offsetMinutes)) {
    throw new TypeError(name + ': offsetMinutes must be a finite number')
  }
  return Math.round(offsetMinutes)
}

/** True when the UTC weekday/time of the given instant is inside an expensive window. */
export function isExpensiveAt(date = new Date()) {
  const d = new Date(toEpoch(date))
  const weekday = d.getUTCDay()
  if (weekday < 1 || weekday > 5) return false
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 + d.getUTCMilliseconds() / 60000
  for (const win of UTC_EXPENSIVE_WINDOWS) {
    if (minutes >= win.start && minutes < win.end) return true
  }
  return false
}

/**
 * Epoch ms of the nearest moment strictly after `date` at which the state
 * flips (cheap→expensive or expensive→cheap). Candidate boundaries are the
 * four UTC window edges; a candidate counts only when the state just before
 * it differs from the state at it. Friday after 10:00 UTC therefore jumps to
 * Monday 01:00 UTC, because weekend boundaries change nothing.
 */
export function getNextTransition(date = new Date()) {
  const t = toEpoch(date)
  const d = new Date(t)
  const year = d.getUTCFullYear()
  const month = d.getUTCMonth()
  const day = d.getUTCDate()
  const boundaries = [60, 240, 360, 600]
  for (let add = 0; add <= 8; add++) {
    for (const boundary of boundaries) {
      const candidate = Date.UTC(year, month, day + add, Math.floor(boundary / 60), boundary % 60, 0, 0)
      if (candidate <= t) continue
      if (isExpensiveAt(candidate) !== isExpensiveAt(candidate - 1)) return candidate
    }
  }
  // The weekly schedule always has a transition within the next 8 days.
  throw new Error('dsh-tariff: next transition not found')
}

/**
 * Current tariff.
 * @returns {{kind:'cheap'|'expensive', multiplier:0.5|2, label:string, endsAt:number}}
 *   `endsAt` is the moment this state ends, i.e. the next transition.
 */
export function getTariff(date = new Date()) {
  const t = toEpoch(date)
  const expensive = isExpensiveAt(t)
  const kind = expensive ? 'expensive' : 'cheap'
  return {
    kind,
    multiplier: expensive ? 2 : 0.5,
    label: TARIFF_LABELS[kind],
    endsAt: getNextTransition(t),
  }
}

/**
 * Countdown as HH:MM:SS. Hours are not wrapped at 24 (a weekend wait is
 * shown as 62:37:14). Partial seconds round up so the display reaches
 * 00:00:00 only when the transition has actually happened.
 */
export function formatCountdown(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '00:00:00'
  const totalSeconds = ms <= 0 ? 0 : Math.ceil(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return pad2(hours) + ':' + pad2(minutes) + ':' + pad2(seconds)
}

/**
 * "UTC+3", "UTC+0", "UTC−5" (U+2212 minus), "UTC+5:30".
 */
export function formatOffset(offsetMinutes) {
  const total = assertOffset(offsetMinutes, 'formatOffset')
  const sign = total < 0 ? '−' : '+'
  const abs = Math.abs(total)
  const hours = Math.floor(abs / 60)
  const minutes = abs % 60
  return 'UTC' + sign + hours + (minutes === 0 ? '' : ':' + pad2(minutes))
}

/**
 * Offset of a named zone at `date`, in minutes east of UTC.
 * 'msk' is fixed +03:00 (no DST), 'utc' is +00:00, 'local' is the browser's
 * current offset at that instant. Unknown ids fall back to 'local'.
 */
export function resolveOffset(zoneId, date = new Date()) {
  const t = toEpoch(date)
  if (zoneId === 'msk') return 180
  if (zoneId === 'utc') return 0
  return -new Date(t).getTimezoneOffset()
}

/**
 * Wall-clock fields of `date` in a fixed-offset zone. Uses UTC getters on the
 * shifted instant, so it never depends on the machine's own time zone rules.
 */
export function getZonedParts(date = new Date(), offsetMinutes = 0) {
  const t = toEpoch(date)
  const offset = assertOffset(offsetMinutes, 'getZonedParts')
  const d = new Date(t + offset * MINUTE_MS)
  const hours = d.getUTCHours()
  const minutes = d.getUTCMinutes()
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    hours,
    minutes,
    seconds: d.getUTCSeconds(),
    minutesOfDay: hours * 60 + minutes,
  }
}

/** HH:MM:SS wall clock of `date` in a fixed-offset zone. */
export function formatClock(date = new Date(), offsetMinutes = 0) {
  const p = getZonedParts(date, offsetMinutes)
  return pad2(p.hours) + ':' + pad2(p.minutes) + ':' + pad2(p.seconds)
}

function formatMinuteOfDay(value) {
  // 1440 is printed as 24:00: an interval that ends exactly at local midnight.
  return pad2(Math.floor(value / 60)) + ':' + pad2(value % 60)
}

function formatRange(interval) {
  return formatMinuteOfDay(interval.start) + '–' + formatMinuteOfDay(interval.end)
}

function mergeIntervals(list) {
  const sorted = list.slice().sort((a, b) => a.start - b.start || a.end - b.end)
  const merged = []
  for (const item of sorted) {
    if (item.end <= item.start) continue
    const last = merged[merged.length - 1]
    if (last && item.start <= last.end) {
      if (item.end > last.end) last.end = item.end
    } else {
      merged.push({ start: item.start, end: item.end })
    }
  }
  return merged
}

function weekdaysLabel(days) {
  if (!days.length) return ''
  if (days.length === 1) return WEEKDAY_NAMES[days[0]]
  return WEEKDAY_NAMES[days[0]] + '–' + WEEKDAY_NAMES[days[days.length - 1]]
}

/**
 * Expensive schedule expressed in the wall clock of a fixed-offset zone.
 *
 * UTC weekday 1..5 is Monday..Friday; each UTC window is shifted by the
 * offset, split at local midnight when needed and re-grouped by local
 * weekday. `simple` is true only when the local schedule is still exactly
 * Monday–Friday with both windows on the same local day (UTC−1 … UTC+14,
 * including UTC+0 and MSK UTC+3); then `intervalsText`, `weekdayText`,
 * `weekendText` and `outsideText` reproduce the canonical rows:
 *   "04:00–07:00 · 09:00–13:00"
 *   "Пн–Пт · Дорогое (×2)"
 *   "Сб–Вс — Дешёвое время весь день (×0.5)"
 *   "В будни вне этих окон — Дешёвое время (×0.5)"
 * For shifted zones `groups` lists every local-weekday run with its own
 * intervals (including free runs), `weekendText` names only days that are
 * really cheap for the whole local day, and `shiftNote` explains the shift.
 */
export function getScheduleForOffset(offsetMinutes) {
  const offset = assertOffset(offsetMinutes, 'getScheduleForOffset')

  // Index local days from Monday: 0 = Monday … 6 = Sunday.
  const byMondayIndex = Array.from({ length: 7 }, () => [])
  for (let utcMondayIndex = 0; utcMondayIndex < 5; utcMondayIndex++) {
    for (const win of UTC_EXPENSIVE_WINDOWS) {
      const absStart = utcMondayIndex * DAY_MINUTES + win.start + offset
      const absEnd = utcMondayIndex * DAY_MINUTES + win.end + offset
      let cursor = absStart
      while (cursor < absEnd) {
        const localDay = Math.floor(cursor / DAY_MINUTES)
        const segmentEnd = Math.min(absEnd, (localDay + 1) * DAY_MINUTES)
        const mondayIndex = ((localDay % 7) + 7) % 7
        byMondayIndex[mondayIndex].push({
          start: cursor - localDay * DAY_MINUTES,
          end: segmentEnd - localDay * DAY_MINUTES,
        })
        cursor = segmentEnd
      }
    }
  }

  const intervalsByWeekday = {}
  for (let mondayIndex = 0; mondayIndex < 7; mondayIndex++) {
    const weekday = (mondayIndex + 1) % 7 // 0 = Sunday, 1 = Monday …
    intervalsByWeekday[weekday] = mergeIntervals(byMondayIndex[mondayIndex])
  }

  // Group consecutive weekdays (Monday-first) that share the same intervals.
  const rawGroups = []
  for (const weekday of WEEKDAY_ORDER) {
    const intervals = intervalsByWeekday[weekday]
    const signature = intervals.map((item) => item.start + '-' + item.end).join(',')
    const last = rawGroups[rawGroups.length - 1]
    if (last && last.signature === signature) last.days.push(weekday)
    else rawGroups.push({ days: [weekday], intervals, signature })
  }

  const groups = rawGroups.map((group) => {
    const days = Object.freeze(group.days.slice())
    const intervals = Object.freeze(group.intervals.map((item) => Object.freeze({ start: item.start, end: item.end })))
    return Object.freeze({
      days,
      label: weekdaysLabel(group.days),
      intervals,
      ranges: Object.freeze(intervals.map(formatRange)),
      free: intervals.length === 0,
    })
  })
  const expensiveGroups = Object.freeze(groups.filter((group) => !group.free))
  const freeGroups = Object.freeze(groups.filter((group) => group.free))
  const freeDays = Object.freeze(freeGroups.reduce((all, group) => all.concat(group.days), []))

  const simple = expensiveGroups.length === 1 && expensiveGroups[0].days.length === 5 && expensiveGroups[0].days.join(',') === '1,2,3,4,5'

  // Every distinct interval across the week, ordered by local clock time.
  const unique = new Map()
  for (const weekday of WEEKDAY_ORDER) {
    for (const item of intervalsByWeekday[weekday]) unique.set(item.start + '-' + item.end, item)
  }
  const allIntervals = Array.from(unique.values()).sort((a, b) => a.start - b.start || a.end - b.end)
  const intervalsText = allIntervals.map(formatRange).join(' · ')

  const weekendAllCheap = freeDays.includes(6) && freeDays.includes(0)
  const weekendText = freeDays.length ? weekdaysLabel(freeDays) + ' — Дешёвое время весь день (×0.5)' : ''
  const outsideText = simple ? 'В будни вне этих окон — Дешёвое время (×0.5)' : 'В остальное время — Дешёвое время (×0.5)'
  const weekdayText = simple
    ? 'Пн–Пт · Дорогое (×2)'
    : expensiveGroups.map((group) => group.label + ' · Дорогое (×2)').join('; ')
  const shiftNote = simple
    ? ''
    : 'Дни недели и время — по выбранному поясу: часть окон переходит на соседний день относительно UTC.'

  return {
    offsetMinutes: offset,
    offsetLabel: formatOffset(offset),
    simple,
    groups,
    expensiveGroups,
    freeGroups,
    freeDays,
    weekendAllCheap,
    intervalsText,
    weekdayText,
    weekendText,
    outsideText,
    shiftNote,
    utcNote: 'Окна заданы по UTC: Пн–Пт · 01:00–04:00 · 06:00–10:00.',
  }
}
