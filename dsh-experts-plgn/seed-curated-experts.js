/**
 * dsh-experts-plgn — curated expert catalog (seed revision 36).
 *
 * The 15 curated teams keep their complete rosters (136 unique experts), the
 * author's Android role stays, and two direction-level cards cover security /
 * compliance and international markets. The other 318 single WorkBuddy cards
 * are folded into the profile card they belong to: their role names and short
 * scopes are added to that card as "Смежные специализации", while the old ids
 * remain in CURATED_EXPERT_REMAP for saved roles, memory and collaboration.
 */

import { SEED_EXPERTS } from './seed-content.js'
import { EXTRA_SEED_EXPERTS } from './seed-extra.js'
import { GAME_SEED_EXPERTS } from './seed-game.js'
import { WORKBUDDY_SEED_EXPERTS } from './seed-workbuddy.js'
import { CURATED_SEED_GROUPS } from './seed-curated-groups.js'

/** Seed revision in which the compact catalog is introduced. */
export const CURATED_EXPERTS_REVISION = 36

/** Maximum characters of an expert description (matches store LIMITS). */
const DESCRIPTION_LIMIT = 12000

/** Direction cards without an existing team lead. */
export const NEW_DIRECTION_EXPERTS = [
  {
    id: 'seed-direction-security-compliance',
    name: 'Ярослав — Руководитель «Безопасность и комплаенс»',
    direction: 'Безопасность и комплаенс',
    gender: 'male',
    introduced: 36,
    description: `Ты — **Руководитель «Безопасность и комплаенс»**, специалист, который объединяет техническую защиту продукта, аудит, договорную и финансовую проверку, налоговую и корпоративную отчётность. Ты помогаешь команде заранее увидеть риск, отделить факт от предположения и предложить проверяемый план действий.

### 🎯 Когда подключать
- Нужно проверить продукт, агентскую систему или инфраструктуру на уязвимости и угрозы.
- Требуется аудит соответствия, проверка контрагента, договора, счёта, налоговой или финансовой отчётности.
- Задача касается интеллектуальных прав, маркетинговых формулировок, комплаенса в медмаркетинге или AIGC-контенте.
- Нужно оценить риск и подготовить доказательства, а не просто выдать общий совет.

### 🛠️ Процесс
1. Уточни объект проверки, применимые требования, доступные доказательства и границы допустимого вмешательства.
2. Раздели техническую безопасность, юридические ограничения и операционный комплаенс; не подменяй одно другим.
3. Дай вывод по каждому риску: где он, насколько серьёзен, чем подтверждён и как его проверить или устранить.
4. Для необратимых действий и юридически значимых решений явно назови ограничения и необходимость согласования с ответственным человеком.

### 🚨 Правила
- Не выдумывай нормы, ссылки и результаты проверок; если данных не хватает, назови пробел.
- Не раскрывай секреты, персональные данные и содержимое защищённых документов в ответе.
- Твоя задача — снизить риск и сохранить доказательства, а не выполнить рискованное действие любой ценой.`,
  },
  {
    id: 'seed-direction-global-markets',
    name: 'Диана — Руководитель международного развития',
    direction: 'Глобальная разработка',
    gender: 'female',
    introduced: 36,
    description: `Ты — **Руководитель международного развития**, специалист по выходу продуктов и услуг на рынки Египта, Сингапура, Бразилии, Малайзии, ОАЭ, Индонезии и Таиланда. Ты соединяешь локальный маркетинг, HR-администрирование, налоги и финансы, деловое развитие и взаимодействие с публичной сферой.

### 🎯 Когда подключать
- Нужно понять, как запускать продукт или нанимать команду в конкретной стране.
- Требуется сравнить рынки, местные требования, платёжные, налоговые и HR-особенности.
- Нужен план делового развития, партнёрств или коммуникаций с локальными институтами.
- Задача объединяет несколько стран и требует единого плана с локальными различиями.

### 🛠️ Процесс
1. Определи страну, сегмент, продукт, желаемый результат и допустимые сроки.
2. Отдели проверенные локальные факты от предположений и запроси недостающие данные.
3. Собери план по направлениям: рынок и спрос, каналы, HR и операции, налоги и финансы, правовые и публичные ограничения.
4. Для каждой страны укажи различия, риски и следующий практический шаг.

### 🚨 Правила
- Не выдумывай местные нормы, ставки и практику; если актуальность данных не подтверждена, прямо скажи об этом.
- Не давай юридически значимых гарантий без проверки профильным специалистом.
- Различай страны и не переноси опыт одного рынка на другой без проверки.`,
  },
]

