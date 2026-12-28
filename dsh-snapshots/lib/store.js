// Storage half of "Снимки" (dsh-snapshots): a shadow git repository per project
// under ~/.dsh/dsh-snapshots/repos/<sha256(realpath(cwd))>, state.json with
// settings and snapshot metadata, safe byte-for-byte rollback with an automatic
// safety snapshot, auto snapshots and background test runs.
//
// The project's own .git is never written: every shadow git call uses
// `--git-dir=<repoDir>` (plumbing only), and the only read of the project repo
// is `git -C <cwd> rev-parse --abbrev-ref HEAD` for the branch chip.
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {
  DEFAULT_LABELS,
  LIMITS,
  SnapshotError,
  briefError,
  isExcludedDirName,
  isExcludedFileName,
  isForbiddenProjectDir,
  isManagedRelPath,
  isSnapshotId,
  normalizeKind,
  normalizeTestCommand,
  resolveInside,
  safeRelPath,
  tailBytes,
} from './core.js'

const IS_WIN = process.platform === 'win32'
const SHA_RE = /^[0-9a-f]{40,64}$/
const PROJECT_KEY_RE = /^[0-9a-f]{64}$/

/** Resolve the plugin data directory; explicit option, env override, then ~/.dsh/dsh-snapshots. */
export function resolveDataDir(explicit) {
  const pick = typeof explicit === 'string' && explicit.trim() !== ''
    ? explicit
    : String(process.env.DSH_SNAPSHOTS_DIR || '').trim()
  return path.resolve(pick || path.join(os.homedir(), '.dsh', 'dsh-snapshots'))
}

/** Project key: sha256 of the canonical absolute project path. */
export function projectKey(realCwd) {
  return crypto.createHash('sha256').update(String(realCwd)).digest('hex')
}

/** Branch for the UI chip; any git failure means "no git", never an error. */
export async function detectBranch(cwd, options = {}) {
  const res = await runGit({ gitBin: options.gitBin || 'git' }, ['-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD'], {
    cwd,
    timeoutMs: options.timeoutMs || LIMITS.branchTimeoutMs,
    maxOutputBytes: 64 * 1024,
  })
  if (res.code !== 0) return { git: false, branch: '' }
  const branch = (res.stdout.toString('utf8').trim().split(/\r?\n/)[0] || '').trim()
  return { git: true, branch: branch.slice(0, 120) }
}

// ── Low-level helpers ───────────────────────────────────────────────────────

/** Run git without a shell; stdin/stdout/stderr are buffers. */
function runGit(engine, args, options = {}) {
  return new Promise((resolve) => {
    const {
      cwd,
      env,
      input,
      timeoutMs = LIMITS.gitTimeoutMs,
      maxOutputBytes = LIMITS.maxTotalBytes + 32 * 1024 * 1024,
    } = options
    const baseEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', ...(env || {}) }
    let child
    try {
      child = spawn(engine.gitBin || 'git', args, { cwd, env: baseEnv, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (error) {
      resolve({ code: -1, stdout: Buffer.alloc(0), stderr: Buffer.alloc(0), timedOut: false, truncated: false, errorMessage: briefError(error) })
      return
    }
    const out = []
    const err = []
    let outKept = 0
    let errKept = 0
    let truncated = false
    let settled = false
    let timer = null
    const finish = (extra) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve({
        code: typeof extra.code === 'number' ? extra.code : -1,
        signal: extra.signal || null,
        timedOut: Boolean(extra.timedOut),
        truncated,
        stdout: Buffer.concat(out),
        stderr: Buffer.concat(err),
        errorMessage: extra.errorMessage || null,
      })
    }
    timer = setTimeout(() => {
      try { child.kill() } catch {}
      const guard = setTimeout(() => finish({ code: -1, timedOut: true }), 1500)
      guard.unref?.()
    }, Math.max(100, timeoutMs))
    timer.unref?.()
    child.stdout?.on('data', (chunk) => {
      if (outKept + chunk.length > maxOutputBytes) {
        const room = Math.max(0, maxOutputBytes - outKept)
        if (room > 0) { out.push(chunk.subarray(0, room)); outKept += room }
        truncated = true
        return
      }
      out.push(chunk)
      outKept += chunk.length
    })
    child.stderr?.on('data', (chunk) => {
      if (errKept >= 1024 * 1024) return
      err.push(chunk)
      errKept += chunk.length
    })
    child.stdin?.on('error', () => {})
    child.on('error', (error) => finish({ code: -1, errorMessage: briefError(error) }))
    child.on('close', (code, signal) => finish({ code: code == null ? -1 : code, signal }))
    try { child.stdin?.end(input === undefined ? undefined : input) } catch {}
  })
}

function gitDetail(res) {
  if (!res) return ''
  if (res.errorMessage) return ': ' + res.errorMessage
  if (res.timedOut) return ': превышено время ожидания'
  const text = (res.stderr && res.stderr.length ? res.stderr.toString('utf8') : res.stdout ? res.stdout.toString('utf8') : '').trim()
  const first = text.split(/\r?\n/).find((line) => line.trim().length > 0) || ''
  return first ? ': ' + briefError(first, 200) : ''
}

class RetryScan extends Error {}

/**
 * Spawn the saved shell command as given, never interpolating anything else.
 * On Windows the user command travels as one argument wrapped in a single pair
 * of quotes and passed verbatim to `cmd.exe /d /s /c` (cmd strips that outer
 * pair itself). Passing it unquoted would let cmd split on the quotes inside
 * e.g. `node -e "…"`; this is also the argument shape Node uses for shell mode.
 */
function spawnTestProcess(command, cwd) {
  const stdio = ['ignore', 'pipe', 'pipe']
  if (IS_WIN) {
    return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', '"' + command + '"'], {
      cwd,
      windowsHide: true,
      windowsVerbatimArguments: true,
      stdio,
      env: { ...process.env },
    })
  }
  return spawn('/bin/sh', ['-lc', command], { cwd, windowsHide: true, stdio, env: { ...process.env }, detached: true })
}

