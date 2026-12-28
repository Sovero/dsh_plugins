// Shared Node-side harness for the dsh-tariff client tests. Not shipped.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(here, '..')
export const readText = (rel) => readFileSync(path.join(ROOT, rel), 'utf8')

// Minimal hook runtime: enough for the two hook-using components in client.js
// (TariffPanel: useState + one useEffect; MainBridge: one useEffect).
export function createReactRuntime() {
  const hooks = []
  let cursor = 0
  let pending = []
  const Fragment = Symbol('react.fragment')
  function flatten(list) {
    const out = []
    for (const item of list) {
      if (Array.isArray(item)) out.push(...flatten(item))
      else out.push(item)
    }
    return out
  }
  const React = {
    Fragment,
    createElement(type, props, ...children) {
      return { type, props: props || {}, children: flatten(children) }
    },
    useState(initial) {
      const i = cursor++
      if (!(i in hooks)) hooks[i] = { value: typeof initial === 'function' ? initial() : initial }
      const cell = hooks[i]
      const set = (next) => {
        const value = typeof next === 'function' ? next(cell.value) : next
        if (!Object.is(value, cell.value)) cell.value = value
      }
      return [cell.value, set]
    },
    useEffect(fn, deps) {
      const i = cursor++
      const prev = hooks[i]
      const changed = !prev || deps === undefined || !prev.deps || deps.length !== prev.deps.length || deps.some((d, k) => !Object.is(d, prev.deps[k]))
      if (changed) {
        hooks[i] = { deps, fn, cleanup: prev ? prev.cleanup : undefined, pending: true }
        pending.push(i)
      }
    },
  }
  function flush() {
    for (const i of pending.splice(0)) {
      const cell = hooks[i]
      if (!cell || !cell.pending) continue
      cell.pending = false
      if (typeof cell.cleanup === 'function') {
        const cleanup = cell.cleanup
        cell.cleanup = undefined
        cleanup()
      }
      const cleanup = cell.fn()
      cell.cleanup = typeof cleanup === 'function' ? cleanup : undefined
    }
  }
  function render(component, props) {
    cursor = 0
    const tree = component(props)
    cursor = 0
    flush()
    return tree
  }
  function unmount() {
    for (const cell of hooks) {
      if (cell && typeof cell.cleanup === 'function') {
        const cleanup = cell.cleanup
        cell.cleanup = undefined
        cleanup()
      }
    }
  }
  return { React, render, unmount, hooks }
}

// Loads client.js in a fresh VM context with a controllable clock, offset and
// localStorage. Returns the plugin object plus the sandbox for inspection.
export function loadClient(options = {}) {
  const clock = {
    now: options.now === undefined ? Date.UTC(2026, 0, 9, 10, 22, 46) : options.now,
    tzOffsetMinutes: options.tzOffsetMinutes === undefined ? 0 : options.tzOffsetMinutes,
  }
  const store = options.storage || {}
  const runtime = options.runtime || createReactRuntime()
  let definition = null
  const logs = []
  class FakeDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(clock.now)
      else super(...args)
    }
    static now() { return clock.now }
    getTimezoneOffset() { return clock.tzOffsetMinutes }
  }
  const localStorage = {
    getItem(key) { return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null },
    setItem(key, value) { store[key] = String(value) },
    removeItem(key) { delete store[key] },
  }
  const sandbox = {
    window: {
      __ModuleLoader__: { load(def) { definition = def } },
      localStorage,
    },
    console: { log: (...args) => logs.push(args), warn: (...args) => logs.push(args), error: (...args) => logs.push(args) },
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date: FakeDate,
  }
  sandbox.globalThis = sandbox
  vm.runInNewContext(readText('client.js'), sandbox, { filename: 'client.js' })
  assert.ok(definition, 'client.js must call window.__ModuleLoader__.load')
  const requested = []
  const plugin = definition.factory((name) => {
    requested.push(name)
    if (name === 'react') return runtime.React
    throw new Error('client required an unexpected module: ' + name)
  })
  return { plugin, definition, runtime, clock, store, sandbox, logs, requested, localStorage }
}

