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
 * Domains that are not represented in the seeded catalog yet. When such a task
 * arrives, delegate returns a proposal instead of silently assigning a poor fit.
 * The user confirms creation; the agent writes the full role brief.
 */
export const SPECIALTY_HINTS = [
  { keywords: ['docker', 'докер', 'контейнер', 'kubernetes', 'k8s', 'dockerfile', 'helm', 'деплой', 'deploy', 'разворачив'], direction: 'DevOps / инфраструктура', role: 'Инженер по контейнеризации', gender: 'male', icon: 'face-8', strictRole: true },
  { keywords: ['юрист', 'юридич', 'право', 'договор', 'суд'], direction: 'Право', role: 'Юрист', gender: 'male', icon: 'face-1' },
  { keywords: ['бухгал', 'налог', 'аудит', 'счетовод'], direction: 'Бухгалтерия', role: 'Бухгалтер', gender: 'female', icon: 'face-2' },
  { keywords: ['врач', 'медицин', 'клиник', 'пациент'], direction: 'Медицина', role: 'Врач', gender: 'male', icon: 'face-25' },
  { keywords: ['перевод', 'локализац', 'переводчик'], direction: 'Переводы', role: 'Переводчик', gender: 'female', icon: 'face-22' },
  { keywords: ['музык', 'аранжиров', 'композитор', 'оркестр'], direction: 'Музыка', role: 'Композитор', gender: 'male', icon: 'face-13' },
  { keywords: ['видео', 'монтаж', 'режисс', 'сценар'], direction: 'Видео', role: 'Режиссёр монтажа', gender: 'male', icon: 'face-12' },
  { keywords: ['маркет', 'реклам', 'бренд', 'smm'], direction: 'Маркетинг', role: 'Маркетолог', gender: 'female', icon: 'face-17' },
  { keywords: ['hr', 'рекрут', 'персонал', 'найм'], direction: 'HR', role: 'HR-специалист', gender: 'female', icon: 'face-20' },
]

/**
 * Resolve a group by exact id or a case-insensitive name substring.
 * @param {Array<Record<string, any>>} groups
 * @param {string} reference
 * @returns {Record<string, any> | undefined}
 */
function resolveGroup(groups, reference) {
  const needle = String(reference ?? '').trim().toLocaleLowerCase('ru')
  if (needle === '') return undefined
  return groups.find((entry) => entry.id === reference)
    ?? groups.find((entry) => String(entry.name ?? '').toLocaleLowerCase('ru') === needle)
    ?? groups.find((entry) => String(entry.name ?? '').toLocaleLowerCase('ru').includes(needle))
}

/**
 * A role the catalog does not cover yet.
 * @param {string} task
 * @param {{ category: string, hits: string[] }} classification
 * @returns {Record<string, any> | null}
 */
function buildProposal(task, classification) {
  const value = String(task ?? '').toLocaleLowerCase('ru')
  const hint = SPECIALTY_HINTS.find((entry) => entry.keywords.some((keyword) => value.includes(keyword)))
  if (hint !== undefined) {
    return {
      kind: 'expert',
      name: `${hint.gender === 'female' ? 'Мария' : 'Алекс'} — ${hint.role}`,
      direction: hint.direction,
      gender: hint.gender,
      icon: hint.icon,
      role: hint.role,
      reason: `В каталоге нет роли «${hint.role}» для задачи: ${classification.hits.length > 0 ? classification.hits.join(', ') : hint.keywords.filter((keyword) => value.includes(keyword)).join(', ')}.`,
      briefHint: `Опишите роль «${hint.role}»: личность, правила, процесс, инструменты и критерии успеха.`,
    }
  }
  return {
    kind: 'expert',
    name: 'Алекс — Специалист',
    direction: 'Новое направление',
    gender: 'male',
    icon: 'face-1',
    role: 'Специалист',
    reason: 'В каталоге нет эксперта, который уверенно покрывает эту задачу.',
    briefHint: 'Опишите роль под задачу: личность, правила, процесс, инструменты и критерии успеха.',
  }
}

/**
 * Pick the closest specialty match in the catalog: among roles of the hinted
 * direction, prefer the one whose name and brief share more task words. The
 * WorkBuddy import brings whole domains (law, medicine, accounting), so the
 * first matching name is not necessarily the right specialist.
 * @param {string} task
 * @param {Array<Record<string, any>>} experts
 * @param {{ direction: string, role: string }} hint
 * @returns {Record<string, any> | undefined}
 */
function hintedSpecialist(task, experts, hint) {
  const direction = hint.direction.toLocaleLowerCase('ru')
  const role = hint.role.toLocaleLowerCase('ru')
  const candidates = experts.filter((entry) => entry.direction.toLocaleLowerCase('ru').includes(direction)
    || entry.name.toLocaleLowerCase('ru').includes(role))
  if (hint.strictRole === true && !candidates.some((entry) => entry.name.toLocaleLowerCase('ru').includes(role))) return undefined
  if (candidates.length === 0) return undefined
  const words = String(task ?? '').toLocaleLowerCase('ru').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 3)
  const score = (entry) => {
    const haystack = `${entry.name} ${entry.description}`.toLocaleLowerCase('ru')
    return words.reduce((sum, word) => sum + (haystack.includes(word) ? 1 : 0), 0)
  }
  let best = candidates[0]
  let bestScore = score(best)
  for (const entry of candidates.slice(1)) {
    const value = score(entry)
    if (value > bestScore) {
      best = entry
      bestScore = value
    }
  }
  return best
}

