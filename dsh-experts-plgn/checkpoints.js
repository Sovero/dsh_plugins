/**
 * dsh-experts-plgn — intermediate results («промежуточные итоги») per role.
 *
 * Every expert gets a short specialty-specific checkpoint: what small artifact
 * proves progress right now — a wireframe sketch for a UI role, diffstat lines
 * for a programmer, a test report for QA, a mini schema for an analyst, and so
 * on. The catalog can override it with an explicit `checkpoint` field; otherwise
 * the checkpoint is derived from the role name, direction and brief.
 *
 * @module dsh-experts-plgn/checkpoints
 */

import { FINAL_CARD_TEMPLATE, INTERMEDIATE_CARD_TEMPLATE } from './report-style.js'

export const CHECKPOINT_MAX_CHARS = 600
export const CHECKPOINT_SPEC_MAX_CHARS = 400

/** Generic team checkpoint: one line per member plus a tiny shared artifact. */
export const GROUP_CHECKPOINT = 'Мини-сводка команды в поле «Артефакт»: по одной строке на каждого работавшего участника («Имя — что сделано, какой мини-артефакт») и, если есть общий результат, короткая схема/таблица до 5 строк. Без полного текста отчётов.'

const FALLBACK = 'Короткий промежуточный итог по специальности: 1–3 строки или мини-артефакт до 5 строк (схема, таблица, список), который показывает, что уже сделано.'

/** Direction-level defaults for the shipped catalog. */
const BY_DIRECTION = {
  'Backend': 'Сводка кода: изменённые файлы, +N/−M строк, 1–2 ключевых изменения; при пользе — короткий фрагмент до 5 строк. Без полного кода.',
  'Frontend': 'Мини-вайрфрейм или схема экрана: ASCII-набросок блоков (5–10 строк, например [Шапка][Меню] / [Карточка]...) или короткий SVG-набросок; 1 строка — что показано.',
  'Fullstack': 'Сводка кода: файлы, +N/−M строк, 1–2 ключевых изменения; при пользе — короткий фрагмент до 5 строк. Без полного кода.',
  'Мобильная разработка': 'Сводка кода: файлы, +N/−M строк, 1–2 ключевых изменения; при пользе — короткий фрагмент до 5 строк. Без полного кода.',
  'DevOps / инфраструктура': 'Мини-план или схема стенда: 3–5 строк «сервис → состояние/порт», одна команда проверки и её результат.',
  'Архитектура': 'Мини-схема компонентов или потока данных (ASCII-стрелки, 3–5 блоков) и 1 принятое решение одной строкой.',
  '1С': 'Мини-итог: 3–5 строк «объект/раздел → что проверено или изменено → результат», при разработке — файлы и +N/−M строк.',
  'Аналитика': 'Мини-схема или таблица: 3–5 строк «сущность → связь» либо 3 ключевых вывода/метрики с числами.',
  'Данные': 'Мини-схема данных: 3–5 строк input → обработка → output и одна метрика/вывод с числом.',
  'QA / тестирование': 'Мини-отчёт проверки: что проверено, сколько кейсов/шагов, pass/fail и 1 найденный дефект или риск.',
  'Дизайн': 'Мини-вайрфрейм/набросок: ASCII-схема блоков экрана (5–10 строк) или короткий SVG-скетч, плюс 1 строка — что показано.',
  'Безопасность': 'Мини-отчёт: 3–5 строк «риск → где → серьёзность → как проверить».',
  'Документация': 'Мини-макет документа: заголовок, 3 пункта плана или 1 абзац-образец до 3 строк. Без полного текста.',
  'Управление': 'Мини-сводка: 3 пункта «сделано / решение / следующий шаг» или таблица из 3 строк.',
  'Разработка игр': 'Мини-итог: для кода — файлы, +N/−M строк и 1–2 изменения; для дизайна — ASCII-набросок механики/уровня или 3–5 правил «действие → результат».',
  'Контент и креатив': 'Мини-образец контента: заголовок + 2–3 тезиса, раскадровка из 2–3 кадров или палитра/референс — до 5 строк. Без полного материала.',
  'Данные и AI': 'Мини-схема данных, пайплайна или промпта: 3–5 строк input → обработка → вывод и 1 метрика/пример.',
  'Маркетинг и рост': 'Мини-воронка или план: 3–5 строк «канал → сообщение → метрика» либо таблица гипотез из 3 строк.',
  'Продуктовый дизайн': 'Мини-вайрфрейм или схема экрана: ASCII-набросок блоков (5–10 строк, например [Шапка][Меню] / [Карточка]...) или короткий SVG-набросок; 1 строка — что показано.',
  'Операции и HR': 'Мини-сводка: 3 пункта «сделано / решение / следующий шаг» или таблица из 3 строк.',
  'Проекты и качество': 'Мини-сводка статуса: 3–5 строк «задача → статус → риск/следующий шаг» или короткая таблица.',
  'Зона Tencent': 'Мини-итог по специальности: 1–3 строки или мини-артефакт до 5 строк (схема, таблица, образец), показывающий, что уже сделано.',
  'Техническая инженерия': 'Сводка кода или схемы: файлы/компоненты, +N/−M строк или 3–5 блоков input → output, 1 ключевое изменение. Без полного кода.',
  'Безопасность и комплаенс': 'Мини-отчёт: 3–5 строк «риск/требование → где → серьёзность → как проверить».',
  'Игры и пространственные вычисления': 'Мини-итог: для кода — файлы, +N/−M строк и 1–2 изменения; для визуала — ASCII-набросок сцены/механики или 2–3 кадра раскадровки.',
  'Глобальная разработка': 'Мини-сводка кода или продукта: 3–5 строк «что сделано → чем подтверждено → следующий шаг»; для кода — файлы и +N/−M строк.',
}

