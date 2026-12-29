import test from 'node:test'
import assert from 'node:assert/strict'
import {
  loadClient, createHarness, createReactRuntime, byClass, byTag, collectText, findAll, isElement,
} from './helpers.mjs'

const FRIDAY_CHEAP = Date.UTC(2026, 0, 9, 10, 22, 46) // Friday, cheap, weekend ahead
const MONDAY_EXPENSIVE = Date.UTC(2026, 0, 5, 2, 0, 0) // Monday 02:00 UTC, inside 01:00–04:00

function setup({ now = FRIDAY_CHEAP, tzOffsetMinutes = 0, storage = { 'dsh-tariff:timezone': 'msk' }, localeId = 'ru' } = {}) {
  const runtime = createReactRuntime()
  const loaded = loadClient({ runtime, now, tzOffsetMinutes, storage })
  const h = createHarness({ localeId })
  loaded.plugin.apply(h.ctx)
  const pane = h.state.registrations.pane[0].component
  const wrapperTree = runtime.render(pane, { sessionId: 'sess-1' })
  const rightPane = byClass(wrapperTree, 'dsh-tariff-rightPane')
  assert.equal(rightPane.length, 1, 'right pane has its wrapper')
  const panelElement = rightPane[0].children.find((child) => isElement(child) && typeof child.type === 'function')
  assert.ok(panelElement, 'right pane renders the panel component')
  let tree = runtime.render(panelElement.type, panelElement.props)
  const app = {
    loaded, h, runtime, wrapperTree, storage,
    get tree() { return tree },
    rerender() { tree = runtime.render(panelElement.type, panelElement.props); return tree },
    button(label) {
      const found = byTag(tree, 'button').filter((button) => collectText(button) === label)
      assert.equal(found.length, 1, 'exactly one button labelled ' + label)
      return found[0]
    },
    click(label) {
      const button = this.button(label)
      assert.equal(typeof button.props.onClick, 'function')
      button.props.onClick()
      return this.rerender()
    },
    chip() { return byClass(tree, 'dsh-tariff-chip')[0] },
    dispose() { runtime.unmount(); h.disposeAll() },
  }
  return app
}

function scheduleRows(tree) {
  return byClass(tree, 'dsh-tariff-schedRow').map((row) => ({
    kind: row.props['data-kind'],
    main: collectText(byClass(row, 'dsh-tariff-schedMain')[0]),
    times: byClass(row, 'dsh-tariff-schedTimes').map(collectText).join('|'),
    dots: byClass(row, 'dsh-tariff-dot').length,
  }))
}

