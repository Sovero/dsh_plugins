/**
 * dsh-experts-plgn — curated teams shown in the role picker.
 *
 * Revision 35 replaces the 32 overlapping seeded teams (8 hand-authored and 24
 * imported WorkBuddy teams) with 15 canonical teams. Overlapping narrow teams
 * are merged into one team with a combined roster; exact functional clones are
 * retired, while all experts stay in the catalog for direct selection.
 *
 * The leader briefs of the existing teams are reused and extended with a short
 * paragraph describing the absorbed specialists, so each merged team keeps a
 * coherent lead role instead of concatenating several competing prompts.
 */

import { SEED_GROUPS } from './seed-groups.js'
import { EXTRA_SEED_GROUPS } from './seed-extra.js'
import { GAME_SEED_GROUPS } from './seed-game.js'
import { WORKBUDDY_SEED_GROUPS } from './seed-workbuddy.js'

/** Seed revision in which the curated teams are introduced. */
export const CURATED_GROUPS_REVISION = 35

const previousGroups = new Map([
  ...SEED_GROUPS,
  ...EXTRA_SEED_GROUPS,
  ...GAME_SEED_GROUPS,
  ...WORKBUDDY_SEED_GROUPS,
].map((group) => [group.id, group]))

function previousGroup(id) {
  const group = previousGroups.get(id)
  if (group === undefined) throw new Error(`curated groups reference unknown seed group ${id}`)
  return group
}

function members(...ids) {
  return [...new Set(ids.flatMap((id) => previousGroup(id).expertIds))]
}

function descriptionOf(anchorId, newName, addition) {
  const anchor = previousGroup(anchorId)
  const base = anchor.description.replaceAll(`«${anchor.name}»`, `«${newName}»`).trim()
  return addition === undefined ? base : `${base}\n\n${addition.trim()}`
}

function curated(anchorId, name, options = {}) {
  const anchor = previousGroup(anchorId)
  const sources = options.sources ?? [anchorId]
  return {
    id: anchorId,
    name,
    icon: options.icon ?? anchor.icon,
    introduced: CURATED_GROUPS_REVISION,
    description: descriptionOf(anchorId, name, options.addition),
    expertIds: options.sources === undefined ? [...anchor.expertIds] : members(...sources),
  }
}

/**
 * For every curated team — the old seed groups whose enabled switch feeds it.
 * A merged team stays enabled when at least one of its source teams was
 * enabled; a single-source team keeps its own switch unchanged.
 */
export const CURATED_GROUP_SOURCES = {
  'seed-group-software-company': ['seed-group-software-company'],
  'seed-group-1c': ['seed-group-1c'],
  'seed-group-analysts': ['seed-group-analysts', 'seed-group-wb-aidatacopilot'],
  'seed-group-design': ['seed-group-design'],
  'seed-group-qa': ['seed-group-qa'],
  'seed-group-platform': ['seed-group-platform', 'seed-group-architecture'],
  'seed-group-games': ['seed-group-games'],
  'seed-group-wb-productstrategyteam': ['seed-group-wb-productstrategyteam'],
  'seed-group-wb-hroperationsteam': ['seed-group-wb-hroperationsteam'],
  'seed-group-wb-empiricalresearchteam': ['seed-group-wb-empiricalresearchteam', 'seed-group-wb-gptresearcherteam'],
  'seed-group-wb-marketinggrowthteam': ['seed-group-wb-marketinggrowthteam', 'seed-group-wb-marketingcampaignteam', 'seed-group-wb-contentmonetizationteam'],
  'seed-group-wb-aicontentcreatorteam': ['seed-group-wb-aicontentcreatorteam', 'seed-group-wb-seocontentteam'],
  'seed-group-wb-contentdistributionteam': ['seed-group-wb-contentdistributionteam', 'seed-group-wb-socialengagementteam'],
  'seed-group-wb-promocreatorteam': ['seed-group-wb-promocreatorteam', 'seed-group-wb-videogenteam', 'seed-group-wb-videodissection'],
  'seed-group-wb-humanizepptteam': ['seed-group-wb-humanizepptteam', 'seed-group-wb-openspecdocteam'],
}

