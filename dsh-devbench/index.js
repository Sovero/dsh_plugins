/**
 * dsh_devbench — Host half.
 *
 * Four tools for the workflow this workshop actually repeats:
 *
 * - `dev_check`   — syntax + structural checks + tests in one call;
 * - `dev_reload`  — version bump, bundle toggle, applied state, warnings;
 * - `dev_publish` — mirror clone, sync, BOM-free commit, push, ls-remote proof;
 * - `dev_shot`    — a PNG of the live GUI through a private headless Chrome.
 *
 * There is no Client half: the stand is driven from the conversation.
 *
 * @module dsh_devbench
 */

import { checkFolder } from './lib/check.js'
import { publishPlugin } from './lib/publish.js'
import { reloadBundle } from './lib/reload.js'
import { capture } from './lib/shot.js'

/** Plugin display name; the bundle keeps its own meta. */
export const name = 'dsh_devbench'

/** The tool registry is the only hard requirement. */
export const inject = ['tools']

/**
 * Wrap one async handler so a thrown error becomes the same envelope as a
 * reported failure: the model reads a JSON object either way.
 * @param {() => Promise<Record<string, unknown>>} handler
 * @returns {Promise<string>}
 */
async function envelope(handler) {
  try {
    return JSON.stringify(await handler())
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return JSON.stringify({ ok: false, error: { code: 'devbench', message } })
  }
}

/** Shared output contract of the four tools. */
const output = {
  schema: { type: 'string' },
  render(_args, value) {
    return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }]
  },
}

/** @returns {any} */
function checkTool() {
  return {
    name: 'dev_check',
    description: 'Pre-flight one plugin folder: parse every .js/.mjs/.cjs with `node --check`, then run the plugin\'s own tools/check-client.mjs and tools/test-store.mjs when they exist. Returns {ok, folder, durationMs, suites[]} with counts and the first failure of each suite. Use it instead of hand-written shell checks, and before every release.',
    parameters: {
      type: 'object',
      properties: {
        folder: { type: 'string', description: 'Absolute plugin folder (or a path relative to the working directory). Must contain package.json.' },
        suites: {
          type: 'array',
          items: { type: 'string', enum: ['syntax', 'structure', 'tests'] },
          description: 'Which suites to run. Omit for all three.',
        },
      },
      required: ['folder'],
      additionalProperties: false,
    },
    output,
    async execute(args) {
      return envelope(() => checkFolder({
        folder: String(args?.folder ?? ''),
        suites: Array.isArray(args?.suites) ? args.suites.map((value) => String(value)) : undefined,
      }))
    },
  }
}

/**
 * @param {import('cordis').Context} ctx
 * @returns {any}
 */
function reloadTool(ctx) {
  return {
    name: 'dev_reload',
    description: 'Reload one installed plugin bundle in the running Host without opening the plugin manager: optionally bump the package version, disable the bundle row, enable it again, wait until the manager reports an applied change, then return {ok, version, stages[], warnings[], error}. Use it instead of two manual toggles — and report the warnings, they are usually the reason a reload did nothing.',
    parameters: {
      type: 'object',
      properties: {
        bundle: { type: 'string', description: 'Bundle name as plugin_manager lists it (for example dsh_experts_plgn).' },
        bump: { type: 'string', enum: ['patch', 'minor', 'major'], description: 'Bump the package version of the bundle folder before reloading.' },
        waitMs: { type: 'number', description: 'How long to wait for the applied state, in milliseconds (default 20000).' },
      },
      required: ['bundle'],
      additionalProperties: false,
    },
    output,
    async execute(args) {
      return envelope(() => reloadBundle(ctx, {
        bundle: String(args?.bundle ?? ''),
        bump: args?.bump === 'patch' || args?.bump === 'minor' || args?.bump === 'major' ? args.bump : undefined,
        waitMs: typeof args?.waitMs === 'number' ? args.waitMs : undefined,
      }))
    },
  }
}

/**
 * @param {import('cordis').Context} ctx
 * @returns {any}
 */
