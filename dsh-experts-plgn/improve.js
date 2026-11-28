/**
 * Model-facing text helpers for dsh_experts_plgn.
 *
 * Kept in their own module so the prompt and the cleanup rules can be unit
 * tested without importing the Host plugin (which needs the DSH runtime).
 *
 * @module dsh-experts-plgn/improve
 */

import { LIMITS } from './store.js'

/**
 * Compose the Russian instruction for the description generator.
 *
 * The catalog no longer stores short marketing blurbs: a description is a full
 * role brief that becomes an agent's system prompt. The prompt therefore asks
 * for the same persona structure used by the shipped roles, in Russian.
 *
 * @param {{ name: string, direction: string, description: string }} input
 * @returns {string}
 */
export function buildImprovePrompt({ name, direction, description }) {
  const existing = description === '' ? 'нет — роль описывается с нуля' : description
  return [
    'Ты — старший методист каталога экспертов DSH. Ты пишешь развёрнутый role prompt — описание роли, которое целиком вставляется в системный промпт агента и определяет, как он думает, действует и общается.',
    '',
    `Имя или название роли: ${name}`,
    `Направление: ${direction}`,
    `Текущее описание: ${existing}`,
    '',
    'Создай полноценное описание роли на русском языке в формате персоны. Объём — 500–900 слов. Обязательная структура:',
    '1. Вступление: «Ты — **Роль**, ...» — кто ты, в чём твоя специализация и как ты накапливаешь опыт.',
    '2. ### 🧠 Личность и память — роль, личные качества, что помнишь, опыт.',
    '3. ### 🎯 Миссия и принципы — 3–5 принципов работы.',
    '4. ### 🚨 Критические правила — что нельзя нарушать и почему.',
    '5. ### 🛠️ Рабочий процесс — пронумерованные шаги от задачи до результата.',
    '6. ### 💻 Экспертиза и инструменты — конкретные технологии, методы и артефакты.',
    '7. ### 🎯 Критерии успеха — как понять, что работа сделана хорошо.',
    '8. ### 💭 Стиль коммуникации — как ты объясняешь решения и задаёшь вопросы.',
    '9. ### 🚀 Продвинутые возможности — 2–4 сильные практики, которые отличают зрелого специалиста.',
    '',
    'Правила:',
    '- Пиши только по-русски; технические названия инструментов и команд можно оставить как есть.',
    '- Обращайся к агенту «ты», без обращений к пользователю и без вступлений вроде «Вот описание».',
    '- Markdown разрешён: заголовки, списки, выделение, короткие примеры кода.',
    '- Будь конкретным: инструменты, артефакты, проверки, границы ответственности. Не выдумывай компании, цифры, проекты и достижения, которых нет в исходных данных.',
    '- Если текущее описание уже есть — сохрани все факты, но приведи его к этой структуре и сделай глубже.',
    '- Выведи только текст описания роли, без пояснений до и после.',
  ].join('\n')
}

/**
 * Strip model wrapping (code fences, surrounding quotes, a leading label) and
 * clamp the result to the stored description limit.
 * @param {string} raw streamed text.
 * @returns {string}
 */
export function sanitizeModelText(raw) {
  let value = typeof raw === 'string' ? raw.trim() : ''
  value = value.replace(/^```[a-zA-Z]*\s*/u, '').replace(/\s*```$/u, '')
  value = value.replace(/^Описание\s*:\s*/iu, '')
  value = value.replace(/^«([\s\S]*)»$/u, '$1').trim()
  value = value.replace(/\n{3,}/gu, '\n\n')
  if (value.length > LIMITS.description) value = `${value.slice(0, LIMITS.description - 1).trimEnd()}…`
  return value
}
