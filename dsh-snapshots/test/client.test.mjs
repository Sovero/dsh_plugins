import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function loadClient() {
  const source = fs.readFileSync(path.join(ROOT, 'client.js'), 'utf8')
  let loaded = null
  const sandbox = {
    window: { __ModuleLoader__: { load(spec) { loaded = spec } } },
    console,
    fetch: async () => { throw new Error('network is not available in the client unit test') },
    setTimeout, clearTimeout, setInterval, clearInterval,
    Date, JSON, Math, Number, String, Boolean, Object, Array, Promise, Error,
    encodeURIComponent, Buffer,
  }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox, { filename: 'client.js' })
  assert.ok(loaded, 'window.__ModuleLoader__.load must be called')
  const FakeReact = {
    Fragment: Symbol('Fragment'),
    createElement: (...args) => ({ type: args[0], props: args[1], children: args.slice(2) }),
    useEffect() {},
    useState(initial) { return [initial, () => {}] },
    useRef(initial) { return { current: initial } },
    useCallback(fn) { return fn },
  }
  const required = []
  const plugin = loaded.factory((name) => {
    required.push(name)
    assert.equal(name, 'react')
    return FakeReact
  })
  return { loaded, plugin, required }
}

test('client.js loads via __ModuleLoader__ and requires only react', () => {
  const { loaded, plugin, required } = loadClient()
  assert.equal(loaded.id, 'dsh-snapshots')
  assert.equal(typeof loaded.factory, 'function')
  assert.deepEqual(required, ['react'])
  // The plugin object comes from a VM realm, so compare a host copy of the array.
  assert.deepEqual(Array.from(plugin.inject), ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])
  assert.equal(typeof plugin.apply, 'function')
})

