import test from 'node:test'
import assert from 'node:assert/strict'
import { loadClient, createHarness, createReactRuntime, collectText, findAll } from './helpers.mjs'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test('apply registers locale, sidebar item, main bridge, native tab and pane inside ctx.effect', () => {
  const loaded = loadClient()
  const h = createHarness()
  loaded.plugin.apply(h.ctx)
  const s = h.state

  assert.deepEqual(s.effects, ['dsh-tariff: client UI'])
  assert.equal(s.cleanups.length, 1, 'one effect cleanup is registered')

  assert.equal(s.localeRegs.length, 1)
  const localeReg = s.localeRegs[0]
  assert.equal(localeReg.ns, 'dsh-tariff')
  assert.equal(localeReg.form, 'bulk', 'registered as ctx.locale.register(NS, { ru, en })')
  assert.deepEqual(Object.keys(localeReg.dict).sort(), ['en', 'ru'])
  assert.equal(localeReg.dict.ru.chipCheap, 'Дешёвое время · ×0.5')
  assert.equal(localeReg.dict.en.title, 'Tariff')

  assert.deepEqual(s.slotOps, [
    { op: 'inject', name: 'sidebar.panellist' },
    { op: 'register', name: 'sidebar.panellist', key: 'dsh-tariff' },
    { op: 'inject', name: 'main' },
    { op: 'register', name: 'main', key: 'dsh-tariff' },
    { op: 'inject', name: 'sidebar.right.pane.tab' },
    { op: 'register', name: 'sidebar.right.pane.tab', key: 'dsh-tariff' },
  ])

  const panellist = s.registrations.panellist[0]
  assert.equal(panellist.def.name, 'sidebar.panellist')
  assert.equal(panellist.def.id, 'dsh-tariff')
  assert.equal(panellist.def.order, 101)
  assert.equal(panellist.def.locale, 'dsh-tariff')
  assert.equal(panellist.def.label(), 'Тариф')
  assert.equal(typeof panellist.component, 'function')
  const launcher = panellist.component({})
  const styleTags = findAll(launcher, (el) => el.type === 'style')
  assert.equal(styleTags.length, 1, 'launcher carries the panel CSS')
  assert.equal(collectText(launcher), '', 'launcher renders only the icon; the host renders the label')

  const main = s.registrations.main[0]
  assert.equal(main.def.name, 'main')
  assert.equal(main.def.key, 'dsh-tariff')
  assert.equal(typeof main.component, 'function')

  const pane = s.registrations.pane[0]
  assert.equal(pane.def.name, 'sidebar.right.pane.tab')
  assert.equal(pane.def.key, 'dsh-tariff')
  assert.deepEqual({ ...pane.def.inject('session-42') }, { sessionId: 'session-42' })
  assert.equal(typeof pane.component, 'function')

  assert.equal(s.tabs.length, 1)
  const tab = s.tabs[0]
  assert.equal(tab.id, 'dsh-tariff')
  assert.equal(tab.kind, 'dsh-tariff')
  assert.equal(tab.keepMounted, true)
  assert.equal(tab.priority, 'extension')
  assert.equal(tab.title(), 'Тариф')
  assert.equal(Array.isArray(tab.guide), true)
  assert.equal(tab.guide.length, 1)
  assert.equal(tab.guide[0].id, 'dsh-tariff')
  assert.equal(tab.guide[0].order, 41)
  assert.equal(tab.guide[0].title(), 'Тариф')
  assert.match(tab.guide[0].description(), /UTC/)
  assert.match(tab.guide[0].description(), /обратный отсчёт/)
  assert.deepEqual(loaded.logs, [], 'clean apply writes no warnings or errors')
})

