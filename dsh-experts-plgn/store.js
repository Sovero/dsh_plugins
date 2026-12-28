/**
 * dsh-expert-plgn — data layer.
 *
 * Owns the expert catalog: validation, CRUD, group membership and the on-disk
 * JSON file. Both callers (the Host HTTP bridge used by the «Эксперты» panel and
 * the `experts` agent tool) go through this one store, so the two surfaces can
 * never drift.
 *
 * The file is small user content, not session history: one readable JSON
 * document, written atomically (temp file + rename) after every mutation. A
 * corrupt document is moved aside instead of blocking the whole plugin.
 *
 * @module dsh-experts-plgn/store
 */

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

/**
 * Новый идентификатор записи.
 *
 * DSH передаёт id эксперта в аргументах инструмента, а идентификатор,
 * начинающийся с цифры, там недопустим — делегирование такому эксперту
 * сломается. Поэтому первый символ всегда буква (UUID начинается с hex-цифры,
 * которая может быть 0–9).
 *
 * @returns {string}
 */
function newId() {
  let id = randomUUID()
  while (/^\d/u.test(id)) id = randomUUID()
  return id
}
import { dirname } from 'node:path'
import { SEED_EXPERTS, SEED_REVISION } from './seed-content.js'
import { EXTRA_SEED_EXPERTS } from './seed-extra.js'
import { GAME_SEED_EXPERTS } from './seed-game.js'
import { WORKBUDDY_SEED_EXPERTS, WORKBUDDY_RETIRED_EXPERTS, WORKBUDDY_RETIRED_GROUPS } from './seed-workbuddy.js'
import { CURATED_GROUP_SOURCES, CURATED_SEED_GROUPS } from './seed-curated-groups.js'
import { chooseExpertIcon, faceMatchesGender, normalizeIcon } from './icon-catalog.js'

/** Complete shipped catalog: base, management/architecture, game studio and the WorkBuddy Expert Center import. */
const ALL_SEED_EXPERTS = [...SEED_EXPERTS, ...EXTRA_SEED_EXPERTS, ...GAME_SEED_EXPERTS, ...WORKBUDDY_SEED_EXPERTS]
/** Curated teams shown to the user; retired overlaps stay in the old modules for history only. */
const ALL_SEED_GROUPS = CURATED_SEED_GROUPS

/** Envelope version of the persisted document. */
export const DATA_VERSION = 13

/** Suggested directions shown in the expert form (free-form text is allowed). */
export const DIRECTIONS = [
  'Backend',
  'Frontend',
  'Fullstack',
  'Мобильная разработка',
  'DevOps / инфраструктура',
  'Архитектура',
  'Управление',
  'Разработка игр',
  '1С',
  'Аналитика',
  'Данные',
  'QA / тестирование',
  'Дизайн',
  'Безопасность',
  'Документация',
  // Направления каталога WorkBuddy Expert Center: одна категория — одно направление.
  'Продуктовый дизайн',
  'Техническая инженерия',
  'Игры и пространственные вычисления',
  'Данные и AI',
  'Маркетинг и рост',
  'Контент и креатив',
  'Операции и HR',
  'Проекты и качество',
  'Безопасность и комплаенс',
  'Глобальная разработка',
]

/** Hard limits shared by the form, the bridge and the agent tool. */
export const LIMITS = {
  name: 80,
  direction: 60,
  description: 12000,
  groupDescription: 12000,
  groupMembers: 60,
  checkpoint: 400,
}

const EMPTY = Object.freeze({ version: DATA_VERSION, seedRevision: SEED_REVISION, experts: [], groups: [], memoryEnabled: true })

/** @returns {string} ISO timestamp. */
function now() {
  return new Date().toISOString()
}