test('renders the camera-style panel: header, clock, chip, countdown, switchers and schedule', () => {
  const app = setup({ storage: { 'dsh-tariff:timezone': 'msk' } })
  try {
    const { tree, wrapperTree } = app

    // Wrapper carries one style tag with the prefixed CSS.
    const styles = byTag(wrapperTree, 'style')
    assert.equal(styles.length, 1)
    const css = styles[0].children.join('')
    assert.match(css, /\.dsh-tariff-panel\{/)
    assert.match(css, /container-type:inline-size/)
    assert.match(css, /@container \(max-width:430px\)/)
    assert.match(css, /:focus-visible\{outline:2px solid var\(--dsw-alias-brand-primary\)/)
    assert.match(css, /--dsw-alias-button-primary-fill/)
    assert.match(css, /--dsw-alias-bg-layer-1/)
    assert.match(css, /--dsw-alias-bg-layer-2/)
    assert.match(css, /--dsw-alias-border-l1/)
    assert.match(css, /--dsw-alias-state-success-primary/)
    assert.match(css, /--dsw-alias-state-error-primary/)
    assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'no hex colors in CSS')
    assert.doesNotMatch(css, /\brgba?\(/, 'no rgb colors in CSS')
    assert.doesNotMatch(css, /\bhsla?\(/, 'no hsl colors in CSS')

    const panel = byTag(tree, 'section')[0]
    assert.equal(panel.props.className, 'dsh-tariff-panel')
    assert.equal(panel.props['aria-label'], 'Тариф')
    assert.equal(panel.props['data-zone'], 'msk')
    assert.equal(panel.props['data-mode'], 'auto')
    assert.equal(panel.props['data-kind'], 'cheap')

    // Header: icon + one-word title + version badge on the left, clock on the right.
    const heading = byClass(tree, 'dsh-tariff-heading')[0]
    assert.equal(collectText(heading), 'Тарифv1.1.0')
    assert.equal(byClass(heading, 'dsh-tariff-version')[0].props['aria-label'], 'Версия 1.1.0')
    assert.equal(byClass(tree, 'dsh-tariff-clock')[0].children.length > 0, true)
    assert.equal(collectText(byClass(tree, 'dsh-tariff-clock')[0]), '13:22:46 UTC+3')
    const headerIcons = findAll(heading, (el) => typeof el.type === 'function' && el.type.name === 'TariffIcon')
    assert.equal(headerIcons.length, 1)
    const headerSvg = app.runtime.render(headerIcons[0].type, headerIcons[0].props)
    assert.equal(headerSvg.type, 'svg')
    assert.equal(headerSvg.props['aria-hidden'], 'true')
    assert.equal(headerSvg.props.width, 16)

    // Status chip + real countdown to Monday 01:00 UTC = 62:37:14.
    const chip = app.chip()
    assert.equal(chip.props.role, 'status')
    assert.equal(chip.props['data-kind'], 'cheap')
    assert.equal(collectText(chip), 'Дешёвое время · ×0.5')
    assert.equal(byClass(tree, 'dsh-tariff-chip-manual').length, 0, 'no manual marker in auto mode')
    assert.equal(collectText(byClass(tree, 'dsh-tariff-countLabel')[0]), 'До дорогого времени:')
    const countdown = byClass(tree, 'dsh-tariff-countValue')[0]
    assert.equal(collectText(countdown), '62:37:14')
    assert.equal(countdown.props.role, 'timer')
    assert.equal(collectText(byClass(tree, 'dsh-tariff-countMeta')[0]), 'Смена: Пн, 04:00 UTC+3', 'Monday 01:00 UTC is 04:00 in MSK')
    assert.equal(byClass(tree, 'dsh-tariff-previewCard').length, 0)

    // Section headings.
    assert.deepEqual(byTag(tree, 'h3').map(collectText), ['ЧАСОВОЙ ПОЯС', 'РЕЖИМ ПРОСМОТРА', 'РАСПИСАНИЕ · UTC+3'])

    // Time zone group.
    const groups = findAll(tree, (el) => el.props.role === 'group')
    assert.equal(groups.length, 2)
    assert.equal(groups[0].props['aria-label'], 'Часовой пояс')
    assert.equal(groups[1].props['aria-label'], 'Режим просмотра')
    const zoneButtons = byTag(groups[0], 'button')
    assert.deepEqual(zoneButtons.map(collectText), ['Местное', 'МСК', 'UTC'])
    assert.deepEqual(zoneButtons.map((b) => b.props['aria-pressed']), ['false', 'true', 'false'])
    assert.equal(zoneButtons.every((b) => b.props.type === 'button'), true)
    assert.equal(collectText(byClass(tree, 'dsh-tariff-hint')[0]), 'Фиксированное смещение: UTC+3.')

    // View mode group.
    const modeButtons = byTag(groups[1], 'button')
    assert.deepEqual(modeButtons.map(collectText), ['Авто', 'Дорогое', 'Дешёвое'])
    assert.deepEqual(modeButtons.map((b) => b.props['aria-pressed']), ['true', 'false', 'false'])
    assert.equal(modeButtons.every((b) => b.props.type === 'button'), true)
    assert.equal(collectText(byClass(tree, 'dsh-tariff-hint')[1]), '«Дорогое» и «Дешёвое» — предпросмотр вида; реальный тариф не меняется.')

    // Schedule: expensive row with red dot + times, weekend row, outside row.
    assert.deepEqual(scheduleRows(tree), [
      { kind: 'expensive', main: 'Пн–Пт · Дорогое (×2)', times: '04:00–07:00 · 09:00–13:00', dots: 1 },
      { kind: 'cheap', main: 'Сб–Вс — Дешёвое время весь день (×0.5)', times: '', dots: 1 },
      { kind: 'cheap', main: 'В будни вне этих окон — Дешёвое время (×0.5)', times: '', dots: 1 },
    ])
    assert.equal(collectText(byClass(tree, 'dsh-tariff-schedNote')[0]), 'Окна заданы по UTC: Пн–Пт · 01:00–04:00 · 06:00–10:00.')
    const dots = byClass(tree, 'dsh-tariff-dot')
    assert.equal(dots.every((dot) => dot.props['aria-hidden'] === 'true'), true)
    const iconElements = findAll(tree, (el) => typeof el.type === 'function' && (el.type.name === 'TariffIcon' || el.type.name === 'EyeIcon'))
    assert.equal(iconElements.length >= 1, true)
    for (const icon of iconElements) {
      const svg = app.runtime.render(icon.type, icon.props)
      assert.equal(svg.type, 'svg')
      assert.equal(svg.props['aria-hidden'], 'true')
    }
  } finally {
    app.dispose()
  }
})

test('switching the zone recomputes clock and schedule immediately and persists the choice', () => {
  const storage = { 'dsh-tariff:timezone': 'msk' }
  const app = setup({ storage })
  try {
    app.click('UTC')
    assert.equal(storage['dsh-tariff:timezone'], 'utc')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '10:22:46 UTC+0')
    assert.deepEqual(byTag(app.tree, 'h3').map(collectText)[2], 'РАСПИСАНИЕ · UTC+0')
    assert.deepEqual(scheduleRows(app.tree)[0], { kind: 'expensive', main: 'Пн–Пт · Дорогое (×2)', times: '01:00–04:00 · 06:00–10:00', dots: 1 })
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-hint')[0]), 'Всемирное время; расписание всегда задано по UTC.')
    assert.equal(collectText(app.chip()), 'Дешёвое время · ×0.5', 'real tariff does not depend on the zone')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countValue')[0]), '62:37:14')
    let zoneButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[0], 'button')
    assert.deepEqual(zoneButtons.map((b) => b.props['aria-pressed']), ['false', 'false', 'true'])

    app.click('Местное')
    assert.equal(storage['dsh-tariff:timezone'], 'local')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '10:22:46 UTC+0', 'browser offset in this harness is UTC')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-hint')[0]), 'Смещение браузера сейчас: UTC+0.')
    zoneButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[0], 'button')
    assert.deepEqual(zoneButtons.map((b) => b.props['aria-pressed']), ['true', 'false', 'false'])

    app.click('МСК')
    assert.equal(storage['dsh-tariff:timezone'], 'msk')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '13:22:46 UTC+3')
    assert.equal(collectText(byTag(app.tree, 'h3')[2]), 'РАСПИСАНИЕ · UTC+3')
  } finally {
    app.dispose()
  }
})

