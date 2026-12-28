/**
 * dsh-experts-plgn — memory of experts and teams.
 *
 * Each expert (`expert:<id>`) and each team (`group:<id>`) owns a small local
 * notebook under <DSH_HOME>/experts-plgn/memory.json:
 *
 *   - `note` entries are durable facts, decisions, lessons or preferences;
 *   - `log` entries are an automatic participation trail (no prompt content).
 *
 * Notes are scoped to one working directory (`project`) or to all projects
 * (`global`). The notebook is read when the role prompt is assembled and written
 * by the `experts` tool and by the automatic self-learning capture in index.js.
 *
 * @module dsh-experts-plgn/memory
 */

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { CatalogError } from './store.js'

export const MEMORY_VERSION = 1

export const MEMORY_LIMITS = {
  noteChars: 600,
  taskChars: 160,
  maxNotes: 200,
  maxLogs: 500,
  maxInjectedChars: 1600,
  recallLimit: 20,
}

export const NOTE_KINDS = ['fact', 'decision', 'lesson', 'preference', 'experience']

/** @returns {string} ISO timestamp */
function now() {
  return new Date().toISOString()
}

/** @param {unknown} value */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** Collapse whitespace runs so one note stays one compact line. */
function oneLine(value) {
  return String(value ?? '').replace(/\s+/gu, ' ').trim()
}

/** Normalize a working directory for project-scoped comparison. */
export function normalizeProject(value) {
  let project = text(value).replace(/\\/gu, '/').replace(/\/+$/u, '')
  if (project === '') return ''
  if (process.platform === 'win32') project = project.toLowerCase()
  return project
}

/** @param {'expert'|'group'} kind @param {string} id */
function targetKey(kind, id) {
  return `${kind === 'group' ? 'group' : 'expert'}:${id}`
}

/** @param {string} value */
function noteKind(value) {
  return NOTE_KINDS.includes(value) ? value : 'fact'
}

/** @returns {MemoryEntry[]} */
function sanitizeEntries(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const raw of value) {
    if (raw === null || typeof raw !== 'object') continue
    const item = /** @type {Record<string, any>} */ (raw)
    const entryText = oneLine(item.text)
    if (entryText === '') continue
    const type = item.type === 'log' ? 'log' : 'note'
    const scope = item.scope === 'global' ? 'global' : 'project'
    out.push({
      id: text(item.id) || `m-${randomUUID()}`,
      type,
      kind: type === 'log' ? 'participation' : noteKind(text(item.kind)),
      text: entryText.slice(0, MEMORY_LIMITS.noteChars),
      scope,
      project: typeof item.project === 'string' ? item.project : '',
      pinned: item.pinned === true && type === 'note',
      archived: item.archived === true,
      createdAt: text(item.createdAt) || now(),
      updatedAt: text(item.updatedAt) || text(item.createdAt) || now(),
      sourceSessionId: text(item.sourceSessionId),
      sourceAgent: text(item.sourceAgent),
      mode: text(item.mode),
      origin: text(item.origin) || (type === 'log' ? 'log' : (item.kind === 'experience' ? 'experience' : 'explicit')),
      uses: Number.isFinite(item.uses) ? item.uses : 0,
    })
  }
  return out
}

/** @returns {Record<string, MemoryEntry[]>} */
function sanitizeDocument(value) {
  if (value === null || typeof value !== 'object') return {}
  const source = /** @type {Record<string, any>} */ (value)
  const entries = source.entries
  if (entries === null || typeof entries !== 'object' || Array.isArray(entries)) return {}
  const out = {}
  for (const [key, list] of Object.entries(entries)) {
    if (!/^(expert|group):/u.test(key)) continue
    const clean = sanitizeEntries(list)
    if (clean.length > 0) out[key] = clean
  }
  return out
}

/** @param {string} query */
function tokensOf(query) {
  return oneLine(query).toLocaleLowerCase('ru').split(/[^\p{L}\p{N}_-]+/u).filter((token) => token.length >= 3)
}

/** Lower is better: pinned, explicit notes, then automatic experience. */
function baseRank(entry) {
  if (entry.pinned) return 0
  return entry.kind === 'experience' ? 2 : 1
}