// Fake DSH client context: records registrations, locale calls and disposals.
export function createHarness(options = {}) {
  const state = {
    localeId: options.localeId || 'ru',
    bulkFails: Boolean(options.bulkFails),
    missingSlots: Boolean(options.missingSlots),
    missingRight: Boolean(options.missingRight),
    effects: [],
    cleanups: [],
    disposed: [],
    slotOps: [],
    registrations: { panellist: [], main: [], pane: [] },
    tabs: [],
    localeRegs: [],
    layoutCalls: [],
    openTabCalls: [],
    focused: [],
    toggled: 0,
    expanded: false,
    mountedSessionId: options.mountedSessionId === undefined ? null : options.mountedSessionId,
    openTabsList: options.openTabsList || [],
  }
  const disposeFn = (label) => {
    let done = false
    return () => { if (!done) { done = true; state.disposed.push(label) } }
  }
  const slots = {
    inject(name, factory) {
      state.slotOps.push({ op: 'inject', name })
      const inner = factory()
      const disposeInner = typeof inner === 'function' ? inner : () => {}
      return () => disposeInner()
    },
    register(def, component) {
      state.slotOps.push({ op: 'register', name: def.name, key: def.id || def.key })
      if (def.name === 'sidebar.panellist') state.registrations.panellist.push({ def, component })
      else if (def.name === 'main') state.registrations.main.push({ def, component })
      else if (def.name === 'sidebar.right.pane.tab') state.registrations.pane.push({ def, component })
      return disposeFn('slot:' + def.name + ':' + (def.id || def.key))
    },
  }
  const tabs = {
    register(def) {
      state.tabs.push(def)
      return disposeFn('tab:' + def.id)
    },
  }
  const sidebar = {
    openTab(kind) {
      state.openTabCalls.push(kind)
      if (state.mountedSessionId) state.openTabsList = [{ sessionId: state.mountedSessionId, kind, tabId: kind + ':tab' }]
    },
    focus(tabId) { state.focused.push(tabId) },
    isExpanded() { return state.expanded },
    toggleExpanded() { state.toggled++; state.expanded = true },
    mounted: { getSnapshot: () => state.mountedSessionId },
    openTabs: { getSnapshot: () => state.openTabsList },
  }
  const layout = { selectPanel(id) { state.layoutCalls.push(id) } }
  const locale = {
    register(ns, dictOrId, dict) {
      if (dict === undefined) {
        if (state.bulkFails) throw new Error('bulk form unsupported')
        state.localeRegs.push({ ns, dict: dictOrId, form: 'bulk' })
      } else {
        state.localeRegs.push({ ns, id: dictOrId, dict, form: 'per-id' })
      }
      return disposeFn('locale:' + ns)
    },
    getSnapshot() { return { locale: state.localeId } },
  }
  const services = {
    slots: state.missingSlots ? null : slots,
    sidebarRight: state.missingRight ? null : sidebar,
    sidebarRightTabs: state.missingRight ? null : tabs,
    layout, locale, sidebar, tabs,
  }
  const ctx = {
    get(name) { return services[name] },
    effect(fn, label) {
      state.effects.push(label)
      const cleanup = fn()
      if (typeof cleanup === 'function') state.cleanups.push(cleanup)
    },
  }
  const disposeAll = () => {
    for (const cleanup of state.cleanups.splice(0)) cleanup()
  }
  return { ctx, state, services, sidebar, tabs, layout, locale, slots, disposeAll }
}

// Tree helpers for the rendered element objects produced by the stub React.
export function isElement(node) {
  return Boolean(node) && typeof node === 'object' && Object.prototype.hasOwnProperty.call(node, 'type') && Object.prototype.hasOwnProperty.call(node, 'props')
}

export function findAll(tree, predicate, out = []) {
  if (Array.isArray(tree)) {
    for (const item of tree) findAll(item, predicate, out)
    return out
  }
  if (!isElement(tree)) return out
  if (predicate(tree)) out.push(tree)
  for (const child of tree.children || []) findAll(child, predicate, out)
  return out
}

export function collectText(tree) {
  if (tree === null || tree === undefined || tree === false || tree === true) return ''
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree)
  if (Array.isArray(tree)) return tree.map(collectText).join('')
  if (isElement(tree) && tree.type === 'style') return '' // CSS source is not visible UI text
  if (isElement(tree)) return (tree.children || []).map(collectText).join('')
  return ''
}

export function byClass(tree, className) {
  return findAll(tree, (el) => typeof el.props.className === 'string' && el.props.className.split(/\s+/).includes(className))
}

export function byTag(tree, tag) {
  return findAll(tree, (el) => el.type === tag)
}
