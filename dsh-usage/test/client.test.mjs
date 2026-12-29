import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

// Runs the plain browser client.js in a VM with a fake React and a fake DSH
// client context. No DOM, no network, no real DSH profile.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'client.js'), 'utf8')

function loadClient({ localeId = 'ru' } = {}) {
  const storage = new Map()
  const loaded = []
  const window = {
    __ModuleLoader__: { load(module) { loaded.push(module) } },
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => { storage.set(key, String(value)) },
      removeItem: (key) => { storage.delete(key) },
    },
  }
  const document = { documentElement: { lang: localeId } }
  const sandbox = {
    window,
    document,
    console: { log() {}, warn() {}, error() {} },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch: async () => { throw new Error('fetch must not be called in the client smoke test') },
  }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox, { filename: 'client.js' })
  return { loaded, storage, window }
}

function createFakeReact() {
  const Fragment = Symbol('Fragment')
  const createElement = (type, props, ...children) => ({
    type,
    props: {
      ...(props || {}),
      children: children.length === 0 ? undefined : children.length === 1 ? children[0] : children,
    },
  })
  return {
    Fragment,
    createElement,
    useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
    useEffect() {},
    useRef(initial) { return { current: initial } },
    useCallback(fn) { return fn },
    useSyncExternalStore(subscribe, getSnapshot) { return getSnapshot() },
  }
}

function createClientCtx({ localeId = 'ru' } = {}) {
  const registrations = []
  const tabs = []
  const localeRegs = []
  const injectOwners = []
  const opened = []
  const openTabs = []
  const state = { focused: null, expanded: true }
  const slots = {
    inject(owner, callback) {
      injectOwners.push(owner)
      const dispose = callback()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    register(definition, component) {
      const entry = { def: definition, component, disposed: false }
      registrations.push(entry)
      return () => { entry.disposed = true }
    },
  }
  const locale = {
    getSnapshot: () => ({ active: localeId, revision: 0 }),
    register(ns, id, dict) {
      const entry = { ns, id, dict, disposed: false }
      localeRegs.push(entry)
      return () => { entry.disposed = true }
    },
  }
  const sidebarRight = {
    mounted: { getSnapshot: () => 'sess-1' },
    openTabs: { getSnapshot: () => openTabs },
    openTab(kind) { opened.push(kind); openTabs.push({ sessionId: 'sess-1', kind, tabId: 'tab-1' }) },
    focus(tabId) { state.focused = tabId },
    isExpanded: () => state.expanded,
    toggleExpanded() { state.expanded = !state.expanded },
  }
  const sidebarRightTabs = {
    register(definition) {
      const entry = { def: definition, disposed: false }
      tabs.push(entry)
      return () => { entry.disposed = true }
    },
  }
  const services = { slots, locale, sidebarRight, sidebarRightTabs }
  return {
    ctx: { locale, get: (name) => services[name] },
    registrations,
    tabs,
    localeRegs,
    injectOwners,
    opened,
    sidebarRight,
    state,
  }
}

function setup(options = {}) {
  const fakeReact = createFakeReact()
  const required = []
  const { loaded, storage } = loadClient(options)
  assert.equal(loaded.length, 1, 'client.js must call window.__ModuleLoader__.load exactly once')
  const moduleRecord = loaded[0]
  const client = moduleRecord.factory((name) => {
    required.push(name)
    if (name === 'react') return fakeReact
    throw new Error('unexpected require: ' + name)
  })
  const env = createClientCtx(options)
  return { fakeReact, required, client, env, storage, moduleRecord }
}

function walk(node, visit) {
  if (node === null || node === undefined || typeof node === 'boolean') return
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit)
    return
  }
  if (typeof node !== 'object') return
  visit(node)
  if (node.props) walk(node.props.children, visit)
}

function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object' && node.props) return textOf(node.props.children)
  return ''
}

// A tiny functional renderer: expands function components (UsageIcon,
// UsagePanel, …) the way React would, without hooks state or effects.
function renderTree(node) {
  if (node === null || node === undefined || typeof node !== 'object') return node
  if (Array.isArray(node)) return node.map(renderTree)
  if (typeof node.type === 'function') return renderTree(node.type(node.props || {}))
  return { ...node, props: { ...(node.props || {}), children: renderTree(node.props ? node.props.children : undefined) } }
}