export const CURATED_SEED_GROUPS = [
  curated('seed-group-software-company', 'Разработка ПО'),

  curated('seed-group-1c', 'Разработка 1С'),

  curated('seed-group-analysts', 'Аналитика и данные', {
    sources: CURATED_GROUP_SOURCES['seed-group-analysts'],
    addition: `
### Расширенный состав: данные и AI
В команду также входят AI-специалисты по данным: оркестратор данных, архитектор SQL-запросов, инженер data science, специалист по поиску знаний, дизайнер визуальной аналитики и составитель аналитических отчётов. Подключай их, когда задача требует запросов к базе, анализа данных, визуализации или отчёта с опорой на данные: аналитики отвечают за постановку и интерпретацию, а инженеры данных — за извлечение и проверку результата.`,
  }),

  curated('seed-group-design', 'Дизайн и UX'),

  curated('seed-group-qa', 'Качество и надёжность'),

  curated('seed-group-platform', 'Архитектура и платформа', {
    sources: CURATED_GROUP_SOURCES['seed-group-platform'],
    addition: `
### Расширенный состав: стратегия и управление ИТ
В команду также входят роли архитектурного совета и управления ИТ: CIO / ИТ-директор, тимлид, руководитель проекта, архитектор решений и архитектор 1С. Подключай их, когда решение затрагивает ИТ-стратегию, ландшафт систем, интеграции, данные или управление программами: инженеры платформы отвечают за реализацию и эксплуатацию, а роли управления ИТ — за границы, стандарты, приоритеты и компромиссы.`,
  }),

  curated('seed-group-games', 'Разработка игр'),

  curated('seed-group-wb-productstrategyteam', 'Продуктовая стратегия'),

  curated('seed-group-wb-hroperationsteam', 'HR и операции'),

  curated('seed-group-wb-empiricalresearchteam', 'Исследования и отчёты', {
    sources: CURATED_GROUP_SOURCES['seed-group-wb-empiricalresearchteam'],
    addition: `
### Расширенный состав: исследовательские отчёты
В команду также входят роли глубокого исследования: главный научный редактор, планировщик и редактор исследований, исследователь тем, ревьюер черновиков, редактор черновиков, автор отчётов и специалист по публикации отчётов. Подключай их для обзора источников, написания и редактуры длинного отчёта: научные роли отвечают за дизайн исследования, каузальный вывод и проверку устойчивости результата, а редакторские — за структуру, аргументацию и публикацию.`,
  }),

  curated('seed-group-wb-marketinggrowthteam', 'Маркетинг и рост', {
    sources: CURATED_GROUP_SOURCES['seed-group-wb-marketinggrowthteam'],
    addition: `
### Расширенный состав: кампании и монетизация
В команду также входят специалисты маркетинговых кампаний (директор по маркетингу, контент-мейкер, планировщик кампаний, SEO-эксперт, аналитик бренда) и монетизации контента (стратег монетизации, эксперт по комиссиям CPS, эксперт по эффективности CPE/CPM, советник по деловому сотрудничеству, аналитик выручки). Подключай их, когда нужна кампания «под ключ», запуск продукта, партнёрская или рекламная монетизация: стратегию роста, CRO и аналитику ведут профильные роли команды.`,
  }),

  curated('seed-group-wb-aicontentcreatorteam', 'Контент и SEO', {
    sources: CURATED_GROUP_SOURCES['seed-group-wb-aicontentcreatorteam'],
    addition: `
### Расширенный состав: SEO-контент
В команду также входят роли SEO-контента: главный контент-стратег, стратег по ключевым словам и кластерам, автор SEO-контента, специалист по внутренней SEO-оптимизации, редактор и гуманизатор текста, CRO-аналитик и психолог лендингов, аналитик ссылочной стратегии и контента. Подключай их, когда материал должен занимать поисковые позиции и конвертировать: креативные роли создают идею и контент, SEO-роли отвечают за семантику, структуру, оптимизацию и измеримый спрос.`,
  }),

  curated('seed-group-wb-contentdistributionteam', 'Дистрибуция и соцсети', {
    sources: CURATED_GROUP_SOURCES['seed-group-wb-contentdistributionteam'],
    addition: `
### Расширенный состав: вовлечённость в соцсетях
В команду также входят специалисты роста вовлечённости: стратег вовлечённости, эксперт по автоматизации взаимодействий, специалист по AI-комментариям, эксперт по добыче сигналов и эксперт по мониторингу бренда. Подключай их после планирования публикаций, когда нужно растить обсуждения, отвечать аудитории и отслеживать репутацию на площадках.`,
  }),

  curated('seed-group-wb-promocreatorteam', 'Видео и промо', {
    sources: CURATED_GROUP_SOURCES['seed-group-wb-promocreatorteam'],
    addition: `
### Расширенный состав: видеогенерация и разбор видео
В команду также входят специалисты видеогенерации (директор видеокоманды, специалист по сбору информации, контент-планировщик, видеопродюсер) и разбора видео (директор по видеостратегии, инженер по извлечению видео, эксперт по разбору сценария съёмки). Подключай их, когда нужно быстро собрать короткое видео из исходников, разобрать чужой вирусный ролик или перенести его приёмы в собственный промо-ролик.`,
  }),

  curated('seed-group-wb-humanizepptteam', 'Презентации и документы', {
    sources: CURATED_GROUP_SOURCES['seed-group-wb-humanizepptteam'],
    addition: `
### Расширенный состав: длинные документы
В команду также входят специалисты профессиональной подготовки документов: главный редактор, исследователь документов, специалист по генерации контента и аудитор качества. Подключай их, когда результат — не только HTML-презентация, но и корпоративный длинный документ, регламент или отчёт, требующий структуры, фактологии и проверки на соответствие требованиям.`,
  }),
]

