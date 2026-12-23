/**
 * dsh-experts-plgn — icon catalog contract.
 *
 * Expert portraits and group scenes are cropped from the user's supplied icon
 * grids and shipped under `assets/icons`. The Host validates ids; the Client
 * loads them from the plugin's read-only icon route.
 *
 * @module dsh-experts-plgn/icon-catalog
 */

/** Face icons available to individual experts. */
export const EXPERT_ICON_IDS = Array.from({ length: 36 }, (_, index) => `face-${index + 1}`)

/** Group silhouettes available to expert teams. */
export const GROUP_ICON_IDS = Array.from({ length: 48 }, (_, index) => `group-${index + 1}`)

/** Portraits whose person is read as female. */
const FEMALE_FACE_IDS = Object.freeze(['face-2', 'face-3', 'face-6', 'face-14', 'face-16', 'face-17', 'face-20', 'face-21', 'face-22', 'face-24', 'face-27', 'face-30', 'face-33'])

/** Portraits whose person is read as male. */
const MALE_FACE_IDS = Object.freeze(['face-1', 'face-4', 'face-5', 'face-7', 'face-8', 'face-9', 'face-10', 'face-12', 'face-13', 'face-15', 'face-18', 'face-19', 'face-23', 'face-25', 'face-26', 'face-28', 'face-31', 'face-32', 'face-35'])

/**
 * Portraits that are not a person (robot, dog, globe, astronaut suit with an
 * ambiguous face). They are offered only when no gender is specified.
 */
export const NEUTRAL_FACE_IDS = Object.freeze(['face-11', 'face-29', 'face-34', 'face-36'])

/**
 * @param {'male' | 'female' | ''} gender
 * @returns {readonly string[]}
 */
export function faceIdsForGender(gender) {
  if (gender === 'female') return FEMALE_FACE_IDS
  if (gender === 'male') return MALE_FACE_IDS
  return EXPERT_ICON_IDS
}

/**
 * Whether a portrait can represent the given gender. An empty gender accepts
 * every portrait, including the neutral ones.
 * @param {unknown} icon
 * @param {'male' | 'female' | ''} gender
 * @returns {boolean}
 */
export function faceMatchesGender(icon, gender) {
  if (gender !== 'female' && gender !== 'male') return EXPERT_ICON_IDS.includes(icon)
  return faceIdsForGender(gender).includes(icon)
}

/**
 * First matching portrait for a gender, or a deterministic default.
 * @param {'male' | 'female' | ''} gender
 * @returns {string}
 */
export function defaultFaceForGender(gender) {
  return faceIdsForGender(gender)[0] ?? 'face-1'
}

/**
 * @param {'expert' | 'group'} kind
 * @returns {readonly string[]}
 */
export function iconIds(kind) {
  return kind === 'group' ? GROUP_ICON_IDS : EXPERT_ICON_IDS
}

/**
 * Stable default icon for a record without a valid one.
 * @param {'expert' | 'group'} kind
 * @param {string} key
 * @returns {string}
 */
export function defaultIcon(kind, key) {
  const list = iconIds(kind)
  let hash = 0
  const text = String(key ?? '')
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) >>> 0
  return list[hash % list.length]
}

/**
 * Validate an icon id or pick a deterministic default.
 * @param {'expert' | 'group'} kind
 * @param {unknown} value
 * @param {string} [key]
 * @returns {string}
 */
export function normalizeIcon(kind, value, key = '') {
  const list = iconIds(kind)
  const id = typeof value === 'string' ? value.trim() : ''
  return list.includes(id) ? id : defaultIcon(kind, key)
}

/**
 * Портреты подобраны по полу и смыслу роли. Специализированные иконки
 * (строитель, врач, художник, учитель, фермер и т.п.) используются только в
 * подходящем контексте; для остальных ролей остаются нейтральные деловые
 * портреты того же пола.
 */
const CONTEXT_FACES = Object.freeze({
  generic: { male: ['face-1', 'face-32'], female: ['face-30', 'face-17', 'face-16', 'face-20'] },
  medical: { male: ['face-25', 'face-26', 'face-28'], female: ['face-27'] },
  legal: { male: ['face-23'], female: [] },
  construction: { male: ['face-9', 'face-15'], female: [] },
  design: { male: ['face-13'], female: [] },
  audio: { male: ['face-13'], female: ['face-14'] },
  it: { male: ['face-7'], female: [] },
  security: { male: ['face-12'], female: [] },
  science: { male: ['face-5', 'face-4', 'face-31'], female: ['face-2', 'face-21'] },
  marketing: { male: ['face-18'], female: ['face-33', 'face-14'] },
  business: { male: ['face-31', 'face-1', 'face-32'], female: ['face-21', 'face-16', 'face-20', 'face-30'] },
  education: { male: ['face-4', 'face-19'], female: ['face-24', 'face-22'] },
  agriculture: { male: ['face-35'], female: ['face-6'] },
  architecture: { male: ['face-10', 'face-15'], female: [] },
  writing: { male: ['face-19', 'face-4'], female: ['face-22', 'face-16'] },
})