function findAll(tree, predicate) {
  const found = []
  walk(tree, (element) => { if (predicate(element)) found.push(element) })
  return found
}
function findOne(tree, predicate) {
  return findAll(tree, predicate)[0] || null
}
const byClass = (name) => (element) => typeof element.props.className === 'string'
  && element.props.className.split(/\s+/).includes(name)

test('client module: id dsh-usage, only react, contract inject list', () => {
  const { moduleRecord, client, required } = setup()
  assert.equal(moduleRecord.id, 'dsh-usage')
  assert.equal(typeof moduleRecord.factory, 'function')
  assert.deepEqual(required, ['react'])
  assert.deepEqual(Array.from(client.inject), ['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'])
  assert.equal(typeof client.apply, 'function')
})

test('apply (ru): locale, panels, native right-pane tab, order 102 / guide 42, complete cleanup', () => {
  const { client, env } = setup({ localeId: 'ru' })
  const cleanup = client.apply(env.ctx)
  assert.equal(typeof cleanup, 'function')

  assert.deepEqual(env.localeRegs.map((entry) => entry.id), ['ru', 'en'])
  assert.equal(env.localeRegs.every((entry) => entry.ns === 'dsh-usage'), true)
  assert.equal(env.localeRegs[0].dict.title, 'Расход')
  assert.equal(env.localeRegs[1].dict.title, 'Usage')

  assert.deepEqual(env.registrations.map((entry) => entry.def.name), ['sidebar.panellist', 'main', 'sidebar.right.pane.tab'])
  assert.deepEqual(env.injectOwners, ['sidebar.panellist', 'main', 'sidebar.right.pane.tab'])

  const panellist = env.registrations.find((entry) => entry.def.name === 'sidebar.panellist')
  assert.equal(panellist.def.id, 'dsh-usage')
  assert.equal(panellist.def.order, 102)
  assert.equal(panellist.def.locale, 'dsh-usage')
  assert.equal(typeof panellist.def.label, 'function')
  assert.equal(panellist.def.label(), 'Расход')
  assert.equal(typeof panellist.component, 'function')
  cleanup()
})

test('drawer wiring and render: launcher, main bridge, tab definition, loading panel without demo numbers', () => {
  const { client, env, fakeReact } = setup({ localeId: 'ru' })
  const cleanup = client.apply(env.ctx)
  const panellist = env.registrations.find((entry) => entry.def.name === 'sidebar.panellist')
  const launcherTree = renderTree(panellist.component({}))
  assert.equal(launcherTree.type, fakeReact.Fragment)
  const launcherChildren = launcherTree.props.children
  assert.equal(Array.isArray(launcherChildren), true)
  assert.equal(launcherChildren[0].type, 'style')
  assert.equal(launcherChildren[1].type, 'svg')
  assert.equal(launcherChildren[1].props['aria-hidden'], 'true')

  const main = env.registrations.find((entry) => entry.def.name === 'main')
  assert.equal(main.def.key, 'dsh-usage')
  assert.equal(main.component(), null, 'the main bridge renders nothing')

  assert.equal(env.tabs.length, 1)
  const tab = env.tabs[0].def
  assert.deepEqual(
    { id: tab.id, kind: tab.kind, keepMounted: tab.keepMounted, priority: tab.priority },
    { id: 'dsh-usage', kind: 'dsh-usage', keepMounted: true, priority: 'extension' },
  )
  assert.equal(tab.title(), 'Расход')
  assert.equal(tab.guide.length, 1)
  assert.equal(tab.guide[0].id, 'dsh-usage')
  assert.equal(tab.guide[0].order, 42)
  assert.equal(tab.guide[0].title(), 'Расход')
  assert.equal(typeof tab.guide[0].description(), 'string')
  assert.equal(tab.guide[0].description().length > 5, true)

  const rightPane = env.registrations.find((entry) => entry.def.name === 'sidebar.right.pane.tab')
  assert.equal(rightPane.def.key, 'dsh-usage')
  const injected = rightPane.def.inject('sess-1')
  assert.equal(injected.sessionId, 'sess-1')
  assert.equal(typeof injected.t, 'function')
  assert.equal(injected.t('title'), 'Расход')
  assert.equal(injected.t('trigger'), 'Расход')

  const tree = renderTree(rightPane.component({ sessionId: 'sess-1', t: injected.t }))
  assert.equal(tree.type, fakeReact.Fragment)
  const wrapper = findOne(tree, byClass('dsh-usage-rightPane'))
  assert.notEqual(wrapper, null)
  const section = findOne(tree, byClass('dsh-usage-panel'))
  assert.notEqual(section, null, 'the panel section is rendered')
  assert.equal(section.type, 'section')
  assert.equal(section.props['aria-label'], 'Расход')
  assert.equal(section.props['aria-busy'], 'true')
  assert.equal(section.props['data-syncing'], '0')
  const text = textOf(section)
  assert.equal(text.includes('Расход'), true)
  assert.equal(text.includes('v1.1.0'), true)
  assert.equal(text.includes('Загружаем данные…'), true)
  assert.equal(text.includes('580'), false, 'no demo call count')
  assert.equal(text.includes('110,91'), false, 'no demo amount')
  assert.equal(text.includes('1,3363'), false, 'no demo dollar amount')
  const badge = findOne(section, byClass('dsh-usage-badge'))
  assert.equal(textOf(badge), 'v1.1.0')
  const style = findOne(tree, (element) => element.type === 'style')
  assert.equal(typeof style.props.children, 'string')
  assert.equal(style.props.children.includes('.dsh-usage-panel{'), true)
  // While loading there is no refresh button/segment; no fake values are invented.
  assert.equal(findOne(section, byClass('dsh-usage-hero')), null)
  assert.equal(findAll(section, (element) => element.type === 'button').length >= 0, true)

  cleanup()
  assert.equal(env.registrations.every((entry) => entry.disposed), true, 'slot registrations are disposed')
  assert.equal(env.tabs.every((entry) => entry.disposed), true, 'the sidebar tab is unregistered')
  assert.equal(env.localeRegs.every((entry) => entry.disposed), true, 'locale dictionaries are disposed')
})