/** Old seed group ids retired by the curated roster. */
export const CURATED_RETIRED_GROUPS = [...previousGroups.keys()].filter(
  (id) => !CURATED_SEED_GROUPS.some((group) => group.id === id),
)

/** Canonical team names keyed by the curated group id. */
export const CURATED_GROUP_NAMES = Object.fromEntries(
  CURATED_SEED_GROUPS.map((group) => [group.id, group.name]),
)

/** Functional clones are folded into the closest canonical team of the same direction. */
const RETIRED_CLONE_REMAP = {
  'seed-group-wb-softwarecompany': 'seed-group-software-company',
  'seed-group-wb-engineeringassuranceteam': 'seed-group-qa',
  'seed-group-wb-softwareworkshop': 'seed-group-software-company',
  'seed-group-wb-designengineteam': 'seed-group-design',
  'seed-group-wb-mvpdevexpertteam': 'seed-group-software-company',
  'seed-group-wb-gamedevelopmentstudio': 'seed-group-games',
  'seed-group-wb-aicodingarchitectureexpertteam': 'seed-group-platform',
}

/**
 * Old group id → canonical group id. Used to move saved session selections,
 * memories and collaboration links to the team that continues their direction.
 * Absorbed teams map to their merge anchor; retired clones map to the nearest
 * canonical team.
 */
export const CURATED_GROUP_REMAP = Object.freeze({
  ...Object.fromEntries(
    Object.entries(CURATED_GROUP_SOURCES).flatMap(([anchor, sources]) =>
      sources.filter((source) => source !== anchor).map((source) => [source, anchor]),
    ),
  ),
  ...RETIRED_CLONE_REMAP,
})
