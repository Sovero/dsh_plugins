/**
 * dsh-token-economizer — host half.
 *
 * Experience-driven token cost control for DSH agents:
 * 1. Micro-skills: learn repo facts from session events, inject at session start
 * 2. Tool pruning: track tool usage, disable unused tools via settings
 * 3. Failure-loop intervention: detect repeated failures, inject redirect nudges
 *
 * Storage: ~/.tokeneconomizer/<repo-hash>/
 *   - facts.json: learned micro-skills
 *   - tool-usage.json: tool invocation counts
 *   - failure-patterns.json: error signatures for loop detection
 */

import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** Plugin name, matched by the profile patch row. */
export const name = 'dsh-token-economizer'

/** Plugin version. */
export const version = '0.1.0'

/** Services this host half needs. */
export const inject = ['workingDirectory']

/** Base directory for per-repo state. */
const STATE_ROOT = join(homedir(), '.tokeneconomizer')

/** Default settings. */
const DEFAULTS = {
  microskills: 'off',           // 'on' | 'off' | 'envfacts'
  toolprune: 'on',              // 'on' | 'off' | 'propose'
  loopguard: 'on',              // 'on' | 'off'
  microskills_propose_every: 3, // sessions between fact proposals
  toolprune_evidence: 10,       // prompts a tool must go unused
  toolprune_min_sessions: 2,    // sessions those prompts must span
  toolprune_sessions: 5,        // or this many sessions of any length
  toolprune_quiet_minutes: 60,  // idle minutes before writing deny list
  loopguard_envelope_min_samples: 5, // turns before loop guard acts
  loopguard_judge_confidence: 0.7,   // judge certainty threshold
  loopguard_nudges: 1,          // redirects per turn
  loopguard_backstop_mult: 2.5, // length multiplier for backstop
}

/** Repository hash from workspace path. */
function repoHash(path) {
  return createHash('sha256').update(path).digest('hex').slice(0, 16)
}

/** Get per-repo state directory, creating if needed. */
async function getStateDir(workspacePath) {
  const hash = repoHash(workspacePath)
  const dir = join(STATE_ROOT, hash)
  await mkdir(dir, { recursive: true })
  return { dir, hash }
}

/** Load JSON file with default. */
async function loadJson(path, defaultValue) {
  try {
    const text = await readFile(path, 'utf8')
    return JSON.parse(text)
  } catch {
    return defaultValue
  }
}

/** Atomic write JSON. */
async function writeJson(path, data) {
  const tmp = path + '.tmp'
  await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
  await import('node:fs').then(fs => fs.promises.rename(tmp, path))
}

/** Extract repo facts from session events. */
function extractFactsFromEvents(events) {
  const facts = new Set()
  for (const ev of events) {
    // Tool calls that reveal repo structure
    if (ev.type === 'tool' && ev.name === 'bash') {
      const cmd = ev.args?.command ?? ''
      // Build commands
      if (/\b(python -m pytest|npm test|npm run|pnpm test|cargo test|go test|make test)\b/.test(cmd)) {
        facts.add(`Test command: ${cmd.trim()}`)
      }
      if (/\b(python -m pytest|pytest)\b/.test(cmd) && !/pytest\b/.test(cmd)) {
        facts.add('Use `python -m pytest` (not bare `pytest`)')
      }
      // Environment variables
      const envMatch = cmd.match(/\b([A-Z_][A-Z0-9_]*)=([^\s]+)/g)
      if (envMatch) {
        for (const m of envMatch) facts.add(`Env var: ${m}`)
      }
      // File paths that look like generated outputs
      if (/\b(dist|build|out|target|bin|obj)\b/.test(cmd)) {
        facts.add('Generated files go to build output directories')
      }
    }
    // Edit/write tools that reveal file structure
    if (ev.type === 'tool' && (ev.name === 'edit' || ev.name === 'write')) {
      const file = ev.args?.file_path ?? ev.args?.path ?? ''
      if (file) {
        if (file.endsWith('package.json')) facts.add('Node.js project: check package.json for scripts')
        if (file.endsWith('Cargo.toml')) facts.add('Rust project: check Cargo.toml for dependencies')
        if (file.endsWith('go.mod')) facts.add('Go project: check go.mod for module path')
        if (file.endsWith('pyproject.toml') || file.endsWith('setup.py')) facts.add('Python project: check pyproject.toml')
        if (file.endsWith('.github/workflows/')) facts.add('GitHub Actions workflows in .github/workflows/')
      }
    }
    // Error patterns that reveal constraints
    if (ev.type === 'error' && ev.message) {
      const msg = String(ev.message)
      if (/permission denied/i.test(msg)) facts.add('Permission issues: check file/dir permissions')
      if (/ENOENT|no such file/i.test(msg)) facts.add('Missing files: verify paths before reading')
      if (/command not found|not recognized/i.test(msg)) facts.add('Command not in PATH: use full path or install')
    }
  }
  return [...facts]
}

