// Focused probe: is the hub module in the boot graph, does its panel exist, and
// what does the page say at the bottom (error/remote-missing lines).
// usage: node tools/probe-hub.cjs [url]
const { open, sleep } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'

async function main() {
  const gui = await open({ url: URL_ARG })
  try {
    await gui.load()
    await gui.dismissNotices()
    const boot = await gui.cdp.evaluate(`(() => {
      const keys = Object.keys(window.__DSH_BOOT__ || {})
      const text = JSON.stringify(window.__DSH_BOOT__ || {})
      return { keys, hasSovero: text.includes('sovero'), sample: text.slice(0, 600) }
    })()`)
    console.log('boot:', JSON.stringify(boot, null, 1))
    const before = await gui.cdp.evaluate(`(() => ({
      hasRow: [...document.querySelectorAll('button')].some((b) => (b.innerText || '').trim() === 'Темы от Sovero'),
      rows: [...document.querySelectorAll('button')].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 24),
    }))()`)
    console.log('sidebar:', JSON.stringify(before, null, 1))
    await gui.cdp.evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === 'Темы от Sovero')
      if (hit) hit.click()
      return !!hit
    })()`)
    await sleep(2500)
    const page = await gui.cdp.evaluate(`(() => {
      const main = document.querySelector('[data-slot="main"], main') || document.body
      const text = (main.innerText || document.body.innerText || '')
      return { length: text.length, tail: text.slice(-700), hasRemoteMissing: text.includes('Сервис плагинов недоступен'), hasError: text.includes('Не удалось получить состояние') }
    })()`)
    console.log('page:', JSON.stringify(page, null, 1))
    await gui.shot('probe-hub')
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
