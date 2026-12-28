/**
 * dsh-experts-plgn — unified reporting style for experts, teams and helpers.
 *
 * Every visible result uses the same grammar:
 *   bold attribution → bold status → four short sections.
 * Intermediate and closing `work` artifacts use the same status vocabulary,
 * and every wording that names a person respects the catalog gender.
 */

/** Revision of the report grammar, bumped when the visible format changes. */
export const REPORT_STYLE_VERSION = 2

/** Headings used in every final reply, in this order. */
export const REPORT_HEADINGS = Object.freeze({
  summary: '### Итог',
  done: '### Что сделано',
  check: '### Проверка',
  next: '### Риски и следующий шаг',
})

/** Allowed values of the status line. */
export const REPORT_STATUSES = 'выполнено | частично | не удалось'

/** Shape of an intermediate card published with `work` + `artifact`. */
export const INTERMEDIATE_CARD_TEMPLATE = [
  'Статус: в работе',
  'Сделано: <1–2 строки о уже сделанном>',
  'Дальше: <следующий шаг>',
  'Артефакт: <мини-результат по специальности, до 5 строк>',
].join('\n')

/** Shape of the closing card published with `work` + `done: true` + `artifact`. */
export const FINAL_CARD_TEMPLATE = [
  'Статус: выполнено | частично | не удалось',
  'Сделано: <что сделано>',
  'Результат: <файл, ссылка или главный вывод>',
  'Проверено: <что проверено; если не проверялось — причина>',
  'Осталось: <риск и следующий шаг или «нет»>',
].join('\n')

/** Short reminder appended to task prompts for summoned experts. */
export const REPORT_FORMAT_REMINDER =
  'Оформи ответ по единому формату: первая строка — жирная атрибуция, затем пустая строка, `**Статус:** выполнено | частично | не удалось` и разделы `### Итог`, `### Что сделано`, `### Проверка`, `### Риски и следующий шаг`. Согласуй род каждого участника с его именем и записью в каталоге. Все видимые пользователю поля карточек — `task`, `assignments`, `note`, `artifact` — пиши по-русски, если пользователь не попросил другой язык. Не показывай в видимой ленте внутренние рассуждения и служебные теги рассуждений: между вызовами инструментов пиши только короткое рабочее сообщение по-русски по существу.'

/** Shared rule for every person mentioned in a report. */
export const GENDER_RULE =
  'Согласуй род каждого участника с его именем и записью в каталоге: о женщинах — «сделала», «проверила», «подготовила», «готова»; о мужчинах — «сделал», «проверил», «подготовил», «готов». Не смешивай роды и не называй женщину «он», а мужчину «она»; при неизвестном роде переформулируй нейтрально.'

/** Rule for every user-visible tool field, even when tool docs are English. */
export const LANGUAGE_RULE =
  'Язык видимых полей: пиши по-русски (или на языке пользователя, если он явно попросил другой) в `task`, каждом значении `assignments`, `note` и `artifact`, а также в итоговом ответе. Английские описания инструмента не делают английский язык ответа предпочтительным; технические имена, id, пути и названия файлов оставляй как есть.'

/**
 * Resolve the catalog gender of a role.
 * @param {{ gender?: unknown } | null | undefined} role
 * @returns {'male' | 'female' | ''}
 */
export function roleGender(role) {
  const gender = typeof role?.gender === 'string' ? role.gender.trim().toLowerCase() : ''
  if (gender === 'female' || gender === 'male') return gender
  return ''
}

/**
 * Gender rule for the current role. Unknown gender is never guessed.
 * @param {{ gender?: unknown } | null | undefined} role
 * @returns {string}
 */
export function genderInstruction(role) {
  const gender = roleGender(role)
  if (gender === 'female') {
    return 'Грамматический род текущей роли — женский (она): пиши о ней «сделала», «проверила», «подготовила», «готова», «сама»; не используй «он» и мужские формы глаголов.'
  }
  if (gender === 'male') {
    return 'Грамматический род текущей роли — мужской (он): пиши о нём «сделал», «проверил», «подготовил», «готов», «сам»; не используй «она» и женские формы глаголов.'
  }
  return 'Если род участника не указан, не угадывай его: используй нейтральные формулировки «работа выполнена», «результат готов».'
}

