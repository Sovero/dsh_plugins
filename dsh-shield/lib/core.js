// Pure core of dsh-shield: configuration, static tool-call analysis, secret
// masking and the post-execute decision helper. No filesystem or DSH access
// happens here, so every rule is testable without running a real command.
import path from 'node:path'
import os from 'node:os'
import { randomUUID } from 'node:crypto'

export const PLUGIN_ID = 'dsh-shield'
export const VERSION = '1.0.2'

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  blockOutside: true,
  blockSecrets: true,
  blockDangerous: true,
  maskOutput: true,
  whitelist: Object.freeze([]),
})

export const CONFIG_KEYS = Object.freeze([
  'enabled', 'blockOutside', 'blockSecrets', 'blockDangerous', 'maskOutput', 'whitelist',
])
export const BOOLEAN_KEYS = Object.freeze([
  'enabled', 'blockOutside', 'blockSecrets', 'blockDangerous', 'maskOutput',
])
export const WHITELIST_MAX_ENTRIES = 200
export const WHITELIST_MAX_LENGTH = 500
export const LOG_LIMIT = 100
export const LOG_KINDS = Object.freeze(['outside', 'secret', 'command', 'mask'])

const PATH_KEYS = new Set([
  'file_path', 'path', 'paths', 'file', 'files', 'filename', 'file_name', 'target', 'source',
  'destination', 'dest', 'old_path', 'new_path', 'directory', 'dir', 'cwd', 'workdir', 'root',
])
const SHELL_TOOLS = new Set([
  'pwsh', 'powershell', 'bash', 'sh', 'zsh', 'shell', 'terminal', 'exec', 'run', 'execute',
  'cmd', 'run_shell',
])
const SUDO_WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'exec', 'nohup', 'time', 'builtin'])
const DOWNLOADERS = new Set(['curl', 'wget', 'iwr', 'invoke-webrequest', 'invoke-restmethod', 'irm'])
const INTERPRETERS = new Set(['sh', 'bash', 'zsh', 'pwsh', 'powershell', 'iex', 'invoke-expression'])
const SHELL_INTERPRETERS = new Set(['sh', 'bash', 'zsh', 'pwsh', 'powershell', 'cmd', 'dash', 'ksh'])
const PS_ALIASES = new Set(['remove-item', 'ri', 'del', 'erase', 'rd', 'rmdir'])
const MAX_DEPTH = 8
const MAX_REASON_DETAIL = 240

export class ConfigError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ConfigError'
    this.code = 'SHIELD_INVALID_CONFIG'
  }
}

function safeString(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value)
  return ''
}

function isObjectLike(value) {
  return value !== null && typeof value === 'object'
}

function isPlainObject(value) {
  return isObjectLike(value) && !Array.isArray(value)
}

function own(obj, key) {
  try {
    return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined
  } catch {
    return undefined
  }
}

// ── Configuration ──────────────────────────────────────────────────────────

export function parseWhitelist(text) {
  if (typeof text !== 'string') return []
  const out = []
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (line) out.push(line)
  }
  return out
}

export function normalizeWhitelist(value) {
  let list
  if (Array.isArray(value)) list = value
  else if (typeof value === 'string') list = value.split(/\r?\n/)
  else list = []
  const out = []
  for (const raw of list) {
    if (typeof raw !== 'string') continue
    let line = raw.trim()
    if (!line) continue
    if (line.length > WHITELIST_MAX_LENGTH) line = line.slice(0, WHITELIST_MAX_LENGTH)
    out.push(line)
    if (out.length >= WHITELIST_MAX_ENTRIES) break
  }
  return out
}

export function normalizeConfig(input, base = DEFAULT_CONFIG) {
  const src = isObjectLike(input) ? input : {}
  const fallback = isObjectLike(base) ? base : DEFAULT_CONFIG
  const out = {}
  for (const key of CONFIG_KEYS) {
    if (key === 'whitelist') {
      out.whitelist = normalizeWhitelist(own(src, 'whitelist') !== undefined ? own(src, 'whitelist') : own(fallback, 'whitelist'))
    } else {
      const value = own(src, key)
      const baseValue = own(fallback, key)
      out[key] = typeof value === 'boolean' ? value : (typeof baseValue === 'boolean' ? baseValue : DEFAULT_CONFIG[key])
    }
  }
  return out
}

// Strict validation for the HTTP API. normalizeConfig is intentionally lenient
// (it is used for files written by older versions or hand-edited configs);
// this function rejects malformed user updates with a Russian message.
export function validateConfigPatch(patch, base = DEFAULT_CONFIG) {
  if (!isPlainObject(patch)) throw new ConfigError('Настройки должны быть JSON-объектом.')
  const current = normalizeConfig(base)
  const next = { ...current, whitelist: current.whitelist.slice() }
  let keys = []
  try { keys = Object.keys(patch) } catch { keys = [] }
  for (const key of keys) {
    if (!CONFIG_KEYS.includes(key)) throw new ConfigError(`Неизвестное поле настроек: ${key}.`)
    const value = own(patch, key)
    if (key === 'whitelist') {
      if (!Array.isArray(value)) throw new ConfigError('Белый список должен быть массивом строк.')
      const list = []
      for (const item of value) {
        if (typeof item !== 'string') throw new ConfigError('Каждая строка белого списка должна быть строкой.')
        const line = item.trim()
        if (!line) continue
        if (line.length > WHITELIST_MAX_LENGTH) throw new ConfigError(`Строка белого списка длиннее ${WHITELIST_MAX_LENGTH} символов.`)
        list.push(line)
      }
      if (list.length > WHITELIST_MAX_ENTRIES) throw new ConfigError(`Белый список не должен содержать больше ${WHITELIST_MAX_ENTRIES} строк.`)
      next.whitelist = list
    } else {
      if (typeof value !== 'boolean') throw new ConfigError(`Поле «${key}» должно быть true или false.`)
      next[key] = value
    }
  }
  return next
}

// ── Paths ──────────────────────────────────────────────────────────────────

