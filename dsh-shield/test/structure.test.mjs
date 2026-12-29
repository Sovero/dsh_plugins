import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as core from '../lib/core.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

test('manifest: identity, exports, files, DSH metadata and scripts', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'package.json'))
  assert.notDeepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'package.json must not have a BOM')
  const pkg = JSON.parse(raw.toString('utf8'))
  assert.equal(pkg.name, 'dsh-shield')
  assert.equal(pkg.version, '1.1.0')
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
  for (const file of ['index.js', 'client.js', 'lib', 'cordis.patch.yml', 'locale', 'docs', 'icon.svg', 'README.md', 'LICENSE']) {
    assert.ok(pkg.files.includes(file), `files should include ${file}`)
    assert.equal(exists(file), true, `${file} should exist`)
  }
  assert.equal(pkg.files.includes('test'), false)
  assert.equal(pkg.dependencies, undefined)
  assert.equal(pkg.devDependencies, undefined)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.dsh.client.immediately, true)
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-slots'))
  assert.ok(pkg.dsh.client.inject.includes('@deepseek-ai/dsh-client-locale'))
  assert.match(pkg.scripts.test, /node --test/)
})

test('cordis patch, locale metadata, docs, license and SVG icon are present', () => {
  const patch = read('cordis.patch.yml')
  assert.match(patch, /^- insert:/m)
  assert.match(patch, /- id: dsh-shield/)
  assert.match(patch, /name: dsh-shield/)

  for (const [lang, title] of [['ru', 'Щит'], ['en', 'Shield']]) {
    const raw = fs.readFileSync(path.join(ROOT, 'locale', `${lang}.json`))
    assert.notDeepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], `${lang}.json must not have a BOM`)
    const parsed = JSON.parse(raw.toString('utf8'))
    assert.equal(parsed.meta.title, title)
    assert.equal(typeof parsed.meta.description, 'string')
    assert.ok(parsed.meta.description.length > 30)
    assert.equal(parsed.meta.detail, 'docs/DETAIL.md')
  }
  assert.equal(exists('docs/DETAIL.md'), true)
  const detail = read('docs/DETAIL.md')
  assert.match(detail, /dsh-shield|Щит/)
  assert.match(detail, /API|api/)
  const readme = read('README.md')
  assert.match(readme, /dsh-shield/)
  assert.match(readme, /1\.1\.0/)
  assert.match(readme, /Sovero/)
  assert.match(readme, /MIT/)
  assert.match(readme, /node --test/)
  const license = read('LICENSE')
  assert.match(license, /^MIT License/)
  assert.match(license, /Sovero/)
  assert.match(license, /THE SOFTWARE IS PROVIDED "AS IS"/)

  const iconRaw = fs.readFileSync(path.join(ROOT, 'icon.svg'))
  assert.ok(iconRaw.length <= 50 * 1024, 'icon should be <= 50 KB')
  const icon = iconRaw.toString('utf8')
  assert.match(icon, /^<svg\b/)
  assert.match(icon, /viewBox="0 0 36 36"/)
  assert.match(icon, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.equal(/<script|onload=|xlink:href|<image/i.test(icon), false)
})