/** Detect failure loop signature. */
function detectLoopSignature(events, lookback = 5) {
  const recent = events.slice(-lookback)
  if (recent.length < 3) return null

  // Same error message repeated
  const errors = recent.filter(e => e.type === 'error').map(e => e.message?.slice(0, 200) ?? '')
  const errorCounts = new Map()
  for (const err of errors) {
    errorCounts.set(err, (errorCounts.get(err) ?? 0) + 1)
  }
  for (const [err, count] of errorCounts) {
    if (count >= 3) return { type: 'repeated_error', error: err, count }
  }

  // Same tool failing repeatedly
  const toolErrors = recent.filter(e => e.type === 'tool_error').map(e => e.tool ?? '')
  const toolErrorCounts = new Map()
  for (const t of toolErrors) {
    toolErrorCounts.set(t, (toolErrorCounts.get(t) ?? 0) + 1)
  }
  for (const [tool, count] of toolErrorCounts) {
    if (count >= 3) return { type: 'tool_failure', tool, count }
  }

  return null
}

/** Get typical turn length from history. */
function getTypicalTurnLength(events) {
  const turnLengths = []
  let currentTurn = 0
  let turnStart = 0
  for (const ev of events) {
    if (ev.type === 'turn_start') {
      currentTurn++
      turnStart = Date.now()
    } else if (ev.type === 'turn_end' && turnStart) {
      turnLengths.push(Date.now() - turnStart)
    }
  }
  if (turnLengths.length < 3) return null
  turnLengths.sort((a, b) => a - b)
  return turnLengths[Math.floor(turnLengths.length / 2)] // median
}

