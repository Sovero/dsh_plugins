/**
 * dsh-experts-plgn — collaboration links between experts.
 *
 * Every `summon` from one expert to another and every `delegate` handoff is
 * counted as a directed link. The aggregate answers "who calls whom" and gives
 * each expert an interaction rating without keeping dialog content.
 *
 * @module dsh-experts-plgn/collaboration
 */

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export const COLLAB_VERSION = 1
export const MAX_COLLAB_EDGES = 1000
const KINDS = new Set(['summon', 'delegate', 'work'])

/** @param {unknown} value @returns {string} */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @param {unknown} value @returns {string} */
function cleanName(value) {
  return text(value).replace(/\s+/gu, ' ').slice(0, 160)
}

/**
 * @param {{ fromId?: unknown, toId?: unknown }} edge
 * @returns {boolean}
 */
function validEdge(edge) {
  return edge !== null && typeof edge === 'object'
    && text(/** @type {Record<string, unknown>} */ (edge).fromId) !== ''
    && text(/** @type {Record<string, unknown>} */ (edge).toId) !== ''
}

/**
 * @param {unknown} value
 * @returns {{ fromId: string, fromName: string, toId: string, toName: string, kind: string, teamId: string, teamName: string, count: number, firstAt: string, lastAt: string }[]}
 */
function sanitizeEdges(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const raw of value) {
    if (!validEdge(raw)) continue
    const item = /** @type {Record<string, any>} */ (raw)
    const fromId = text(item.fromId)
    const toId = text(item.toId)
    if (fromId === toId) continue
    out.push({
      fromId,
      fromName: cleanName(item.fromName) || fromId,
      toId,
      toName: cleanName(item.toName) || toId,
      kind: KINDS.has(item.kind) ? item.kind : 'summon',
      teamId: text(item.teamId),
      teamName: cleanName(item.teamName),
      count: Number.isFinite(item.count) && item.count > 0 ? Math.min(1_000_000, Math.trunc(item.count)) : 1,
      firstAt: typeof item.firstAt === 'string' ? item.firstAt : '',
      lastAt: typeof item.lastAt === 'string' ? item.lastAt : '',
    })
    if (out.length >= MAX_COLLAB_EDGES) break
  }
  return out
}

/**
 * @param {{ file: string, log?: { info?: (message: string) => void, warn?: (message: string) => void } }} options
 */