function normalizeAbs(abs, flavor) {
  if (typeof abs !== 'string' || !abs) return ''
  const lib = flavor === 'win32' ? path.win32 : path.posix
  let out
  try { out = lib.resolve(abs) } catch { return '' }
  if (flavor === 'win32' && out.startsWith('\\\\?\\') && !out.startsWith('\\\\?\\UNC\\')) out = out.slice(4)
  try {
    const root = lib.parse(out).root
    while (out.length > root.length && /[\\/]$/.test(out)) out = out.slice(0, -1)
  } catch {}
  return out
}

function canonicalPath(abs, flavor) {
  const n = normalizeAbs(abs, flavor)
  return flavor === 'win32' ? n.toLowerCase() : n
}

function isSameOrInside(parent, child, flavor) {
  const p = canonicalPath(parent, flavor)
  const c = canonicalPath(child, flavor)
  if (!p || !c) return false
  if (p === c) return true
  const sep = flavor === 'win32' ? '\\' : '/'
  const prefix = p.endsWith(sep) ? p : p + sep
  return c.startsWith(prefix)
}

function isFilesystemRoot(abs, flavor) {
  const n = normalizeAbs(abs, flavor)
  if (!n) return false
  if (flavor === 'posix') return n === '/'
  const lower = n.toLowerCase()
  if (/^[a-z]:\\$/.test(lower)) return true
  if (/^\\\\[^\\]+\\[^\\]+$/.test(lower)) return true
  return false
}

function detectFlavor(cwd, candidate) {
  const c = safeString(cwd).trim()
  if (c) {
    if (/^[A-Za-z]:/.test(c) || c.startsWith('\\\\') || (!c.startsWith('/') && c.includes('\\'))) return 'win32'
    if (c.startsWith('/')) return 'posix'
  }
  const p = safeString(candidate).trim()
  if (p) {
    if (/^[A-Za-z]:/.test(p) || p.startsWith('\\\\') || (!p.startsWith('/') && p.includes('\\'))) return 'win32'
  }
  return process.platform === 'win32' ? 'win32' : 'posix'
}

function inferHome(cwd, flavor) {
  const c = safeString(cwd)
  if (flavor === 'win32') {
    const m = /^([A-Za-z]:[\\/]Users[\\/][^\\/]+)(?:[\\/]|$)/i.exec(c)
    if (m) return normalizeAbs(m[1], 'win32')
    return ''
  }
  const m = /^(\/(?:home|Users)\/[^/]+)(?:\/|$)/.exec(c)
  if (m) return normalizeAbs(m[1], 'posix')
  if (c === '/root' || c.startsWith('/root/')) return '/root'
  return ''
}

function getHome(cwd, flavor, options = {}) {
  if (typeof options.home === 'string' && options.home.trim()) {
    const h = normalizeAbs(options.home.trim(), flavor)
    if (h) return h
  }
  const derived = inferHome(cwd, flavor)
  if (derived) return derived
  const env = isObjectLike(options.env) ? options.env : process.env
  let candidates = []
  if (flavor === 'win32') {
    candidates = [env.USERPROFILE, env.HOME, env.HOMEDRIVE && env.HOMEPATH ? env.HOMEDRIVE + env.HOMEPATH : '']
  } else {
    candidates = [env.HOME]
  }
  for (const raw of candidates) {
    const candidate = safeString(raw).trim()
    if (!candidate) continue
    if (flavor === 'win32' && (/^[A-Za-z]:/.test(candidate) || candidate.startsWith('\\\\'))) return normalizeAbs(candidate, 'win32')
    if (flavor === 'posix' && candidate.startsWith('/')) return normalizeAbs(candidate, 'posix')
  }
  try {
    const h = os.homedir()
    if (flavor === 'win32' && /^[A-Za-z]:/.test(h)) return normalizeAbs(h, 'win32')
    if (flavor === 'posix' && h.startsWith('/')) return normalizeAbs(h, 'posix')
  } catch {}
  return ''
}