/** Host-side apply function. */
export async function apply(ctx, config) {
  const cfg = { ...DEFAULTS, ...config }


  // Track current session state
  const sessions = new Map() // sessionId -> { workspacePath, events, turnCount, factsInjected }

  /** Рабочий каталог сессии либо null. */
  const workspacePathOf = (session) => {
    try {
      return ctx.workingDirectory.get(session) || null
    } catch {
      return null
    }
  }

  ctx.on('session/created', async (session) => {
    try {
    const workspacePath = workspacePathOf(session)
    if (!workspacePath) return

    const { dir } = await getStateDir(workspacePath)
    const state = {
      workspacePath,
      events: [],
      turnCount: 0,
      factsInjected: false,
      lastTurnEnd: 0,
      typicalTurnLength: null,
    }
    sessions.set(session.id, state)

    // Load existing facts for this repo
    const facts = await loadJson(join(dir, 'facts.json'), [])
    const toolUsage = await loadJson(join(dir, 'tool-usage.json'), {})
    const failurePatterns = await loadJson(join(dir, 'failure-patterns.json'), [])

    // Inject micro-skills at session start if enabled
    if (cfg.microskills !== 'off' && facts.length > 0 && !state.factsInjected) {
      try {
        // Facts will be injected via system-prompt/assemble waterfall
        state.facts = facts
        state.factsInjected = true
      } catch (e) {
        console.warn('[token-economizer] fact injection failed:', e)
      }
    }

    // Load tool usage for pruning
    state.toolUsage = toolUsage
    state.failurePatterns = failurePatterns
    } catch (e) {
      console.warn('[token-economizer] session/created failed:', e)
    }
  })

  ctx.on('session/event', async (session, ev) => {
    try {
    const state = sessions.get(session.id)
    if (!state) return

    // Record event for learning
    state.events.push({ ...ev, timestamp: Date.now() })

    // Track turn boundaries
    if (ev.type === 'turn_start') {
      state.turnCount++
    } else if (ev.type === 'turn_end') {
      const now = Date.now()
      if (state.lastTurnEnd) {
        const len = now - state.lastTurnEnd
        if (!state.typicalTurnLength) state.typicalTurnLength = len
        else state.typicalTurnLength = Math.round(state.typicalTurnLength * 0.7 + len * 0.3)
      }
      state.lastTurnEnd = now
    }

    // Track tool usage for pruning
    if (ev.type === 'tool' && ev.name) {
      const key = ev.name
      state.toolUsage[key] = (state.toolUsage[key] ?? 0) + 1
    }

    // Track tool errors for loop detection
    if (ev.type === 'tool_error' && ev.tool) {
      state.failurePatterns.push({
        type: 'tool_error',
        tool: ev.tool,
        error: ev.error?.slice(0, 200),
        timestamp: Date.now(),
      })
      if (state.failurePatterns.length > 100) state.failurePatterns.shift()
    }

    // Track general errors
    if (ev.type === 'error' && ev.message) {
      state.failurePatterns.push({
        type: 'error',
        error: String(ev.message).slice(0, 200),
        timestamp: Date.now(),
      })
      if (state.failurePatterns.length > 100) state.failurePatterns.shift()
    }
    } catch (e) {
      console.warn('[token-economizer] session/event failed:', e)
    }
  })

  ctx.on('session/flush', async (session) => {
    const state = sessions.get(session.id)
    if (!state) return
    try {

    const { dir } = await getStateDir(state.workspacePath)

    // Extract and save new facts
    const newFacts = extractFactsFromEvents(state.events)
    const existingFacts = await loadJson(join(dir, 'facts.json'), [])
    const mergedFacts = [...new Set([...existingFacts, ...newFacts])]
    await writeJson(join(dir, 'facts.json'), mergedFacts)

    // Save tool usage
    await writeJson(join(dir, 'tool-usage.json'), state.toolUsage)

    // Save failure patterns
    await writeJson(join(dir, 'failure-patterns.json'), state.failurePatterns)

    // Tool pruning: check if any tools should be disabled
    if (cfg.toolprune !== 'off') {
      await pruneTools(state, dir, cfg)
    }

    } catch (e) {
      console.warn('[token-economizer] session/flush failed:', e)
    } finally {
      sessions.delete(session.id)
    }
  })

  // DSH 0.3.x: прежние хуки (ctx.systemPrompt.assemble, ctx.tools.preExecute,
  // ctx.event "agent/pre-step", ctx.commands) опирались на удалённый API.
  // Плагин ведёт учёт событий сессии и фактов репозитория; инъекция микро-навыков,
  // prunning инструментов и защита от петель выключены до отдельного порта.

}

/** Tool pruning logic. */
async function pruneTools(state, dir, cfg) {
  // This would integrate with DSH's settings system to disable tools
  // For now, just track the deny list in state
  const toolUsage = state.toolUsage ?? {}
  const sessions = state.sessionCount ?? 1

  for (const [tool, count] of Object.entries(toolUsage)) {
    // Simplified: if tool used less than evidence threshold across enough sessions
    if (count < cfg.toolprune_evidence && sessions >= cfg.toolprune_min_sessions) {
      state.denyList = state.denyList ?? []
      if (!state.denyList.includes(tool)) state.denyList.push(tool)
    }
  }
}

export default { name, version, inject, apply }