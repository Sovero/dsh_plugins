import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { ROOT, readText } from './helpers.mjs'

const raw = (rel) => readFileSync(path.join(ROOT, rel))
const json = (rel) => JSON.parse(readText(rel))
const pkg = json('package.json')
const clientSource = readText('client.js')
const cssMatch = clientSource.match(/const CSS = `([\s\S]*?)`\n/)
const css = cssMatch ? cssMatch[1] : ''

test('required package files exist and contain no BOM', () => {
  const required = [
    'package.json', 'cordis.patch.yml', 'index.js', 'client.js', 'lib/tariff.js',
    'locale/ru.json', 'locale/en.json', 'docs/DETAIL.md', 'icon.svg', 'README.md', 'LICENSE',
    'test/tariff.test.mjs', 'test/client-parity.test.mjs', 'test/client-wiring.test.mjs',
    'test/client-render.test.mjs', 'test/package.test.mjs',
  ]
  for (const rel of required) {
    const abs = path.join(ROOT, rel)
    assert.equal(existsSync(abs), true, 'missing file ' + rel)
    assert.equal(statSync(abs).isFile(), true, 'not a file ' + rel)
  }
  const textFiles = required.filter((rel) => !rel.endsWith('.json') || true)
  for (const rel of required) {
    const bytes = raw(rel)
    assert.equal(bytes.length > 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf, false, 'BOM in ' + rel)
    assert.equal(bytes.includes(0), false, 'NUL byte in ' + rel)
    // Valid UTF-8: decoding and re-encoding round-trips.
    assert.equal(Buffer.from(bytes.toString('utf8'), 'utf8').equals(bytes), true, 'not valid UTF-8: ' + rel)
  }
  assert.equal(css.length > 1000, true, 'CSS block found in client.js')
})

test('package.json matches the workshop contract', () => {
  assert.equal(pkg.name, 'dsh-tariff')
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
  assert.deepEqual(pkg.files, ['index.js', 'client.js', 'lib', 'cordis.patch.yml', 'locale', 'docs', 'icon.svg', 'README.md', 'LICENSE'])
  assert.equal(pkg.files.includes('test'), false, 'tests are not shipped')
  assert.equal(pkg.files.some((entry) => entry.startsWith('test')), false, 'tests are not shipped')
  assert.deepEqual(pkg.dsh, {
    bundle: { patch: './cordis.patch.yml' },
    client: {
      platform: 'web',
      immediately: true,
      inject: ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-locale'],
    },
  })
  assert.equal(typeof pkg.description, 'string')
  assert.ok(pkg.description.length > 20)
  assert.ok(pkg.scripts && pkg.scripts.test && pkg.scripts.check)
  assert.equal(Array.isArray(pkg.dependencies), false)
  assert.equal(pkg.dependencies, undefined, 'no external npm dependencies')
  assert.equal(pkg.peerDependencies, undefined)
  // Every "files" entry exists and every exports target resolves inside the package.
  for (const entry of pkg.files) assert.equal(existsSync(path.join(ROOT, entry)), true, 'files entry exists: ' + entry)
  for (const value of Object.values(pkg.exports)) {
    if (value.includes('*')) {
      const dir = value.slice(0, value.indexOf('*'))
      assert.equal(existsSync(path.join(ROOT, dir)), true, 'exports directory exists: ' + dir)
    } else {
      assert.equal(existsSync(path.join(ROOT, value)), true, 'exports target exists: ' + value)
    }
  }
})