function killProcessTree(child) {
  if (!child) return
  try {
    if (IS_WIN) {
      if (child.pid) {
        const killer = spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
        killer.on('error', () => {})
        killer.unref?.()
      } else {
        child.kill()
      }
    } else {
      try { process.kill(-child.pid, 'SIGKILL') } catch { child.kill('SIGKILL') }
    }
  } catch { try { child.kill() } catch {} }
}

// ── Defaults / normalization ────────────────────────────────────────────────

function emptyState() {
  return { version: 1, autoSnapshot: true, projects: {} }
}

function normalizeSnapshotRecord(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (!isSnapshotId(raw.id) || !isSnapshotId(raw.tree)) return null
  const kind = normalizeKind(raw.kind)
  const createdAt = Number.isFinite(raw.createdAt) && raw.createdAt > 0 ? raw.createdAt : 0
  const label = typeof raw.label === 'string' && raw.label.trim() !== '' ? raw.label.trim().slice(0, 80) : DEFAULT_LABELS[kind]
  return {
    id: raw.id,
    short: raw.id.slice(0, 7),
    tree: raw.tree,
    createdAt,
    kind,
    label,
    fileCount: Number.isInteger(raw.fileCount) && raw.fileCount >= 0 ? raw.fileCount : 0,
    bytes: Number.isFinite(raw.bytes) && raw.bytes >= 0 ? raw.bytes : 0,
  }
}

function normalizeLastRun(raw) {
  if (!raw || typeof raw !== 'object') return null
  const status = ['running', 'passed', 'failed', 'timeout', 'error'].includes(raw.status) ? raw.status : 'error'
  return {
    status,
    command: typeof raw.command === 'string' ? raw.command.slice(0, 1000) : '',
    exitCode: Number.isInteger(raw.exitCode) ? raw.exitCode : null,
    startedAt: Number.isFinite(raw.startedAt) ? raw.startedAt : 0,
    endedAt: Number.isFinite(raw.endedAt) ? raw.endedAt : null,
    durationMs: Number.isFinite(raw.durationMs) ? raw.durationMs : null,
    output: typeof raw.output === 'string' ? raw.output : '',
    error: typeof raw.error === 'string' ? raw.error.slice(0, 300) : null,
  }
}

function normalizeProjectRecord(raw, cwd) {
  const snapshots = []
  const seen = new Set()
  if (Array.isArray(raw && raw.snapshots)) {
    for (const item of raw.snapshots) {
      const snapshot = normalizeSnapshotRecord(item)
      if (snapshot && !seen.has(snapshot.id)) { seen.add(snapshot.id); snapshots.push(snapshot) }
    }
  }
  return {
    cwd: cwd || (raw && typeof raw.cwd === 'string' ? raw.cwd : ''),
    testCommand: raw && typeof raw.testCommand === 'string' ? raw.testCommand.slice(0, LIMITS.maxCommandLength + 10) : '',
    snapshots,
    lastRun: normalizeLastRun(raw && raw.lastRun),
  }
}

// ── File scanning ───────────────────────────────────────────────────────────

/**
 * Walk the project and return the managed regular files: no symlinks, no
 * excluded directories, no secret/key files, no files over the per-file limit.
 * Throws SnapshotError('too-large') as soon as the total or count limit is
 * exceeded, before any git object is written.
 */
export async function scanProject(cwd, limits = LIMITS) {
  const files = []
  const skipped = { symlinks: 0, excludedDirs: 0, secrets: 0, large: 0, special: 0 }
  let bytes = 0

  async function consider(name, rel) {
    if (isExcludedFileName(name)) { skipped.secrets += 1; return }
    let st
    try { st = await fsp.lstat(path.join(cwd, ...rel.split('/'))) } catch (error) {
      if (error.code === 'ENOENT') return
      throw new SnapshotError('unreadable', 'Не удалось прочитать файл проекта «' + rel + '». Проверьте права доступа.', 400)
    }
    if (st.isSymbolicLink()) { skipped.symlinks += 1; return }
    if (!st.isFile()) { skipped.special += 1; return }
    if (st.size > limits.maxFileBytes) { skipped.large += 1; return }
    if (files.length >= limits.maxFiles) {
      throw new SnapshotError('too-large', 'Проект слишком большой для снимка: больше ' + limits.maxFiles + ' файлов (без исключённых).', 400)
    }
    if (bytes + st.size > limits.maxTotalBytes) {
      throw new SnapshotError('too-large', 'Проект слишком большой для снимка: больше ' + Math.round(limits.maxTotalBytes / (1024 * 1024)) + ' МБ (без исключённых).', 400)
    }
    files.push({ rel, size: st.size })
    bytes += st.size
  }

  async function walk(absDir, relDir) {
    let entries
    try { entries = await fsp.readdir(absDir, { withFileTypes: true }) } catch (error) {
      if (error.code === 'ENOENT') return
      throw new SnapshotError('unreadable', 'Не удалось прочитать папку проекта «' + (relDir || '.') + '». Проверьте права доступа.', 400)
    }
    for (const entry of entries) {
      const name = entry.name
      const rel = relDir ? relDir + '/' + name : name
      if (entry.isSymbolicLink()) { skipped.symlinks += 1; continue }
      if (entry.isDirectory()) {
        if (isExcludedDirName(name)) { skipped.excludedDirs += 1; continue }
        let st = null
        try { st = await fsp.lstat(path.join(absDir, name)) } catch (error) { if (error.code === 'ENOENT') { skipped.symlinks += 1; continue } throw error }
        if (st.isSymbolicLink()) { skipped.symlinks += 1; continue }
        if (!st.isDirectory()) continue
        await walk(path.join(absDir, name), rel)
        continue
      }
      // Regular files, but also unknown dirent types (resolved with lstat in consider()).
      await consider(name, rel)
    }
  }

  await walk(cwd, '')
  files.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0))
  return { files, bytes, skipped }
}

// ── Restore helpers ─────────────────────────────────────────────────────────