/**
 * @typedef {object} Expert
 * @property {string} id
 * @property {string} name
 * @property {string} direction
 * @property {string} icon face icon id from the shipped set
 * @property {'male' | 'female' | ''} gender portrait gender, empty for legacy records
 * @property {string} description
 * @property {boolean} enabled whether the composer role picker offers this expert
 * @property {string} checkpoint optional custom intermediate-result instruction; empty means derive from the role
 * @property {'seed'|'user'|'auto'} origin where the record came from: shipped seed, created by the user or auto-created from a missing-expert proposal
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {object} Group
 * @property {string} id
 * @property {string} name
 * @property {string} icon group icon id from the shipped set
 * @property {string} description
 * @property {string[]} expertIds
 * @property {boolean} enabled whether the composer role picker offers this group
 * @property {string} checkpoint optional custom intermediate-result instruction; empty means derive from the team
 * @property {'seed'|'user'|'auto'} origin where the group came from
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @typedef {object} CatalogData
 * @property {number} version
 * @property {number} seedRevision revision of the shipped catalog text
 * @property {boolean} memoryEnabled global memory switch for every expert and team
 * @property {Expert[]} experts
 * @property {Group[]} groups
 */

/**
 * A user-facing validation failure.
 */
export class CatalogError extends Error {
  /**
   * @param {string} code stable machine code.
   * @param {string} message Russian user-facing message.
   */
  constructor(code, message) {
    super(message)
    this.name = 'CatalogError'
    this.code = code
  }
}

/** @param {unknown} value @returns {string} */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @param {unknown} value @param {string} id @param {'user'|'auto'} fallback @returns {'seed'|'user'|'auto'} */
function normalizeOrigin(value, id, fallback) {
  const origin = text(value)
  if (origin === 'seed' || origin === 'user' || origin === 'auto') return origin
  return id.startsWith('seed-') ? 'seed' : fallback
}

/**
 * Validate and normalize one expert payload.
 * @param {unknown} input raw payload from the bridge or the tool.
 * @returns {{ name: string, direction: string, description: string }}
 */
export function normalizeExpert(input) {
  const source = input !== null && typeof input === 'object' ? input : {}
  const name = text(source.name)
  const rawDirection = text(source.direction)
  // Направление — заголовок группы в панели и меню ролей; всегда начинаем с заглавной.
  const direction = rawDirection === '' ? '' : rawDirection.charAt(0).toLocaleUpperCase('ru') + rawDirection.slice(1)
  const description = text(source.description)
  if (name === '') throw new CatalogError('name-required', 'Укажите имя эксперта.')
  if (name.length > LIMITS.name) {
    throw new CatalogError('name-too-long', `Имя длиннее ${LIMITS.name} символов.`)
  }
  if (direction === '') throw new CatalogError('direction-required', 'Укажите направление эксперта.')
  if (direction.length > LIMITS.direction) {
    throw new CatalogError('direction-too-long', `Направление длиннее ${LIMITS.direction} символов.`)
  }
  if (description.length > LIMITS.description) {
    throw new CatalogError('description-too-long', `Описание длиннее ${LIMITS.description} символов.`)
  }
  return { name, direction, description }
}

/**
 * Accept only the two portrait genders; legacy records keep an empty value.
 * @param {unknown} value
 * @returns {'male' | 'female' | ''}
 */
export function normalizeGender(value) {
  const gender = text(value).toLocaleLowerCase('en')
  return gender === 'male' || gender === 'female' ? gender : ''
}

/** Known names from the shipped catalog: the first name tells the portrait gender. */
const NAME_GENDER = new Map()
{
  const counts = new Map()
  for (const seed of ALL_SEED_EXPERTS) {
    const gender = normalizeGender(seed.gender)
    if (gender === '') continue
    const first = String(seed.name ?? '').split(' — ')[0].trim().split(/\s+/u)[0]
    const key = first.toLocaleLowerCase('ru').replace(/ё/gu, 'е')
    if (key === '') continue
    const entry = counts.get(key) ?? { female: 0, male: 0 }
    entry[gender] += 1
    counts.set(key, entry)
  }
  for (const [key, entry] of counts) NAME_GENDER.set(key, entry.female > entry.male ? 'female' : 'male')
}