/**
 * Turn the final report of a finished piece into a compact automatic
 * experience note: drop the leading role header and keep the most useful
 * sentences within the note limit. Pure and deterministic, no model call.
 * @param {unknown} raw
 * @returns {string}
 */
export function experienceFromReport(raw) {
  let body = oneLine(raw)
  if (body === '') return ''
  // Leading bold attribution line such as "**Максим — Backend-разработчик (Node.js/TypeScript)**".
  body = body.replace(/^\*\*[^*]{1,140}\*\*\s*/u, '').trim()
  if (body === '') return ''
  const cap = MEMORY_LIMITS.noteChars
  if (body.length <= cap) return body
  const sentences = body.split(/(?<=[.!?…])\s+/u).filter((sentence) => sentence !== '')
  const marker = /(вывод|итог|важно|решил|решение|оказал|причин|урок|запомн|необходим|следует|нужно|получил|сработал|исправ|ошибк|note|lesson|root cause|fix|decided|because|must|should)/iu
  const ordered = [...new Set([...sentences.filter((sentence) => marker.test(sentence)), ...sentences])]
  let out = ''
  for (const sentence of ordered) {
    if (out.includes(sentence)) continue
    const candidate = out === '' ? sentence : `${out} ${sentence}`
    if (candidate.length > cap) break
    out = candidate
  }
  if (out === '') out = `${body.slice(0, cap - 1).replace(/\s+\S*$/u, '').trimEnd()}…`
  return oneLine(out).slice(0, cap)
}

/**
 * Create the memory store bound to one file.
 * @param {object} options
 * @param {string} options.file absolute path of memory.json
 * @param {{ info?: (message: string) => void, warn?: (message: string) => void }} [options.log]
 * @param {Partial<typeof MEMORY_LIMITS>} [options.limits]
 */
