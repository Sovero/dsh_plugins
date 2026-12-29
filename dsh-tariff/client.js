// Client half of dsh-tariff: a "Тариф" item in the left sidebar panel list,
// a main bridge that opens the right-sidebar tab, and the panel. Plain browser
// JavaScript, no imports and no JSX; React comes from the DSH module table.
window.__ModuleLoader__.load({
  id: 'dsh-tariff',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'dsh-tariff'
    const TAB_ID = 'dsh-tariff'
    const VERSION = '1.1.0'
    const ZONE_KEY = 'dsh-tariff:timezone'
    const MODE_KEY = 'dsh-tariff:mode'
    const ZONES = ['local', 'msk', 'utc']
    const MODES = ['auto', 'expensive', 'cheap']

    // ── Dictionaries ────────────────────────────────────────────────────────
    const RU = {
      title: 'Тариф',
      trigger: 'Тариф',
      guide: 'Текущий тариф DeepSeek по UTC, обратный отсчёт до смены и расписание дорогих окон.',
      versionLabel: 'Версия {version}',
      chipCheap: 'Дешёвое время · ×0.5',
      chipExpensive: 'Дорогое время · ×2',
      manual: 'Ручной просмотр',
      manualPreview: 'Ручной предпросмотр',
      manualText: 'Показан вид «{shown}». Реальный тариф сейчас: «{real}».',
      untilExpensive: 'До дорогого времени:',
      untilCheap: 'До дешёвого времени:',
      nextChange: 'Смена: {day}, {time} {zone}',
      zoneSection: 'ЧАСОВОЙ ПОЯС',
      zoneAria: 'Часовой пояс',
      zoneLocal: 'Местное',
      zoneMsk: 'МСК',
      zoneUtc: 'UTC',
      zoneHintLocal: 'Смещение браузера сейчас: {zone}.',
      zoneHintMsk: 'Фиксированное смещение: UTC+3.',
      zoneHintUtc: 'Всемирное время; расписание всегда задано по UTC.',
      modeSection: 'РЕЖИМ ПРОСМОТРА',
      modeAria: 'Режим просмотра',
      modeAuto: 'Авто',
      modeExpensive: 'Дорогое',
      modeCheap: 'Дешёвое',
      modeHint: '«Дорогое» и «Дешёвое» — предпросмотр вида; реальный тариф не меняется.',
      scheduleTitle: 'РАСПИСАНИЕ',
      expensiveRow: '{days} · Дорогое (×2)',
      cheapAllDay: '{days} — Дешёвое время весь день (×0.5)',
      cheapOutside: 'В будни вне этих окон — Дешёвое время (×0.5)',
      cheapOutsideShifted: 'В остальное время — Дешёвое время (×0.5)',
      utcNote: 'Окна заданы по UTC: Пн–Пт · 01:00–04:00 · 06:00–10:00.',
      shiftNote: 'Дни недели и время — по выбранному поясу: часть окон переходит на соседний день относительно UTC.',
      wd0: 'Вс', wd1: 'Пн', wd2: 'Вт', wd3: 'Ср', wd4: 'Чт', wd5: 'Пт', wd6: 'Сб',
    }
    const EN = {
      title: 'Tariff',
      trigger: 'Tariff',
      guide: 'The current DeepSeek tariff in UTC, a countdown to the next change and the expensive-window schedule.',
      versionLabel: 'Version {version}',
      chipCheap: 'Cheap time · ×0.5',
      chipExpensive: 'Expensive time · ×2',
      manual: 'Manual view',
      manualPreview: 'Manual preview',
      manualText: 'Showing “{shown}”. Actual tariff right now: “{real}”.',
      untilExpensive: 'Until expensive time:',
      untilCheap: 'Until cheap time:',
      nextChange: 'Next change: {day}, {time} {zone}',
      zoneSection: 'TIME ZONE',
      zoneAria: 'Time zone',
      zoneLocal: 'Local',
      zoneMsk: 'MSK',
      zoneUtc: 'UTC',
      zoneHintLocal: 'Browser offset right now: {zone}.',
      zoneHintMsk: 'Fixed offset: UTC+3.',
      zoneHintUtc: 'Universal time; the schedule is always defined in UTC.',
      modeSection: 'VIEW MODE',
      modeAria: 'View mode',
      modeAuto: 'Auto',
      modeExpensive: 'Expensive',
      modeCheap: 'Cheap',
      modeHint: 'Expensive and Cheap only preview the look; the real tariff stays unchanged.',
      scheduleTitle: 'SCHEDULE',
      expensiveRow: '{days} · Expensive (×2)',
      cheapAllDay: '{days} — Cheap all day (×0.5)',
      cheapOutside: 'Weekdays outside these windows — Cheap time (×0.5)',
      cheapOutsideShifted: 'At all other times — Cheap time (×0.5)',
      utcNote: 'Windows are defined in UTC: Mon–Fri · 01:00–04:00 · 06:00–10:00.',
      shiftNote: 'Weekdays and times follow the selected zone: some windows move to the neighbouring day relative to UTC.',
      wd0: 'Sun', wd1: 'Mon', wd2: 'Tue', wd3: 'Wed', wd4: 'Thu', wd5: 'Fri', wd6: 'Sat',
    }
    const DICTS = { ru: RU, en: EN }

    function tr(t, key, vars) {
      let out
      try { out = typeof t === 'function' ? t(key) : undefined } catch { out = undefined }
      if (typeof out !== 'string' || out === '' || out === key) out = RU[key] || key
      if (vars) for (const k of Object.keys(vars)) out = out.split('{' + k + '}').join(String(vars[k]))
      return out
    }

    function makeT(locale) {
      const dict = DICTS[locale] || RU
      return (key) => (typeof dict[key] === 'string' && dict[key] !== '' ? dict[key] : (RU[key] || key))
    }

    let ctxGet = null
    let pendingOpen = null

    function log(level, message, extra) {
      try { console[level]('tariff: ' + message, extra === undefined ? '' : extra) } catch {}
    }

    function currentLocale() {
      try {
        const locale = ctxGet ? ctxGet('locale') : null
        const snap = locale && typeof locale.getSnapshot === 'function' ? locale.getSnapshot() : null
        const id = snap && (snap.locale || snap.id || snap.active || snap.current)
        return typeof id === 'string' ? id.slice(0, 2).toLowerCase() : 'ru'
      } catch { return 'ru' }
    }

    function labelText(key) {
      try { return tr(makeT(currentLocale()), key) } catch { return RU[key] || key }
    }

    // ── Tariff logic (a self-contained copy of lib/tariff.js) ───────────────
    // The browser bundle is loaded as a plain script without a build step, so
    // the pure module cannot be imported here. Semantics must stay identical
    // to lib/tariff.js; test/client-parity.test.mjs checks the two copies.
    const MINUTE_MS = 60000
    const DAY_MINUTES = 1440
    const UTC_EXPENSIVE_WINDOWS = Object.freeze([
      Object.freeze({ start: 60, end: 240 }),
      Object.freeze({ start: 360, end: 600 }),
    ])
    const WEEKDAY_ORDER = Object.freeze([1, 2, 3, 4, 5, 6, 0])
    const WEEKDAY_NAMES = Object.freeze({ 0: 'Вс', 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб' })
    const TARIFF_LABELS = Object.freeze({ cheap: 'Дешёвое время', expensive: 'Дорогое время' })

    function pad2(value) {
      return String(value).padStart(2, '0')
    }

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

    function isExpensiveAt(date) {
      const d = new Date(toEpoch(date === undefined ? new Date() : date))
      const weekday = d.getUTCDay()
      if (weekday < 1 || weekday > 5) return false
      const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 + d.getUTCMilliseconds() / 60000
      for (const win of UTC_EXPENSIVE_WINDOWS) {
        if (minutes >= win.start && minutes < win.end) return true
      }
      return false
    }

    function getNextTransition(date) {
      const t = toEpoch(date === undefined ? new Date() : date)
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
      throw new Error('dsh-tariff: next transition not found')
    }

    function getTariff(date) {
      const t = toEpoch(date === undefined ? new Date() : date)
      const expensive = isExpensiveAt(t)
      const kind = expensive ? 'expensive' : 'cheap'
      return {
        kind,
        multiplier: expensive ? 2 : 0.5,
        label: TARIFF_LABELS[kind],
        endsAt: getNextTransition(t),
      }
    }

    function formatCountdown(ms) {
      if (typeof ms !== 'number' || !Number.isFinite(ms)) return '00:00:00'
      const totalSeconds = ms <= 0 ? 0 : Math.ceil(ms / 1000)
      const hours = Math.floor(totalSeconds / 3600)
      const minutes = Math.floor((totalSeconds % 3600) / 60)
      const seconds = totalSeconds % 60
      return pad2(hours) + ':' + pad2(minutes) + ':' + pad2(seconds)
    }

    function formatOffset(offsetMinutes) {
      const total = assertOffset(offsetMinutes, 'formatOffset')
      const sign = total < 0 ? '−' : '+'
      const abs = Math.abs(total)
      const hours = Math.floor(abs / 60)
      const minutes = abs % 60
      return 'UTC' + sign + hours + (minutes === 0 ? '' : ':' + pad2(minutes))
    }

    function resolveOffset(zoneId, date) {
      const t = toEpoch(date === undefined ? new Date() : date)
      if (zoneId === 'msk') return 180
      if (zoneId === 'utc') return 0
      return -new Date(t).getTimezoneOffset()
    }

    function getZonedParts(date, offsetMinutes) {
      const t = toEpoch(date === undefined ? new Date() : date)
      const offset = assertOffset(offsetMinutes === undefined ? 0 : offsetMinutes, 'getZonedParts')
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

    function formatClock(date, offsetMinutes) {
      const p = getZonedParts(date, offsetMinutes)
      return pad2(p.hours) + ':' + pad2(p.minutes) + ':' + pad2(p.seconds)
    }

    function formatMinuteOfDay(value) {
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

    function getScheduleForOffset(offsetMinutes) {
      const offset = assertOffset(offsetMinutes, 'getScheduleForOffset')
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
        const weekday = (mondayIndex + 1) % 7
        intervalsByWeekday[weekday] = mergeIntervals(byMondayIndex[mondayIndex])
      }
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

    // ── Preferred zone / mode (localStorage, every access guarded) ───────────
    function storageGet(key) {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return null
        const raw = window.localStorage.getItem(key)
        return typeof raw === 'string' ? raw : null
      } catch { return null }
    }

    function storageSet(key, value) {
      try {
        if (typeof window === 'undefined' || !window.localStorage) return
        window.localStorage.setItem(key, value)
      } catch {}
    }

    function readZone() {
      const value = storageGet(ZONE_KEY)
      return ZONES.indexOf(value) >= 0 ? value : 'local'
    }

    function readMode() {
      const value = storageGet(MODE_KEY)
      return MODES.indexOf(value) >= 0 ? value : 'auto'
    }

    // ── Styles (theme tokens only; prefix dsh-tariff-) ──────────────────────
    const CSS = `.dsh-tariff-rightPane{box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:8px;background:var(--dsw-alias-bg-base)}
.dsh-tariff-panel{width:100%;max-width:100%;min-width:0;box-sizing:border-box;margin:0;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);overflow:hidden;font-size:13px;line-height:1.4;container-type:inline-size}
.dsh-tariff-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent}
.dsh-tariff-heading{display:flex;align-items:center;gap:7px;font-weight:650;font-size:13px;min-width:0;white-space:nowrap}
.dsh-tariff-heading svg{flex:0 0 auto;width:16px;height:16px;color:var(--dsw-alias-label-secondary)}
.dsh-tariff-version{display:inline-flex;align-items:center;flex:0 0 auto;padding:0 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:10px;font-weight:600;line-height:1.6;letter-spacing:.02em;font-variant-numeric:tabular-nums}
.dsh-tariff-headRight{display:flex;align-items:center;gap:6px;min-width:0}
.dsh-tariff-clock{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:650;font-size:12.5px;color:var(--dsw-alias-label-primary)}
.dsh-tariff-clockZone{font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-secondary)}
.dsh-tariff-body{padding:12px;display:flex;flex-direction:column;gap:10px;min-width:0}
.dsh-tariff-statusRow{display:flex;align-items:center;flex-wrap:wrap;gap:6px;min-width:0}
.dsh-tariff-chip{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);font-size:11px;font-weight:600;line-height:1.35;color:var(--dsw-alias-label-secondary);white-space:nowrap;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis}
.dsh-tariff-chip::before{content:"";width:6px;height:6px;flex:0 0 auto;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsh-tariff-chip[data-kind="cheap"]{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 38%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 8%,var(--dsw-alias-bg-layer-2))}
.dsh-tariff-chip[data-kind="cheap"]::before{background:var(--dsw-alias-state-success-primary)}
.dsh-tariff-chip[data-kind="expensive"]{color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 55%,var(--dsw-alias-label-primary));border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 38%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-layer-2))}
.dsh-tariff-chip[data-kind="expensive"]::before{background:var(--dsw-alias-state-error-primary)}
.dsh-tariff-chip-manual{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 38%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,var(--dsw-alias-bg-layer-2))}
.dsh-tariff-chip-manual::before{display:none}
.dsh-tariff-countCard{display:flex;flex-direction:column;gap:2px;padding:0;border:0;border-radius:0;background:transparent;min-width:0}
.dsh-tariff-countTop{display:flex;align-items:baseline;justify-content:space-between;gap:6px 10px;flex-wrap:wrap;min-width:0}
.dsh-tariff-countLabel{font-size:11.5px;font-weight:500;color:var(--dsw-alias-label-secondary);min-width:0}
.dsh-tariff-countValue{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:26px;font-weight:650;line-height:1.1;letter-spacing:.01em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);white-space:nowrap}
.dsh-tariff-countMeta{font-size:11px;color:var(--dsw-alias-label-secondary);min-width:0;overflow-wrap:anywhere}
.dsh-tariff-previewCard{display:flex;flex-direction:column;gap:2px;padding:0;border:0;border-radius:0;background:transparent;min-width:0}
.dsh-tariff-previewHead{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:650;color:var(--dsw-alias-label-primary)}
.dsh-tariff-previewHead svg{flex:0 0 auto;width:14px;height:14px;color:var(--dsw-alias-label-secondary)}
.dsh-tariff-previewText{margin:0;font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-tariff-block{display:flex;flex-direction:column;gap:6px;min-width:0;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-tariff-sectionTitle{margin:0;font-size:11px;line-height:1.4;font-weight:650;letter-spacing:.06em;color:var(--dsw-alias-label-secondary)}
.dsh-tariff-card{display:flex;flex-direction:column;gap:6px;padding:0;border:0;border-radius:0;background:transparent;min-width:0}
.dsh-tariff-seg{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);min-width:0}
.dsh-tariff-segBtn{appearance:none;min-width:0;min-height:28px;padding:0 6px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsh-tariff-segBtn:hover:not([aria-pressed="true"]){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-tariff-segBtn[aria-pressed="true"]{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary));color:var(--dsw-alias-label-primary-foreground,var(--dsw-alias-bg-base))}
.dsh-tariff-hint{margin:0;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-tariff-schedule{display:flex;flex-direction:column;gap:6px;padding:0;border:0;border-radius:0;background:transparent;min-width:0}
.dsh-tariff-schedRow{display:flex;flex-direction:column;gap:1px;min-width:0}
.dsh-tariff-schedMain{display:flex;align-items:flex-start;gap:6px;min-width:0;font-size:12.5px;font-weight:600;line-height:1.4;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.dsh-tariff-dot{flex:0 0 auto;width:6px;height:6px;margin-top:.44em;border-radius:50%;background:var(--dsw-alias-state-error-primary)}
.dsh-tariff-schedRow[data-kind="cheap"] .dsh-tariff-schedMain{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-tariff-schedRow[data-kind="cheap"] .dsh-tariff-dot{background:var(--dsw-alias-state-success-primary)}
.dsh-tariff-schedTimes{padding-left:12px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;font-weight:600;line-height:1.45;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.dsh-tariff-schedNote{margin:0;font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-tariff-panel button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
@container (max-width:430px){.dsh-tariff-rightPane{padding:6px}.dsh-tariff-panel{border-radius:12px}.dsh-tariff-head{gap:4px 8px;padding:9px 10px}.dsh-tariff-body{padding:10px;gap:8px}.dsh-tariff-clock{font-size:12px}.dsh-tariff-clockZone{font-size:10px}.dsh-tariff-version{font-size:9.5px;padding:0 5px}.dsh-tariff-segBtn{font-size:11.5px;padding:0 4px;min-height:27px}.dsh-tariff-countValue{font-size:24px}.dsh-tariff-block{padding-top:8px;gap:5px}}
@container (max-width:330px){.dsh-tariff-head{flex-wrap:wrap;row-gap:2px}.dsh-tariff-headRight{margin-left:auto}.dsh-tariff-body{padding:10px;gap:8px}.dsh-tariff-countTop{align-items:flex-start;flex-direction:column;gap:1px}.dsh-tariff-countValue{font-size:22px}.dsh-tariff-hint,.dsh-tariff-schedNote{display:none}}
`

    // ── Icons (currentColor, decorative) ────────────────────────────────────
    function TariffIcon(props) {
      const size = props && props.size ? props.size : 16
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('circle', { cx: 12, cy: 12.2, r: 8.4 }),
        h('path', { d: 'M12 7.6v4.6l3.2 1.9' }),
        h('path', { d: 'M18.6 4.1l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z', fill: 'currentColor', stroke: 'none' }))
    }

    function EyeIcon(props) {
      const size = props && props.size ? props.size : 15
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
        h('path', { d: 'M2.6 12s3.5-6.3 9.4-6.3S21.4 12 21.4 12s-3.5 6.3-9.4 6.3S2.6 12 2.6 12z' }),
        h('circle', { cx: 12, cy: 12, r: 2.6 }))
    }

    function weekdayName(t, weekday) {
      return tr(t, 'wd' + weekday)
    }

    function dayRangeLabel(t, days) {
      if (!days || !days.length) return ''
      if (days.length === 1) return weekdayName(t, days[0])
      return weekdayName(t, days[0]) + '–' + weekdayName(t, days[days.length - 1])
    }

    function zoneKey(id) {
      return id === 'msk' ? 'zoneMsk' : id === 'utc' ? 'zoneUtc' : 'zoneLocal'
    }

    function modeKey(id) {
      return id === 'expensive' ? 'modeExpensive' : id === 'cheap' ? 'modeCheap' : 'modeAuto'
    }

    // ── Sidebar trigger: icon only, the host renders the label ─────────────
    function Launcher() {
      return h(React.Fragment, null, h('style', null, CSS), h(TariffIcon, { size: 18 }))
    }

    // ── Main bridge: opens the native right-sidebar tab ────────────────────
    function MainBridge() {
      React.useEffect(() => {
        const layout = ctxGet ? ctxGet('layout') : null
        const right = ctxGet ? ctxGet('sidebarRight') : null
        // `null` is the host's reserved id for the Conversation main panel;
        // the right sidebar is mounted only while no global panel is selected.
        try { if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(null) }
        catch (error) { log('error', 'restore conversation panel failed', error) }

        if (pendingOpen && pendingOpen.timer !== null) clearTimeout(pendingOpen.timer)
        const request = { timer: null, attempts: 0 }
        pendingOpen = request
        const finish = () => { if (pendingOpen === request) pendingOpen = null }
        const retry = (delay) => {
          if (pendingOpen !== request) return
          if (++request.attempts < 30) request.timer = setTimeout(attempt, delay)
          else finish()
        }
        const attempt = () => {
          if (pendingOpen !== request) return
          request.timer = null
          try {
            const mountedSessionId = right && right.mounted && typeof right.mounted.getSnapshot === 'function' ? right.mounted.getSnapshot() : null
            if (!mountedSessionId) { retry(80); return }
            let tab = right.openTabs && typeof right.openTabs.getSnapshot === 'function'
              ? right.openTabs.getSnapshot().find((row) => row.sessionId === mountedSessionId && row.kind === TAB_ID)
              : null
            if (!tab && typeof right.openTab === 'function') {
              right.openTab(TAB_ID)
              tab = right.openTabs.getSnapshot().find((row) => row.sessionId === mountedSessionId && row.kind === TAB_ID)
            }
            if (!tab) { retry(80); return }
            if (typeof right.focus === 'function') right.focus(tab.tabId)
            if (typeof right.isExpanded === 'function' && !right.isExpanded() && typeof right.toggleExpanded === 'function') right.toggleExpanded()
            finish()
          } catch (error) {
            log('error', 'open tariff pane failed', error)
            retry(160)
          }
        }
        attempt()
        return () => {
          if (request.timer !== null) clearTimeout(request.timer)
          if (pendingOpen === request) pendingOpen = null
        }
      }, [])
      return null
    }

    function TariffRightPane(props) {
      return h(React.Fragment, null, h('style', null, CSS), h('div', { className: 'dsh-tariff-rightPane' }, h(TariffPanel, props || {})))
    }

    // ── Panel ───────────────────────────────────────────────────────────────
    function TariffPanel() {
      const t = makeT(currentLocale())
      const [now, setNow] = React.useState(() => Date.now())
      const [zone, setZone] = React.useState(readZone)
      const [mode, setMode] = React.useState(readMode)

      // Tick on every wall-clock second boundary; both timers are cleared on unmount.
      React.useEffect(() => {
        let interval = null
        let timeout = null
        const tick = () => setNow(Date.now())
        timeout = setTimeout(() => {
          tick()
          interval = setInterval(tick, 1000)
        }, Math.max(0, 1000 - (Date.now() % 1000)))
        return () => {
          clearTimeout(timeout)
          if (interval !== null) clearInterval(interval)
        }
      }, [])

      function chooseZone(id) {
        if (ZONES.indexOf(id) < 0) return
        setZone(id)
        storageSet(ZONE_KEY, id)
        setNow(Date.now())
      }

      function chooseMode(id) {
        if (MODES.indexOf(id) < 0) return
        setMode(id)
        storageSet(MODE_KEY, id)
        setNow(Date.now())
      }

      const offset = resolveOffset(zone, now)
      const offsetLabel = formatOffset(offset)
      const clock = formatClock(now, offset)
      const real = getTariff(now)
      const ends = getZonedParts(real.endsAt, offset)
      const endsAtText = pad2(ends.hours) + ':' + pad2(ends.minutes)
      const displayKind = mode === 'auto' ? real.kind : mode
      const isManual = mode !== 'auto'
      const shownChip = tr(t, displayKind === 'expensive' ? 'chipExpensive' : 'chipCheap')
      const realChip = tr(t, real.kind === 'expensive' ? 'chipExpensive' : 'chipCheap')
      const schedule = getScheduleForOffset(offset)
      const zoneHint = zone === 'local'
        ? tr(t, 'zoneHintLocal', { zone: offsetLabel })
        : zone === 'msk' ? tr(t, 'zoneHintMsk') : tr(t, 'zoneHintUtc')

      let hero
      if (isManual) {
        hero = h('div', { className: 'dsh-tariff-previewCard', 'data-mode': mode },
          h('div', { className: 'dsh-tariff-previewHead' }, h(EyeIcon, { size: 15 }), h('span', null, tr(t, 'manualPreview'))),
          h('p', { className: 'dsh-tariff-previewText' }, tr(t, 'manualText', { shown: shownChip, real: realChip })))
      } else {
        hero = h('div', { className: 'dsh-tariff-countCard', 'data-kind': real.kind },
          h('div', { className: 'dsh-tariff-countTop' },
            h('span', { className: 'dsh-tariff-countLabel' }, tr(t, real.kind === 'cheap' ? 'untilExpensive' : 'untilCheap')),
            h('span', { className: 'dsh-tariff-countValue', role: 'timer' }, formatCountdown(real.endsAt - now))),
          h('div', { className: 'dsh-tariff-countMeta' },
            tr(t, 'nextChange', { day: weekdayName(t, ends.weekday), time: endsAtText, zone: offsetLabel })))
      }

      return h('section', { className: 'dsh-tariff-panel', 'aria-label': tr(t, 'title'), 'data-zone': zone, 'data-mode': mode, 'data-kind': displayKind },
        h('div', { className: 'dsh-tariff-head' },
          h('div', { className: 'dsh-tariff-heading' },
            h(TariffIcon, { size: 16 }),
            h('span', null, tr(t, 'title')),
            h('span', { className: 'dsh-tariff-version', 'aria-label': tr(t, 'versionLabel', { version: VERSION }) }, 'v' + VERSION)),
          h('div', { className: 'dsh-tariff-headRight' },
            h('span', { className: 'dsh-tariff-clock' },
              h('span', null, clock),
              ' ',
              h('span', { className: 'dsh-tariff-clockZone' }, offsetLabel)))),
        h('div', { className: 'dsh-tariff-body' },
          h('div', { className: 'dsh-tariff-statusRow' },
            h('span', { className: 'dsh-tariff-chip', 'data-kind': displayKind, role: 'status' }, shownChip),
            isManual ? h('span', { className: 'dsh-tariff-chip dsh-tariff-chip-manual' }, tr(t, 'manual')) : null),
          hero,
          h('div', { className: 'dsh-tariff-block' },
            h('h3', { className: 'dsh-tariff-sectionTitle' }, tr(t, 'zoneSection')),
            h('div', { className: 'dsh-tariff-card' },
              h('div', { className: 'dsh-tariff-seg', role: 'group', 'aria-label': tr(t, 'zoneAria') },
                ZONES.map((id) => h('button', {
                  key: id, type: 'button', className: 'dsh-tariff-segBtn',
                  'aria-pressed': zone === id ? 'true' : 'false',
                  onClick: () => chooseZone(id),
                }, tr(t, zoneKey(id))))),
              h('p', { className: 'dsh-tariff-hint' }, zoneHint))),
          h('div', { className: 'dsh-tariff-block' },
            h('h3', { className: 'dsh-tariff-sectionTitle' }, tr(t, 'modeSection')),
            h('div', { className: 'dsh-tariff-card' },
              h('div', { className: 'dsh-tariff-seg', role: 'group', 'aria-label': tr(t, 'modeAria') },
                MODES.map((id) => h('button', {
                  key: id, type: 'button', className: 'dsh-tariff-segBtn',
                  'aria-pressed': mode === id ? 'true' : 'false',
                  onClick: () => chooseMode(id),
                }, tr(t, modeKey(id))))),
              h('p', { className: 'dsh-tariff-hint' }, tr(t, 'modeHint')))),
          h('div', { className: 'dsh-tariff-block' },
            h('h3', { className: 'dsh-tariff-sectionTitle' }, tr(t, 'scheduleTitle') + ' · ' + offsetLabel),
            h('div', { className: 'dsh-tariff-schedule' },
              schedule.groups.map((group, index) => {
                const main = h('span', { className: 'dsh-tariff-schedMain' },
                  h('span', { className: 'dsh-tariff-dot', 'aria-hidden': 'true' }),
                  group.free
                    ? tr(t, 'cheapAllDay', { days: dayRangeLabel(t, group.days) })
                    : tr(t, 'expensiveRow', { days: dayRangeLabel(t, group.days) }))
                return h('div', { key: 'schedule-' + index, className: 'dsh-tariff-schedRow', 'data-kind': group.free ? 'cheap' : 'expensive' },
                  main,
                  group.free ? null : h('span', { className: 'dsh-tariff-schedTimes' }, group.ranges.join(' · ')))
              }),
              h('div', { className: 'dsh-tariff-schedRow', 'data-kind': 'cheap' },
                h('span', { className: 'dsh-tariff-schedMain' },
                  h('span', { className: 'dsh-tariff-dot', 'aria-hidden': 'true' }),
                  tr(t, schedule.simple ? 'cheapOutside' : 'cheapOutsideShifted')))),
            h('p', { className: 'dsh-tariff-schedNote' },
              schedule.shiftNote ? tr(t, 'shiftNote') + ' ' + tr(t, 'utcNote') : tr(t, 'utcNote')))))
    }

    // ── Locale registration and DSH wiring ─────────────────────────────────
    function installLocale() {
      let locale = null
      try { locale = ctxGet ? ctxGet('locale') : null } catch (error) { log('error', 'locale service unavailable', error) }
      if (!locale || typeof locale.register !== 'function') return () => {}
      const disposers = []
      try {
        const dispose = locale.register(NS, { ru: RU, en: EN })
        if (typeof dispose === 'function') disposers.push(dispose)
      } catch (error) {
        log('warn', 'locale bulk register failed, trying per-locale', error)
        for (const id of ['ru', 'en']) {
          try {
            const dispose = locale.register(NS, id, DICTS[id])
            if (typeof dispose === 'function') disposers.push(dispose)
          } catch (inner) { log('error', 'locale register failed', inner) }
        }
      }
      return () => { for (const dispose of disposers.reverse()) { try { dispose() } catch {} } }
    }

    function apply(ctx) {
      ctxGet = ctx && typeof ctx.get === 'function' ? ctx.get.bind(ctx) : null
      const register = () => {
        const slots = ctxGet ? ctxGet('slots') : (ctx && ctx.slots)
        if (!slots) { log('error', 'slots service unavailable'); return () => {} }
        const disposeLocale = installLocale()
        const off = []

        try {
          off.push(slots.inject('sidebar.panellist', () => slots.register({
            name: 'sidebar.panellist', id: TAB_ID, order: 101,
            label: () => labelText('trigger'),
            locale: NS,
          }, Launcher)))
          off.push(slots.inject('main', () => slots.register({ name: 'main', key: TAB_ID }, MainBridge)))
        } catch (error) { log('error', 'sidebar action registration failed', error) }

        const sidebar = ctxGet ? ctxGet('sidebarRight') : null
        const tabs = ctxGet ? ctxGet('sidebarRightTabs') : null
        if (tabs && typeof tabs.register === 'function' && sidebar && typeof sidebar.openTab === 'function') {
          const disposers = []
          try {
            disposers.push(tabs.register({
              id: TAB_ID,
              kind: TAB_ID,
              keepMounted: true,
              priority: 'extension',
              title: () => labelText('title'),
              guide: [{ id: TAB_ID, order: 41, title: () => labelText('title'), description: () => labelText('guide') }],
            }))
            disposers.push(slots.inject('sidebar.right.pane.tab', () => slots.register({
              name: 'sidebar.right.pane.tab', key: TAB_ID,
              inject: (sessionId) => ({ sessionId }),
            }, TariffRightPane)))
            for (const dispose of disposers) off.push(dispose)
          } catch (error) {
            for (const dispose of disposers.reverse()) { try { if (typeof dispose === 'function') dispose() } catch {} }
            log('error', 'right pane registration failed', error)
          }
        } else {
          log('warn', 'right sidebar services unavailable; native tab was not registered')
        }

        return () => {
          if (pendingOpen && pendingOpen.timer !== null) { clearTimeout(pendingOpen.timer); pendingOpen.timer = null }
          pendingOpen = null
          for (const dispose of off.reverse()) { try { if (typeof dispose === 'function') dispose() } catch {} }
          try { disposeLocale() } catch {}
          ctxGet = null
        }
      }
      // Registrations happen synchronously in apply, exactly like the camera
      // plugin; the returned disposer is installed on the plugin scope via
      // ctx.effect so it is revoked when the plugin is stopped or reloaded.
      const cleanup = register()
      if (ctx && typeof ctx.effect === 'function') ctx.effect(() => cleanup, 'dsh-tariff: client UI')
      else return cleanup
      return undefined
    }

    const plugin = {
      inject: ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'],
      apply,
    }

    // Read-only hooks for the Node test suite; non-enumerable so the host
    // module table never sees them as plugin API.
    try {
      Object.defineProperty(plugin, '__test', {
        enumerable: false,
        value: Object.freeze({
          VERSION, ZONE_KEY, MODE_KEY, ZONES, MODES, RU, EN,
          getTariff, getNextTransition, getScheduleForOffset, formatCountdown, formatOffset,
          formatClock, getZonedParts, resolveOffset, isExpensiveAt,
          UTC_EXPENSIVE_WINDOWS, WEEKDAY_ORDER, WEEKDAY_NAMES,
          readZone, readMode,
        }),
      })
    } catch {}

    return plugin
  },
})