test('shifted local zone (UTC−5) shows truthful local-day rows and the shift note', () => {
  const storage = { 'dsh-tariff:timezone': 'local' }
  const app = setup({ storage, tzOffsetMinutes: 300 }) // getTimezoneOffset() = 300 → UTC−5
  try {
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '05:22:46 UTC−5')
    assert.equal(collectText(byTag(app.tree, 'h3')[2]), 'РАСПИСАНИЕ · UTC−5')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-hint')[0]), 'Смещение браузера сейчас: UTC−5.')
    assert.deepEqual(scheduleRows(app.tree), [
      { kind: 'expensive', main: 'Пн–Чт · Дорогое (×2)', times: '01:00–05:00 · 20:00–23:00', dots: 1 },
      { kind: 'expensive', main: 'Пт · Дорогое (×2)', times: '01:00–05:00', dots: 1 },
      { kind: 'cheap', main: 'Сб — Дешёвое время весь день (×0.5)', times: '', dots: 1 },
      { kind: 'expensive', main: 'Вс · Дорогое (×2)', times: '20:00–23:00', dots: 1 },
      { kind: 'cheap', main: 'В остальное время — Дешёвое время (×0.5)', times: '', dots: 1 },
    ])
    const note = collectText(byClass(app.tree, 'dsh-tariff-schedNote')[0])
    assert.match(note, /^Дни недели и время — по выбранному поясу: часть окон переходит на соседний день относительно UTC\./)
    assert.match(note, /Окна заданы по UTC: Пн–Пт · 01:00–04:00 · 06:00–10:00\.$/)
    // 05:22:46 local Friday is 10:22:46 UTC → still the real cheap tariff.
    assert.equal(collectText(app.chip()), 'Дешёвое время · ×0.5')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countValue')[0]), '62:37:14')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countMeta')[0]), 'Смена: Вс, 20:00 UTC−5')
  } finally {
    app.dispose()
  }
})

