// Dump the live GUI's clickable inventory so scripted flows can target real labels.
// usage: node tools/probe.cjs
const { open } = require('./gui.cjs')

const INVENTORY = `(() => {
  const describe = (element) => {
    const rect = element.getBoundingClientRect()
    return {
      tag: element.tagName.toLowerCase(),
      role: element.getAttribute('role'),
      label: (element.getAttribute('aria-label') || element.getAttribute('title') || '').slice(0, 60),
      text: (element.innerText || '').replace(/\\s+/gu, ' ').trim().slice(0, 60),
      x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height),
    }
  }
  const controls = [...document.querySelectorAll('button, [role="button"], a, [role="tab"], [role="menuitem"]')]
    .map(describe)
    .filter((entry) => entry.w > 0 && entry.h > 0)
  const nav = [...document.querySelectorAll('nav a, nav button, [role="navigation"] button')].map(describe)
  return {
    title: document.title,
    text: document.body.innerText.replace(/\\n{2,}/gu, '\\n').slice(0, 2500),
    controls: controls.slice(0, 120),
    nav: nav.slice(0, 40),
    footerControls: controls.filter((entry) => entry.y > 700),
  }
})()`

async function main() {
  const gui = await open({ url: process.argv[2] })
  try {
    await gui.load('dark')
    await gui.dismissNotices()
    const opened = await gui.cdp.evaluate(`(() => {
      const hit = [...document.querySelectorAll('[aria-label], [title]')]
        .find((element) => /Меню аккаунта|Account menu/u.test(element.getAttribute('aria-label') || element.getAttribute('title') || ''))
      if (!hit) return null
      hit.click()
      return hit.getAttribute('aria-label')
    })()`)
    console.log('account menu click: ' + opened)
    await require('./gui.cjs').sleep(900)
    const inventory = await gui.cdp.evaluate(INVENTORY)
    const file = require('node:path').join(require('./gui.cjs').OUT_DIR, 'inventory.json')
    require('node:fs').writeFileSync(file, JSON.stringify(inventory, null, 1))
    console.log('inventory written to ' + file)
    console.log('controls now:\n' + inventory.controls.map((entry) => `${entry.label || entry.text} @${entry.x},${entry.y}`).join('\n'))
    await gui.shot('probe')
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
