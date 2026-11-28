// Live round-trip of the Sovero theme hub: panel → switch to Ocean → switch back
// to Claude Code, checking the Host bundle state at every step.
// usage: node tools/check-panel.cjs [url]
const fs = require('node:fs')
const path = require('node:path')
const { open, sleep, OUT_DIR } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'

const OPEN_PANEL = `(() => {
  const hit = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === 'Темы от Sovero')
  if (!hit) return null
  hit.click()
  return 'opened'
})()`

const STATE = `(() => {
  const cards = [...document.querySelectorAll('div')]
    .filter((element) => {
      const label = (element.innerText || '').trim()
      return /^(Claude Code|Океан|Покров Ульгарда|Глубокий космос)/u.test(label) && label.length < 240
    })
    .map((element) => (element.innerText || '').trim().split('\\n').slice(0, 2).join(' | '))
  const unique = [...new Set(cards)]
  return {
    cards: unique,
    hasError: (document.body.innerText || '').includes('Не удалось получить состояние'),
    hasRemoteMissing: (document.body.innerText || '').includes('Сервис плагинов недоступен'),
    background: getComputedStyle(document.body).backgroundColor,
  }
})()`

/** Flip the switch of one card (theme or the stock card) by its title. */
const TOGGLE_CARD = `(title) => {
  const cards = [...document.querySelectorAll('div')].filter((element) => {
    const label = (element.innerText || '').trim()
    return label.startsWith(title) && label.length < 240
  })
  const sorted = cards.sort((left, right) => left.innerText.length - right.innerText.length)
  for (const card of sorted) {
    const toggle = card.querySelector('[role="switch"]')
    if (!toggle) continue
    const before = toggle.getAttribute('aria-checked')
    toggle.click()
    return { title, before }
  }
  return null
}`

async function reopen(gui) {
  await gui.dismissNotices()
  await gui.cdp.evaluate(OPEN_PANEL)
  await sleep(2200)
  // Foreign one-time notices may mount after the panel; dismiss again before a shot.
  await gui.dismissNotices()
  await sleep(800)
}

async function main() {
  const gui = await open({ url: URL_ARG })
  const report = { steps: [] }
  try {
    await gui.load()
    await reopen(gui)
    report.steps.push({ step: 'initial', state: await gui.cdp.evaluate(STATE) })
    report.beforeShot = await gui.shot('hub-before')

    const toOcean = await gui.cdp.evaluate(`(${TOGGLE_CARD})('Океан')`)
    report.steps.push({ step: 'toggle-ocean', toggled: toOcean })
    await sleep(6000)
    await reopen(gui)
    report.steps.push({ step: 'after-ocean', state: await gui.cdp.evaluate(STATE) })
    report.oceanShot = await gui.shot('hub-ocean')

    const toClaude = await gui.cdp.evaluate(`(${TOGGLE_CARD})('Claude Code')`)
    report.steps.push({ step: 'toggle-claude', toggled: toClaude })
    await sleep(6000)
    await reopen(gui)
    report.steps.push({ step: 'after-claude', state: await gui.cdp.evaluate(STATE) })

    const toStock = await gui.cdp.evaluate(`(${TOGGLE_CARD})('Стандартное оформление DSH')`)
    report.steps.push({ step: 'toggle-stock', toggled: toStock })
    await sleep(6000)
    await reopen(gui)
    report.steps.push({ step: 'after-stock', state: await gui.cdp.evaluate(STATE) })

    const backToClaude = await gui.cdp.evaluate(`(${TOGGLE_CARD})('Claude Code')`)
    report.steps.push({ step: 'toggle-claude-back', toggled: backToClaude })
    await sleep(6000)
    await reopen(gui)
    report.steps.push({ step: 'after-claude-back', state: await gui.cdp.evaluate(STATE) })
    report.claudeShot = await gui.shot('hub-claude')

    console.log(JSON.stringify(report, null, 1))
    fs.writeFileSync(path.join(OUT_DIR, 'hub-report.json'), JSON.stringify(report, null, 1))
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