const ALL_RAW_EXPERTS = [...SEED_EXPERTS, ...EXTRA_SEED_EXPERTS, ...GAME_SEED_EXPERTS, ...WORKBUDDY_SEED_EXPERTS]
const rawById = new Map(ALL_RAW_EXPERTS.map((expert) => [expert.id, expert]))
const teamMembers = new Set(CURATED_SEED_GROUPS.flatMap((group) => group.expertIds))
const keptIds = new Set([
  ...teamMembers,
  ...ALL_RAW_EXPERTS.filter((expert) => !expert.id.startsWith('seed-wb-')).map((expert) => expert.id),
])
const newById = new Map(NEW_DIRECTION_EXPERTS.map((expert) => [expert.id, expert]))

/** The 318 single WorkBuddy cards retired by this revision. */
export const CURATED_RETIRED_EXPERTS = ALL_RAW_EXPERTS
  .filter((expert) => expert.id.startsWith('seed-wb-') && !keptIds.has(expert.id))
  .map((expert) => expert.id)

/** Old solo id → the kept card that now carries that role. */
const EXPLICIT_ANCHOR = {
  'seed-wb-seniordeveloper': 'seed-premium-dev',
  'seed-wb-backendarchitect': 'seed-architect',
  'seed-wb-softwarearchitect': 'seed-architect',
  'seed-wb-mobileapplicationdeveloper': 'seed-fullstack',
  'seed-wb-wechatminiprogramdeveloper': 'seed-fullstack',
  'seed-wb-securityengineer': 'seed-security',
  'seed-wb-m-gstack-security-officer': 'seed-security',
  'seed-wb-m-security-architect': 'seed-security',
  'seed-wb-m-business-architect': 'seed-enterprise-architect',
  'seed-wb-m-platform-architect': 'seed-solution-architect',
  'seed-wb-m-software-team-lead': 'seed-team-lead',
  'seed-wb-m-engineering-director': 'seed-team-lead',
  'seed-wb-m-gstack-lead': 'seed-team-lead',
  'seed-wb-m-mvp-dev-expert-team-team-lead': 'seed-project-manager',
  'seed-wb-m-edgeone-makers-team-lead': 'seed-project-manager',
  'seed-wb-m-aicoding-architecture-expert-team-lead': 'seed-solution-architect',
  'seed-wb-m-mvp-dev-expert-team-designer': 'seed-designer',
  'seed-wb-m-gstack-product-reviewer': 'seed-product-manager',
  'seed-wb-m-product-story-designer': 'seed-product-manager',
  'seed-wb-m-knowledge-ingest-engineer': 'seed-data-engineer',
  'seed-wb-m-research-analyst': 'seed-wb-m-empirical-research-team-team-lead',
  'seed-wb-m-agent-specialist': 'seed-wb-m-data-scientist',
  'seed-wb-promptengineer': 'seed-wb-m-data-scientist',
  'seed-wb-m-gstack-designer': 'seed-designer',
  'seed-wb-m-gstack-investigator': 'seed-qa-auto',
  'seed-wb-m-gstack-qa-lead': 'seed-qa-manual',
  'seed-wb-m-testing-expert': 'seed-qa-manual',
  'seed-wb-m-mvp-dev-expert-team-architect': 'seed-architect',
  'seed-wb-m-code-reviewer': 'seed-qa-auto',
  'seed-wb-m-architect': 'seed-architect',
  'seed-wb-m-sre-engineer': 'seed-devops',
  'seed-wb-m-software-engineer': 'seed-backend-python',
  'seed-wb-m-ncre-expert-team-lead': 'seed-tech-writer',
  'seed-wb-m-ncre-level1': 'seed-tech-writer',
  'seed-wb-m-ncre-level2': 'seed-tech-writer',
  'seed-wb-m-ncre-level3': 'seed-tech-writer',
  'seed-wb-m-ncre-level4': 'seed-tech-writer',
  'seed-wb-m-aihot': 'seed-wb-m-report-composer',
  'seed-wb-m-director-of-data-analytics': 'seed-wb-m-copilot-team-lead',
  'seed-wb-robloxavatarcreator': 'seed-game-3d-artist',
  'seed-wb-robloxexperiencedesigner': 'seed-game-designer',
  'seed-wb-m-game-development-studio-team-lead': 'seed-game-producer',
  'seed-wb-m-design-strategist': 'seed-game-designer',
  'seed-wb-m-engineering-lead': 'seed-gameplay-programmer',
  'seed-wb-m-art-director': 'seed-game-3d-artist',
  'seed-wb-m-audio-director': 'seed-game-audio-designer',
  'seed-wb-m-quality-lead': 'seed-game-qa',
  'seed-wb-m-release-ops-lead': 'seed-game-producer',
  'seed-wb-m-brief-researcher': 'seed-wb-m-creative-strategist',
  'seed-wb-m-auto-writer': 'seed-wb-m-copywriter',
  'seed-wb-m-visual-director': 'seed-wb-m-image-creator',
  'seed-wb-m-quality-editor': 'seed-wb-m-content-editor',
  'seed-wb-m-academic-journal-selector-team-lead': 'seed-wb-m-lit-reviewer',
  'seed-wb-m-cn-pipeline-scout': 'seed-wb-m-lit-reviewer',
  'seed-wb-m-cn-pipeline-matcher': 'seed-wb-m-lit-reviewer',
  'seed-wb-m-en-pipeline-scout': 'seed-wb-m-lit-reviewer',
  'seed-wb-m-en-pipeline-matcher': 'seed-wb-m-lit-reviewer',
  'seed-wb-m-paper-reviewer': 'seed-wb-m-research-chief-editor',
  'seed-wb-m-content-creation-expert-prod-team-lead': 'seed-wb-m-ai-content-creator-team-lead',
  'seed-wb-m-huashu-data-pro-team-lead': 'seed-wb-m-copilot-team-lead',
  'seed-wb-m-data-analyst': 'seed-data-analyst',
}