const HOME_ENV_RE = /%HOMEDRIVE%%HOMEPATH%|%USERPROFILE%|%APPDATA%|%HOME%|\$\{env:([A-Za-z_][A-Za-z0-9_]*)\}|\$env:([A-Za-z_][A-Za-z0-9_]*)|\$\{HOME\}|\$HOME(?![A-Za-z0-9_])/gi
const HOME_TOKEN_RE = /^~|^[A-Za-z]:|^[\\/]|^(?:\$HOME|\$\{HOME\}|\$env:|\$\{env:)|^%/i

function expandHomeReferences(raw, flavor, home) {
  let value = raw
  let unresolvedHome = false
  if (/^~(?=$|[\\/])/.test(value)) {
    if (home) value = home + value.slice(1)
    else { unresolvedHome = true; value = value.slice(1) }
  } else if (/^~[^\\/]+/.test(value)) {
    unresolvedHome = true
  }
  value = value.replace(HOME_ENV_RE, (match, envName1, envName2) => {
    let name = ''
    if (envName1 || envName2) name = String(envName1 || envName2).toUpperCase()
    else if (match === '%APPDATA%') name = 'APPDATA'
    else name = 'HOME'
    if (!home) { unresolvedHome = true; return match }
    if (name === 'HOME' || name === 'USERPROFILE') return home
    if (name === 'APPDATA') {
      try { return flavor === 'win32' ? path.win32.join(home, 'AppData', 'Roaming') : path.posix.join(home, '.config') } catch { return home }
    }
    return match
  })
  if (value.startsWith('~')) unresolvedHome = true
  return { value, unresolvedHome }
}

function resolveUserPath(raw, ctx) {
  const rawStr = safeString(raw).trim()
  if (!rawStr) return null
  if (rawStr.includes('://')) return { url: true, raw: rawStr, abs: '', unresolved: false, relative: false }
  const cwd = typeof ctx.cwd === 'string' ? ctx.cwd : ''
  const base = typeof ctx.base === 'string' && ctx.base ? ctx.base : cwd
  const flavor = ctx.flavor === 'win32' ? 'win32' : 'posix'
  const home = typeof ctx.home === 'string' ? ctx.home : ''
  const { value: expanded, unresolvedHome } = expandHomeReferences(rawStr, flavor, home)
  if (!expanded) return null
  const winLooking = /^[A-Za-z]:/.test(expanded) || expanded.startsWith('\\\\')
  const candidateFlavor = winLooking ? 'win32' : flavor
  const driveRelative = /^[A-Za-z]:(?![\\/])/.test(expanded)
  const isAbs = winLooking
    ? path.win32.isAbsolute(expanded) && !driveRelative
    : (candidateFlavor === 'win32' ? path.win32.isAbsolute(expanded) : path.posix.isAbsolute(expanded))
  const relative = !isAbs
  if (unresolvedHome || driveRelative) {
    return { url: false, raw: rawStr, expanded, abs: '', flavor: candidateFlavor, unresolved: true, driveRelative, relative, homeBased: true }
  }
  if (!base && relative) {
    return { url: false, raw: rawStr, expanded, abs: '', flavor: candidateFlavor, unresolved: false, relative: true, homeBased: HOME_TOKEN_RE.test(rawStr) }
  }
  try {
    const absRaw = candidateFlavor === 'win32'
      ? path.win32.resolve(base || cwd || '.', expanded)
      : path.posix.resolve(base || cwd || '.', expanded)
    return {
      url: false,
      raw: rawStr,
      expanded,
      abs: normalizeAbs(absRaw, candidateFlavor),
      flavor: candidateFlavor,
      unresolved: false,
      relative,
      homeBased: HOME_TOKEN_RE.test(rawStr),
    }
  } catch {
    return { url: false, raw: rawStr, expanded, abs: '', flavor: candidateFlavor, unresolved: true, relative, homeBased: true }
  }
}

function baseNameAny(p) {
  const parts = safeString(p).trim().split(/[\\/]+/).filter(Boolean)
  return parts.length ? parts[parts.length - 1] : ''
}

function rawRelativeKey(p, flavor) {
  let s = safeString(p).trim()
  if (flavor === 'win32') s = s.replace(/\//g, '\\')
  else s = s.replace(/\\/g, '/')
  try { s = flavor === 'win32' ? path.win32.normalize(s) : path.posix.normalize(s) } catch {}
  return flavor === 'win32' ? s.toLowerCase() : s
}

export function isWhitelisted(candidate, whitelist, cwd, options = {}) {
  try {
    const candRaw = safeString(candidate).trim()
    if (!candRaw || candRaw.includes('://')) return false
    if (!Array.isArray(whitelist) || whitelist.length === 0) return false
    const cwdRaw = safeString(cwd).trim()
    const flavor = options.flavor === 'win32' || options.flavor === 'posix' ? options.flavor : detectFlavor(cwdRaw, candRaw)
    const normCwd = cwdRaw ? normalizeAbs(cwdRaw, flavor) : ''
    const home = typeof options.home === 'string' && options.home ? normalizeAbs(options.home, flavor) : getHome(normCwd, flavor, options)
    const candInfo = resolveUserPath(candRaw, { cwd: normCwd, base: normCwd, flavor, home })
    if (!candInfo || candInfo.url) return false
    const ci = flavor === 'win32' || candInfo.flavor === 'win32'
    const candBase = baseNameAny(candInfo.expanded || candRaw)
    for (const item of whitelist) {
      if (typeof item !== 'string') continue
      const entry = item.trim()
      if (!entry || entry.includes('://')) continue
      const hasSep = /[\\/]/.test(entry)
      if (!hasSep) {
        const entryBase = baseNameAny(entry)
        if (ci ? candBase.toLowerCase() === entryBase.toLowerCase() : candBase === entryBase) return true
      }
      const entryInfo = resolveUserPath(entry, { cwd: normCwd, base: normCwd, flavor, home })
      if (!entryInfo || entryInfo.url) continue
      const entryRelative = !hasSep ? !/^[A-Za-z]:/.test(entry) : !HOME_TOKEN_RE.test(entry)
      if (entryRelative && !candInfo.homeBased && !/^[A-Za-z]:/.test(candRaw) && !/^[\\/]/.test(candRaw)) {
        if (rawRelativeKey(candRaw, flavor) === rawRelativeKey(entry, flavor)) return true
      }
      if (candInfo.abs && entryInfo.abs && candInfo.flavor === entryInfo.flavor) {
        if (isSameOrInside(entryInfo.abs, candInfo.abs, entryInfo.flavor)) return true
      }
    }
    return false
  } catch {
    return false
  }
}

// ── Secret paths ───────────────────────────────────────────────────────────

const SAFE_ENV_FILES = new Set(['.env.example', '.env.sample', '.env.template'])
const SECRET_KEY_EXTENSIONS = ['.pem', '.key', '.p12', '.pfx', '.ppk', '.keystore']
const PRIVATE_KEY_NAME_RE = /^(?:id_rsa|id_ed25519|id_ecdsa|id_dsa)(?:\..*)?$/

export function classifySecretPath(value) {
  const raw = safeString(value).trim()
  if (!raw || raw.includes('://')) return ''
  const parts = raw.split(/[\\/]+/).filter(Boolean)
  if (parts.some((part) => part.toLowerCase() === '.ssh')) return '.ssh'
  let base = parts.length ? parts[parts.length - 1] : raw
  base = base.toLowerCase().replace(/[ .]+$/, '')
  if (!base) return ''
  if (base === '.env' || base.startsWith('.env.')) {
    if (SAFE_ENV_FILES.has(base)) return ''
    return base
  }
  if (base.endsWith('.pub')) return ''
  if (PRIVATE_KEY_NAME_RE.test(base)) return base
  for (const ext of SECRET_KEY_EXTENSIONS) {
    if (base.endsWith(ext)) return base
  }
  if (base === '.npmrc' || base === '.netrc' || base === '.git-credentials') return base
  return ''
}

export function isSecretPath(value) {
  return Boolean(classifySecretPath(value))
}

// ── Argument and shell parsing ─────────────────────────────────────────────

function normalizeArgumentsObject(rawArgs) {
  if (isObjectLike(rawArgs)) return rawArgs
  if (typeof rawArgs === 'string') {
    try {
      const parsed = JSON.parse(rawArgs)
      if (isObjectLike(parsed) && !Array.isArray(parsed)) return parsed
    } catch {}
  }
  return null
}

function isShellCall(name, argsObj) {
  const tool = safeString(name).trim().toLowerCase()
  if (SHELL_TOOLS.has(tool)) return true
  if (isObjectLike(argsObj)) {
    try {
      if ('command' in argsObj || 'cmd' in argsObj) return true
    } catch {}
  }
  return false
}

function extractShellCommands(rawArgs, argsObj) {
  if (typeof rawArgs === 'string') return rawArgs.trim() ? [rawArgs] : []
  if (!isObjectLike(argsObj)) return []
  const commands = []
  for (const key of ['command', 'cmd']) {
    const value = own(argsObj, key)
    if (typeof value === 'string') { if (value.trim()) commands.push(value) }
    else if (Array.isArray(value)) {
      for (const item of value) if (typeof item === 'string' && item.trim()) commands.push(item)
    }
  }
  return commands
}

function collectFilePaths(name, rawArgs, argsObj) {
  const paths = []
  const seen = new Set()
  const add = (value) => {
    if (typeof value !== 'string') return
    if (!value.trim() || seen.has(value)) return
    seen.add(value)
    paths.push(value)
  }
  const args = argsObj || normalizeArgumentsObject(rawArgs)
  if (!isObjectLike(args)) return paths
  const visited = new WeakSet()
  function collect(value, depth) {
    if (typeof value === 'string') { add(value); return }
    if (!isObjectLike(value) || depth > MAX_DEPTH) return
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string') add(item)
        else if (isObjectLike(item) && !visited.has(item)) scan(item, depth + 1)
      }
      return
    }
    scan(value, depth + 1)
  }
  function scan(obj, depth) {
    if (!isObjectLike(obj) || depth > MAX_DEPTH || visited.has(obj)) return
    visited.add(obj)
    let keys = []
    try { keys = Object.keys(obj) } catch { return }
    for (const key of keys) {
      const value = own(obj, key)
      if (PATH_KEYS.has(safeString(key).toLowerCase())) collect(value, depth)
      else if (isObjectLike(value) && !visited.has(value) && depth < MAX_DEPTH) scan(value, depth + 1)
    }
  }
  scan(args, 0)

  const tool = safeString(name).trim().toLowerCase()
  for (const key of ['input', 'patch']) {
    const value = own(args, key)
    if (typeof value !== 'string') continue
    if (!tool.includes('patch') && !/\*\*\* (?:Begin Patch|Add File:|Update File:|Delete File:|Move to:)/.test(value)) continue
    for (const line of value.split(/\r?\n/)) {
      const m = /^\*\*\* (?:Add File|Update File|Delete File|Move to):\s*(.+?)\s*$/.exec(line)
      if (m) add(m[1])
    }
  }
  return paths
}