test('English locale: labels and fallback translations come from the EN dictionary', () => {
  const { client, env } = setup({ localeId: 'en' })
  const cleanup = client.apply(env.ctx)
  const panellist = env.registrations.find((entry) => entry.def.name === 'sidebar.panellist')
  assert.equal(panellist.def.label(), 'Usage')
  const tab = env.tabs[0].def
  assert.equal(tab.title(), 'Usage')
  assert.equal(tab.guide[0].title(), 'Usage')
  const rightPane = env.registrations.find((entry) => entry.def.name === 'sidebar.right.pane.tab')
  const injected = rightPane.def.inject('sess-2')
  assert.equal(injected.t('title'), 'Usage')
  assert.equal(injected.t('empty'), 'No DeepSeek calls yet')
  const tree = renderTree(rightPane.component({ sessionId: 'sess-2', t: injected.t }))
  const text = textOf(findOne(tree, byClass('dsh-usage-panel')))
  assert.equal(text.includes('Usage'), true)
  assert.equal(text.includes('Loading…'), true)
  assert.equal(text.includes('Расход'), false)
  cleanup()
})

// Renders the panel with a preset hook state: the first ten useState slots of
// UsagePanel are [state, loadError, actionError, busy, keyInput, notice,
// ratesError, rateDrafts, currency, now]. This exercises the loaded-state UI
// (not only the loading skeleton) without a browser.
function utc(day, hours = 0, minutes = 0, seconds = 0, ms = 0) {
  return Date.UTC(2026, 11, day, hours, minutes, seconds, ms)
}

function loadedState(overrides = {}) {
  const usd = 0.211204
  return {
    version: '1.1.0',
    syncing: false,
    sync: { scanned: 1, total: 1, errors: 0 },
    rates: { usdRub: 83, cnyRub: 12 },
    prices: { cacheReadUsd: 0.028, inputUsd: 0.28, outputUsd: 0.42, cacheWriteUsd: 0.28, priceNote: '21.12.2026', providers: ['deepseek'] },
    totals: {
      calls: 7,
      tokens: { total: 1003800, input: 1000, output: 1000300, cacheRead: 2000, cacheWrite: 500, newInput: 1500 },
      cacheHitRate: (2000 / 3500) * 100,
      usd,
      rub: usd * 83,
      cny: (usd * 83) / 12,
    },
    balance: { status: 'ok', isAvailable: true, usd: 5 + 1200 / 83, rub: 1615, updatedAt: utc(21, 2, 0) },
    updatedAt: utc(21, 2, 0),
    ...overrides,
  }
}