export function createCollaborationStore({ file, log }) {
  const sink = log ?? {}
  /** @type {ReturnType<typeof sanitizeEdges>} */
  let edges = []
  let loaded = false

  function load() {
    if (loaded) return
    loaded = true
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      edges = sanitizeEdges(parsed?.edges)
    } catch (error) {
      if (error !== null && typeof error === 'object' && /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        edges = []
        return
      }
      try {
        const backup = `${file}.corrupt-${Date.now()}.json`
        renameSync(file, backup)
        sink.warn?.(`[dsh_experts_plgn] unreadable collaboration file moved to ${backup}`)
      } catch {
        try {
          rmSync(file, { force: true })
        } catch {
          // ignore: persist will report a real I/O error
        }
      }
      edges = []
    }
  }

  function persist() {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, `${JSON.stringify({ version: COLLAB_VERSION, edges }, null, 2)}\n`, 'utf8')
    renameSync(temp, file)
  }

  /**
   * @param {unknown} value
   * @returns {ReturnType<typeof sanitizeEdges>[number] | null}
   */
  function normalize(value) {
    const item = value !== null && typeof value === 'object' ? /** @type {Record<string, any>} */ (value) : {}
    const fromId = text(item.fromId)
    const toId = text(item.toId)
    if (fromId === '' || toId === '' || fromId === toId) return null
    return {
      fromId,
      fromName: cleanName(item.fromName) || fromId,
      toId,
      toName: cleanName(item.toName) || toId,
      kind: KINDS.has(item.kind) ? item.kind : 'summon',
      teamId: text(item.teamId),
      teamName: cleanName(item.teamName),
      count: 0,
      firstAt: '',
      lastAt: '',
    }
  }

  return {
    file,

    /** @returns {ReturnType<typeof sanitizeEdges>} */
    list() {
      load()
      return structuredClone(edges)
    },

    /**
     * Record one directed collaboration. Returns false for invalid/self links.
     * @param {unknown} input
     * @returns {boolean}
     */
    record(input) {
      const edge = normalize(input)
      if (edge === null) return false
      load()
      const stamp = new Date().toISOString()
      const existing = edges.find((item) => item.fromId === edge.fromId && item.toId === edge.toId && item.kind === edge.kind)
      if (existing !== undefined) {
        existing.count += 1
        existing.lastAt = stamp
        if (edge.teamId !== '') existing.teamId = edge.teamId
        if (edge.teamName !== '') existing.teamName = edge.teamName
        if (edge.fromName !== '') existing.fromName = edge.fromName
        if (edge.toName !== '') existing.toName = edge.toName
      } else {
        edges.push({ ...edge, count: 1, firstAt: stamp, lastAt: stamp })
        if (edges.length > MAX_COLLAB_EDGES) {
          edges.sort((a, b) => (a.lastAt || a.firstAt).localeCompare(b.lastAt || b.firstAt))
          edges = edges.slice(-MAX_COLLAB_EDGES)
        }
      }
      persist()
      return true
    },

    /**
     * Rewrite team metadata on collaboration edges after a seed merge, so old
     * summons still count toward the canonical team rating.
     * @param {Record<string, string>} mapping old group id → canonical group id
     * @param {Record<string, string>} [names] canonical group id → team name
     * @returns {number} number of changed edges
     */
    remapTeams(mapping, names = {}) {
      if (mapping === null || typeof mapping !== 'object') return 0
      load()
      let changed = 0
      const next = edges.map((edge) => {
        let teamId = edge.teamId
        let teamName = edge.teamName
        if (teamId !== '' && typeof mapping[teamId] === 'string' && mapping[teamId] !== '' && mapping[teamId] !== teamId) {
          teamId = mapping[teamId]
        }
        if (teamId !== '' && typeof names[teamId] === 'string' && names[teamId] !== '' && teamName !== names[teamId]) {
          teamName = names[teamId]
        }
        if (teamId === edge.teamId && teamName === edge.teamName) return edge
        changed += 1
        return { ...edge, teamId, teamName }
      })
      if (changed === 0) return 0
      edges = next
      persist()
      return changed
    },

    /**
     * Move collaboration edges of retired single experts to their canonical
     * cards. An edge whose both ends merge into one expert is dropped because
     * it would otherwise become a self-link.
     * @param {Record<string, string>} mapping old expert id → canonical expert id
     * @param {Record<string, string>} [names] canonical expert id → expert name
     * @returns {number} number of changed or dropped edges
     */
    remapExperts(mapping, names = {}) {
      if (mapping === null || typeof mapping !== 'object') return 0
      load()
      let changed = 0
      const next = []
      for (const edge of edges) {
        let fromId = edge.fromId
        let toId = edge.toId
        let fromName = edge.fromName
        let toName = edge.toName
        let touched = false
        if (typeof mapping[fromId] === 'string' && mapping[fromId] !== '' && mapping[fromId] !== fromId) {
          fromId = mapping[fromId]
          touched = true
        }
        if (typeof mapping[toId] === 'string' && mapping[toId] !== '' && mapping[toId] !== toId) {
          toId = mapping[toId]
          touched = true
        }
        if (!touched) {
          next.push(edge)
          continue
        }
        changed += 1
        if (fromId === toId) continue
        if (typeof names[fromId] === 'string' && names[fromId] !== '') fromName = names[fromId]
        if (typeof names[toId] === 'string' && names[toId] !== '') toName = names[toId]
        next.push({ ...edge, fromId, fromName, toId, toName })
      }
      if (changed === 0) return 0
      edges = next
      persist()
      return changed
    },

    /**
     * Aggregate interaction ratings by expert id.
     * @returns {Record<string, { outgoing: number, incoming: number, total: number, topPartners: Array<{ id: string, name: string, count: number }>, teams: string[] }>}
     */
    byExpert() {
      load()
      /** @type {Map<string, { name: string, outgoing: number, incoming: number, partners: Map<string, { id: string, name: string, count: number }>, teams: Set<string> }>} */
      const map = new Map()
      const ensure = (id, name) => {
        if (!map.has(id)) map.set(id, { name, outgoing: 0, incoming: 0, partners: new Map(), teams: new Set() })
        const row = map.get(id)
        if (row.name === '' && name !== '') row.name = name
        return row
      }
      for (const edge of edges) {
        const from = ensure(edge.fromId, edge.fromName)
        const to = ensure(edge.toId, edge.toName)
        from.outgoing += edge.count
        to.incoming += edge.count
        if (edge.teamName !== '') { from.teams.add(edge.teamName); to.teams.add(edge.teamName) }
        if (edge.teamId !== '') { from.teams.add(edge.teamId); to.teams.add(edge.teamId) }
        const a = from.partners.get(edge.toId) ?? { id: edge.toId, name: edge.toName, count: 0 }
        a.count += edge.count
        a.name = edge.toName || a.name
        from.partners.set(edge.toId, a)
        const b = to.partners.get(edge.fromId) ?? { id: edge.fromId, name: edge.fromName, count: 0 }
        b.count += edge.count
        b.name = edge.fromName || b.name
        to.partners.set(edge.fromId, b)
      }
      const out = {}
      for (const [id, row] of map) {
        const topPartners = [...row.partners.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru')).slice(0, 3)
        out[id] = {
          outgoing: row.outgoing,
          incoming: row.incoming,
          total: row.outgoing + row.incoming,
          topPartners,
          teams: [...row.teams],
        }
      }
      return out
    },
  }
}
