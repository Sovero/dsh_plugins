import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8')
const exists = (rel) => fs.existsSync(path.join(root, rel))

const BOM = Buffer.from([0xef, 0xbb, 0xbf])
const TEXT_FILES = [
  'package.json',
  'cordis.patch.yml',
  'index.js',
  'client.js',
  'lib/pricing.js',
  'lib/store.js',
  'locale/ru.json',
  'locale/en.json',
  'docs/DETAIL.md',
  'README.md',
  'LICENSE',
  'icon.svg',
  ...fs.readdirSync(path.join(root, 'test')).filter((name) => name.endsWith('.mjs')).map((name) => 'test/' + name),
]
const REQUIRED_FILES = [
  'package.json', 'cordis.patch.yml', 'index.js', 'client.js', 'lib/pricing.js', 'lib/store.js',
  'locale/ru.json', 'locale/en.json', 'docs/DETAIL.md', 'icon.svg', 'README.md', 'LICENSE',
]

test('required files exist, are non-empty and have no UTF-8 BOM', () => {
  for (const rel of REQUIRED_FILES) {
    assert.equal(exists(rel), true, `${rel} must exist`)
    assert.equal(fs.statSync(path.join(root, rel)).size > 0, true, `${rel} must not be empty`)
  }
  for (const rel of TEXT_FILES) {
    const bytes = fs.readFileSync(path.join(root, rel))
    assert.notDeepEqual([...bytes.subarray(0, 3)], [...BOM], `${rel} must not start with a BOM`)
      assert.equal(bytes.toString('utf8').includes('\uFEFF'), false, `${rel} must not contain U+FEFF`)
  }
  assert.equal(TEXT_FILES.some((rel) => rel.startsWith('test/')), true)
})

test('package.json: dsh-usage 1.0.1, Sovero, MIT, contract exports, files and dsh block', () => {
  const raw = read('package.json')
  const pkg = JSON.parse(raw)
  assert.equal(pkg.name, 'dsh-usage')
  assert.equal(pkg.version, '1.0.1')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'Sovero')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.main, './index.js')
  assert.equal(pkg.icon, './icon.svg')
  assert.deepEqual(pkg.engines, { dsh: '^0.4.0-rc.1' })
  assert.deepEqual(pkg.exports, {
    '.': './index.js',
    './client': './client.js',
    './locale/*.json': './locale/*.json',
    './icon': './icon.svg',
    './package.json': './package.json',
  })
  for (const entry of ['index.js', 'client.js', 'lib', 'cordis.patch.yml', 'locale', 'docs', 'icon.svg', 'README.md', 'LICENSE']) {
    assert.equal(pkg.files.includes(entry), true, `files must include ${entry}`)
  }
  assert.equal(pkg.files.includes('test'), false, 'tests are not shipped')
  assert.equal(pkg.files.some((entry) => entry.startsWith('test')), false, 'tests are not shipped')
  assert.equal(Object.prototype.hasOwnProperty.call(pkg, 'dependencies'), false, 'no external npm dependencies')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.deepEqual(pkg.dsh.client, {
    platform: 'web',
    immediately: true,
    inject: ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-locale'],
  })
  for (const entry of pkg.files) assert.equal(exists(entry), true, `packed path ${entry} must exist`)
  for (const rel of ['test/pricing.test.mjs', 'test/store.test.mjs', 'test/host.test.mjs', 'test/structure.test.mjs', 'test/client.test.mjs']) {
    assert.equal(exists(rel), true, `${rel} must exist`)
  }
})