/** Keyword rules are ordered from the most specific role to the most general. */
const CONTEXT_RULES = [
  ['medical', /(врач|доктор|медицин|клинич|пациент|здоров|заболеван|стоматолог|хирург|терапевт|педиатр|фармац|лекарств|медсестр|ветеринар|health|medical|clinical|physician|nurse|pharma|dentist|veterinar)/iu],
  ['legal', /(юрист|юридич|адвокат|судебн|договор|правов|законодатель|legal|counsel|lawyer)/iu],
  ['construction', /(строител|прораб|стройк|монтажник|сварщик|каменщик|бетонщ|арматурщ|крановщик|builder|construction)/iu],
  ['design', /(дизайн|арт-директор|художник|иллюстратор|креативн|визуальн[а-я]*\s+(стил|контент|образ)|пользовательск[а-я]*\s+опыт|(^|[^a-z])(ui|ux)([^a-z]|$)|figma|графическ[а-я]*\s+дизайн|design|artist|illustrator|типограф|шрифт)/iu],
  ['audio', /(звукореж|аудиодизайн|аудиоинженер|музык|композитор|песен|звуков[а-я]*\s+дизайн|sound|audio|music|озвуч)/iu],
  ['security', /(безопасност|security|кибербез|пентест|owasp|шифрован|защищ[её]нн|блокчейн|смарт-контракт|идентичност[а-я]*\s+агент|zero-knowledge)/iu],
  ['it', /(программист|разработчик|верстальщик|frontend|backend|fullstack|devops|qa([^a-z]|$)|тестирован|тестировщик|автоматизатор\s+тест|регресс|визуальн[а-я]*\s+контракт|инженер-программист|системный инженер|сетевой инженер|unity|unreal|godot|android|ios|python|node\.?js|java([^a-z]|$)|1с([^a-z]|$)|1c([^a-z]|$)|битрикс|jira|sre([^a-z]|$)|системный администратор|инженер\s+по\s+доступности|робототехник|встраиваем|микроконтроллер|prompt|промпт|sql|баз[аы]\s+данных|\bweb\b|html|css|javascript|typescript|ai-инженер|инженер\s+ai|data-инженер|дата-инженер|инженер\s+данных|инженер\s+по\s+загрузке|инженер\s+по\s+извлечению|hpc|техническая\s+инженерия)/iu],
  ['science', /(исследовател|научн|биоинформ|омик|лаборатор|data\b|данн|аналитик|analytics|искусственн|машинн[а-я]*\s+обучен|тренд|статистик|математик|физик|химик|биолог|генетик|фермент|антител|биомед|эконометрик|исследован)/iu],
  ['marketing', /(маркетинг|реклам|seo|smm|соцсет|блог|контент|копирайт|промо|бренд|(^|[^a-z])pr([^a-z]|$)|пиар|коммерц|growth|трафик|e-commerce|ecommerce|автор|редактор|сценарист|журналист|стрим|креатор|видео|монтаж|блогер|диктор|продаж|e-mail|email|рассылк)/iu],
  ['business', /(финанс|бухгалт|налог|эконом|банк|инвест|аудит|бизнес|продюсер|менеджер|директор|руководител|управлен|(^|[^a-z])hr([^a-z]|$)|hr-|рекрут|кадр|операц|логист|снабжен|продакт|продукт|проект|координатор|оркестратор|ассистент|секретар|администратор|офис|закуп|брокер|карьер|клиент|поддержк|портфел|стратег|консультант)/iu],
  ['education', /(преподавател|учител|репетитор|тренер|коуч|наставник|методист|обучени|образован|education|teacher|tutor|coach|training|урок)/iu],
  ['agriculture', /(сельск|агро|ферм|эколог|растени|животновод|урожай|farm|agri|ecology|ботаник)/iu],
  ['architecture', /(архитектор|(^|[^а-я])инженер([^а-я]|$)|конструктор|проектировщик|смет|чертеж|градостро|bim|монтаж)/iu],
  ['writing', /(писател|документац|документов|технический писатель|переводчик|библиотек|архив|текст)/iu],
]

/** @param {unknown} value @returns {number} */
function iconHash(value) {
  let hash = 0
  const body = String(value ?? '')
  for (let index = 0; index < body.length; index += 1) hash = (hash * 31 + body.charCodeAt(index)) >>> 0
  return hash
}

/** The job title part of «Имя — Должность». */
function iconRolePart(name) {
  const parts = String(name ?? '').split(' — ')
  return parts.length > 1 ? parts.slice(1).join(' — ').trim() : String(name ?? '').trim()
}

/**
 * Choose a context-aware portrait of the requested gender. Never returns a
 * male portrait for a female expert (or vice versa); specialized professions
 * (builder, doctor, artist, farmer…) are used only when the role matches.
 * @param {{ name?: unknown, direction?: unknown, description?: unknown, gender?: unknown, key?: unknown }} input
 * @returns {string}
 */
export function chooseExpertIcon(input = {}) {
  const { name = '', direction = '', description = '', gender = '', key = '' } = input
  const resolved = gender === 'male' || gender === 'female' ? gender : ''
  if (resolved === '') return defaultIcon('expert', textKey(key) || textKey(name))
  const role = iconRolePart(name).toLocaleLowerCase('ru').replace(/ё/gu, 'е')
  const directionText = String(direction ?? '').toLocaleLowerCase('ru').replace(/ё/gu, 'е')
  let context = 'generic'
  for (const [id, pattern] of CONTEXT_RULES) {
    if (pattern.test(role)) {
      context = id
      break
    }
  }
  if (context === 'generic') {
    for (const [id, pattern] of CONTEXT_RULES) {
      if (pattern.test(directionText)) {
        context = id
        break
      }
    }
  }
  const preferred = CONTEXT_FACES[context]?.[resolved] ?? []
  const fallback = CONTEXT_FACES.generic[resolved]
  const pool = (preferred.length > 0 ? preferred : fallback).filter((id) => faceMatchesGender(id, resolved))
  const choices = pool.length > 0 ? pool : [defaultFaceForGender(resolved)]
  const seed = `${textKey(key)}|${String(name ?? '')}|${String(direction ?? '')}|${String(description ?? '')}`
  return choices[iconHash(seed) % choices.length]
}

/** @param {unknown} value @returns {string} */
function textKey(value) {
  return typeof value === 'string' ? value.trim() : ''
}
