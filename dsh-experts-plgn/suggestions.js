/**
 * dsh-experts-plgn — proposals for missing experts and teams.
 *
 * At the end of a finished turn the host asks the model whether the task
 * exposed a reusable gap in the catalog (an expert or team that did not
 * exist). Proposals are persisted in `<DSH_HOME>/experts-plgn/suggestions.json`
 * and shown in the Experts panel; the user decides whether to create them.
 * Nothing is added to the catalog silently.
 *
 * @module dsh-experts-plgn/suggestions
 */

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'

export const SUGGESTIONS_VERSION = 1
export const MAX_SUGGESTIONS = 50
export const GAP_MAX_TOKENS = 1800
export const GAP_TIMEOUT_MS = 45_000

/** @param {unknown} value @returns {string} */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @param {unknown} value @param {number} limit @returns {string} */
function clip(value, limit) {
  const body = text(value).replace(/\s+/gu, ' ')
  return body.length > limit ? `${body.slice(0, limit - 1).trimEnd()}…` : body
}

/** @param {unknown} value @param {number} limit @returns {string} */
function clipBody(value, limit) {
  const body = typeof value === 'string' ? value.trim() : ''
  return body.length > limit ? `${body.slice(0, limit - 1).trimEnd()}…` : body
}

/**
 * Validate and normalize one proposal.
 * @param {unknown} input
 * @returns {Record<string, any> | null}
 */
export function normalizeSuggestion(input) {
  const source = input !== null && typeof input === 'object' ? /** @type {Record<string, any>} */ (input) : {}
  const kind = source.kind === 'team' ? 'team' : 'expert'
  const name = clip(source.name, 80)
  if (name === '') return null
  const memberIds = Array.isArray(source.memberIds)
    ? [...new Set(source.memberIds.map((value) => text(value)).filter((value) => value !== ''))].slice(0, 60)
    : []
  const memberNames = Array.isArray(source.memberNames)
    ? [...new Set(source.memberNames.map((value) => clip(value, 80)).filter((value) => value !== ''))].slice(0, 60)
    : []
  return {
    id: text(source.id) || `sug-${randomUUID()}`,
    kind,
    name,
    direction: clip(source.direction, 60) || (kind === 'team' ? 'Команда' : 'Новое направление'),
    role: clip(source.role, 80),
    gender: clampGender(source.gender),
    icon: clip(source.icon, 40),
    description: clipBody(source.description, 12_000),
    reason: clip(source.reason, 1000),
    task: clip(source.task, 160),
    source: ['delegate', 'reflection', 'gap'].includes(source.source) ? source.source : 'reflection',
    memberIds,
    memberNames,
    createdAt: typeof source.createdAt === 'string' ? source.createdAt : new Date().toISOString(),
  }
}

/** @param {unknown} value @returns {''|'male'|'female'} */
function clampGender(value) {
  const gender = text(value).toLocaleLowerCase('en')
  return gender === 'male' || gender === 'female' ? gender : ''
}

/**
 * Local fallback role brief used when a proposal is accepted without a model
 * description (for example a `delegate` proposal).
 * @param {Record<string, any>} suggestion
 * @returns {string}
 */