/** Common male names ending in -а/-я that a naive ending rule would misread. */
const MALE_NAME_EXCEPTIONS = new Set([
  'никита', 'илья', 'савва', 'лука', 'кузьма', 'фома', 'добрыня', 'фока', 'ерема', 'иона',
  'гаврила', 'данила', 'михайла', 'слава', 'лёва', 'лева', 'ваня', 'дима', 'миша', 'саша',
  'паша', 'серёжа', 'сережа', 'андрюша', 'илюша', 'лёша', 'леша', 'тимоша', 'гриша', 'юра',
  'боря', 'гоша', 'кеша', 'петя', 'коля', 'толя', 'витя', 'сева', 'стёпа', 'степа', 'федя',
  'вова', 'сеня', 'костя', 'рома', 'жора', 'славик', 'вадик', 'юрик', 'санёк', 'санёк', 'пашок',
  'мишаня', 'роман', 'аким', 'федот', 'никифор',
])

/** Female names that do not end in a vowel; used only for names outside the catalog. */
const FEMALE_NAME_EXCEPTIONS = new Set([
  'любовь', 'руфь', 'юдифь', 'рахиль', 'рашель', 'нинель', 'эсфирь', 'мишель', 'николь',
  'элли', 'мэри', 'люси', 'нэнси', 'кейт', 'дотти', 'бетти', 'фани', 'иветт', 'айви',
  'кэролайн', 'каролин', 'рут', 'джудит', 'джун', 'элен', 'хэлен', 'хелен', 'элси',
  'фелисити', 'бриджит', 'эрин', 'клои', 'мэй', 'эви', 'айрин', 'эшли', 'робин', 'мерседес',
  'кристал', 'анаис', 'айрис', 'марлен', 'келли', 'кристин', 'кэрол', 'аннетт', 'иветт',
])

/**
 * Infer the expert's gender from the first name. The shipped catalog provides
 * a large dictionary; for new names a Russian-ending rule and common exceptions
 * are used. Empty means the gender cannot be determined confidently.
 * @param {unknown} name — «Имя — Должность» or just the first name.
 * @returns {'male' | 'female' | ''}
 */
export function inferGenderFromName(name) {
  const first = String(name ?? '').split(' — ')[0].trim().split(/\s+/u)[0] ?? ''
  const key = first.toLocaleLowerCase('ru').replace(/ё/gu, 'е')
  if (key === '') return ''
  const known = NAME_GENDER.get(key)
  if (known !== undefined) return known
  if (MALE_NAME_EXCEPTIONS.has(key)) return 'male'
  if (FEMALE_NAME_EXCEPTIONS.has(key)) return 'female'
  if (/[аяиуоюе]$/u.test(key)) return 'female'
  if (/[бвгджзйклмнпрстфхцчшщь]$/u.test(key)) return 'male'
  return ''
}

/**
 * Resolve the portrait and gender of one expert. Seed and auto-created records
 * always get a context-aware portrait of the right gender; a manually chosen
 * portrait of a user-created expert is kept when it matches the gender.
 * @param {Record<string, any>} expert
 * @param {'seed'|'user'|'auto'} origin
 * @returns {{ gender: 'male'|'female'|'', icon: string }}
 */
function resolveExpertVisual(expert, origin) {
  const explicit = normalizeGender(expert.gender)
  const gender = explicit || inferGenderFromName(expert.name) || ''
  const current = typeof expert.icon === 'string' ? expert.icon.trim() : ''
  const keepChosen = origin === 'user' && explicit !== '' && current !== '' && faceMatchesGender(current, explicit)
  const icon = keepChosen
    ? normalizeIcon('expert', current, String(expert.id ?? ''))
    : chooseExpertIcon({
        name: expert.name,
        direction: expert.direction,
        description: expert.description,
        gender,
        key: expert.id,
      })
  return { gender, icon }
}

/**
 * Validate and normalize one group payload. Membership is filtered against the
 * existing experts by the store before saving.
 * @param {unknown} input raw payload.
 * @returns {{ name: string, description: string, expertIds: string[] }}
 */
