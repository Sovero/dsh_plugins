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
 * @typedef {object} RoleSelection
 * @property {'expert' | 'group'} kind
 * @property {string} id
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
  /** @type {{ version: number, sessions: Record<string, RoleSelection> }} */
  let data = { version: ROLES_VERSION, sessions: {} }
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
        clean[sessionId] = { kind, id, updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : now() }
      }
      data = { version: ROLES_VERSION, sessions: clean }
      prune(data)
      return
    } catch (error) {
      if (error !== null && typeof error === 'object' && /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        data = { version: ROLES_VERSION, sessions: {} }
        return
      }
      try {
        const backup = `${file}.corrupt-${Date.now()}.json`
        renameSync(file, backup)
        sink.warn?.(`[dsh_experts_plgn] unreadable role file moved to ${backup}`)
      } catch {
        // A missing file or a read-only directory is fine; writes surface issues.
      }
      data = { version: ROLES_VERSION, sessions: {} }
    }
  }

  /** Write the document atomically. */
  function persist() {
    mkdirSync(dirname(file), { recursive: true })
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
    if (entries.length <= limit) return
    entries.sort((left, right) => String(right[1].updatedAt).localeCompare(String(left[1].updatedAt)))
    draft.sessions = Object.fromEntries(entries.slice(0, limit))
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
     * @returns {RoleSelection}
     */
    set(sessionId, kind, id) {
      const key = sessionKey(sessionId)
      if (kind !== 'expert' && kind !== 'group') throw new Error('invalid role kind')
      const target = typeof id === 'string' ? id.trim() : ''
      if (target === '') throw new Error('invalid role id')
      load()
      const existing = data.sessions[key]
      if (existing !== undefined && existing.kind === kind && existing.id === target) {
        existing.updatedAt = now()
        return { ...existing }
      }
      const entry = { kind, id: target, updatedAt: now() }
      data.sessions[key] = entry
      prune(data)
      persist()
      return { ...entry }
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
      if (!(key in data.sessions)) return false
      delete data.sessions[key]
      persist()
      return true
    },

    /**
     * Drop every selection that points at one expert or group, so a disabled or
     * deleted role cannot stay attached to conversations.
     * @param {'expert' | 'group'} kind
     * @param {string} id
     * @returns {number} number of cleared sessions.
     */
    clearByTarget(kind, id) {
      const target = typeof id === 'string' ? id.trim() : ''
      if (target === '' || (kind !== 'expert' && kind !== 'group')) return 0
      load()
      let cleared = 0
      for (const [sessionId, entry] of Object.entries(data.sessions)) {
        if (entry.kind === kind && entry.id === target) {
          delete data.sessions[sessionId]
          cleared += 1
        }
      }
      if (cleared > 0) persist()
      return cleared
    },

    /** @returns {number} number of stored selections. */
    size() {
      load()
      return Object.keys(data.sessions).length
    },
  }
}
