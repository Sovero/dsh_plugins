import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const readBuffer = (rel) => fs.readFileSync(path.join(ROOT, rel))

const REQUIRED_FILES = [
  'package.json', 'cordis.patch.yml', 'index.js', 'client.js',
  'lib/core.js', 'lib/store.js',
  'locale/ru.json', 'locale/en.json',
  'docs/DETAIL.md', 'icon.svg', 'README.md', 'LICENSE',
  'test/core.test.mjs', 'test/store.test.mjs', 'test/http.test.mjs', 'test/client.test.mjs', 'test/structure.test.mjs',
]

test('package: all required files exist and no JSON has a BOM', () => {
  for (const rel of REQUIRED_FILES) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), true, 'missing ' + rel)
  }
  for (const rel of ['package.json', 'locale/ru.json', 'locale/en.json']) {
    const buffer = readBuffer(rel)
    assert.notEqual(buffer[0], 0xef, rel + ' starts with a UTF-8 BOM')
    assert.doesNotThrow(() => JSON.parse(buffer.toString('utf8')), rel + ' must parse as JSON')
  }
})

test('package.json matches the DSH plugin contract', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.name, 'dsh-snapshots')
  assert.equal(pkg.version, '1.0.3')
  assert.equal(pkg.author, 'Sovero')
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.main, './index.js')
  assert.equal(pkg.icon, './icon.svg')
  assert.equal(pkg.engines.dsh, '^0.4.0-rc.1')
  assert.deepEqual(pkg.exports, {
    '.': './index.js',
    './client': './client.js',
    './locale/*.json': './locale/*.json',
    './icon': './icon.svg',
    './package.json': './package.json',
  })
  for (const entry of ['index.js', 'client.js', 'lib', 'cordis.patch.yml', 'locale', 'docs', 'icon.svg', 'README.md', 'LICENSE']) {
    assert.equal(pkg.files.includes(entry), true, 'files[] must include ' + entry)
  }
  assert.equal(pkg.files.some((entry) => entry.startsWith('test')), false, 'tests are not shipped')
  assert.equal(pkg.files.some((entry) => entry.startsWith('.env')), false)
  assert.equal(pkg.scripts.test, 'node --test test/*.test.mjs')
  assert.deepEqual(pkg.dsh.bundle, { patch: './cordis.patch.yml' })
  assert.deepEqual(pkg.dsh.client, {
    platform: 'web',
    immediately: true,
    inject: ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-locale'],
  })
  assert.equal(pkg.dependencies, undefined, 'no external npm dependencies')
  assert.equal(pkg.devDependencies, undefined)
})

test('cordis.patch.yml inserts the dsh-snapshots plugin', () => {
  const yml = read('cordis.patch.yml')
  assert.match(yml, /^-\s*insert:/m)
  assert.match(yml, /id:\s*dsh-snapshots\s*$/m)
  assert.match(yml, /name:\s*dsh-snapshots\s*$/m)
  assert.equal(yml.includes('\t'), false, 'YAML must not contain tabs')
})

test('locales carry the one-word title, description and detail link', () => {
  const ru = JSON.parse(read('locale/ru.json'))
  const en = JSON.parse(read('locale/en.json'))
  assert.equal(ru.meta.title, 'Снимки')
  assert.equal(en.meta.title, 'Snapshots')
  assert.equal(ru.meta.detail, 'docs/DETAIL.md')
  assert.equal(en.meta.detail, 'docs/DETAIL.md')
  assert.ok(ru.meta.description.length > 20)
  assert.ok(en.meta.description.length > 20)
})

test('icon is an original SVG under 50 KB and exported', () => {
  const svg = read('icon.svg')
  assert.equal(svg.trimStart().startsWith('<svg'), true)
  assert.match(svg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(svg, /viewBox="0 0 64 64"/)
  assert.ok(readBuffer('icon.svg').length < 50 * 1024)
  const pkg = JSON.parse(read('package.json'))
  assert.equal(pkg.exports['./icon'], './icon.svg')
})

test('LICENSE is MIT with the Sovero author', () => {
  const license = read('LICENSE')
  assert.match(license, /^MIT License/)
  assert.match(license, /Copyright \(c\) 2026 Sovero/)
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/)
})

