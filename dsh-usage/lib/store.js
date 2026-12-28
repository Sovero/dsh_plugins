// Durable, crash-safe storage for dsh-usage.
//
// File: <dataDir>/data.json (default ~/.dsh/dsh-usage/data.json)
// Shape: { version: 1, calls: [StoredCall...], watermarks: { [sessionId]: seq },
//          settings: { usdRub?, cnyRub? }, balance: BalanceCache | null }
//
// Writes are debounced, atomic (tmp + rename) and never throw into the Host.
// A corrupt or non-object JSON file is renamed to data.json.bak and the store
// starts empty instead of failing the plugin.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { callKey, normalizeCall } from './pricing.js'

export const DATA_VERSION = 1
export const DATA_DIR_ENV = 'DSH_USAGE_DATA_DIR'
export const FILE_NAME = 'data.json'
const DEFAULT_DEBOUNCE_MS = 500

/**
 * Resolve the plugin data directory: explicit option → DSH_USAGE_DATA_DIR →
 * ~/.dsh/dsh-usage. Tests always pass an explicit temporary option.
 */
export function resolveDataDir(options = {}) {
  const explicit = options && options.dataDir
  if (typeof explicit === 'string' && explicit.trim() !== '') return path.resolve(explicit)
  const env = options && options.env && typeof options.env === 'object' ? options.env : process.env
  const fromEnv = env ? env[DATA_DIR_ENV] : undefined
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return path.resolve(fromEnv)
  return path.join(os.homedir(), '.dsh', 'dsh-usage')
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function sanitizeBalance(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const status = value.status
  if (status !== 'ok' && status !== 'error' && status !== 'unavailable') return null
  const out = { status }
  if (typeof value.isAvailable === 'boolean') out.isAvailable = value.isAvailable
  const infos = []
  if (Array.isArray(value.infos)) {
    for (const info of value.infos) {
      if (!info || typeof info !== 'object') continue
      const currency = info.currency === 'USD' || info.currency === 'CNY' ? info.currency : null
      const total = typeof info.total === 'number' && Number.isFinite(info.total) && info.total >= 0 ? info.total : null
      if (!currency || total === null) continue
      infos.push({
        currency,
        total,
        granted: typeof info.granted === 'number' && Number.isFinite(info.granted) && info.granted >= 0 ? info.granted : 0,
        toppedUp: typeof info.toppedUp === 'number' && Number.isFinite(info.toppedUp) && info.toppedUp >= 0 ? info.toppedUp : 0,
      })
    }
  }
  if (infos.length > 0) out.infos = infos
  else if (status === 'ok') return null // a success without amounts is not a usable cache
  for (const field of ['updatedAt', 'failedAt']) {
    if (typeof value[field] === 'number' && Number.isFinite(value[field])) out[field] = value[field]
  }
  for (const field of ['error', 'reason']) {
    if (typeof value[field] === 'string') out[field] = value[field].slice(0, 500)
  }
  return out
}

export function createStore(options = {}) {
  const dir = resolveDataDir(options)
  const file = typeof options.file === 'string' && options.file
    ? path.resolve(options.file)
    : path.join(dir, FILE_NAME)
  const fileDir = path.dirname(file)
  const debounceMs = Number.isFinite(options.debounceMs)
    ? Math.max(0, Number(options.debounceMs))
    : DEFAULT_DEBOUNCE_MS
  const now = typeof options.now === 'function' ? options.now : () => Date.now()
  const logger = options.logger && typeof options.logger === 'object' ? options.logger : null

  const calls = new Map()
  const watermarks = new Map()
  let settings = {}
  let balance = null
  let dirty = false
  let timer = null
  let disposed = false

  function log(level, message) {
    try {
      if (logger && typeof logger[level] === 'function') logger[level](message)
    } catch { /* logging must never break the store */ }
  }

  function backupCorrupt() {
    const bak = file + '.bak'
    try {
      fs.rmSync(bak, { force: true })
      fs.renameSync(file, bak)
      log('warn', 'dsh-usage: data.json is corrupt; moved to data.json.bak and started empty')
    } catch {
      log('warn', 'dsh-usage: data.json is corrupt and could not be moved to data.json.bak')
    }
  }

  function load() {
    let raw
    try {
      raw = fs.readFileSync(file, 'utf8')
    } catch (error) {
      if (!error || error.code !== 'ENOENT') log('warn', 'dsh-usage: cannot read data.json; starting empty')
      return
    }
    let data
    try {
      data = JSON.parse(stripBom(raw))
    } catch {
      backupCorrupt()
      return
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      backupCorrupt()
      return
    }
    if (typeof data.version === 'number' && data.version > DATA_VERSION) {
      log('warn', 'dsh-usage: data.json was written by a newer version; reading known fields')
    }
    if (Array.isArray(data.calls)) {
      for (const rawCall of data.calls) {
        const call = normalizeCall(rawCall)
        if (!call) continue
        const key = callKey(call)
        if (!calls.has(key)) calls.set(key, call)
      }
    }
    if (data.watermarks && typeof data.watermarks === 'object' && !Array.isArray(data.watermarks)) {
      for (const [sessionId, seq] of Object.entries(data.watermarks)) {
        if (typeof seq === 'number' && Number.isFinite(seq) && seq >= 0) {
          watermarks.set(sessionId, Math.floor(seq))
        }
      }
    }
    if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
      const next = {}
      for (const field of ['usdRub', 'cnyRub']) {
        const value = data.settings[field]
        if (typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 10000) next[field] = value
      }
      settings = next
    }
    balance = sanitizeBalance(data.balance)
  }

  function serialize() {
    const watermarkObject = {}
    for (const [sessionId, seq] of watermarks) watermarkObject[sessionId] = seq
    return JSON.stringify({
      version: DATA_VERSION,
      calls: Array.from(calls.values()),
      watermarks: watermarkObject,
      settings: { ...settings },
      balance: balance ? { ...balance } : null,
    })
  }

  function saveNow() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    try {
      fs.mkdirSync(fileDir, { recursive: true })
      const tmp = `${file}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`
      fs.writeFileSync(tmp, serialize(), 'utf8')
      try {
        fs.renameSync(tmp, file)
      } catch (error) {
        try { fs.rmSync(tmp, { force: true }) } catch { /* best effort */ }
        throw error
      }
      dirty = false
      return true
    } catch {
      log('warn', 'dsh-usage: failed to write data.json')
      return false
    }
  }

  function scheduleSave() {
    if (disposed) return
    dirty = true
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      if (dirty) saveNow()
    }, debounceMs)
    // Never keep the Host process (or a test runner) alive just for a flush.
    if (timer && typeof timer.unref === 'function') timer.unref()
  }

  function flush() {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (!dirty) return true
    return saveNow()
  }

  function dispose() {
    if (disposed) return
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (dirty) saveNow()
    disposed = true
  }

  function addCall(rawCall) {
    if (disposed) return false
    const call = normalizeCall(rawCall)
    if (!call) return false
    const key = callKey(call)
    if (calls.has(key)) return false
    calls.set(key, call)
    scheduleSave()
    return true
  }

  load()

  return {
    dir,
    file,
    debounceMs,
    get disposed() { return disposed },
    get dirty() { return dirty },
    getCallCount() { return calls.size },
    addCall,
    hasCall(callOrKey) {
      const key = typeof callOrKey === 'string' ? callOrKey : callKey(callOrKey)
      return calls.has(key)
    },
    getCalls() { return Array.from(calls.values()) },
    getWatermark(sessionId) { return watermarks.get(sessionId) },
    getWatermarks() { return Object.fromEntries(watermarks) },
    setWatermark(sessionId, seq) {
      if (disposed) return false
      if (typeof sessionId !== 'string' || sessionId.length === 0) return false
      if (typeof seq !== 'number' || !Number.isFinite(seq) || seq < 0) return false
      const next = Math.floor(seq)
      const previous = watermarks.get(sessionId)
      if (previous !== undefined && next <= previous) return false
      watermarks.set(sessionId, next)
      scheduleSave()
      return true
    },
    getSettings() { return { ...settings } },
    /** Persist user-edited rates. Callers validate the numbers first. */
    setRates(rates) {
      if (disposed) return false
      if (!rates || typeof rates !== 'object') return false
      const next = { ...settings }
      for (const field of ['usdRub', 'cnyRub']) {
        const value = rates[field]
        if (typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 10000) next[field] = value
      }
      settings = next
      scheduleSave()
      return true
    },
    getBalance() { return balance },
    /** Store the latest balance cache (ok / error / unavailable). Null clears it. */
    setBalance(value) {
      if (disposed) return false
      if (value === null) {
        balance = null
        scheduleSave()
        return true
      }
      const clean = sanitizeBalance(value)
      if (!clean) return false
      balance = clean
      scheduleSave()
      return true
    },
    scheduleSave,
    flush,
    dispose,
    _now: now,
  }
}