export function normalizeGroup(input) {
  const source = input !== null && typeof input === 'object' ? input : {}
  const name = text(source.name)
  const description = text(source.description)
  if (name === '') throw new CatalogError('name-required', 'Укажите название группы.')
  if (name.length > LIMITS.name) {
    throw new CatalogError('name-too-long', `Название длиннее ${LIMITS.name} символов.`)
  }
  if (description.length > LIMITS.groupDescription) {
    throw new CatalogError('description-too-long', `Описание длиннее ${LIMITS.groupDescription} символов.`)
  }
  const ids = Array.isArray(source.expertIds) ? source.expertIds : []
  const expertIds = [...new Set(ids.filter((id) => typeof id === 'string' && id !== ''))]
  if (expertIds.length > LIMITS.groupMembers) {
    throw new CatalogError('too-many-members', `В группу можно добавить не больше ${LIMITS.groupMembers} экспертов.`)
  }
  return { name, description, expertIds }
}

/** @returns {CatalogData} deep copy of the seeded catalog. */
export function seedData() {
  const stamp = now()
  return {
    version: DATA_VERSION,
    seedRevision: SEED_REVISION,
    memoryEnabled: true,
    experts: ALL_SEED_EXPERTS.map((expert) => {
      const visual = resolveExpertVisual(expert, 'seed')
      return { ...expert, gender: visual.gender, icon: visual.icon, origin: 'seed', enabled: true, createdAt: stamp, updatedAt: stamp }
    }),
    groups: ALL_SEED_GROUPS.map((group) => ({ ...group, expertIds: [...group.expertIds], origin: 'seed', enabled: true, createdAt: stamp, updatedAt: stamp })),
  }
}

/**
 * Accept only a well-formed document; anything else is treated as unusable and
 * replaced by the seed (the caller keeps a backup of the unreadable file).
 * @param {unknown} value parsed JSON.
 * @returns {CatalogData | null}
 */
export function sanitizeData(value) {
  if (value === null || typeof value !== 'object') return null
  const source = /** @type {Record<string, unknown>} */ (value)
  if (!Array.isArray(source.experts) || !Array.isArray(source.groups)) return null
  const stamp = now()
  const experts = []
  const seenExperts = new Set()
  for (const raw of source.experts) {
    if (raw === null || typeof raw !== 'object') continue
    const item = /** @type {Record<string, unknown>} */ (raw)
    // Id эксперта уходит в аргументы инструмента, поэтому он обязан
    // начинаться с буквы; цифровой старт или дубль заменяем новым.
    const requestedId = typeof item.id === 'string' ? item.id.trim() : ''
    const id = requestedId !== '' && /^[A-Za-z]/u.test(requestedId) && !seenExperts.has(requestedId) ? requestedId : newId()
    if (seenExperts.has(id)) continue
    try {
      // A missing direction is the only tolerated gap: fall back to a generic
      // label instead of dropping a note the user already wrote.
      const normalized = normalizeExpert({
        name: item.name,
        direction: text(item.direction) === '' ? 'Без направления' : item.direction,
        description: item.description,
      })
      const origin = normalizeOrigin(item.origin, id, 'user')
      const visual = resolveExpertVisual({
        id,
        name: normalized.name,
        direction: normalized.direction,
        description: normalized.description,
        gender: normalizeGender(item.gender),
        icon: item.icon,
      }, origin)
      seenExperts.add(id)
      experts.push({
        id,
        ...normalized,
        gender: visual.gender,
        icon: visual.icon,
        enabled: item.enabled !== false,
        checkpoint: typeof item.checkpoint === 'string' ? item.checkpoint.replace(/\s+/gu, ' ').trim().slice(0, LIMITS.checkpoint) : '',
        origin,
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : stamp,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : stamp,
      })
    } catch {
      // Skip an entry that cannot be repaired; the rest of the catalog stays.
    }
  }
  const groups = []
  const seenGroups = new Set()
  for (const raw of source.groups) {
    if (raw === null || typeof raw !== 'object') continue
    const item = /** @type {Record<string, unknown>} */ (raw)
    const requestedId = typeof item.id === 'string' ? item.id.trim() : ''
    const id = requestedId !== '' && /^[A-Za-z]/u.test(requestedId) && !seenGroups.has(requestedId) ? requestedId : newId()
    if (seenGroups.has(id)) continue
    try {
      const normalized = normalizeGroup(item)
      seenGroups.add(id)
      groups.push({
        id,
        name: normalized.name,
        icon: normalizeIcon('group', item.icon, id),
        description: normalized.description,
        expertIds: normalized.expertIds.filter((expertId) => seenExperts.has(expertId)),
        enabled: item.enabled !== false,
        checkpoint: typeof item.checkpoint === 'string' ? item.checkpoint.replace(/\s+/gu, ' ').trim().slice(0, LIMITS.checkpoint) : '',
        origin: normalizeOrigin(item.origin, id, 'user'),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : stamp,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : stamp,
      })
    } catch {
      // Skip malformed groups.
    }
  }
  return {
    version: DATA_VERSION,
    seedRevision: Number.isInteger(source.seedRevision) && source.seedRevision >= 0 ? source.seedRevision : 0,
    memoryEnabled: source.memoryEnabled !== false,
    experts,
    groups,
  }
}