test('locale files: one-word titles, descriptions and a real detail document', () => {
  const ru = JSON.parse(read('locale/ru.json'))
  const en = JSON.parse(read('locale/en.json'))
  assert.equal(ru.meta.title, 'Расход')
  assert.equal(en.meta.title, 'Usage')
  for (const [name, locale, word] of [['ru', ru, 'Расход'], ['en', en, 'Usage']]) {
    assert.equal(locale.meta.title.split(/\s+/).length, 1, `${name} title must be one word`)
    assert.equal(locale.meta.title, word)
    assert.equal(typeof locale.meta.description, 'string')
    assert.equal(locale.meta.description.length > 60, true, `${name} description must be meaningful`)
    assert.equal(locale.meta.detail, 'docs/DETAIL.md')
    assert.equal(exists(locale.meta.detail), true)
    assert.equal(/<[a-z]/i.test(locale.meta.description), false, 'meta fields are plain text')
    assert.equal(/https?:\/\//.test(locale.meta.description), false, 'no external links in meta.description')
  }
  const detail = read('docs/DETAIL.md')
  assert.equal(detail.includes('DEEPSEEK_API_KEY'), true)
  assert.equal(detail.includes('dsh-usage'), true)
  const readme = read('README.md')
  assert.equal(readme.includes('не финансовая оферта'), true, 'README must call the prices a preset, not an offer')
  assert.equal(readme.includes('usdRub'), true)
  assert.equal(readme.includes('cnyRub'), true)
  assert.equal(readme.includes('DEEPSEEK_API_KEY'), true)
  assert.equal(readme.includes('dsh-usage:currency'), true)
  assert.equal(readme.includes('.dsh/dsh-usage') || readme.includes('.dsh\\dsh-usage'), true)
})

test('cordis.patch.yml inserts the dsh-usage row', () => {
  const patch = read('cordis.patch.yml')
  assert.match(patch, /^- insert:$/m)
  assert.match(patch, /^\s+- id: dsh-usage$/m)
  assert.match(patch, /^\s+name: dsh-usage$/m)
  assert.match(patch, /^\s+config: \{\}$/m)
  assert.equal((patch.match(/- id:/g) || []).length, 1)
})

test('license is MIT with the Sovero copyright', () => {
  const license = read('LICENSE')
  assert.match(license, /^MIT License/)
  assert.match(license, /Copyright \(c\) 2026 Sovero/)
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/)
})

