// Read the page console to see what the hub received from the Host.
// usage: node tools/dump-console.cjs [url]
const { open, sleep } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'

async function main() {
  const gui = await open({ url: URL_ARG })
  const lines = []
  try {
    gui.cdp.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.method !== 'Runtime.consoleAPICalled') return
      const text = (message.params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ')
      lines.push(`[${message.params.type}] ${text}`)
    })
    await gui.load()
    await gui.dismissNotices()
    await gui.cdp.evaluate(`(() => {
      const hit = [...document.querySelectorAll('button')].find((b) => (b.innerText || '').trim() === 'Темы от Sovero')
      if (hit) hit.click()
      return !!hit
    })()`)
    await sleep(3000)
    console.log(lines.filter((line) => /sovero|plugin|bundle/iu.test(line)).join('\n') || 'no matching console lines')
    console.log('--- all lines ---')
    console.log(lines.slice(-25).join('\n'))
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
