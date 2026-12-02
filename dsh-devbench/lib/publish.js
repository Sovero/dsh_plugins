/**
 * dsh_devbench — `dev_publish`: the publish ritual as one call.
 *
 * The mirror clone lives under the per-user scratch directory and is fetched
 * instead of cloned again. The message travels through a temporary UTF-8 file
 * without a BOM, the mirror branch is updated with an explicit
 * `--force-with-lease` against the sha read right before the push, and the
 * result is verified with `ls-remote` instead of trusting stderr.
 *
 * @module dsh_devbench/lib/publish
 */

import { existsSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import {
  bumpVersion,
  cut,
  isFile,
  mirrorFolder,
  readJson,
  resolveFolder,
  run,
  scratchDir,
  writeText,
} from './util.js'

/** How many parent folders are searched for `.devbench/publish.json`. */
const CONFIG_SEARCH_DEPTH = 4

/**
 * @param {{
 *   folder: string,
 *   message?: string,
 *   repo?: string,
 *   branch?: string,
 *   mirror?: string | null,
 *   bump?: 'patch' | 'minor' | 'major' | null,
 *   dryRun?: boolean,
 * }} input
 * @returns {Promise<Record<string, unknown>>}
 */
export async function publishPlugin(input) {
  const folder = resolveFolder(input.folder)
  const packageFile = join(folder, 'package.json')
  const pkg = readJson(packageFile)
  const name = String(pkg.name ?? '').trim()
  if (name === '') throw new Error(`В ${packageFile} нет поля name.`)

  const config = readPublishConfig(folder)
  const repo = String(input.repo ?? config.repo ?? '').trim()
  if (repo === '') throw new Error('Не указан репозиторий публикации: передайте repo или создайте .devbench/publish.json.')
  const branch = String(input.branch ?? config.branch ?? 'main').trim()
  const mirrorBranch = input.mirror === undefined
    ? (String(config.mirror ?? '').trim() || null)
    : (String(input.mirror ?? '').trim() || null)

  /** @type {{ from: string, to: string } | null} */
  let bump = null
  if (input.bump !== undefined && input.bump !== null) {
    const applied = bumpVersion(folder, input.bump)
    bump = { from: applied.from, to: applied.to }
  }

  const mirrorDir = scratchDir('mirror', slug(repo))
  const cloned = await ensureMirror(mirrorDir, repo, branch)
  if (!cloned.ok) return cloned

  const destination = join(mirrorDir, basename(folder))
  mirrorFolder(folder, destination)

  const added = await git(mirrorDir, ['add', '-A'])
  if (added.code !== 0) return fail('add', added)

  const status = await git(mirrorDir, ['status', '--porcelain'])
  if (status.code !== 0) return fail('status', status)
  const changes = status.stdout.split(/\r?\n/u).map((line) => line.trim()).filter((line) => line !== '')
  if (changes.length === 0) {
    // Nothing new to commit, but the mirror branch may still lag behind: a
    // publish must leave both heads on the same commit.
    const mirrorSync = await pushMirror(mirrorDir, branch, mirrorBranch)
    if (mirrorSync.ok !== true) return { ...mirrorSync, nothingToCommit: true }
    const headResult = await git(mirrorDir, ['rev-parse', 'HEAD'])
    const sha = headResult.code === 0 ? headResult.stdout.trim() : null
    const verified = await verifyRemote(mirrorDir, branch, mirrorBranch)
    /** @type {Record<string, string | null>} */
    const branches = { [branch]: verified[branch] ?? null }
    if (mirrorBranch !== null && mirrorBranch !== branch) branches[mirrorBranch] = verified[mirrorBranch] ?? null
    const drift = Object.entries(branches).filter(([, value]) => value !== null && value !== sha)
    return {
      ok: drift.length === 0,
      nothingToCommit: true,
      package: name,
      repo,
      branch,
      version: readJson(packageFile).version,
      bump,
      folder,
      commit: sha,
      branches,
      mirror: mirrorSync.branch ?? null,
      message: 'Изменений нет: коммит не создан, ветки сверены.',
      error: drift.length === 0
        ? null
        : { code: 'remote-mismatch', message: `Ветки разошлись с локальным коммитом: ${drift.map(([key, value]) => `${key}=${String(value)}`).join(', ')}` },
    }
  }

  if (input.dryRun === true) {
    await git(mirrorDir, ['reset', '--hard', 'HEAD'])
    await git(mirrorDir, ['clean', '-fdq'])
    return {
      ok: true,
      dryRun: true,
      package: name,
      repo,
      branch,
      version: readJson(packageFile).version,
      bump,
      folder,
      changes: changes.length,
      files: changes.slice(0, 80),
    }
  }

  const message = String(input.message ?? '').trim()
  if (message === '') throw new Error('Не указано сообщение коммита: без него публикация не начинается.')

  const messageFile = join(scratchDir('messages'), `commit-${Date.now()}.txt`)
  writeText(messageFile, `${message}\n`)
  const identity = gitIdentity(config)
  const committed = await git(mirrorDir, [...identity, 'commit', '-F', messageFile])
  rmSync(messageFile, { force: true })
  if (committed.code !== 0) return fail('commit', committed)

  const head = await git(mirrorDir, ['rev-parse', 'HEAD'])
  if (head.code !== 0) return fail('rev-parse', head)
  const sha = head.stdout.trim()

  const pushed = await git(mirrorDir, ['push', 'origin', branch])
  if (pushed.code !== 0) return { ...fail('push', pushed), commit: sha }

  const mirrorSync = await pushMirror(mirrorDir, branch, mirrorBranch)
  if (mirrorSync.ok !== true) return { ...mirrorSync, commit: sha }

  const verified = await verifyRemote(mirrorDir, branch, mirrorBranch)
  /** @type {Record<string, string | null>} */
  const branches = { [branch]: verified[branch] ?? null }
  if (mirrorBranch !== null && mirrorBranch !== branch) branches[mirrorBranch] = verified[mirrorBranch] ?? null
  const mismatch = Object.entries(branches).filter(([, value]) => value !== null && value !== sha)

  return {
    ok: mismatch.length === 0,
    package: name,
    repo,
    branch,
    version: readJson(packageFile).version,
    bump,
    folder,
    commit: sha,
    branches,
    files: changes.length,
    mirror: mirrorSync.branch ?? null,
    error: mismatch.length === 0
      ? null
      : { code: 'remote-mismatch', message: `Ветки разошлись с локальным коммитом: ${mismatch.map(([key, value]) => `${key}=${String(value)}`).join(', ')}` },
  }
}

/**
 * Point the mirror branch at the current commit, reading the previous sha right
 * before the push so `--force-with-lease` protects whatever happened meanwhile.
 * @param {string} dir
 * @param {string} branch
 * @param {string | null} mirrorBranch
 * @returns {Promise<{ ok: boolean, branch?: string, sha?: string, unchanged?: boolean, error?: unknown, step?: string }>}
 */
async function pushMirror(dir, branch, mirrorBranch) {
  if (mirrorBranch === null || mirrorBranch === branch) return { ok: true }
  const headResult = await git(dir, ['rev-parse', 'HEAD'])
  if (headResult.code !== 0) return fail('rev-parse', headResult)
  const head = headResult.stdout.trim()
  const previous = await git(dir, ['ls-remote', 'origin', `refs/heads/${mirrorBranch}`])
  if (previous.code !== 0) return fail('ls-remote', previous)
  const previousSha = previous.stdout.trim().split(/\s+/u)[0] ?? ''
  if (previousSha === head) return { ok: true, branch: mirrorBranch, sha: head, unchanged: true }
  const args = previousSha === ''
    ? ['push', 'origin', `${branch}:${mirrorBranch}`]
    : ['push', `--force-with-lease=refs/heads/${mirrorBranch}:${previousSha}`, 'origin', `${branch}:${mirrorBranch}`]
  const pushed = await git(dir, args)
  if (pushed.code !== 0) return fail(`push:${mirrorBranch}`, pushed)
  return { ok: true, branch: mirrorBranch, sha: head }
}

/**
 * Clone the mirror once, then keep it fetched and clean.
 * @param {string} dir
 * @param {string} repo
 * @param {string} branch
 * @returns {Promise<Record<string, unknown>>}
 */
async function ensureMirror(dir, repo, branch) {
  if (!existsSync(join(dir, '.git'))) {
    rmSync(dir, { recursive: true, force: true })
    const cloned = await run('git', ['clone', '--depth', '1', '--branch', branch, repo, dir], { timeoutMs: 600_000 })
    if (cloned.code !== 0) {
      const fallback = await run('git', ['clone', '--depth', '1', repo, dir], { timeoutMs: 600_000 })
      if (fallback.code !== 0) return fail('clone', fallback)
      const switched = await run('git', ['-C', dir, 'checkout', '-B', branch], { timeoutMs: 120_000 })
      if (switched.code !== 0) return fail('checkout', switched)
    }
    return { ok: true }
  }
  const fetched = await run('git', ['-C', dir, 'fetch', '--depth', '1', 'origin', branch], { timeoutMs: 600_000 })
  if (fetched.code !== 0) return fail('fetch', fetched)
  const reset = await run('git', ['-C', dir, 'checkout', '--force', '-B', branch, 'FETCH_HEAD'], { timeoutMs: 120_000 })
  if (reset.code !== 0) return fail('checkout', reset)
  await run('git', ['-C', dir, 'reset', '--hard', 'FETCH_HEAD'], { timeoutMs: 120_000 })
  await run('git', ['-C', dir, 'clean', '-fdq'], { timeoutMs: 120_000 })
  return { ok: true }
}

/**
 * @param {string} dir
 * @param {string} branch
 * @param {string | null} mirrorBranch
 * @returns {Promise<Record<string, string | null>>}
 */
async function verifyRemote(dir, branch, mirrorBranch) {
  const refs = [`refs/heads/${branch}`]
  if (mirrorBranch !== null && mirrorBranch !== branch) refs.push(`refs/heads/${mirrorBranch}`)
  const listed = await git(dir, ['ls-remote', 'origin', ...refs])
  /** @type {Record<string, string | null>} */
  const result = {}
  if (listed.code !== 0) return result
  for (const line of listed.stdout.split(/\r?\n/u)) {
    const [sha, ref] = line.trim().split(/\s+/u)
    if (sha === undefined || ref === undefined) continue
    result[ref.replace('refs/heads/', '')] = sha
  }
  return result
}

/**
 * @param {string} dir
 * @param {string[]} args
 * @returns {Promise<{ code: number, stdout: string, stderr: string }>}
 */
async function git(dir, args) {
  return run('git', ['-C', dir, ...args], { timeoutMs: 600_000 })
}

/**
 * Extra `-c` arguments so a machine without a global identity still commits.
 * Priority: explicit environment, then `.devbench/publish.json`, then git's own
 * configuration.
 * @param {Record<string, any>} config
 * @returns {string[]}
 */
function gitIdentity(config) {
  /** @type {string[]} */
  const args = []
  const name = firstText(process.env.DEVBENCH_GIT_NAME, config.gitName)
  const email = firstText(process.env.DEVBENCH_GIT_EMAIL, config.gitEmail)
  if (name !== '') args.push('-c', `user.name=${name}`)
  if (email !== '') args.push('-c', `user.email=${email}`)
  return args
}

/**
 * @param {...unknown} values
 * @returns {string}
 */
function firstText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

/**
 * @param {string} step
 * @param {{ code: number, stderr: string, stdout: string }} result
 * @returns {Record<string, unknown>}
 */
function fail(step, result) {
  return {
    ok: false,
    step,
    error: {
      code: 'git-failed',
      message: cut(result.stderr.trim() === '' ? result.stdout : result.stderr, 600),
      exitCode: result.code,
    },
  }
}

/**
 * The workshop keeps its publish target next to the plugins so one publish
 * needs only a folder and a message.
 * @param {string} folder
 * @returns {Record<string, any>}
 */
function readPublishConfig(folder) {
  let current = folder
  for (let depth = 0; depth < CONFIG_SEARCH_DEPTH; depth += 1) {
    const file = join(current, '.devbench', 'publish.json')
    if (isFile(file)) {
      try {
        const value = readJson(file)
        return value !== null && typeof value === 'object' ? value : {}
      } catch {
        return {}
      }
    }
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return {}
}

/** @param {string} repo @returns {string} */
function slug(repo) {
  return repo.replace(/[^A-Za-z0-9._-]+/gu, '-').replace(/^-+|-+$/gu, '')
}
