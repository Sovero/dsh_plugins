// Persistent shield settings and interception journal.
// Data lives outside the project in ~/.dsh/dsh-shield (or an explicit
// directory for tests): config.json and log.json.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  DEFAULT_CONFIG,
  LOG_KINDS,
  LOG_LIMIT,
  PLUGIN_ID,
  VERSION,
  createLogEntry,
  normalizeConfig,
  validateConfigPatch,
} from './core.js'

export function resolveDataDir(config = {}, env = process.env) {
  const explicit = config && typeof config === 'object' && typeof config.dataDir === 'string' ? config.dataDir.trim() : ''
  if (explicit) return path.resolve(explicit)
  const fromEnv = env && typeof env === 'object'
    ? [env.DSH_SHIELD_DATA_DIR, env.DSH_SHIELD_DIR].find((value) => typeof value === 'string' && value.trim())
    : ''
  if (fromEnv) return path.resolve(fromEnv.trim())
  const dshHome = env && typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim()
    ? env.DSH_HOME.trim()
    : path.join(os.homedir(), '.dsh')
  return path.join(dshHome, PLUGIN_ID)
}

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath)
  fs.mkdirSync(dir, { recursive: true })
  const tmp = `${filePath}.${process.pid}.${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 8)}.tmp`
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  try {
    fs.renameSync(tmp, filePath)
  } catch (error) {
    // Windows can refuse to replace an existing file with rename; retry once
    // after removing the old target, keeping the temp file as the source.
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      fs.renameSync(tmp, filePath)
    } catch (second) {
      try { fs.unlinkSync(tmp) } catch {}
      throw second || error
    }
  }
}

function backupBroken(filePath) {
  try {
    if (!fs.existsSync(filePath)) return
    const bak = `${filePath}.bak`
    try { if (fs.existsSync(bak)) fs.unlinkSync(bak) } catch {}
    fs.renameSync(filePath, bak)
  } catch {}
}

function readJsonFile(filePath) {
  let raw
  try { raw = fs.readFileSync(filePath, 'utf8') } catch (error) {
    if (error && error.code === 'ENOENT') return { exists: false, value: undefined }
    return { exists: true, value: undefined, broken: true }
  }
  try {
    let text = raw
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
    return { exists: true, value: JSON.parse(text) }
  } catch {
    return { exists: true, value: undefined, broken: true }
  }
}

export class ShieldStore {
  constructor({ dataDir } = {}) {
    this.dataDir = path.resolve(dataDir || resolveDataDir())
    this.configPath = path.join(this.dataDir, 'config.json')
    this.logPath = path.join(this.dataDir, 'log.json')
    this.config = normalizeConfig(DEFAULT_CONFIG)
    this.log = []
    this.load()
  }

  load() {
    const configFile = readJsonFile(this.configPath)
    if (!configFile.exists) {
      this.config = normalizeConfig(DEFAULT_CONFIG)
    } else if (configFile.broken || configFile.value === null || typeof configFile.value !== 'object' || Array.isArray(configFile.value)) {
      backupBroken(this.configPath)
      this.config = normalizeConfig(DEFAULT_CONFIG)
    } else {
      this.config = normalizeConfig(configFile.value, DEFAULT_CONFIG)
    }

    const logFile = readJsonFile(this.logPath)
    if (!logFile.exists) {
      this.log = []
    } else if (logFile.broken || !Array.isArray(logFile.value)) {
      backupBroken(this.logPath)
      this.log = []
    } else {
      const entries = []
      for (const raw of logFile.value) {
        if (!raw || typeof raw !== 'object' || !LOG_KINDS.includes(raw.kind)) continue
        entries.push(createLogEntry(raw))
        if (entries.length >= LOG_LIMIT) break
      }
      this.log = entries
    }
    return this
  }

  getConfig() {
    return { ...this.config, whitelist: this.config.whitelist.slice() }
  }

  getLog() {
    return this.log.map((entry) => ({ ...entry }))
  }

  getState() {
    return { version: VERSION, config: this.getConfig(), log: this.getLog() }
  }

  updateConfig(patch) {
    const next = validateConfigPatch(patch, this.config)
    writeJsonAtomic(this.configPath, next)
    this.config = next
    return this.getConfig()
  }

  addLog(entry) {
    try {
      const safe = createLogEntry(entry)
      this.log.unshift(safe)
      if (this.log.length > LOG_LIMIT) this.log = this.log.slice(0, LOG_LIMIT)
      try { writeJsonAtomic(this.logPath, this.log) } catch {}
      return safe
    } catch {
      return null
    }
  }

  clearLog() {
    this.log = []
    writeJsonAtomic(this.logPath, this.log)
  }
}

export { writeJsonAtomic, readJsonFile }
