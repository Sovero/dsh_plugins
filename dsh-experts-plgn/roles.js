/**
 * dsh-experts-plgn — per-session role selection.
 *
 * The composer button records which expert or group the user assigned to one
 * conversation. The Host keeps that selection here (not in the session log) and
 * reads it while assembling the agent's system prompt, so the role is a live
 * setting for the next step rather than a message in history.
 *
 * The document is small and local: one JSON file next to the catalog. It is
 * pruned to the most recently used sessions so retired conversations cannot
 * grow it without bound.
 *
 * @module dsh-experts-plgn/roles
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** Envelope version of the role-selection document. */
export const ROLES_VERSION = 1

/** How many recent sessions keep a selection. */
export const MAX_ROLE_SESSIONS = 500

/** How many live executors one session may report at once. */
export const MAX_SESSION_WORKERS = 20

/** How long an executor keeps its place without being refreshed. */
export const WORKER_TTL_MS = 6 * 60 * 60 * 1000

/** How long a returned piece stays visible in the conversation. */
export const RETURN_TTL_MS = 30 * 60 * 1000

/**
 * @typedef {object} RoleWorker
 * @property {string} [expertId] catalog expert doing the work; absent for the team lead itself.
 * @property {string} [agentId] subagent session the expert works in.
 * @property {string} [agentName] subagent name the caller used.
 * @property {string} [note] short line about the piece of work.
 * @property {string} [artifact] compact intermediate result shown by the role.
 * @property {boolean} [lead] the team lead orchestrating the turn, not a catalog expert.
 * @property {string} [assignedBy] who handed this piece over: the lead, or an expert name.
 * @property {string} [status] terminal status once the piece is returned.
 * @property {string} [returnedAt] ISO timestamp of the return.
 * @property {string} since ISO timestamp of the report.
 */

/** Upper bound for a session id used as a JSON key. */
const MAX_SESSION_ID = 200

/** @returns {string} ISO timestamp. */
function now() {
  return new Date().toISOString()
}

/**
 * Validate a session id used as the selection key.
 * @param {unknown} value
 * @returns {string}
 */
function sessionKey(value) {
  const id = typeof value === 'string' ? value.trim() : ''
  if (id === '' || id.length > MAX_SESSION_ID) throw new Error('invalid session id')
  return id
}

/**
 * Validate one persisted executor map, dropping stale and unusable reports.
 * @param {unknown} value
 * @returns {Record<string, RoleWorker[]>}
 */
function cleanWorkers(value) {
  if (value === null || typeof value !== 'object') return {}
  const cutoff = Date.now() - WORKER_TTL_MS
  /** @type {Record<string, RoleWorker[]>} */
  const clean = {}
  for (const [sessionId, list] of Object.entries(value)) {
    if (sessionId.length === 0 || sessionId.length > MAX_SESSION_ID || !Array.isArray(list)) continue
    /** @type {RoleWorker[]} */
    const workers = []
    for (const item of list) {
      if (item === null || typeof item !== 'object') continue
      const lead = item.lead === true
      const expertId = typeof item.expertId === 'string' ? item.expertId.trim() : ''
      if (!lead && expertId === '') continue
      const since = typeof item.since === 'string' ? item.since : ''
      if (since !== '' && Date.parse(since) < cutoff) continue
      /** @type {RoleWorker} */
      const worker = { since: since === '' ? now() : since }
      if (lead) worker.lead = true
      else worker.expertId = expertId
      if (typeof item.agentId === 'string' && item.agentId.trim() !== '') worker.agentId = item.agentId.trim()
      if (typeof item.agentName === 'string' && item.agentName.trim() !== '') worker.agentName = item.agentName.trim()
      if (typeof item.note === 'string' && item.note.trim() !== '') worker.note = item.note.trim().slice(0, 240)
      if (typeof item.artifact === 'string' && item.artifact.trim() !== '') worker.artifact = item.artifact.replace(/\r\n/gu, '\n').trim().slice(0, 600)
      if (typeof item.assignedBy === 'string' && item.assignedBy.trim() !== '') worker.assignedBy = item.assignedBy.trim().slice(0, 120)
      if (typeof item.status === 'string' && item.status.trim() !== '') worker.status = item.status.trim().slice(0, 40)
      if (typeof item.returnedAt === 'string' && item.returnedAt.trim() !== '') worker.returnedAt = item.returnedAt.trim()
      workers.push(worker)
    }
    if (workers.length > 0) clean[sessionId] = workers.slice(0, MAX_SESSION_WORKERS)
  }
  return clean
}

/**
 * @typedef {object} RoleSelection
 * @property {'expert' | 'group'} kind
 * @property {string} id
 * @property {string} [teamId] group the assigned expert came from, so the
 *   composer can show both the team and the member that is doing the work.
 * @property {string} updatedAt
 */

