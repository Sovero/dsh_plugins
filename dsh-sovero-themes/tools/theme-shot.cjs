// Baseline/after screenshot of whatever theme is active right now.
// usage: node tools/theme-shot.cjs <url> <name>
const path = require('node:path')
const { open, sleep, OUT_DIR } = require('./gui.cjs')

const [, , urlArg, nameArg] = process.argv
const url = urlArg || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'
const name = nameArg || 'theme'

async function main() {
  const gui = await open({ url })
  try {
    await gui.load()
    await gui.dismissNotices()
    await sleep(2500)
    const probe = await gui.cdp.evaluate(`(() => ({
      dark: document.body.hasAttribute('data-ds-dark-theme'),
      source: document.documentElement.getAttribute('data-ds-theme-source'),
      base: document.body.style.getPropertyValue('--dsw-alias-bg-base'),
      background: getComputedStyle(document.body).backgroundColor,
      underlay: document.documentElement.hasAttribute('data-pds-underlay'),
      layer: !!document.querySelector('[class*="pds"], [data-plugin]'),
      themeStyle: !!document.querySelector('style[data-plugin]'),
    }))()`)
    const file = await gui.shot(name)
    console.log(JSON.stringify({ probe, file }))
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