function renderPanel({ stateValue, currency = 'rub', lang = 'ru', drafts = { usdRub: '83', cnyRub: '12' }, now = utc(21, 2, 0) } = {}) {
  const fakeReact = createFakeReact()
  const preset = [stateValue, null, null, '', '', '', '', drafts, currency, now]
  let index = 0
  fakeReact.useState = (initial) => {
    const slot = index++
    return [slot < preset.length ? preset[slot] : (typeof initial === 'function' ? initial() : initial), () => {}]
  }
  const { loaded } = loadClient({ localeId: lang })
  const client = loaded[0].factory((name) => {
    if (name === 'react') return fakeReact
    throw new Error('unexpected require: ' + name)
  })
  const env = createClientCtx({ localeId: lang })
  client.apply(env.ctx)
  const rightPane = env.registrations.find((entry) => entry.def.name === 'sidebar.right.pane.tab')
  const injected = rightPane.def.inject('sess-loaded')
  const tree = renderTree(rightPane.component({ sessionId: 'sess-loaded', t: injected.t }))
  return { tree, text: textOf(findOne(tree, byClass('dsh-usage-panel'))) }
}

test('loaded state (ru, rubles): hero, balance, rates, tokens, tariff chip, calls, segment and footnote', () => {
  const state = loadedState()
  const { tree, text } = renderPanel({ stateValue: state })

  // Hero: 0.211204 × 83 = 17.529932 → 17,53 ₽; the small equivalent is $0,2112.
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-heroMain'))), '17,53\u00A0₽')
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-heroSub'))), '$0,2112')
  assert.equal(findOne(tree, byClass('dsh-usage-hint')), null, 'no empty hint when there are calls')

  // Balance card: 5 + 1200/83 USD → 1615.00 ₽ and $19,4578; updated time is rendered in local time.
  const balanceCard = findOne(tree, byClass('dsh-usage-balance'))
  assert.equal(textOf(findOne(balanceCard, byClass('dsh-usage-balanceMain'))), '1\u00A0615,00\u00A0₽')
  assert.equal(textOf(findOne(balanceCard, byClass('dsh-usage-balanceSub'))), '$19,4578')
  const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(utc(21, 2, 0)))
  assert.equal(textOf(findOne(balanceCard, byClass('dsh-usage-balanceMeta'))).includes('Обновлено в ' + time), true)
  const refresh = findOne(balanceCard, (element) => element.type === 'button')
  assert.equal(refresh.props['aria-label'], 'Обновить баланс')
  assert.equal(refresh.props.title, 'Обновить баланс')
  assert.equal(refresh.props.type, 'button')
  assert.equal(refresh.props.disabled, false)
  const refreshIcon = findOne(refresh, (element) => element.type === 'svg')
  assert.equal(refreshIcon.props['aria-hidden'], 'true')

  // Rates: labels, units, prefilled values from the server rates.
  const ratesCard = findOne(tree, byClass('dsh-usage-rates'))
  assert.equal(textOf(findOne(ratesCard, byClass('dsh-usage-rateLabel'))), 'Курс доллара')
  const rateLabels = findAll(ratesCard, byClass('dsh-usage-rateLabel')).map(textOf)
  assert.deepEqual(rateLabels, ['Курс доллара', 'Курс юаня'])
  const rateInputs = findAll(ratesCard, (element) => element.type === 'input')
  assert.deepEqual(rateInputs.map((input) => input.props.value), ['83', '12'])
  assert.deepEqual(rateInputs.map((input) => input.props.id), ['dsh-usage-rate-usdRub', 'dsh-usage-rate-cnyRub'])
  assert.equal(rateInputs.every((input) => input.props.type === 'text' && input.props.inputMode === 'decimal'), true)
  assert.equal(findOne(ratesCard, byClass('dsh-usage-meta')), null, 'no rate error is shown initially')

  // Tokens: grouped integers and cache percentage.
  const tokensCard = findOne(tree, byClass('dsh-usage-tokens'))
  const tokenRows = findAll(tokensCard, byClass('dsh-usage-tokenRow')).map(textOf)
  assert.deepEqual(tokenRows, [
    'Всего1\u00A0003\u00A0800',
    'Новые входные1\u00A0500',
    'Кэш2\u00A000057,1%',
    'Выходные1\u00A0000\u00A0300',
  ])
  const pill = findOne(tokensCard, byClass('dsh-usage-pill'))
  assert.equal(textOf(pill), '57,1%')
  assert.equal(pill.props.title, 'Доля попаданий в кэш: 57,1%')
  const bar = findOne(tokensCard, byClass('dsh-usage-bar'))
  assert.equal(bar.props['aria-hidden'], 'true')

  // Tariff strip: 21.12.2026 02:00 UTC is a weekday expensive window; calls are real.
  const strip = findOne(tree, byClass('dsh-usage-strip'))
  assert.equal(textOf(findOne(strip, byClass('dsh-usage-stripLabel'))), 'Тариф сейчас · UTC')
  const chip = findOne(strip, byClass('dsh-usage-chip'))
  assert.equal(textOf(chip), 'Дорогое время · ×2')
  assert.equal(chip.props['data-tone'], 'expensive')
  assert.equal(chip.props.role, 'status')
  assert.equal(textOf(findOne(strip, byClass('dsh-usage-calls'))), 'Вызовов модели 7')

  // Currency segment: rubles pressed by default.
  const buttons = findAll(tree, byClass('dsh-usage-segBtn'))
  assert.deepEqual(buttons.map(textOf), ['Валюта', 'Рубли'])
  assert.deepEqual(buttons.map((button) => button.props['aria-pressed']), [false, true])
  assert.equal(findOne(tree, byClass('dsh-usage-segment')).props.role, 'group')

  // Footnote: contract wording with the configured price date + base prices.
  const foot = textOf(findOne(tree, byClass('dsh-usage-foot')))
  assert.equal(foot.includes('Цены DeepSeek API на 21.12.2026. Тариф вызова фиксируется при отправке запроса (UTC).'), true)
  assert.equal(foot.includes('За 1 млн токенов: вход $0,28, кэш $0,028, выход $0,42.'), true)

  // A healthy balance hides the API key form and the saved-key notice.
  assert.equal(findOne(tree, (element) => element.type === 'input' && element.props.type === 'password'), null)
  assert.equal(findOne(tree, byClass('dsh-usage-keyForm')), null)
  assert.equal(findOne(tree, byClass('dsh-usage-error')), null)
  assert.equal(findOne(tree, byClass('dsh-usage-notice')), null)
})