/** Name/brief keywords win over the broad direction: they are more specific. */
const BY_KEYWORD = [
  { test: /(3d|3д)[- ]?худож|иллюстрат|художник|арт-директор|арт-дирекшн|концепт-арт|раскадров|комикс|живопис|скульптор|artist|illustrat/iu, spec: 'Мини-рисунок или раскадровка: компактный SVG-скетч/ASCII-набросок, палитра из 3–5 цветов или 1–2 кадра раскадровки. Без полного изображения.' },
  { test: /(вайрфрейм|ui[- ]?дизайн|ux|продуктовый дизайнер|веб-дизайн|интерфейс|дизайнер интерфейс|frontend|фронтенд)/iu, spec: 'Мини-вайрфрейм или схема экрана: ASCII-набросок блоков (5–10 строк, например [Шапка][Меню] / [Карточка]...) или короткий SVG-набросок; 1 строка — что показано.' },
  { test: /(дизайнер уровн|level design|геймдизайн|game design|механик)/iu, spec: 'Мини-схема механики или уровня: ASCII-карта/поток из 3–5 блоков или 3–5 правил «действие → результат».' },
  { test: /(звук|аудио|sound|music|композитор|озвуч)/iu, spec: 'Мини-карта звука: 3–5 слоёв/эффектов с длительностью или 1 референс-описание и что уже собрано.' },
  { test: /(тестировщ|qa|quality|тестирован|автоматизатор тестов)/iu, spec: 'Мини-отчёт проверки: что проверено, сколько кейсов/шагов, pass/fail и 1 найденный дефект или риск.' },
  { test: /(аналитик|исследовател|analyst|research|экономист)/iu, spec: 'Мини-схема или таблица: 3–5 строк «сущность → связь» либо 3 ключевых вывода/метрики с числами.' },
  { test: /(data|данных|данные|ml|machine learning|ai[- ]инженер|промпт|prompt|ai[- ]агент)/iu, spec: 'Мини-схема данных, пайплайна или промпта: 3–5 строк input → обработка → вывод и 1 метрика/пример.' },
  { test: /(безопасн|security|пентест|appsec|аудит доступа|комплаенс)/iu, spec: 'Мини-отчёт: 3–5 строк «риск/требование → где → серьёзность → как проверить».' },
  { test: /(техническ[а-яё]* писател|technical writer|документац|техническ[а-яё]* документ)/iu, spec: 'Мини-макет документа: заголовок, 3 пункта плана или 1 абзац-образец до 3 строк. Без полного текста.' },
  { test: /(писател|копирайт|контент|сценар|редактор|журналист|блогер|маркетолог|бренд|smm|соцсет|реклам|growth|seo|e-commerce|коммерц|монтеж|монтаж|видео|сценарист)/iu, spec: 'Мини-образец: заголовок + 2–3 тезиса, раскадровка из 2–3 кадров или таблица «канал → сообщение → метрика» — до 5 строк. Без полного материала.' },
  { test: /(менеджер|продюсер|продакт|руководител|директор|лидер|тимлид|коуч|hr|рекрут|операц|поддержк|продаж)/iu, spec: 'Мини-сводка: 3 пункта «сделано / решение / следующий шаг» или таблица из 3 строк.' },
  { test: /(архитектор|architect)/iu, spec: 'Мини-схема компонентов или потока данных (ASCII-стрелки, 3–5 блоков) и 1 принятое решение одной строкой.' },
  { test: /(разработ|программ|инженер|developer|engineer|unity|unreal|devops|sre|backend|fullstack|android|ios)/iu, spec: 'Сводка кода: изменённые файлы, +N/−M строк, 1–2 ключевых изменения; при пользе — короткий фрагмент до 5 строк. Без полного кода.' },
]

