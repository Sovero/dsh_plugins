// Screenshot the chat with a real session open (the surface the user sees).
// usage: node tools/chat-shot.cjs <url> <name>
const { open, sleep } = require('./gui.cjs')

const [, , urlArg, nameArg] = process.argv
const url = urlArg || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'
const name = nameArg || 'chat'

async function main() {
  const gui = await open({ url })
  try {
    await gui.load()
    await gui.dismissNotices()
    const opened = await gui.cdp.evaluate(`(() => {
      const nodes = [...document.querySelectorAll('*')]
        .filter((element) => (element.innerText || '').trim().startsWith('Тема в стиле Claude Code'))
        .map((element) => {
          const rect = element.getBoundingClientRect()
          return { element, area: rect.width * rect.height }
        })
        .filter((entry) => entry.area > 0)
        .sort((left, right) => left.area - right.area)
      if (nodes.length === 0) return false
      nodes[0].element.click()
      return true
    })()`)
    await sleep(3000)
    await gui.cdp.evaluate(`(() => {
      const scroller = [...document.querySelectorAll('*')]
        .filter((element) => element.scrollHeight > element.clientHeight + 200 && element.clientHeight > 300)
        .sort((left, right) => right.clientHeight - left.clientHeight)[0]
      if (scroller) scroller.scrollTop = scroller.scrollHeight
      return scroller ? scroller.scrollTop : null
    })()`)
    await sleep(1200)
    const probe = await gui.cdp.evaluate(`(() => {
      const surfaces = {}
      for (const el of document.querySelectorAll('main, [class*="chat"], [class*="Chat"], [class*="conversation"], [class*="Conversation"]')) {
        const bg = getComputedStyle(el).backgroundColor
        if (bg !== 'rgba(0, 0, 0, 0)') surfaces[el.className.toString().slice(0, 40)] = bg
      }
      return {
        dark: document.body.hasAttribute('data-ds-dark-theme'),
        base: getComputedStyle(document.body).getPropertyValue('--dsw-alias-bg-base').trim(),
        inputMajor: getComputedStyle(document.body).getPropertyValue('--dsw-specific-input-major').trim(),
        bodyBg: getComputedStyle(document.body).backgroundColor,
        opaqueSurfaces: surfaces,
      }
    })()`)
    const file = await gui.shot(name)
    console.log(JSON.stringify({ opened, probe, file }, null, 1))
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
