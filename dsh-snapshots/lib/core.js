// Pure rules of "Снимки" (dsh-snapshots): limits, excluded paths, path safety,
// command normalization and small formatters. No I/O, no git, no DSH imports,
// so every rule here is covered by plain node:test unit tests.
import path from 'node:path'

export const PLUGIN_ID = 'dsh-snapshots'
export const VERSION = '1.0.3'
export const API_PREFIX = '/api/dsh-snapshots'

export const LIMITS = Object.freeze({
  /** Files larger than this are skipped (never snapshotted). */
  maxFileBytes: 4 * 1024 * 1024,
  /** Sum of included file bytes above this fails the snapshot. */
  maxTotalBytes: 128 * 1024 * 1024,
  /** More included files than this fails the snapshot. */
  maxFiles: 20000,
  maxCommandLength: 500,
  /** Kept tail of the test process output. */
  maxOutputBytes: 32 * 1024,
  testTimeoutMs: 10 * 60 * 1000,
  gitTimeoutMs: 120 * 1000,
  branchTimeoutMs: 2000,
  /** Snapshot cards returned by the API to the client. */
  maxSnapshotsReturned: 60,
  /** Snapshot cards shown in the UI. */
  maxSnapshotsShown: 30,
  /** `POST /clear` and `POST /rollback` must carry confirm: true. */
  confirmWindowMs: 5000,
  httpBodyLimitBytes: 64 * 1024,
  /** Temp files written by rollback next to restored files; never snapshotted. */
  tempPrefix: '.dsh-snapshots.tmp-',
})

export const SNAPSHOT_KINDS = Object.freeze(['auto', 'manual', 'safety'])

export const KIND_LABELS = Object.freeze({
  auto: 'Авто перед ходом агента',
  manual: 'Вручную',
  safety: 'Перед откатом',
})

/** Directory names excluded at any depth (compared case-insensitively). */
export const EXCLUDED_DIRS = Object.freeze([
  '.git', 'node_modules', '.venv', 'venv', '__pycache__', '.pytest_cache',
  '.mypy_cache', '.cache', '.next', '.nuxt', '.turbo',
])

/** Exact file names excluded at any depth (compared case-insensitively). */
export const EXCLUDED_FILES = Object.freeze([
  '.git', '.npmrc', '.netrc', '.git-credentials',
])

const SECRET_FILE_PATTERNS = [
  /^\.env(\.|$)/, // .env, .env.local, .env.production, .env.example — none are touched
  /\.(pem|key|p12|pfx|ppk)$/,
  /^id_(rsa|ed25519|ecdsa|dsa)/, // id_rsa, id_rsa.pub, id_ed25519, ...
]

export class SnapshotError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'SnapshotError'
    this.code = code
    this.status = status
  }
}

function lower(value) {
  return String(value).toLowerCase()
}

/** True for a directory name that must never be walked (`.git`, `node_modules`, ...). */
export function isExcludedDirName(name) {
  const value = lower(name)
  if (EXCLUDED_DIRS.includes(value)) return true
  // A directory named like a secret (for example `.env.d`) is left alone too.
  return isExcludedFileName(name)
}

/** True for a file name that must never enter a snapshot. */
export function isExcludedFileName(name) {
  const value = lower(name)
  if (EXCLUDED_FILES.includes(value)) return true
  if (value.startsWith(LIMITS.tempPrefix)) return true
  for (const pattern of SECRET_FILE_PATTERNS) if (pattern.test(value)) return true
  return false
}

/**
 * Validate a git tree path: forward slashes only, relative, no empty/`.`/`..`
 * segments, no NUL, no drive or UNC prefix. Returns the path or null.
 */
export function safeRelPath(rel) {
  if (typeof rel !== 'string' || rel.length === 0 || rel.length > 4096) return null
  if (rel.includes('\0') || rel.includes('\\')) return null
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel)) return null
  const parts = rel.split('/')
  for (const part of parts) {
    if (part === '' || part === '.' || part === '..') return null
    // Control characters are legal in POSIX names but we refuse to restore them:
    // they are a classic way to hide dangerous paths in logs and UI.
    if (/[\u0000-\u001f]/.test(part)) return null
  }
  return rel
}

/**
 * A path is managed when it is safe and none of its segments is excluded.
 * Rollback only ever deletes or writes managed paths.
 */