test('client apply registers the native tab, both slots, locales and cleans everything up', () => {
  const { plugin } = loadClient()
  const calls = { injected: [], registered: [], tabs: [], locales: [], disposed: [] }
  let currentLocale = 'ru'
  const slots = {
    inject(name, fn) {
      calls.injected.push(name)
      const dispose = fn()
      return () => { calls.disposed.push('inject:' + name); if (typeof dispose === 'function') dispose() }
    },
    register(desc, component) {
      calls.registered.push({ desc, component })
      return () => { calls.disposed.push('slot:' + desc.name + ':' + (desc.key || desc.id)) }
    },
  }
  const sidebarTabs = {
    register(desc) {
      calls.tabs.push(desc)
      return () => { calls.disposed.push('tab:' + desc.id) }
    },
  }
  const locale = {
    getSnapshot() { return { locale: currentLocale } },
    register(ns, id, dict) {
      calls.locales.push({ ns, id, dict })
      return () => { calls.disposed.push('locale:' + id) }
    },
  }
  const services = {
    slots,
    locale,
    sidebarRightTabs: sidebarTabs,
    sidebarRight: { openTab() {}, focus() {}, isExpanded: () => true, toggleExpanded() {} },
  }
  const ctx = {
    // The real Cordis context exposes locale both as a property and via get().
    locale,
    get(name) { return services[name] },
    effect(fn) { calls.cleanup = fn() },
  }
  plugin.apply(ctx)

  // One native right tab with the guide entry at order 43.
  assert.equal(calls.tabs.length, 1)
  const tab = calls.tabs[0]
  assert.equal(tab.id, 'dsh-snapshots')
  assert.equal(tab.kind, 'dsh-snapshots')
  assert.equal(tab.keepMounted, true)
  assert.equal(tab.priority, 'extension')
  assert.equal(tab.title(), 'Снимки')
  assert.equal(tab.guide.length, 1)
  assert.equal(tab.guide[0].id, 'dsh-snapshots')
  assert.equal(tab.guide[0].order, 43)
  assert.equal(tab.guide[0].title(), 'Снимки')
  assert.match(tab.guide[0].description(), /снимк/i)
  currentLocale = 'en'
  assert.equal(tab.title(), 'Snapshots')
  currentLocale = 'ru'

  // Slots: sidebar panellist (order 103), main bridge, right pane tab.
  assert.deepEqual(calls.injected, ['sidebar.panellist', 'main', 'sidebar.right.pane.tab'])
  const byName = Object.fromEntries(calls.registered.map((entry) => [entry.desc.name, entry]))
  assert.deepEqual(Object.keys(byName).sort(), ['main', 'sidebar.panellist', 'sidebar.right.pane.tab'])
  assert.equal(byName['sidebar.panellist'].desc.id, 'dsh-snapshots')
  assert.equal(byName['sidebar.panellist'].desc.order, 103)
  assert.equal(byName['sidebar.panellist'].desc.locale, 'dsh-snapshots')
  assert.equal(byName['sidebar.panellist'].desc.label(), 'Снимки')
  assert.equal(typeof byName['sidebar.panellist'].component, 'function')
  assert.equal(byName.main.desc.key, 'dsh-snapshots')
  assert.equal(typeof byName.main.component, 'function')
  assert.equal(byName['sidebar.right.pane.tab'].desc.key, 'dsh-snapshots')
  const injected = byName['sidebar.right.pane.tab'].desc.inject('sess-42')
  assert.equal(injected.sessionId, 'sess-42')
  assert.equal(typeof injected.t, 'function')
  assert.equal(injected.t('title'), 'Снимки')
  assert.equal(injected.t('makeSnapshot'), 'Сделать снимок')
  currentLocale = 'en'
  assert.equal(byName['sidebar.right.pane.tab'].desc.inject('sess-42').t('makeSnapshot'), 'Take snapshot')
  currentLocale = 'ru'

  // Locales registered for both languages, with key parity and the required wording.
  assert.deepEqual(calls.locales.map((entry) => entry.id).sort(), ['en', 'ru'])
  for (const entry of calls.locales) assert.equal(entry.ns, 'dsh-snapshots')
  const ru = calls.locales.find((entry) => entry.id === 'ru').dict
  const en = calls.locales.find((entry) => entry.id === 'en').dict
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ru).sort(), 'RU and EN dictionaries must have the same keys')
  assert.equal(ru.title, 'Снимки')
  assert.equal(en.title, 'Snapshots')
  assert.equal(ru.makeSnapshot, 'Сделать снимок')
  assert.equal(ru.runTests, 'Прогнать тесты')
  assert.equal(ru.autoLabel, 'Авто-снимок перед каждым ходом агента')
  assert.equal(ru.clearSnapshots, 'Очистить снимки')
  assert.equal(ru.confirmClear, 'Точно очистить?')
  assert.equal(ru.confirmRollback, 'Подтвердить откат')
  for (const key of ['snapshotsSection', 'testsSection', 'commandPlaceholder', 'autoHint', 'snapshotsEmpty', 'rollback', 'cancel']) {
    assert.equal(typeof ru[key], 'string', key)
    assert.ok(ru[key].length > 0, key)
    assert.ok(en[key].length > 0, key)
  }

  // Cleanup removes every registration and is idempotent.
  assert.equal(typeof calls.cleanup, 'function')
  calls.cleanup()
  calls.cleanup()
  const expected = [
    'inject:sidebar.right.pane.tab', 'slot:sidebar.right.pane.tab:dsh-snapshots', 'tab:dsh-snapshots',
    'inject:main', 'slot:main:dsh-snapshots', 'inject:sidebar.panellist', 'slot:sidebar.panellist:dsh-snapshots',
    'locale:en', 'locale:ru',
  ]
  assert.deepEqual([...calls.disposed].sort(), expected.sort(), 'every registration must be disposed exactly once')
})

test('client apply survives missing sidebar services (registers what it can)', () => {
  const { plugin } = loadClient()
  const registered = []
  const services = {
    slots: {
      inject(name, fn) { fn(); return () => {} },
      register(desc) { registered.push(desc.name); return () => {} },
    },
    locale: null,
  }
  const ctx = { get(name) { return services[name] }, effect(fn) { fn() } }
  assert.doesNotThrow(() => plugin.apply(ctx))
  assert.deepEqual(registered.sort(), ['main', 'sidebar.panellist'])
})