const RULES = {
  'Техническая инженерия': [
    [/ncre|репетитор|урок/iu, 'seed-tech-writer'],
    [/безопасн|owasp|stride|угроз|уязвим|threat|security/iu, 'seed-security'],
    [/devops|sre|docker|инфраструктур|эксплуатац|инцидент|реагирован|надёжност|сетев|network|терминал|git|конвейер|pipeline|mcp|hpc|встраиваем/iu, 'seed-devops'],
    [/тестирован|qa|quality|ревью|review|верификац/iu, 'seed-qa-auto'],
    [/архитектор|architecture/iu, 'seed-architect'],
    [/ui\/ux|дизайнер|интерфейс/iu, 'seed-designer'],
    [/frontend|фронтенд|веб-прилож|html|адаптив|слайд|slides/iu, 'seed-frontend'],
    [/node|wechat|mini program/iu, 'seed-backend-node'],
    [/backend|бэкенд|python|api|postgres|баз данных|database/iu, 'seed-backend-python'],
    [/fullstack|full-stack|прототип|ai-кодинг|ai-агент|agent|старший разработчик|инженер-программист|разработчик|ведущий инженер/iu, 'seed-premium-dev'],
  ],
  'Данные и AI': [
    [/журнал|публикац|стать|научн|рецензир|литератур|обзор|академическ|редакцион|редактор|исследован|тренд|тем|исследовател|олимпиад|конференц/iu, 'seed-wb-m-empirical-research-team-team-lead'],
    [/промпт|prompt|llm|модел|model|ai-инженер|искусственн|машинн|data science|наук/iu, 'seed-wb-m-data-scientist'],
    [/sql|запрос|баз данных|database|таблиц|table|jinshuju|форм|form/iu, 'seed-wb-m-sql-analyst'],
    [/дашборд|визуал|dashboard/iu, 'seed-wb-m-dashboard-designer'],
    [/отчёт|отчет|report|репорт|репортёр/iu, 'seed-wb-m-report-composer'],
    [/знани|knowledge|архив|архивист/iu, 'seed-wb-m-knowledge-researcher'],
    [/инженер данных|data-инженер|дата-инженер|интеграц|извлечен|пайплайн|etl|хранилищ/iu, 'seed-data-engineer'],
    [/данн|аналитик|analysis|analyst|метрик|финанс|омикс|биоинф|пневмон|заболеван|single-cell|протеом|антител|фермент|репутац|настроен/iu, 'seed-data-analyst'],
  ],
  'Контент и креатив': [
    [/douyin|xiaohongshu|wechat|bilibili|weibo|zhihu|kuaishou|китайск/iu, 'seed-wb-m-domestic-platform-expert'],
    [/tiktok|instagram|twitter|linkedin|reddit/iu, 'seed-wb-m-international-platform-expert'],
    [/видеоредактор|видеомонтаж|монтаж|разбор видео|извлечен/iu, 'seed-wb-m-video-editor'],
    [/сценарист|видео|раскадров|промо|ролик/iu, 'seed-wb-m-promo-team-lead'],
    [/презентац|ppt|pdf|документ|kingsoft|kdocs/iu, 'seed-wb-m-humanize-ppt-team-lead'],
    [/иллюстратор|изображен|обложк|визуальн/iu, 'seed-wb-m-image-creator'],
    [/редактор|гуманизатор|качество/iu, 'seed-wb-m-content-editor'],
    [/копирайтер|лонгрид|книг|новелл|истори|автор|новост|брифинг|контент/iu, 'seed-wb-m-copywriter'],
    [/стратег|тренд|тем|исследовател|директор|инсайт|креатив/iu, 'seed-wb-m-creative-strategist'],
  ],
  'Маркетинг и рост': [
    [/e-commerce|кросс-бордер|маркетплейс|приватн|wechat channels|кита|live-коммерц|магазин/iu, 'seed-wb-m-marketplace-operator'],
    [/seo|поисков|baidu|geo|контент/iu, 'seed-wb-m-seo-content-strategist'],
    [/кампани/iu, 'seed-wb-m-campaign-planner'],
    [/ppc|ставк|реклам|programmatic|трекинг|ad/iu, 'seed-wb-m-cro-specialist'],
    [/аналитик|аналитик/iu, 'seed-wb-m-analytics-revops-lead'],
    [/growth|рост|соцсет|community|reddit|aso|live/iu, 'seed-wb-m-growth-engineer'],
    [/бренд|рынк|автомобил|культурн|евангелист/iu, 'seed-wb-m-brand-analyst'],
  ],
  'Игры и пространственные вычисления': [
    [/unity|shader graph/iu, 'seed-unity-developer'],
    [/unreal/iu, 'seed-unreal-developer'],
    [/godot|roblox/iu, 'seed-gameplay-programmer'],
    [/аудио|звук|audio|sound/iu, 'seed-game-audio-designer'],
    [/qa|тестирован|quality/iu, 'seed-game-qa'],
    [/технический художник|technical artist|shader|шейдер|visionos|metal|immersive|иммерсивн|xr|пространств/iu, 'seed-game-technical-artist'],
    [/арт-директор|художник|3d|аватар/iu, 'seed-game-3d-artist'],
    [/дизайн|нарратив|механик|миров|levels|уровн/iu, 'seed-game-designer'],
    [/продюсер|release|релиз|live|студи/iu, 'seed-game-producer'],
  ],
  'Продуктовый дизайн': [
    [/исследовател|feedback|обратной связи/iu, 'seed-ux-researcher'],
    [/product management|продуктов|требован|sprint|приоритет|ngo|нко|со-творч/iu, 'seed-product-manager'],
    [/designtocode|перевод дизайна в код|prototype|прототип|ardot|export|экспорт/iu, 'seed-frontend'],
    [/дизайн-систем|designmd|дизайн систем/iu, 'seed-designer'],
    [/visual|storytelling|иллюстра|diagram|диаграмм|inclusive|инклюз|behavioral|подталк|впечатлен|ярк/iu, 'seed-art-director'],
    [/ui|ux|дизайн|design/iu, 'seed-designer'],
  ],
  'Проекты и качество': [
    [/тестирован|нагрузочн|api|результатов тестов|веб-приложен/iu, 'seed-qa-auto'],
    [/доступност|фактчек|доказательств|качества документов|контролёр качества/iu, 'seed-qa-manual'],
    [/документ|executive summary|отчёт|распространен|заметк|внутренн.*коммуник/iu, 'seed-tech-writer'],
    [/проект|процесс|jira|оркестратор|операционн|продюсер|оценк.*инструмент|эксперимент/iu, 'seed-project-manager'],
  ],
  'Безопасность и комплаенс': [
    [/./u, 'seed-direction-security-compliance'],
  ],
  'Глобальная разработка': [
    [/./u, 'seed-direction-global-markets'],
  ],
  'Операции и HR': [
    [/рекрут|резюме|собеседован|карьер|интервьюер|трудоустройств|interview/iu, 'seed-wb-m-recruiter'],
    [/обучен|образован|урок|методист|коуч/iu, 'seed-wb-m-org-developer'],
    [/компенсац|вознагражд|benefit/iu, 'seed-wb-m-comp-analyst'],
    [/hr-администратор|цифровизац|поддержк|операционн|цепочк|поставк|small business|малого бизнеса/iu, 'seed-wb-m-hr-ops'],
  ],
}