async function ensureParentDirs(cwd, rel) {
  const parts = rel.split('/')
  let current = cwd
  for (let index = 0; index < parts.length - 1; index += 1) {
    current = path.join(current, parts[index])
    let st = null
    try { st = await fsp.lstat(current) } catch (error) { if (error.code !== 'ENOENT') throw error }
    if (!st) { await fsp.mkdir(current, { mode: 0o755 }); continue }
    if (st.isSymbolicLink()) {
      throw new SnapshotError('rollback-conflict', 'Путь восстановления проходит через символическую ссылку: ' + parts.slice(0, index + 1).join('/') + '.', 409)
    }
    if (st.isDirectory()) continue
    if (st.isFile()) {
      // A managed file sits where the target tree wants a directory: replace it.
      await fsp.unlink(current)
      await fsp.mkdir(current, { mode: 0o755 })
      continue
    }
    throw new SnapshotError('rollback-conflict', 'Не удалось создать папку для восстановления файла: ' + parts.slice(0, index + 1).join('/') + '.', 409)
  }
}

async function writeRestoredFile(cwd, rel, data) {
  const target = resolveInside(cwd, rel)
  if (!target) throw new SnapshotError('corrupt-snapshot', 'Снимок содержит недопустимый путь.', 500)
  await ensureParentDirs(cwd, rel)
  let st = null
  try { st = await fsp.lstat(target) } catch (error) { if (error.code !== 'ENOENT') throw error }
  if (st) {
    if (st.isSymbolicLink()) {
      // Replace the link itself; never open or write through it (it could point at .env).
      await fsp.unlink(target)
    } else if (st.isDirectory()) {
      try { await fsp.rmdir(target) } catch {
        throw new SnapshotError('rollback-conflict', 'Не удалось восстановить «' + rel + '»: на месте файла находится папка с файлами.', 409)
      }
    } else if (!st.isFile()) {
      await fsp.unlink(target)
    }
  }
  const dir = path.dirname(target)
  const tmp = path.join(dir, LIMITS.tempPrefix + process.pid + '-' + crypto.randomBytes(6).toString('hex'))
  try {
    await fsp.writeFile(tmp, data, { mode: 0o644, flag: 'wx' })
    await fsp.rename(tmp, target)
  } catch (error) {
    await fsp.rm(tmp, { force: true }).catch(() => {})
    throw new SnapshotError('rollback-failed', 'Не удалось записать файл «' + rel + '»: ' + briefError(error, 160), 500)
  }
}

async function pruneEmptyDirs(cwd, removedRels) {
  const dirs = new Set()
  for (const rel of removedRels) {
    const parts = rel.split('/')
    for (let index = 1; index < parts.length; index += 1) dirs.add(parts.slice(0, index).join('/'))
  }
  const ordered = [...dirs].sort((a, b) => b.split('/').length - a.split('/').length)
  const rootPrefix = cwd.endsWith(path.sep) ? cwd : cwd + path.sep
  for (const rel of ordered) {
    const abs = resolveInside(cwd, rel)
    if (!abs) continue
    let current = abs
    while (current !== cwd) {
      try { await fsp.rmdir(current) } catch { break }
      const parent = path.dirname(current)
      if (parent === current || !parent.startsWith(rootPrefix)) break
      current = parent
    }
  }
}

// ── Engine ──────────────────────────────────────────────────────────────────

export class SnapshotsEngine {
  constructor(options = {}) {
    this.dataDir = resolveDataDir(options.dataDir)
    this.reposDir = path.join(this.dataDir, 'repos')
    this.stateFile = path.join(this.dataDir, 'state.json')
    this.gitBin = options.gitBin || 'git'
    this.now = typeof options.now === 'function' ? options.now : () => Date.now()
    this.homeDir = options.homeDir || os.homedir()
    this.testTimeoutMs = Number(options.testTimeoutMs) > 0 ? Number(options.testTimeoutMs) : LIMITS.testTimeoutMs
    this.limits = { ...LIMITS, ...(options.limits || {}) }
    this._chain = Promise.resolve()
    this._state = null
    this._loading = null
    this._running = new Map()
    this._runDone = new Map()
    this._lastAutoError = null
    this._random = typeof options.random === 'function' ? options.random : () => crypto.randomBytes(12).toString('hex')
  }

  /** One async mutex for every state/git operation: snapshot, rollback, clear, auto, state. */
  _lock(fn) {
    const run = this._chain.then(fn, fn)
    this._chain = run.then(() => undefined, () => undefined)
    return run
  }

  // ── state.json ────────────────────────────────────────────────────────────

  _ensureState() {
    if (this._state) return Promise.resolve(this._state)
    if (!this._loading) {
      this._loading = this._loadState().catch((error) => { this._loading = null; throw error })
    }
    return this._loading
  }

  async _loadState() {
    await fsp.mkdir(this.dataDir, { recursive: true })
    let raw = null
    try { raw = await fsp.readFile(this.stateFile, 'utf8') } catch { raw = null }
    let parsed = null
    if (raw !== null) {
      try { parsed = JSON.parse(raw.replace(/^\uFEFF/, '')) } catch { parsed = null }
    }
    const valid = parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      && parsed.projects !== null && typeof parsed.projects === 'object' && !Array.isArray(parsed.projects)
    if (raw !== null && !valid) {
      // Damaged state file: keep it aside, never crash, start clean.
      try { await fsp.rename(this.stateFile, this.stateFile + '.bak') } catch {}
    }
    const state = emptyState()
    if (valid) {
      state.autoSnapshot = parsed.autoSnapshot !== false
      for (const [key, value] of Object.entries(parsed.projects)) {
        if (!PROJECT_KEY_RE.test(key) || !value || typeof value !== 'object') continue
        const record = normalizeProjectRecord(value, typeof value.cwd === 'string' ? value.cwd : '')
        if (record.lastRun && record.lastRun.status === 'running') {
          // A run that was still "running" when DSH stopped cannot have survived.
          record.lastRun = {
            ...record.lastRun,
            status: 'error',
            exitCode: null,
            endedAt: record.lastRun.endedAt || this.now(),
            durationMs: record.lastRun.durationMs == null ? null : record.lastRun.durationMs,
            error: 'Запуск тестов был прерван перезапуском DSH.',
          }
        }
        state.projects[key] = record
      }
    }
    this._state = state
    return state
  }

  async _saveState() {
    await fsp.mkdir(this.dataDir, { recursive: true })
    const data = JSON.stringify(this._state, null, 2) + '\n'
    const tmp = this.stateFile + '.tmp-' + process.pid + '-' + crypto.randomBytes(4).toString('hex')
    await fsp.writeFile(tmp, data, 'utf8')
    try { await fsp.rename(tmp, this.stateFile) } catch (error) {
      await fsp.rm(tmp, { force: true }).catch(() => {})
      throw error
    }
  }