test('manual preview modes change the chip and hide the countdown behind an honest preview card', () => {
  const storage = { 'dsh-tariff:timezone': 'msk' }
  const app = setup({ storage })
  try {
    app.click('Дорогое')
    assert.equal(storage['dsh-tariff:mode'], 'expensive')
    assert.equal(app.chip().props['data-kind'], 'expensive')
    assert.equal(app.chip().props.role, 'status')
    assert.equal(collectText(app.chip()), 'Дорогое время · ×2')
    assert.equal(byClass(app.tree, 'dsh-tariff-chip-manual').length, 1)
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-chip-manual')[0]), 'Ручной просмотр')
    assert.equal(byClass(app.tree, 'dsh-tariff-countValue').length, 0, 'no countdown in manual mode')
    assert.equal(byClass(app.tree, 'dsh-tariff-countCard').length, 0)
    assert.equal(byClass(app.tree, 'dsh-tariff-previewCard').length, 1)
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-previewHead')[0]), 'Ручной предпросмотр')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-previewText')[0]), 'Показан вид «Дорогое время · ×2». Реальный тариф сейчас: «Дешёвое время · ×0.5».')
    assert.equal(byTag(app.tree, 'section')[0].props['data-kind'], 'expensive')
    assert.equal(byTag(app.tree, 'section')[0].props['data-mode'], 'expensive')
    let modeButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[1], 'button')
    assert.deepEqual(modeButtons.map((b) => b.props['aria-pressed']), ['false', 'true', 'false'])
    assert.equal(byClass(app.tree, 'dsh-tariff-previewHead')[0].children.some((child) => isElement(child) && typeof child.type === 'function' && child.type.name === 'EyeIcon'), true)

    app.click('Дешёвое')
    assert.equal(storage['dsh-tariff:mode'], 'cheap')
    assert.equal(app.chip().props['data-kind'], 'cheap')
    assert.equal(collectText(app.chip()), 'Дешёвое время · ×0.5')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-chip-manual')[0]), 'Ручной просмотр')
    assert.equal(byClass(app.tree, 'dsh-tariff-countValue').length, 0)
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-previewText')[0]), 'Показан вид «Дешёвое время · ×0.5». Реальный тариф сейчас: «Дешёвое время · ×0.5».')
    modeButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[1], 'button')
    assert.deepEqual(modeButtons.map((b) => b.props['aria-pressed']), ['false', 'false', 'true'])

    app.click('Авто')
    assert.equal(storage['dsh-tariff:mode'], 'auto')
    assert.equal(app.chip().props['data-kind'], 'cheap')
    assert.equal(collectText(app.chip()), 'Дешёвое время · ×0.5')
    assert.equal(byClass(app.tree, 'dsh-tariff-chip-manual').length, 0)
    assert.equal(byClass(app.tree, 'dsh-tariff-previewCard').length, 0)
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countValue')[0]), '62:37:14')
    assert.equal(byClass(app.tree, 'dsh-tariff-countCard')[0].props['data-kind'], 'cheap')
    modeButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[1], 'button')
    assert.deepEqual(modeButtons.map((b) => b.props['aria-pressed']), ['true', 'false', 'false'])
  } finally {
    app.dispose()
  }
})

