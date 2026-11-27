// WCAG contrast audit for the theme tokens, against the surfaces they land on.
// Loads client.js through the same fake loader as check-client.cjs, then scores
// the text tiers, state colours and filled controls in both palettes.
//
// Criteria (mirrors PLAN.md):
//   - body and supporting text (primary / secondary / tertiary / caption) on the
//     main surfaces: >= 4.5:1;
//   - links: >= 4.5:1 on the main surfaces;
//   - state colours (success / warn / error / accent) are graphic + badge
//     colours in the host: >= 3:1;
//   - `label-dimmed` is the disabled tier and is exempt;
//   - nested surfaces (layer-2, overlay) are reported for information only.
// usage: node tools/contrast.cjs
const fs = require('node:fs')
const path = require('node:path')

const source = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8')

const React = { createElement: () => ({}), useState: (value) => [value, () => {}], useEffect: () => {} }
let loaded = null
global.window = { __ModuleLoader__: { load: (definition) => { loaded = definition } } }
global.localStorage = { store: new Map(), getItem() { return null }, setItem() {} }
global.navigator = { language: 'en-US' }
new Function('window', 'localStorage', 'navigator', source)(global.window, global.localStorage, global.navigator)
const factory = loaded.factory((name) => {
  if (name === 'react') return React
  throw new Error('unexpected require: ' + name)
})
let captured = null
factory.apply({
  effect: (setup) => { setup() },
  on: () => () => {},
  get: () => undefined,
  theme: {
    getTheme: () => ({ preference: 'light', active: { colorScheme: 'light', tokens: {} }, themes: [], revision: 1 }),
    overrideTokens: (name, tokens) => { captured = tokens; return () => {} },
  },
  slots: { inject: () => () => {}, register: () => () => {} },
})

function rgb(value) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())
  if (hex !== null) {
    const digits = hex[1].length === 3 ? hex[1].split('').map((digit) => digit + digit).join('') : hex[1]
    return [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16))
  }
  const parts = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(value)
  if (parts !== null) return [1, 2, 3].map((at) => Number(parts[at]))
  return null
}

const linear = (channel) => {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}
const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
const ratio = (fore, back) => {
  const a = luminance(fore)
  const b = luminance(back)
  const [high, low] = a > b ? [a, b] : [b, a]
  return (high + 0.05) / (low + 0.05)
}

/** Blend a translucent colour over its surface. */
function over(value, surface) {
  if (value === null) return null
  const raw = value.trim()
  const alpha = /rgba?\([^)]*?[,/]\s*([\d.]+)\s*\)/.exec(raw)
  const parsed = rgb(raw)
  if (parsed === null) return null
  if (alpha === null) return parsed
  const a = Number(alpha[1])
  return parsed.map((channel, at) => Math.round(channel * a + surface[at] * (1 - a)))
}

const MAIN = {
  'bg-base': '--dsw-alias-bg-base',
  'bg-layer-1': '--dsw-alias-bg-layer-1',
  'sidebar': '--dsw-specific-sidebar-fill',
  'composer': '--dsw-specific-input-major',
  'code-block': '--dsw-alias-markdown-code-block',
}
const NESTED = {
  'bg-layer-2': '--dsw-alias-bg-layer-2',
  'bg-overlay': '--dsw-alias-bg-overlay',
}

const TEXT = [
  ['primary', '--dsw-alias-label-primary', 4.5],
  ['secondary', '--dsw-alias-label-secondary', 4.5],
  ['tertiary', '--dsw-alias-label-tertiary', 4.5],
  ['caption', '--dsw-alias-label-caption', 4.5],
  ['link', '--dsw-alias-link', 4.5],
]
const GRAPHIC = [
  ['accent', '--dsw-alias-state-business-primary', 3],
  ['success', '--dsw-alias-state-success-primary', 3],
  ['error', '--dsw-alias-state-error-primary', 3],
  ['warn', '--dsw-alias-state-warn-primary', 3],
]
const FILLS = [
  ['primary button label', '--dsw-alias-label-primary-foreground', '--dsw-alias-button-primary-fill', 4.5],
  ['send circle glyph', '--dsw-alias-label-on-color', '--dsw-alias-button-info-fill', 3],
  ['toast label', '--dsw-alias-toast-label', '--dsw-alias-toast-bg', 4.5],
  ['tooltip label', '--dsw-alias-tooltip-label', '--dsw-alias-tooltip-bg', 4.5],
  ['hovercard label', '--dsw-alias-hovercard-label-primary', '--dsw-alias-hovercard-bg', 4.5],
]

let failures = 0
for (const scheme of ['light', 'dark']) {
  const token = (name) => (captured[name] === undefined ? null : captured[name][scheme])
  console.log(`\n=== ${scheme === 'light' ? 'light (ivory)' : 'dark (graphite)'} ===`)
  for (const [group, surfaces, checks, strict] of [
    ['main', MAIN, [...TEXT, ...GRAPHIC], true],
    ['nested', NESTED, [...TEXT, ...GRAPHIC], false],
  ]) {
    for (const [label, surfaceToken] of Object.entries(surfaces)) {
      const surface = over(token(surfaceToken), [255, 255, 255])
      if (surface === null) continue
      const cells = []
      for (const [textLabel, textToken, minimum] of checks) {
        const fore = over(token(textToken), surface)
        if (fore === null) continue
        const value = ratio(fore, surface)
        const ok = value >= minimum
        if (!ok && strict) failures += 1
        cells.push(`${textLabel} ${value.toFixed(2)}${ok ? '' : (strict ? ' ✗' : ' (info)')}`)
      }
      console.log(`  ${group}/${label.padEnd(10)} ${cells.join('  ')}`)
    }
  }
  for (const [label, foreToken, backToken, minimum] of FILLS) {
    const back = over(token(backToken), [255, 255, 255])
    const fore = over(token(foreToken), back)
    if (back === null || fore === null) continue
    const value = ratio(fore, back)
    const ok = value >= minimum
    if (!ok) failures += 1
    console.log(`  fill/${label.padEnd(20)} ${value.toFixed(2)} (min ${minimum})${ok ? ' ok' : ' ✗'}`)
  }
}

console.log('\ntokens in layer: ' + Object.keys(captured).length)
console.log(failures === 0 ? 'contrast: all required pairs pass' : `contrast: ${failures} pair(s) below target`)
process.exitCode = failures === 0 ? 0 : 1
