// Inspect the installed bundle's row on the Plugins page: title, description, icon.
// usage: node tools/probe-plugins.cjs
const { open, sleep } = require('./gui.cjs')

const FIND_ROW = `(() => {
  const nodes = [...document.querySelectorAll('div, li, a, section')]
  const rows = nodes
    .filter((element) => {
      const text = (element.innerText || '').trim()
      if (!/^Тема Claude Code|^Claude Code theme/u.test(text)) return false
      const rect = element.getBoundingClientRect()
      return rect.width > 200 && rect.width < 1100 && rect.height > 24 && rect.height < 200
    })
  if (rows.length === 0) return null
  const row = rows.sort((left, right) => left.innerText.length - right.innerText.length)[0]
  row.scrollIntoView({ block: 'center' })
  const rect = row.getBoundingClientRect()
  const iconNode = row.querySelector('img, svg, [style*="background-image"]')
  return {
    text: row.innerText.replace(/\\n+/gu, ' | ').slice(0, 200),
    icon: iconNode === null ? null : { tag: iconNode.tagName, src: iconNode.getAttribute('src') || iconNode.getAttribute('style') || 'inline' },
    rect: { x: Math.round(rect.x) - 8, y: Math.round(rect.y) - 8, width: Math.round(rect.width) + 16, height: Math.round(rect.height) + 16 },
  }
})()`

async function main() {
  const gui = await open({ url: process.argv[2] })
  try {
    await gui.load('dark')
    await gui.dismissNotices()
    await gui.cdp.evaluate(`(() => {
      const hit = [...document.querySelectorAll('[aria-label], button')]
        .find((element) => (element.getAttribute('aria-label') || element.innerText || '').trim() === 'Плагины')
      if (hit) hit.click()
      return !!hit
    })()`)
    await sleep(2500)

    // Walk the main scroller down until the row appears.
    let row = null
    for (let step = 0; step < 14 && row === null; step += 1) {
      row = await gui.cdp.evaluate(FIND_ROW)
      if (row !== null) break
      await gui.cdp.evaluate(`(() => {
        const scroller = [...document.querySelectorAll('*')]
          .filter((element) => element.scrollHeight > element.clientHeight + 200 && element.clientHeight > 300)
          .sort((left, right) => right.clientHeight - left.clientHeight)[0]
        if (scroller) scroller.scrollTop += Math.round(scroller.clientHeight * 0.8)
        return scroller ? scroller.scrollTop : null
      })()`)
      await sleep(900)
    }
    console.log('row:', JSON.stringify(row, null, 1))
    await gui.shot('plugins')
    if (row !== null) await gui.shot('plugin-row', row.rect)
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