/**
 * Create the role-selection store bound to one file.
 * @param {object} options
 * @param {string} options.file absolute path of the JSON document.
 * @param {number} [options.limit] retained session count.
 * @param {{ info?: (message: string) => void, warn?: (message: string) => void }} [options.log]
 */
export function createRoleStore({ file, limit = MAX_ROLE_SESSIONS, log }) {
  const sink = log ?? {}
  /** @type {{ version: number, sessions: Record<string, RoleSelection>, workers: Record<string, RoleWorker[]> }} */
  let data = { version: ROLES_VERSION, sessions: {}, workers: {} }
  let loaded = false

  /** Read the document once, resetting it when it cannot be used. */
  function load() {
    if (loaded) return
    loaded = true
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      const sessions = parsed !== null && typeof parsed === 'object' && parsed.sessions !== null && typeof parsed.sessions === 'object'
        ? parsed.sessions
        : null
      if (sessions === null) throw new Error('unexpected role document shape')
      const clean = {}
      for (const [sessionId, value] of Object.entries(sessions)) {
        if (sessionId.length === 0 || sessionId.length > MAX_SESSION_ID) continue
        if (value === null || typeof value !== 'object') continue
        const kind = value.kind === 'expert' || value.kind === 'group' ? value.kind : ''
        const id = typeof value.id === 'string' ? value.id.trim() : ''
        if (kind === '' || id === '') continue
        const entry = { kind, id, updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : now() }
        const teamId = typeof value.teamId === 'string' ? value.teamId.trim() : ''
        if (teamId !== '' && teamId.length <= MAX_SESSION_ID && teamId !== id) entry.teamId = teamId
        clean[sessionId] = entry
      }
      data = { version: ROLES_VERSION, sessions: clean, workers: cleanWorkers(parsed.workers) }
      prune(data)
      return
    } catch (error) {
      if (error !== null && typeof error === 'object' && /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        data = { version: ROLES_VERSION, sessions: {}, workers: {} }
        return
      }
      try {
        const backup = `${file}.corrupt-${Date.now()}.json`
        renameSync(file, backup)
        sink.warn?.(`[dsh_experts_plgn] unreadable role file moved to ${backup}`)
      } catch {
        // A missing file or a read-only directory is fine; writes surface issues.
      }
      data = { version: ROLES_VERSION, sessions: {}, workers: {} }
    }
  }

  /** Write the document atomically. */
  function persist() {
    mkdirSync(dirname(file), { recursive: true })
    // Keep the previous document: a selection that disappears can always be
    // restored from the sibling `.bak` file.
    try {
      const previous = readFileSync(file, 'utf8')
      if (previous.trim() !== '') writeFileSync(`${file}.bak`, previous, 'utf8')
    } catch {
      // The first write has nothing to back up.
    }
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    renameSync(temp, file)
  }

  /**
   * Keep only the newest selections.
   * @param {{ sessions: Record<string, RoleSelection> }} draft
   */
  function prune(draft) {
    const entries = Object.entries(draft.sessions)
    if (entries.length > limit) {
      entries.sort((left, right) => String(right[1].updatedAt).localeCompare(String(left[1].updatedAt)))
      draft.sessions = Object.fromEntries(entries.slice(0, limit))
    }
    // Executors expire on their own TTL: keep the reports of a session that has
    // no role selection, because `work` is useful on its own.
  }

  return {
    /** Absolute path of the persisted file. */
    file,

    /**
     * @param {unknown} sessionId
     * @returns {RoleSelection | null}
     */
    get(sessionId) {
      let key
      try {
        key = sessionKey(sessionId)
      } catch {
        return null
      }
      load()
      const entry = data.sessions[key]
      return entry === undefined ? null : { ...entry }
    },

    /**
     * @param {unknown} sessionId
     * @param {'expert' | 'group'} kind
     * @param {string} id
     * @param {string | null} [teamId] group the role belongs to; omitted or empty
     *   clears the remembered team.
     * @returns {RoleSelection}
     */
    set(sessionId, kind, id, teamId = null) {
      const key = sessionKey(sessionId)
      if (kind !== 'expert' && kind !== 'group') throw new Error('invalid role kind')
      const target = typeof id === 'string' ? id.trim() : ''
      if (target === '') throw new Error('invalid role id')
      const team = typeof teamId === 'string' ? teamId.trim() : ''
      const context = team === '' || team === target || team.length > MAX_SESSION_ID ? null : team
      load()
      const existing = data.sessions[key]
      if (existing !== undefined && existing.kind === kind && existing.id === target && (existing.teamId ?? null) === context) {
        existing.updatedAt = now()
        return { ...existing }
      }
      /** @type {RoleSelection} */
      const entry = { kind, id: target, updatedAt: now() }
      if (context !== null) entry.teamId = context
      data.sessions[key] = entry
      prune(data)
      persist()
      return { ...entry }
    },

    /**
     * Live executors reported for one session.
     * @param {unknown} sessionId
     * @returns {RoleWorker[]}
     */
    workers(sessionId) {
      let key
      try {
        key = sessionKey(sessionId)
      } catch {
        return []
      }
      load()
      const list = data.workers[key]
      if (list === undefined) return []
      const cutoff = Date.now() - RETURN_TTL_MS
      return list
        .filter((worker) => worker.returnedAt === undefined || Date.parse(worker.returnedAt) >= cutoff)
        .map((worker) => ({ ...worker }))
    },

    /**
     * Replace the executor list of one session. An empty list removes it.
     * @param {unknown} sessionId
     * @param {RoleWorker[]} list
     * @returns {RoleWorker[]}
     */
    setWorkers(sessionId, list) {
      const key = sessionKey(sessionId)
      load()
      const clean = cleanWorkers({ [key]: Array.isArray(list) ? list : [] })[key] ?? []
      if (clean.length === 0) delete data.workers[key]
      else data.workers[key] = clean
      persist()
      return clean.map((worker) => ({ ...worker }))
    },

    /**
     * @param {unknown} sessionId
     * @returns {boolean} whether a selection was removed.
     */
    clear(sessionId) {
      let key
      try {
        key = sessionKey(sessionId)
      } catch {
        return false
      }
      load()
      const hadWorkers = key in data.workers
      if (hadWorkers) delete data.workers[key]
      if (!(key in data.sessions)) {
        if (hadWorkers) persist()
        return false
      }
      delete data.sessions[key]
      persist()
      return true
    },

    /**
     * Drop every selection that points at one expert or group, so a disabled or
     * deleted role cannot stay attached to conversations. When a removed group is
     * only the remembered context of a still-valid member, that context is
     * cleared and the member selection survives.
     * @param {'expert' | 'group'} kind
     * @param {string} id
     * @returns {number} number of cleared sessions.
     */
    clearByTarget(kind, id) {
      const target = typeof id === 'string' ? id.trim() : ''
      if (target === '' || (kind !== 'expert' && kind !== 'group')) return 0
      load()
      let cleared = 0
      let touched = false
      for (const [sessionId, entry] of Object.entries(data.sessions)) {
        if (entry.kind === kind && entry.id === target) {
          delete data.sessions[sessionId]
          delete data.workers[sessionId]
          cleared += 1
          touched = true
          continue
        }
        if (kind === 'group' && entry.teamId === target) {
          delete entry.teamId
          touched = true
        }
      }
      if (kind === 'expert') {
        for (const [sessionId, list] of Object.entries(data.workers)) {
          const kept = list.filter((worker) => worker.expertId !== target)
          if (kept.length === list.length) continue
          if (kept.length === 0) delete data.workers[sessionId]
          else data.workers[sessionId] = kept
          touched = true
        }
      }
      if (touched) persist()
      return cleared
    },

    /**
     * Move saved selections to canonical teams after a seed merge. A group
     * selection is rewritten as a whole; an expert's remembered team context
     * follows the same mapping.
     * @param {Record<string, string>} mapping old group id → canonical group id
     * @returns {number} number of changed sessions
     */
    remapGroups(mapping) {
      if (mapping === null || typeof mapping !== 'object') return 0
      load()
      let changed = 0
      for (const entry of Object.values(data.sessions)) {
        let touched = false
        if (entry.kind === 'group') {
          const target = mapping[entry.id]
          if (typeof target === 'string' && target !== '' && target !== entry.id) {
            entry.id = target
            touched = true
          }
        }
        if (typeof entry.teamId === 'string') {
          const target = mapping[entry.teamId]
          if (typeof target === 'string' && target !== '' && target !== entry.teamId) {
            entry.teamId = target
            touched = true
          }
        }
        if (touched) changed += 1
      }
      if (changed > 0) persist()
      return changed
    },

    /**
     * Move saved expert selections and live worker rows to the kept card that
     * absorbed a retired single expert. Group selections are handled by
     * `remapGroups`.
     * @param {Record<string, string>} mapping old expert id → canonical expert id
     * @returns {number} number of changed sessions and worker rows
     */
    remapExperts(mapping) {
      if (mapping === null || typeof mapping !== 'object') return 0
      load()
      let changed = 0
      for (const entry of Object.values(data.sessions)) {
        if (entry.kind !== 'expert') continue
        const target = mapping[entry.id]
        if (typeof target === 'string' && target !== '' && target !== entry.id) {
          entry.id = target
          changed += 1
        }
      }
      for (const list of Object.values(data.workers)) {
        for (const worker of list) {
          if (typeof worker.expertId !== 'string') continue
          const target = mapping[worker.expertId]
          if (typeof target === 'string' && target !== '' && target !== worker.expertId) {
            worker.expertId = target
            changed += 1
          }
        }
      }
      if (changed > 0) persist()
      return changed
    },

    /** @returns {number} number of stored selections. */
    size() {
      load()
      return Object.keys(data.sessions).length
    },
  }
}
