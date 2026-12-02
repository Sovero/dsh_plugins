// Structural checks for dsh_devbench before it is installed.
// usage: node tools/selfcheck.mjs
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const read = (relative) => readFileSync(join(root, relative), 'utf8')
const pkg = JSON.parse(read('package.json'))
const host = read('index.js')
const patch = read('cordis.patch.yml')
const util = read('lib/util.js')
const check = read('lib/check.js')
const reload = read('lib/reload.js')
const publish = read('lib/publish.js')
const shot = read('lib/shot.js')

const checks = []
/** @param {string} name @param {() => void} fn */
function it(name, fn) {
  try {
    fn()
    checks.push({ name, ok: true })
    console.log(`ok - ${name}`)
  } catch (error) {
    checks.push({ name, ok: false })
    console.error(`not ok - ${name}`)
    console.error(error)
  }
}

it('package is a host-only bundle of the workshop', () => {
  assert.equal(pkg.name, 'dsh_devbench')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.private, true)
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client, undefined, 'no Client half: the stand is driven from the conversation')
  assert.ok(Array.isArray(pkg.files) && pkg.files.includes('lib'))
})

it('bundle patch inserts one row with the package name', () => {
  assert.match(patch, /id: devbench/u)
  assert.match(patch, /name: dsh_devbench/u)
  assert.equal((patch.match(/name: dsh_devbench/gu) ?? []).length, 1)
})

it('host registers exactly four tools', () => {
  for (const tool of ['dev_check', 'dev_reload', 'dev_publish', 'dev_shot']) {
    assert.match(host, new RegExp(`name: '${tool}'`, 'u'))
  }
  assert.equal((host.match(/ctx\.tools\.register/gu) ?? []).length, 1, 'one registration loop, not four copies')
  assert.match(host, /export const inject = \['tools'\]/u)
  assert.match(host, /ctx\.effect\(/u)
})

it('tools never shell out through PowerShell', () => {
  for (const [file, source] of [['index.js', host], ['lib/util.js', util], ['lib/check.js', check], ['lib/reload.js', reload], ['lib/publish.js', publish], ['lib/shot.js', shot]]) {
    assert.doesNotMatch(source, /powershell|Select-String|Get-Content|Get-ChildItem/u, `${file} must not depend on PowerShell`)
  }
  assert.match(util, /spawn\(/u)
})

it('version bumps keep the file bytes', () => {
  assert.match(util, /export function bumpVersion/u)
  assert.match(util, /replace\(match\[0\]/u)
  assert.match(util, /charCodeAt\(0\) === 0xfeff/u, 'BOM is stripped on write')
})

it('reload drives pluginManager and never leaves the row off', () => {
  assert.match(reload, /setBundleEnabled\(bundle, false\)/u)
  assert.match(reload, /setBundleEnabled\(bundle, true\)/u)
  assert.equal((reload.match(/setBundleEnabled\(bundle, true\)/gu) ?? []).length, 2, 'the failure path re-enables the row')
  assert.match(reload, /warnings/u)
  assert.match(reload, /error/u)
})

it('publish uses a mirror clone, a message file and ls-remote proof', () => {
  assert.match(publish, /mirrorFolder/u)
  assert.match(publish, /commit', '-F', messageFile/u)
  assert.match(publish, /force-with-lease=/u)
  assert.match(publish, /ls-remote/u)
  assert.match(publish, /scratchDir\('mirror'/u)
})

it('shot mints the browser session cookie and kills its own chrome', () => {
  assert.match(shot, /client-connection\\\/browser-session/u)
  assert.match(shot, /createHmac\('sha256'/u)
  assert.match(shot, /headless=new/u)
  assert.match(shot, /taskkill/u)
  assert.match(shot, /rmSync\(profile/u)
})

it('runtime resources exist', () => {
  for (const file of ['index.js', 'lib/util.js', 'lib/check.js', 'lib/reload.js', 'lib/publish.js', 'lib/shot.js', 'cordis.patch.yml', 'README.md', 'LICENSE', 'NOTICE']) {
    assert.ok(existsSync(join(root, file)), `missing ${file}`)
  }
})

const failed = checks.filter((entry) => !entry.ok)
if (failed.length > 0) {
  console.error(`\n${failed.length} check(s) failed`)
  process.exit(1)
}
console.log(`\nAll ${checks.length} checks passed`)