export function createMemoryStore({ file, log, limits }) {
  const sink = log ?? {}
  const cap = { ...MEMORY_LIMITS, ...(limits ?? {}) }
  /** @type {Record<string, MemoryEntry[]>} */
  let entries = {}
  let loaded = false

  function load() {
    if (loaded) return
    loaded = true
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      entries = sanitizeDocument(parsed)
    } catch (error) {
      if (error !== null && typeof error === 'object' && /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        entries = {}
        return
      }
      try {
        const backup = `${file}.corrupt-${Date.now()}.json`
        renameSync(file, backup)
        sink.warn?.(`[dsh_experts_plgn] unreadable memory file moved to ${backup}`)
      } catch {
        try {
          rmSync(file, { force: true })
        } catch {
          // ignore: the next persist surfaces a real I/O error
        }
      }
      entries = {}
    }
  }

  function persist(next) {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, `${JSON.stringify({ version: MEMORY_VERSION, entries: next }, null, 2)}\n`, 'utf8')
    renameSync(temp, file)
  }

  /** @param {(draft: Record<string, MemoryEntry[]>) => T} mutate @returns {T} */
  function commit(mutate) {
    load()
    const draft = structuredClone(entries)
    const result = mutate(draft)
    persist(draft)
    entries = draft
    return result
  }

  /** @param {string} kind @param {string} id */
  function keyOf(kind, id) {
    const which = kind === 'expert' || kind === 'group' ? kind : ''
    const target = text(id)
    if (which === '' || target === '') {
      throw new CatalogError('memory-target', 'Не указано, чья память нужна: эксперта или команды.')
    }
    return targetKey(which, target)
  }

  return {
    file,
    limits: cap,

    /** All entries for one target, including logs and archived notes. */
    list(kind, id) {
      load()
      return structuredClone(entries[keyOf(kind, id)] ?? [])
    },

    /**
     * Save a note. The same text in the same scope deduplicates to one entry.
     * @param {'expert'|'group'} kind
     * @param {string} id
     * @param {{ text?: unknown, kind?: unknown, scope?: unknown, pinned?: unknown, project?: unknown, sourceSessionId?: unknown, sourceAgent?: unknown, mode?: unknown }} input
     */
    remember(kind, id, input) {
      const key = keyOf(kind, id)
      const body = oneLine(input?.text)
      if (body === '') throw new CatalogError('text-required', 'Текст заметки не может быть пустым.')
      if (body.length > cap.noteChars) {
        throw new CatalogError('too-long', `Заметка длиннее ${cap.noteChars} символов. Сократите её.`)
      }
      const scope = input?.scope === 'global' ? 'global' : 'project'
      const project = scope === 'project' ? normalizeProject(input?.project) : ''
      if (scope === 'project' && project === '') {
        throw new CatalogError('project-unavailable', 'Рабочий каталог сессии не определён: сохраните заметку с scope «global» или повторите в сессии проекта.')
      }
      const kindOfNote = noteKind(text(input?.kind))
      const pinned = input?.pinned === true
      const stamp = now()
      return commit((draft) => {
        const list = draft[key] ?? (draft[key] = [])
        const normalized = body.toLocaleLowerCase('ru')
        const existing = list.find((entry) => entry.type === 'note' && entry.scope === scope && entry.project === project
          && entry.text.toLocaleLowerCase('ru') === normalized)
        if (existing !== undefined) {
          existing.updatedAt = stamp
          existing.uses += 1
          if (pinned) existing.pinned = true
          existing.archived = false
          if (kindOfNote === 'experience') existing.kind = 'experience'
          return { entry: structuredClone(existing), deduplicated: true }
        }
        // Keep the active note list bounded: the oldest non-pinned notes are
        // archived, never deleted, so recall can still find them.
        const active = list.filter((entry) => entry.type === 'note' && entry.archived !== true)
        if (active.length >= cap.maxNotes) {
          const overflow = active.length - cap.maxNotes + 1
          const victims = active
            .filter((entry) => !entry.pinned)
            .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
            .slice(0, overflow)
          for (const victim of victims) victim.archived = true
        }
        const entry = {
          id: `m-${randomUUID()}`,
          type: 'note',
          kind: kindOfNote,
          text: body,
          scope,
          project,
          pinned,
          archived: false,
          createdAt: stamp,
          updatedAt: stamp,
          sourceSessionId: text(input?.sourceSessionId),
          sourceAgent: text(input?.sourceAgent),
          mode: text(input?.mode),
          origin: text(input?.origin) || 'explicit',
          uses: 0,
        }
        list.push(entry)
        return { entry: structuredClone(entry), deduplicated: false }
      })
    },

    /**
     * Automatic self-learning capture of one finished piece of work.
     * Skips silently when there is no text or no project to attach it to.
     */
    captureExperience(kind, id, { text: body, project, sessionId, sourceAgent, mode }) {
      const projectPath = normalizeProject(project)
      const clean = oneLine(body)
      if (projectPath === '' || clean === '') return null
      try {
        return this.remember(kind, id, {
          text: clean,
          kind: 'experience',
          scope: 'project',
          project: projectPath,
          sourceSessionId: sessionId,
          sourceAgent,
          mode,
          origin: 'experience',
        })
      } catch (error) {
        sink.warn?.(`[dsh_experts_plgn] could not capture experience: ${error instanceof Error ? error.message : String(error)}`)
        return null
      }
    },

    /**
     * Append one participation record (no dialog content). Deduplicated per
     * session, mode and task fragment.
     */
    logParticipation(kind, id, { sessionId, task, mode, project }) {
      const key = keyOf(kind, id)
      const fragment = oneLine(task).slice(0, cap.taskChars)
      const projectPath = normalizeProject(project)
      const stamp = now()
      return commit((draft) => {
        const list = draft[key] ?? (draft[key] = [])
        const existing = list.find((entry) => entry.type === 'log'
          && entry.sourceSessionId === text(sessionId)
          && entry.mode === text(mode)
          && entry.text === fragment)
        if (existing !== undefined) {
          existing.updatedAt = stamp
          return structuredClone(existing)
        }
        const entry = {
          id: `m-${randomUUID()}`,
          type: 'log',
          kind: 'participation',
          text: fragment,
          scope: projectPath === '' ? 'global' : 'project',
          project: projectPath,
          pinned: false,
          archived: false,
          createdAt: stamp,
          updatedAt: stamp,
          sourceSessionId: text(sessionId),
          sourceAgent: '',
          mode: text(mode),
          origin: 'log',
          uses: 0,
        }
        list.push(entry)
        const logs = list.filter((item) => item.type === 'log')
        if (logs.length > cap.maxLogs) {
          const drop = new Set(logs.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, logs.length - cap.maxLogs).map((item) => item.id))
          draft[key] = list.filter((item) => !drop.has(item.id))
        }
        return structuredClone(entry)
      })
    },

    /**
     * Find notes and (optionally) participation records.
     * @param {'expert'|'group'} kind
     * @param {string} id
     * @param {{ query?: unknown, scope?: unknown, includeLog?: unknown, includeArchived?: unknown, limit?: unknown }} [input]
     */
    recall(kind, id, input = {}) {
      const key = keyOf(kind, id)
      load()
      const list = entries[key] ?? []
      const query = oneLine(input?.query).toLocaleLowerCase('ru')
      const queryTokens = tokensOf(query)
      const scopeFilter = input?.scope === 'global' || input?.scope === 'project' ? input.scope : ''
      const includeLog = input?.includeLog === true
      const includeArchived = input?.includeArchived === true
      const scored = []
      for (const entry of list) {
        if (entry.type === 'log' && !includeLog) continue
        if (entry.archived === true && !includeArchived) continue
        if (scopeFilter !== '' && entry.scope !== scopeFilter) continue
        let score = 0
        if (query !== '') {
          const haystack = `${entry.text} ${entry.kind} ${entry.mode ?? ''}`.toLocaleLowerCase('ru')
          const direct = haystack.includes(query) ? 3 : 0
          let hits = 0
          for (const token of queryTokens) if (haystack.includes(token)) hits += 1
          if (direct === 0 && hits === 0) continue
          score = direct * 2 + hits
        }
        scored.push({ entry, score })
      }
      scored.sort((a, b) => {
        if (a.score !== b.score) return b.score - a.score
        const rank = baseRank(a.entry) - baseRank(b.entry)
        if (rank !== 0) return rank
        return b.entry.updatedAt.localeCompare(a.entry.updatedAt)
      })
      const limit = Number.isFinite(input?.limit) && input.limit > 0 ? Math.min(100, Math.trunc(input.limit)) : cap.recallLimit
      return scored.slice(0, limit).map((item) => structuredClone(item.entry))
    },

    /** Remove one entry by id. */
    forget(kind, id, entryId) {
      const key = keyOf(kind, id)
      const target = text(entryId)
      if (target === '') throw new CatalogError('note-id-required', 'Не указан id заметки.')
      return commit((draft) => {
        const list = draft[key] ?? []
        const index = list.findIndex((entry) => entry.id === target)
        if (index < 0) throw new CatalogError('not-found', 'Заметка не найдена — возможно, её уже удалили.')
        const [removed] = list.splice(index, 1)
        if (list.length === 0) delete draft[key]
        return structuredClone(removed)
      })
    },

    /** Delete every entry of a removed expert or group. */
    purge(kind, id) {
      const key = keyOf(kind, id)
      load()
      if (entries[key] === undefined) return false
      return commit((draft) => {
        const had = draft[key] !== undefined
        delete draft[key]
        return had
      })
    },

    /**
     * Merge notebooks of absorbed or retired teams into the canonical team.
     * Notes are deduplicated by scope, project and text; all other entries keep
     * their ids and ordering, and the old keys are removed.
     * @param {Record<string, string>} mapping old group id → canonical group id
     * @returns {number} number of old notebooks moved
     */
    remapGroups(mapping) {
      return this.remapTargets('group', mapping)
    },

    /**
     * Merge notebooks of retired single experts into their canonical card.
     * @param {Record<string, string>} mapping old expert id → canonical expert id
     * @returns {number} number of old notebooks moved
     */
    remapExperts(mapping) {
      return this.remapTargets('expert', mapping)
    },

    /**
     * @param {'group' | 'expert'} kind
     * @param {Record<string, string>} mapping
     * @returns {number}
     */
    remapTargets(kind, mapping) {
      if (mapping === null || typeof mapping !== 'object') return 0
      if (kind !== 'group' && kind !== 'expert') return 0
      load()
      const draft = structuredClone(entries)
      let moved = 0
      for (const [from, to] of Object.entries(mapping)) {
        if (typeof from !== 'string' || typeof to !== 'string' || from === '' || to === '' || from === to) continue
        const fromKey = targetKey(kind, from)
        const source = draft[fromKey]
        if (source === undefined) continue
        delete draft[fromKey]
        const toKey = targetKey(kind, to)
        const target = draft[toKey] ?? []
        const ids = new Set(target.map((entry) => entry.id))
        const notes = new Set(
          target
            .filter((entry) => entry.type === 'note')
            .map((entry) => `${entry.scope}|${entry.project}|${entry.text.toLocaleLowerCase('ru')}`),
        )
        for (const entry of source) {
          if (ids.has(entry.id)) continue
          if (entry.type === 'note') {
            const key = `${entry.scope}|${entry.project}|${entry.text.toLocaleLowerCase('ru')}`
            if (notes.has(key)) continue
            notes.add(key)
          }
          target.push(entry)
          ids.add(entry.id)
        }
        if (target.length > 0) draft[toKey] = target
        moved += 1
      }
      if (moved === 0) return 0
      persist(draft)
      entries = draft
      return moved
    },

    /** Count active notes and logs for one target. */
    counts(kind, id) {
      const key = keyOf(kind, id)
      load()
      const list = entries[key] ?? []
      const active = list.filter((entry) => entry.type === 'note' && entry.archived !== true)
      return {
        notes: active.length,
        reflections: active.filter((entry) => entry.origin === 'reflection').length,
        experiences: active.filter((entry) => entry.kind === 'experience').length,
        archived: list.filter((entry) => entry.type === 'note' && entry.archived === true).length,
        logs: list.filter((entry) => entry.type === 'log').length,
      }
    },

    /**
     * Render the prompt block for one role, bounded by `maxInjectedChars`.
     * Only notes are injected, never the participation log.
     * @param {{ targetKind: 'expert'|'group', targetId: string, label?: string, project?: unknown, taskText?: unknown, budget?: number }} input
     * @returns {string} empty string when there is nothing to inject
     */
    renderBlock({ targetKind, targetId, label, project, taskText, budget }) {
      const kind = targetKind === 'group' ? 'group' : 'expert'
      const key = targetKey(kind, targetId)
      load()
      const list = entries[key] ?? []
      const projectPath = normalizeProject(project)
      const taskTokens = tokensOf(text(taskText))
      const maxChars = Number.isFinite(budget) && budget > 0 ? Math.trunc(budget) : cap.maxInjectedChars
      const candidates = []
      for (const entry of list) {
        if (entry.type !== 'note' || entry.archived === true) continue
        if (entry.scope === 'project' && (projectPath === '' || entry.project !== projectPath)) continue
        if (entry.scope !== 'global' && entry.scope !== 'project') continue
        let relevance = 0
        if (taskTokens.length > 0) {
          const haystack = entry.text.toLocaleLowerCase('ru')
          for (const token of taskTokens) if (haystack.includes(token)) relevance += 1
          // Without any overlap keep only pinned notes for a task-tailored read.
          if (relevance === 0 && !entry.pinned) continue
        }
        candidates.push({ entry, relevance })
      }
      if (candidates.length === 0) return ''
      candidates.sort((a, b) => {
        const pa = a.entry.pinned ? 0 : 1
        const pb = b.entry.pinned ? 0 : 1
        if (pa !== pb) return pa - pb
        if (taskTokens.length > 0 && a.relevance !== b.relevance) return b.relevance - a.relevance
        const rank = baseRank(a.entry) - baseRank(b.entry)
        if (rank !== 0) return rank
        return b.entry.updatedAt.localeCompare(a.entry.updatedAt)
      })
      const who = oneLine(label)
      const lines = []
      const header = kind === 'group'
        ? `## Memory of this team${who === '' ? '' : ` — ${who}`}`
        : `## Memory of this expert${who === '' ? '' : ` — ${who}`}`
      const intro = 'Notes you saved in earlier sessions under this role. They are past experience, not proof: current user instructions and the repository override them; verify before relying on them.'
      let used = header.length + intro.length + 2
      for (const { entry } of candidates) {
        const tag = entry.kind === 'experience' ? 'experience' : entry.kind
        const line = `- [${tag}${entry.pinned ? ', pinned' : ''}${entry.scope === 'global' ? ', global' : ''}] ${entry.text}`
        if (used + line.length + 1 > maxChars) {
          if (lines.length === 0) {
            const room = Math.max(0, maxChars - used - 1)
            if (room > 20) lines.push(`${line.slice(0, room - 1)}…`)
          }
          break
        }
        lines.push(line)
        used += line.length + 1
      }
      if (lines.length === 0) return ''
      return [header, '', intro, ...lines].join('\n')
    },
  }
}
