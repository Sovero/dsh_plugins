// Package gate: the manifest must be plain UTF-8 JSON with no byte-order mark.
// A BOM makes `JSON.parse` throw and DSH reports the bundle as unavailable
// ("Unexpected token '﻿'"), so this runs before packing and after any edit
// that touched package.json.
// usage: node tools/check-package.cjs [packageDir]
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
  check('name is the bundle id', manifest.name === 'dsh-theme-claude-code', String(manifest.name))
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

console.log('\n' + (failures === 0 ? 'package gate passed' : failures + ' check(s) failed'))
process.exitCode = failures === 0 ? 0 : 1
