// Screenshot the hub panel cleanly: hide a foreign one-time setup notice that
// floats above the page, capture, then restore it.
// usage: node tools/shot-panel.cjs [url]
const path = require('node:path')
const { open, sleep, OUT_DIR } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'

const HIDE_NOTICE = `(() => {
  const notices = [...document.querySelectorAll('div')].filter((element) => {
    const text = (element.innerText || '')
    return /ONE-TIME SETUP/iu.test(text) && text.length < 2000
  })
  const hidden = []
  for (const notice of notices) {
    // The overlay is the fixed ancestor; hide that one, not the message itself.
    let node = notice
    for (let depth = 0; depth < 6 && node.parentElement !== null; depth += 1) {
      const style = getComputedStyle(node)
      if (style.position === 'fixed' || style.position === 'absolute') break
      node = node.parentElement
    }
    node.setAttribute('data-hub-hidden', '1')
    node.style.display = 'none'
    hidden.push(node.className || node.tagName)
  }
  return hidden.length
})()`

const RESTORE = `(() => {
  const hidden = [...document.querySelectorAll('[data-hub-hidden]')]
  for (const node of hidden) {
    node.style.display = ''
    node.removeAttribute('data-hub-hidden')
  }
  return hidden.length
})()`

async function main() {
  const gui = await open({ url: URL_ARG })
  try {
    await gui.load()
    await gui.dismissNotices()
    await gui.cdp.evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === 'Темы от Sovero')
      if (hit) hit.click()
      return !!hit
    })()`)
    await sleep(2200)
    const hidden = await gui.cdp.evaluate(HIDE_NOTICE)
    await sleep(300)
    const file = await gui.shot('hub-panel')
    await gui.cdp.evaluate(RESTORE)
    console.log(JSON.stringify({ hidden, file }))
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