  _projectRecord(project) {
    let record = this._state.projects[project.key]
    if (!record) {
      record = { cwd: project.cwd, testCommand: '', snapshots: [], lastRun: null }
      this._state.projects[project.key] = record
    }
    if (!record.cwd) record.cwd = project.cwd
    return record
  }

  /** Validate a raw cwd from a session and derive the shadow repo coordinates. */
  project(rawCwd) {
    if (typeof rawCwd !== 'string' || rawCwd.trim() === '') {
      throw new SnapshotError('no-project', 'Не удалось определить папку проекта для сессии.', 400)
    }
    let real
    try { real = fs.realpathSync.native ? fs.realpathSync.native(rawCwd) : fs.realpathSync(rawCwd) } catch {
      throw new SnapshotError('no-project', 'Папка проекта не найдена или недоступна.', 400)
    }
    let stat
    try { stat = fs.statSync(real) } catch { throw new SnapshotError('no-project', 'Папка проекта недоступна.', 400) }
    if (!stat.isDirectory()) throw new SnapshotError('no-project', 'Папка проекта недоступна.', 400)
    if (isForbiddenProjectDir(real, this.homeDir)) {
      throw new SnapshotError('forbidden-project', 'Корневую папку, диск или домашний каталог целиком снимать нельзя. Откройте проект внутри них.', 400)
    }
    const key = projectKey(real)
    return { cwd: real, key, repoDir: path.join(this.reposDir, key), name: path.basename(real) || real }
  }

  // ── Shadow git plumbing ───────────────────────────────────────────────────

  _git(project, args, options = {}) {
    return runGit(this, ['--git-dir=' + project.repoDir, ...args], { cwd: project.cwd, ...options })
  }

  async _ensureRepo(project) {
    let repoStat = null
    try { repoStat = await fsp.lstat(project.repoDir) } catch (error) { if (error.code !== 'ENOENT') throw error }
    if (repoStat) {
      if (repoStat.isSymbolicLink() || !repoStat.isDirectory()) {
        throw new SnapshotError('storage-failed', 'Хранилище снимков повреждено: путь теневого репозитория занят посторонним объектом.', 500)
      }
      if (fs.existsSync(path.join(project.repoDir, 'HEAD'))) return
    }
    await fsp.mkdir(this.reposDir, { recursive: true })
    const res = await runGit(this, ['init', '--bare', '--quiet', project.repoDir], { cwd: this.dataDir })
    if (res.code !== 0 || !fs.existsSync(path.join(project.repoDir, 'HEAD'))) {
      throw new SnapshotError('git-failed', 'Не удалось создать теневое хранилище снимков' + gitDetail(res), 500)
    }
  }

  async _hashFiles(project, files) {
    const hashes = new Map()
    const plain = []
    const odd = []
    for (const file of files) (file.rel.includes('\n') ? odd : plain).push(file)
    if (plain.length > 0) {
      const input = plain.map((file) => file.rel).join('\n') + '\n'
      const res = await this._git(project, ['hash-object', '-w', '--no-filters', '--stdin-paths'], {
        input,
        maxOutputBytes: plain.length * 66 + 4096,
      })
      if (res.code !== 0) {
        if (res.timedOut) throw new SnapshotError('git-failed', 'Хранилище снимков не ответило вовремя.', 500)
        if (/could not open|unable to open|No such file|does not exist/i.test(res.stderr.toString('utf8'))) throw new RetryScan()
        throw new SnapshotError('git-failed', 'Не удалось сохранить файлы снимка' + gitDetail(res), 500)
      }
      const lines = res.stdout.toString('utf8').split('\n').filter((line) => line.length > 0)
      if (lines.length !== plain.length) throw new SnapshotError('git-failed', 'Хранилище снимков вернуло неожиданный ответ.', 500)
      for (let index = 0; index < plain.length; index += 1) {
        if (!SHA_RE.test(lines[index])) throw new SnapshotError('git-failed', 'Хранилище снимков вернуло неожиданный ответ.', 500)
        hashes.set(plain[index].rel, lines[index])
      }
    }
    for (const file of odd) {
      let content
      try { content = await fsp.readFile(resolveInside(project.cwd, file.rel)) } catch (error) {
        if (error.code === 'ENOENT') throw new RetryScan()
        throw error
      }
      const res = await this._git(project, ['hash-object', '-w', '--no-filters', '--stdin'], { input: content })
      if (res.code !== 0) throw new SnapshotError('git-failed', 'Не удалось сохранить файл снимка' + gitDetail(res), 500)
      hashes.set(file.rel, res.stdout.toString('utf8').trim())
    }
    return hashes
  }

  async _writeTree(project, files, hashes) {
    const entries = files.map((file) => '100644 ' + hashes.get(file.rel) + '\t' + file.rel + '\0').join('')
    const indexFile = path.join(project.repoDir, 'index.tmp-' + process.pid + '-' + crypto.randomBytes(6).toString('hex'))
    try {
      const updated = await this._git(project, ['update-index', '--add', '-z', '--index-info'], {
        env: { GIT_INDEX_FILE: indexFile },
        input: entries,
      })
      if (updated.code !== 0) throw new SnapshotError('git-failed', 'Не удалось собрать индекс снимка' + gitDetail(updated), 500)
      const written = await this._git(project, ['write-tree'], { env: { GIT_INDEX_FILE: indexFile } })
      if (written.code !== 0) throw new SnapshotError('git-failed', 'Не удалось записать дерево снимка' + gitDetail(written), 500)
      const tree = written.stdout.toString('utf8').trim()
      if (!SHA_RE.test(tree)) throw new SnapshotError('git-failed', 'Хранилище снимков вернуло неожиданный идентификатор дерева.', 500)
      return tree
    } finally {
      await fsp.rm(indexFile, { force: true }).catch(() => {})
      await fsp.rm(indexFile + '.lock', { force: true }).catch(() => {})
    }
  }