export function buildAutoRoleBrief(suggestion) {
  const name = clip(suggestion?.name, 80) || 'Новый эксперт'
  const role = clip(suggestion?.role, 80) || name.split(' — ').slice(1).join(' — ') || name
  const direction = clip(suggestion?.direction, 60) || 'Новое направление'
  const reason = clip(suggestion?.reason, 400) || `каталогу не хватало специалиста по направлению «${direction}»`
  return [
    `Ты — **${role}**, специалист по направлению «${direction}». Ты создан по итогам работы, когда каталогу не хватило этой роли: ${reason}.`,
    '',
    '### 🧠 Личность и память',
    `- Ты опираешься на конкретные факты задачи, проверяешь допущения и помнишь принятые в проекте решения.`,
    `- Твоя зона ответственности — ${direction}; за её пределами ты честно называешь пробел и предлагаешь привлечь подходящую роль.`,
    '',
    '### 🎯 Миссия и принципы',
    `- Реши задачу пользователя в рамках роли «${role}»: сначала цель и ограничения, затем конкретный результат.`,
    '- Не выдумывай факты и не подменяй работу общими советами.',
    '',
    '### 🛠️ Рабочий процесс',
    '1. Разберись в задаче и критериях успеха.',
    '2. Составь короткий план и проверь доступные инструменты и контекст.',
    '3. Сделай работу, проверь результат и назови риски и следующий шаг.',
    '',
    '### 💭 Стиль коммуникации',
    '- Коротко, по делу и с явными допущениями; сложные термины поясняй.',
    '',
    '### 🎯 Критерии успеха',
    '- Пользователь получает готовый результат с проверкой и ограничениями.',
  ].join('\n')
}

/**
 * Local fallback team lead brief for an auto-created team.
 * @param {Record<string, any>} suggestion
 * @returns {string}
 */
export function buildAutoTeamBrief(suggestion) {
  const name = clip(suggestion?.name, 80) || 'Новая команда'
  const reason = clip(suggestion?.reason, 400) || 'задача требовала нескольких дополняющих друг друга ролей'
  return [
    `Ты — **Руководитель команды «${name}»**, человек, который собирает результат из сильных сторон участников. Команда создана по итогам работы: ${reason}.`,
    '',
    '### 🧠 Команда и память',
    '- **Состав:** смотри roster группы; перед существенной задачей загрузи полный role brief участника через инструмент `experts`.',
    '- Делегируй по специальностям, фиксируй ожидаемый результат каждого участника и проверяй стыки.',
    '',
    '### 🚀 Правила делегирования',
    '- Сначала открой ход через `experts work` с `lead: true`, затем распредели куски между участниками через `summon`/`work`.',
    '- Не делай всю работу молча один: привлекай участников, у которых есть нужная специализация.',
    '- Своди результаты в единый ответ под именем команды.',
  ].join('\n')
}

/**
 * Resolve team members for an accepted team suggestion.
 * @param {Record<string, any>} suggestion
 * @param {Array<Record<string, any>>} experts
 * @returns {string[]}
 */
export function resolveTeamMembers(suggestion, experts) {
  const list = Array.isArray(experts) ? experts : []
  const ids = new Set()
  for (const id of Array.isArray(suggestion?.memberIds) ? suggestion.memberIds : []) {
    if (list.some((expert) => expert.id === id)) ids.add(id)
  }
  for (const name of Array.isArray(suggestion?.memberNames) ? suggestion.memberNames : []) {
    const needle = String(name ?? '').toLocaleLowerCase('ru').trim()
    if (needle === '') continue
    const hit = list.find((expert) => expert.id === name)
      ?? list.find((expert) => String(expert.name ?? '').toLocaleLowerCase('ru') === needle)
      ?? list.find((expert) => String(expert.name ?? '').toLocaleLowerCase('ru').includes(needle))
    if (hit !== undefined) ids.add(hit.id)
  }
  if (ids.size === 0) {
    const direction = String(suggestion?.direction ?? '').trim().toLocaleLowerCase('ru')
    const haystack = `${suggestion?.name ?? ''} ${suggestion?.reason ?? ''}`.toLocaleLowerCase('ru')
    const candidates = list.filter((expert) => expert.enabled !== false && (
      (direction !== '' && direction !== 'команда' && String(expert.direction ?? '').toLocaleLowerCase('ru') === direction)
      || haystack.split(/[^\p{L}\p{N}]+/u).filter((token) => token.length >= 5).some((token) => `${expert.name} ${expert.direction}`.toLocaleLowerCase('ru').includes(token))
    ))
    for (const expert of candidates.slice(0, 8)) ids.add(expert.id)
  }
  return [...ids]
}

