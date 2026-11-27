// Trace who flips the palette: patch the DOM writers, then read the captured
// stacks while the page lives. Attribute writers and inline token writers are
// intercepted, so a flip names the bundled module that caused it.
// usage: node tools/flip-trace.cjs [url] [seconds]
const { open, sleep } = require('./gui.cjs')

const URL_ARG = process.argv[2] || process.env.DSH_GUI_URL || 'http://127.0.0.1:61644'
const SECONDS = Number(process.argv[3] || 600)

const INSTALL = `(() => {
  if (window.__flipTraceInstalled) return 'already'
  window.__flipTraceInstalled = true
  window.__flipTrace = []
  const record = (entry) => {
    if (window.__flipTrace.length > 400) window.__flipTrace.shift()
    window.__flipTrace.push({ t: Date.now(), ...entry })
  }
  const stack = () => (new Error().stack || '').split('\\n').slice(2, 7).map((line) => line.trim()).join(' <- ')
  const setAttribute = Element.prototype.setAttribute
  Element.prototype.setAttribute = function (name, value) {
    if (name === 'data-ds-dark-theme' || name === 'data-ds-theme-source') {
      record({ kind: 'setAttribute', name, value: String(value), stack: stack() })
    }
    return setAttribute.call(this, name, value)
  }
  const removeAttribute = Element.prototype.removeAttribute
  Element.prototype.removeAttribute = function (name) {
    if (name === 'data-ds-dark-theme' || name === 'data-ds-theme-source') {
      record({ kind: 'removeAttribute', name, stack: stack() })
    }
    return removeAttribute.call(this, name)
  }
  const setProperty = CSSStyleDeclaration.prototype.setProperty
  CSSStyleDeclaration.prototype.setProperty = function (name, value, priority) {
    if (name === '--dsw-alias-bg-base' || name === '--dsw-alias-label-primary') {
      record({ kind: 'setProperty', name, value: String(value), stack: stack() })
    }
    return setProperty.call(this, name, value, priority)
  }
  const removeProperty = CSSStyleDeclaration.prototype.removeProperty
  CSSStyleDeclaration.prototype.removeProperty = function (name) {
    if (name === '--dsw-alias-bg-base' || name === '--dsw-alias-label-primary') {
      record({ kind: 'removeProperty', name, stack: stack() })
    }
    return removeProperty.call(this, name)
  }
  return 'installed'
})()`

async function main() {
  const gui = await open({ url: URL_ARG })
  try {
    await gui.load()
    console.log('install:', await gui.cdp.evaluate(INSTALL))
    console.log('watching from', new Date().toISOString(), 'for', SECONDS, 's')
    let seen = 0
    const started = Date.now()
    while ((Date.now() - started) / 1000 < SECONDS) {
      await sleep(4000)
      const entries = await gui.cdp.evaluate('window.__flipTrace.slice()').catch(() => [])
      if (!Array.isArray(entries)) continue
      for (const entry of entries.slice(seen)) {
        console.log(`${new Date(entry.t).toISOString()} ${entry.kind} ${entry.name}=${entry.value ?? '∅'}\n    ${String(entry.stack || '').slice(0, 400)}`)
      }
      seen = Math.max(seen, entries.length)
      // Keep the buffer drained so it cannot roll over silently.
      if (entries.length > 300) {
        await gui.cdp.evaluate('window.__flipTrace.length = 0')
        seen = 0
      }
      const state = await gui.cdp.evaluate(`({
        source: document.documentElement.getAttribute('data-ds-theme-source'),
        dark: document.body.hasAttribute('data-ds-dark-theme'),
        media: matchMedia('(prefers-color-scheme: dark)').matches,
        bg: getComputedStyle(document.body).backgroundColor,
      })`).catch(() => null)
      console.log('  state', JSON.stringify(state))
    }
  } finally {
    await gui.close()
  }
}

main().then(() => process.exit(0), (error) => {
  console.error('FAILED', error)
  process.exit(1)
})