function tokenizeShell(command) {
  const text = safeString(command)
  const tokens = []
  let cur = ''
  let quote = null
  const flush = () => { if (cur) { tokens.push({ type: 'word', value: cur }); cur = '' } }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const next = text[i + 1]
    if (quote) {
      if (c === quote) { quote = null; continue }
      cur += c
      continue
    }
    if (c === '"' || c === "'") { quote = c; continue }
    if (c === '#') { if (!cur) break; cur += c; continue }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
      flush()
      if (c === '\n') {
        const last = tokens[tokens.length - 1]
        if (last && last.type === 'sep' && (last.value === '|' || last.value === '|&')) { /* pipeline continues */ }
        else if (!last || last.type !== 'sep') tokens.push({ type: 'sep', value: ';' })
      }
      continue
    }
    if (c === ';') { flush(); tokens.push({ type: 'sep', value: ';' }); continue }
    if (c === '|') {
      flush()
      if (next === '|') { tokens.push({ type: 'sep', value: '||' }); i++ }
      else if (next === '&') { tokens.push({ type: 'sep', value: '|&' }); i++ }
      else tokens.push({ type: 'sep', value: '|' })
      continue
    }
    if (c === '&') {
      if (next === '&') { flush(); tokens.push({ type: 'sep', value: '&&' }); i++; continue }
      if (cur.endsWith('>') || next === '>') { cur += c; continue }
      flush(); tokens.push({ type: 'sep', value: '&' }); continue
    }
    cur += c
  }
  flush()
  return tokens
}

function splitShellSegments(tokens) {
  const segments = []
  let cur = null
  let pendingPipe = false
  for (const tk of tokens) {
    if (tk.type === 'sep') {
      if (cur && cur.tokens.length) { segments.push(cur); cur = null }
      pendingPipe = tk.value === '|' || tk.value === '|&'
    } else {
      if (!cur) cur = { tokens: [], pipeFromPrev: pendingPipe }
      cur.tokens.push(tk.value)
      pendingPipe = false
    }
  }
  if (cur && cur.tokens.length) segments.push(cur)
  return segments
}

function commandBase(token) {
  const t = safeString(token).trim()
  if (!t) return ''
  const parts = t.split(/[\\/]+/).filter(Boolean)
  let base = parts.length ? parts[parts.length - 1] : t
  base = base.toLowerCase().replace(/\.(?:exe|cmd|bat|com)$/i, '')
  return base
}

function getCommandInfo(tokens) {
  let i = 0
  while (i < tokens.length) {
    let token = safeString(tokens[i]).trim()
    if (!token) { i++; continue }
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) { i++; continue }
    if (/^(?:\d+|&)?(?:>>|>|<)+$/.test(token)) { i++; continue }
    token = token.replace(/^\(+/, '').replace(/\)+$/, '')
    if (!token) { i++; continue }
    if (token.startsWith('-')) { i++; continue }
    const base = commandBase(token)
    if (!base) { i++; continue }
    if (SUDO_WRAPPERS.has(base)) {
      i++
      while (i < tokens.length && safeString(tokens[i]).startsWith('-')) {
        const opt = safeString(tokens[i]).toLowerCase()
        const needsArg = ['-u', '-g', '-p', '-c', '-h', '-r', '-t', '-d', '-s', '-e', '--user', '--group', '--chdir', '--setenv'].includes(opt)
        i += needsArg ? 2 : 1
      }
      continue
    }
    return { word: base, index: i, raw: token }
  }
  return null
}

