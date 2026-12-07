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
export const inject = ['event', 'settings', 'workspaceRegistry', 'systemPrompt', 'tools', 'commands']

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
  const { event, settings, workspaceRegistry } = ctx
  const cfg = { ...DEFAULTS, ...config }

  // Track current session state
  const sessions = new Map() // sessionId -> { workspacePath, events, turnCount, factsInjected }

  event.on('session/created', async (session) => {
    const workspace = await workspaceRegistry.get(session.workspaceId)
    if (!workspace?.path) return

    const { dir } = await getStateDir(workspace.path)
    const state = {
      workspacePath: workspace.path,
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
  })

  event.on('session/event', async (session, ev) => {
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
  })

  event.on('session/flush', async (session) => {
    const state = sessions.get(session.id)
    if (!state) return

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

    sessions.delete(session.id)
  })

  // Hook: inject micro-skills into system prompt
  if (cfg.microskills !== 'off') {
    ctx.systemPrompt?.assemble?.((assembly, context, next) => {
      const session = context.session
      if (!session) return next()

      const state = sessions.get(session.id)
      if (!state?.facts?.length) return next()

      // Inject facts as a system prompt section
      const factsText = state.facts.map(f => `• ${f}`).join('\n')
      const injection = {
        section: 'token-economizer-facts',
        priority: 100,
        content: `Learned facts about this repository:\n${factsText}`,
      }
      return next({ ...assembly, sections: [...(assembly.sections ?? []), injection] })
    })
  }

  // Hook: tool pruning via tools/pre-execute
  if (cfg.toolprune !== 'off') {
    ctx.tools?.preExecute?.((exec, next) => {
      const session = exec.session
      if (!session) return next()

      const state = sessions.get(session.id)
      if (!state) return next()

      const toolName = exec.tool
      const denyList = state.denyList ?? []

      if (denyList.includes(toolName)) {
        return { decision: 'deny', reason: `Tool ${toolName} pruned by token-economizer (unused for ${cfg.toolprune_evidence}+ prompts over ${cfg.toolprune_min_sessions}+ sessions)` }
      }
      return next()
    })
  }

  // Hook: failure-loop intervention via agent/pre-step
  if (cfg.loopguard !== 'off') {
    ctx.event?.on?.('agent/pre-step', async (payload, next) => {
      const { agent, turn, step } = payload
      const session = agent?.session
      if (!session) return next()

      const state = sessions.get(session.id)
      if (!state) return next()

      // Check for loop signature
      const loopSig = detectLoopSignature(state.events)
      if (!loopSig) return next()

      // Check if we've already nudged this turn
      const nudges = state.nudgesThisTurn ?? 0
      if (nudges >= cfg.loopguard_nudges) {
        // Backstop: if turn runs too long, force redirect without judge
        if (state.typicalTurnLength && Date.now() - state.lastTurnStart > state.typicalTurnLength * cfg.loopguard_backstop_mult) {
          return {
            decision: 'redirect',
            message: `TokenEconomizer: this turn is ${cfg.loopguard_backstop_mult}x longer than typical (${Math.round(state.typicalTurnLength/1000)}s). Try a different approach.`,
          }
        }
        return next()
      }

      // Only act if we have enough samples
      const turnLengths = state.turnLengths ?? []
      if (turnLengths.length < cfg.loopguard_envelope_min_samples) return next()

      // In a real implementation, we'd call a judge model here.
      // For now, use heuristic: if same error repeated 3+ times, nudge.
      if (loopSig.type === 'repeated_error' && loopSig.count >= 3) {
        state.nudgesThisTurn = nudges + 1
        return {
          decision: 'redirect',
          message: `TokenEconomizer: detected repeated error (${loopSig.count}x): "${loopSig.error.slice(0, 100)}". Try a different approach.`,
        }
      }

      return next()
    })
  }

  // Provide CLI command for status
  ctx.commands?.register?.({
    name: 'tokeneconomizer:status',
    description: 'Show TokenEconomizer status for current repository',
    async handler() {
      const session = ctx.session
      if (!session?.workspaceId) return 'No active workspace'

      const workspace = await workspaceRegistry.get(session.workspaceId)
      if (!workspace?.path) return 'No workspace path'

      const { dir } = await getStateDir(workspace.path)
      const facts = await loadJson(join(dir, 'facts.json'), [])
      const toolUsage = await loadJson(join(dir, 'tool-usage.json'), {})
      const failurePatterns = await loadJson(join(dir, 'failure-patterns.json'), [])

      return [
        `TokenEconomizer status for ${workspace.path}`,
        `  Micro-skills: ${cfg.microskills} (${facts.length} facts)`,
        `  Tool pruning: ${cfg.toolprune} (${Object.keys(toolUsage).length} tools tracked)`,
        `  Loop guard: ${cfg.loopguard} (${failurePatterns.length} failure patterns)`,
        `  Facts: ${facts.slice(0, 5).map(f => `• ${f}`).join('\n  ') || '(none)'}`,
      ].join('\n')
    },
  })

  ctx.commands?.register?.({
    name: 'tokeneconomizer:config',
    description: 'Get or set TokenEconomizer config',
    async handler(args) {
      if (!args?.set) return `Current config:\n${Object.entries(cfg).map(([k, v]) => `  ${k}=${v}`).join('\n')}`
      const [key, value] = args.set.split('=')
      if (key in cfg) {
        cfg[key] = isNaN(value) ? value : Number(value)
        return `Set ${key}=${cfg[key]}`
      }
      return `Unknown key: ${key}`
    },
  })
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

export default { name, version, apply }