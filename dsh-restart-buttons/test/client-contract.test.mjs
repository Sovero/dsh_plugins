/**
 * Client-half contract test for dsh-restart-buttons.
 *
 * Dependency-free plugin, but React is resolved from the repository's
 * `node_modules` (the workspace root carries react and react-dom), so the test
 * works on any machine with the monorepo dependencies installed and contains no
 * hard-coded user paths.
 *
 * What it proves:
 *   - the bundle has the exact window.__ModuleLoader__.load shape;
 *   - its id and inject list (slots + locale) are correct;
 *   - apply() registers exactly one sidebar.footer.action entry with the right
 *     id, order, locale and a thunk label;
 *   - the duplicate-mount guard blocks a second apply();
 *   - throwing slot/locale registrations do NOT propagate out of apply();
 *   - en/ru/zh dictionaries share one key set and the component renders the
 *     English, Russian and slot-injected `t` labels;
 *   - the wide layout is a row, the 56px rail stacks the two 28px buttons.
 *
 * Every assertion prints PASS/FAIL; any failure exits non-zero.
 */
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const bundlePath = join(here, '..', 'lib', 'client.js')
const source = readFileSync(bundlePath, 'utf8')

let fails = 0

/** Print one assertion result and track failures. */
function check(ok, message) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${message}`)
  if (!ok) fails += 1
  return ok
}

/** Resolve React from the workspace root (and optional profile override). */
function loadReact() {
  const bases = [import.meta.url]
  if (typeof process.env.DSH_PROFILE_DIR === 'string' && process.env.DSH_PROFILE_DIR !== '') {
    bases.push(join(process.env.DSH_PROFILE_DIR, 'package.json'))
  }
  const errors = []
  for (const base of bases) {
    try {
      const requireFromBase = createRequire(base)
      const React = requireFromBase('react')
      const { renderToStaticMarkup } = requireFromBase('react-dom/server')
      if (typeof React.createElement !== 'function' || typeof renderToStaticMarkup !== 'function') {
        errors.push(`${base}: resolved but incomplete`)
        continue
      }
      console.log(`INFO  react ${React.version} resolved from ${base}`)
      return { React, renderToStaticMarkup }
    } catch (error) {
      errors.push(`${base}: ${String(error?.message ?? error)}`)
    }
  }
  throw new Error(`react could not be resolved:\n  ${errors.join('\n  ')}`)
}

const { React, renderToStaticMarkup } = loadReact()

/** Evaluate the bundle text and capture its ModuleLoader registration. */
function evaluateBundle() {
  let captured
  new Function('window', source)({ __ModuleLoader__: { load(spec) { captured = spec } } })
  return captured
}

console.log('\n=== 1. BUNDLE SHAPE ===')
const captured = evaluateBundle()
check(captured !== undefined, 'window.__ModuleLoader__.load() was called')
check(captured?.id === 'dsh-restart-buttons', `spec.id === 'dsh-restart-buttons' (got ${String(captured?.id)})`)
check(typeof captured?.factory === 'function', 'spec.factory is a function')

const fakeRequire = (id) => {
  if (id === 'react') return React
  throw new Error(`unexpected require('${id}')`)
}

console.log('\n=== 2. FACTORY AND EXPORTS ===')
const mod = captured.factory(fakeRequire)
check(typeof mod.apply === 'function', 'mod.apply is a function')
check(Array.isArray(mod.inject), 'mod.inject is an array')
check(mod.inject.includes('slots'), `mod.inject contains 'slots' (got ${JSON.stringify(mod.inject)})`)
check(mod.inject.includes('locale'), `mod.inject contains 'locale' (got ${JSON.stringify(mod.inject)})`)

console.log('\n=== 3. APPLY AGAINST A FAKE CLIENT CONTEXT ===')
const effects = []
const injected = []
const registrations = []
const registeredLocales = []
let activeLocale = 'en'

function localeDictsFor(ns) {
  const entry = registeredLocales.find(([name]) => name === ns)
  return entry?.[1]
}

/** Build a fake client context whose locale.bind follows activeLocale. */
function makeCtx(overrides = {}) {
  const ctx = {
    effect: (fn) => {
      const dispose = fn()
      effects.push(dispose)
      return dispose
    },
    locale: {
      register: (ns, dicts) => {
        registeredLocales.push([ns, dicts])
        return () => {}
      },
      bind: (ns) => (key) => localeDictsFor(ns)?.[activeLocale]?.[key] ?? key,
    },
    slots: {
      inject: (name, cb) => {
        injected.push(name)
        return cb()
      },
      register: (options, component) => {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  return { ...ctx, ...overrides }
}

mod.apply(makeCtx())
check(injected.includes('sidebar.footer.action'), `injected contains 'sidebar.footer.action' (got ${JSON.stringify(injected)})`)
check(registrations.length === 1, `exactly one registration recorded (got ${registrations.length})`)
const reg = registrations[0]
check(reg?.options?.name === 'sidebar.footer.action', `options.name === 'sidebar.footer.action' (got ${String(reg?.options?.name)})`)
check(reg?.options?.id === 'dsh-restart-buttons', `options.id === 'dsh-restart-buttons' (got ${String(reg?.options?.id)})`)
check(reg?.options?.order === 100, `options.order === 100 (got ${String(reg?.options?.order)})`)
check(reg?.options?.locale === 'restart-buttons', `options.locale === 'restart-buttons' (got ${String(reg?.options?.locale)})`)
check(typeof reg?.options?.label === 'function', 'options.label is a thunk')
const labelValue = typeof reg?.options?.label === 'function' ? reg.options.label() : undefined
check(typeof labelValue === 'string' && labelValue !== '', `label() returns a non-empty string (got ${JSON.stringify(labelValue)})`)

console.log('\n=== 4. LOCALE DICTIONARIES ===')
check(registeredLocales.length === 1, `locale namespace registered once (got ${registeredLocales.length})`)
const localeEntry = registeredLocales[0]
check(localeEntry?.[0] === 'restart-buttons', `namespace is 'restart-buttons' (got ${String(localeEntry?.[0])})`)
const dicts = localeEntry?.[1] ?? {}
const enKeys = Object.keys(dicts.en ?? {}).sort()
const ruKeys = Object.keys(dicts.ru ?? {}).sort()
const zhKeys = Object.keys(dicts.zh ?? {}).sort()
check(enKeys.length > 0 && ruKeys.length > 0 && zhKeys.length > 0, `all dictionaries present (en ${enKeys.length}, ru ${ruKeys.length}, zh ${zhKeys.length})`)
check(JSON.stringify(enKeys) === JSON.stringify(ruKeys), 'en and ru key sets are identical')
check(JSON.stringify(enKeys) === JSON.stringify(zhKeys), 'en and zh key sets are identical')
check((dicts.ru?.['button.restart'] ?? '').includes('Перезапуск'), 'Russian dictionary has the Russian restart label')

console.log('\n=== 5. DUPLICATE-MOUNT GUARD ===')
const before = registrations.length
mod.apply(makeCtx())
check(registrations.length === before, `second apply() recorded no registration (before ${before}, after ${registrations.length})`)

console.log('\n=== 6. NON-THROWING FAILURE PATHS ===')
let threw = false
try {
  const mod2 = evaluateBundle().factory(fakeRequire)
  mod2.apply(makeCtx({
    slots: {
      inject: (name, cb) => {
        injected.push(name)
        return cb()
      },
      register: () => {
        throw new Error('simulated slot registration failure')
      },
    },
  }))
} catch (error) {
  threw = true
  console.log(`      unexpected throw: ${String(error)}`)
}
check(!threw, 'a throwing slot registration does not propagate out of apply()')

threw = false
try {
  const mod3 = evaluateBundle().factory(fakeRequire)
  mod3.apply(makeCtx({
    locale: {
      register: () => {
        throw new Error('simulated locale registration failure')
      },
      bind: () => (key) => key,
    },
  }))
} catch (error) {
  threw = true
  console.log(`      unexpected throw: ${String(error)}`)
}
check(!threw, 'a throwing locale registration does not propagate out of apply()')

console.log('\n=== 7. RENDER WITH react-dom/server ===')
const Component = reg.component
const wideHtml = renderToStaticMarkup(React.createElement(Component, { wide: true }))
const narrowHtml = renderToStaticMarkup(React.createElement(Component, { wide: false }))
const ruHtml = renderToStaticMarkup(React.createElement(Component, {
  wide: true,
  t: (key) => dicts.ru?.[key] ?? key,
}))
const enHtml = renderToStaticMarkup(React.createElement(Component, {
  wide: true,
  t: (key) => dicts.en?.[key] ?? key,
}))

const buttonCount = (html) => (html.match(/<button/g) ?? []).length
check(wideHtml.includes('data-dsh-plugin="restart-buttons"'), 'wide markup carries data-dsh-plugin="restart-buttons"')
check(buttonCount(wideHtml) === 2, `wide markup has exactly two buttons (got ${buttonCount(wideHtml)})`)
check(wideHtml.includes('data-dsh-restart-action="reload"'), 'wide markup carries the reload action marker')
check(wideHtml.includes('data-dsh-restart-action="restart"'), 'wide markup carries the restart action marker')
check(wideHtml.includes('Reload DSH'), 'wide markup falls back to the English label "Reload DSH"')
check(wideHtml.includes('Restart app'), 'wide markup falls back to the English label "Restart app"')
check(wideHtml.includes('<svg'), 'wide markup contains an inline SVG glyph')
check(wideHtml.includes('flex-direction:row'), 'wide container lays buttons out in a row')

check(ruHtml.includes('>Обновить<'), 'Russian slot t renders "Обновить"')
check(ruHtml.includes('>Перезапуск<'), 'Russian slot t renders "Перезапуск"')
check(!ruHtml.includes('>Reload DSH<'), 'Russian render does not contain the English reload label')
check(enHtml.includes('>Reload DSH<'), 'English slot t renders "Reload DSH"')

check(narrowHtml.includes('data-dsh-plugin="restart-buttons"'), 'narrow markup carries the plugin marker')
check(buttonCount(narrowHtml) === 2, `narrow markup still has exactly two buttons (got ${buttonCount(narrowHtml)})`)
check((narrowHtml.match(/<svg/g) ?? []).length === 2, 'narrow markup keeps both glyphs')
check(!narrowHtml.includes('>Reload DSH<'), 'narrow markup drops the wide text label')
check(narrowHtml.includes('flex-direction:column'), 'narrow container stacks the two 28px buttons for the 56px rail')
check(narrowHtml.includes('aria-label="Reload the DSH interface and reconnect"'), 'narrow reload button keeps its aria-label')

console.log('\n=== 8. RENDERED HTML EVIDENCE (first 800 chars, wide) ===')
console.log(wideHtml.slice(0, 800))

console.log(`\n${fails === 0 ? 'ALL ASSERTIONS PASSED' : `${fails} ASSERTION(S) FAILED`}`)
process.exit(fails === 0 ? 0 : 1)