test('saved zone and manual mode are restored on the next mount', () => {
  const storage = { 'dsh-tariff:timezone': 'utc', 'dsh-tariff:mode': 'expensive' }
  const app = setup({ storage })
  try {
    let zoneButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[0], 'button')
    assert.deepEqual(zoneButtons.map((b) => b.props['aria-pressed']), ['false', 'false', 'true'])
    let modeButtons = byTag(findAll(app.tree, (el) => el.props.role === 'group')[1], 'button')
    assert.deepEqual(modeButtons.map((b) => b.props['aria-pressed']), ['false', 'true', 'false'])
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '10:22:46 UTC+0')
    assert.equal(collectText(byTag(app.tree, 'h3')[2]), 'РАСПИСАНИЕ · UTC+0')
    assert.equal(collectText(app.chip()), 'Дорогое время · ×2')
    assert.equal(byClass(app.tree, 'dsh-tariff-countValue').length, 0)
    assert.equal(byClass(app.tree, 'dsh-tariff-previewCard').length, 1)
    // The real tariff stays cheap even though the view shows the expensive look.
    assert.match(collectText(byClass(app.tree, 'dsh-tariff-previewText')[0]), /Реальный тариф сейчас: «Дешёвое время · ×0\.5»/)

    app.click('Авто')
    assert.equal(storage['dsh-tariff:mode'], 'auto')
    assert.equal(collectText(app.chip()), 'Дешёвое время · ×0.5')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countValue')[0]), '62:37:14')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countLabel')[0]), 'До дорогого времени:')
  } finally {
    app.dispose()
  }
})

test('inside an expensive window the chip is expensive and the countdown ends at the window edge', () => {
  const app = setup({ now: MONDAY_EXPENSIVE, storage: { 'dsh-tariff:timezone': 'msk' } })
  try {
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '05:00:00 UTC+3')
    assert.equal(app.chip().props['data-kind'], 'expensive')
    assert.equal(collectText(app.chip()), 'Дорогое время · ×2')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countLabel')[0]), 'До дешёвого времени:')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countValue')[0]), '02:00:00')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countMeta')[0]), 'Смена: Пн, 07:00 UTC+3')
    assert.equal(byClass(app.tree, 'dsh-tariff-countCard')[0].props['data-kind'], 'expensive')
    assert.equal(byTag(app.tree, 'section')[0].props['data-kind'], 'expensive')
    // The schedule itself is the same; the chip is the live state.
    assert.equal(scheduleRows(app.tree)[0].times, '04:00–07:00 · 09:00–13:00')
    // Manual switch in the expensive window still only previews the look.
    app.click('Дешёвое')
    assert.equal(app.chip().props['data-kind'], 'cheap')
    assert.equal(collectText(app.chip()), 'Дешёвое время · ×0.5')
    assert.equal(byClass(app.tree, 'dsh-tariff-countValue').length, 0)
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-previewText')[0]), 'Показан вид «Дешёвое время · ×0.5». Реальный тариф сейчас: «Дорогое время · ×2».')
    assert.equal(app.storage['dsh-tariff:mode'], 'cheap')
  } finally {
    app.dispose()
  }
})