function shellTokenVariants(token) {
  const raw = safeString(token)
  if (!raw || raw.includes('://')) return []
  const out = []
  const seen = new Set()
  const push = (v) => { if (v && !seen.has(v)) { seen.add(v); out.push(v) } }
  let t = raw
  const stripped = t.replace(/^(?:\d+|&)?(?:>>|>|<)+/, '')
  if (stripped && stripped !== t) { push(stripped); t = stripped }
  push(t)
  const eq = t.indexOf('=')
  if (eq > 0) {
    const rhs = t.slice(eq + 1)
    if (rhs) push(rhs)
  }
  return out
}

function hasParentSegment(p) {
  return safeString(p).split(/[\\/]+/).some((part) => part === '..')
}

function looksLikePathForOutside(candidate, flavor) {
  const c = safeString(candidate).trim()
  if (!c || c.startsWith('-')) return false
  if (c.includes('://')) return false
  if (c.startsWith('~')) return true
  if (/^(?:%[A-Za-z_][A-Za-z0-9_]*%|\$HOME(?![A-Za-z0-9_])|\$\{HOME\}|\$env:|\$\{env:)/i.test(c)) return true
  if (/^[A-Za-z]:/.test(c) || c.startsWith('\\\\')) return true
  if (c.startsWith('/')) return true
  if (flavor === 'win32' && c.startsWith('\\')) return true
  return hasParentSegment(c)
}

// ── Dangerous commands ─────────────────────────────────────────────────────

function flagState(tokens) {
  let recursive = false
  let force = false
  let psStyle = false
  for (const raw of tokens) {
    const t = safeString(raw)
    if (!t || t === '--') continue
    if (t.startsWith('--')) {
      const w = t.slice(2).toLowerCase()
      if (w === 'recursive') recursive = true
      if (w === 'force') force = true
      continue
    }
    if (t.startsWith('-') && !/^-\d/.test(t)) {
      let w = t.slice(1).toLowerCase()
      if (!w) continue
      const colon = w.indexOf(':')
      if (colon > 0) {
        const attached = w.slice(colon + 1)
        w = w.slice(0, colon)
        if (attached === '$false' || attached === 'false' || attached === '0') continue
      }
      if ('recurse'.startsWith(w)) { recursive = true; if (w.length > 1) psStyle = true; continue }
      if ('force'.startsWith(w)) { force = true; if (w.length > 1) psStyle = true; continue }
      if (/^[a-z]+$/.test(w) && w.length <= 4) {
        if (w.includes('r')) recursive = true
        if (w.includes('f')) force = true
      }
    }
  }
  return { recursive, force, psStyle }
}

function rmTargets(tokens) {
  const targets = []
  let afterDoubleDash = false
  let skipNext = false
  for (const raw of tokens) {
    const t = safeString(raw).trim()
    if (skipNext) { skipNext = false; continue }
    if (!t) continue
    if (!afterDoubleDash && t === '--') { afterDoubleDash = true; continue }
    if (!afterDoubleDash && t.startsWith('-')) continue
    if (/^(?:\d+|&)?(?:>>|>|<)+$/.test(t)) { skipNext = true; continue }
    if (t.startsWith('>') || t.startsWith('<')) continue
    targets.push(t)
  }
  return targets
}

function isDangerousRmTarget(target, ctx) {
  const { projectRoot, commandBaseCwd, flavor, home } = ctx
  const wildIndex = target.search(/[*?[]/)
  const hasWild = wildIndex >= 0
  let rawForResolve = target
  if (hasWild) {
    const prefix = target.slice(0, wildIndex)
    rawForResolve = prefix || '.'
  }
  const info = resolveUserPath(rawForResolve, {
    cwd: projectRoot || '', base: commandBaseCwd || projectRoot || '', flavor, home,
  })
  if (!info || info.url) return false
  if (/\$[A-Za-z_{]|%[A-Za-z_][A-Za-z0-9_]*%/.test(info.expanded || rawForResolve)) return true
  if (info.unresolved) return true
  if (hasWild && (rawForResolve === '.' || rawForResolve === '' || hasParentSegment(rawForResolve))) return true
  if (info.abs) {
    if (info.flavor !== flavor) return true
    if (isFilesystemRoot(info.abs, info.flavor)) return true
    if (home && isSameOrInside(info.abs, home, info.flavor)) return true
    if (projectRoot && info.flavor === flavor) {
      if (isSameOrInside(info.abs, projectRoot, flavor)) return true
      if (isSameOrInside(projectRoot, info.abs, flavor)) return false
      return true
    }
    return true
  }
  if (info.relative) {
    if (hasParentSegment(rawForResolve)) return true
    if (hasWild && (rawForResolve === '.' || rawForResolve === '')) return true
    return false
  }
  return true
}

function rmIsDangerous(tokens, ctx) {
  const targets = rmTargets(tokens)
  if (targets.length === 0) return false
  return targets.some((target) => isDangerousRmTarget(target, ctx))
}

function isDangerousSegment(tokens, info, ctx, add) {
  const after = tokens.slice(info.index + 1)
  const word = info.word
  let handledRm = false
  if (word === 'rm') {
    const flags = flagState(after)
    if (flags.recursive && flags.force) {
      if (rmIsDangerous(after, ctx)) { add('rm -rf'); handledRm = true }
      else if (flags.psStyle) { add('Remove-Item -Recurse -Force'); handledRm = true }
    }
  }
  if (!handledRm && PS_ALIASES.has(word)) {
    const flags = flagState(after)
    if (flags.recursive && flags.force) add('Remove-Item -Recurse -Force')
  }
  if (word === 'git') {
    const lower = after.map((t) => safeString(t).toLowerCase())
    const pushAt = lower.indexOf('push')
    if (pushAt >= 0) {
      const pushArgs = lower.slice(pushAt + 1)
      if (pushArgs.some((t) => t === '--force' || t.startsWith('--force-with-lease') || /^-[a-z]*f[a-z]*$/.test(t))) add('git push --force')
    }
    const resetAt = lower.indexOf('reset')
    if (resetAt >= 0 && lower.slice(resetAt + 1).includes('--hard')) add('git reset --hard')
  }
  if (word === 'format-volume') add('Format-Volume')
  if (word === 'mkfs' || word.startsWith('mkfs.')) add('mkfs')
  if (word === 'dd' && after.some((t) => /^of=\/dev\//i.test(safeString(t)))) add('dd of=/dev/')
}

function nestedShellCommand(tokens, info) {
  if (!info || !SHELL_INTERPRETERS.has(info.word)) return ''
  const after = tokens.slice(info.index + 1)
  let flagAt = -1
  for (let i = 0; i < after.length; i++) {
    const token = safeString(after[i])
    const lower = token.toLowerCase()
    if (info.word === 'cmd') {
      if (lower === '/c' || lower === '/k') { flagAt = i; break }
    } else if (info.word === 'pwsh' || info.word === 'powershell') {
      if (lower === '-command' || lower === '-c' || lower === '-cmd') { flagAt = i; break }
    } else if (/^-[a-z]*c[a-z]*$/i.test(token)) {
      flagAt = i
      break
    }
  }
  if (flagAt < 0) return ''
  const inner = after.slice(flagAt + 1)
  return inner.length ? inner.join(' ') : ''
}

function expandShellCommands(initial) {
  const out = []
  const queue = []
  for (const text of initial) queue.push({ text, depth: 0 })
  while (queue.length > 0 && out.length < 64) {
    const item = queue.shift()
    out.push(item.text)
    if (item.depth >= 3) continue
    for (const seg of splitShellSegments(tokenizeShell(item.text))) {
      const info = getCommandInfo(seg.tokens)
      if (!info) continue
      const inner = nestedShellCommand(seg.tokens, info)
      if (inner && inner.trim()) queue.push({ text: inner, depth: item.depth + 1 })
    }
  }
  return out
}

function detectDangerous(commands, ctx) {
  const findings = []
  const seen = new Set()
  const add = (detail) => {
    if (!detail || seen.has(detail)) return
    seen.add(detail)
    const safeDetail = sanitizeDetail(detail)
    findings.push({ rule: 'command', message: `Щит: опасная команда — ${safeDetail}.`, detail: safeDetail })
  }
  for (const command of commands) {
    const segments = splitShellSegments(tokenizeShell(command))
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i]
      const info = getCommandInfo(seg.tokens)
      if (info) isDangerousSegment(seg.tokens, info, ctx, add)
      if (info && DOWNLOADERS.has(info.word)) {
        for (let j = i + 1; j < segments.length && segments[j].pipeFromPrev; j++) {
          const nextInfo = getCommandInfo(segments[j].tokens)
          if (nextInfo && INTERPRETERS.has(nextInfo.word)) {
            add(`${info.word} | ${nextInfo.word}`)
            break
          }
        }
      }
    }
  }
  return findings
}

// ── Secret masking ─────────────────────────────────────────────────────────

function genericParamKind(key) {
  const k = safeString(key).toLowerCase()
  if (k.endsWith('token')) return 'token'
  if (/(?:api[_-]?key|apikey)$/.test(k)) return 'api_key'
  if (/(?:secret|secret[_-]?key)$/.test(k)) return 'secret'
  return 'password'
}

export function maskSecrets(input) {
  if (typeof input !== 'string' || !input) return { text: input, count: 0, kinds: [] }
  let text = input
  let count = 0
  const kinds = []
  const kindSet = new Set()
  const addKind = (kind) => {
    if (typeof kind === 'string' && kind && !kindSet.has(kind)) { kindSet.add(kind); kinds.push(kind) }
  }
  const apply = (regex, kind, replacer) => {
    text = text.replace(regex, (...args) => {
      const match = args[0]
      let replacement
      try { replacement = replacer(...args) } catch { replacement = match }
      if (replacement !== match) {
        count++
        addKind(typeof kind === 'function' ? kind(...args) : kind)
      }
      return replacement
    })
  }

  // PEM private key blocks first: their base64 body must never leak.
  apply(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|$)/g, 'pem', () => '[скрыто:pem]')
  // Database URLs: remove the whole user:password pair.
  apply(/\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps):\/\/)([^\/\s@:]*):([^\/\s@]+)@/gi, 'db', (match, scheme) => `${scheme}[скрыто:db]@`)
  // JWTs before Bearer, so a Bearer JWT gets one precise placeholder.
  apply(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, 'jwt', () => '[скрыто:jwt]')
  apply(/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, 'aws', () => '[скрыто:aws]')
  apply(/\b(aws_secret_access_key)\b(\s*[:=]\s*)(["']?)([^\s"'&;]+)\3/gi, 'aws_secret', (match, key, sep, quote, value) => {
    if (safeString(value).startsWith('[скрыто')) return match
    return `${key}${sep}${quote}[скрыто:aws_secret]${quote}`
  })
  apply(/\bAIza[0-9A-Za-z_-]{12,}\b/g, 'google', () => '[скрыто:google]')
  apply(/\b(?:gh[pousr]_[A-Za-z0-9]{6,}|github_pat_[A-Za-z0-9_]{12,})\b/g, (match) => (match.startsWith('github_pat_') ? 'github_pat' : match.slice(0, 3)), (match) => {
    const kind = match.startsWith('github_pat_') ? 'github_pat' : match.slice(0, 3)
    return `[скрыто:${kind}]`
  })
  apply(/\bxox[baprs]-[A-Za-z0-9-]{4,}\b/g, 'slack', () => '[скрыто:slack]')
  apply(/\b(?:bot)?\d{6,12}:[A-Za-z0-9_-]{6,}\b/g, 'telegram', () => '[скрыто:telegram]')
  apply(/\bsk-[A-Za-z0-9_-]{6,}/g, 'sk', () => '[скрыто:sk]')
  apply(/\bBearer[ \t]+(?!\[скрыто)([A-Za-z0-9._~+/=-]{8,})/gi, 'bearer', () => 'Bearer [скрыто:bearer]')
  // Generic password/secret/api_key/token assignments last: specific tokens
  // above already became placeholders and are skipped here.
  apply(
    /\b((?:[A-Za-z_][A-Za-z0-9_.-]*)?(?:secret[_-]?key|api[_-]?key|apikey|password|passwd|pwd|secret|token))\b(["']?)(\s*[:=]\s*)(?:"([^"\r\n]*)"|'([^'\r\n]*)'|([^\s"'&;,}\]]+))/gi,
    (match, key) => genericParamKind(key),
    (match, key, keyQuote, sep, dq, sq, bare) => {
      const value = dq !== undefined ? dq : sq !== undefined ? sq : bare
      if (value === undefined || value === '' || safeString(value).startsWith('[скрыто')) return match
      // A quoted camelCase identifier without digits is source code (for example
      // a label constant), not a credential; masking it corrupts code in tool output.
      if ((dq !== undefined || sq !== undefined) && /^[a-z][A-Za-z0-9_$]*[A-Z][A-Za-z0-9_$]*$/.test(value) && !/\d/.test(value)) return match
      const kind = genericParamKind(key)
      const placeholder = `[скрыто:${kind}]`
      const rendered = dq !== undefined ? `"${placeholder}"` : sq !== undefined ? `'${placeholder}'` : placeholder
      return `${key}${keyQuote}${sep}${rendered}`
    },
  )
  return { text, count, kinds }
}

