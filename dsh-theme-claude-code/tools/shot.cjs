// Live verification for dsh-theme-claude-code against the running Harness GUI.
// Exercises the installed plugin end to end in both colour schemes:
//   - the palette is applied to the real page,
//   - the Settings → General row renders beside Appearance,
//   - the switch retracts and restores the token layer,
//   - the stored choice survives a reload.
// usage: node tools/shot.cjs [url]
const fs = require('node:fs')
const path = require('node:path')
const { open, sleep, OUT_DIR } = require('./gui.cjs')

const TITLE = 'Тема Claude Code'

const TOKENS = `(() => {
  const style = document.body.style
  const names = ['--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-state-business-primary', '--dsw-alias-button-info-fill', '--dsw-specific-sidebar-fill', '--dsw-radius-panel']
  const tokens = {}
  for (const name of names) tokens[name] = style.getPropertyValue(name)
  return { dark: document.body.hasAttribute('data-ds-dark-theme'), tokens }
})()`

/** Smallest element whose text starts with `prefix`, so nested wrappers do not win. */
const CLICK_PREFIX = `(prefix) => {
  const candidates = [...document.querySelectorAll('*')]
    .filter((element) => (element.innerText || '').trim().startsWith(prefix))
    .map((element) => {
      const rect = element.getBoundingClientRect()
      return { element, area: rect.width * rect.height }
    })
    .filter((entry) => entry.area > 0)
    .sort((left, right) => left.area - right.area)
  if (candidates.length === 0) return null
  candidates[0].element.click()
  return (candidates[0].element.innerText || '').trim().split('\\n')[0]
}`

/** The contributed row: title text plus a switch inside, and not a giant ancestor. */
const ROW_FINDER = `(title) => {
  const nodes = [...document.querySelectorAll('div')]
  return nodes.find((element) => {
    const text = (element.innerText || '').trim()
    if (!text.startsWith(title)) return false
    const rect = element.getBoundingClientRect()
    return rect.height > 20 && rect.height < 180 && !!element.querySelector('[role="switch"]')
  }) || null
}`

const ROW_STATE = `(title) => {
  const row = (${ROW_FINDER})(title)
  if (!row) return null
  row.scrollIntoView({ block: 'center' })
  const rect = row.getBoundingClientRect()
  return {
    text: row.innerText.replace(/\\n+/gu, ' | ').slice(0, 200),
    checked: row.querySelector('[role="switch"]').getAttribute('aria-checked'),
    rect: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) },
  }
}`

const ROW_TOGGLE = `(title) => {
  const row = (${ROW_FINDER})(title)
  const toggle = row && row.querySelector('[role="switch"]')
  if (!toggle) return null
  toggle.click()
  return toggle.getAttribute('aria-checked')
}`

/** Account menu → Настройки → Общие. */
async function openGeneralSettings(gui) {
  const menu = await gui.cdp.evaluate(`(() => {
    const hit = [...document.querySelectorAll('[aria-label], [title]')]
      .find((element) => /Меню аккаунта|Account menu/u.test(element.getAttribute('aria-label') || element.getAttribute('title') || ''))
    if (!hit) return false
    hit.click()
    return true
  })()`)
  await sleep(900)
  const settings = await gui.cdp.evaluate(`(${CLICK_PREFIX})('Настройки')`)
    ?? await gui.cdp.evaluate(`(${CLICK_PREFIX})('Settings')`)
  await sleep(1800)
  const general = await gui.cdp.evaluate(`(${CLICK_PREFIX})('Общие')`)
    ?? await gui.cdp.evaluate(`(${CLICK_PREFIX})('General')`)
  await sleep(1500)
  const view = await gui.cdp.evaluate('document.body.innerText.includes("Общие") || document.body.innerText.includes("General")')
  return { menu, settings, general, view }
}

async function openSession(gui) {
  const clicked = await gui.cdp.evaluate(`(${CLICK_PREFIX})('Тема в стиле Claude Code')`)
    ?? await gui.cdp.evaluate(`(${CLICK_PREFIX})('Claude Code theme')`)
  await sleep(2500)
  return clicked
}

async function main() {
  const gui = await open({ url: process.argv[2] })
  const report = { runs: [] }
  try {
    for (const scheme of ['dark', 'light']) {
      await gui.load(scheme)
      await gui.dismissNotices()

      const session = await openSession(gui)
      const chat = await gui.shot('chat-' + scheme)
      const applied = await gui.cdp.evaluate(TOKENS)

      const settings = await openGeneralSettings(gui)
      await gui.shot('settings-' + scheme)

      const row = await gui.cdp.evaluate(`(${ROW_STATE})(${JSON.stringify(TITLE)})`)
      let rowShot = null
      if (row !== null) {
        await sleep(400)
        rowShot = await gui.shot('row-' + scheme, row.rect)
      }
      const offState = await gui.cdp.evaluate(`(${ROW_TOGGLE})(${JSON.stringify(TITLE)})`)
      await sleep(600)
      const afterOff = await gui.cdp.evaluate(TOKENS)
      await gui.shot('settings-off-' + scheme)
      const onState = await gui.cdp.evaluate(`(${ROW_TOGGLE})(${JSON.stringify(TITLE)})`)
      await sleep(600)
      const afterOn = await gui.cdp.evaluate(TOKENS)

      report.runs.push({ scheme, session, chat, settings, row, rowShot, offState, onState, applied, afterOff, afterOn })
      console.log(scheme, JSON.stringify({
        session,
        settings,
        palette: { base: applied.tokens['--dsw-alias-bg-base'], accent: applied.tokens['--dsw-alias-state-business-primary'] },
        row: row && { checked: row.checked, text: row.text, rect: row.rect },
        off: { state: offState, baseAfterOff: afterOff.tokens['--dsw-alias-bg-base'] || null },
        on: { state: onState, baseAfterOn: afterOn.tokens['--dsw-alias-bg-base'] || null },
      }))
    }

    // Stored choice: off → reload stays off; on → reload stays on.
    await gui.cdp.evaluate(`(${ROW_TOGGLE})(${JSON.stringify(TITLE)})`)
    const storedOff = await gui.cdp.evaluate('localStorage.getItem("dsh.theme.claude-code.enabled")')
    await gui.load('dark')
    const reloadedOff = await gui.cdp.evaluate(TOKENS)
    await openGeneralSettings(gui)
    await gui.cdp.evaluate(`(${ROW_TOGGLE})(${JSON.stringify(TITLE)})`)
    const storedOn = await gui.cdp.evaluate('localStorage.getItem("dsh.theme.claude-code.enabled")')
    await gui.load('dark')
    const reloadedOn = await gui.cdp.evaluate(TOKENS)
    report.persistence = { storedOff, reloadedOff, storedOn, reloadedOn }
    console.log('persistence', JSON.stringify({
      storedOff,
      reloadedOff: reloadedOff.tokens['--dsw-alias-bg-base'] || null,
      storedOn,
      reloadedOn: reloadedOn.tokens['--dsw-alias-bg-base'] || null,
    }))
    console.log('shots:\n' + gui.shots.join('\n'))
  } finally {
    fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 1))
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