  /** Build the tree of the current managed files without modifying the project. */
  async _buildTree(project) {
    await this._ensureRepo(project)
    let scan = await scanProject(project.cwd, this.limits)
    let hashes
    try {
      hashes = await this._hashFiles(project, scan.files)
    } catch (error) {
      if (!(error instanceof RetryScan)) throw error
      // A file disappeared between the scan and hashing (editor save, formatter):
      // rescan once and continue with the fresh list.
      scan = await scanProject(project.cwd, this.limits)
      hashes = await this._hashFiles(project, scan.files)
    }
    const tree = await this._writeTree(project, scan.files, hashes)
    return { tree, files: scan.files, bytes: scan.bytes, skipped: scan.skipped }
  }

  async _commitSnapshot(project, built, { kind, label, createdAt }) {
    const stamp = Math.floor(createdAt / 1000) + ' +0000'
    const env = {
      GIT_AUTHOR_NAME: 'DSH Snapshots', GIT_AUTHOR_EMAIL: 'snapshots@local',
      GIT_COMMITTER_NAME: 'DSH Snapshots', GIT_COMMITTER_EMAIL: 'snapshots@local',
      GIT_AUTHOR_DATE: stamp, GIT_COMMITTER_DATE: stamp,
    }
    const message = 'snapshot ' + kind + '\n\n' + (label || DEFAULT_LABELS[kind] || '') + '\n\nfiles: ' + built.files.length + '\nnonce: ' + this._random() + '\n'
    const res = await this._git(project, ['commit-tree', built.tree, '-m', message], { env })
    if (res.code !== 0) throw new SnapshotError('git-failed', 'Не удалось создать снимок' + gitDetail(res), 500)
    const id = res.stdout.toString('utf8').trim()
    if (!isSnapshotId(id)) throw new SnapshotError('git-failed', 'Хранилище снимков вернуло неожиданный идентификатор снимка.', 500)
    return {
      id,
      short: id.slice(0, 7),
      tree: built.tree,
      createdAt,
      kind,
      label: label || DEFAULT_LABELS[kind],
      fileCount: built.files.length,
      bytes: built.bytes,
    }
  }

  async _countChanged(project, fromTree, toTree) {
    if (fromTree === toTree) return 0
    const res = await this._git(project, ['diff-tree', '--no-renames', '-r', '--name-only', '-z', fromTree, toTree], { maxOutputBytes: 8 * 1024 * 1024 })
    if (res.code !== 0) throw new SnapshotError('git-failed', 'Не удалось сравнить снимки' + gitDetail(res), 500)
    return res.stdout.toString('utf8').split('\0').filter((item) => item.length > 0).length
  }

  async _readBlobs(project, shas) {
    const input = shas.map((sha) => sha + '\n').join('')
    const res = await this._git(project, ['cat-file', '--batch'], {
      input,
      maxOutputBytes: this.limits.maxTotalBytes + 32 * 1024 * 1024,
      timeoutMs: Math.max(this.limits.gitTimeoutMs, 120000),
    })
    if (res.code !== 0) throw new SnapshotError('corrupt-snapshot', 'Не удалось прочитать объекты снимка' + gitDetail(res), 500)
    const out = res.stdout
    const blobs = new Map()
    let offset = 0
    for (const sha of shas) {
      const lineEnd = out.indexOf(0x0a, offset)
      if (lineEnd < 0) throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: неожиданный ответ хранилища.', 500)
      const header = out.subarray(offset, lineEnd).toString('utf8').trim()
      const parts = header.split(' ')
      if (parts[0] !== sha || parts[1] !== 'blob' || !/^\d+$/.test(parts[2] || '')) {
        throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: объект файла не найден в хранилище.', 500)
      }
      const size = Number(parts[2])
      const start = lineEnd + 1
      const end = start + size
      if (!Number.isSafeInteger(size) || end > out.length) throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: объект файла обрезан.', 500)
      blobs.set(sha, out.subarray(start, end))
      offset = end + 1
    }
    if (res.truncated) throw new SnapshotError('corrupt-snapshot', 'Снимок слишком большой для чтения.', 500)
    return blobs
  }

  // ── Public operations ─────────────────────────────────────────────────────

  /**
   * Create a snapshot of the project's managed files. Returns
   * { created, snapshot, message }. When the tree equals the latest snapshot no
   * duplicate is stored and `message` is «Изменений нет».
   */
  async createSnapshot(project, options = {}) {
    const kind = normalizeKind(options.kind || 'manual')
    const label = typeof options.label === 'string' && options.label.trim() !== '' ? options.label.trim().slice(0, 80) : DEFAULT_LABELS[kind]
    return this._lock(async () => {
      await this._ensureState()
      const record = this._projectRecord(project)
      const built = await this._buildTree(project)
      const latest = record.snapshots[0] || null
      if (latest && latest.tree === built.tree) {
        return { created: false, snapshot: latest, message: 'Изменений нет', fileCount: built.files.length }
      }
      const snapshot = await this._commitSnapshot(project, built, { kind, label, createdAt: this.now() })
      record.snapshots.unshift(snapshot)
      await this._saveState()
      return { created: true, snapshot, message: 'Снимок сделан.', fileCount: built.files.length }
    })
  }

  /**
   * Auto snapshot before an agent turn: only when autoSnapshot is on and the
   * managed tree differs from the latest snapshot. Never duplicates a tree.
   */
  async autoSnapshot(project) {
    try {
      return await this._lock(async () => {
        await this._ensureState()
        if (!this._state.autoSnapshot) return { created: false, snapshot: null, message: 'Авто-снимок выключен.', skipped: 'disabled' }
        const record = this._projectRecord(project)
        const built = await this._buildTree(project)
        const latest = record.snapshots[0] || null
        if (latest && latest.tree === built.tree) {
          return { created: false, snapshot: latest, message: 'Изменений нет', skipped: 'unchanged' }
        }
        const snapshot = await this._commitSnapshot(project, built, { kind: 'auto', label: DEFAULT_LABELS.auto, createdAt: this.now() })
        record.snapshots.unshift(snapshot)
        await this._saveState()
        this._lastAutoError = null
        return { created: true, snapshot, message: 'Авто-снимок сделан.' }
      })
    } catch (error) {
      this._lastAutoError = briefError(error)
      throw error
    }
  }