/**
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
 * @returns {{ expert: Record<string, any> | undefined, score: number }}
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
  return { expert: best, score: bestScore }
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
export function routeDelegation({ task, experts, groups = [], fromId = '', coordinator = '', specialist = '', team = '' }) {
  const text = String(task ?? '').trim()
  if (text === '') throw new Error('task-required')
  const usable = experts.filter((entry) => entry.enabled !== false)
  const brief = (entry) => ({
    id: entry.id,
    name: entry.name,
    direction: entry.direction,
    icon: entry.icon,
    description: entry.description,
  })
  const from = experts.find((entry) => entry.id === fromId) ?? null

  if (String(team ?? '').trim() !== '') {
    const group = resolveGroup(groups.filter((entry) => entry.enabled !== false), team)
    if (group === undefined) throw new Error('team-not-found')
    const members = (group.expertIds ?? [])
      .map((expertId) => usable.find((entry) => entry.id === expertId))
      .filter(Boolean)
    return {
      kind: 'group',
      category: 'team',
      hits: [],
      from: from === null ? null : brief(from),
      team: {
        id: group.id,
        name: group.name,
        icon: group.icon,
        description: group.description,
        memberCount: members.length,
        members: members.map(brief),
      },
      protocol: [
        'Handoff package from the Experts catalog: a whole team was called.',
        '1. Announce that the team takes the task and name its lead.',
        '2. Follow the team brief and assign concrete parts to the members.',
        '3. Attribute each contribution to the member who made it; load a member brief before substantial work.',
      ].join('\n'),
    }
  }

  const classification = classifyTask(text)
  const rule = DELEGATION_RULES.find((entry) => entry.category === classification.category)
  const coordinatorRole = resolveRole(usable, coordinator)
    ?? firstUsable(usable, rule?.coordinators ?? ['seed-product-manager', 'seed-architect'], from === null ? [] : [from.id])
    ?? firstUsable(usable, ['seed-product-manager', 'seed-architect', 'seed-team-lead'], from === null ? [] : [from.id])
  if (coordinatorRole === undefined) throw new Error('coordinator-not-found')

  const excluded = [from?.id, coordinatorRole.id]
  const scored = scoreSpecialist(text, usable, excluded)
  const explicitSpecialist = resolveRole(usable, specialist)
  const hint = SPECIALTY_HINTS.find((entry) => entry.keywords.some((keyword) => text.toLocaleLowerCase('ru').includes(keyword)))
  const hintExpert = hint === undefined ? undefined : hintedSpecialist(text, usable, hint)
  let specialistRole = explicitSpecialist
    // A task the rules cannot classify may still be covered by the imported
    // catalog: the specialty hint knows the domain (law, medicine, accounting),
    // so its match wins over a weakly scored neighbour in another field.
    ?? (classification.category === 'general' ? hintExpert : undefined)
    ?? firstUsable(usable, rule?.specialists ?? [], excluded)
    ?? scored.expert
    ?? hintExpert

  const shouldPropose = explicitSpecialist === undefined
    && classification.category === 'general'
    && (
      (hint !== undefined && hintExpert === undefined)
      || scored.score === 0
      || specialistRole === undefined
    )

  if (shouldPropose) {
    const proposal = buildProposal(text, classification)
    return {
      kind: 'proposal',
      category: classification.category,
      hits: classification.hits,
      needsConfirmation: true,
      from: from === null ? null : brief(from),
      coordinator: brief(coordinatorRole),
      proposal,
      protocol: [
        'No existing specialist covers this task. Do not create anything silently.',
        `1. Ask the user with ask_user_question whether to create «${proposal.name}» (${proposal.direction}). Show the proposed role and why the catalog has no fit.`,
        '2. If the user confirms, write a complete Russian role brief from proposal.briefHint, then call experts create_expert with proposal.name, proposal.direction, proposal.gender, proposal.icon and that description.',
        '3. Call experts assign with the new expert id so the conversation role switches to it; then continue the task with its brief.',
        '4. If the user declines, keep the returned coordinator and ask for an existing role instead of inventing one.',
      ].join('\n'),
    }
  }

  if (specialistRole === undefined) {
    const fallback = firstUsable(usable, ['seed-designer', 'seed-backend-python', 'seed-system-analyst'], excluded)
    if (fallback === undefined) throw new Error('specialist-not-found')
    return {
      kind: 'expert',
      category: classification.category,
      hits: classification.hits,
      needsConfirmation: false,
      from: from === null ? null : brief(from),
      coordinator: brief(coordinatorRole),
      specialist: brief(fallback),
      protocol: [
        'Handoff package from the Experts catalog.',
        '1. Announce the handoff in one short line: who takes the coordinator role and which narrow specialist is assigned.',
        '2. Follow the coordinator brief to frame the assignment; then use the specialist brief for the actual work.',
        '3. Attribute the result to the specialist role, not to the original role.',
      ].join('\n'),
    }
  }

  return {
    kind: 'expert',
    category: classification.category,
    hits: classification.hits,
    needsConfirmation: false,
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
