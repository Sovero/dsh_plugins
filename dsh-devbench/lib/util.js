/**
 * dsh_devbench — shared plumbing for the four workshop tools.
 *
 * Everything here is a plain Node builtin: the tools run inside the Host
 * process and must not pull a dependency into the profile.
 *
 * @module dsh_devbench/lib/util
 */

import { spawn } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'

/** Directories that never belong to a published plugin. */
export const SKIP_DIRS = new Set(['node_modules', '.git', '.dsh-project-memory', 'artifacts', 'coverage', 'dist', '.cache'])

/**
 * Run one process and collect its output. Never throws on a non-zero exit:
 * the caller decides what a failure means.
 *
 * @param {string} command
 * @param {string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv, timeoutMs?: number, input?: string }} [options]
 * @returns {Promise<{ code: number, stdout: string, stderr: string, timedOut: boolean, durationMs: number }>}
 */
export function run(command, args = [], options = {}) {
  const started = Date.now()
  return new Promise((resolvePromise) => {
    /** @type {import('node:child_process').ChildProcess | undefined} */
    let child
    let settled = false
    let timedOut = false
    let stdout = ''
    let stderr = ''
    /** @type {NodeJS.Timeout | null} */
    let timer = null

    const finish = (code) => {
      if (settled) return
      settled = true
      if (timer !== null) clearTimeout(timer)
      resolvePromise({ code, stdout, stderr, timedOut, durationMs: Date.now() - started })
    }

    try {
      child = spawn(command, args, {
        cwd: options.cwd,
        env: options.env ?? process.env,
        windowsHide: true,
        stdio: [options.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolvePromise({ code: -1, stdout: '', stderr: messageOf(error), timedOut: false, durationMs: 0 })
      return
    }

    if (options.input !== undefined && child.stdin !== null) {
      child.stdin.end(options.input, 'utf8')
    }
    child.stdout?.on('data', (chunk) => { stdout = cap(stdout + chunk.toString('utf8')) })
    child.stderr?.on('data', (chunk) => { stderr = cap(stderr + chunk.toString('utf8')) })
    child.on('error', (error) => { stderr = cap(stderr + messageOf(error)); finish(-1) })
    child.on('close', (code) => { finish(code ?? -1) })

    if (typeof options.timeoutMs === 'number' && options.timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true
        try { child?.kill('SIGKILL') } catch { /* already gone */ }
        finish(-1)
      }, options.timeoutMs)
      timer.unref?.()
    }
  })
}

/** @param {string} value @returns {string} the last 200k characters of a stream. */
function cap(value) {
  return value.length > 200_000 ? value.slice(-200_000) : value
}

/** @param {unknown} error @returns {string} */
export function messageOf(error) {
  if (error instanceof Error) return error.message
  return String(error)
}

/** @param {string} file @returns {boolean} */
export function isFile(file) {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

/** @param {string} dir @returns {boolean} */
export function isDir(dir) {
  try {
    return statSync(dir).isDirectory()
  } catch {
    return false
  }
}

/** @param {string} file @returns {string} */
export function readText(file) {
  return readFileSync(file, 'utf8')
}

/**
 * Write text as UTF-8 without a byte-order mark. PowerShell round trips are
 * the reason every file this plugin touches is written here instead.
 *
 * @param {string} file
 * @param {string} text
 */
export function writeText(file, text) {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, body, 'utf8')
}

/** @param {string} file @param {Record<string, unknown>} value */
export function writeJson(file, value) {
  writeText(file, JSON.stringify(value, null, 2) + '\n')
}

/** @param {string} file @returns {Record<string, any>} */
export function readJson(file) {
  return JSON.parse(readText(file))
}

/**
 * Resolve a folder argument to an absolute plugin folder.
 * @param {unknown} input
 * @returns {string}
 */
export function resolveFolder(input) {
  const raw = typeof input === 'string' ? input.trim() : ''
  if (raw === '') throw new Error('Не указана папка плагина.')
  const folder = isAbsolute(raw) ? raw : resolve(process.cwd(), raw)
  if (!isDir(folder)) throw new Error(`Папки нет: ${folder}`)
  if (!isFile(join(folder, 'package.json'))) throw new Error(`В папке нет package.json: ${folder}`)
  return folder
}

/**
 * Recursively list files under a directory, skipping the folders that are not
 * part of a plugin.
 * @param {string} dir
 * @param {(file: string) => boolean} [filter]
 * @returns {string[]}
 */
export function listFiles(dir, filter) {
  /** @type {string[]} */
  const found = []
  const walk = (current) => {
    /** @type {import('node:fs').Dirent[]} */
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue
        walk(path)
        continue
      }
      if (entry.isFile() && (filter === undefined || filter(path))) found.push(path)
    }
  }
  walk(dir)
  return found
}

/**
 * Copy a plugin folder into a checkout, mirroring what the publish flow needs:
 * the destination is replaced so deleted files disappear.
 * @param {string} source
 * @param {string} destination
 */
export function mirrorFolder(source, destination) {
  rmSync(destination, { recursive: true, force: true })
  cpSync(source, destination, {
    recursive: true,
    force: true,
    errorOnExist: false,
    filter: (path) => {
      const name = path.slice(path.lastIndexOf(path.includes('\\') ? '\\' : '/') + 1)
      return !SKIP_DIRS.has(name)
    },
  })
}

/**
 * Data home of this DSH install.
 * @returns {string}
 */
export function dshHome() {
  const configured = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : ''
  return configured === '' ? join(homedir(), '.dsh') : configured
}

/** @returns {string} the per-user scratch directory of this plugin. */
export function scratchDir(...parts) {
  const base = typeof process.env.LOCALAPPDATA === 'string' && process.env.LOCALAPPDATA !== ''
    ? join(process.env.LOCALAPPDATA, 'dsh-devbench')
    : join(tmpdir(), 'dsh-devbench')
  const dir = join(base, ...parts)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * Bump the `version` field of a package.json without touching any other byte:
 * a regex replacement keeps the original formatting and the UTF-8 encoding.
 *
 * @param {string} folder
 * @param {'patch' | 'minor' | 'major'} kind
 * @returns {{ from: string, to: string, file: string }}
 */
export function bumpVersion(folder, kind) {
  const file = join(folder, 'package.json')
  const source = readText(file)
  const match = /"version"\s*:\s*"(?<major>\d+)\.(?<minor>\d+)\.(?<patch>\d+)"/u.exec(source)
  if (match === null || match.groups === undefined) throw new Error(`В ${file} нет поля version.`)
  const major = Number(match.groups.major)
  const minor = Number(match.groups.minor)
  const patch = Number(match.groups.patch)
  const next = kind === 'major'
    ? `${major + 1}.0.0`
    : kind === 'minor'
      ? `${major}.${minor + 1}.0`
      : `${major}.${minor}.${patch + 1}`
  const from = `${major}.${minor}.${patch}`
  writeText(file, source.replace(match[0], `"version": "${next}"`))
  return { from, to: next, file }
}

/** @param {string} text @param {number} limit @returns {string} */
export function cut(text, limit = 400) {
  const flat = String(text ?? '').trim()
  return flat.length <= limit ? flat : `${flat.slice(0, limit)}…`
}