test('labels follow the active locale snapshot without re-registering', () => {
  const loaded = loadClient()
  const h = createHarness({ localeId: 'ru' })
  loaded.plugin.apply(h.ctx)
  const panellist = h.state.registrations.panellist[0].def
  const tab = h.state.tabs[0]

  assert.equal(panellist.label(), 'Тариф')
  assert.equal(tab.title(), 'Тариф')
  assert.equal(tab.guide[0].title(), 'Тариф')

  h.state.localeId = 'en'
  assert.equal(panellist.label(), 'Tariff')
  assert.equal(tab.title(), 'Tariff')
  assert.equal(tab.guide[0].title(), 'Tariff')
  assert.match(tab.guide[0].description(), /countdown/)
  assert.match(tab.guide[0].description(), /UTC/)

  h.state.localeId = 'de' // unsupported locale → Russian fallback
  assert.equal(panellist.label(), 'Тариф')
  assert.equal(tab.title(), 'Тариф')
  h.state.localeId = 'zh-CN' // unsupported locale → Russian fallback, never a raw key
  assert.equal(panellist.label(), 'Тариф')
  h.state.localeId = 'ru'
  assert.equal(panellist.label(), 'Тариф')
  h.disposeAll()
})

test('cleanup revokes every registration and the plugin can be applied again', () => {
  const loaded = loadClient()
  const h = createHarness()
  loaded.plugin.apply(h.ctx)
  const firstPanellist = h.state.registrations.panellist[0].def
  const firstTab = h.state.tabs[0]
  h.disposeAll()

  assert.deepEqual([...h.state.disposed].sort(), [
    'locale:dsh-tariff',
    'slot:main:dsh-tariff',
    'slot:sidebar.panellist:dsh-tariff',
    'slot:sidebar.right.pane.tab:dsh-tariff',
    'tab:dsh-tariff',
  ])
  assert.equal(h.state.cleanups.length, 0)
  // The old label callbacks stay safe after cleanup (fallback dictionary).
  assert.equal(firstPanellist.label(), 'Тариф')
  assert.equal(firstTab.title(), 'Тариф')

  h.state.disposed.length = 0
  loaded.plugin.apply(h.ctx)
  assert.equal(h.state.effects.length, 2)
  assert.equal(h.state.registrations.panellist.length, 2)
  assert.equal(h.state.tabs.length, 2)
  assert.equal(h.state.localeRegs.length, 2)
  h.disposeAll()
  assert.equal(h.state.disposed.length, 5)
  assert.deepEqual(h.state.slotOps.slice(0, 2), [{ op: 'inject', name: 'sidebar.panellist' }, { op: 'register', name: 'sidebar.panellist', key: 'dsh-tariff' }])
})

test('locale registration falls back to per-locale calls when the bulk form throws', () => {
  const loaded = loadClient({ runtime: createReactRuntime() })
  const h = createHarness({ bulkFails: true })
  loaded.plugin.apply(h.ctx)
  assert.deepEqual(h.state.localeRegs.map((reg) => [reg.form, reg.ns, reg.id]), [['per-id', 'dsh-tariff', 'ru'], ['per-id', 'dsh-tariff', 'en']])
  assert.equal(h.state.localeRegs[0].dict.chipCheap, 'Дешёвое время · ×0.5')
  assert.equal(h.state.localeRegs[1].dict.title, 'Tariff')
  assert.equal(h.state.registrations.panellist[0].def.label(), 'Тариф', 'UI keeps working after the fallback')
  assert.equal(h.state.tabs.length, 1)
  assert.equal(loaded.logs.some((args) => String(args[0]).includes('trying per-locale')), true)
  h.disposeAll()
  assert.deepEqual([...h.state.disposed].sort(), [
    'locale:dsh-tariff',
    'locale:dsh-tariff',
    'slot:main:dsh-tariff',
    'slot:sidebar.panellist:dsh-tariff',
    'slot:sidebar.right.pane.tab:dsh-tariff',
    'tab:dsh-tariff',
  ])
})

