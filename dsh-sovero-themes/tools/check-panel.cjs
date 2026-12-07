// Живая проверка панели «Темы от Sovero»: темы встроены, переключение без
// перезагрузки, снятие темы возвращает штатную палитру, выбор переживает
// перезагрузку страницы.
// usage: node tools/check-panel.cjs [url]
const fs = require('node:fs')
const path = require('node:path')
const { open, sleep, OUT_DIR } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:62117'

const OPEN_PANEL = `(() => {
  const hit = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === 'Образы')
  if (!hit) return false
  hit.click()
  return true
})()`

/** Снимок состояния панели и следов темы в документе. */
const STATE = `(() => {
  const page = document.querySelector('[data-hub-page="sovero-themes"]')
  const style = page === null ? null : getComputedStyle(document.body)
  const html = getComputedStyle(document.documentElement)
  return {
    panel: page !== null,
    active: page === null ? null : page.getAttribute('data-hub-active'),
    current: page === null ? null : (page.querySelector('[data-hub-current]')?.textContent || null),
    error: page === null ? null : (page.querySelector('[data-hub-error]')?.textContent || null),
    cards: page === null ? [] : [...page.querySelectorAll('[data-theme-badge]')].map((node) => ({
      id: node.getAttribute('data-theme-badge'),
      badge: (node.textContent || '').trim(),
    })),
    oceanLayers: document.querySelectorAll('.dsh-ocean-layer').length,
    veilLayers: document.querySelectorAll('.dsh-veil-layer').length,
    spaceTriggers: document.querySelectorAll('.pds-trigger').length,
    bodyBg: style === null ? null : style.backgroundColor,
    htmlBg: style === null ? null : html.backgroundColor,
    baseToken: html.getPropertyValue('--dsw-alias-bg-base').trim(),
    accentToken: html.getPropertyValue('--dsw-alias-state-business-primary').trim(),
  }
})()`

const failures = []
const report = { steps: [] }

/** @param {string} name @param {boolean} condition @param {string} detail */
function assert(name, condition, detail) {
  report.steps.push({ check: name, ok: condition === true, detail })
  if (condition !== true) failures.push(name + ' — ' + detail)
}

/** Подождать, пока снимок не удовлетворит предикату. */
async function waitFor(gui, predicate, label, timeoutMs = 8000) {
  const started = Date.now()
  let snapshot = await gui.cdp.evaluate(STATE)
  while (Date.now() - started < timeoutMs) {
    if (predicate(snapshot)) return snapshot
    await sleep(200)
    snapshot = await gui.cdp.evaluate(STATE)
  }
  throw new Error('не дождались: ' + label + ' (последнее состояние: ' + JSON.stringify(snapshot) + ')')
}

/** Открыть панель заново и дождаться её отрисовки. */
async function openPanel(gui) {
  await gui.dismissNotices()
  const opened = await gui.cdp.evaluate(OPEN_PANEL)
  if (opened !== true) throw new Error('строка «Темы от Sovero» не найдена в левом меню')
  await waitFor(gui, (state) => state.panel === true, 'панель отрисована')
  await sleep(600)
  await gui.dismissNotices()
  return gui.cdp.evaluate(STATE)
}

/** Нажать переключатель темы (или штатного оформления). */
async function toggle(gui, target) {
  const clicked = await gui.cdp.evaluate(`(() => {
    const node = document.querySelector('[data-theme-toggle="${target}"]')
    if (node === null) return false
    node.click()
    return true
  })()`)
  if (clicked !== true) throw new Error('переключатель не найден: ' + target)
}

async function main() {
  const gui = await open({ url: URL_ARG })
  try {
    await gui.load()
    const stock = await openPanel(gui)
    assert('панель открывается', stock.panel === true, JSON.stringify(stock))
    assert('старт — штатное оформление', stock.active === 'stock', String(stock.active))
    assert('каталог: четыре темы и штатная карточка', stock.cards.length === 5, JSON.stringify(stock.cards))
    assert('ошибок нет', stock.error === null, String(stock.error))
    report.beforeShot = await gui.shot('hub-stock')

    // ── Океан ──
    await toggle(gui, 'dsh-ocean-theme')
    const ocean = await waitFor(gui, (state) => state.active === 'dsh-ocean-theme', 'Океан включён')
    assert('океан: ровно один слой', ocean.oceanLayers === 1, String(ocean.oceanLayers))
    assert('океан: палитра изменилась', ocean.bodyBg !== stock.bodyBg || ocean.baseToken !== stock.baseToken,
      'stock=' + stock.bodyBg + '/' + stock.baseToken + ' ocean=' + ocean.bodyBg + '/' + ocean.baseToken)
    report.oceanShot = await gui.shot('hub-ocean')

    // ── Глубокий космос ──
    await toggle(gui, 'dsh-poslanik-deep-space')
    const space = await waitFor(gui, (state) => state.active === 'dsh-poslanik-deep-space', 'космос включён')
    assert('космос: слой Океана снят', space.oceanLayers === 0, String(space.oceanLayers))
    assert('космос: кнопка настроек отрисована', space.spaceTriggers === 1, String(space.spaceTriggers))
    assert('космос: палитра отличается от Океана', space.baseToken !== ocean.baseToken || space.bodyBg !== ocean.bodyBg,
      'ocean=' + ocean.baseToken + ' space=' + space.baseToken)
    report.spaceShot = await gui.shot('hub-space')

    // ── Claude Code ──
    await toggle(gui, 'dsh-theme-claude-code')
    const claude = await waitFor(gui, (state) => state.active === 'dsh-theme-claude-code', 'Claude Code включён')
    assert('claude: слой космоса снят', claude.oceanLayers === 0 && claude.veilLayers === 0,
      JSON.stringify({ ocean: claude.oceanLayers, veil: claude.veilLayers }))
    assert('claude: палитра отличается от космоса', claude.baseToken !== space.baseToken || claude.bodyBg !== space.bodyBg,
      'space=' + space.baseToken + ' claude=' + claude.baseToken)
    report.claudeShot = await gui.shot('hub-claude')

    // ── выбор переживает перезагрузку ──
    await gui.load()
    const restored = await openPanel(gui)
    assert('после перезагрузки тема восстановлена', restored.active === 'dsh-theme-claude-code', String(restored.active))

    // ── штатное оформление ──
    await toggle(gui, 'stock')
    const back = await waitFor(gui, (state) => state.active === 'stock', 'штатное оформление восстановлено')
    assert('штатное: слои сняты', back.oceanLayers === 0 && back.veilLayers === 0,
      JSON.stringify({ ocean: back.oceanLayers, veil: back.veilLayers }))
    assert('штатное: палитра как до переключений', back.bodyBg === stock.bodyBg,
      'before=' + stock.bodyBg + ' after=' + back.bodyBg)
    report.afterShot = await gui.shot('hub-stock-after')

    report.console = gui.consoleLines.filter((line) => /sovero|theme/iu.test(line)).slice(-20)
    console.log(JSON.stringify(report, null, 1))
    fs.writeFileSync(path.join(OUT_DIR, 'hub-report.json'), JSON.stringify(report, null, 1))
    if (failures.length > 0) {
      console.error('\nПРОВАЛ:\n- ' + failures.join('\n- '))
      process.exitCode = 1
    } else {
      console.log('\nвсе проверки панели прошли')
    }
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(process.exitCode ?? 0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
