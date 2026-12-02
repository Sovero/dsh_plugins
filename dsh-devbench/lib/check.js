/**
 * dsh_devbench — `dev_check`: the pre-flight that used to be typed by hand.
 *
 * Three suites, one call: `node --check` over every script of the plugin, the
 * plugin's own structural checks, and its store/unit tests. Each suite reports
 * a count and the first real failure instead of a wall of stdout.
 *
 * @module dsh_devbench/lib/check
 */

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { cut, listFiles, resolveFolder, run } from './util.js'

/** Concurrency for the syntax sweep: enough to be quick, few enough to stay quiet. */
const SYNTAX_CONCURRENCY = 6

/** One structural or store script gets this long before it is called a failure. */
const SCRIPT_TIMEOUT_MS = 180_000

/**
 * @param {{ folder: string, suites?: string[] }} input
 * @returns {Promise<Record<string, unknown>>}
 */
export async function checkFolder(input) {
  const folder = resolveFolder(input.folder)
  const wanted = Array.isArray(input.suites) && input.suites.length > 0
    ? new Set(input.suites.map((value) => String(value)))
    : new Set(['syntax', 'structure', 'tests'])
  const started = Date.now()
  /** @type {Array<Record<string, unknown>>} */
  const suites = []

  if (wanted.has('syntax')) suites.push(await syntaxSuite(folder))
  if (wanted.has('structure')) {
    const suite = await scriptSuite(folder, firstExisting(folder, ['tools/check-client.mjs', 'tools/selfcheck.mjs']), 'structure')
    if (suite !== null) suites.push(suite)
  }
  if (wanted.has('tests')) {
    const suite = await scriptSuite(folder, firstExisting(folder, ['tools/test-store.mjs', ...testScripts(folder)]), 'tests')
    if (suite !== null) suites.push(suite)
  }

  return {
    ok: suites.length > 0 && suites.every((suite) => suite.ok === true),
    folder,
    durationMs: Date.now() - started,
    suites,
  }
}

/**
 * Parse every script of the folder. A syntax error is the cheapest failure we
 * can catch, and the one that used to cost a whole round trip.
 * @param {string} folder
 * @returns {Promise<Record<string, unknown>>}
 */
async function syntaxSuite(folder) {
  const files = listFiles(folder, (file) => /\.(?:c|m)?js$/u.test(file))
  /** @type {Array<{ file: string, error: string }>} */
  const failures = []
  let index = 0

  const worker = async () => {
    while (index < files.length) {
      const current = files[index]
      index += 1
      const result = await run(process.execPath, ['--check', current], { timeoutMs: 30_000 })
      if (result.code !== 0) failures.push({ file: current, error: describeSyntaxError(result.stderr || result.stdout, folder) })
    }
  }
  await Promise.all(Array.from({ length: Math.min(SYNTAX_CONCURRENCY, files.length) }, worker))

  return {
    name: 'syntax',
    ok: failures.length === 0,
    passed: files.length - failures.length,
    failed: failures.length,
    total: files.length,
    firstError: failures[0]?.error ?? null,
  }
}

/**
 * Reduce `node --check` output to one line: location plus the error sentence.
 * @param {string} output
 * @param {string} folder
 * @returns {string}
 */
function describeSyntaxError(output, folder) {
  const lines = String(output).split(/\r?\n/u).map((line) => line.trim()).filter((line) => line !== '')
  const location = lines.find((line) => /:\d+$/u.test(line)) ?? ''
  const sentence = lines.find((line) => /^[A-Za-z]*Error: /u.test(line)) ?? lines[0] ?? 'неизвестная ошибка'
  const relative = location.startsWith(folder) ? location.slice(folder.length + 1) : location
  return `${relative} — ${sentence}`.trim()
}

/**
 * First existing script of a list, relative to the plugin folder.
 * @param {string} folder
 * @param {string[]} relatives
 * @returns {string}
 */
function firstExisting(folder, relatives) {
  for (const relative of relatives) {
    if (relative !== '' && existsSync(join(folder, relative))) return relative
  }
  return ''
}

/**
 * Extra `tools/test-*.mjs` scripts, so a plugin does not have to copy the exact
 * name of the experts plugin.
 * @param {string} folder
 * @returns {string[]}
 */
function testScripts(folder) {
  return listFiles(join(folder, 'tools'), (file) => /[/\\]test-[^/\\]+\.mjs$/u.test(file))
    .map((file) => `tools/${file.slice(Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')) + 1)}`)
}

/**
 * Run one of the plugin's own check scripts when it exists.
 * @param {string} folder
 * @param {string} relative
 * @param {string} name
 * @returns {Promise<Record<string, unknown> | null>}
 */
async function scriptSuite(folder, relative, name) {
  if (relative === '') return null
  const file = join(folder, relative)
  if (!existsSync(file)) return null
  const result = await run(process.execPath, [relative], { cwd: folder, timeoutMs: SCRIPT_TIMEOUT_MS })
  const output = `${result.stdout}\n${result.stderr}`.trim()
  const passedMatch = /All (\d+) [^\n]*passed/u.exec(output)
  const failedMatch = /(\d+) [^\n]*(?:checks?|провер\w+) [^\n]*failed/u.exec(output)
  const failures = [...output.matchAll(/^not ok \d+ - (.+)$/gmu)].map((match) => match[1].trim())
  return {
    name,
    ok: result.code === 0 && !result.timedOut,
    passed: passedMatch === null ? undefined : Number(passedMatch[1]),
    failed: failures.length > 0 ? failures.length : (failedMatch === null ? (result.code === 0 ? 0 : 1) : Number(failedMatch[1])),
    timedOut: result.timedOut,
    firstError: result.code === 0 ? null : (failures[0] ?? cut(lastMeaningful(output), 300)),
    tail: result.code === 0 ? null : cut(lastMeaningful(output), 600),
  }
}

/**
 * Last lines of a script's output that carry meaning, skipping blank ones.
 * @param {string} output
 * @returns {string}
 */
function lastMeaningful(output) {
  const lines = String(output).split(/\r?\n/u).map((line) => line.trimEnd()).filter((line) => line.trim() !== '')
  return lines.slice(-6).join('\n')
}