/** @param {unknown} value @param {number} limit */
function clean(value, limit) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/gu, ' ').trim().slice(0, limit)
}

/**
 * Resolve the checkpoint instruction for one expert or team.
 * An explicit catalog value wins; otherwise name/brief keywords are checked
 * before the broad direction, then the generic fallback.
 * @param {{ checkpoint?: unknown, name?: unknown, direction?: unknown, description?: unknown } | null | undefined} role
 * @param {'expert' | 'group'} [kind]
 * @returns {string}
 */
export function checkpointFor(role, kind = 'expert') {
  if (kind === 'group') {
    const explicit = clean(role?.checkpoint, CHECKPOINT_SPEC_MAX_CHARS)
    return explicit === '' ? GROUP_CHECKPOINT : explicit
  }
  const explicit = clean(role?.checkpoint, CHECKPOINT_SPEC_MAX_CHARS)
  if (explicit !== '') return explicit
  const name = typeof role?.name === 'string' ? role.name : ''
  const direction = typeof role?.direction === 'string' ? role.direction : ''
  const haystack = `${name} ${direction}`
  for (const rule of BY_KEYWORD) {
    if (rule.test.test(haystack)) return rule.spec
  }
  const byDirection = BY_DIRECTION[direction.trim()]
  if (byDirection !== undefined) return byDirection
  return FALLBACK
}

/**
 * Make a compact display-ready artifact: keep its line structure (ASCII
 * sketches need it), drop trailing spaces, collapse blank runs, cap length.
 * @param {unknown} value
 * @returns {string}
 */
export function cleanArtifact(value) {
  if (typeof value !== 'string') return ''
  let body = value.replace(/\r\n/gu, '\n').replace(/\r/gu, '\n').trim()
  if (body === '') return ''
  body = body.split('\n').map((line) => line.replace(/[ \t]+$/u, '')).join('\n')
  body = body.replace(/\n{3,}/gu, '\n\n')
  if (body.length > CHECKPOINT_MAX_CHARS) body = `${body.slice(0, CHECKPOINT_MAX_CHARS - 1).trimEnd()}…`
  return body
}

/**
 * Prompt paragraph describing the intermediate result this role should show.
 * @param {string} spec
 * @param {{ summoned?: boolean, name?: string, group?: boolean }} [options]
 * @returns {string}
 */
export function checkpointInstruction(spec, options = {}) {
  const body = clean(spec, CHECKPOINT_SPEC_MAX_CHARS) || FALLBACK
  if (options.summoned === true) {
    return [
      `Intermediate result of your specialty: ${body}`,
      `While working, publish the compact artifact upward through the \`experts\` tool action \`work\` with your own expert id and \`artifact\` (up to ${CHECKPOINT_MAX_CHARS} characters), no \`agent\`: do it right after the first meaningful step and update it when the picture changes, so the caller's executor plate shows your progress. Use this intermediate card shape:`,
      INTERMEDIATE_CARD_TEMPLATE,
      `When the piece ends, close it with \`work\`, \`done: true\` and a final \`artifact\`:`,
      FINAL_CARD_TEMPLATE,
      `Your final report and reply follow the unified report format from the role instructions; do not paste full code or long documents.`,
    ].join('\n')
  }
  if (options.group === true) {
    return [
      `Intermediate result of the team: ${body}`,
      `While working, publish your own compact checkpoint through the \`experts\` tool action \`work\` (your member id, \`artifact\` up to ${CHECKPOINT_MAX_CHARS} characters) after the first meaningful step and when the picture changes; for a summoned member ask for the same small artifact in the brief and fold it into your summary. Use this intermediate card shape:`,
      INTERMEDIATE_CARD_TEMPLATE,
      `Close finished pieces with \`work\`, \`done: true\` and a final \`artifact\` in this shape:`,
      FINAL_CARD_TEMPLATE,
    ].join('\n')
  }
  return [
    `Intermediate result of your specialty: ${body}`,
    `While working, publish it through the \`experts\` tool action \`work\` with your id and \`artifact\` (up to ${CHECKPOINT_MAX_CHARS} characters) right after the first meaningful step and update it when the picture changes. Use this intermediate card shape:`,
    INTERMEDIATE_CARD_TEMPLATE,
    `Close the piece with \`work\`, \`done: true\` and a final \`artifact\`:`,
    FINAL_CARD_TEMPLATE,
    'Do not paste full code or long documents.',
  ].join('\n')
}