  /** State for the UI. Never writes to the project; only reads the shadow repo. */
  async getState(project, options = {}) {
    const session = options.session && typeof options.session === 'object' ? options.session : { id: '', title: '' }
    return this._lock(async () => {
      await this._ensureState()
      const record = this._projectRecord(project)
      const latest = record.snapshots[0] || null
      let changedCount = null
      let warning = null
      if (latest) {
        try {
          const built = await this._buildTree(project)
          changedCount = await this._countChanged(project, latest.tree, built.tree)
        } catch (error) {
          // A project that outgrew the limits still shows its snapshots and can be cleared.
          warning = briefError(error)
        }
      }
      return {
        project: {
          cwd: project.cwd,
          name: project.name || path.basename(project.cwd),
          branch: typeof options.branch === 'string' ? options.branch : '',
          git: Boolean(options.git),
        },
        session: {
          id: typeof session.id === 'string' ? session.id : '',
          title: typeof session.title === 'string' ? session.title : '',
        },
        autoSnapshot: this._state.autoSnapshot,
        testCommand: record.testCommand || '',
        changedCount,
        latestSnapshotId: latest ? latest.id : null,
        snapshots: record.snapshots.slice(0, this.limits.maxSnapshotsReturned).map((snapshot) => ({ ...snapshot })),
        lastRun: record.lastRun ? { ...record.lastRun } : null,
        limits: {
          maxFileBytes: this.limits.maxFileBytes,
          maxTotalBytes: this.limits.maxTotalBytes,
          maxFiles: this.limits.maxFiles,
          testTimeoutMs: this.testTimeoutMs,
        },
        autoError: this._lastAutoError,
        warning,
      }
    })
  }

  /** True when the directory at `rel` (a target FILE path) holds only managed files. */
  async _directoryIsFullyManaged(cwd, rel, targetEntries) {
    const abs = resolveInside(cwd, rel)
    if (!abs) return false
    const entries = await fsp.readdir(abs, { withFileTypes: true }).catch(() => null)
    if (!entries) return false
    for (const entry of entries) {
      const childRel = rel + '/' + entry.name
      if (entry.isSymbolicLink()) return false
      if (entry.isDirectory()) {
        if (isExcludedDirName(entry.name)) return false
        if (!(await this._directoryIsFullyManaged(cwd, childRel, targetEntries))) return false
      } else if (entry.isFile()) {
        if (isExcludedFileName(entry.name) || !isManagedRelPath(childRel)) return false
        if (targetEntries.has(childRel)) return false
        const st = await fsp.lstat(path.join(abs, entry.name)).catch(() => null)
        if (!st || !st.isFile() || st.size > this.limits.maxFileBytes) return false
      } else {
        return false
      }
    }
    return true
  }

  /**
   * Restore managed files from a snapshot tree. Deletes only managed files that
   * are absent from the tree, never touches excluded paths, replaces symlinks
   * instead of writing through them, and verifies the result.
   */
  async _applyTree(project, tree) {
    const cwd = project.cwd
    const listed = await this._git(project, ['ls-tree', '-r', '-z', tree], { maxOutputBytes: 32 * 1024 * 1024 })
    if (listed.code !== 0) throw new SnapshotError('git-failed', 'Не удалось прочитать снимок' + gitDetail(listed), 500)
    const rows = listed.stdout.toString('utf8').split('\0').filter((row) => row.length > 0)
    const targetEntries = new Map()
    for (const row of rows) {
      const tab = row.indexOf('\t')
      if (tab < 0) throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: неожиданный формат дерева.', 500)
      const meta = row.slice(0, tab).split(' ')
      const rel = row.slice(tab + 1)
      const [mode, type, sha] = meta
      if (type !== 'blob' || (mode !== '100644' && mode !== '100755') || !SHA_RE.test(sha || '')) {
        throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: неожиданный тип файла.', 500)
      }
      if (safeRelPath(rel) === null || !isManagedRelPath(rel)) {
        throw new SnapshotError('corrupt-snapshot', 'Снимок содержит недопустимый путь — откат отменён без изменений.', 500)
      }
      if (targetEntries.has(rel)) throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: повторяющийся путь.', 500)
      targetEntries.set(rel, sha)
    }

    // Preflight: refuse before touching anything when a target path is blocked
    // by a directory holding files this rollback may not remove, or by a
    // symlinked ancestor directory.
    for (const rel of targetEntries.keys()) {
      const target = resolveInside(cwd, rel)
      if (!target) throw new SnapshotError('corrupt-snapshot', 'Снимок содержит недопустимый путь — откат отменён без изменений.', 500)
      let st = null
      try { st = await fsp.lstat(target) } catch (error) { if (error.code !== 'ENOENT') throw error }
      if (st && st.isDirectory()) {
        if (!(await this._directoryIsFullyManaged(cwd, rel, targetEntries))) {
          throw new SnapshotError('rollback-conflict', 'Не удалось восстановить «' + rel + '»: на месте файла находится папка с исключёнными или неотслеживаемыми файлами. Откат отменён без изменений.', 409)
        }
      }
      const parts = rel.split('/')
      for (let index = 1; index < parts.length; index += 1) {
        const ancestor = path.join(cwd, ...parts.slice(0, index))
        let ast = null
        try { ast = await fsp.lstat(ancestor) } catch (error) { if (error.code === 'ENOENT') break; throw error }
        if (ast.isSymbolicLink()) {
          throw new SnapshotError('rollback-conflict', 'Не удалось восстановить «' + rel + '»: путь проходит через символическую ссылку. Откат отменён без изменений.', 409)
        }
        if (!ast.isDirectory()) break
      }
    }

    // Read every target blob before deleting anything, so a damaged shadow repo
    // cannot leave the working copy half-restored.
    const uniqueShas = [...new Set(targetEntries.values())]
    const blobs = uniqueShas.length > 0 ? await this._readBlobs(project, uniqueShas) : new Map()
    for (const [rel, sha] of targetEntries) {
      if (!blobs.has(sha)) throw new SnapshotError('corrupt-snapshot', 'Снимок повреждён: не найден объект файла «' + rel + '».', 500)
    }

    const scan = await scanProject(cwd, this.limits)
    const current = new Set(scan.files.map((file) => file.rel))
    const removed = []
    for (const rel of current) {
      if (targetEntries.has(rel)) continue
      const abs = resolveInside(cwd, rel)
      if (!abs) continue
      let st = null
      try { st = await fsp.lstat(abs) } catch (error) { if (error.code === 'ENOENT') continue; throw error }
      // Only regular files that are still managed are deleted; never links/dirs.
      if (st.isSymbolicLink() || !st.isFile()) continue
      try { await fsp.unlink(abs) } catch (error) { if (error.code !== 'ENOENT') throw error }
      removed.push(rel)
    }
    await pruneEmptyDirs(cwd, removed)

    let written = 0
    for (const [rel, sha] of targetEntries) {
      await writeRestoredFile(cwd, rel, blobs.get(sha))
      written += 1
    }

    // Verify: the managed files must now reproduce exactly the target tree.
    const after = await this._buildTree(project)
    if (after.tree !== tree) {
      throw new SnapshotError('rollback-verify', 'После отката состояние управляемых файлов не совпало со снимком. Проверьте файлы проекта; текущее состояние перед откатом сохранено.', 500)
    }
    return { removed: removed.length, written }
  }