/**
 * Refresh built-in records when the shipped role briefs change.
 *
 * Only known seed records are touched: user-created experts and groups stay
 * untouched, and seed records the user deleted are not resurrected. The two
 * experts introduced with this revision are added when missing. `enabled`,
 * `createdAt` and user-authored membership of non-seed groups are preserved.
 *
 * @param {CatalogData} data sanitized document (mutated in place).
 * @returns {{ data: CatalogData, changed: boolean }}
 */
export function upgradeSeedContent(data) {
  if (data.seedRevision === SEED_REVISION) return { data, changed: false }
  const stamp = now()
  const previousRevision = data.seedRevision

  // Сиды, которые больше не поставляются, уходят из установленного каталога:
  // юридические роли и команды, удалённые по требованию владельца, не должны
  // оставаться в профиле. Членство в группах чистится вместе с ролями; роли
  // участников удалённых команд остаются в каталоге отдельными экспертами.
  const retiredExperts = new Set(WORKBUDDY_RETIRED_EXPERTS)
  if (retiredExperts.size > 0) {
    data.experts = data.experts.filter((expert) => !retiredExperts.has(expert.id))
    for (const group of data.groups) {
      group.expertIds = group.expertIds.filter((expertId) => !retiredExperts.has(expertId))
    }
  }
  const retiredGroups = new Set(WORKBUDDY_RETIRED_GROUPS)
  if (retiredGroups.size > 0) {
    data.groups = data.groups.filter((group) => !retiredGroups.has(group.id))
  }

  const existingExperts = new Map(data.experts.map((expert) => [expert.id, expert]))

  for (const seed of ALL_SEED_EXPERTS) {
    const existing = existingExperts.get(seed.id)
    if (existing !== undefined) {
      existing.name = seed.name
      existing.direction = seed.direction
      existing.icon = normalizeIcon('expert', seed.icon, seed.id)
      existing.gender = normalizeGender(seed.gender)
      existing.description = seed.description
      existing.origin = 'seed'
      existing.updatedAt = stamp
      continue
    }
    // Only a role newer than the document is added. A seed the user deleted
    // after its introduction is left deleted.
    if (previousRevision >= (seed.introduced ?? 0)) continue
    const created = { ...seed, origin: 'seed', gender: normalizeGender(seed.gender), enabled: true, createdAt: stamp, updatedAt: stamp }
    data.experts.push(created)
    existingExperts.set(created.id, created)
  }

  // Curated roster (seed revision 35): replace the old overlapping seed teams
  // with the 15 canonical teams. User-created groups are kept as they are.
  const existingGroups = new Map(data.groups.map((group) => [group.id, group]))
  const preservedUserGroups = data.groups.filter((group) => normalizeOrigin(group.origin, group.id, 'user') !== 'seed')
  const nextGroups = []
  for (const seed of ALL_SEED_GROUPS) {
    const sources = CURATED_GROUP_SOURCES[seed.id] ?? [seed.id]
    const existingSources = sources.map((id) => existingGroups.get(id)).filter((group) => group !== undefined)
    // A merged team stays available when the user kept at least one of its
    // source teams enabled; single-source teams keep their switch unchanged.
    const preservedEnabled = existingSources.length === 0
      ? true
      : existingSources.some((group) => group.enabled !== false)
    const existing = existingGroups.get(seed.id)
    if (existing === undefined && previousRevision >= (seed.introduced ?? 0)) continue
    nextGroups.push({
      ...(existing ?? {}),
      ...seed,
      id: seed.id,
      icon: normalizeIcon('group', seed.icon, seed.id),
      expertIds: seed.expertIds.filter((expertId) => existingExperts.has(expertId)),
      origin: 'seed',
      enabled: preservedEnabled,
      createdAt: existing?.createdAt ?? stamp,
      updatedAt: stamp,
    })
  }
  data.groups = [...nextGroups, ...preservedUserGroups]

  // Группа не должна ссылаться на потерянного эксперта: если сид-роль есть,
  // а запись пропала (например, её ошибочно убрала прошлая миграция), роль
  // возвращается, чтобы состав команды совпадал с её описанием.
  for (const seed of ALL_SEED_GROUPS) {
    for (const expertId of seed.expertIds) {
      if (existingExperts.has(expertId)) continue
      const expertSeed = ALL_SEED_EXPERTS.find((entry) => entry.id === expertId)
      if (expertSeed === undefined) continue
      const created = { ...expertSeed, origin: 'seed', gender: normalizeGender(expertSeed.gender), enabled: true, createdAt: stamp, updatedAt: stamp }
      data.experts.push(created)
      existingExperts.set(created.id, created)
    }
  }

  for (const expert of data.experts) {
    const origin = normalizeOrigin(expert.origin, expert.id, 'user')
    const visual = resolveExpertVisual(expert, origin)
    expert.gender = visual.gender
    expert.icon = visual.icon
  }

  data.version = DATA_VERSION
  data.seedRevision = SEED_REVISION
  return { data, changed: true }
}