function sanitizeDetail(value) {
  let text = safeString(value)
  try { text = maskSecrets(text).text } catch {}
  text = text.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (text.length > MAX_REASON_DETAIL) text = text.slice(0, MAX_REASON_DETAIL - 1) + '…'
  return text
}

function makeReason(rule, detail) {
  const safeDetail = sanitizeDetail(detail) || rule
  let message
  if (rule === 'outside') message = `Щит: путь вне папки проекта — ${safeDetail}.`
  else if (rule === 'secret') message = `Щит: секретный файл — ${safeDetail}.`
  else message = `Щит: опасная команда — ${safeDetail}.`
  return { rule, message, detail: safeDetail }
}

// ── Tool call evaluation ───────────────────────────────────────────────────

export function evaluateToolCall(input, rawConfig = DEFAULT_CONFIG) {
  try {
    const config = normalizeConfig(rawConfig)
    const result = { block: false, reasons: [], tool: '' }
    if (!config.enabled) return result
    const exec = isObjectLike(input) ? input : {}
    const name = safeString(own(exec, 'name')).trim().slice(0, 200)
    result.tool = name
    const rawArgs = own(exec, 'arguments')
    const argsObj = normalizeArgumentsObject(rawArgs)
    const cwdRaw = safeString(own(exec, 'cwd')).trim()
    const flavor = detectFlavor(cwdRaw, '')
    const projectRoot = cwdRaw ? normalizeAbs(cwdRaw, flavor) : ''
    const home = typeof own(exec, 'home') === 'string' && own(exec, 'home') ? normalizeAbs(own(exec, 'home'), flavor) : getHome(projectRoot, flavor)
    const whitelist = config.whitelist
    const findings = { command: [], secret: [], outside: [] }
    const seenFindings = new Set()
    const add = (rule, detail) => {
      const key = `${rule}\u0000${detail}`
      if (seenFindings.has(key)) return
      seenFindings.add(key)
      findings[rule].push(makeReason(rule, detail))
    }
    const skipWhitelisted = (candidate) => isWhitelisted(candidate, whitelist, projectRoot, { home, flavor })

    // 1. Path-key arguments (file tools, and cwd/workdir of shell tools).
    const filePaths = collectFilePaths(name, rawArgs, argsObj)
    for (const candidate of filePaths) {
      if (typeof candidate !== 'string' || candidate.includes('://')) continue
      const info = resolveUserPath(candidate, { cwd: projectRoot, base: projectRoot, flavor, home })
      if (!info || info.url) continue
      const allowed = skipWhitelisted(candidate)
      if (config.blockOutside && projectRoot) {
        const outside = !info.abs || info.unresolved || info.flavor !== flavor || !isSameOrInside(projectRoot, info.abs, flavor)
        if (outside && !allowed) add('outside', candidate)
      }
      if (config.blockSecrets) {
        const secret = classifySecretPath(info.abs || candidate)
        if (secret && !allowed) add('secret', candidate)
      }
    }

    // 2. Shell command string.
    const shell = isShellCall(name, argsObj)
    if (shell && config.blockSecrets) {
      // Non-command path keys were already checked above; commands are next.
    }
    if (shell) {
      let rawCwd
      if (argsObj) {
        for (const key of ['cwd', 'workdir']) {
          const v = own(argsObj, key)
          if (typeof v === 'string' && v.trim()) { rawCwd = v; break }
        }
      }
      let commandBaseCwd = projectRoot
      if (projectRoot && rawCwd) {
        const ci = resolveUserPath(rawCwd, { cwd: projectRoot, base: projectRoot, flavor, home })
        if (ci && ci.abs && !ci.unresolved && ci.flavor === flavor && isSameOrInside(projectRoot, ci.abs, flavor)) commandBaseCwd = ci.abs
      }
      const commands = expandShellCommands(extractShellCommands(rawArgs, argsObj))
      for (const command of commands) {
        const segments = splitShellSegments(tokenizeShell(command))
        for (const seg of segments) {
          for (const token of seg.tokens) {
            const variants = shellTokenVariants(token)
            for (const candidate of variants) {
              if (config.blockOutside && projectRoot && looksLikePathForOutside(candidate, flavor)) {
                const info = resolveUserPath(candidate, { cwd: projectRoot, base: commandBaseCwd, flavor, home })
                if (!info || info.url) continue
                const outside = !info.abs || info.unresolved || info.flavor !== flavor || !isSameOrInside(projectRoot, info.abs, flavor)
                if (outside && !skipWhitelisted(candidate)) add('outside', candidate)
              }
              if (config.blockSecrets) {
                const secret = classifySecretPath(candidate)
                if (secret && !skipWhitelisted(candidate)) add('secret', candidate)
              }
            }
          }
        }
      }
      if (config.blockDangerous) {
        const dangerous = detectDangerous(commands, { projectRoot, commandBaseCwd, flavor, home })
        for (const reason of dangerous) {
          const key = `command\u0000${reason.detail}`
          if (!seenFindings.has(key)) { seenFindings.add(key); findings.command.push(reason) }
        }
      }
    }

    // Highest-specificity reason first: command, then secret, then outside.
    result.reasons = [...findings.command, ...findings.secret, ...findings.outside]
    result.block = result.reasons.length > 0
    return result
  } catch {
    return { block: false, reasons: [], tool: '' }
  }
}