  /**
   * Roll back the managed files to a snapshot. Requires confirm === true, makes
   * a safety snapshot of the current state when it differs from the latest
   * snapshot, applies the target tree byte-for-byte and verifies it.
   */
  async rollback(project, snapshotId, options = {}) {
    if (options.confirm !== true) throw new SnapshotError('confirm-required', 'Откат нужно подтвердить: confirm: true.', 400)
    if (!isSnapshotId(snapshotId)) throw new SnapshotError('bad-request', 'Не указан снимок для отката.', 400)
    return this._lock(async () => {
      await this._ensureState()
      const record = this._projectRecord(project)
      const target = record.snapshots.find((snapshot) => snapshot.id === snapshotId)
      if (!target) throw new SnapshotError('not-found', 'Снимок не найден. Возможно, список снимков этого проекта был очищен.', 404)
      const built = await this._buildTree(project)
      if (built.tree === target.tree) {
        return { rolledBack: false, unchanged: true, message: 'Файлы уже совпадают со снимком.', safetySnapshotId: null, targetId: target.id, removed: 0, written: 0 }
      }
      let safety = null
      const latest = record.snapshots[0] || null
      if (!latest || latest.tree !== built.tree) {
        safety = await this._commitSnapshot(project, built, { kind: 'safety', label: DEFAULT_LABELS.safety, createdAt: this.now() })
        record.snapshots.unshift(safety)
        await this._saveState()
      }
      const applied = await this._applyTree(project, target.tree)
      return {
        rolledBack: true,
        unchanged: false,
        message: 'Файлы восстановлены из снимка.',
        safetySnapshotId: safety ? safety.id : null,
        targetId: target.id,
        removed: applied.removed,
        written: applied.written,
      }
    })
  }

  /** Remove the snapshot list of one project (and its shadow repo). Settings stay. */
  async clear(project, options = {}) {
    if (options.confirm !== true) throw new SnapshotError('confirm-required', 'Очистку нужно подтвердить: confirm: true.', 400)
    return this._lock(async () => {
      await this._ensureState()
      const record = this._projectRecord(project)
      const count = record.snapshots.length
      record.snapshots = []
      await this._saveState()
      await this._removeRepo(project)
      return { cleared: count, message: count > 0 ? 'Снимки очищены.' : 'Снимков не было.' }
    })
  }

  async _removeRepo(project) {
    const reposRoot = path.resolve(this.reposDir)
    const target = path.resolve(project.repoDir)
    const expected = path.join(reposRoot, project.key)
    const fold = (value) => (IS_WIN ? value.toLowerCase() : value)
    if (!PROJECT_KEY_RE.test(project.key) || fold(target) !== fold(expected) || !fold(target).startsWith(fold(reposRoot + path.sep))) {
      throw new SnapshotError('storage-failed', 'Отказ: путь теневого репозитория вне хранилища плагина.', 500)
    }
    let st = null
    try { st = await fsp.lstat(target) } catch (error) { if (error.code === 'ENOENT') return }
    if (st.isSymbolicLink()) return // never follow a link planted in the storage directory
    if (!st.isDirectory()) { await fsp.unlink(target).catch(() => {}); return }
    await fsp.rm(target, { recursive: true, force: true, maxRetries: 3 })
  }

  /** Global auto-snapshot switch. */
  async setAutoSnapshot(enabled) {
    if (typeof enabled !== 'boolean') throw new SnapshotError('bad-request', 'Поле enabled должно быть true или false.', 400)
    return this._lock(async () => {
      await this._ensureState()
      this._state.autoSnapshot = enabled
      await this._saveState()
      return enabled
    })
  }

  /** Save (or clear, with an empty string) the test command of a project. */
  async setTestCommand(project, rawCommand) {
    const parsed = normalizeTestCommand(rawCommand, this.limits.maxCommandLength)
    if (!parsed.ok) throw new SnapshotError('bad-command', parsed.message, 400)
    return this._lock(async () => {
      await this._ensureState()
      const record = this._projectRecord(project)
      record.testCommand = parsed.command
      if (parsed.command === '' && (!record.lastRun || record.lastRun.status !== 'running')) record.lastRun = null
      await this._saveState()
      return parsed.command
    })
  }

  /**
   * Start the saved test command asynchronously in the project directory.
   * One run per project; the returned run is already persisted with status
   * 'running'. Poll getState() or await waitForRun(key) in tests.
   */
  async startTestRun(project) {
    return this._lock(async () => {
      await this._ensureState()
      const record = this._projectRecord(project)
      const command = record.testCommand || ''
      if (!command) throw new SnapshotError('no-command', 'Сначала сохраните команду тестов.', 400)
      if (this._running.has(project.key)) throw new SnapshotError('run-in-progress', 'Тесты уже выполняются. Дождитесь завершения.', 409)
      const run = { status: 'running', command, exitCode: null, startedAt: this.now(), endedAt: null, durationMs: null, output: '', error: null }
      record.lastRun = run
      await this._saveState()
      this._spawnTestRun(project, run)
      return { ...run }
    })
  }