/**
 * Build the final-answer instruction shared by experts, team leads and helpers.
 * @param {'expert' | 'team'} [kind]
 * @param {{ gender?: unknown } | null | undefined} [role] the person holding the role
 * @returns {string}
 */
export function reportFormatInstruction(kind = 'expert', role = null) {
  const team = kind === 'team'
  const attribution = team
    ? '`**Команда · Имя — Направление, Имя — Направление**` (перечисли только реально работавших, через запятую, в порядке вклада)'
    : '`**Имя — Направление**` (если помогали коллеги, добавь их в ту же строку через запятую)'
  return [
    '### Единый формат отчёта (обязателен для каждого итогового ответа)',
    '',
    `1. Первая строка — одна жирная строка с точной атрибуцией: ${attribution}. Без префикса, двоеточия и лишних подписей.`,
    `2. Затем пустая строка и статус: \`**Статус:** ${REPORT_STATUSES}\` — выбери одно значение по факту.`,
    `3. Затем пустая строка и ровно четыре раздела в этом порядке: \`### Итог\`, \`### Что сделано\`, \`### Проверка\`, \`### Риски и следующий шаг\`.`,
    '- `### Итог` — 1–3 предложения: сам результат и что он значит для пользователя. Без пересказа процесса.',
    '- `### Что сделано` — по одному пункту на каждого реально работавшего: `- **Имя — Направление** — что сделано, какой результат, файл или ссылка.` Не приписывай работу не участвовавшим и не скрывай вклад за словом «команда».',
    '- `### Проверка` — 1–3 пункта: что и как проверено; если проверки не было, `- Не проверялось: <причина>.`',
    '- `### Риски и следующий шаг` — 1–2 пункта: ограничение/риск и следующий шаг; если всё закрыто, `- Рисков нет; следующий шаг: <что дальше>.`',
    'Для короткой задачи сохраняй статус и все четыре раздела, но пиши по одной короткой строке. Не вставляй в ответ полный код, длинные документы и содержимое артефактов — дай ссылку или путь и краткий итог. Не повторяй заголовочную строку и полные имена ролей в каждом предложении: атрибуция живёт в первой строке и в «Что сделано».',
    'Не показывай в видимой ленте внутренние рассуждения и служебные теги рассуждений: рассуждай скрыто, а между шагами пиши только короткое рабочее сообщение по-русски по существу.',
    LANGUAGE_RULE,
    'В вызовах `work` поле `note` — короткая конкретная формулировка задачи или шага, а `artifact` — карточка. При закрытии своей части или возврате помощника через `work` с `done: true` передавай закрывающую карточку:',
    FINAL_CARD_TEMPLATE,
    '',
    GENDER_RULE,
    genderInstruction(role),
  ].join('\n')
}

/**
 * Instruction for closing a piece of work with `work`, `done: true` and a
 * compact final card in `artifact`.
 * @returns {string}
 */
export function finalCardInstruction() {
  return [
    'When the piece is finished, call `work` with `done: true` (and the same `agent` for a subagent) and pass a final `artifact` in this compact form (one field per line, up to 600 characters):',
    FINAL_CARD_TEMPLATE,
    'The card is shown as «итог работы» in the conversation. The final reply still follows the unified report format from the role instructions.',
  ].join('\n')
}

/**
 * Instruction for an intermediate card published with `work` and `artifact`.
 * @returns {string}
 */
export function intermediateCardInstruction() {
  return [
    'Publish the intermediate card with `work` and `artifact` (up to 600 characters) in this compact form (one field per line):',
    INTERMEDIATE_CARD_TEMPLATE,
    'Update it when the picture changes; do not paste full code or long documents.',
  ].join('\n')
}