export function formatGuardDenial(result) {
  const reasons = Array.isArray(result?.reasons) ? result.reasons : []
  const messages = []
  for (const reason of reasons) {
    if (reason && typeof reason.message === 'string' && reason.message && !messages.includes(reason.message)) messages.push(reason.message)
  }
  const reason = (messages.join(' ') || 'Щит: вызов инструмента заблокирован.').slice(0, 1000)
  return { reason, info: { name: PLUGIN_ID, code: 'SHIELD_BLOCKED', reason } }
}

export function createGuard({ getConfig, resolveCwd, onBlock } = {}) {
  return function dshShieldGuard(exec) {
    try {
      let config
      try { config = typeof getConfig === 'function' ? getConfig() : DEFAULT_CONFIG } catch { config = DEFAULT_CONFIG }
      if (config && config.enabled === false) return undefined
      let cwd = ''
      try { cwd = typeof resolveCwd === 'function' ? resolveCwd(exec) : '' } catch { cwd = '' }
      const input = { name: own(exec, 'name'), arguments: own(exec, 'arguments'), cwd }
      const result = evaluateToolCall(input, config)
      if (!result.block) return undefined
      const denial = formatGuardDenial(result)
      if (typeof onBlock === 'function') {
        try { onBlock({ exec, result, denial }) } catch {}
      }
      return denial
    } catch {
      return undefined
    }
  }
}

