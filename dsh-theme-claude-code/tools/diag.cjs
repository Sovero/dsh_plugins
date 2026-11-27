// Diagnostic: what does the Harness page actually render at this URL?
// usage: node tools/diag.cjs [url]
const { open, sleep } = require('./gui.cjs')

async function main() {
  const url = process.argv[2] || 'http://127.0.0.1:61644'
  const gui = await open({ url })
  try {
    await gui.load(undefined)
    await sleep(1500)
    const info = await gui.cdp.evaluate(`(() => ({
      href: location.href,
      title: document.title,
      ready: document.readyState,
      bodyChildren: document.body.children.length,
      text: (document.body.innerText || '').slice(0, 600),
      html: document.documentElement.outerHTML.length,
      boot: typeof window.__DSH_BOOT__,
      modules: typeof window.__ModuleLoader__,
      rootChildren: document.querySelector('#root') ? document.querySelector('#root').children.length : -1,
      buttons: document.querySelectorAll('button').length,
      dark: document.body.hasAttribute('data-ds-dark-theme'),
      base: document.body.style.getPropertyValue('--dsw-alias-bg-base'),
      head: document.head.innerHTML.slice(0, 300),
    }))()`)
    console.log(JSON.stringify(info, null, 1))
    await gui.shot('diag')
    console.log('shot: ' + gui.shots.at(-1))
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