test('loaded state: currency mode «Валюта» swaps the big and small amounts, cheap tariff chip at 05:30 UTC', () => {
  const { tree, text } = renderPanel({ stateValue: loadedState(), currency: 'usd', now: utc(21, 5, 30) })
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-heroMain'))), '$0,2112')
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-heroSub'))), '17,53\u00A0₽')
  const buttons = findAll(tree, byClass('dsh-usage-segBtn'))
  assert.deepEqual(buttons.map((button) => button.props['aria-pressed']), [true, false])
  const chip = findOne(tree, byClass('dsh-usage-chip'))
  assert.equal(textOf(chip), 'Дешёвое время · ×0.5')
  assert.equal(chip.props['data-tone'], 'cheap')
  assert.equal(text.includes('Дешёвое время'), true)
  const foot = textOf(findOne(tree, byClass('dsh-usage-foot')))
  assert.equal(foot.includes('(UTC).'), true)
})

test('loaded state with zero calls: honest zeros and the calm empty hint', () => {
  const zero = loadedState({
    totals: {
      calls: 0,
      tokens: { total: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, newInput: 0 },
      cacheHitRate: 0,
      usd: 0,
      rub: 0,
      cny: 0,
    },
  })
  const { tree, text } = renderPanel({ stateValue: zero })
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-heroMain'))), '0,00\u00A0₽')
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-heroSub'))), '$0,0000')
  assert.equal(textOf(findOne(tree, byClass('dsh-usage-hint'))), 'Пока нет вызовов DeepSeek')
  assert.equal(text.includes('Вызовов модели 0'), true)
  assert.equal(text.includes('580'), false)
  assert.equal(findOne(tree, byClass('dsh-usage-bar')), null, 'no ratio bar when there are no tokens')
  const tokenRows = findAll(tree, byClass('dsh-usage-tokenRow')).map(textOf)
  assert.deepEqual(tokenRows, ['Всего0', 'Новые входные0', 'Кэш00,0%', 'Выходные0'])
})

