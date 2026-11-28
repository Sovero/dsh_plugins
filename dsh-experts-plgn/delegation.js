/**
 * dsh-experts-plgn — cross-role delegation.
 *
 * A selected expert may receive work outside its direction. Instead of silently
 * answering as another specialist, the agent asks the Host for a handoff:
 * a coordinator (architect or product manager) and a narrow specialist. The
 * returned package contains both full role briefs, so the current agent can act
 * as the coordinator and then apply the specialist's brief.
 *
 * @module dsh-experts-plgn/delegation
 */

/**
 * @typedef {object} DelegationRule
 * @property {string} category
 * @property {string[]} keywords
 * @property {string[]} coordinators
 * @property {string[]} specialists
 */

/** @type {DelegationRule[]} */
export const DELEGATION_RULES = [
  {
    category: 'game',
    keywords: ['игр', 'гейм', 'unity', 'unreal', 'геймплей', 'уровн', 'шутер', 'rpg', 'платформ', 'мобильн', 'консол', 'мультиплеер', 'скин', 'персонаж'],
    coordinators: ['seed-game-producer', 'seed-product-manager', 'seed-team-lead'],
    specialists: ['seed-game-3d-artist', 'seed-game-technical-artist', 'seed-unity-developer', 'seed-unreal-developer', 'seed-gameplay-programmer', 'seed-level-designer', 'seed-game-designer', 'seed-mobile-game-developer', 'seed-game-qa', 'seed-game-audio-designer', 'seed-game-economy-designer'],
  },
  {
    category: 'design',
    keywords: ['дизайн', 'нарис', 'рисун', 'арт', 'ui', 'ux', 'интерфейс', 'макет', 'логотип', 'иллюстрац', 'иконк', 'визуал', 'figma', 'цвет', 'шрифт', 'анимац', '3d', 'модел', 'текстур', 'звук', 'аудио'],
    coordinators: ['seed-product-manager', 'seed-art-director', 'seed-designer', 'seed-solution-architect'],
    specialists: ['seed-designer', 'seed-ux-researcher', 'seed-art-director', 'seed-game-3d-artist', 'seed-game-technical-artist', 'seed-game-designer'],
  },
  {
    category: '1c',
    keywords: ['1с', '1c', 'учет', 'учёт', 'проводк', 'конфигурац', 'erp', 'зуп', 'бухгал', 'закрыт периода'],
    coordinators: ['seed-1c-architect', 'seed-system-analyst', 'seed-architect'],
    specialists: ['seed-1c-dev', 'seed-1c-analyst', 'seed-1c-consultant', 'seed-qa-manual'],
  },
  {
    category: 'data',
    keywords: ['данн', 'sql', 'etl', 'витрин', 'метрик', 'отчёт', 'отчет', 'dashboard', 'дашборд', 'хранилищ', 'аналитик'],
    coordinators: ['seed-data-architect', 'seed-system-analyst', 'seed-enterprise-architect'],
    specialists: ['seed-data-analyst', 'seed-data-engineer', 'seed-system-analyst'],
  },
  {
    category: 'architecture',
    keywords: ['архитектур', 'интеграц', 'api', 'микросервис', 'ландшафт', 'масштаб', 'highload', 'high-load', 'нагрузк', 'отказ', 'надежност'],
    coordinators: ['seed-architect', 'seed-solution-architect', 'seed-enterprise-architect'],
    specialists: ['seed-solution-architect', 'seed-integration-architect', 'seed-data-architect', 'seed-backend-node', 'seed-security'],
  },
  {
    category: 'qa',
    keywords: ['тест', 'qa', 'баг', 'дефект', 'регресс', 'проверк', 'автотест', 'стабильност'],
    coordinators: ['seed-team-lead', 'seed-system-analyst', 'seed-architect'],
    specialists: ['seed-qa-manual', 'seed-qa-auto', 'seed-game-qa'],
  },
  {
    category: 'security',
    keywords: ['безопас', 'уязвим', 'аудит', 'доступ', 'шифр', 'секрет', 'атак', 'OWASP'],
    coordinators: ['seed-enterprise-architect', 'seed-solution-architect', 'seed-architect'],
    specialists: ['seed-security', 'seed-devops', 'seed-backend-node'],
  },
  {
    category: 'documentation',
    keywords: ['документац', 'инструкц', 'readme', 'статья', 'регламент', 'гайд', 'руководств'],
    coordinators: ['seed-product-manager', 'seed-system-analyst', 'seed-project-manager'],
    specialists: ['seed-tech-writer', 'seed-system-analyst', 'seed-business-analyst'],
  },
  {
    category: 'management',
    keywords: ['проект', 'срок', 'бюджет', 'риск', 'план', 'команда', 'процесс', 'приоритет', 'портфел', 'ресурс'],
    coordinators: ['seed-project-manager', 'seed-cio', 'seed-team-lead'],
    specialists: ['seed-team-lead', 'seed-business-analyst', 'seed-project-manager'],
  },
  {
    category: 'development',
    keywords: ['код', 'разработ', 'backend', 'frontend', 'python', 'node', 'react', 'typescript', 'сервис', 'рефактор', 'багфикс', 'fullstack'],
    coordinators: ['seed-architect', 'seed-solution-architect', 'seed-team-lead'],
    specialists: ['seed-backend-python', 'seed-backend-node', 'seed-frontend', 'seed-fullstack', 'seed-premium-dev', 'seed-mobile'],
  },
]