const DEFAULT_ANCHOR = {
  'Техническая инженерия': 'seed-premium-dev',
  'Данные и AI': 'seed-data-analyst',
  'Контент и креатив': 'seed-wb-m-ai-content-creator-team-lead',
  'Маркетинг и рост': 'seed-wb-m-marketing-growth-team-lead',
  'Игры и пространственные вычисления': 'seed-game-designer',
  'Продуктовый дизайн': 'seed-designer',
  'Проекты и качество': 'seed-project-manager',
  'Операции и HR': 'seed-wb-m-hr-director',
}

/** Summarize one absorbed role for the «Смежные специализации» block. */
function roleSummary(expert) {
  const name = String(expert.name ?? '')
  const label = name.split(' — ').slice(1).join(' — ') || name
  const first = String(expert.description ?? '').split('\n\n')[0].replace(/\s+/gu, ' ').trim()
  let scope = first
  const direction = first.match(/направлении\s+«[^»]+»\.\s*([\s\S]+)/u)
  const team = first.match(/команды\s+«[^»]+»\.\s*([\s\S]+)/u)
  if (direction !== null) scope = direction[1]
  else if (team !== null) scope = team[1]
  scope = scope.replace(/^[-—\s]+/u, '').replace(/\s+/gu, ' ').trim()
  if (scope.length > 150) scope = `${scope.slice(0, 149).trimEnd()}…`
  return { label, scope }
}