test('English locale translates the whole panel', () => {
  const storage = { 'dsh-tariff:timezone': 'utc' }
  const app = setup({ storage, localeId: 'en' })
  try {
    assert.equal(byTag(app.tree, 'section')[0].props['aria-label'], 'Tariff')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-heading')[0]), 'Tariffv1.1.0')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '10:22:46 UTC+0')
    assert.equal(collectText(app.chip()), 'Cheap time · ×0.5')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countLabel')[0]), 'Until expensive time:')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countMeta')[0]), 'Next change: Mon, 01:00 UTC+0')
    assert.deepEqual(byTag(app.tree, 'h3').map(collectText), ['TIME ZONE', 'VIEW MODE', 'SCHEDULE · UTC+0'])
    let groups = findAll(app.tree, (el) => el.props.role === 'group')
    assert.deepEqual(byTag(groups[0], 'button').map(collectText), ['Local', 'MSK', 'UTC'])
    assert.deepEqual(byTag(groups[1], 'button').map(collectText), ['Auto', 'Expensive', 'Cheap'])
    assert.deepEqual(scheduleRows(app.tree), [
      { kind: 'expensive', main: 'Mon–Fri · Expensive (×2)', times: '01:00–04:00 · 06:00–10:00', dots: 1 },
      { kind: 'cheap', main: 'Sat–Sun — Cheap all day (×0.5)', times: '', dots: 1 },
      { kind: 'cheap', main: 'Weekdays outside these windows — Cheap time (×0.5)', times: '', dots: 1 },
    ])
    app.click('Expensive')
    assert.equal(collectText(app.chip()), 'Expensive time · ×2')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-chip-manual')[0]), 'Manual view')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-previewHead')[0]), 'Manual preview')
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-previewText')[0]), 'Showing “Expensive time · ×2”. Actual tariff right now: “Cheap time · ×0.5”.')
    assert.equal(byClass(app.tree, 'dsh-tariff-countValue').length, 0)
    groups = findAll(app.tree, (el) => el.props.role === 'group')
    assert.deepEqual(byTag(groups[1], 'button').map((b) => b.props['aria-pressed']), ['false', 'true', 'false'])
  } finally {
    app.dispose()
  }
})

test('English locale translates the shifted-zone rows and the shift note', () => {
  const storage = { 'dsh-tariff:timezone': 'local' }
  const app = setup({ storage, localeId: 'en', tzOffsetMinutes: 300 })
  try {
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '05:22:46 UTC−5')
    assert.equal(collectText(byTag(app.tree, 'h3')[2]), 'SCHEDULE · UTC−5')
    assert.deepEqual(scheduleRows(app.tree).map((row) => row.main), [
      'Mon–Thu · Expensive (×2)',
      'Fri · Expensive (×2)',
      'Sat — Cheap all day (×0.5)',
      'Sun · Expensive (×2)',
      'At all other times — Cheap time (×0.5)',
    ])
    assert.equal(scheduleRows(app.tree)[0].times, '01:00–05:00 · 20:00–23:00')
    const note = collectText(byClass(app.tree, 'dsh-tariff-schedNote')[0])
    assert.match(note, /^Weekdays and times follow the selected zone: some windows move to the neighbouring day relative to UTC\./)
    assert.match(note, /Windows are defined in UTC: Mon–Fri · 01:00–04:00 · 06:00–10:00\.$/)
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-countMeta')[0]), 'Next change: Sun, 20:00 UTC−5')
  } finally {
    app.dispose()
  }
})

test('a failing localStorage write is swallowed and the switch still works in memory', () => {
  const storage = { 'dsh-tariff:timezone': 'msk' }
  const app = setup({ storage })
  try {
    app.loaded.sandbox.window.localStorage = {
      getItem(key) { return Object.prototype.hasOwnProperty.call(storage, key) ? storage[key] : null },
      setItem() { throw new Error('QuotaExceededError') },
    }
    assert.doesNotThrow(() => app.click('UTC'))
    assert.equal(collectText(byClass(app.tree, 'dsh-tariff-clock')[0]), '10:22:46 UTC+0', 'UI state changes even when persistence fails')
    assert.equal(collectText(byTag(app.tree, 'h3')[2]), 'РАСПИСАНИЕ · UTC+0')
    assert.equal(storage['dsh-tariff:timezone'], 'msk', 'the failed write leaves the old stored value')
    assert.doesNotThrow(() => app.click('Дорогое'))
    assert.equal(collectText(app.chip()), 'Дорогое время · ×2')
    assert.equal(byClass(app.tree, 'dsh-tariff-countValue').length, 0)
    assert.equal(storage['dsh-tariff:mode'], undefined)
    assert.equal(byTag(app.tree, 'section')[0].props['data-mode'], 'expensive')
  } finally {
    app.dispose()
  }
})