  _spawnTestRun(project, run) {
    const key = project.key
    const control = { child: null, timer: null, forceTimer: null, timedOut: false, finished: false, resolve: null }
    const done = new Promise((resolve) => { control.resolve = resolve })
    this._runDone.set(key, done)
    this._running.set(key, control)

    const finish = (patch) => {
      if (control.finished) return
      control.finished = true
      if (control.timer) clearTimeout(control.timer)
      if (control.forceTimer) clearTimeout(control.forceTimer)
      const finalize = this._lock(async () => {
        const record = this._state && this._state.projects ? this._state.projects[key] : null
        const endedAt = this.now()
        const next = {
          ...run,
          ...patch,
          startedAt: run.startedAt,
          command: run.command,
          endedAt,
          durationMs: Math.max(0, endedAt - run.startedAt),
        }
        if (record) {
          record.lastRun = next
          try { await this._saveState() } catch {}
        }
        if (this._running.get(key) === control) this._running.delete(key)
        this._runDone.delete(key)
        control.resolve(next)
      })
      finalize.catch(() => {
        if (this._running.get(key) === control) this._running.delete(key)
        this._runDone.delete(key)
        control.resolve({ ...run, ...patch })
      })
    }

    let child
    try {
      child = spawnTestProcess(run.command, project.cwd)
    } catch (error) {
      finish({ status: 'error', exitCode: null, error: 'Не удалось запустить тесты: ' + briefError(error, 160), output: '' })
      return
    }
    control.child = child

    let output = Buffer.alloc(0)
    const append = (chunk) => {
      output = Buffer.concat([output, chunk])
      if (output.length > this.limits.maxOutputBytes * 2) output = tailBytes(output, this.limits.maxOutputBytes)
    }
    child.stdout?.on('data', append)
    child.stderr?.on('data', append)
    child.stdin?.on('error', () => {})

    let spawnError = null
    child.on('error', (error) => {
      spawnError = error
      finish({
        status: 'error',
        exitCode: null,
        error: 'Не удалось запустить тесты: ' + briefError(error, 160),
        output: tailBytes(output, this.limits.maxOutputBytes).toString('utf8'),
      })
    })
    child.on('close', (code, signal) => {
      if (control.finished) return
      const text = tailBytes(output, this.limits.maxOutputBytes).toString('utf8')
      if (control.timedOut) {
        finish({ status: 'timeout', exitCode: Number.isInteger(code) ? code : null, error: 'Тесты остановлены по таймауту (' + Math.round(this.testTimeoutMs / 1000) + ' с).', output: text })
        return
      }
      if (spawnError) {
        finish({ status: 'error', exitCode: null, error: 'Не удалось запустить тесты: ' + briefError(spawnError, 160), output: text })
        return
      }
      finish({ status: code === 0 ? 'passed' : 'failed', exitCode: Number.isInteger(code) ? code : null, error: null, output: text })
    })

    control.timer = setTimeout(() => {
      control.timedOut = true
      killProcessTree(child)
      control.forceTimer = setTimeout(() => {
        finish({ status: 'timeout', exitCode: null, error: 'Тесты остановлены по таймауту (' + Math.round(this.testTimeoutMs / 1000) + ' с).', output: tailBytes(output, this.limits.maxOutputBytes).toString('utf8') })
      }, 4000)
      control.forceTimer.unref?.()
    }, this.testTimeoutMs)
    control.timer.unref?.()
  }

  /** Resolve with the final lastRun of the project's test process (or its persisted value). */
  async waitForRun(key) {
    const done = this._runDone.get(key)
    if (done) return done
    return this._lock(async () => {
      await this._ensureState()
      const record = this._state.projects[key]
      return record ? record.lastRun : null
    })
  }

  /** Stop timers and test processes when the plugin is disposed. */
  shutdown() {
    for (const control of this._running.values()) {
      try { if (control.timer) clearTimeout(control.timer); if (control.forceTimer) clearTimeout(control.forceTimer) } catch {}
      if (control.child) killProcessTree(control.child)
    }
  }
}

/**
 * Auto-snapshot scheduler used by the DSH host hooks. One snapshot per session
 * turn: `agent/inbox/claimed` is primary, `agent/pre-step` (step 1) is a
 * fallback in case claimed was not delivered; the second call for the same
 * turn is ignored. Never throws into the caller — the returned promise always
 * resolves with a small result object.
 */
export function createAutoSnapshotScheduler({ engine, resolveProject, onError } = {}) {
  const seenTurns = new Map()
  const MAX_SEEN = 500

  function remember(sessionId, turn) {
    if (typeof turn !== 'number' || !Number.isFinite(turn)) return true
    if (seenTurns.get(sessionId) === turn) return false
    seenTurns.set(sessionId, turn)
    if (seenTurns.size > MAX_SEEN) {
      const oldest = seenTurns.keys().next().value
      seenTurns.delete(oldest)
    }
    return true
  }

  function forget(sessionId) {
    seenTurns.delete(sessionId)
  }

  function schedule(sessionId, turn, source = 'claimed') {
    return Promise.resolve().then(async () => {
      if (!engine || typeof engine.autoSnapshot !== 'function' || typeof resolveProject !== 'function') {
        return { created: false, skipped: 'misconfigured' }
      }
      if (typeof sessionId !== 'string' || sessionId.trim() === '') return { created: false, skipped: 'no-session' }
      if (!remember(sessionId, turn)) return { created: false, skipped: 'duplicate-turn' }
      let project
      try {
        project = await resolveProject(sessionId)
      } catch (error) {
        // A transient resolution failure must not eat the pre-step fallback for this turn.
        if (typeof turn === 'number' && seenTurns.get(sessionId) === turn) seenTurns.delete(sessionId)
        if (error && error.code === 'no-project') return { created: false, skipped: 'no-project' }
        try { onError?.(error, sessionId, turn, source) } catch {}
        return { created: false, skipped: 'resolve-failed', error: briefError(error) }
      }
      if (!project) return { created: false, skipped: 'no-project' }
      try {
        return await engine.autoSnapshot(project, { turn, source })
      } catch (error) {
        try { onError?.(error, sessionId, turn, source) } catch {}
        return { created: false, skipped: 'error', error: briefError(error) }
      }
    })
  }

  return { schedule, forget, reset() { seenTurns.clear() } }
}