export function isManagedRelPath(rel) {
  const safe = safeRelPath(rel)
  if (safe === null) return false
  const parts = safe.split('/')
  for (let index = 0; index < parts.length; index += 1) {
    const last = index === parts.length - 1
    if (last) {
      if (isExcludedFileName(parts[index])) return false
    } else if (isExcludedDirName(parts[index])) {
      return false
    }
  }
  return true
}

/**
 * Resolve a normalized relative path strictly inside `rootAbs`. Returns the
 * absolute native path, or null when the path would escape the root.
 */
export function resolveInside(rootAbs, rel) {
  const safe = safeRelPath(rel)
  if (safe === null) return null
  const root = path.resolve(rootAbs)
  const target = path.resolve(root, ...safe.split('/'))
  const caseInsensitive = process.platform === 'win32'
  const fold = (value) => (caseInsensitive ? value.toLowerCase() : value)
  const prefix = fold(root.endsWith(path.sep) ? root : root + path.sep)
  const folded = fold(target)
  if (folded === fold(root) || !folded.startsWith(prefix)) return null
  return target
}

/**
 * A whole drive/filesystem root or the user's home directory is never a
 * snapshot project: a rollback there could touch unrelated files.
 */
export function isForbiddenProjectDir(resolved, homeDir) {
  const normalize = (value) => {
    const absolute = path.resolve(String(value || '.'))
    let out = absolute
    while (out.length > 1 && (out.endsWith(path.sep) || out.endsWith('/') || out.endsWith('\\'))) out = out.slice(0, -1)
    // On Windows `D:\` normalizes to `D:` exactly like the drive root.
    return process.platform === 'win32' ? out.toLowerCase() : out
  }
  const target = normalize(resolved)
  if (!target) return true
  const root = path.parse(path.resolve(String(resolved))).root
  if (target === normalize(root)) return true
  if (/^[a-z]:$/.test(target) || target === '/') return true
  if (homeDir && target === normalize(homeDir)) return true
  return false
}

/**
 * Normalize the test command: trim, NUL-free, at most 500 characters. An empty
 * string clears the command. Returns { ok: true, command } or { ok: false, message }.
 */
export function normalizeTestCommand(value, maxLength = LIMITS.maxCommandLength) {
  if (typeof value !== 'string') return { ok: false, message: 'Команда тестов должна быть строкой.' }
  if (value.includes('\0')) return { ok: false, message: 'Команда тестов содержит недопустимый символ.' }
  const command = value.replace(/\r\n?/g, '\n').trim()
  if (command.length === 0) return { ok: true, command: '' }
  if (command.length > maxLength) return { ok: false, message: 'Команда тестов слишком длинная: максимум ' + maxLength + ' символов.' }
  return { ok: true, command }
}

/** Keep the last `maxBytes` bytes without cutting a UTF-8 sequence in half. */
export function tailBytes(buffer, maxBytes) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  if (buf.length <= maxBytes) return buf
  let start = buf.length - maxBytes
  while (start < buf.length && (buf[start] & 0xc0) === 0x80) start += 1
  return buf.subarray(start)
}

export function formatBytes(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value < 0) return '0 Б'
  if (value < 1024) return Math.round(value) + ' Б'
  if (value < 1024 * 1024) return (value / 1024).toFixed(value < 10240 ? 1 : 0).replace('.', ',') + ' КБ'
  return (value / (1024 * 1024)).toFixed(1).replace('.', ',') + ' МБ'
}

/** Short, single-line error text safe to store in state.json and show in UI. */
export function briefError(error, limit = 300) {
  let text = ''
  if (error && typeof error.message === 'string') text = error.message
  else text = String(error == null ? '' : error)
  text = text.replace(/\s+/g, ' ').trim()
  // Git sometimes appends hints; keep only the first sentence-sized chunk.
  if (text.length > limit) text = text.slice(0, limit - 1) + '…'
  return text
}

const SNAPSHOT_ID_RE = /^[0-9a-f]{40}$/

export function isSnapshotId(value) {
  return typeof value === 'string' && SNAPSHOT_ID_RE.test(value)
}

export function isTreeId(value) {
  return typeof value === 'string' && SNAPSHOT_ID_RE.test(value)
}

export function normalizeKind(kind) {
  return SNAPSHOT_KINDS.includes(kind) ? kind : 'manual'
}

export { KIND_LABELS as DEFAULT_LABELS }