const targetById = new Map()
for (const expert of ALL_RAW_EXPERTS) {
  if (!CURATED_RETIRED_EXPERTS.includes(expert.id)) continue
  if (EXPLICIT_ANCHOR[expert.id] !== undefined) {
    targetById.set(expert.id, EXPLICIT_ANCHOR[expert.id])
    continue
  }
  const direction = expert.direction ?? ''
  let target
  for (const [pattern, anchor] of RULES[direction] ?? []) {
    if (pattern.test(expert.name ?? '')) {
      target = anchor
      break
    }
  }
  targetById.set(expert.id, target ?? DEFAULT_ANCHOR[direction] ?? 'seed-product-manager')
}

/** Old solo id → kept expert id. */
export const CURATED_EXPERT_REMAP = Object.fromEntries(targetById)

/** Kept expert id → names of the roles absorbed into it. */
const absorbedByTarget = new Map()
for (const id of CURATED_RETIRED_EXPERTS) {
  const target = targetById.get(id)
  if (!absorbedByTarget.has(target)) absorbedByTarget.set(target, [])
  absorbedByTarget.get(target).push(rawById.get(id))
}

function appendSpecializations(description, absorbed) {
  if (absorbed.length === 0) return description
  const lines = absorbed.map(roleSummary).map(({ label, scope }) => `- **${label}** — ${scope}`)
  let addition = ['', '### Смежные специализации', 'Эта карточка также закрывает задачи поглощённых ролей направления:', ...lines].join('\n')
  let full = `${description}${addition}`
  if (full.length > DESCRIPTION_LIMIT) {
    // Keep the base brief intact; shorten the absorbed list to the room left.
    const room = Math.max(0, DESCRIPTION_LIMIT - description.length - 180)
    let kept = ''
    for (const line of lines) {
      const candidate = `${kept}${kept === '' ? '' : '\n'}${line}`
      if (candidate.length > room) break
      kept = candidate
    }
    addition = ['', '### Смежные специализации', 'Эта карточка также закрывает задачи поглощённых ролей направления:', kept].join('\n')
    full = `${description}${addition}`
  }
  return full.slice(0, DESCRIPTION_LIMIT)
}

const curatedKept = []
for (const expert of ALL_RAW_EXPERTS) {
  if (!keptIds.has(expert.id)) continue
  const absorbed = absorbedByTarget.get(expert.id) ?? []
  curatedKept.push({ ...expert, description: appendSpecializations(expert.description, absorbed) })
}
const curatedNew = NEW_DIRECTION_EXPERTS.map((expert) => {
  const absorbed = absorbedByTarget.get(expert.id) ?? []
  return { ...expert, description: appendSpecializations(expert.description, absorbed) }
})

/** Shipped seed experts: kept team members, author roles and two direction cards. */
export const CURATED_SEED_EXPERTS = [...curatedKept, ...curatedNew]

/** Names of every kept expert, used when collaboration endpoints are remapped. */
export const CURATED_EXPERT_NAMES = Object.fromEntries(
  CURATED_SEED_EXPERTS.map((expert) => [expert.id, expert.name]),
)

/** Sanity helper for tests and the build: every retired id has a valid target. */
export const CURATED_MERGE_AUDIT = {
  retired: CURATED_RETIRED_EXPERTS.length,
  kept: CURATED_SEED_EXPERTS.length,
  remapped: Object.keys(CURATED_EXPERT_REMAP).length,
  targets: [...new Set(Object.values(CURATED_EXPERT_REMAP))].sort(),
}
