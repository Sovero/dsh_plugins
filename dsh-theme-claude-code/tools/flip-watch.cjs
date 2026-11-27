// Watch the live GUI for palette flips and attribute who changes what.
// Samples the theme source, the dark attribute, the OS media query and the
// computed background every second; logs only transitions, plus console lines
// that mention a theme.
// usage: node tools/flip-watch.cjs [url] [seconds]
const { open, sleep } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'
const SECONDS = Number(process.argv[3] || 180)

const SAMPLE = `(() => ({
  themeSource: document.documentElement.getAttribute('data-ds-theme-source'),
  dark: document.body.hasAttribute('data-ds-dark-theme'),
  media: matchMedia('(prefers-color-scheme: dark)').matches,
  bg: getComputedStyle(document.body).backgroundColor,
  base: document.body.style.getPropertyValue('--dsw-alias-bg-base'),
  layers: (() => {
    // The active theme is not exposed, but a stacked override leaves inline tokens only.
    let count = 0
    for (const name of document.body.style) if (name.startsWith('--dsw-')) count += 1
    return count
  })(),
  at: Date.now(),
}))()`

async function main() {
  const gui = await open({ url: URL_ARG })
  const consoleLines = []
  try {
    gui.cdp.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.method !== 'Runtime.consoleAPICalled') return
      const text = (message.params.args || []).map((arg) => arg.value ?? arg.description ?? '').join(' ')
      if (/theme|тёмн|светл|dark|light/iu.test(text)) consoleLines.push(`${new Date().toISOString()} ${text.slice(0, 200)}`)
    })
    await gui.load()
    console.log('watching from', new Date().toISOString(), 'for', SECONDS, 's at', URL_ARG)

    let previous = await gui.cdp.evaluate(SAMPLE)
    console.log('start', JSON.stringify(previous))
    const transitions = []
    const started = Date.now()
    while ((Date.now() - started) / 1000 < SECONDS) {
      await sleep(1000)
      const current = await gui.cdp.evaluate(SAMPLE).catch(() => null)
      if (current === null) continue
      const changed = ['themeSource', 'dark', 'media', 'bg', 'base']
        .filter((key) => current[key] !== previous[key])
      if (changed.length === 0) continue
      const line = `${new Date().toISOString()} ${changed.map((key) => `${key}: ${previous[key]} → ${current[key]}`).join(' | ')} layers=${current.layers}`
      console.log(line)
      transitions.push({ at: new Date().toISOString(), changed, previous, current })
      previous = current
    }
    console.log('\ntransitions:', transitions.length)
    for (const transition of transitions) console.log(JSON.stringify(transition))
    console.log('\ntheme console lines:', consoleLines.length)
    for (const line of consoleLines.slice(-30)) console.log(line)
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
