/**
 * dsh-experts-plgn — background reflection for self-learning memory.
 *
 * When an expert or team finishes a substantial piece of work, the host asks
 * the configured model to distill the durable lessons of that turn into a few
 * short notes. Only the task text, the bounded final report and the already
 * known notes are sent; the full dialog never leaves the process. Any failure
 * or non-JSON answer yields an empty list, and the host falls back to the
 * deterministic excerpt capture.
 *
 * @module dsh-experts-plgn/reflect
 */

import { MEMORY_LIMITS } from './memory.js'

export const REFLECT_MAX_NOTES = 3
export const REFLECT_TIMEOUT_MS = 45_000
export const REFLECT_MAX_TOKENS = 900
export const REFLECT_MIN_REPORT_CHARS = 160

/** @param {unknown} value @param {number} limit */
function clip(value, limit) {
  const body = typeof value === 'string' ? value.trim() : ''
  if (body.length <= limit) return body
  return `${body.slice(0, limit - 1).trimEnd()}…`
}

/**
 * Compose the reflection instruction for the model.
 * @param {{ roleKind?: string, roleName?: string, task?: unknown, report?: unknown, known?: unknown[] }} input
 * @returns {string}
 */
export function buildReflectionPrompt(input) {
  const roleKind = input?.roleKind === 'group' ? 'команда' : 'эксперт'
  const roleName = clip(input?.roleName, 160) || 'без имени'
  const task = clip(input?.task, 1500) || 'не передан'
  const report = clip(input?.report, 3500) || 'пустой отчёт'
  const known = Array.isArray(input?.known)
    ? input.known.filter((item) => typeof item === 'string' && item.trim() !== '').slice(0, 8).map((item) => `- ${clip(item, 300)}`)
    : []
  return [
    'Ты — методист памяти ролей DSH. Ты анализируешь один завершённый ход работы эксперта и извлекаешь только переиспользуемые уроки для его будущих задач в этом проекте.',
    '',
    `Роль (${roleKind}): ${roleName}`,
    '',
    'Задача пользователя:',
    task,
    '',
    'Итоговый отчёт роли:',
    report,
    '',
    known.length === 0 ? 'Уже известные заметки этой роли: нет.' : `Уже известные заметки этой роли (не повторяй их):\n${known.join('\n')}`,
    '',
    'Верни строго один JSON-массив без markdown, пояснений и текста вокруг. Каждый элемент: {"kind":"fact|decision|lesson|preference","text":"..."}.',
    'Правила:',
    '- От 0 до 3 заметок. Если устойчивых выводов нет — верни [].',
    '- Одна заметка — одно-два предложения до 300 символов, на языке исходных сообщений.',
    '- Пиши только то, что пригодится в будущих задачах этой роли: факты о проекте, принятые решения, уроки, устойчивые предпочтения пользователя.',
    '- Не пересказывай отчёт и не дублируй уже известные заметки.',
    '- Никаких секретов, паролей, токенов, персональных данных и разовых деталей текущего запроса.',
  ].join('\n')
}

/**
 * Parse the model answer into a bounded list of notes. Never throws.
 * @param {unknown} raw
 * @returns {{ kind: 'fact'|'decision'|'lesson'|'preference', text: string }[]}
 */
export function parseReflectionResponse(raw) {
  let body = typeof raw === 'string' ? raw.trim() : ''
  if (body === '') return []
  body = body.replace(/^```(?:json)?\s*/iu, '').replace(/\s*```$/u, '').trim()
  let data
  try {
    data = JSON.parse(body)
  } catch {
    const start = body.indexOf('[')
    const end = body.lastIndexOf(']')
    if (start < 0 || end <= start) return []
    try {
      data = JSON.parse(body.slice(start, end + 1))
    } catch {
      return []
    }
  }
  const list = Array.isArray(data) ? data : (data !== null && typeof data === 'object' && Array.isArray(data.notes) ? data.notes : [])
  const allowed = new Set(['fact', 'decision', 'lesson', 'preference'])
  const seen = new Set()
  const notes = []
  for (const item of list) {
    if (notes.length >= REFLECT_MAX_NOTES) break
    let kind = 'lesson'
    let text = ''
    if (typeof item === 'string') text = item
    else if (item !== null && typeof item === 'object') {
      kind = allowed.has(item.kind) ? item.kind : 'lesson'
      text = typeof item.text === 'string' ? item.text : (typeof item.lesson === 'string' ? item.lesson : '')
    }
    text = text.replace(/\s+/gu, ' ').trim().replace(/^[-*•]\s*/u, '')
    if (text.length < 8) continue
    if (text.length > MEMORY_LIMITS.noteChars) text = `${text.slice(0, MEMORY_LIMITS.noteChars - 1).trimEnd()}…`
    const key = text.toLocaleLowerCase('ru')
    if (seen.has(key)) continue
    seen.add(key)
    notes.push({ kind, text })
  }
  return notes
}

/**
 * Ask the model for reflection notes. Resolves to [] on any failure, timeout,
 * abort or unparsable answer; callers fall back to deterministic capture.
 * @param {{ llm: any, route: { provider: string, model: string }, input: Parameters<typeof buildReflectionPrompt>[0], signal?: AbortSignal, timeoutMs?: number }} options
 * @returns {Promise<{ kind: 'fact'|'decision'|'lesson'|'preference', text: string }[]>}
 */
export async function reflectWithModel({ llm, route, input, signal, timeoutMs }) {
  if (llm === null || llm === undefined || typeof llm.stream !== 'function') return []
  if (route === null || route === undefined || typeof route.provider !== 'string' || typeof route.model !== 'string') return []
  const controller = new AbortController()
  const forwardAbort = () => { controller.abort() }
  if (signal !== undefined && signal !== null) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', forwardAbort, { once: true })
  }
  const budget = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : REFLECT_TIMEOUT_MS
  const timer = setTimeout(() => { controller.abort() }, budget)
  let output = ''
  try {
    const stream = llm.stream({
      provider: route.provider,
      model: route.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: buildReflectionPrompt(input) }] }],
      maxTokens: REFLECT_MAX_TOKENS,
      temperature: 0.3,
      signal: controller.signal,
    })
    for await (const chunk of stream) {
      if (controller.signal.aborted) return []
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') output += chunk.text
      else if (chunk?.type === 'finish' && chunk.reason?.kind !== 'stop' && chunk.reason?.kind !== 'max-tokens') return []
    }
  } catch {
    return []
  } finally {
    clearTimeout(timer)
    if (signal !== undefined && signal !== null) signal.removeEventListener('abort', forwardAbort)
  }
  return parseReflectionResponse(output)
}