test('client.js uses the module loader, camera-style slots and the right API prefix', () => {
  const client = read('client.js')
  assert.match(client, /window\.__ModuleLoader__\.load\(\{/)
  assert.match(client, /id:\s*'dsh-snapshots'/)
  assert.match(client, /const API = '\/api\/dsh-snapshots'/)
  assert.match(client, /require\('react'\)/)
  assert.deepEqual([...client.matchAll(/require\('([^']+)'\)/g)].map((match) => match[1]), ['react'], 'only react is required from the module table')
  for (const needle of [
    "'sidebar.panellist'", 'order: 103', "'main'", "'sidebar.right.pane.tab'", 'order: 43',
    'sidebarRightTabs', "priority: 'extension'", 'keepMounted: true',
    'role: \'switch\'', "'aria-checked'", "type: 'button'", "'aria-label'",
    "className: 'dsh-snapshots-panel'", "className: 'dsh-snapshots-head'",
    'inject: [\'slots\', \'locale\', \'sidebarRight\', \'sidebarRightTabs\']',
    'ctx.effect(() => cleanup', 'installLocale(ctx)', 'selectPanel?.(null)', 'openTab(TAB_ID)',
  ]) {
    assert.equal(client.includes(needle), true, 'client.js must contain ' + needle)
  }
  assert.equal(client.includes('dsh-cam-'), false, 'no camera CSS prefix leaks into snapshots')
  assert.equal(client.includes('console.log('), false, 'no console.log calls in the client')
})

test('client.css uses only theme tokens: no hardcoded hex/rgb/hsl colors', () => {
  const client = read('client.js')
  const start = client.indexOf('const CSS = `')
  assert.ok(start > 0)
  const end = client.indexOf('`\n', start + 'const CSS = `'.length)
  assert.ok(end > start)
  const css = client.slice(start + 'const CSS = `'.length, end)
  assert.ok(css.length > 2000)
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css), false, 'hex color found in CSS')
  assert.equal(/\brgba?\s*\(/.test(css), false, 'rgb()/rgba() found in CSS')
  assert.equal(/\bhsla?\s*\(/.test(css), false, 'hsl()/hsla() found in CSS')
  // `white-space` is a layout property, not a color: only bare color values count.
  assert.equal(/(?:^|[;{:\s])(white|black|red|green|blue|gray|grey)(?=\s*[;},])/.test(css), false, 'named color found in CSS')
  assert.ok(css.includes('var(--dsw-alias-bg-layer-1)'))
  assert.ok(css.includes('var(--dsw-alias-border-l1)'))
  assert.ok(css.includes('@container (max-width:430px)'))
  assert.ok(css.includes('.dsh-snapshots-panel'))
  assert.ok(css.includes('container-type:inline-size'))
  assert.ok(css.includes('max-height:240px'))
  assert.ok(css.includes('overflow:auto'))
})

test('client copy matches the required wording of section 5.3', () => {
  const client = read('client.js')
  for (const text of [
    'Сделать снимок', 'Прогнать тесты', 'Авто-снимок перед каждым ходом агента',
    'Снимки не засоряют git log и не трогают .env / node_modules.',
    'ТЕСТЫ ПРОЕКТА', 'Например: npm test или pytest', 'Сохранить',
    'СНИМКИ ДЛЯ ОТКАТА', 'Очистить снимки', 'Точно очистить?',
    'Авто перед ходом агента', 'Вручную', 'Перед откатом', 'Подтвердить откат', 'Откатить',
    'Снимков пока нет. Сделайте первый снимок перед изменениями.',
    'Кол-во изменённых файлов после последнего снимка: {n}',
    'без обычных коммитов', 'без git · снимки отдельно',
  ]) {
    assert.equal(client.includes(text), true, 'client copy missing: ' + text)
  }
})

test('host code registers the HTTP prefix and both agent hooks without shell interpolation', () => {
  const index = read('index.js')
  const store = read('lib/store.js')
  const core = read('lib/core.js')
  assert.match(core, /export const API_PREFIX = '\/api\/dsh-snapshots'/)
  assert.match(index, /export const inject = \['webServer'\]/)
  assert.match(index, /export function apply\(ctx, config = \{\}\)/)
  assert.match(index, /ctx\.webServer\.register\(\{ kind: 'prefix', path: API_PREFIX, handler \}\)/)
  assert.match(index, /ctx\.on\('agent\/inbox\/claimed'/)
  assert.match(index, /ctx\.on\('agent\/pre-step'/)
  assert.match(index, /return next\(\)/)
  assert.match(index, /ctx\.effect\(\(\) => \{/)
  for (const route of ["'/state'", "'/snapshot'", "'/rollback'", "'/auto'", "'/test-command'", "'/test-run'", "'/clear'"]) {
    assert.equal(index.includes(route), true, 'route missing ' + route)
  }
  assert.equal(index.includes('execSync'), false)
  assert.equal(index.includes('exec('), false)
  assert.equal(index.includes('shell: true'), false)
  assert.equal(store.includes('execSync'), false)
  assert.equal(store.includes('shell: true'), false)
  assert.equal(/eval\s*\(/.test(index + store + core), false)
  assert.match(store, /ctx\.on|createAutoSnapshotScheduler/)
  assert.match(store, /hash-object', '-w', '--no-filters', '--stdin-paths'/)
  assert.match(store, /update-index', '--add', '-z', '--index-info'/)
  assert.match(store, /commit-tree/)
  assert.match(store, /diff-tree', '--no-renames', '-r', '--name-only', '-z'/)
  assert.match(store, /ls-tree', '-r', '-z'/)
  assert.match(store, /cat-file', '--batch'/)
  assert.match(store, /taskkill/)
})

test('docs exist and describe storage, rollback, auto snapshot and tests', () => {
  const detail = read('docs/DETAIL.md')
  const readme = read('README.md')
  for (const doc of [detail, readme]) {
    assert.ok(doc.length > 500)
    for (const needle of ['~/.dsh/dsh-snapshots', '/api/dsh-snapshots', 'agent/inbox/claimed', 'agent/pre-step', 'rollback', 'npm test']) {
      assert.equal(doc.includes(needle), true, needle)
    }
  }
  assert.match(detail, /dsh-snapshots/)
})

test('no test writes outside its own temporary sandbox (static safety check)', () => {
  // The tests must never address the real profile directory.
  for (const rel of ['test/core.test.mjs', 'test/store.test.mjs', 'test/http.test.mjs', 'test/client.test.mjs']) {
    const source = read(rel)
    assert.equal(source.includes('homedir()'), false, rel + ' must not use the real home directory')
  }
})