test('icon.svg: original, small, self-contained vector without scripts or external references', () => {
  const icon = read('icon.svg')
  assert.equal(Buffer.byteLength(icon, 'utf8') <= 50 * 1024, true)
  assert.equal(Buffer.byteLength(icon, 'utf8') <= 256 * 1024, true)
  assert.match(icon, /^<svg\s/)
  assert.match(icon, /viewBox="0 0 64 64"/)
  assert.match(icon, /<rect\s+width="64"\s+height="64"\s+rx="15"/)
  assert.equal(/<script/i.test(icon), false)
  assert.equal(/<foreignObject/i.test(icon), false)
  assert.equal(/<image/i.test(icon), false)
  assert.equal(/\son[a-z]+\s*=/i.test(icon), false, 'no inline event handlers')
  assert.equal(/https?:\/\//i.test(icon.replace('http://www.w3.org/2000/svg', '')), false, 'no external URLs')
  assert.equal(/href\s*=/.test(icon), false)
  assert.equal(/<style/i.test(icon), false)
})

test('index.js: Cordis exports, contract API prefix, real event/service names, no external packages, no debug logs', () => {
  const source = read('index.js')
  assert.match(source, /export const inject = \['webServer'\]/)
  assert.match(source, /export function apply\(ctx, config = \{\}\)/)
  assert.match(source, /export function createUsageService/)
  assert.match(source, /['"]\/api\/dsh-usage['"]/)
  assert.match(source, /ctx\.on\('session\/event'/)
  assert.match(source, /ctx\.on\('llm\/stream'/)
  assert.match(source, /ctx\.effect\(\(\) => ctx\.webServer\.register\(\{/)
  assert.match(source, /kind: 'prefix'/)
  assert.match(source, /path: API_PREFIX/)
  assert.match(source, /serviceGet\('sessionQuery'\)|ctx\.get\('sessionQuery'\)/)
  assert.match(source, /sessionQuery/)
  assert.match(source, /'sessionQuery'/)
  assert.match(source, /'deepseekAuth'/)
  assert.match(source, /accepts: \['api-key'\]/)
  assert.match(source, /billing: 'api-key'/)
  assert.match(source, /consumer: 'dsh-usage'/)
  assert.match(source, /apiKeyHeaders: \['authorization'\]/)
  assert.match(source, /https:\/\/api\.deepseek\.com\/user\/balance/)
  assert.match(source, /'DEEPSEEK_API_KEY'/)
  assert.match(source, /credentials\.set|credentials\.resolve|'deepseekAuth'/)
  assert.match(source, /sessionQuery\.listSessions|query\.listSessions/)
  assert.match(source, /query\.readSession/)
  assert.equal(/console\.(log|info|debug)\(/.test(source), false, 'no console output from the Host plugin')
  // Only Node built-ins and relative modules are imported.
  const imports = [...source.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1])
  assert.deepEqual(imports.sort(), ['./lib/pricing.js', './lib/store.js'])
  assert.equal(/\bsk-[A-Za-z0-9_-]{8,}/.test(source), false, 'no literal API key material')
})

test('client.js: module loader, single react dependency, camera-style registration and slots', () => {
  const source = read('client.js')
  assert.match(source, /^\/\/ Client half of dsh-usage/)
  assert.match(source, /window\.__ModuleLoader__\.load\(\{\s*\n\s*id: 'dsh-usage',/)
  assert.match(source, /factory\(require\) \{/)
  const requires = [...source.matchAll(/\brequire\((['"])([^'"]+)\1\)/g)].map((match) => match[2])
  assert.deepEqual(requires, ['react'], 'only react comes from the DSH module table')
  assert.equal(/React\.createElement\s*<|return\s*<[A-Za-z]/.test(source), false, 'no JSX')
  assert.match(source, /const TAB_ID = 'dsh-usage'/)
  assert.match(source, /const API = '\/api\/dsh-usage'/)
  assert.match(source, /const CURRENCY_KEY = 'dsh-usage:currency'/)
  assert.match(source, /inject: \['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'\]/)

  // Slots and orders from the contract.
  assert.match(source, /slots\.inject\('sidebar\.panellist', \(\) => slots\.register\(\{\s*\n\s*name: 'sidebar\.panellist', id: TAB_ID, order: 102,/)
  assert.match(source, /slots\.inject\('main', \(\) => slots\.register\(\{ name: 'main', key: TAB_ID \}, UsageMainBridge\)\)/)
  assert.match(source, /slots\.inject\('sidebar\.right\.pane\.tab', \(\) => slots\.register\(\{\s*\n\s*name: 'sidebar\.right\.pane\.tab', key: TAB_ID,/)
  assert.match(source, /sidebarTabs\.register\(\{\s*\n\s*id: TAB_ID,\s*\n\s*kind: TAB_ID,\s*\n\s*keepMounted: true,\s*\n\s*priority: 'extension',/)
  assert.match(source, /guide: \[\{\s*\n\s*id: TAB_ID, order: 42,/)
  assert.match(source, /guide: \[\{\s*\n\s*id: TAB_ID, order: 42,[\s\S]{0,400}description: \(\) =>/)

  // MainBridge mirrors the camera: selectPanel(null), wait mounted, openTab, focus, expand.
  assert.match(source, /layout\.selectPanel\(null\)/)
  assert.match(source, /right\.openTab\(TAB_ID\)/)
  assert.match(source, /right\.focus\(tab\.tabId\)|right\.focus\?\.\(tab\.tabId\)/)
  assert.match(source, /right\.isExpanded\(\)[\s\S]{0,80}right\.toggleExpanded\(\)/)
  assert.match(source, /mountedSessionId === null|!mountedSessionId/)
  assert.match(source, /\+{2}request\.attempts < 30/)
  assert.match(source, /return \(\) => \{\s*\n\s*if \(pendingOpen === request\)/)

  // Contract UI controls and a11y.
  assert.match(source, /'aria-label': tr\(t, 'refreshBalance'\)/)
  assert.match(source, /title: tr\(t, 'refreshBalance'\)/)
  assert.match(source, /type: 'password'/)
  assert.match(source, /placeholder: tr\(t, 'keyPlaceholder'\)/)
  assert.match(source, /name: 'deepseek-api-key'/)
  assert.match(source, /tr\(t, 'keySave'\)/)
  assert.match(source, /type: 'submit', className: 'dsh-usage-btn primary'/)
  assert.match(source, /'aria-pressed': currencyMode === 'usd'/)
  assert.match(source, /'aria-pressed': currencyMode === 'rub'/)
  assert.match(source, /role: 'group', 'aria-label': tr\(t, 'currencyGroup'\)/)
  assert.match(source, /role: 'status'/)
  assert.match(source, /role: 'alert'/)
  assert.match(source, /'aria-hidden': 'true'/)
  assert.match(source, /readCurrencyMode\(\)[\s\S]{0,200}localStorage/)
  assert.match(source, /window\.localStorage\.getItem\(CURRENCY_KEY\)/)
  assert.match(source, /window\.localStorage\.setItem\(CURRENCY_KEY/)
  assert.match(source, /setInterval\(\(\) => \{ if \(mountedRef\.current\) setNow\(Date\.now\(\)\) \}, 1000\)/)
  assert.match(source, /const delay = cur\.balanceStatus === 'loading' && !cur\.syncing \? 1200 : 2000/)
  assert.match(source, /clearInterval\(id\)/)
  assert.match(source, /clearTimeout\(timer\)/)
  assert.match(source, /onChange: \(event\) => onRateChange\(field, event\.target\.value\)/)
  assert.match(source, /field: 'usdRub', label: 'rateUsd', unit: 'rateUsdUnit'/)
  assert.match(source, /field: 'cnyRub', label: 'rateCny', unit: 'rateCnyUnit'/)
  assert.match(source, /tokensNewInput/)
  assert.match(source, /tokensCache/)
  assert.match(source, /tokensOutput/)
  assert.match(source, /cacheHitAria/)
  assert.match(source, /tariffNow/)
  assert.match(source, /callsLabel/)
  assert.match(source, /priceNote/)
  for (const key of ['balanceTitle', 'refreshBalance', 'rateUsd', 'rateCny', 'tokensTotal', 'tokensNewInput', 'tokensCache', 'tokensOutput', 'tariffNow', 'cheap', 'expensive', 'currencyUsd', 'currencyRub', 'empty', 'keySave', 'keyPlaceholder', 'rateInvalid']) {
    assert.equal(source.includes(key), true, `client must use locale key ${key}`)
    assert.equal(source.includes(key + ':'), true, `RU dictionary must define ${key}`)
  }
  // RU and EN dictionaries carry the same key set.
  const ruStart = source.indexOf('const RU = {')
  const enStart = source.indexOf('const EN = {')
  const dictEnd = source.indexOf('const DICTS = { ru: RU, en: EN }')
  const keysOf = (text) => [...text.matchAll(/^\s{6}([A-Za-z0-9_]+): '[^']*',$/gm)].map((match) => match[1]).sort()
  const ruKeys = keysOf(source.slice(ruStart, enStart))
  const enKeys = keysOf(source.slice(enStart, dictEnd))
  assert.equal(ruKeys.length > 50, true)
  assert.deepEqual(enKeys, ruKeys, 'EN dictionary must cover every RU key')
  // Exact strings required by the contract.
  assert.match(source, /title: 'Расход'/)
  assert.match(source, /empty: 'Пока нет вызовов DeepSeek'/)
  assert.match(source, /priceNote: 'Цены DeepSeek API на \{date\}\. Тариф вызова фиксируется при отправке запроса \(UTC\)\.'/)
  assert.match(source, /balanceTitle: 'Общий остаток'/)
  assert.match(source, /refreshBalance: 'Обновить баланс'/)
  assert.match(source, /rateUsd: 'Курс доллара'/)
  assert.match(source, /rateCny: 'Курс юаня'/)
  assert.match(source, /tokensNewInput: 'Новые входные'/)
  assert.match(source, /tokensCache: 'Кэш'/)
  assert.match(source, /tokensOutput: 'Выходные'/)
  assert.match(source, /cheap: 'Дешёвое время'/)
  assert.match(source, /expensive: 'Дорогое время'/)
  assert.match(source, /currencyUsd: 'Валюта'/)
  assert.match(source, /currencyRub: 'Рубли'/)
  assert.match(source, /keySave: 'Сохранить ключ'/)
})

test('client.js CSS: unique dsh-usage- prefix, camera structure, tokens only, container-adaptive', () => {
  const source = read('client.js')
  const match = source.match(/const CSS = `([\s\S]*?)`\n/)
  assert.notEqual(match, null, 'CSS template literal must be found')
  const css = match[1]
  assert.equal(css.includes('${'), false, 'CSS must not interpolate JS values')
  assert.equal(css.length > 3000, true)

  // No hardcoded colours in CSS — only --dsw-alias-* / --dsw-radius-* tokens and color-mix over them.
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css), false, 'no hex colours in CSS')
  assert.equal(/\brgba?\s*\(/.test(css), false, 'no rgb()/rgba() in CSS')
  assert.equal(/\bhsla?\s*\(/.test(css), false, 'no hsl()/hsla() in CSS')
  assert.equal(/(?:^|[;{:,]\s*)(white|black|red|green|blue|gray|grey|yellow|orange|purple)(?=\s*[;},)])/m.test(css), false, 'no named colours in CSS')
  const vars = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1])
  assert.equal(vars.length > 40, true)
  assert.deepEqual(vars.filter((name) => !name.startsWith('--dsw-')), [], 'every CSS variable must be a --dsw-* token')
  assert.equal(css.includes('--dsw-alias-label-primary'), true)
  assert.equal(css.includes('--dsw-alias-label-secondary'), true)
  assert.equal(css.includes('--dsw-alias-bg-layer-1'), true)
  assert.equal(css.includes('--dsw-alias-bg-layer-2'), true)
  assert.equal(css.includes('--dsw-alias-border-l1'), true)
  assert.equal(css.includes('--dsw-alias-button-primary-fill'), true)
  assert.equal(css.includes('--dsw-alias-state-success-primary'), true)
  assert.equal(css.includes('--dsw-alias-state-warn-primary'), true)
  assert.equal(css.includes('--dsw-alias-state-error-primary'), true)
  assert.equal(css.includes('--dsw-alias-brand-primary'), true)

  // Required structural classes from the contract.
  for (const cls of ['panel', 'head', 'body']) {
    assert.match(css, new RegExp('\\.dsh-usage-' + cls + '\\{'))
  }
  assert.match(css, /\.dsh-usage-panel\{[^}]*border:1px solid var\(--dsw-alias-border-l1\)/)
  assert.match(css, /\.dsh-usage-panel\{[^}]*border-radius:var\(--dsw-radius-lg,16px\)/)
  assert.match(css, /\.dsh-usage-panel\{[^}]*background:var\(--dsw-alias-bg-layer-1\)/)
  assert.match(css, /\.dsh-usage-panel\{[^}]*overflow:hidden/)
  assert.match(css, /\.dsh-usage-panel\{[^}]*font-size:13px/)
  assert.match(css, /\.dsh-usage-panel\{[^}]*container-type:inline-size/)
  assert.match(css, /\.dsh-usage-head\{[^}]*display:flex/)
  assert.match(css, /\.dsh-usage-head\{[^}]*justify-content:space-between/)
  assert.match(css, /\.dsh-usage-head\{[^}]*padding:10px 12px 10px 14px/)
  assert.match(css, /\.dsh-usage-head\{[^}]*background:var\(--dsw-alias-bg-layer-2\)/)
  assert.match(css, /\.dsh-usage-body\{[^}]*padding:14px/)
  assert.match(css, /\.dsh-usage-body\{[^}]*display:flex/)
  assert.match(css, /\.dsh-usage-body\{[^}]*flex-direction:column/)
  assert.match(css, /\.dsh-usage-title\{[^}]*font-size:11px/)
  assert.match(css, /\.dsh-usage-title\{[^}]*text-transform:uppercase/)
  assert.match(css, /\.dsh-usage-title\{[^}]*letter-spacing:\.06em/)
  assert.match(css, /\.dsh-usage-heroMain\{[^}]*font-size:30px/)
  assert.match(css, /\.dsh-usage-btn\.primary\{[^}]*background:var\(--dsw-alias-button-primary-fill,var\(--dsw-alias-brand-primary\)\)/)
  assert.match(css, /button:focus-visible/)
  assert.match(css, /\.dsh-usage-panel input:focus-visible\{outline:2px solid var\(--dsw-alias-brand-primary\)/)
  assert.match(css, /@container \(max-width:430px\)\{/)
  assert.match(css, /@media \(prefers-reduced-motion:reduce\)/)
  // Every class selector is namespaced under our prefix; nothing from the camera leaks in.
  // A modifier such as `.dsh-usage-btn.primary` is allowed because it never
  // appears without a prefixed base class directly before it.
  assert.equal(css.includes('dsh-cam-'), false, 'no camera classes')
  const foreign = []
  for (const match of css.matchAll(/\.([a-zA-Z][a-zA-Z0-9_-]*)/g)) {
    const name = match[1]
    if (name.startsWith('dsh-usage-')) continue
    const before = css.slice(Math.max(0, match.index - 40), match.index)
    if (/\.dsh-usage-[a-z0-9-]+$/.test(before)) continue
    foreign.push(name)
  }
  assert.deepEqual([...new Set(foreign)], [], 'every standalone CSS class must use the dsh-usage- prefix')
  assert.equal(/\.dsh-usage-btn\.primary\{/.test(css), true, 'compound primary modifier follows the camera pattern')
  assert.equal(source.includes('dsh-cam-'), false, 'client must not reference camera classes')
})

test('no demo numbers or secrets in the shipped runtime code', () => {
  for (const rel of ['client.js', 'index.js', 'lib/pricing.js', 'lib/store.js']) {
    const source = read(rel)
    assert.equal(/\b580\b/.test(source), false, `${rel} must not contain the demo call count`)
    assert.equal(/110[.,]91/.test(source), false, `${rel} must not contain the demo ruble amount`)
    assert.equal(/1[.,]3363/.test(source), false, `${rel} must not contain the demo dollar amount`)
    assert.equal(/\bsk-[A-Za-z0-9_-]{8,}/.test(source), false, `${rel} must not contain literal API key material`)
    assert.equal(/console\.log\(/.test(source), false, `${rel} must not contain console.log`)
  }
  assert.equal(/console\.log\(/.test(read('client.js')), false)
})

test('lib/pricing.js is pure: no Node imports, no I/O, no time captured implicitly in stored formats', () => {
  const pricing = read('lib/pricing.js')
  const imports = [...pricing.matchAll(/^\s*import\s.+$/gm)]
  assert.deepEqual(imports, [], 'pricing.js must not import anything')
  assert.equal(/require\(|process\.|fs\.|fetch\(|console\./.test(pricing), false, 'pricing.js must be pure and side-effect free')
  assert.equal(/\bexport function (getTariff|getNextTransition|getMultiplier|aggregate|callCostUsd|parseUsageEvent|parseBalance|convertBalance|formatNumber|formatRub|formatUsd|validateRates|validateApiKey|resolvePricing|normalizeUsage|stampMultiplier|normalizeCall|callKey|pendingKey|isDeepSeekProvider)\b/.test(pricing), true)
  const store = read('lib/store.js')
  const storeImports = [...store.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]).sort()
  assert.deepEqual(storeImports, ['./pricing.js', 'node:crypto', 'node:fs', 'node:os', 'node:path'])
  assert.match(store, /DSH_USAGE_DATA_DIR/)
  assert.match(store, /\.bak/)
  assert.match(store, /renameSync\(tmp, file\)/)
})