function publishTool(ctx) {
  return {
    name: 'dev_publish',
    description: 'Publish one plugin folder to a GitHub repository: optional version bump, a mirror clone kept under LOCALAPPDATA (fetched, not cloned again), folder sync with node_modules/.git excluded, commit from a temporary UTF-8 message file without a BOM, push the branch, update the mirror branch with `--force-with-lease` against the sha read right before the push, then verify both heads with `ls-remote`. Requires message for a real run; dryRun lists the changed files and restores the mirror. Repository defaults to .devbench/publish.json in the workshop root.',
    parameters: {
      type: 'object',
      properties: {
        folder: { type: 'string', description: 'Absolute plugin folder to publish.' },
        message: { type: 'string', description: 'Commit message. Required unless dryRun is true.' },
        repo: { type: 'string', description: 'Repository URL. Omit to use .devbench/publish.json.' },
        branch: { type: 'string', description: 'Branch to push (default main).' },
        mirror: { type: 'string', description: 'Second branch kept in sync with force-with-lease, for example master. Omit to use the value from .devbench/publish.json.' },
        bump: { type: 'string', enum: ['patch', 'minor', 'major'], description: 'Bump the package version before syncing.' },
        dryRun: { type: 'boolean', description: 'List what would be committed without creating a commit.' },
      },
      required: ['folder'],
      additionalProperties: false,
    },
    output,
    async execute(args) {
      return envelope(() => publishPlugin({
        folder: String(args?.folder ?? ''),
        message: typeof args?.message === 'string' ? args.message : undefined,
        repo: typeof args?.repo === 'string' ? args.repo : undefined,
        branch: typeof args?.branch === 'string' ? args.branch : undefined,
        mirror: typeof args?.mirror === 'string' ? args.mirror : undefined,
        bump: args?.bump === 'patch' || args?.bump === 'minor' || args?.bump === 'major' ? args.bump : null,
        dryRun: args?.dryRun === true,
      }))
    },
  }
}

/**
 * @param {import('cordis').Context} ctx
 * @returns {any}
 */
function shotTool(ctx) {
  return {
    name: 'dev_shot',
    description: 'Screenshot the running DSH GUI yourself: a private headless Chrome gets a freshly signed browser-session cookie, opens the page, waits for the optional CSS selector and saves one PNG (viewport, or the selector at 2x). Returns {ok, path, width, height, bytes}. Read the PNG with read_image and show it in the answer — no need to ask the user for a screenshot.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Page URL. Omit to use the origin of this GUI.' },
        hash: { type: 'string', description: 'Route fragment appended to the GUI origin, for example #/settings.' },
        selector: { type: 'string', description: 'CSS selector to crop to. Omit for the whole viewport.' },
        theme: { type: 'string', enum: ['light', 'dark', 'system'], description: 'Emulated colour scheme (default system).' },
        width: { type: 'number', description: 'Viewport width in CSS pixels (default 1440).' },
        height: { type: 'number', description: 'Viewport height in CSS pixels (default 900).' },
        waitMs: { type: 'number', description: 'How long to wait for paint and the selector (default 6000).' },
        probe: { type: 'string', description: 'Optional JavaScript expression evaluated in the page; its value is returned as `probe`. Use it to discover routes or read one label instead of guessing.' },
      },
      additionalProperties: false,
    },
    output,
    async execute(args) {
      return envelope(() => capture(ctx, {
        url: typeof args?.url === 'string' ? args.url : undefined,
        hash: typeof args?.hash === 'string' ? args.hash : undefined,
        selector: typeof args?.selector === 'string' ? args.selector : undefined,
        theme: args?.theme === 'light' || args?.theme === 'dark' ? args.theme : 'system',
        width: typeof args?.width === 'number' ? args.width : undefined,
        height: typeof args?.height === 'number' ? args.height : undefined,
        waitMs: typeof args?.waitMs === 'number' ? args.waitMs : undefined,
        probe: typeof args?.probe === 'string' ? args.probe : undefined,
      }))
    },
  }
}

/**
 * @param {import('cordis').Context} ctx
 */
export function apply(ctx) {
  for (const tool of [checkTool(), reloadTool(ctx), publishTool(ctx), shotTool(ctx)]) {
    ctx.effect(() => ctx.tools.register(tool), `dsh_devbench: ${tool.name}`)
  }
}
