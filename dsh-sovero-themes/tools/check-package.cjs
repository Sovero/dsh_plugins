// Package gate: the manifest must be plain UTF-8 JSON with no byte-order mark.
// A BOM makes `JSON.parse` throw and DSH reports the bundle as unavailable
// ("Unexpected token '﻿'"), so this runs before packing and after any edit
// that touched package.json.
//
// С версии 2.0 проверяется и сборка: client.js обязан содержать ровно те
// встроенные темы, что записаны в themes.lock.json, — иначе панель обещает
// тему, которой в пакете нет.
// usage: node tools/check-package.cjs [packageDir]
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const TARGET = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..')
const file = path.join(TARGET, 'package.json')
let failures = 0

const check = (name, condition, detail) => {
  if (condition) {
    console.log('ok   ' + name)
    return
  }
  failures += 1
  console.log('FAIL ' + name + (detail === undefined ? '' : ' — ' + detail))
}

const bytes = fs.readFileSync(file)
const bom = bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF
check('package.json has no BOM', !bom, 'starts with EF BB BF')

let manifest
try {
  manifest = JSON.parse(bytes.toString('utf8'))
  check('package.json parses as JSON', true)
} catch (error) {
  check('package.json parses as JSON', false, error.message)
}

if (manifest !== undefined) {
  check('name is the bundle id', manifest.name === 'dsh-sovero-themes', String(manifest.name))
  check('version is semver-ish', /^\d+\.\d+\.\d+$/u.test(String(manifest.version)), String(manifest.version))
  check('declares the bundle patch', typeof manifest.dsh?.bundle?.patch === 'string')
  check('declares a web client', manifest.dsh?.client?.platform === 'web')
  const patch = path.join(TARGET, manifest.dsh?.bundle?.patch ?? '')
  check('patch file exists', fs.existsSync(patch), patch)
  const client = path.join(TARGET, manifest.exports?.['./client'] ?? '')
  check('client entry exists', fs.existsSync(client), client)
  const exports = Object.values(manifest.exports ?? {})
  const localeExport = exports.find((value) => typeof value === 'string' && value.includes('locale'))
  check('exports locale JSON', localeExport !== undefined, JSON.stringify(manifest.exports))
  const icon = path.join(TARGET, manifest.exports?.['./icon'] ?? '')
  check('icon file exists', fs.existsSync(icon), icon)
  check('locale dictionaries parse', fs.readdirSync(path.join(TARGET, 'locale')).every((name) => {
    try {
      JSON.parse(fs.readFileSync(path.join(TARGET, 'locale', name), 'utf8'))
      return true
    } catch {
      return false
    }
  }))
}

// ── встроенные темы ──
const clientFile = path.join(TARGET, 'client.js')
const lockFile = path.join(TARGET, 'themes.lock.json')
const clientText = fs.existsSync(clientFile) ? fs.readFileSync(clientFile, 'utf8') : ''
check('client.js exists', clientText !== '')

let lock
try {
  lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'))
  check('themes.lock.json parses as JSON', true)
} catch (error) {
  check('themes.lock.json parses as JSON', false, error.message)
}

if (lock !== undefined && clientText !== '') {
  const entries = Array.isArray(lock.entries) ? lock.entries : []
  check('lock lists at least one theme', entries.length > 0, String(entries.length))
  check('lock lists every theme once', new Set(entries.map((entry) => entry.id)).size === entries.length, String(entries.length))
  check('client.js keeps no build marker', !clientText.includes('@@EMBED-THEMES@@'))
  check('client.js registers the theme hook', clientText.includes('function __soveroTheme(registration)'))
  for (const entry of entries) {
    const begin = '// @@theme-begin ' + entry.id + '@@'
    const end = '// @@theme-end ' + entry.id + '@@'
    const beginAt = clientText.indexOf(begin)
    const endAt = clientText.indexOf(end)
    if (beginAt === -1 || endAt === -1 || endAt < beginAt) {
      check('embedded theme ' + entry.id, false, 'нет блока в client.js')
      continue
    }
    const from = clientText.lastIndexOf('\n', beginAt) + 1
    const block = clientText.slice(from, endAt + end.length)
    const digest = createHash('sha256').update(block, 'utf8').digest('hex')
    check('embedded theme ' + entry.id, digest === entry.blockSha256, 'client.js разошёлся с themes.lock.json — пересоберите client.js')
  }

  // Каталог карточек: его пишет сборка из `dsh.theme` манифестов тем. Отдельная
  // сверка нужна потому, что блок тем и каталог собираются по отдельности, и
  // устаревший каталог обещал бы карточку, которой нет во встроенных блоках.
  const catalogBegin = '    // @@catalog-begin@@'
  const catalogEnd = '    // @@catalog-end@@'
  const catalogFrom = clientText.indexOf(catalogBegin)
  const catalogTo = clientText.indexOf(catalogEnd)
  if (catalogFrom === -1 || catalogTo === -1 || catalogTo < catalogFrom) {
    check('theme catalog block', false, 'нет блока каталога в client.js')
  } else {
    const block = clientText.slice(catalogFrom, catalogTo + catalogEnd.length)
    const digest = createHash('sha256').update(block, 'utf8').digest('hex')
    check('theme catalog matches lock', digest === lock.catalogSha256, 'каталог карточек разошёлся с themes.lock.json — пересоберите client.js')
    for (const entry of entries) {
      check('catalog lists ' + entry.id, block.includes('id: ' + JSON.stringify(entry.id)), 'карточки нет в каталоге')
    }
  }
}

console.log('\n' + (failures === 0 ? 'package gate passed' : failures + ' check(s) failed'))
process.exitCode = failures === 0 ? 0 : 1