/**
 * Create the catalog store bound to one file.
 * @param {object} options
 * @param {string} options.file absolute path of the JSON document.
 * @param {{ info?: (message: string) => void, warn?: (message: string) => void }} [options.log]
 */
export function createStore({ file, log }) {
  const sink = log ?? {}
  /** @type {CatalogData} */
  let data = EMPTY
  let loaded = false

  /** Read the document once, seeding or recovering as needed. */
  function load() {
    if (loaded) return
    loaded = true
    try {
      const raw = readFileSync(file, 'utf8')
      const parsed = JSON.parse(raw)
      const sanitized = sanitizeData(parsed)
      if (sanitized === null) throw new Error('unexpected document shape')
      const upgraded = upgradeSeedContent(sanitized)
      data = upgraded.data
      if (upgraded.changed || parsed?.version !== sanitized.version) {
        persist(data)
        sink.info?.(`[dsh_experts_plgn] upgraded built-in role briefs to revision ${SEED_REVISION}`)
      }
      sink.info?.(`[dsh_experts_plgn] loaded ${sanitized.experts.length} experts, ${sanitized.groups.length} groups from ${file}`)
      return
    } catch (error) {
      if (error !== null && typeof error === 'object' && /** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT') {
        data = seedData()
        persist(data)
        sink.info?.(`[dsh_experts_plgn] seeded ${data.experts.length} experts into ${file}`)
        return
      }
      // Unreadable document: keep a copy for the user, then start from the seed
      // so the panel stays usable instead of showing an empty broken page.
      try {
        const backup = `${file}.corrupt-${Date.now()}.json`
        renameSync(file, backup)
        sink.warn?.(`[dsh_experts_plgn] unreadable data file moved to ${backup}`)
      } catch {
        try {
          rmSync(file, { force: true })
        } catch {
          // ignore: persist() below will surface a real I/O failure
        }
      }
      data = seedData()
      persist(data)
    }
  }

  /**
   * Atomically replace the document.
   * @param {CatalogData} next document to write.
   */
  function persist(next) {
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8')
    renameSync(temp, file)
  }

  /**
   * Run one mutation with rollback on failure.
   * @param {(draft: CatalogData) => void} mutate drafts document.
   * @returns {CatalogData} the committed document.
   */
  function commit(mutate) {
    load()
    const draft = structuredClone(data)
    mutate(draft)
    persist(draft)
    data = draft
    return data
  }

  /** @param {CatalogData} source @returns {CatalogData} */
  function detach(source) {
    return structuredClone(source)
  }

  return {
    /** Absolute path of the persisted file. */
    file,

    /** @returns {CatalogData} */
    state() {
      load()
      return detach(data)
    },

    /**
     * Create or update one expert.
     * @param {{ id?: unknown, name?: unknown, direction?: unknown, icon?: unknown, description?: unknown, checkpoint?: unknown }} input
     * @returns {CatalogData}
     */
    saveExpert(input) {
      const source = /** @type {Record<string, unknown>} */ (input)
      const normalized = normalizeExpert(input)
      const id = text(source.id)
      const requestedIcon = typeof source.icon === 'string' ? source.icon.trim() : ''
      const requestedGender = normalizeGender(source.gender)
      const genderProvided = source.gender !== undefined
      return commit((draft) => {
        const stamp = now()
        const existing = id === '' ? undefined : draft.experts.find((expert) => expert.id === id)
        if (existing !== undefined) {
          const gender = genderProvided ? requestedGender : normalizeGender(existing.gender)
          const resolvedGender = gender || inferGenderFromName(normalized.name)
          const origin = normalizeOrigin(existing.origin, existing.id, 'user')
          let icon
          if (requestedIcon !== '' && faceMatchesGender(requestedIcon, resolvedGender)) {
            icon = normalizeIcon('expert', requestedIcon, existing.id)
          } else if (requestedIcon === '' && origin === 'user' && typeof existing.icon === 'string' && faceMatchesGender(existing.icon, resolvedGender)) {
            icon = normalizeIcon('expert', existing.icon, existing.id)
          } else {
            icon = chooseExpertIcon({
              name: normalized.name,
              direction: normalized.direction,
              description: normalized.description,
              gender: resolvedGender,
              key: existing.id,
            })
          }
          const patch = { icon, gender: resolvedGender, updatedAt: stamp }
          if (typeof source.checkpoint === 'string') patch.checkpoint = source.checkpoint.replace(/\s+/gu, ' ').trim().slice(0, LIMITS.checkpoint)
          Object.assign(existing, normalized, patch)
          return
        }
        const expertId = newId()
        const gender = requestedGender || inferGenderFromName(normalized.name)
        const icon = requestedIcon !== '' && faceMatchesGender(requestedIcon, gender)
          ? normalizeIcon('expert', requestedIcon, expertId)
          : chooseExpertIcon({
              name: normalized.name,
              direction: normalized.direction,
              description: normalized.description,
              gender,
              key: expertId,
            })
        draft.experts.unshift({
          id: expertId,
          ...normalized,
          icon,
          gender,
          enabled: true,
          origin: text(source.origin) === 'auto' ? 'auto' : 'user',
          checkpoint: typeof source.checkpoint === 'string' ? source.checkpoint.replace(/\s+/gu, ' ').trim().slice(0, LIMITS.checkpoint) : '',
          createdAt: stamp,
          updatedAt: stamp,
        })
      })
    },

    /**
     * Remove one expert and every group membership that referenced them.
     * @param {string} id
     * @returns {CatalogData}
     */
    deleteExpert(id) {
      const target = text(id)
      if (target === '') throw new CatalogError('id-required', 'Не указан эксперт.')
      return commit((draft) => {
        const index = draft.experts.findIndex((expert) => expert.id === target)
        if (index < 0) throw new CatalogError('not-found', 'Эксперт не найден — возможно, его уже удалили.')
        draft.experts.splice(index, 1)
        const stamp = now()
        for (const group of draft.groups) {
          const before = group.expertIds.length
          group.expertIds = group.expertIds.filter((expertId) => expertId !== target)
          if (group.expertIds.length !== before) group.updatedAt = stamp
        }
      })
    },

    /**
     * Create or update one group. Unknown member ids are dropped.
     * @param {{ id?: unknown, name?: unknown, icon?: unknown, description?: unknown, expertIds?: unknown, checkpoint?: unknown }} input
     * @returns {CatalogData}
     */
    saveGroup(input) {
      const source = /** @type {Record<string, unknown>} */ (input)
      const normalized = normalizeGroup(input)
      const id = text(source.id)
      const requestedIcon = typeof source.icon === 'string' ? source.icon.trim() : ''
      return commit((draft) => {
        const known = new Set(draft.experts.map((expert) => expert.id))
        const expertIds = normalized.expertIds.filter((expertId) => known.has(expertId))
        const stamp = now()
        const existing = id === '' ? undefined : draft.groups.find((group) => group.id === id)
        if (existing !== undefined) {
          const icon = normalizeIcon('group', requestedIcon === '' ? existing.icon : requestedIcon, existing.id)
          /** @type {Record<string, unknown>} */
          const patch = { name: normalized.name, icon, description: normalized.description, expertIds, updatedAt: stamp }
          if (typeof source.checkpoint === 'string') patch.checkpoint = source.checkpoint.replace(/\s+/gu, ' ').trim().slice(0, LIMITS.checkpoint)
          Object.assign(existing, patch)
          return
        }
        const groupId = newId()
        draft.groups.unshift({
          id: groupId,
          name: normalized.name,
          icon: normalizeIcon('group', requestedIcon, groupId),
          description: normalized.description,
          expertIds,
          enabled: true,
          origin: text(source.origin) === 'auto' ? 'auto' : 'user',
          checkpoint: typeof source.checkpoint === 'string' ? source.checkpoint.replace(/\s+/gu, ' ').trim().slice(0, LIMITS.checkpoint) : '',
          createdAt: stamp,
          updatedAt: stamp,
        })
      })
    },

    /**
     * Remove one group. Experts themselves stay in the catalog.
     * @param {string} id
     * @returns {CatalogData}
     */
    deleteGroup(id) {
      const target = text(id)
      if (target === '') throw new CatalogError('id-required', 'Не указана группа.')
      return commit((draft) => {
        const index = draft.groups.findIndex((group) => group.id === target)
        if (index < 0) throw new CatalogError('not-found', 'Группа не найдена — возможно, её уже удалили.')
        draft.groups.splice(index, 1)
      })
    },

    /**
     * Enable or disable one expert or group for the composer role picker.
     * Disabling keeps the record and every group membership intact.
     * @param {'expert' | 'group'} kind
     * @param {string} id
     * @param {boolean} enabled
     * @returns {CatalogData}
     */
    setSelectable(kind, id, enabled) {
      const which = kind === 'expert' || kind === 'group' ? kind : ''
      if (which === '') throw new CatalogError('bad-kind', 'Неизвестный тип записи.')
      const target = text(id)
      if (target === '') throw new CatalogError('id-required', 'Не указана запись.')
      const nextEnabled = enabled !== false
      return commit((draft) => {
        const list = which === 'expert' ? draft.experts : draft.groups
        const entry = list.find((item) => item.id === target)
        if (entry === undefined) {
          throw new CatalogError('not-found', which === 'expert' ? 'Эксперт не найден.' : 'Группа не найдена.')
        }
        const stamp = now()
        entry.enabled = nextEnabled
        entry.updatedAt = stamp
        // Enabling a team brings its individual experts back into the composer.
        // Disabling a team does not disable them: the user may still use a member
        // directly, and only an explicit expert switch should hide that expert.
        if (which === 'group' && nextEnabled) {
          for (const expertId of entry.expertIds ?? []) {
            const member = draft.experts.find((expert) => expert.id === expertId)
            if (member !== undefined && member.enabled === false) {
              member.enabled = true
              member.updatedAt = stamp
            }
          }
        }
      })
    },

    /**
     * Turn memory on or off for the whole plugin. Disabling keeps every
     * recorded entry: it only stops reading, self-learning and writing until
     * the global switch is enabled again.
     * @param {boolean} enabled
     * @returns {CatalogData}
     */
    setMemoryEnabled(enabled) {
      const nextEnabled = enabled !== false
      return commit((draft) => {
        draft.memoryEnabled = nextEnabled
      })
    },

    /** @returns {{ experts: number, groups: number }} */
    counts() {
      load()
      return { experts: data.experts.length, groups: data.groups.length }
    },
  }
}
