import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('client module registers the native tab and renders its initial React tree', () => {
  const source = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')
  let loaded = null
  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) { return { type, props: props || {}, children } },
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
    useEffect() {},
    useRef(initial) { return { current: initial } },
    useCallback(fn) { return fn },
  }
  const captured = []
  const tabRegs = []
  const localeRegs = []
  const slots = {
    inject(name, fn) { return fn() },
    register(options, component) { captured.push({ options, component }); return () => {} },
  }
  const tabs = { register(options) { tabRegs.push(options); return () => {} } }
  const locale = {
    getSnapshot() { return { locale: 'ru' } },
    register(ns, id, dict) { localeRegs.push({ ns, id, dict }); return () => {} },
  }
  const sidebar = {
    openTab() {},
    focus() {},
    isExpanded() { return false },
    toggleExpanded() {},
    mounted: { getSnapshot() { return 'sess-1' } },
    openTabs: { getSnapshot() { return [] } },
  }
  const services = { slots, locale, sidebarRight: sidebar, sidebarRightTabs: tabs, layout: { selectPanel() {} } }
  const sandbox = {
    window: { __ModuleLoader__: { load(definition) { loaded = definition } } },
    console,
    setTimeout,
    clearTimeout,
    document: { documentElement: { lang: 'ru' } },
    navigator: { language: 'ru-RU' },
  }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox, { filename: 'client.js' })
  assert.ok(loaded, 'window.__ModuleLoader__.load must be called')
  assert.equal(loaded.id, 'dsh-shield')
  const required = []
  const mod = loaded.factory((name) => { required.push(name); return React })
  assert.deepEqual(required, ['react'])
  assert.deepEqual([...mod.inject], ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])

  const cleanup = mod.apply({ get(name) { return services[name] }, effect(fn) { return fn() } })
  assert.equal(typeof cleanup, 'function')
  assert.deepEqual(localeRegs.map((row) => row.id), ['ru', 'en'])
  assert.deepEqual(localeRegs.map((row) => row.ns), ['dsh-shield', 'dsh-shield'])
  assert.equal(localeRegs[0].dict.title, 'Щит')
  assert.equal(localeRegs[0].dict.active, 'Активен')
  assert.equal(localeRegs[1].dict.title, 'Shield')
  assert.equal(tabRegs.length, 1)
  assert.equal(tabRegs[0].id, 'dsh-shield')
  assert.equal(tabRegs[0].kind, 'dsh-shield')
  assert.equal(tabRegs[0].keepMounted, true)
  assert.equal(tabRegs[0].priority, 'extension')
  assert.equal(tabRegs[0].guide[0].id, 'dsh-shield')
  assert.equal(tabRegs[0].guide[0].order, 44)
  assert.equal(tabRegs[0].title(), 'Щит')
  assert.equal(typeof tabRegs[0].guide[0].description(), 'string')

  const byName = (name) => captured.find((row) => row.options.name === name)
  assert.equal(byName('sidebar.panellist').options.id, 'dsh-shield')
  assert.equal(byName('sidebar.panellist').options.order, 104)
  assert.equal(byName('sidebar.panellist').options.locale, 'dsh-shield')
  assert.equal(byName('sidebar.panellist').options.label(), 'Щит')
  assert.equal(byName('main').options.key, 'dsh-shield')
  assert.equal(byName('sidebar.right.pane.tab').options.key, 'dsh-shield')
  const paneProps = byName('sidebar.right.pane.tab').options.inject('sess-1')
  assert.equal(paneProps.sessionId, 'sess-1')
  assert.equal(typeof paneProps.t, 'function')

  const launcher = byName('sidebar.panellist').component({ t: (key) => key })
  assert.equal(launcher.type, React.Fragment)
  assert.equal(launcher.children.length, 2)
  assert.equal(launcher.children[0].type, 'style')
  assert.equal(typeof launcher.children[0].children[0], 'string')
  assert.equal(typeof launcher.children[1].type, 'function')
  const icon = launcher.children[1].type(launcher.children[1].props)
  assert.equal(icon.type, 'svg')
  assert.equal(icon.props['aria-hidden'], 'true')

  assert.doesNotThrow(() => byName('main').component())

  const fallbackT = (key) => ({ title: 'Щит', loading: 'Загрузка…', errTitle: 'Ошибка', errGeneric: 'Ошибка' }[key] || key)
  const right = byName('sidebar.right.pane.tab').component({ sessionId: 'sess-1', t: fallbackT })
  assert.equal(right.type, React.Fragment)
  assert.equal(right.children.length, 2)
  const widgetElement = right.children[1]
  assert.equal(typeof widgetElement.type, 'function')
  const section = widgetElement.type({ sessionId: 'sess-1', t: fallbackT })
  assert.equal(section.props.className, 'dsh-shield-panel')
  assert.equal(section.props['aria-label'], 'Щит')
  assert.equal(section.children.length, 2)
  assert.equal(section.children[0].props.className, 'dsh-shield-head')
  assert.equal(section.children[1].props.className, 'dsh-shield-body')

  cleanup()
  assert.doesNotThrow(() => cleanup())
})
