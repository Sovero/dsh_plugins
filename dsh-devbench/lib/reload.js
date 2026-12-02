/**
 * dsh_devbench — `dev_reload`: one call instead of two toggles and a guess.
 *
 * The stand bumps the package version (optional), disables the bundle row,
 * enables it again, waits for the manager to report an applied change, and
 * reports the warnings that used to scroll past in the UI.
 *
 * @module dsh_devbench/lib/reload
 */

import { join } from 'node:path'
import { bumpVersion, isDir, isFile } from './util.js'

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms) })

/**
 * @param {import('cordis').Context} ctx
 * @param {{ bundle: string, bump?: 'patch' | 'minor' | 'major', waitMs?: number }} input
 * @returns {Promise<Record<string, unknown>>}
 */
export async function reloadBundle(ctx, input) {
  const bundle = String(input.bundle ?? '').trim()
  if (bundle === '') throw new Error('Не указано имя бандла.')
  const manager = ctx.get('pluginManager')
  if (manager === undefined || manager === null || typeof manager.setBundleEnabled !== 'function') {
    throw new Error('Сервис pluginManager недоступен: перезагрузка невозможна.')
  }

  const before = await findBundle(manager, bundle)
  if (before === null) {
    return {
      ok: false,
      error: { code: 'not-installed', message: `Бандл «${bundle}» не найден в профиле.` },
      installed: await bundleNames(manager),
    }
  }

  const folder = folderOf(before.source)
  /** @type {{ from: string, to: string } | null} */
  let bump = null
  if (input.bump !== undefined && input.bump !== null) {
    if (folder === null) throw new Error(`Не удалось найти папку бандла «${bundle}» по source=${String(before.source)}.`)
    const applied = bumpVersion(folder, input.bump)
    bump = { from: applied.from, to: applied.to }
  }

  /** @type {Array<Record<string, unknown>>} */
  const stages = []
  /** @type {Array<string>} */
  const warnings = []
  let failure = null
  try {
    const disabled = await manager.setBundleEnabled(bundle, false)
    stages.push(stageOf('disable', disabled))
    warnings.push(...warningsOf(disabled))
    const enabled = await manager.setBundleEnabled(bundle, true)
    stages.push(stageOf('enable', enabled))
    warnings.push(...warningsOf(enabled))
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error)
    // The row must never be left switched off because a reload failed.
    try {
      await manager.setBundleEnabled(bundle, true)
    } catch {
      // Reported through `failure` below.
    }
  }

  const deadline = Date.now() + (typeof input.waitMs === 'number' && input.waitMs > 0 ? input.waitMs : 20_000)
  let after = await findBundle(manager, bundle)
  while (Date.now() < deadline) {
    const settled = after !== null && after.enabled === true && (after.error === undefined || after.error === null)
    if (settled) break
    await sleep(300)
    after = await findBundle(manager, bundle)
  }

  const version = bump === null ? (after?.version ?? before.version) : bump.to
  const errors = after?.error === undefined || after?.error === null ? [] : [after.error]
  const ok = failure === null && after !== null && after.enabled === true && errors.length === 0 && stages.length === 2

  return {
    ok,
    bundle,
    folder,
    version,
    bump,
    stages,
    warnings: dedupe(warnings),
    error: failure === null ? (errors[0] ?? null) : { message: failure },
    hint: ok
      ? 'Хост перезагружен. Если у бандла есть клиентская половина, новая разметка появится после обновления страницы.'
      : 'Бандл не применился: смотри error и warnings, строка включена.',
  }
}

/**
 * @param {any} manager
 * @param {string} name
 * @returns {Promise<Record<string, any> | null>}
 */
async function findBundle(manager, name) {
  const bundles = await manager.listBundles()
  if (!Array.isArray(bundles)) return null
  return bundles.find((entry) => entry !== null && typeof entry === 'object' && entry.name === name) ?? null
}

/** @param {any} manager @returns {Promise<string[]>} */
async function bundleNames(manager) {
  const bundles = await manager.listBundles()
  if (!Array.isArray(bundles)) return []
  return bundles.map((entry) => String(entry?.name ?? '')).filter((name) => name !== '')
}

/**
 * @param {unknown} result
 * @returns {Record<string, unknown>}
 */
function stageOf(step, result) {
  const value = result !== null && typeof result === 'object' ? /** @type {Record<string, any>} */ (result) : {}
  return {
    step,
    changed: value.changed ?? null,
    application: value.application ?? null,
  }
}

/**
 * @param {unknown} result
 * @returns {string[]}
 */
function warningsOf(result) {
  const value = result !== null && typeof result === 'object' ? /** @type {Record<string, any>} */ (result) : {}
  return Array.isArray(value.warnings) ? value.warnings.map((entry) => String(entry)) : []
}

/**
 * `link:` and `file:` sources point at a folder on disk; anything else has no
 * local package to bump.
 * @param {unknown} source
 * @returns {string | null}
 */
function folderOf(source) {
  const value = typeof source === 'string' ? source : ''
  const match = /^(?:link|file):(.+)$/u.exec(value)
  if (match === null) return null
  const path = match[1]
  return isDir(path) && isFile(join(path, 'package.json')) ? path : null
}

/** @param {string[]} values @returns {string[]} */
function dedupe(values) {
  return [...new Set(values)]
}