test('cordis.patch.yml inserts dsh-tariff', () => {
  const patch = readText('cordis.patch.yml')
  assert.match(patch, /^# DSH bundle patch/m)
  assert.match(patch, /^- insert:\s*$/m)
  assert.match(patch, /^\s+- id: dsh-tariff\s*$/m)
  assert.match(patch, /^\s+name: dsh-tariff\s*$/m)
  assert.doesNotMatch(patch, /^\s+config:/m)
  assert.equal((patch.match(/- insert:/g) || []).length, 1)
})

test('index.js is a minimal host entry: only an empty apply()', () => {
  const source = readText('index.js')
  assert.match(source, /export function apply\(\) \{\}/)
  assert.doesNotMatch(source, /\bimport\b/)
  assert.doesNotMatch(source, /\brequire\(/)
  assert.doesNotMatch(source, /\bexport\s+(default|const|class)\b/)
  const code = source.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').trim()
  assert.equal(code, 'export function apply() {}', 'no executable code beyond the empty apply')
})

test('client.js is plain browser JavaScript with the required DSH wiring', () => {
  assert.match(clientSource, /^\/\/[^\n]*\n(?:[^\n]*\n)*?window\.__ModuleLoader__\.load\(\{/)
  assert.match(clientSource, /window\.__ModuleLoader__\.load\(\{\s*\n\s*id: 'dsh-tariff',/)
  assert.match(clientSource, /factory\(require\) \{/)
  assert.match(clientSource, /const React = require\('react'\)/)
  assert.match(clientSource, /const h = React\.createElement/)
  assert.match(clientSource, /const NS = 'dsh-tariff'/)
  assert.match(clientSource, /const TAB_ID = 'dsh-tariff'/)
  assert.match(clientSource, /const VERSION = '1\.0\.1'/)
  // Only react is required; no imports or exports (no build step).
  const requires = [...clientSource.matchAll(/\brequire\(([^)]*)\)/g)].map((m) => m[1].trim())
  assert.deepEqual(requires, ["'react'"])
  assert.doesNotMatch(clientSource, /^\s*import\s/m)
  assert.doesNotMatch(clientSource, /^\s*export\s/m)
  // No JSX in a plain script.
  assert.doesNotMatch(clientSource, /<[A-Z][A-Za-z0-9]*\s*\/?>/)
  assert.doesNotMatch(clientSource, /return\s+\(?\s*</)

  // Required registration points.
  assert.match(clientSource, /inject: \['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'\]/)
  assert.match(clientSource, /\{ name: 'main', key: TAB_ID \}/)
  assert.match(clientSource, /slots\.inject\('sidebar\.panellist'/)
  assert.match(clientSource, /slots\.inject\('sidebar\.right\.pane\.tab'/)
  assert.match(clientSource, /name: 'sidebar\.panellist', id: TAB_ID, order: 101/)
  assert.match(clientSource, /name: 'sidebar\.right\.pane\.tab', key: TAB_ID/)
  assert.match(clientSource, /inject: \(sessionId\) => \(\{ sessionId \}\)/)
  assert.match(clientSource, /ctx\.effect\(\(\) => cleanup, 'dsh-tariff: client UI'\)/)
  assert.match(clientSource, /ctxGet = null/)
  assert.match(clientSource, /clearTimeout\(/)
  assert.match(clientSource, /clearInterval\(/)
  // One wall-clock timer, aligned to the second boundary, cleared on unmount.
  assert.match(clientSource, /timeout = setTimeout\(\(\) => \{\s*\n\s*tick\(\)\s*\n\s*interval = setInterval\(tick, 1000\)/)
  assert.match(clientSource, /Math\.max\(0, 1000 - \(Date\.now\(\) % 1000\)\)/)
  assert.match(clientSource, /clearTimeout\(timeout\)/)
  assert.match(clientSource, /if \(interval !== null\) clearInterval\(interval\)/)
  assert.equal((clientSource.match(/setInterval\(/g) || []).length, 1, 'the only interval is the clock tick')
  // No DOM access outside the component, no network, no secrets.
  assert.doesNotMatch(clientSource, /\bdocument\./)
  assert.doesNotMatch(clientSource, /\bquerySelector\b|\bgetElementById\b|\binnerHTML\b|\bappendChild\b/)
  assert.doesNotMatch(clientSource, /\bfetch\(|\bXMLHttpRequest\b|\bWebSocket\b|\bsendBeacon\b/)
  assert.doesNotMatch(clientSource, /\bsecret\b|\bpassword\b|\bapi[_-]?key\b|\bbearer\b/i)
  assert.doesNotMatch(clientSource, /console\.log\(/)
})

test('client.js registers the native tab, guide entry and sidebar item with the agreed ids and orders', () => {
  assert.match(clientSource, /id: TAB_ID,\s*\n\s*kind: TAB_ID,\s*\n\s*keepMounted: true,\s*\n\s*priority: 'extension',/)
  assert.match(clientSource, /title: \(\) => labelText\('title'\),/)
  assert.match(clientSource, /guide: \[\{ id: TAB_ID, order: 41, title: \(\) => labelText\('title'\), description: \(\) => labelText\('guide'\) \}\]/)
  assert.match(clientSource, /label: \(\) => labelText\('trigger'\),/)
  assert.match(clientSource, /locale: NS,/)
  // Package metadata puts the sidebar item after the camera item (100) and before usage (102).
  assert.match(clientSource, /order: 101/)
  // The main bridge follows the camera flow: restore conversation, wait for mount, open, focus, expand.
  assert.match(clientSource, /selectPanel\(null\)/)
  assert.match(clientSource, /right\.mounted/)
  assert.match(clientSource, /right\.openTab\(TAB_ID\)/)
  assert.match(clientSource, /right\.focus\(tab\.tabId\)/)
  assert.match(clientSource, /right\.isExpanded\(\)/)
  assert.match(clientSource, /right\.toggleExpanded\(\)/)
})

test('CSS uses only dsh-tariff- classes, theme tokens and the camera-like layout', () => {
  assert.match(css, /\.dsh-tariff-panel\{[^}]*border:1px solid var\(--dsw-alias-border-l1\)/)
  assert.match(css, /\.dsh-tariff-panel\{[^}]*border-radius:var\(--dsw-radius-lg,16px\)/)
  assert.match(css, /\.dsh-tariff-panel\{[^}]*background:var\(--dsw-alias-bg-layer-1\)/)
  assert.match(css, /\.dsh-tariff-panel\{[^}]*font-size:13px/)
  assert.match(css, /\.dsh-tariff-panel\{[^}]*overflow:hidden/)
  assert.match(css, /\.dsh-tariff-panel\{[^}]*container-type:inline-size/)
  assert.match(css, /\.dsh-tariff-head\{[^}]*justify-content:space-between/)
  assert.match(css, /\.dsh-tariff-head\{[^}]*padding:10px 12px 10px 14px/)
  assert.match(css, /\.dsh-tariff-head\{[^}]*border-bottom:1px solid var\(--dsw-alias-border-l1\)/)
  assert.match(css, /\.dsh-tariff-head\{[^}]*background:var\(--dsw-alias-bg-layer-2\)/)
  assert.match(css, /\.dsh-tariff-body\{[^}]*padding:14px/)
  assert.match(css, /\.dsh-tariff-body\{[^}]*flex-direction:column/)
  assert.match(css, /\.dsh-tariff-body\{[^}]*gap:12px/)
  assert.match(css, /\.dsh-tariff-sectionTitle\{[^}]*font-size:11px/)
  assert.match(css, /\.dsh-tariff-sectionTitle\{[^}]*letter-spacing:\.06em/)
  assert.match(css, /\.dsh-tariff-sectionTitle\{[^}]*color:var\(--dsw-alias-label-secondary\)/)
  assert.match(css, /\.dsh-tariff-segBtn\[aria-pressed="true"\]\{[^}]*background:var\(--dsw-alias-button-primary-fill,var\(--dsw-alias-brand-primary\)\)/)
  assert.match(css, /\.dsh-tariff-segBtn\[aria-pressed="true"\]\{[^}]*color:var\(--dsw-alias-label-primary-foreground,var\(--dsw-alias-bg-base\)\)/)
  assert.match(css, /\.dsh-tariff-panel button:focus-visible\{outline:2px solid var\(--dsw-alias-brand-primary\)/)
  assert.match(css, /@container \(max-width:430px\)\{/)
  // Every class selector in the stylesheet uses the plugin prefix.
  const classes = [...css.matchAll(/\.([A-Za-z][A-Za-z0-9_-]*)/g)].map((m) => m[1])
  assert.ok(classes.length > 30)
  for (const name of classes) assert.match(name, /^dsh-tariff-/, 'unprefixed CSS class .' + name)
  // Every class used from the components is defined in the stylesheet (icons excluded).
  const styleClasses = new Set(classes)
  const used = new Set()
  for (const match of clientSource.matchAll(/className: '([^']+)'/g)) {
    for (const name of match[1].split(/\s+/)) used.add(name)
  }
  for (const name of used) assert.equal(styleClasses.has(name), true, 'used class is styled: ' + name)
  // Theme tokens only: no hex, rgb/hsl functions or named colors in CSS.
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/)
  assert.doesNotMatch(css, /\brgba?\(/)
  assert.doesNotMatch(css, /\bhsla?\(/)
  const declarations = css.replace(/var\(--[a-z0-9-]+\)/g, '').replace(/--[a-z0-9-]+/g, '')
  assert.doesNotMatch(declarations, /:\s*(white|black|red|green|blue|gray|grey|yellow|orange|purple|pink)\b/i)
  assert.doesNotMatch(css, /@import\b|url\(/)
  // No fixed widths that could break the right pane.
  assert.doesNotMatch(css, /(?<![\w-])min-width:\s*\d{3,}px/)
  assert.doesNotMatch(css, /(?<![\w-])width:\s*\d{3,}px/)
})

test('locale metadata files are valid JSON with the required titles and detail reference', () => {
  const ru = json('locale/ru.json')
  const en = json('locale/en.json')
  assert.equal(ru.meta.title, 'Тариф')
  assert.equal(en.meta.title, 'Tariff')
  assert.equal(ru.meta.detail, 'docs/DETAIL.md')
  assert.equal(en.meta.detail, 'docs/DETAIL.md')
  assert.equal(existsSync(path.join(ROOT, ru.meta.detail)), true)
  for (const [name, loc] of [['ru', ru], ['en', en]]) {
    assert.deepEqual(Object.keys(loc), ['meta'], name + ' has only meta')
    assert.deepEqual(Object.keys(loc.meta).sort(), ['description', 'detail', 'title'], name + ' meta keys')
    assert.ok(loc.meta.description.length > 100, name + ' description is substantial')
    assert.match(loc.meta.description, /UTC/)
    assert.match(loc.meta.description, /×0\.5/)
    assert.match(loc.meta.description, /×2/)
  }
  assert.match(ru.meta.description, /Пн–Пт/)
  assert.match(ru.meta.description, /Местное, МСК, UTC/)
  assert.match(en.meta.description, /Monday–Friday/)
})

test('icon.svg is a small original non-scripted SVG with accessible role', () => {
  const svg = readText('icon.svg')
  assert.ok(raw('icon.svg').length <= 50 * 1024, 'icon is at most 50 KB')
  assert.match(svg, /^<svg width="36" height="36" viewBox="0 0 36 36" fill="none" xmlns="http:\/\/www\.w3\.org\/2000\/svg" role="img" aria-label="Тариф">/)
  assert.match(svg, /<\/svg>\s*$/)
  assert.match(svg, /<defs>[\s\S]*<\/defs>/)
  assert.match(svg, /linearGradient/)
  assert.doesNotMatch(svg, /<script/i)
  assert.doesNotMatch(svg, /\son[a-z]+\s*=/i)
  assert.doesNotMatch(svg, /\b(href|src)\s*=/i)
  assert.doesNotMatch(svg, /javascript:/i)
  assert.doesNotMatch(svg, /<image\b|<foreignObject\b/i)
  // Every <path> and <circle> is closed or self-closed; tags balance.
  const opened = (svg.match(/<(?!\/)[a-zA-Z][^>]*>/g) || []).filter((tag) => !tag.endsWith('/>'))
  const closed = svg.match(/<\/[a-zA-Z][^>]*>/g) || []
  assert.equal(opened.length, closed.length, 'all non-self-closing tags are closed')
})

test('LICENSE is MIT by Sovero', () => {
  const license = readText('LICENSE')
  assert.match(license, /^MIT License\n\nCopyright \(c\) 2026 Sovero\n/)
  assert.match(license, /Permission is hereby granted, free of charge/)
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/)
})

test('README and DETAIL document the schedule, storage keys and limitations', () => {
  const readme = readText('README.md')
  const detail = readText('docs/DETAIL.md')
  for (const needle of ['dsh-tariff', 'Тариф', '1.0.1', 'Sovero', 'MIT', '01:00–04:00', '06:00–10:00', '×0.5', '×2', '04:00–07:00', '09:00–13:00', '62:37:14', 'dsh-tariff:timezone', 'dsh-tariff:mode', 'node --test', 'Местное', 'МСК', 'Авто', 'Дорогое', 'Дешёвое', 'sidebar.panellist', 'order: 101', 'order: 41', 'client-parity.test.mjs']) {
    assert.equal(readme.includes(needle), true, 'README mentions ' + needle)
  }
  for (const needle of ['Тариф', 'UTC', '01:00–04:00', '06:00–10:00', '04:00–07:00', '09:00–13:00', '62:37:14', 'Местное', 'МСК', '«Авто»', '«Дорогое»', '«Дешёвое»', 'Ручной предпросмотр', 'dsh-tariff:timezone', 'dsh-tariff:mode', 'Ограничения']) {
    assert.equal(detail.includes(needle), true, 'DETAIL mentions ' + needle)
  }
  assert.match(readme, /не влияет|не меняет/i)
  assert.match(readme, /Живая проверка|живая проверка/)
})

test('the shipped file set contains no test helpers and no unexpected top-level payloads', () => {
  const top = readdirSync(ROOT).sort()
  assert.deepEqual(top, ['LICENSE', 'README.md', 'client.js', 'cordis.patch.yml', 'docs', 'icon.svg', 'index.js', 'lib', 'locale', 'package.json', 'test'])
  assert.deepEqual(readdirSync(path.join(ROOT, 'lib')), ['tariff.js'])
  assert.deepEqual(readdirSync(path.join(ROOT, 'locale')).sort(), ['en.json', 'ru.json'])
  assert.deepEqual(readdirSync(path.join(ROOT, 'docs')), ['DETAIL.md'])
  assert.equal(existsSync(path.join(ROOT, 'node_modules')), false, 'no node_modules in the package')
})