/**
 * Lowercase and count keyword hits; the best category wins, ties prefer the
 * order above (game/design first).
 * @param {string} task
 * @returns {{ category: string, score: number, hits: string[] }}
 */
export function classifyTask(task) {
  const value = String(task ?? '').toLocaleLowerCase('ru')
  let best = { category: 'general', score: 0, hits: [] }
  for (const rule of DELEGATION_RULES) {
    const hits = rule.keywords.filter((keyword) => value.includes(keyword))
    if (hits.length > best.score) best = { category: rule.category, score: hits.length, hits }
  }
  return best
}

/**
 * @param {Array<Record<string, any>>} experts
 * @param {string[]} ids
 * @param {string[]} excluded
 * @returns {Record<string, any> | undefined}
 */
function firstUsable(experts, ids, excluded) {
  const blocked = new Set(excluded.filter(Boolean))
  for (const id of ids) {
    const expert = experts.find((entry) => entry.id === id && entry.enabled !== false && !blocked.has(entry.id))
    if (expert !== undefined) return expert
  }
  return undefined
}

/**
 * Good fallback when a category has no specialist list match: score names,
 * directions and descriptions by task words.
 * @param {string} task
 * @param {Array<Record<string, any>>} experts
 * @param {string[]} excluded
 * @returns {Record<string, any> | undefined}
 */
function scoreSpecialist(task, experts, excluded) {
  const blocked = new Set(excluded.filter(Boolean))
  const words = String(task ?? '').toLocaleLowerCase('ru').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 3)
  let best
  let bestScore = 0
  for (const expert of experts) {
    if (expert.enabled === false || blocked.has(expert.id)) continue
    const haystack = `${expert.name} ${expert.direction} ${expert.description}`.toLocaleLowerCase('ru')
    let score = 0
    for (const word of words) if (haystack.includes(word)) score += 1
    if (score > bestScore) {
      best = expert
      bestScore = score
    }
  }
  return best
}

/**
 * Resolve an optional role reference by id or exact/partial name.
 * @param {Array<Record<string, any>>} experts
 * @param {string} reference
 * @returns {Record<string, any> | undefined}
 */
function resolveRole(experts, reference) {
  const needle = String(reference ?? '').trim().toLocaleLowerCase('ru')
  if (needle === '') return undefined
  return experts.find((entry) => entry.id === reference)
    ?? experts.find((entry) => entry.name.toLocaleLowerCase('ru') === needle)
    ?? experts.find((entry) => entry.name.toLocaleLowerCase('ru').includes(needle))
}

/**
 * Build a handoff package: coordinator + narrow specialist, both with full
 * role briefs.
 *
 * @param {{ task: string, experts: Array<Record<string, any>>, fromId?: string, coordinator?: string, specialist?: string }} input
 * @returns {{
 *   category: string,
 *   hits: string[],
 *   from: Record<string, any> | null,
 *   coordinator: Record<string, any>,
 *   specialist: Record<string, any>,
 *   protocol: string,
 * }}
 */
export function routeDelegation({ task, experts, fromId = '', coordinator = '', specialist = '' }) {
  const text = String(task ?? '').trim()
  if (text === '') throw new Error('task-required')
  const usable = experts.filter((entry) => entry.enabled !== false)
  const classification = classifyTask(text)
  const rule = DELEGATION_RULES.find((entry) => entry.category === classification.category)
  const from = experts.find((entry) => entry.id === fromId) ?? null
  const coordinatorRole = resolveRole(usable, coordinator)
    ?? firstUsable(usable, rule?.coordinators ?? ['seed-product-manager', 'seed-architect'], from === null ? [] : [from.id])
    ?? firstUsable(usable, ['seed-product-manager', 'seed-architect', 'seed-team-lead'], from === null ? [] : [from.id])
  if (coordinatorRole === undefined) throw new Error('coordinator-not-found')

  const specialistRole = resolveRole(usable, specialist)
    ?? firstUsable(usable, rule?.specialists ?? [], [from?.id, coordinatorRole.id])
    ?? scoreSpecialist(text, usable, [from?.id, coordinatorRole.id])
    ?? firstUsable(usable, ['seed-designer', 'seed-backend-python', 'seed-system-analyst'], [from?.id, coordinatorRole.id])
  if (specialistRole === undefined) throw new Error('specialist-not-found')

  const brief = (entry) => ({
    id: entry.id,
    name: entry.name,
    direction: entry.direction,
    icon: entry.icon,
    description: entry.description,
  })

  return {
    category: classification.category,
    hits: classification.hits,
    from: from === null ? null : brief(from),
    coordinator: brief(coordinatorRole),
    specialist: brief(specialistRole),
    protocol: [
      'Handoff package from the Experts catalog.',
      '1. Announce the handoff in one short line: who takes the coordinator role and which narrow specialist is assigned.',
      '2. Follow the coordinator brief to frame the task and the assignment; do not skip straight to the specialist result without it.',
      '3. Use the specialist brief for the actual work. Attribute the result to the specialist role, not to the original role.',
      '4. Keep the original role in the loop only for context; do not claim it did work outside its direction.',
    ].join('\n'),
  }
}
