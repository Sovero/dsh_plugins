// Offline harness for the client half of dsh-theme-claude-code.
// Loads client.js under a fake module loader + fake Cordis context, then checks
// the token layer shape, the settings-row registration and the toggle path.
// usage: node tools/check-client.cjs
const fs = require('node:fs')
const path = require('node:path')

// Optional first argument: the package directory to verify (defaults to this bundle,
// so the same gate also runs against an extracted tarball).
const TARGET = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..')
const source = fs.readFileSync(path.join(TARGET, 'client.js'), 'utf8')

let failures = 0
function check(name, condition, detail) {
  if (condition) {
    console.log('ok   ' + name)
    return
  }
  failures += 1
  console.log('FAIL ' + name + (detail === undefined ? '' : ' — ' + detail))
}

// --- minimal React -----------------------------------------------------------
const React = {
  createElement(type, props, ...children) {
    return { type, props: props || {}, children: children.flat() }
  },
  useState(initial) {
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  },
  useEffect() {},
}

// --- fake loader -------------------------------------------------------------
let loaded = null
global.window = {
  __ModuleLoader__: {
    load(definition) {
      loaded = definition
    },
  },
}
global.localStorage = {
  store: new Map(),
  getItem(key) { return this.store.has(key) ? this.store.get(key) : null },
  setItem(key, value) { this.store.set(key, String(value)) },
}
global.navigator = { language: 'ru-RU' }

const mod = (() => {
  const factory = (name) => {
    if (name === 'react') return React
    throw new Error('unexpected require: ' + name)
  }
  new Function('window', 'localStorage', 'navigator', source)(global.window, global.localStorage, global.navigator)
  return loaded.factory(factory)
})()

check('loader id', loaded.id === 'dsh-theme-claude-code', loaded.id)
check('injects theme + slots', Array.isArray(mod.inject) && mod.inject.join(',') === 'theme,slots', String(mod.inject))

// --- fake client context -----------------------------------------------------
const calls = { overrides: [], disposers: [], effects: [], registers: [], locale: [], events: [] }
const listeners = new Map()
const disposes = []
const theme = {
  getTheme() {
    return { preference: 'light', active: { colorScheme: 'light', tokens: {} }, themes: [], revision: 1 }
  },
  overrideTokens(source, tokens) {
    calls.overrides.push({ source, tokens })
    const disposer = () => { calls.disposers.push(source) }
    disposes.push(disposer)
    return disposer
  },
}
const slots = {
  inject(slot, callback) {
    const result = callback()
    return result
  },
  register(options, component) {
    calls.registers.push({ options, component })
    return () => {}
  },
}
const locale = {
  get() { return { id: 'ru' } },
  getSnapshot() { return { id: 'ru' } },
  subscribe() { return () => {} },
  setLocale() {},
  addLanguage() { return () => {} },
  register(ns, id, dict) {
    calls.locale.push({ ns, id, keys: Object.keys(dict) })
    return () => {}
  },
  bind(ns) {
    const dict = calls.locale.filter(entry => entry.ns === ns).at(-1)
    return (key) => (dict && Object.keys(dict.keys || {}).length >= 0 ? key : key)
  },
}
const ctx = {
  effect(setup) {
    calls.effects.push(setup())
    return () => {}
  },
  on(event, listener) {
    calls.events.push(event)
    listeners.set(event, listener)
    return () => {}
  },
  get(name) {
    return name === 'locale' ? locale : undefined
  },
  theme,
  slots,
}

mod.apply(ctx)

check('one override layer', calls.overrides.length === 1, JSON.stringify(calls.overrides.length))
const layer = calls.overrides[0]
check('layer source', layer && layer.source === 'dsh-theme-claude-code')
const names = Object.keys((layer && layer.tokens) || {})
check('layer has tokens', names.length > 100, String(names.length))
check('every name is a CSS custom property', names.every(name => name.startsWith('--')))
const malformed = names.filter((name) => {
  const value = layer.tokens[name]
  return !value || typeof value.light !== 'string' || typeof value.dark !== 'string'
})
check('every value is a { light, dark } pair of strings', malformed.length === 0, malformed.slice(0, 5).join(', '))

const required = [
  '--dsw-alias-bg-base',
  '--dsw-alias-label-primary',
  '--dsw-alias-button-info-fill',
  '--dsw-alias-state-business-primary',
  '--dsw-specific-sidebar-fill',
  '--dsw-specific-input-major',
  '--dsw-alias-border-l2',
  '--dsw-radius-panel',
]
const missing = required.filter(name => !(name in (layer && layer.tokens)))
check('required host tokens covered', missing.length === 0, missing.join(', '))

const schemes = names.every((name) => {
  const value = layer.tokens[name]
  return !/^#(fff|ffffff)$/i.test(value.dark) || name === '--dsw-alias-label-primary-foreground'
})
check('no accidental pure-white dark surfaces', schemes)

check('settings row registered', calls.registers.length === 1)
const registration = calls.registers[0]
check('row id', registration && registration.options.id === 'claude-code-theme', registration && registration.options.id)
check('row slot', registration && registration.options.name === 'settings.general.item')
check('row order keeps it beside Appearance', registration && registration.options.order === 12)

// Render the row through the registration component (the registered entry is a
// wrapper element whose type is the row component), then evaluate every
// function component down to host elements.
let switchButton = null
function render(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(render).join('')
  if (typeof node.type === 'function') return render(node.type(node.props))
  if (node.props && node.props.role === 'switch') switchButton = node
  const attrs = Object.entries(node.props || {})
    .filter(([key]) => key !== 'style')
    .map(([key, value]) => ` ${key}="${String(value)}"`)
    .join('')
  return `<${node.type}${attrs}>` + (node.children || []).map(render).join('') + `</${node.type}>`
}

const wrapperElement = registration.component()
const rendered = render(wrapperElement)
check('row renders a title', rendered.includes('Claude Code') || rendered.includes('Claude'))
check('row has role=switch', rendered.includes('role="switch"'), rendered.slice(0, 200))
check('switch reports its state', /aria-checked="(true|false)"/u.test(rendered))
check('row has a description', rendered.includes('Тёплый графит') || rendered.includes('Warm graphite'))
check('row reports the live scheme', rendered.includes('Схема') && rendered.includes('Светлая'), rendered.slice(0, 300))
check('scheme line carries data attributes', rendered.includes('data-scheme=\"light\"'), rendered.slice(0, 300))
check('theme/change is observed', calls.events.includes('theme/change'), JSON.stringify(calls.events))
check('row renders a button (switch track)', rendered.includes('<button'), rendered.slice(0, 160))

// Toggle chain: off retracts the layer, on stacks a fresh one.
check('switch starts on', switchButton !== null && switchButton.props['aria-checked'] === true)
switchButton.props.onClick()
check('turning the switch off retracts the layer', calls.disposers.length === 1, JSON.stringify(calls.disposers.length))
render(registration.component())
check('row re-renders as off', switchButton.props['aria-checked'] === false)
switchButton.props.onClick()
check('turning the switch back on stacks a new layer', calls.overrides.length === 2, JSON.stringify(calls.overrides.length))
check('the new layer is a fresh one', calls.overrides[1].tokens['--dsw-alias-bg-base'].dark === '#1b1a18')

console.log('\n' + (failures === 0 ? 'all checks passed' : failures + ' check(s) failed'))
process.exitCode = failures === 0 ? 0 : 1