// ── Tool output masking and post-execute helper ────────────────────────────

export function processPostExecute(decision, result, rawConfig = DEFAULT_CONFIG) {
  try {
    const config = normalizeConfig(rawConfig)
    if (!config.enabled || !config.maskOutput) return { decision, changed: false, count: 0, kinds: [] }
    if (!isObjectLike(decision) || decision.kind !== 'accept') return { decision, changed: false, count: 0, kinds: [] }
    const hasValue = Object.prototype.hasOwnProperty.call(decision, 'value') && decision.value !== undefined
    const hasDecisionContent = Array.isArray(decision.content)
    if (hasValue && !hasDecisionContent) return { decision, changed: false, count: 0, kinds: [] }
    const blocks = hasDecisionContent ? decision.content : (Array.isArray(result?.content) ? result.content : null)
    if (!blocks) return { decision, changed: false, count: 0, kinds: [] }
    let changed = false
    let count = 0
    const kinds = []
    const seen = new Set()
    const newBlocks = blocks.map((block) => {
      if (!isObjectLike(block) || block.type !== 'text' || typeof block.text !== 'string') return block
      const masked = maskSecrets(block.text)
      if (masked.count > 0 && masked.text !== block.text) {
        changed = true
        count += masked.count
        for (const kind of masked.kinds) if (!seen.has(kind)) { seen.add(kind); kinds.push(kind) }
        return { ...block, text: masked.text }
      }
      return block
    })
    if (!changed) return { decision, changed: false, count: 0, kinds: [] }
    const nextDecision = { ...decision, kind: 'accept', content: newBlocks }
    return { decision: nextDecision, changed: true, count, kinds }
  } catch {
    return { decision, changed: false, count: 0, kinds: [] }
  }
}

export function createPostExecuteHandler({ getConfig, onMask } = {}) {
  return async function dshShieldPostExecute(exec, result, next) {
    const decision = await next()
    try {
      let config
      try { config = typeof getConfig === 'function' ? getConfig() : DEFAULT_CONFIG } catch { config = DEFAULT_CONFIG }
      const outcome = processPostExecute(decision, result, config)
      if (!outcome.changed) return decision
      if (typeof onMask === 'function') {
        try { onMask({ exec, count: outcome.count, kinds: outcome.kinds }) } catch {}
      }
      return outcome.decision
    } catch {
      return decision
    }
  }
}

// ── Journal entries (never store raw tool content or secrets) ──────────────

function newId() {
  try { return randomUUID() } catch { return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` }
}

function cleanLine(value, max) {
  const text = safeString(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > max ? text.slice(0, max) : text
}

export function createLogEntry(input = {}) {
  const src = isObjectLike(input) ? input : {}
  const kind = LOG_KINDS.includes(src.kind) ? src.kind : 'command'
  const rawSummary = safeString(src.summary)
  let summary = rawSummary
  try { summary = maskSecrets(rawSummary).text } catch {}
  summary = cleanLine(summary, 2000)
  if (summary.length > 240) summary = summary.slice(0, 239) + '…'
  const time = Number.isFinite(src.time) ? Number(src.time) : Date.now()
  return {
    id: typeof src.id === 'string' && src.id ? src.id.slice(0, 80) : newId(),
    time,
    kind,
    tool: cleanLine(src.tool, 80),
    sessionId: cleanLine(src.sessionId, 120),
    summary,
  }
}

export function blockLogEntry(result, info = {}) {
  const reasons = Array.isArray(result?.reasons) ? result.reasons : []
  const primary = reasons[0] || { rule: 'outside', message: 'Щит: вызов инструмента заблокирован.' }
  const summary = reasons.map((r) => safeString(r.message)).filter(Boolean).join(' ') || primary.message
  return createLogEntry({
    id: newId(),
    time: Number.isFinite(info.time) ? info.time : Date.now(),
    kind: primary.rule,
    tool: info.tool,
    sessionId: info.sessionId,
    summary,
  })
}

export function maskLogEntry(count, kinds, info = {}) {
  const list = Array.isArray(kinds) ? kinds.map((k) => safeString(k)).filter(Boolean) : []
  const summary = `Скрыто секретов: ${Number(count) || 0}${list.length ? ` (${list.join(', ')})` : ''}.`
  return createLogEntry({
    id: newId(),
    time: Number.isFinite(info.time) ? info.time : Date.now(),
    kind: 'mask',
    tool: info.tool,
    sessionId: info.sessionId,
    summary,
  })
}