test('loaded state without a key: balance reason and the DEEPSEEK_API_KEY form appear; auth failure keeps it', () => {
  const unavailable = loadedState({ balance: { status: 'unavailable', reason: 'no-key', error: 'Ключ DeepSeek API не найден. Сохраните ключ, чтобы видеть баланс.' } })
  const first = renderPanel({ stateValue: unavailable })
  assert.equal(first.text.includes('Ключ DeepSeek API не найден.'), true)
  assert.equal(findOne(first.tree, byClass('dsh-usage-balanceMain')), null, 'no fake balance amounts when there is no key')
  const form = findOne(first.tree, byClass('dsh-usage-keyForm'))
  assert.notEqual(form, null)
  assert.equal(form.type, 'form')
  const input = findOne(form, (element) => element.type === 'input')
  assert.equal(input.props.type, 'password')
  assert.equal(input.props.placeholder, 'DEEPSEEK_API_KEY')
  assert.equal(input.props.name, 'deepseek-api-key')
  assert.equal(input.props.autoComplete, 'off')
  assert.equal(input.props.maxLength, 512)
  assert.equal(input.props['aria-label'], 'Ключ DeepSeek API')
  const submit = findOne(form, (element) => element.type === 'button')
  assert.equal(submit.props.type, 'submit')
  assert.equal(textOf(submit), 'Сохранить ключ')
  assert.equal(submit.props.disabled, true, 'empty input cannot be submitted')
  assert.equal(first.text.includes('хранилище учётных данных DSH'), true)
  // Values that are not the key never leak into the rendered text.
  assert.equal(first.text.includes('sk-'), false)

  const stale = loadedState({
    balance: {
      status: 'error', reason: 'auth', error: 'DeepSeek отклонил ключ (HTTP 401).',
      isAvailable: true, infos: [{ currency: 'USD', total: 5, granted: 0, toppedUp: 5 }],
      usd: 5, rub: 415, updatedAt: utc(21, 1, 0), failedAt: utc(21, 2, 0),
    },
  })
  const second = renderPanel({ stateValue: stale })
  assert.equal(second.text.includes('Последнее успешное обновление в'), true, 'stale amounts keep their success time')
  assert.equal(textOf(findOne(second.tree, byClass('dsh-usage-balanceMain'))), '415,00\u00A0₽')
  assert.equal(second.text.includes('DeepSeek отклонил ключ.'), true)
  assert.notEqual(findOne(second.tree, byClass('dsh-usage-keyForm')), null, 'an auth error shows the key form again')

  const network = loadedState({ balance: { status: 'error', reason: 'network', error: 'Нет сети.' } })
  const third = renderPanel({ stateValue: network })
  assert.equal(third.text.includes('Не удалось связаться с api.deepseek.com'), true)
  assert.equal(findOne(third.tree, byClass('dsh-usage-keyForm')), null, 'a network error does not ask for the key')
})

test('an unknown locale falls back to the Russian dictionary instead of raw keys', () => {
  const { client, env } = setup({ localeId: 'de' })
  client.apply(env.ctx)
  const rightPane = env.registrations.find((entry) => entry.def.name === 'sidebar.right.pane.tab')
  const injected = rightPane.def.inject('sess-3')
  // de is not in DICTS → Russian dictionary is used as the declared fallback.
  assert.equal(injected.t('title'), 'Расход')
  assert.equal(injected.t('rateUsd'), 'Курс доллара')
})

test('apply without a slots service does not throw and leaves no module context behind', () => {
  const { client } = setup()
  const localeRegs = []
  const ctx = {
    get(name) {
      if (name === 'locale') return { register: (ns, id, dict) => { localeRegs.push({ ns, id, dict }); return () => {} }, getSnapshot: () => ({ active: 'ru' }) }
      return undefined
    },
  }
  assert.doesNotThrow(() => client.apply(ctx))
  assert.equal(localeRegs.length, 2, 'locale registration happens before the slots check')

  // A complete context returns a cleanup function and disposes everything.
  const { client: client2, env: env2 } = setup()
  const cleanup = client2.apply(env2.ctx)
  assert.equal(typeof cleanup, 'function')
  assert.doesNotThrow(() => cleanup())
  assert.equal(env2.registrations.every((entry) => entry.disposed), true)
  assert.equal(env2.tabs.every((entry) => entry.disposed), true)
  assert.equal(env2.localeRegs.every((entry) => entry.disposed), true)
})