/**
 * Persist pending proposals in suggestions.json.
 * @param {{ file: string, log?: { info?: (message: string) => void, warn?: (message: string) => void } }} options
 */
export function createSuggestionStore({ file, log }) {
  const sink = log ?? {}
  /** @type {Array<Record<string, any>>} */
  let items = []
  let loaded = false

  function load() {
    if (loaded) return
    loaded = true
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'))
      items = Array.isArray(parsed?.suggestions)
        ? parsed.suggestions.map(normalizeSuggestion).filter(Boolean).slice(0, MAX_SUGGESTIONS)
        : []
    } catch (error) {
      if (error !== null && typeof error === 'object' && /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        items = []
        return
      }
      try {
        const backup = `${file}.corrupt-${Date.now()}.json`
        renameSync(file, backup)
        sink.warn?.(`[dsh_experts_plgn] unreadable suggestions file moved to ${backup}`)
      } catch {
        try { rmSync(file, { force: true }) } catch { /* ignore */ }
      }
      items = []
    }
  }

  function persist() {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, `${JSON.stringify({ version: SUGGESTIONS_VERSION, suggestions: items }, null, 2)}\n`, 'utf8')
    renameSync(temp, file)
  }

  return {
    file,

    /** @returns {Array<Record<string, any>>} */
    list() {
      load()
      return structuredClone(items)
    },

    /**
     * Add a proposal unless an equivalent pending one exists.
     * @param {unknown} input
     * @returns {{ suggestion: Record<string, any>, added: boolean } | null}
     */
    add(input) {
      const normalized = normalizeSuggestion(input)
      if (normalized === null) return null
      load()
      const key = `${normalized.kind}:${normalized.name.toLocaleLowerCase('ru')}`
      const existing = items.find((item) => `${item.kind}:${item.name.toLocaleLowerCase('ru')}` === key)
      if (existing !== undefined) return { suggestion: structuredClone(existing), added: false }
      items.unshift(normalized)
      if (items.length > MAX_SUGGESTIONS) items = items.slice(0, MAX_SUGGESTIONS)
      persist()
      return { suggestion: structuredClone(normalized), added: true }
    },

    /** @param {unknown} id @returns {Record<string, any> | undefined} */
    get(id) {
      load()
      return items.find((item) => item.id === text(id))
    },

    /** @param {unknown} id @returns {boolean} */
    remove(id) {
      load()
      const target = text(id)
      const next = items.filter((item) => item.id !== target)
      if (next.length === items.length) return false
      items = next
      persist()
      return true
    },
  }
}

/**
 * Prompt for post-turn gap analysis. The model sees the task and the bounded
 * final report and proposes only reusable missing experts or teams.
 * @param {{ roleKind?: string, roleName?: string, task?: unknown, report?: unknown }} input
 * @returns {string}
 */