test('core exports the required pure functions and host modules import cleanly', async () => {
  for (const name of [
    'evaluateToolCall', 'maskSecrets', 'normalizeConfig', 'normalizeWhitelist', 'parseWhitelist',
    'validateConfigPatch', 'isWhitelisted', 'classifySecretPath', 'isSecretPath', 'processPostExecute',
    'createPostExecuteHandler', 'createGuard', 'formatGuardDenial', 'createLogEntry', 'blockLogEntry',
    'maskLogEntry', 'DEFAULT_CONFIG', 'VERSION',
  ]) {
    assert.ok(name in core, `core export ${name}`)
  }
  assert.equal(core.VERSION, '1.1.0')
  assert.deepEqual(Object.keys(core.DEFAULT_CONFIG).sort(), [
    'blockDangerous', 'blockOutside', 'blockSecrets', 'enabled', 'maskOutput', 'whitelist',
  ])
  const host = await import('../index.js')
  assert.equal(typeof host.apply, 'function')
  assert.equal(host.API_PREFIX, '/api/dsh-shield')
  assert.equal(host.VERSION, '1.1.0')
  assert.ok(host.inject.includes('webServer'))
  assert.ok(host.inject.includes('tools'))
  const indexSource = read('index.js')
  assert.match(indexSource, /tools\.guard\(/)
  assert.match(indexSource, /tools\/post-execute/)
  assert.match(indexSource, /createGuard\(/)
  assert.match(indexSource, /createPostExecuteHandler\(/)
  assert.match(indexSource, /ctx\.effect|safeCtx\.effect/)
  assert.equal(/console\.log\(/.test(indexSource), false)
  assert.equal(read('lib/core.js').includes('console.log('), false)
})

test('client is a plain-module React tab with the camera-style registration and required controls', () => {
  const client = read('client.js')
  assert.match(client, /^\/\//)
  assert.match(client, /window\.__ModuleLoader__\.load\(\{/)
  assert.match(client, /id: 'dsh-shield'/)
  assert.match(client, /factory\(require\)/)
  assert.match(client, /const React = require\('react'\)/)
  assert.equal((client.match(/require\(/g) || []).length, 1, 'only React may be required')
  assert.equal(/^\s*import\s/m.test(client), false, 'client must not use ESM imports')
  assert.equal(/\bclass\s+[A-Z]/.test(client), false)

  assert.match(client, /sidebar\.panellist/)
  assert.match(client, /id: TAB_ID, order: 104/)
  assert.match(client, /sidebar\.right\.pane\.tab/)
  assert.match(client, /sidebarTabs\.register\(\{/)
  assert.match(client, /id: TAB_ID,\s*\n\s*kind: TAB_ID/)
  assert.match(client, /keepMounted: true/)
  assert.match(client, /priority: 'extension'/)
  assert.match(client, /order: 44/)
  assert.match(client, /layout\?\.selectPanel\?\.\(null\)/)
  assert.match(client, /right\.openTab\(TAB_ID\)/)
  assert.match(client, /right\.focus\?\.\(tab\.tabId\)/)
  assert.match(client, /right\.isExpanded/)
  assert.match(client, /toggleExpanded/)
  assert.match(client, /inject: \['slots', 'locale', 'sidebarRight', 'sidebarRightTabs'\]/)
  assert.match(client, /ctx\.effect\(\(\) => cleanup/)
  assert.match(client, /locale\.register\(NS, id, DICTS\[id\]\)/)
  assert.match(client, /clearTimeout\(timer\)/)
  assert.match(client, /setTimeout\(tick, POLL_MS\)/)
  assert.match(client, /const POLL_MS = 3500/)

  // API use and no cache.
  assert.match(client, /const API = '\/api\/dsh-shield'/)
  assert.match(client, /fetch\(API \+ path, init\)/)
  assert.match(client, /cache: 'no-store'/)
  assert.match(client, /headers\['content-type'\] = 'application\/json'/)
  assert.match(client, /api\('\/state'\)/)
  assert.match(client, /api\('\/config', \{ \[key\]: value \}\)/)
  assert.match(client, /api\('\/config', \{ whitelist: list \}\)/)
  assert.match(client, /api\('\/log\/clear', \{\}\)/)

  // Visual and content requirements.
  for (const marker of [
    '.dsh-shield-panel', '.dsh-shield-head', '.dsh-shield-body', '--dsw-alias-border-l1',
    '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2', '--dsw-alias-bg-base', 'border-radius:14px',
    'container-type:inline-size', '@container (max-width:430px)', 'var(--dsw-alias-button-primary-fill',
    'var(--dsw-alias-state-success-primary)', 'var(--dsw-alias-state-error-primary)',
  ]) assert.ok(client.includes(marker), `CSS/UI marker ${marker}`)
  for (const marker of [
    'ПРАВИЛА ЗАЩИТЫ', 'ИСКЛЮЧЕНИЯ (БЕЛЫЙ СПИСОК)', 'ЖУРНАЛ ПЕРЕХВАТОВ',
    'Активен', 'Выключен', 'Сохранить', 'Обновить',
    'Не выпускать за пределы папки проекта',
    'Блокировать секретные файлы (.env, ключи, SSH)',
    'Блокировать опасные команды',
    'Скрывать API-ключи и токены в выводе',
    'Пока чисто — ни одной попытки утечки или выхода за пределы папки.',
    "'v' + VERSION", "role: 'switch'", "'aria-checked'", "type: 'button'", "aria-hidden': 'true'",
  ]) assert.ok(client.includes(marker), `UI marker ${marker}`)

  // CSS must use theme tokens rather than hardcoded colors.
  const cssMatch = /const CSS = `([\s\S]*?)`\n/.exec(client)
  assert.ok(cssMatch, 'CSS template found')
  const css = cssMatch[1]
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css), false, 'CSS must not contain hex colors')
  assert.equal(/\brgba?\(/.test(css), false, 'CSS must not contain rgb()/rgba() colors')
  assert.equal(/\bhsla?\(/.test(css), false, 'CSS must not contain hsl()/hsla() colors')
  const customProps = [...css.matchAll(/--[a-z0-9-]+/g)].map((m) => m[0])
  for (const prop of customProps) {
    assert.ok(prop.startsWith('--dsw-alias-') || prop.startsWith('--dsw-radius-'), `unexpected CSS variable ${prop}`)
  }
})

test('JSON files parse, source files have no BOM and no accidental secret logging', () => {
  for (const rel of ['package.json', 'locale/ru.json', 'locale/en.json']) {
    const raw = fs.readFileSync(path.join(ROOT, rel))
    assert.notDeepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], `${rel} must not have a BOM`)
    assert.doesNotThrow(() => JSON.parse(raw.toString('utf8')))
  }
  for (const rel of ['index.js', 'client.js', 'lib/core.js', 'lib/store.js', 'cordis.patch.yml', 'docs/DETAIL.md', 'README.md', 'LICENSE', 'icon.svg']) {
    const raw = fs.readFileSync(path.join(ROOT, rel))
    assert.notDeepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], `${rel} must not have a BOM`)
  }
  const client = read('client.js')
  assert.equal(/console\.log\(/.test(client), false)
  assert.equal(/process\.env|\.credentials|api[_-]?key\s*[:=]\s*['"][A-Za-z0-9]/i.test(client), false)
})