test('apply tolerates missing right-sidebar services and missing slots', () => {
  const noRight = loadClient()
  const h1 = createHarness({ missingRight: true })
  assert.doesNotThrow(() => noRight.plugin.apply(h1.ctx))
  assert.equal(h1.state.tabs.length, 0, 'no native tab without sidebarRightTabs')
  assert.equal(h1.state.slotOps.some((op) => op.name === 'sidebar.right.pane.tab'), false)
  assert.equal(h1.state.registrations.panellist.length, 1, 'sidebar item still registered')
  assert.equal(h1.state.registrations.main.length, 1)
  assert.equal(noRight.logs.some((args) => String(args[0]).includes('right sidebar services unavailable')), true)
  assert.doesNotThrow(() => h1.disposeAll())
  assert.deepEqual([...h1.state.disposed].sort(), ['locale:dsh-tariff', 'slot:main:dsh-tariff', 'slot:sidebar.panellist:dsh-tariff'])

  const noSlots = loadClient()
  const h2 = createHarness({ missingSlots: true })
  assert.doesNotThrow(() => noSlots.plugin.apply(h2.ctx))
  assert.equal(h2.state.registrations.panellist.length + h2.state.registrations.main.length + h2.state.registrations.pane.length, 0)
  assert.equal(h2.state.tabs.length, 0)
  assert.equal(h2.state.localeRegs.length, 0)
  assert.equal(noSlots.logs.some((args) => String(args[0]).includes('slots service unavailable')), true)
  assert.equal(h2.state.cleanups.length, 1)
  assert.doesNotThrow(() => h2.disposeAll())
})

test('MainBridge selects the conversation panel, opens and focuses the tariff tab, expands the pane', () => {
  const loaded = loadClient({ runtime: createReactRuntime() })
  const h = createHarness({ mountedSessionId: 'sess-1', openTabsList: [] })
  loaded.plugin.apply(h.ctx)
  const main = h.state.registrations.main[0].component
  const tree = loaded.runtime.render(main, {})
  assert.equal(tree, null, 'MainBridge renders nothing')
  assert.deepEqual(h.state.layoutCalls, [null], 'layout.selectPanel(null) restores the conversation main panel')
  assert.deepEqual(h.state.openTabCalls, ['dsh-tariff'])
  assert.deepEqual(h.state.focused, ['dsh-tariff:tab'])
  assert.equal(h.state.toggled, 1)
  assert.equal(h.state.expanded, true)
  loaded.runtime.unmount()
  h.disposeAll()
})

test('MainBridge focuses an already-open tariff tab without opening a duplicate', () => {
  const loaded = loadClient({ runtime: createReactRuntime() })
  const h = createHarness({ mountedSessionId: 'sess-2', openTabsList: [{ sessionId: 'sess-2', kind: 'dsh-tariff', tabId: 'pre-opened' }] })
  loaded.plugin.apply(h.ctx)
  loaded.runtime.render(h.state.registrations.main[0].component, {})
  assert.deepEqual(h.state.openTabCalls, [], 'no second openTab call')
  assert.deepEqual(h.state.focused, ['pre-opened'])
  assert.equal(h.state.toggled, 1)
  assert.deepEqual(h.state.layoutCalls, [null])
  loaded.runtime.unmount()
  h.disposeAll()
})

test('MainBridge keeps the pane untouched while no session is mounted and cleanup cancels the retry', async () => {
  const loaded = loadClient({ runtime: createReactRuntime() })
  const h = createHarness({ mountedSessionId: null })
  loaded.plugin.apply(h.ctx)
  loaded.runtime.render(h.state.registrations.main[0].component, {})
  assert.deepEqual(h.state.layoutCalls, [null])
  assert.deepEqual(h.state.openTabCalls, [])
  loaded.runtime.unmount() // runs the effect cleanup: clears the 80 ms retry timer
  await sleep(140)
  assert.deepEqual(h.state.openTabCalls, [], 'the cancelled retry never opens the tab')
  assert.deepEqual(h.state.focused, [])
  h.disposeAll()
})