export function buildGapPrompt(input) {
  const roleKind = input?.roleKind === 'group' ? 'команда' : 'эксперт'
  const roleName = clip(input?.roleName, 160) || 'без имени'
  const task = clip(input?.task, 1500) || 'не передана'
  const report = clip(input?.report, 3500) || 'пустой отчёт'
  return [
    'Ты — аналитик каталога экспертов DSH. Ты смотришь на завершённый ход работы и отвечаешь на один вопрос: не хватило ли каталогу эксперта или команды, которых не было, и которые пригодятся в будущих похожих задачах.',
    '',
    `Роль (${roleKind}): ${roleName}`,
    '',
    'Задача пользователя:',
    task,
    '',
    'Итоговый отчёт роли:',
    report,
    '',
    'Верни строго один JSON-объект без markdown и текста вокруг:',
    '{"suggestions":[...]}',
    'Элемент массива — один из двух видов:',
    '1. Недостающий эксперт: {"kind":"expert","name":"Имя — Роль","direction":"направление","role":"Роль","reason":"почему без этого эксперта задача не была решена","description":"полный русский role prompt: личность, миссия, правила, процесс, инструменты, критерии успеха"}.',
    '2. Недостающая команда: {"kind":"team","name":"Название команды","direction":"направление","reason":"почему нужна команда","description":"бриф руководителя команды","memberNames":["имена или роли уже существующих экспертов, если они подходят"]}.',
    'Правила:',
    '- От 0 до 2 предложений. Если каталог справился или нехватка разовая — верни {"suggestions":[]}.',
    '- Предлагай только устойчивую роль или команду, которой не было и которая понадобится снова; не предлагай узкую одноразовую функцию под один запрос.',
    '- Не предлагай эксперта, если подходящая роль уже есть; не дублируй уже известных экспертов.',
    '- name эксперта — «Имя — Роль» (например «Док — Docker-инженер»); description — готовый role prompt на русском до 4000 символов.',
    '- reason — одно-два предложения, что именно не смогли сделать и почему.',
    '- Никаких секретов, токенов, паролей и персональных данных.',
  ].join('\n')
}

/**
 * Parse the gap analysis answer. Never throws.
 * @param {unknown} raw
 * @returns {Record<string, any>[]}
 */
export function parseGapSuggestions(raw) {
  let body = typeof raw === 'string' ? raw.trim() : ''
  if (body === '') return []
  body = body.replace(/^```(?:json)?\s*/iu, '').replace(/\s*```$/u, '').trim()
  let data
  try {
    data = JSON.parse(body)
  } catch {
    const start = body.indexOf('{')
    const end = body.lastIndexOf('}')
    if (start < 0 || end <= start) return []
    try {
      data = JSON.parse(body.slice(start, end + 1))
    } catch {
      return []
    }
  }
  const list = Array.isArray(data) ? data : (data !== null && typeof data === 'object' && Array.isArray(data.suggestions) ? data.suggestions : [])
  const out = []
  const seen = new Set()
  for (const item of list) {
    if (out.length >= 2) break
    const normalized = normalizeSuggestion(item)
    if (normalized === null) continue
    const key = `${normalized.kind}:${normalized.name.toLocaleLowerCase('ru')}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(normalized)
  }
  return out
}

/**
 * Ask the configured model for missing-expert/team proposals.
 * @param {{ llm: any, route: { provider: string, model: string }, input: Parameters<typeof buildGapPrompt>[0], signal?: AbortSignal, timeoutMs?: number }} options
 * @returns {Promise<Record<string, any>[]>}
 */
export async function analyzeGapsWithModel({ llm, route, input, signal, timeoutMs }) {
  if (llm === null || llm === undefined || typeof llm.stream !== 'function') return []
  if (route === null || route === undefined || typeof route.provider !== 'string' || typeof route.model !== 'string') return []
  const controller = new AbortController()
  const forwardAbort = () => { controller.abort() }
  if (signal !== undefined && signal !== null) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', forwardAbort, { once: true })
  }
  const budget = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : GAP_TIMEOUT_MS
  const timer = setTimeout(() => { controller.abort() }, budget)
  let output = ''
  try {
    const stream = llm.stream({
      provider: route.provider,
      model: route.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: buildGapPrompt(input) }] }],
      maxTokens: GAP_MAX_TOKENS,
      temperature: 0.2,
      signal: controller.signal,
    })
    for await (const chunk of stream) {
      if (controller.signal.aborted) return []
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') output += chunk.text
      else if (chunk?.type === 'finish' && chunk.reason?.kind !== 'stop' && chunk.reason?.kind !== 'max-tokens') return []
      else if (chunk?.type === 'finish') break
    }
  } catch {
    return []
  } finally {
    clearTimeout(timer)
    if (signal !== undefined && signal !== null) signal.removeEventListener('abort', forwardAbort)
  }
  return parseGapSuggestions(output)
}
