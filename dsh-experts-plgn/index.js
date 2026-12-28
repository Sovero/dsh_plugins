/**
 * dsh_experts_plgn — Host half.
 *
 * The «Эксперты» panel is a Client page, but its data and its one model call
 * belong to the Host:
 *
 * - one authenticated JSON bridge (`POST /api/dsh-experts-plgn/rpc`) backed by
 *   the same store the `experts` agent tool uses;
 * - the "improve with a neural network" action, which streams one model call
 *   through `ctx.llm` and returns plain text to the form;
 * - a compact `experts` tool so an agent can read and curate the catalog.
 *
 * The bridge is an exact Web route, so it participates in the same browser
 * authentication as every other `/api` endpoint (`ctx.connection.admit`) and
 * refuses cross-site requests. No credential of its own is stored.
 *
 * @module dsh_experts_plgn
 */

import { homedir } from 'node:os'
import { createHash, randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import {
  CatalogError,
  DIRECTIONS,
  LIMITS,
  createStore,
  normalizeExpert,
  normalizeGroup,
} from './store.js'
import { buildImprovePrompt, sanitizeModelText } from './improve.js'
import { createRoleStore } from './roles.js'
import { buildRolePrompt, buildTeamTurnReminder } from './role-prompt.js'
import { routeDelegation } from './delegation.js'
import { createMemoryStore, experienceFromReport, normalizeProject } from './memory.js'
import { REFLECT_MIN_REPORT_CHARS, reflectWithModel } from './reflect.js'
import { checkpointInstruction, cleanArtifact } from './checkpoints.js'
import { REPORT_FORMAT_REMINDER } from './report-style.js'
import { computeGrowth } from './growth.js'
import { createCollaborationStore } from './collaboration.js'
import { createSuggestionStore, analyzeGapsWithModel, buildAutoRoleBrief, buildAutoTeamBrief, resolveTeamMembers, proposeGroupForExpert, buildGroupUpdate } from './suggestions.js'
import { CURATED_GROUP_NAMES, CURATED_GROUP_REMAP } from './seed-curated-groups.js'
import { CURATED_EXPERT_NAMES, CURATED_EXPERT_REMAP } from './seed-curated-experts.js'

/** Exact bridge path; Registered as one `exact` Web route. */
const RPC_PATH = '/api/dsh-experts-plgn/rpc'

/** JSON body ceiling for one bridge request. */
const MAX_BODY_BYTES = 256 * 1024

/** Streaming call ceiling for the description generator. */
const IMPROVE_TIMEOUT_MS = 180_000

/** Plugin display name used by the Host half; the bundle keeps its own meta. */
export const name = 'dsh_experts_plgn'

/** Web server and tool registry are hard requirements; model and defaults are optional. */
export const inject = ['webServer', 'tools']

/** @param {unknown} value @returns {string} */
function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** @returns {string} the DSH data home. */
function dshHome() {
  const configured = text(process.env.DSH_HOME)
  return configured === '' ? join(homedir(), '.dsh') : configured
}

/**
 * Resolve the stored selection for one session against the live catalog.
 * A missing, disabled or deleted target resolves to `null`, so the prompt and
 * the composer label fall back to "no role" without touching the record.
 *
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @returns {{ kind: 'expert', expert: any, team?: { group: any, memberCount: number } } | { kind: 'group', group: any, members: any[] } | null}
 */
function resolveRole(store, roles, sessionId) {
  const selection = roles.get(sessionId)
  if (selection === null) return null
  const data = store.state()
  if (selection.kind === 'expert') {
    const expert = data.experts.find((entry) => entry.id === selection.id && entry.enabled !== false)
    if (expert === undefined) return null
    // Team colleagues are resolved from every enabled team that contains this
    // expert, even when the expert was selected individually (without teamId).
    const byId = new Map(data.experts.map((entry) => [entry.id, entry]))
    const colleagueMap = new Map()
    for (const entry of data.groups) {
      if (entry.enabled === false || !entry.expertIds.includes(expert.id)) continue
      for (const memberId of entry.expertIds) {
        if (memberId === expert.id) continue
        const member = byId.get(memberId)
        if (member === undefined || member.enabled === false) continue
        const colleague = colleagueMap.get(memberId) ?? { id: member.id, name: member.name, direction: member.direction, teams: [] }
        if (!colleague.teams.includes(entry.name)) colleague.teams.push(entry.name)
        colleagueMap.set(memberId, colleague)
      }
    }
    const colleagues = [...colleagueMap.values()]
    const group = typeof selection.teamId === 'string'
      ? data.groups.find((entry) => entry.id === selection.teamId && entry.enabled !== false)
      : undefined
    if (group === undefined) return { kind: 'expert', expert, colleagues }
    const teamMembers = group.expertIds.map((id) => byId.get(id)).filter((entry) => entry !== undefined)
    return { kind: 'expert', expert, team: { group, memberCount: teamMembers.length }, colleagues }
  }
  const group = data.groups.find((entry) => entry.id === selection.id && entry.enabled !== false)
  if (group === undefined) return null
  const byId = new Map(data.experts.map((entry) => [entry.id, entry]))
  const members = group.expertIds.map((id) => byId.get(id)).filter((entry) => entry !== undefined)
  return { kind: 'group', group, members }
}

/**
 * Live executors reported for one session, resolved against the catalog.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @returns {Array<Record<string, unknown>>}
 */
function roleWorkersView(store, roles, sessionId) {
  if (sessionId === '') return []
  const rows = roles.workers(sessionId)
  if (rows.length === 0) return []
  const data = store.state()
  const byId = new Map(data.experts.map((entry) => [entry.id, entry]))
  const view = []
  for (const worker of rows) {
    // The lead reports itself and has no catalog row of its own, but a team is
    // not a person: the card names the head of the group, the one who takes the
    // first piece and hands the rest out. Only that person assigns work.
    const expert = worker.lead === true ? undefined : byId.get(worker.expertId)
    if (worker.lead !== true && (expert === undefined || expert.enabled === false)) continue
    /** @type {Record<string, unknown>} */
    let row
    if (worker.lead === true) {
      const head = sessionHead(store, roles, sessionId)
      row = head === null
        ? { id: 'lead', lead: true, name: leadName(store, roles, sessionId), icon: leadIcon(store, roles, sessionId), gender: '', since: worker.since }
        : { id: 'lead', lead: true, name: head.name, direction: head.direction, icon: head.icon, gender: head.gender ?? '', since: worker.since }
    } else {
      row = { id: expert.id, name: expert.name, direction: expert.direction, icon: expert.icon, gender: expert.gender ?? '', since: worker.since }
    }
    if (worker.agentId !== undefined) row.agentId = worker.agentId
    if (worker.agentName !== undefined) row.agentName = worker.agentName
    if (worker.note !== undefined) row.note = worker.note
    if (worker.artifact !== undefined) row.artifact = worker.artifact
    if (worker.assignedBy !== undefined) row.assignedBy = worker.assignedBy
    if (worker.status !== undefined) row.status = worker.status
    if (worker.returnedAt !== undefined) row.returnedAt = worker.returnedAt
    view.push(row)
  }
  return view
}

/**
 * The head of a selected group: an explicit leader/expertIds[0], or the single
 * expert for an expert role. This is the one who takes the first task and hands
 * pieces to the other members — the group name itself never assigns work.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @returns {Record<string, any> | null}
 */
function sessionHead(store, roles, sessionId) {
  const current = resolveRole(store, roles, sessionId)
  if (current === null) return null
  if (current.kind === 'expert') return current.expert
  const group = current.group
  const leaderId = typeof group.leaderId === 'string' && group.leaderId !== ''
    ? group.leaderId
    : (typeof group.lead === 'string' ? group.lead : current.members[0]?.id)
  return current.members.find((member) => member.id === leaderId) ?? current.members[0] ?? null
}

/**
 * Name shown as the assigner of a piece: the lead when no subagent is involved,
 * otherwise the expert that holds this conversation.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @returns {string}
 */
function assignerName(store, roles, sessionId) {
  const head = sessionHead(store, roles, sessionId)
  return head === null ? leadName(store, roles, sessionId) : String(head.name ?? '')
}

/**
 * The person who hands the piece over, with the portrait and direction the card
 * needs: a name alone leaves the assigner without a face next to the executor.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @returns {{ name: string, direction: string, icon: string } | null}
 */
function assignerView(store, roles, sessionId) {
  const head = sessionHead(store, roles, sessionId)
  if (head === null) return null
  return {
    name: String(head.name ?? ''),
    direction: String(head.direction ?? ''),
    icon: String(head.icon ?? ''),
    gender: String(head.gender ?? ''),
  }
}

/** Display name of the team lead or expert that holds this conversation. */
function leadName(store, roles, sessionId) {
  const current = resolveRole(store, roles, sessionId)
  if (current === null) return 'Оркестратор'
  return current.kind === 'group' ? current.group.name : current.expert.name
}

/** Portrait of that lead, when the catalog has one. */
function leadIcon(store, roles, sessionId) {
  const current = resolveRole(store, roles, sessionId)
  if (current === null) return ''
  return current.kind === 'group' ? current.group.icon : current.expert.icon
}

/**
 * Project a resolved role for the composer.
 * @param {ReturnType<typeof resolveRole>} selection
 * @param {Array<Record<string, unknown>>} [workers] live executors of the session
 * @returns {Record<string, unknown> | null}
 */
function roleSelectionView(selection, workers = []) {
  if (selection === null) return null
  if (selection.kind === 'expert') {
    /** @type {Record<string, unknown>} */
    const view = {
      kind: 'expert',
      id: selection.expert.id,
      name: selection.expert.name,
      direction: selection.expert.direction,
      icon: selection.expert.icon,
      workers,
    }
    if (selection.team !== undefined) {
      view.team = {
        id: selection.team.group.id,
        name: selection.team.group.name,
        icon: selection.team.group.icon,
        memberCount: selection.team.memberCount,
      }
    }
    return view
  }
  return {
    kind: 'group',
    id: selection.group.id,
    name: selection.group.name,
    icon: selection.group.icon,
    memberCount: selection.members.length,
    workers,
  }
}

/**
 * Session id carried by a tool execution. DSH exposes the executing agent as
 * `context.agent`, and its id is the conversation session id.
 * @param {any} context
 * @returns {string}
 */
function toolSessionId(context) {
  return typeof context?.agent?.id === 'string' ? context.agent.id : ''
}

/**
 * Switch the role of the conversation that called the tool and return its view.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @param {'expert' | 'group'} kind
 * @param {string} id
 * @param {string | null} [teamId] group the assigned expert came from.
 * @returns {Record<string, any> | null}
 */
function selectSessionRole(store, roles, sessionId, kind, id, teamId = null) {
  if (sessionId === '') return null
  roles.set(sessionId, kind, id, teamId)
  return roleSelectionView(resolveRole(store, roles, sessionId), roleWorkersView(store, roles, sessionId))
}

/**
 * The team a session already works in: the selected group itself, or the team
 * remembered with an assigned member. Kept across handoffs so the composer can
 * always show the team next to the member who is doing the work.
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @returns {string | null}
 */
function sessionTeamId(roles, sessionId) {
  if (sessionId === '') return null
  const current = roles.get(sessionId)
  if (current === null) return null
  if (current.kind === 'group') return current.id
  return typeof current.teamId === 'string' ? current.teamId : null
}

/**
 * @param {unknown} value
 * @returns {string}
 */
function requireSessionId(value) {
  const id = text(value)
  if (id === '') throw new CatalogError('session-required', 'Не указан диалог для выбранной роли.')
  if (id.length > 200) throw new CatalogError('session-invalid', 'Некорректный идентификатор диалога.')
  return id
}

/**
 * Prompt block for one session, read afresh on every assembly so a role change
 * applies to the next model step without a restart.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} sessionId
 * @param {{ subagentsAvailable?: boolean }} [options] what this agent can actually
 *   do, so the team prompt never promises parallel subagents that cannot run.
 * @returns {string}
 */
/**
 * Strip prompt scaffolding from a task line so the conversation shows plain words:
 * leading `ЗАДАЧА:`/`TASK:` labels, the project path in parentheses and markdown.
 * @param {unknown} value
 * @returns {string}
 */
function cleanTask(value) {
  const flat = String(value ?? '')
    .replace(/\r\n/gu, '\n')
    .split('\n')[0]
    .replace(/^\s*(ЗАДАЧА|TASK)\s*:\s*/iu, '')
    .replace(/\s*\((?:[A-Za-z]:\\|\/)[^)]*\)\s*/gu, ' ')
    .replace(/[*_`]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
  // The conversation shows the task, not the brief: keep its first sentence.
  const stop = flat.search(/\.\s+(?=[А-ЯЁA-Z])/u)
  const first = stop > 20 ? flat.slice(0, stop) : flat
  return (first.length > 160 ? `${first.slice(0, 157).trimEnd()}…` : first).trim()
}

/** Session ids started by this plugin's `summon`: they get the subagent prompt. */
const summonedSessions = new Set()
/** Prompt memory block prepared for one summoned child, keyed by child session id. */
const summonedMemory = new Map()
/** Delegation depth of a summoned child (a direct child of the root is level 1). */
const summonedDepths = new Map()
/** Direct caller session id of a summoned child, for upward progress notices. */
const summonedParents = new Map()
/** Expert identity of a summoned child, for upward progress notices. */
const summonedExperts = new Map()
/** Maximum delegation nesting: root → level 1 → level 2 → level 3 → level 4. */
const MAX_SUMMON_DEPTH = 4

function rolePromptForSession(store, roles, sessionId, options = {}) {
  const summoned = summonedSessions.has(sessionId)
  const memoryText = summoned ? (summonedMemory.get(sessionId) ?? '') : (typeof options.memoryText === 'string' ? options.memoryText : '')
  return buildRolePrompt(resolveRole(store, roles, sessionId), {
    ...options,
    summoned,
    memoryText,
    delegationLevel: summonedDepths.get(sessionId) ?? 0,
    maxDelegationLevel: MAX_SUMMON_DEPTH,
  })
}

/**
 * Whether this agent has a tool that can run a piece in a separate agent.
 * The profile may ship the experts plugin without any subagent tool, and a team
 * prompt that orders parallel subagents would then be a lie.
 * @param {any} agent
 * @returns {boolean}
 */
function canSpawnSubagents(agent) {
  const tools = agent?.ctx?.tools ?? agent?.ctx?.get?.('tools')
  if (tools === undefined || tools === null || typeof tools.get !== 'function') return false
  for (const name of ['spawn_teammate', 'subagent', 'subagent_fork', 'team_task_create']) {
    try {
      if (tools.get(name) !== undefined) return true
    } catch {
      // A scoped lookup can refuse; the next name is still worth trying.
    }
  }
  return false
}

/**
 * Whether the plugin itself can start a child agent through the subagent
 * service. This is the same seam the reference agency plugin uses: the Host
 * mounts `dsh-subagent` with a provider, and the plugin books the child under a
 * reserved session id before activating it.
 * @param {any} agent
 * @returns {any} the subagent service when it can start an activation.
 */
function summonRuntime(agent) {
  const service = agent?.ctx?.get?.('subagents') ?? agent?.ctx?.subagents
  if (service === undefined || service === null) return null
  return typeof service.startActivation === 'function' ? service : null
}

/**
 * Model-facing name of one summoned expert: lowercase slug plus a stable hash,
 * short enough for the subagent name budget.
 * @param {Record<string, any>} expert
 * @returns {string}
 */
function summonedName(expert) {
  const slugBody = String(expert.id ?? expert.name ?? 'expert')
    .toLowerCase()
    .replace(/^seed-/, '')
    .replace(/[^a-z0-9-]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 14)
  // Имя субагента не может начинаться с цифры: UUID и числовые id получают
  // буквенный префикс, иначе активация субагента не запускается.
  const slug = slugBody === '' ? 'expert' : (/^[a-z]/u.test(slugBody) ? slugBody : `x${slugBody}`)
  const hash = createHash('sha256').update(String(expert.id ?? expert.name)).digest('hex').slice(0, 8)
  return `${slug}-${hash}`
}

/**
 * Resolve the catalog document path: `<DSH_HOME>/experts-plgn/data.json`.
 * @returns {string}
 */
export function resolveDataFile() {
  return join(dshHome(), 'experts-plgn', 'data.json')
}

/**
 * Write one JSON response.
 * @param {import('node:http').ServerResponse} response
 * @param {number} status
 * @param {unknown} body
 */
function sendJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
  })
  response.end(payload)
}

/**
 * Read and parse one bounded JSON request body.
 * @param {import('node:http').IncomingMessage} request
 * @returns {Promise<Record<string, unknown>>}
 */
async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    const buffer = /** @type {Buffer} */ (chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new CatalogError('body-too-large', 'Слишком большой запрос.')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    return parsed !== null && typeof parsed === 'object' ? parsed : {}
  } catch {
    throw new CatalogError('bad-json', 'Некорректный JSON в запросе.')
  }
}

/**
 * Decide whether a bridge request may run.
 *
 * The exact route matches before the `/api` prefix owner, so admission is not
 * inherited: ask the connection service for the same browser-authentication
 * decision, and refuse cross-site requests first.
 *
 * @param {import('cordis').Context} ctx
 * @param {import('node:http').IncomingMessage} request
 * @param {unknown} peer
 * @returns {number | undefined} rejection status, or undefined when admitted.
 */
function rejectionOf(ctx, request, peer) {
  const headers = /** @type {Record<string, string | string[] | undefined>} */ (request.headers)
  if (headers['sec-fetch-site'] === 'cross-site') return 403
  const origin = headers.origin
  if (typeof origin === 'string' && origin !== '') {
    try {
      if (new URL(origin).host !== headers.host) return 403
    } catch {
      return 403
    }
  }
  // DSH 0.3 decides route authentication in the web server: the registration
  // below declares `auth: 'required'`, and an admitted Peer reaches the handler
  // as its third argument. The hand-rolled `ctx.connection.admit(request)` this
  // plugin used before that change received a raw IncomingMessage, whose
  // relative `url` no longer parses as a URL, so admission threw and every
  // request ended in 503 ("Требуется вход в DSH" in the panel).
  if (peer === undefined || peer === null) return 403
  return undefined
}

/**
 * Resolve the provider/model used by the description generator: the deployment
 * default first, then the first advertised model of any registered provider.
 * @param {import('cordis').Context} ctx
 * @param {any} llm
 * @returns {Promise<{ provider: string, model: string }>}
 */
async function resolveImproveRoute(ctx, llm) {
  try {
    const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    if (
      selection !== null &&
      typeof selection === 'object' &&
      typeof selection.provider === 'string' &&
      selection.provider !== '' &&
      typeof selection.model === 'string' &&
      selection.model !== ''
    ) {
      return { provider: selection.provider, model: selection.model }
    }
  } catch {
    // Fall through to the provider directory.
  }
  const providers = await Promise.resolve(llm.listProviders())
  for (const provider of Array.isArray(providers) ? providers : []) {
    const id = typeof provider?.id === 'string' ? provider.id : ''
    if (id === '') continue
    try {
      const models = await llm.listModels(id)
      const model = Array.isArray(models) ? models.find((entry) => typeof entry?.id === 'string' && entry.id !== '') : undefined
      if (model !== undefined) return { provider: id, model: model.id }
    } catch {
      // Try the next provider.
    }
  }
  throw new CatalogError(
    'no-model',
    'Не найдена модель по умолчанию. Выберите модель в настройках DSH и повторите.',
  )
}

/**
 * Turn a terminal stream reason into a user-facing message.
 * @param {any} reason
 * @returns {string}
 */
function describeFinish(reason) {
  if (reason?.kind === 'aborted') return 'Запрос к модели отменён или превысил время ожидания.'
  if (reason?.kind === 'max-tokens') {
    return 'Модель израсходовала лимит ответа и не успела написать описание. Попробуйте ещё раз.'
  }
  const message = typeof reason?.failure?.message === 'string' ? reason.failure.message : ''
  const code = typeof reason?.failure?.code === 'string' ? reason.failure.code : ''
  const status = typeof reason?.failure?.status === 'number' ? ` (HTTP ${reason.failure.status})` : ''
  if (message !== '') return `Модель вернула ошибку${code === '' ? '' : ` ${code}`}: ${message}`
  return `Модель завершила ответ с ошибкой (${String(reason?.kind ?? 'unknown')}${code === '' ? '' : `, ${code}`}${status}).`
}

/**
 * Generate or improve one expert description with the configured model.
 * @param {import('cordis').Context} ctx
 * @param {{ name?: unknown, direction?: unknown, description?: unknown }} payload
 * @returns {Promise<{ text: string, provider: string, model: string }>}
 */
async function improveDescription(ctx, payload) {
  const name = text(payload?.name)
  const direction = text(payload?.direction)
  const description = text(payload?.description)
  if (name === '') throw new CatalogError('name-required', 'Сначала укажите имя эксперта.')
  if (direction === '') throw new CatalogError('direction-required', 'Сначала укажите направление эксперта.')
  const llm = ctx.get('llm')
  if (llm === undefined || llm === null || typeof llm.stream !== 'function') {
    throw new CatalogError('llm-unavailable', 'Сервис моделей недоступен в этом профиле DSH.')
  }
  const route = await resolveImproveRoute(ctx, llm)
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort() }, IMPROVE_TIMEOUT_MS)
  let output = ''
  /** @type {any} */
  let terminalFailure
  try {
    const stream = llm.stream({
      provider: route.provider,
      model: route.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: buildImprovePrompt({ name, direction, description }) }] }],
      maxTokens: 12000,
      temperature: 0.6,
      signal: controller.signal,
    })
    for await (const chunk of stream) {
      if (chunk?.type === 'text-delta' && typeof chunk.text === 'string') output += chunk.text
      else if (chunk?.type === 'finish' && chunk.reason?.kind !== 'stop') terminalFailure = chunk.reason
    }
  } catch (error) {
    if (controller.signal.aborted) {
      throw new CatalogError('timeout', 'Модель не ответила за 180 секунд. Попробуйте ещё раз.')
    }
    const detail = error instanceof Error ? error.message : String(error)
    throw new CatalogError('model-failed', `Не удалось получить ответ модели: ${detail}`)
  } finally {
    clearTimeout(timer)
  }
  // A reasoning model can hit the output cap after producing an acceptable
  // description; keep that text. Any other terminal failure is reported.
  if (terminalFailure !== undefined && !(terminalFailure.kind === 'max-tokens' && output.trim() !== '')) {
    throw new CatalogError('model-failed', describeFinish(terminalFailure))
  }
  const generated = sanitizeModelText(output)
  if (generated === '') throw new CatalogError('empty-result', 'Модель вернула пустой ответ. Попробуйте ещё раз.')
  return { text: generated, provider: route.provider, model: route.model }
}

/**
 * Cursor-readable summary of one expert for the agent tool.
 * @param {import('./store.js').Expert} expert
 * @param {import('./store.js').Group[]} groups
 * @returns {Record<string, unknown>}
 */
function expertView(expert, groups) {
  return {
    id: expert.id,
    name: expert.name,
    direction: expert.direction,
    icon: expert.icon,
    gender: expert.gender ?? '',
    description: expert.description,
    enabled: expert.enabled !== false,
    updatedAt: expert.updatedAt,
    groups: groups.filter((group) => group.expertIds.includes(expert.id)).map((group) => group.name),
  }
}

/**
 * Tool error returned when a team piece or a summon tries to start before the
 * team lead has opened the current turn. Kept short and actionable so the model
 * immediately repeats the call with `lead: true`.
 * @returns {string}
 */
function leadFirstError() {
  return JSON.stringify({
    ok: false,
    error: {
      code: 'lead-first',
      message: 'В команде первым стартует руководитель. Сначала вызовите `experts` с action "work", lead: true и коротким note (без id и agent), затем распределяйте задачи участникам.',
    },
  })
}

/**
 * Extract bounded plain text from a message or content-block array.
 * @param {unknown} value
 * @param {number} [limit]
 * @returns {string}
 */
function contentAsText(value, limit = 1600) {
  const content = value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value.content ?? value.blocks ?? value)
    : value
  let body = ''
  if (typeof content === 'string') body = content
  else if (Array.isArray(content)) {
    body = content
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('\n')
  }
  const flat = body.trim()
  return flat.length > limit ? `${flat.slice(0, limit - 1).trimEnd()}…` : flat
}

/**
 * Send one progress message from a live agent to an ancestor in its subagent
 * tree. Delivery failures are swallowed: a notice must never break the work.
 * @param {any} runtime subagents service
 * @param {any} sender live Agent of the reporter
 * @param {string} targetId ancestor session id
 * @param {string} text
 * @param {AbortSignal} [signal]
 * @returns {Promise<boolean>}
 */
async function sendProgressMessage(runtime, sender, targetId, text, signal) {
  if (runtime === null || runtime === undefined || typeof runtime.sendMessage !== 'function') return false
  if (sender === undefined || sender === null || typeof targetId !== 'string' || targetId === '' || text.trim() === '') return false
  try {
    await runtime.sendMessage(sender, targetId, [{ type: 'text', text }], { signal: signal ?? new AbortController().signal })
    return true
  } catch {
    return false
  }
}

/**
 * Build the `experts` agent tool definition.
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @returns {any}
 */
export function makeExpertsTool(store, roles, memory, hooks = {}) {
  return {
    name: 'experts',
    description:
      'Read and curate the user\'s expert catalog shown in the DSH «Эксперты» panel and the role picker in the conversation window. Use `delegate` when a task falls outside the selected role: it returns a coordinator (architect or product manager) and a narrow specialist with their full role briefs, and switches the conversation role to the chosen specialist. If no suitable specialist exists, `delegate` returns `needsConfirmation` with a proposal; ask the user, then create the expert and assign it. Use `assign` to switch the conversation role explicitly. Also use the tool to pick specialists, inspect teams, or add/update/remove experts and groups the user asks for. Who works: for a selected team, make `work` with `lead: true` (no `id`, no `agent`) the first tool call of EVERY user task — including every new task after a previous task has finished — before `run_code`, `pwsh`, `read` or any other tool; the team lead must open the turn, then distribute pieces with `summon`/`work`. For an individual expert make `work` with the expert id (no `agent`) the first tool call of every turn. EVERY expert — a direct role as well as a summoned team member — may bring in colleagues from their teams or external catalog experts with `summon` (find external ids with action `list` and a `query`) when the piece is outside their expertise, too large for one role, or benefits from parallel speed; pass the shared context in `task` and each helper\'s own piece in `assignments` keyed by expert id; helpers report to their caller, progress notices travel up the chain at start and completion, and nesting is capped at four levels. While working, publish the intermediate result through `work` with `artifact` in the shape «Статус: в работе / Сделано: ... / Дальше: ... / Артефакт: ...» (a compact wireframe sketch, drawing/palette, diffstat, test summary, mini schema or table, up to 600 characters). Close the piece with `done: true` and a final `artifact` in the shape «Статус: выполнено|частично|не удалось / Сделано: ... / Результат: ... / Проверено: ... / Осталось: ...».',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'list',
            'get',
            'delegate',
            'assign',
            'work',
            'summon',
            'create_expert',
            'update_expert',
            'delete_expert',
            'create_group',
            'update_group',
            'delete_group',
            'remember',
            'recall',
            'forget',
          ],
          description: 'Operation to run. Use `work` to say who is doing the work right now: the expert id plus, for a subagent, its name; `done: true` retires that report.',
        },
        id: { type: 'string', description: 'Expert or group id for get/update/delete; for work: the expert doing the work.' },
        ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'For summon: expert ids or names to start as subagents, one per piece; they run in parallel.',
        },
        task: { type: 'string', description: 'For delegate: a short description of the out-of-scope task. For summon: the shared goal, context and expected result for the group of pieces; put each expert\'s own piece into assignments. Write task, assignments, note and artifact in Russian unless the user explicitly asked for another language; English tool docs do not change that.' },
        assignments: {
          type: 'object',
          description: 'For summon: per-expert work assignments keyed by the exact expert id from ids. Each value says what this expert owns and what to return in Russian; task stays the shared goal. Example: {"seed-system-analyst":"Собрать требования и вернуть список","seed-qa-manual":"Проверить сценарии и вернуть отчёт"}.',
        },
        from: { type: 'string', description: 'For delegate: optional current expert id or name, so the router does not hand the task back to the same role.' },
        coordinator: { type: 'string', description: 'For delegate: optional explicit coordinator id or name (architect, product manager, team lead).' },
        specialist: { type: 'string', description: 'For delegate: optional explicit specialist id or name.' },
        team: { type: 'string', description: 'For delegate: optional group id or name to bring in a whole team instead of a coordinator/specialist pair.' },
        kind: { type: 'string', enum: ['expert', 'group'], description: 'For assign: role kind; inferred from the id when omitted.' },
        name: { type: 'string', description: 'Expert or group name (max 80 characters).' },
        direction: { type: 'string', description: 'Expert direction (max 60 characters), for example «1С» or «Аналитика».' },
        gender: { type: 'string', enum: ['male', 'female'], description: 'Portrait gender for an expert. Required for a new expert in the UI; the icon is kept within the matching portrait set.' },
        icon: { type: 'string', description: 'Face or group icon id from the shipped set (face-1…face-36, group-1…group-48). Omit to keep the current icon or pick a stable default.' },
        description: { type: 'string', description: 'Expert or group role brief in Russian (max 12000 characters).' },
        checkpoint: { type: 'string', description: 'Optional custom intermediate-result instruction for this expert or team (up to 400 characters); empty or omitted means the built-in specialty default.' },
        expertIds: {
          type: 'array',
          items: { type: 'string' },
          description: 'Group member ids. Omit on update to keep the current members.',
        },
        enabled: {
          type: 'boolean',
          description: 'Whether the composer role picker offers this expert or group.',
        },
        query: { type: 'string', description: 'Case-insensitive filter over names, directions and descriptions, for list.' },
        text: { type: 'string', description: 'For remember: one or two sentences of reusable knowledge about this project or how the role works (max 600 characters). Never secrets, never a retelling of the dialog.' },
        noteKind: { type: 'string', enum: ['fact', 'decision', 'lesson', 'preference'], description: 'For remember: kind of the note. Default is fact.' },
        scope: { type: 'string', enum: ['project', 'global'], description: 'For remember/recall: project (default, current working directory only) or global (every project).' },
        pinned: { type: 'boolean', description: 'For remember: keep this note always in the role prompt.' },
        noteId: { type: 'string', description: 'For forget: id of the memory entry to remove.' },
        includeLog: { type: 'boolean', description: 'For recall: include the automatic participation log (dates, session ids, task fragments).' },
        limit: { type: 'number', description: 'For recall: maximum number of entries (default 20).' },
        agent: {
          type: 'string',
          description: 'For work: name or id of the subagent that does the piece. Omit when the expert works in this conversation itself.',
        },
        note: { type: 'string', description: 'For work: one short line in Russian about the specific piece this expert is doing (max 160 characters). For summon use assignments for each expert\'s piece.' },
        artifact: { type: 'string', description: 'For work: compact card, up to 600 characters. While in progress: «Статус: в работе / Сделано: ... / Дальше: ... / Артефакт: ...». For done: true: «Статус: выполнено | частично | не удалось / Сделано: ... / Результат: ... / Проверено: ... / Осталось: ...». Shown in the conversation card so the user sees progress and the final result of each piece.' },
        done: { type: 'boolean', description: 'For work: retire the report (of one subagent when `agent` is given, otherwise of the conversation itself).' },
        lead: { type: 'boolean', description: 'For work: report the team lead itself (the orchestrator), with no catalog expert id.' },
      },
      required: ['action'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'string' },
      render(_args, value) {
        return [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }]
      },
    },
    /**
     * @param {Record<string, any>} args
     * @returns {Promise<string>}
     */
    async execute(args, context) {
      const action = text(args?.action)
      try {
        const state = () => store.state()
        if (action === 'remember' || action === 'recall' || action === 'forget') {
          if (memory === null || memory === undefined) {
            return JSON.stringify({ ok: false, error: { code: 'memory-unavailable', message: 'Хранилище памяти недоступно.' } })
          }
          const sessionId = toolSessionId(context)
          const data = store.state()
          const explicitKind = text(args?.kind)
          const reference = text(args?.id)
          let targetKind = ''
          let target
          if (explicitKind === 'expert' || explicitKind === 'group') {
            target = explicitKind === 'expert'
              ? data.experts.find((entry) => entry.id === reference)
              : data.groups.find((entry) => entry.id === reference)
            if (target !== undefined) targetKind = explicitKind
          } else {
            target = data.experts.find((entry) => entry.id === reference)
            if (target !== undefined) targetKind = 'expert'
            else {
              target = data.groups.find((entry) => entry.id === reference)
              if (target !== undefined) targetKind = 'group'
            }
          }
          if (target === undefined || targetKind === '') {
            return JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Эксперт или команда не найдены.' } })
          }
          if (data.memoryEnabled === false) {
            return JSON.stringify({ ok: false, error: { code: 'memory-disabled', message: 'Память экспертов выключена в настройках плагина.' } })
          }
          const project = typeof hooks.projectOf === 'function' ? hooks.projectOf(sessionId) : ''
          const view = { kind: targetKind, id: target.id, name: target.name }
          if (action === 'remember') {
            const saved = memory.remember(targetKind, target.id, {
              text: args?.text,
              kind: args?.noteKind,
              scope: args?.scope,
              pinned: args?.pinned === true,
              project,
              sourceSessionId: sessionId,
              sourceAgent: text(args?.agent),
            })
            if (typeof hooks.onRemember === 'function') hooks.onRemember(sessionId, targetKind, target.id)
            return JSON.stringify({ ok: true, target: view, entry: saved.entry, deduplicated: saved.deduplicated })
          }
          if (action === 'recall') {
            const entries = memory.recall(targetKind, target.id, {
              query: args?.query,
              scope: args?.scope,
              includeLog: args?.includeLog === true,
              limit: args?.limit,
            })
            return JSON.stringify({ ok: true, target: view, entries })
          }
          const removed = memory.forget(targetKind, target.id, args?.noteId)
          return JSON.stringify({ ok: true, target: view, removed })
        }
        if (action === 'list') {
          const query = text(args?.query).toLocaleLowerCase('ru')
          const data = store.state()
          const match = (value) => query === '' || value.toLocaleLowerCase('ru').includes(query)
          const experts = data.experts
            .filter((expert) => match(expert.name) || match(expert.direction) || match(expert.description))
            .map((expert) => ({
              id: expert.id,
              name: expert.name,
              direction: expert.direction,
              description: expert.description.length > 220 ? `${expert.description.slice(0, 219)}…` : expert.description,
              enabled: expert.enabled !== false,
              groups: data.groups.filter((group) => group.expertIds.includes(expert.id)).map((group) => group.name),
            }))
          const groups = data.groups
            .filter((group) => match(group.name) || match(group.description))
            .map((group) => ({
              id: group.id,
              name: group.name,
              description: group.description,
              enabled: group.enabled !== false,
              memberCount: group.expertIds.length,
              members: group.expertIds
                .map((expertId) => data.experts.find((expert) => expert.id === expertId)?.name)
                .filter((entry) => typeof entry === 'string'),
            }))
          return JSON.stringify({ ok: true, experts, groups, totalExperts: data.experts.length, totalGroups: data.groups.length })
        }
        if (action === 'get') {
          const id = text(args?.id)
          const data = store.state()
          const expert = data.experts.find((entry) => entry.id === id)
          if (expert !== undefined) return JSON.stringify({ ok: true, expert: expertView(expert, data.groups) })
          const group = data.groups.find((entry) => entry.id === id)
          if (group !== undefined) {
            return JSON.stringify({
              ok: true,
              group: {
                ...group,
                members: group.expertIds
                  .map((expertId) => data.experts.find((entry) => entry.id === expertId))
                  .filter(Boolean)
                  .map((entry) => ({ id: entry.id, name: entry.name, direction: entry.direction, icon: entry.icon })),
              },
            })
          }
          return JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Эксперт или группа с таким id не найдены.' } })
        }
        if (action === 'delegate') {
          const task = text(args?.task)
          if (task === '') {
            return JSON.stringify({ ok: false, error: { code: 'task-required', message: 'Опишите задачу для передачи специалисту.' } })
          }
          try {
            const data = store.state()
            const handoff = routeDelegation({
              task,
              experts: data.experts,
              groups: data.groups,
              fromId: text(args?.from),
              coordinator: text(args?.coordinator),
              specialist: text(args?.specialist),
              team: text(args?.team),
            })
            const sessionId = toolSessionId(context)
            const teamId = sessionTeamId(roles, sessionId)
            const previous = resolveRole(store, roles, sessionId)
            const actor = previous?.kind === 'expert'
              ? previous.expert
              : (previous?.kind === 'group' ? sessionHead(store, roles, sessionId) : undefined)
            if (handoff.kind === 'proposal' && handoff.proposal && typeof hooks.addSuggestion === 'function') {
              hooks.addSuggestion({
                kind: 'expert',
                name: handoff.proposal.name,
                direction: handoff.proposal.direction,
                role: handoff.proposal.role,
                gender: handoff.proposal.gender,
                icon: handoff.proposal.icon,
                reason: handoff.proposal.reason,
                task,
                source: 'delegate',
              })
            }
            let selection = null
            if (handoff.kind === 'expert' && handoff.specialist !== undefined) {
              selection = selectSessionRole(store, roles, sessionId, 'expert', handoff.specialist.id, teamId)
              if (actor !== undefined && actor !== null && typeof hooks.recordCollaboration === 'function') {
                hooks.recordCollaboration({
                  fromId: actor.id,
                  fromName: actor.name,
                  toId: handoff.specialist.id,
                  toName: handoff.specialist.name,
                  kind: 'delegate',
                  teamId: teamId ?? '',
                })
              }
            } else if (handoff.kind === 'group' && handoff.team !== undefined) {
              selection = selectSessionRole(store, roles, sessionId, 'group', handoff.team.id, null)
            }
            return JSON.stringify({ ok: true, ...handoff, selection, autoSelected: selection !== null })
          } catch (error) {
            const code = error instanceof Error ? error.message : 'delegation-failed'
            return JSON.stringify({
              ok: false,
              error: {
                code,
                message: code === 'coordinator-not-found'
                  ? 'Не удалось подобрать координатора. Укажите его явно.'
                  : code === 'specialist-not-found'
                    ? 'Не удалось подобрать узкого специалиста. Укажите его явно.'
                    : code === 'team-not-found'
                      ? 'Команда не найдена. Укажите её id или название.'
                      : 'Не удалось собрать пакет передачи задачи.',
              },
            })
          }
        }
        if (action === 'assign') {
          const reference = text(args?.id)
          if (reference === '') {
            return JSON.stringify({ ok: false, error: { code: 'id-required', message: 'Укажите эксперта или команду.' } })
          }
          const data = store.state()
          const kindArg = text(args?.kind)
          const needle = reference.toLocaleLowerCase('ru')
          const expert = kindArg === 'group'
            ? undefined
            : data.experts.find((entry) => entry.id === reference)
              ?? data.experts.find((entry) => entry.name.toLocaleLowerCase('ru') === needle)
              ?? data.experts.find((entry) => entry.name.toLocaleLowerCase('ru').includes(needle))
          const group = expert !== undefined || kindArg === 'expert'
            ? undefined
            : data.groups.find((entry) => entry.id === reference)
              ?? data.groups.find((entry) => entry.name.toLocaleLowerCase('ru') === needle)
              ?? data.groups.find((entry) => entry.name.toLocaleLowerCase('ru').includes(needle))
          const target = expert ?? group
          if (target === undefined) {
            return JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Эксперт или команда не найдены.' } })
          }
          if (target.enabled === false) {
            return JSON.stringify({ ok: false, error: { code: 'not-selectable', message: 'Эта роль отключена.' } })
          }
          const sessionId = toolSessionId(context)
          if (sessionId === '') {
            return JSON.stringify({ ok: false, error: { code: 'no-session', message: 'Не удалось определить текущий диалог.' } })
          }
          const assignmentKind = expert === undefined ? 'group' : 'expert'
          const selection = selectSessionRole(
            store,
            roles,
            sessionId,
            assignmentKind,
            target.id,
            assignmentKind === 'expert' ? sessionTeamId(roles, sessionId) : null,
          )
          return JSON.stringify({ ok: true, action: 'assign', selection })
        }
        if (action === 'work') {
          const sessionId = toolSessionId(context)
          if (sessionId === '') {
            return JSON.stringify({ ok: false, error: { code: 'no-session', message: 'Не удалось определить текущий диалог.' } })
          }
          const agentRef = text(args?.agent)
          const existing = roles.workers(sessionId)
          const reply = (extra) => {
            const workers = roleWorkersView(store, roles, sessionId)
            const selection = roleSelectionView(resolveRole(store, roles, sessionId), workers)
            const assigner = assignerView(store, roles, sessionId)
            return JSON.stringify({ ok: true, ...extra, assigner, workers, selection })
          }
          // A summoned expert publishes its intermediate result upward: the
          // artifact lands on the worker row of its caller's session, where the
          // live executor plate shows it immediately.
          const checkpointInput = cleanArtifact(args?.artifact)
          if (args?.done !== true && agentRef === '' && summonedSessions.has(sessionId) && checkpointInput !== '') {
            const parentId = summonedParents.get(sessionId)
            if (parentId !== undefined) {
              const parentWorkers = roles.workers(parentId)
              let changed = false
              const updated = parentWorkers.map((worker) => {
                if (worker.agentId !== sessionId) return worker
                changed = true
                return { ...worker, artifact: checkpointInput }
              })
              if (changed) roles.setWorkers(parentId, updated)
            }
            return JSON.stringify({ ok: true, action: 'work', checkpoint: true, artifact: checkpointInput })
          }
          if (args?.done === true) {
            const isDone = (worker) => agentRef === ''
              ? worker.agentId === undefined && worker.agentName === undefined
              : (worker.agentName === agentRef || worker.agentId === agentRef)
            const finalArtifact = cleanArtifact(args?.artifact)
            const finalNote = text(args?.note).slice(0, 160)
            const finished = existing.filter(isDone).map((worker) => {
              /** @type {import('./roles.js').RoleWorker} */
              const entry = { ...worker }
              if (finalArtifact !== '') entry.artifact = finalArtifact
              if (finalNote !== '') entry.note = finalNote
              return entry
            })
            const kept = existing.filter((worker) => !isDone(worker))
            const retired = finished.length
            roles.setWorkers(sessionId, kept)
            const catalog = state()
            // Name the finished experts in the conversation: the tool card shows
            // who completed a piece, both for the lead and for the user.
            const retiredWorkers = finished.map((worker) => {
              /** @type {Record<string, unknown>} */
              let row
              if (worker.lead === true) {
                const head = sessionHead(store, roles, sessionId)
                row = head === null
                  ? { id: 'lead', lead: true, name: leadName(store, roles, sessionId), icon: leadIcon(store, roles, sessionId), gender: '' }
                  : { id: 'lead', lead: true, name: head.name, direction: head.direction, icon: head.icon, gender: head.gender ?? '' }
              } else {
                const expert = catalog.experts.find((entry) => entry.id === worker.expertId)
                row = {
                  id: worker.expertId,
                  name: expert === undefined ? worker.expertId : expert.name,
                  direction: expert === undefined ? '' : expert.direction,
                  icon: expert === undefined ? '' : expert.icon,
                  gender: expert === undefined ? '' : (expert.gender ?? ''),
                }
              }
              if (worker.agentName !== undefined) row.agentName = worker.agentName
              if (worker.note !== undefined) row.note = worker.note
              if (worker.artifact !== undefined) row.artifact = worker.artifact
              if (worker.assignedBy !== undefined) row.assignedBy = worker.assignedBy
              return row
            })
            return reply({ retired, retiredWorkers, action: 'work' })
          }
          const reference = text(args?.id)
          const leadMode = args?.lead === true || reference === 'lead' || reference === 'оркестратор'
          if (!leadMode && typeof hooks.leadRequired === 'function' && hooks.leadRequired(sessionId)) {
            return leadFirstError()
          }
          if (reference === '' && !leadMode) {
            return JSON.stringify({ ok: false, error: { code: 'id-required', message: 'Укажите эксперта, который делает работу.' } })
          }
          if (leadMode) {
            // The orchestrator reports itself: the conversation names the lead,
            // not a catalog member, and the record lives under the same slot.
            const current = resolveRole(store, roles, sessionId)
            if (current === null) {
              return JSON.stringify({ ok: false, error: { code: 'no-role', message: 'Сначала выберите команду или эксперта для этого диалога.' } })
            }
            const previousLead = existing.find((worker) => worker.lead === true)
            const note = cleanTask(text(args?.note)).slice(0, 240) || previousLead?.note || ''
            const artifact = cleanArtifact(args?.artifact) || previousLead?.artifact || ''
            /** @type {import('./roles.js').RoleWorker} */
            const entry = { lead: true, since: new Date().toISOString() }
            if (note !== '') entry.note = note
            if (artifact !== '') entry.artifact = artifact
            const kept = existing.filter((worker) => worker.lead !== true)
            kept.unshift(entry)
            roles.setWorkers(sessionId, kept)
            if (typeof hooks.leadStarted === 'function') hooks.leadStarted(sessionId)
            const reportedWorkers = roleWorkersView(store, roles, sessionId).filter((worker) => worker.lead === true)
            return reply({ action: 'work', reportedWorkers })
          }
          const data = state()
          const needle = reference.toLocaleLowerCase('ru')
          const expert = data.experts.find((entry) => entry.id === reference)
            ?? data.experts.find((entry) => entry.name.toLocaleLowerCase('ru') === needle)
            ?? data.experts.find((entry) => entry.name.toLocaleLowerCase('ru').includes(needle))
          if (expert === undefined) {
            return JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Эксперт не найден.' } })
          }
          if (expert.enabled === false) {
            return JSON.stringify({ ok: false, error: { code: 'not-selectable', message: 'Этот эксперт отключён.' } })
          }
          let agentId
          let warning
          if (agentRef !== '') {
            const subagents = ctx.get('subagents')
            if (subagents === undefined || subagents === null || typeof subagents.resolveName !== 'function') {
              return JSON.stringify({ ok: false, error: { code: 'no-subagents', message: 'Субагенты в этом профиле недоступны; вызывайте work без agent.' } })
            }
            try {
              const signal = context?.signal ?? new AbortController().signal
              agentId = await subagents.resolveName(context?.agent, agentRef, signal)
            } catch {
              agentId = undefined
            }
            if (typeof agentId === 'string' && agentId !== '') {
              // The subagent receives the expert's brief through its own session role.
              roles.set(agentId, 'expert', expert.id, sessionTeamId(roles, sessionId))
            } else {
              // Not resolvable by name yet: keep the report so the user still sees
              // who takes the piece, and tell the caller to re-check the name.
              warning = 'agent-not-resolved'
            }
          }
          const slot = typeof agentId === 'string' && agentId !== '' ? agentId : (agentRef === '' ? '' : `name:${agentRef}`)
          const previous = existing.find((worker) => {
            const workerSlot = typeof worker.agentId === 'string' && worker.agentId !== ''
              ? worker.agentId
              : (worker.agentName === undefined ? '' : `name:${worker.agentName}`)
            return workerSlot === slot
          })
          const note = text(args?.note).slice(0, 160) || previous?.note || ''
          const artifact = cleanArtifact(args?.artifact) || previous?.artifact || ''
          /** @type {import('./roles.js').RoleWorker} */
          const entry = { expertId: expert.id, since: new Date().toISOString() }
          if (agentRef !== '') {
            entry.agentName = agentRef
            entry.assignedBy = assignerName(store, roles, sessionId)
          }
          if (typeof agentId === 'string' && agentId !== '') entry.agentId = agentId
          if (note !== '') entry.note = note
          if (artifact !== '') entry.artifact = artifact
          const next = existing.filter((worker) => {
            const workerSlot = typeof worker.agentId === 'string' && worker.agentId !== ''
              ? worker.agentId
              : (worker.agentName === undefined ? '' : `name:${worker.agentName}`)
            return workerSlot !== slot
          })
          next.push(entry)
          roles.setWorkers(sessionId, next)
          try {
            if (memory !== null && memory !== undefined && data.memoryEnabled !== false) {
              const project = typeof hooks.projectOf === 'function' ? hooks.projectOf(sessionId) : ''
              memory.logParticipation('expert', expert.id, {
                sessionId: typeof agentId === 'string' && agentId !== '' ? agentId : sessionId,
                task: note,
                mode: agentRef === '' ? 'inline' : 'subagent',
                project,
              })
            }
          } catch {
            // The participation log must never break a work report.
          }
          const reportedWorkers = roleWorkersView(store, roles, sessionId).filter((worker) => {
            if (worker.lead === true) return false
            if (agentRef === '') {
              return worker.id === expert.id
                && (typeof worker.agentId !== 'string' || worker.agentId === '')
                && (typeof worker.agentName !== 'string' || worker.agentName === '')
            }
            if (typeof agentId === 'string' && agentId !== '') return worker.agentId === agentId
            return worker.agentName === agentRef
          })
          return reply({ action: 'work', warning, reportedWorkers })
        }
        if (action === 'summon') {
          const sessionId = toolSessionId(context)
          if (sessionId === '') {
            return JSON.stringify({ ok: false, error: { code: 'no-session', message: 'Не удалось определить текущий диалог.' } })
          }
          if (typeof hooks.leadRequired === 'function' && hooks.leadRequired(sessionId)) {
            return leadFirstError()
          }
          const callerDepth = summonedDepths.get(sessionId) ?? 0
          if (callerDepth >= MAX_SUMMON_DEPTH) {
            return JSON.stringify({
              ok: false,
              error: {
                code: 'delegation-depth',
                message: `Достигнут предел вложенности делегирования (${MAX_SUMMON_DEPTH} уровня). Завершите свою часть сами и опишите пробелы в отчёте.`,
              },
            })
          }
          const task = text(args?.task)
          if (task === '') {
            return JSON.stringify({ ok: false, error: { code: 'task-required', message: 'Опишите куски работы для запускаемых экспертов.' } })
          }
          const ids = Array.isArray(args?.ids) ? args.ids.map((value) => text(value)).filter((value) => value !== '') : []
          if (ids.length === 0) {
            return JSON.stringify({ ok: false, error: { code: 'ids-required', message: 'Укажите хотя бы одного эксперта в ids.' } })
          }
          const runtime = summonRuntime(context?.agent)
          if (runtime === null) {
            return JSON.stringify({ ok: false, error: { code: 'no-subagents', message: 'Сервис субагентов не умеет запускать активации в этом профиле.' } })
          }
          const providerName = text(args?.provider) || 'spawn'
          if (typeof runtime.getProvider === 'function' && runtime.getProvider(providerName) === undefined) {
            return JSON.stringify({ ok: false, error: { code: 'provider-missing', message: `Провайдер субагентов «${providerName}» не зарегистрирован.` } })
          }
          const data = state()
          const teamId = sessionTeamId(roles, sessionId)
          const existing = roles.workers(sessionId)
          const callerSelection = resolveRole(store, roles, sessionId)
          const callerActor = callerSelection?.kind === 'expert'
            ? callerSelection.expert
            : (callerSelection?.kind === 'group' ? sessionHead(store, roles, sessionId) : undefined)
          const callerTeamName = callerSelection?.kind === 'group' ? callerSelection.group.name : ''
          const signal = context?.signal ?? new AbortController().signal
          const started = []
          const failed = []
          const launches = []
          const takenNames = new Set()
          try {
            const root = typeof runtime.rootOf === 'function' ? runtime.rootOf(context?.agent) : undefined
            const rootId = typeof root?.id === 'string' ? root.id : ''
            if (rootId !== '' && typeof runtime.listDescendants === 'function') {
              const descendants = await runtime.listDescendants(rootId, signal)
              for (const entry of descendants) {
                const leaf = String(entry?.path ?? '').split('/').at(-1)
                if (typeof leaf === 'string' && leaf !== '') takenNames.add(leaf)
              }
            }
          } catch {
            // Without the catalog we still try: a collision reports as a failed piece.
          }
          const assignments = args?.assignments !== null && typeof args?.assignments === 'object' ? args.assignments : null
          for (const [pieceIndex, reference] of ids.entries()) {
            const needle = reference.toLocaleLowerCase('ru')
            const expert = data.experts.find((entry) => entry.id === reference)
              ?? data.experts.find((entry) => entry.name.toLocaleLowerCase('ru') === needle)
              ?? data.experts.find((entry) => entry.name.toLocaleLowerCase('ru').includes(needle))
            if (expert === undefined || expert.enabled === false) {
              failed.push({ id: reference, message: 'эксперт не найден или отключён' })
              continue
            }
            const assigned = Array.isArray(assignments)
              ? assignments[pieceIndex]
              : (assignments === null ? undefined : (assignments[expert.id] ?? assignments[reference] ?? assignments[expert.name]))
            const assignment = text(assigned)
            const piece = assignment === '' ? task : assignment
            // Book the child identity before the activation: the role section of
            // this plugin resolves the member brief by child session id.
            const childId = randomUUID()
            // Names are unique per tree: a second summon of the same expert gets a
            // numbered name instead of colliding with the live child.
            const base = summonedName(expert)
            let agentName = base
            for (let index = 2; takenNames.has(agentName) && index < 50; index += 1) agentName = `${base}-${index}`
            takenNames.add(agentName)
            roles.set(childId, 'expert', expert.id, teamId)
            summonedSessions.add(childId)
            summonedDepths.set(childId, callerDepth + 1)
            summonedParents.set(childId, sessionId)
            summonedExperts.set(childId, { id: expert.id, name: expert.name, direction: expert.direction })
            try {
              if (memory !== null && memory !== undefined && data.memoryEnabled !== false) {
                const parentProject = typeof hooks.projectOf === 'function' ? hooks.projectOf(sessionId) : ''
                const block = memory.renderBlock({
                  targetKind: 'expert',
                  targetId: expert.id,
                  label: expert.name,
                  project: parentProject,
                  taskText: task,
                })
                if (block !== '') summonedMemory.set(childId, block)
              }
            } catch {
              summonedMemory.delete(childId)
            }
            const promptText = [
              `Ты — ${expert.name}. Твоя роль, границы и права заданы в системном промпте; работай строго в них.`,
              assignment === ''
                ? task
                : `Общий контекст и цель:\n${task}\n\nТвоя часть работы:\n${assignment}`,
              REPORT_FORMAT_REMINDER,
              'Если для твоей части нужна помощь другой специализации, коллега из команды или внешний эксперт, ты можешь привлечь их через инструмент experts действием summon в пределах лимита вложенности; не выдумывай ids.',
            ].join('\n\n')
            launches.push((async () => {
              try {
                await runtime.startActivation({
                  provider: providerName,
                  label: String(expert.name).slice(0, 180),
                  name: agentName,
                  childId,
                  parent: context?.agent,
                  prompt: [{ type: 'text', text: promptText }],
                  signal,
                  delivery: 'parent',
                  maxDepth: MAX_SUMMON_DEPTH,
                })
                started.push({
                  id: expert.id,
                  name: expert.name,
                  direction: expert.direction,
                  icon: expert.icon,
                  gender: expert.gender ?? '',
                  agentName,
                  childId,
                  note: cleanTask(piece).slice(0, 240),
                  assignedBy: assignerName(store, roles, sessionId),
                })
                if (callerActor !== undefined && callerActor !== null && typeof hooks.recordCollaboration === 'function') {
                  hooks.recordCollaboration({
                    fromId: callerActor.id,
                    fromName: callerActor.name,
                    toId: expert.id,
                    toName: expert.name,
                    kind: 'summon',
                    teamId: teamId ?? '',
                    teamName: callerTeamName,
                  })
                }
                try {
                  if (memory !== null && memory !== undefined && data.memoryEnabled !== false) {
                    const parentProject = typeof hooks.projectOf === 'function' ? hooks.projectOf(sessionId) : ''
                    memory.logParticipation('expert', expert.id, {
                      sessionId: childId,
                      task: piece,
                      mode: 'subagent',
                      project: parentProject,
                    })
                  }
                } catch {
                  // The participation log must never break a summon.
                }
              } catch (error) {
                roles.clear(childId)
                summonedMemory.delete(childId)
                summonedSessions.delete(childId)
                summonedDepths.delete(childId)
                summonedParents.delete(childId)
                summonedExperts.delete(childId)
                failed.push({ id: expert.id, message: error instanceof Error ? error.message : String(error) })
              }
            })())
          }
          await Promise.all(launches)
          if (started.length > 0) {
            const slotOf = (worker) => (typeof worker.agentId === 'string' && worker.agentId !== '')
              ? worker.agentId
              : (worker.agentName === undefined ? '' : `name:${worker.agentName}`)
            const next = existing.filter((worker) => !started.some((entry) => slotOf(worker) === entry.childId))
            for (const entry of started) {
              /** @type {import('./roles.js').RoleWorker} */
              const worker = {
                expertId: entry.id,
                since: new Date().toISOString(),
                agentId: entry.childId,
                agentName: entry.agentName,
                assignedBy: entry.assignedBy,
              }
              if (entry.note !== '') worker.note = entry.note
              next.push(worker)
            }
            roles.setWorkers(sessionId, next)
          }
          // A summoned expert reports its own helpers upward at the start of
          // their work: the caller above sees who was invited and for what.
          const callerParent = summonedParents.get(sessionId)
          if (started.length > 0 && callerParent !== undefined) {
            try {
              const callerHead = sessionHead(store, roles, sessionId)
              const callerName = callerHead === null ? 'Исполнитель' : callerHead.name
              const callerGender = callerHead === null ? '' : String(callerHead.gender ?? '')
              const helpers = started
                .map((entry) => `${entry.name}${entry.direction === '' ? '' : ` (${entry.direction})`}`)
                .join('; ')
              const notice = callerGender === 'female'
                ? `[dsh-experts-plgn] ${callerName} привлекла помощников при начале работы: ${helpers}. Задача: ${cleanTask(task) || 'см. описание в сессии'}.`
                : callerGender === 'male'
                  ? `[dsh-experts-plgn] ${callerName} привлёк помощников при начале работы: ${helpers}. Задача: ${cleanTask(task) || 'см. описание в сессии'}.`
                  : `[dsh-experts-plgn] ${callerName}: привлечены помощники при начале работы: ${helpers}. Задача: ${cleanTask(task) || 'см. описание в сессии'}.`
              await sendProgressMessage(runtime, context?.agent, callerParent, notice, signal)
            } catch {
              // A progress notice must never break the summon.
            }
          }
          const workers = roleWorkersView(store, roles, sessionId)
          const selection = roleSelectionView(resolveRole(store, roles, sessionId), workers)
          /** @type {Record<string, unknown>} */
          const payload = {
            ok: started.length > 0,
            action: 'summon',
            assignedBy: assignerName(store, roles, sessionId),
            assigner: assignerView(store, roles, sessionId),
            provider: providerName,
            started,
            failed,
            workers,
            selection,
            instruction: started.length === 0
              ? 'Ни один эксперт не запущен: сообщите причину, не выдавайте вымышленных выводов.'
              : 'Это только подтверждение запуска, а не результат. Дождитесь закрывающих сообщений субагентов, снимите их отметки через work с done и agent, затем напишите синтез; без фактических отчётов не заканчивайте ответ.',
          }
          if (started.length === 0) payload.error = { code: 'summon-failed', message: 'Ни один эксперт не запущен.' }
          return JSON.stringify(payload)
        }
        if (action === 'create_expert' || action === 'update_expert') {
          let draft = { name: args?.name, direction: args?.direction, icon: args?.icon, gender: args?.gender, description: args?.description, checkpoint: args?.checkpoint }
          if (action === 'update_expert') {
            const id = text(args?.id)
            const current = state().experts.find((entry) => entry.id === id)
            if (current === undefined) {
              return JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Эксперт не найден.' } })
            }
            draft = {
              name: args?.name ?? current.name,
              direction: args?.direction ?? current.direction,
              icon: args?.icon ?? current.icon,
              gender: args?.gender ?? current.gender,
              description: args?.description ?? current.description,
              checkpoint: typeof args?.checkpoint === 'string' ? args.checkpoint : current.checkpoint,
            }
          }
          const normalized = normalizeExpert(draft)
          const updateId = action === 'update_expert' ? text(args?.id) : ''
          let data = store.saveExpert({ id: updateId, ...normalized, icon: draft.icon, gender: draft.gender, checkpoint: draft.checkpoint })
          const savedId = updateId === '' ? data.experts[0]?.id : updateId
          if (typeof args?.enabled === 'boolean' && typeof savedId === 'string') {
            data = store.setSelectable('expert', savedId, args.enabled)
            if (args.enabled === false) roles.clearByTarget('expert', savedId)
          }
          const saved = typeof savedId === 'string' ? data.experts.find((entry) => entry.id === savedId) : undefined
          return JSON.stringify({ ok: true, expert: saved === undefined ? null : expertView(saved, data.groups) })
        }
        if (action === 'delete_expert') {
          const id = text(args?.id)
          const data = store.deleteExpert(id)
          roles.clearByTarget('expert', id)
          try {
            memory?.purge('expert', id)
          } catch {
            // Memory cleanup must never block catalog deletion.
          }
          return JSON.stringify({ ok: true, experts: data.experts.length, groups: data.groups.length })
        }
        if (action === 'create_group' || action === 'update_group') {
          let draft = { name: args?.name, icon: args?.icon, description: args?.description, expertIds: args?.expertIds, checkpoint: args?.checkpoint }
          if (action === 'update_group') {
            const id = text(args?.id)
            const current = state().groups.find((entry) => entry.id === id)
            if (current === undefined) {
              return JSON.stringify({ ok: false, error: { code: 'not-found', message: 'Группа не найдена.' } })
            }
            draft = {
              name: args?.name ?? current.name,
              icon: args?.icon ?? current.icon,
              description: args?.description ?? current.description,
              expertIds: args?.expertIds ?? current.expertIds,
              checkpoint: typeof args?.checkpoint === 'string' ? args.checkpoint : current.checkpoint,
            }
          }
          const normalized = normalizeGroup(draft)
          const updateId = action === 'update_group' ? text(args?.id) : ''
          let data = store.saveGroup({ id: updateId, ...normalized, icon: draft.icon, checkpoint: draft.checkpoint })
          const savedId = updateId === '' ? data.groups[0]?.id : updateId
          if (typeof args?.enabled === 'boolean' && typeof savedId === 'string') {
            data = store.setSelectable('group', savedId, args.enabled)
            if (args.enabled === false) roles.clearByTarget('group', savedId)
          }
          const saved = typeof savedId === 'string' ? data.groups.find((entry) => entry.id === savedId) : undefined
          return JSON.stringify({ ok: true, group: saved ?? null })
        }
        if (action === 'delete_group') {
          const id = text(args?.id)
          const data = store.deleteGroup(id)
          roles.clearByTarget('group', id)
          try {
            memory?.purge('group', id)
          } catch {
            // Memory cleanup must never block catalog deletion.
          }
          return JSON.stringify({ ok: true, experts: data.experts.length, groups: data.groups.length })
        }
        return JSON.stringify({ ok: false, error: { code: 'unknown-action', message: `Неизвестное действие: ${action}` } })
      } catch (error) {
        if (error instanceof CatalogError) {
          return JSON.stringify({ ok: false, error: { code: error.code, message: error.message } })
        }
        const message = error instanceof Error ? error.message : String(error)
        return JSON.stringify({ ok: false, error: { code: 'internal', message: `Ошибка каталога: ${message}` } })
      }
    },
  }
}

/**
 * JSON envelope returned to the panel for the current catalog.
 * @param {ReturnType<typeof createStore>} store
 * @returns {Record<string, unknown>}
 */
function catalogView(store, memory, collaboration, suggestions) {
  const data = store.state()
  const collab = collaboration?.byExpert?.() ?? {}
  const groupsByExpert = new Map()
  for (const group of data.groups) {
    for (const id of group.expertIds) {
      const list = groupsByExpert.get(id) ?? []
      list.push(group.name)
      groupsByExpert.set(id, list)
    }
  }
  const nowMs = Date.now()
  const experts = data.experts.map((expert) => {
    const counts = memory?.counts ? memory.counts('expert', expert.id) : {}
    const links = collab[expert.id] ?? { outgoing: 0, incoming: 0, total: 0, topPartners: [], teams: [] }
    const growth = computeGrowth(expert, {
      notes: counts?.notes ?? 0,
      reflections: counts?.reflections ?? 0,
      logs: counts?.logs ?? 0,
      collaborations: links.total ?? 0,
    }, nowMs)
    const origin = expert.origin ?? (String(expert.id).startsWith('seed-') ? 'seed' : 'user')
    return {
      ...expert,
      origin,
      level: growth.level,
      experience: growth,
      collaboration: {
        outgoing: links.outgoing ?? 0,
        incoming: links.incoming ?? 0,
        total: links.total ?? 0,
        topPartners: Array.isArray(links.topPartners) ? links.topPartners : [],
        teams: groupsByExpert.get(expert.id) ?? [],
      },
    }
  })
  return {
    version: data.version,
    memoryEnabled: data.memoryEnabled !== false,
    experts,
    groups: data.groups,
    directions: DIRECTIONS,
    limits: LIMITS,
    suggestions: suggestions?.list?.() ?? [],
  }
}

/**
 * Dispatch one bridge operation.
 * @param {import('cordis').Context} ctx
 * @param {ReturnType<typeof createStore>} store
 * @param {ReturnType<typeof createRoleStore>} roles
 * @param {string} op
 * @param {unknown} payload
 * @returns {Promise<unknown>}
 */
export async function dispatch(ctx, store, roles, memory, collaboration, suggestions, op, payload) {
  const body = payload !== null && typeof payload === 'object' ? /** @type {Record<string, unknown>} */ (payload) : {}
  const view = () => catalogView(store, memory, collaboration, suggestions)
  switch (op) {
    case 'state':
      return view()
    case 'expert.save':
      store.saveExpert(body)
      return view()
    case 'expert.delete': {
      const id = text(body.id)
      store.deleteExpert(id)
      roles.clearByTarget('expert', id)
      try {
        memory?.purge('expert', id)
      } catch {
        // Memory cleanup must never block catalog deletion.
      }
      return view()
    }
    case 'group.save':
      store.saveGroup(body)
      return view()
    case 'group.delete': {
      const id = text(body.id)
      store.deleteGroup(id)
      roles.clearByTarget('group', id)
      try {
        memory?.purge('group', id)
      } catch {
        // Memory cleanup must never block catalog deletion.
      }
      return view()
    }
    case 'selectable.set': {
      const kind = body.kind === 'expert' || body.kind === 'group' ? body.kind : ''
      if (kind === '') throw new CatalogError('bad-kind', 'Неизвестный тип записи.')
      const id = text(body.id)
      const enabled = body.enabled !== false
      store.setSelectable(kind, id, enabled)
      if (!enabled) roles.clearByTarget(kind, id)
      return view()
    }
    case 'memory.global.set': {
      store.setMemoryEnabled(body.enabled !== false)
      return view()
    }
    case 'role.view': {
      const sessionId = requireSessionId(body.sessionId)
      const data = store.state()
      const workers = roleWorkersView(store, roles, sessionId)
      return {
        selection: roleSelectionView(resolveRole(store, roles, sessionId), workers),
        workers,
        experts: data.experts
          .filter((expert) => expert.enabled !== false)
          .map((expert) => ({ id: expert.id, name: expert.name, direction: expert.direction, icon: expert.icon })),
        groups: data.groups
          .filter((group) => group.enabled !== false)
          .map((group) => ({ id: group.id, name: group.name, icon: group.icon, memberCount: group.expertIds.length })),
      }
    }
    case 'role.current': {
      const sessionId = requireSessionId(body.sessionId)
      const workers = roleWorkersView(store, roles, sessionId)
      return { selection: roleSelectionView(resolveRole(store, roles, sessionId), workers), workers }
    }
    case 'role.set': {
      const sessionId = requireSessionId(body.sessionId)
      const kind = body.kind === 'expert' || body.kind === 'group' ? body.kind : ''
      const id = text(body.id)
      if (kind === '') throw new CatalogError('bad-kind', 'Неизвестный тип роли.')
      if (id === '') throw new CatalogError('id-required', 'Не указана роль.')
      const data = store.state()
      const target = kind === 'expert'
        ? data.experts.find((entry) => entry.id === id && entry.enabled !== false)
        : data.groups.find((entry) => entry.id === id && entry.enabled !== false)
      if (target === undefined) throw new CatalogError('not-selectable', 'Эта роль отключена или удалена.')
      roles.set(sessionId, kind, id, null)
      const workers = roleWorkersView(store, roles, sessionId)
      return { selection: roleSelectionView(resolveRole(store, roles, sessionId), workers), workers }
    }
    case 'role.clear': {
      const sessionId = requireSessionId(body.sessionId)
      roles.clear(sessionId)
      return { selection: null }
    }
    case 'suggestion.accept': {
      const item = suggestions?.get?.(text(body.id))
      if (item === undefined || item === null) throw new CatalogError('not-found', 'Предложение не найдено — возможно, оно уже обработано.')
      if (item.kind === 'team') {
        const data = store.state()
        store.saveGroup({
          name: item.name,
          direction: item.direction,
          icon: item.icon,
          description: item.description?.trim() ? item.description : buildAutoTeamBrief(item),
          expertIds: resolveTeamMembers(item, data.experts),
          origin: 'auto',
        })
      } else {
        const beforeIds = new Set(store.state().experts.map((entry) => entry.id))
        store.saveExpert({
          name: item.name,
          direction: item.direction || 'Новое направление',
          gender: item.gender,
          description: item.description?.trim() ? item.description : buildAutoRoleBrief(item),
          origin: 'auto',
        })
        const after = store.state()
        const created = after.experts.find((entry) => !beforeIds.has(entry.id))
        if (created !== undefined) {
          // Old pending proposals have no group yet: find one at acceptance time.
          const fallback = (text(item.groupId) === '' && text(item.groupName) === '')
            ? proposeGroupForExpert(item, after.groups, after.experts)
            : null
          const wantedId = text(item.groupId) || text(fallback?.groupId)
          const wantedName = (text(item.groupName) || text(fallback?.groupName)).toLocaleLowerCase('ru')
          const group = (wantedId === '' ? undefined : after.groups.find((entry) => entry.id === wantedId))
            ?? (wantedName === '' ? undefined : after.groups.find((entry) => entry.name.trim().toLocaleLowerCase('ru') === wantedName))
          if (group !== undefined) {
            const update = buildGroupUpdate(group, created, text(item.reason) || text(item.groupReason))
            if (update.expertIds.length !== group.expertIds.length || update.description !== group.description) {
              store.saveGroup({
                id: group.id,
                name: group.name,
                icon: group.icon,
                description: update.description,
                expertIds: update.expertIds,
              })
            }
          }
        }
      }
      suggestions.remove(item.id)
      return view()
    }
    case 'suggestion.dismiss': {
      const id = text(body.id)
      if (!suggestions?.remove?.(id)) throw new CatalogError('not-found', 'Предложение не найдено — возможно, оно уже обработано.')
      return view()
    }
    case 'improve':
      return improveDescription(ctx, body)
    default:
      throw new CatalogError('unknown-op', `Неизвестная операция: ${op}`)
  }
}

/**
 * Mount the Host half.
 * @param {import('cordis').Context} ctx
 */
export function apply(ctx) {
  const logger = {
    /** @param {string} message */
    info(message) {
      try {
        ctx.logger?.info?.(message)
      } catch {
        // logging must never break activation
      }
    },
    /** @param {string} message */
    warn(message) {
      try {
        ctx.logger?.warn?.(message)
      } catch {
        // logging must never break activation
      }
    },
  }
  const dataFile = resolveDataFile()
  const store = createStore({ file: dataFile, log: logger })
  const roles = createRoleStore({ file: join(dirname(dataFile), 'roles.json'), log: logger })
  const memory = createMemoryStore({ file: join(dirname(dataFile), 'memory.json'), log: logger })
  const collaboration = createCollaborationStore({ file: join(dirname(dataFile), 'collaboration.json'), log: logger })
  const suggestions = createSuggestionStore({ file: join(dirname(dataFile), 'suggestions.json'), log: logger })
  // Seed revision 35 merges overlapping teams. Move saved session roles,
  // notebooks and collaboration history to the team continuing their direction.
  store.state()
  roles.remapGroups(CURATED_GROUP_REMAP)
  memory.remapGroups(CURATED_GROUP_REMAP)
  collaboration.remapTeams(CURATED_GROUP_REMAP, CURATED_GROUP_NAMES)
  roles.remapExperts(CURATED_EXPERT_REMAP)
  memory.remapExperts(CURATED_EXPERT_REMAP)
  collaboration.remapExperts(CURATED_EXPERT_REMAP, CURATED_EXPERT_NAMES)

  /** Remember a missing-role proposal unless the catalog already has it. */
  const addSuggestion = (input) => {
    try {
      const name = text(input?.name)
      if (name === '') return null
      const data = store.state()
      const lower = name.toLocaleLowerCase('ru')
      if (input.kind === 'team') {
        if (data.groups.some((group) => group.name.trim().toLocaleLowerCase('ru') === lower)) return null
      } else {
        const role = text(input.role) || name.split(' — ').slice(1).join(' — ').trim() || name
        const roleLower = role.toLocaleLowerCase('ru')
        if (data.experts.some((expert) => {
          const expertName = expert.name.trim().toLocaleLowerCase('ru')
          const expertRole = expertName.split(' — ').slice(1).join(' — ').trim() || expertName
          return expertName === lower || expertRole === roleLower
        })) return null
      }
      let enriched = input
      if (input.kind !== 'team') {
        const proposal = proposeGroupForExpert(input, data.groups, data.experts)
        enriched = proposal === null
          ? { ...input, groupId: '', groupName: '', groupReason: '', groupDescription: '' }
          : { ...input, ...proposal }
      }
      const result = suggestions.add(enriched)
      if (result?.added === true) logger.info(`[dsh_experts_plgn] saved missing-role proposal: ${result.suggestion.kind} ${result.suggestion.name}${result.suggestion.groupName ? ` -> group ${result.suggestion.groupName}` : ''}`)
      return result
    } catch (error) {
      logger.warn(`[dsh_experts_plgn] proposal skipped: ${error instanceof Error ? error.message : String(error)}`)
      return null
    }
  }

  /** Working directory of one session, or '' when it cannot be resolved. */
  const projectOf = (sessionId) => {
    try {
      const sessions = ctx.get('sessions')
      const session = sessions?.get?.(sessionId)
      if (session === undefined || session === null) return ''
      const workingDirectory = ctx.get('workingDirectory')
      if (workingDirectory !== undefined && workingDirectory !== null && typeof workingDirectory.get === 'function') {
        return workingDirectory.get(session) || ''
      }
      return typeof session.header?.cwd === 'string' ? session.header.cwd : ''
    } catch {
      return ''
    }
  }

  /** Text of the last assistant message in a live session, or ''. */
  const lastAssistantReport = (sessionId) => {
    try {
      const sessions = ctx.get('sessions')
      const session = sessions?.get?.(sessionId)
      if (session === undefined || session === null || typeof session.deriveMessages !== 'function') return ''
      const messages = session.deriveMessages()
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index]
        if (message?.role !== 'assistant') continue
        const content = message.content ?? message.blocks ?? []
        let body = ''
        if (typeof content === 'string') body = content
        else if (Array.isArray(content)) {
          body = content
            .filter((block) => block?.type === 'text' && typeof block.text === 'string')
            .map((block) => block.text)
            .join('\n')
        }
        if (body.trim() !== '') return body
      }
      return ''
    } catch {
      return ''
    }
  }

  /** Sessions that already wrote an explicit note in the current turn. */
  const rememberedSessions = new Set()

  /** Last user message of a live session, bounded for the reflection prompt. */
  const lastUserTask = (sessionId) => {
    try {
      const sessions = ctx.get('sessions')
      const session = sessions?.get?.(sessionId)
      if (session === undefined || session === null || typeof session.deriveMessages !== 'function') return ''
      const messages = session.deriveMessages()
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index]
        if (message?.role !== 'user') continue
        const content = message.content ?? message.blocks ?? []
        let body = ''
        if (typeof content === 'string') body = content
        else if (Array.isArray(content)) {
          body = content
            .filter((block) => block?.type === 'text' && typeof block.text === 'string')
            .map((block) => block.text)
            .join('\n')
        }
        if (body.trim() !== '') return body.slice(0, 1500)
      }
      return ''
    } catch {
      return ''
    }
  }

  /** Pending background reflections, keyed by the session that owns them. */
  const reflectionControllers = new Set()
  const reflectionInFlight = new Set()
  /** Pending post-turn gap analyses, kept separate from memory reflection. */
  const gapControllers = new Set()
  const gapInFlight = new Set()
  const gapSignatures = new Map()

  /**
   * After a substantial turn ask the configured model whether the task exposed
   * a reusable missing expert or team. Proposals are stored for the user to
   * accept in the Experts panel; nothing is created silently.
   */
  const analyzeMissingRoles = (agentId, selection) => {
    try {
      const target = selection.kind === 'expert' ? selection.expert : selection.group
      if (target === undefined || target === null) return
      const raw = lastAssistantReport(agentId)
      const taskText = lastUserTask(agentId)
      if (raw.length < REFLECT_MIN_REPORT_CHARS || taskText.trim() === '') return
      const signature = `${target.id}|${taskText.slice(0, 160)}|${raw.length}|${raw.slice(0, 160)}`
      if (gapSignatures.get(agentId) === signature || gapInFlight.has(agentId)) return
      const llm = ctx.get('llm')
      if (llm === undefined || llm === null || typeof llm.stream !== 'function') return
      gapSignatures.set(agentId, signature)
      gapInFlight.add(agentId)
      const controller = new AbortController()
      gapControllers.add(controller)
      void (async () => {
        try {
          const route = await resolveImproveRoute(ctx, llm)
          const data = store.state()
          const groups = data.groups.map((group) => {
            const members = group.expertIds
              .map((id) => data.experts.find((expert) => expert.id === id))
              .filter(Boolean)
            const roles = [...new Set(members.map((expert) => expert.name.split(' — ').slice(1).join(' — ').trim()).filter(Boolean))]
            const directions = [...new Set(members.map((expert) => text(expert.direction)).filter(Boolean))]
            return {
              id: group.id,
              name: group.name,
              roles: roles.slice(0, 10).join(', '),
              directions: directions.slice(0, 4).join(', '),
            }
          })
          const items = await analyzeGapsWithModel({
            llm,
            route,
            signal: controller.signal,
            input: {
              roleKind: selection.kind,
              roleName: target.name,
              task: taskText,
              report: raw,
              groups,
            },
          })
          if (controller.signal.aborted) return
          for (const item of items) {
            addSuggestion({
              ...item,
              source: 'gap',
              task: taskText.replace(/\s+/gu, ' ').trim().slice(0, 160),
            })
          }
        } catch (error) {
          logger.info(`[dsh_experts_plgn] gap analysis unavailable: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
          gapControllers.delete(controller)
          gapInFlight.delete(agentId)
        }
      })()
    } catch (error) {
      logger.warn(`[dsh_experts_plgn] gap analysis skipped: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Self-learning: when an expert or team finishes a substantial piece of work
   * without an explicit remembering, reflect on its final report with the
   * configured model and save up to three distilled notes. When the model is
   * unavailable, fails, finds nothing, or the report is short, fall back to a
   * bounded excerpt of the report as an automatic experience note.
   */
  const learnFromFinishedTurn = (agentId, fallbackProject = '') => {
    try {
      if (agentId === '') return
      const selection = resolveRole(store, roles, agentId)
      if (selection === null) return
      if (store.state().memoryEnabled === false) return
      analyzeMissingRoles(agentId, selection)
      if (rememberedSessions.has(agentId) || reflectionInFlight.has(agentId)) return
      const isExpert = selection.kind === 'expert'
      const target = isExpert ? selection.expert : selection.group
      if (target === undefined || target === null) return
      const project = projectOf(agentId) || fallbackProject
      if (project === '') return
      const raw = lastAssistantReport(agentId)
      const summary = experienceFromReport(raw)
      if (summary === '') return
      const taskText = lastUserTask(agentId)
      const targetKind = isExpert ? 'expert' : 'group'
      const mode = summonedSessions.has(agentId) ? 'subagent' : 'inline'
      const llm = ctx.get('llm')
      if (raw.length < REFLECT_MIN_REPORT_CHARS || llm === undefined || llm === null || typeof llm.stream !== 'function') {
        memory.captureExperience(targetKind, target.id, { text: summary, project, sessionId: agentId, mode })
        return
      }
      reflectionInFlight.add(agentId)
      const controller = new AbortController()
      reflectionControllers.add(controller)
      void (async () => {
        try {
          let notes = []
          try {
            const route = await resolveImproveRoute(ctx, llm)
            const projectKey = normalizeProject(project)
            const known = memory
              .recall(targetKind, target.id, { limit: 20 })
              .filter((entry) => entry.type === 'note' && entry.archived !== true
                && (entry.scope === 'global' || entry.project === projectKey))
              .slice(0, 8)
              .map((entry) => entry.text)
            notes = await reflectWithModel({
              llm,
              route,
              signal: controller.signal,
              input: {
                roleKind: targetKind,
                roleName: target.name,
                task: taskText,
                report: raw,
                known,
              },
            })
          } catch (error) {
            logger.info(`[dsh_experts_plgn] reflection unavailable: ${error instanceof Error ? error.message : String(error)}`)
          }
          if (store.state().memoryEnabled === false) return
          if (notes.length === 0) {
            if (controller.signal.aborted) return
            memory.captureExperience(targetKind, target.id, { text: summary, project, sessionId: agentId, mode })
            return
          }
          // The user could have switched memory off or deleted the role while
          // the model was thinking: re-read the catalog before saving.
          const data = store.state()
          const current = targetKind === 'expert'
            ? data.experts.find((entry) => entry.id === target.id)
            : data.groups.find((entry) => entry.id === target.id)
          if (current === undefined || data.memoryEnabled === false) return
          for (const note of notes) {
            try {
              memory.remember(targetKind, target.id, {
                text: note.text,
                kind: note.kind,
                scope: 'project',
                project,
                sourceSessionId: agentId,
                mode,
                origin: 'reflection',
              })
            } catch (error) {
              logger.warn(`[dsh_experts_plgn] reflection note skipped: ${error instanceof Error ? error.message : String(error)}`)
            }
          }
        } catch (error) {
          logger.warn(`[dsh_experts_plgn] reflection failed: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
          reflectionControllers.delete(controller)
          reflectionInFlight.delete(agentId)
        }
      })()
    } catch (error) {
      logger.warn(`[dsh_experts_plgn] self-learning capture skipped: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * Per-session team turn state. It is in-memory only: the durable role
   * selection decides whether a team is active, and `agent/inbox/claimed`
   * recreates this state at the start of every new user turn.
   * @type {Map<string, { turn: number, groupId: string, leadStarted: boolean, since: number }>}
   */
  const teamTurns = new Map()
  /** Whether the selected team still waits for its lead to open this turn. */
  const teamLeadRequired = (sessionId) => {
    try {
      if (summonedSessions.has(sessionId)) return false
      const selection = resolveRole(store, roles, sessionId)
      if (selection === null || selection.kind !== 'group') return false
      const state = teamTurns.get(sessionId)
      if (state !== undefined && state.groupId === selection.group.id) return state.leadStarted !== true
      return !roles.workers(sessionId).some((worker) => worker.lead === true)
    } catch {
      return false
    }
  }
  /** Mark the lead's `work` call as the opener of the current team turn. */
  const markTeamLeadStarted = (sessionId) => {
    try {
      if (summonedSessions.has(sessionId)) return
      const selection = resolveRole(store, roles, sessionId)
      if (selection === null || selection.kind !== 'group') return
      const state = teamTurns.get(sessionId)
      if (state !== undefined && state.groupId === selection.group.id) state.leadStarted = true
      else teamTurns.set(sessionId, { turn: 0, groupId: selection.group.id, leadStarted: true, since: Date.now() })
    } catch {
      // The prompt reminder still carries the rule even if the state cannot be stored.
    }
  }
  /**
   * Dynamic system prompt section for a group turn. It changes with the turn
   * number and with the lead's start, so DSH appends the reminder again before
   * the next model step instead of keeping the team rule only in old history.
   * @param {any} agent
   * @returns {string}
   */
  const teamTurnReminderFor = (agent) => {
    try {
      if (summonedSessions.has(agent.id)) return ''
      const selection = resolveRole(store, roles, agent.id)
      if (selection === null || selection.kind !== 'group') return ''
      const state = teamTurns.get(agent.id)
      const current = state !== undefined && state.groupId === selection.group.id ? state : undefined
      const leadStarted = current !== undefined
        ? current.leadStarted === true
        : roles.workers(agent.id).some((worker) => worker.lead === true)
      const head = sessionHead(store, roles, agent.id)
      return buildTeamTurnReminder({
        teamName: selection.group.name,
        leadName: head === null ? '' : head.name,
        turn: current === undefined ? 0 : current.turn,
        leadStarted,
        memberCount: selection.members.length,
      })
    } catch (error) {
      logger.warn(`[dsh_experts_plgn] could not build the team turn reminder for ${agent.id}: ${error instanceof Error ? error.message : String(error)}`)
      return ''
    }
  }

  const memoryHooks = {
    projectOf,
    onRemember: (sessionId) => {
      if (typeof sessionId === 'string' && sessionId !== '') rememberedSessions.add(sessionId)
    },
    leadRequired: teamLeadRequired,
    leadStarted: markTeamLeadStarted,
    addSuggestion,
    recordCollaboration: (entry) => {
      try {
        collaboration.record(entry)
      } catch (error) {
        logger.warn(`[dsh_experts_plgn] collaboration link skipped: ${error instanceof Error ? error.message : String(error)}`)
      }
    },
  }

  ctx.effect(
    () =>
      ctx.webServer.register({
          kind: 'exact',
          path: RPC_PATH,
          auth: 'required',
          /**
           * @param {import('node:http').IncomingMessage} request
           * @param {import('node:http').ServerResponse} response
           * @param {unknown} peer
           */
          handler: async (request, response, peer) => {
            const rejection = rejectionOf(ctx, request, peer)
          if (rejection !== undefined) {
            sendJson(response, rejection, { ok: false, error: { code: 'forbidden', message: 'Требуется вход в DSH.' } })
            return
          }
          if (request.method !== 'POST') {
            sendJson(response, 405, { ok: false, error: { code: 'method', message: 'Разрешён только POST.' } })
            return
          }
          let envelope
          try {
            envelope = await readJsonBody(request)
          } catch (error) {
            const failure = error instanceof CatalogError ? error : new CatalogError('bad-request', 'Некорректный запрос.')
            sendJson(response, 400, { ok: false, error: { code: failure.code, message: failure.message } })
            return
          }
          const op = text(envelope.op)
          if (op === '') {
            sendJson(response, 400, { ok: false, error: { code: 'op-required', message: 'Не указана операция.' } })
            return
          }
          try {
            const value = await dispatch(ctx, store, roles, memory, collaboration, suggestions, op, envelope.payload)
            sendJson(response, 200, { ok: true, value })
          } catch (error) {
            if (error instanceof CatalogError) {
              sendJson(response, 200, { ok: false, error: { code: error.code, message: error.message } })
              return
            }
            const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
            logger.warn(`[dsh_experts_plgn] ${op} failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
            sendJson(response, 500, {
              ok: false,
              error: {
                code: 'internal',
                message: 'Внутренняя ошибка каталога. Подробности — в журнале DSH.',
                detail,
              },
            })
          }
        },
      }),
    'dsh_experts_plgn: JSON bridge',
  )

  ctx.effect(() => ctx.tools.register(makeExpertsTool(store, roles, memory, memoryHooks)), 'dsh_experts_plgn: experts tool')

  // Per-session role blocks: one scoped prompt section per live agent. The text
  // callback re-reads the selection on every assembly, so changing the role in
  // the composer applies to the next model step without a restart.
  const roleAttachments = new Map()
  /**
   * @param {any} agent
   */
  function attachRoleSection(agent) {
    if (agent === null || typeof agent !== 'object' || typeof agent.id !== 'string' || roleAttachments.has(agent.id)) return
    const scope = agent.ctx
    const systemPrompt = scope?.systemPrompt ?? scope?.get?.('systemPrompt')
    if (!scope || !systemPrompt || typeof systemPrompt.section !== 'function' || typeof scope.effect !== 'function') return
    try {
      const disposeRole = scope.effect(
        () =>
          systemPrompt.section({
            name: 'dsh-experts-plgn:role',
            order: 9000,
            text: () => {
              let memoryText = ''
              let memoryAvailable = false
              try {
                const selection = resolveRole(store, roles, agent.id)
                if (selection !== null) {
                  const targetKind = selection.kind === 'expert' ? 'expert' : 'group'
                  const target = selection.kind === 'expert' ? selection.expert : selection.group
                  if (target !== undefined && target !== null && store.state().memoryEnabled !== false) {
                    memoryAvailable = true
                    memoryText = memory.renderBlock({
                      targetKind,
                      targetId: target.id,
                      label: target.name,
                      project: projectOf(agent.id),
                    })
                  }
                }
              } catch (error) {
                logger.warn(`[dsh_experts_plgn] could not read memory for ${agent.id}: ${error instanceof Error ? error.message : String(error)}`)
              }
              return rolePromptForSession(store, roles, agent.id, {
                subagentsAvailable: canSpawnSubagents(agent),
                summonAvailable: summonRuntime(agent) !== null,
                memoryText,
                memoryAvailable,
              })
            },
          }),
        'dsh_experts_plgn: selected role',
      )
      let disposeTeamTurn
      try {
        disposeTeamTurn = scope.effect(
          () =>
            systemPrompt.section({
              name: 'dsh-experts-plgn:team-turn',
              order: 9500,
              interpolate: false,
              text: () => teamTurnReminderFor(agent),
            }),
          'dsh_experts_plgn: active team turn',
        )
      } catch (error) {
        disposeRole()
        throw error
      }
      roleAttachments.set(agent.id, () => {
        try {
          disposeRole()
        } finally {
          if (typeof disposeTeamTurn === 'function') disposeTeamTurn()
        }
      })
    } catch (error) {
      logger.warn(
        `[dsh_experts_plgn] could not attach the role prompt to ${agent.id}: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }

  ctx.effect(() => {
    const agents = ctx.get('agents')
    const onCreated = ctx.on('agent/created', (payload) => {
      attachRoleSection(payload?.agent)
    })
    const onDisposed = ctx.on('agent/disposed', (payload) => {
      const id = payload?.agent?.id
      if (typeof id === 'string') {
        roleAttachments.delete(id)
        summonedMemory.delete(id)
        summonedSessions.delete(id)
        summonedDepths.delete(id)
        summonedParents.delete(id)
        summonedExperts.delete(id)
        teamTurns.delete(id)
      }
    })
    // Every new user turn of a selected team starts a fresh team cycle:
    // leftover workers of the finished task are cleared and the lead must open
    // the new task before any member piece or summon is accepted.
    const onInboxClaimed = ctx.on('agent/inbox/claimed', (payload) => {
      try {
        const id = payload?.agent?.id
        const turn = Number.isInteger(payload?.turn) ? payload.turn : 0
        if (typeof id !== 'string' || id === '' || summonedSessions.has(id)) return
        const selection = resolveRole(store, roles, id)
        if (selection === null || selection.kind !== 'group') {
          teamTurns.delete(id)
          return
        }
        const previous = teamTurns.get(id)
        if (previous !== undefined && previous.turn === turn && previous.groupId === selection.group.id) return
        if (roles.workers(id).length > 0) roles.setWorkers(id, [])
        teamTurns.set(id, { turn, groupId: selection.group.id, leadStarted: false, since: Date.now() })
        rememberedSessions.delete(id)
      } catch {
        // Turn observation must never break the agent loop.
      }
    })
    // Self-learning: a finished turn with no explicit note is captured as a
    // short automatic experience of the role that did the work.
    const onStatus = ctx.on('agent/status', (payload) => {
      try {
        const id = payload?.agent?.id
        if (typeof id !== 'string' || id === '') return
        if (payload.status === 'running') {
          rememberedSessions.delete(id)
          return
        }
        if (payload.status !== 'idle') return
        learnFromFinishedTurn(id)
      } catch {
        // Status observation must never break the agent loop.
      }
    })
    // A summoned expert ends on its own: retire its report so the conversation
    // header and the tool cards stop claiming that the piece is still running.
    const onSubagentEnd = ctx.on('subagent/end', (info) => {
      try {
        const parent = typeof info?.parentSessionId === 'string' ? info.parentSessionId : ''
        const child = typeof info?.id === 'string' ? info.id : ''
        if (parent === '' || child === '') return
        // The child is still visible here in most profiles: keep its experience.
        learnFromFinishedTurn(child, projectOf(parent))
        summonedMemory.delete(child)
        teamTurns.delete(child)
        const workers = roles.workers(parent)
        const status = typeof info?.stopReason === 'string' ? info.stopReason : 'completed'
        const helper = summonedExperts.get(child)
        const helperName = helper !== undefined && typeof helper.name === 'string' ? helper.name : 'Помощник'
        const callerParent = summonedParents.get(parent)
        const returnedAt = new Date().toISOString()
        // Keep the piece as a return record, so the conversation can name it
        // with its status instead of silently dropping the line.
        let changed = false
        const updated = workers.map((worker) => {
          if (worker.agentId !== child) return worker
          changed = true
          return { ...worker, status, returnedAt, note: worker.note }
        })
        if (changed) roles.setWorkers(parent, updated)
        // A summoned caller reports its helper's completion one level up, so
        // the chain sees both the start and the end of every nested piece.
        if (callerParent !== undefined) {
          const runtime = ctx.get('subagents')
          const sender = typeof agents?.get === 'function' ? agents.get(parent) : undefined
          const callerHead = sessionHead(store, roles, parent)
          const callerName = callerHead === null ? 'Исполнитель' : callerHead.name
          const report = contentAsText(info?.lastAssistantMessage)
          const notice = `[dsh-experts-plgn] ${callerName} сообщает при завершении работы: помощник ${helperName} завершил задачу со статусом ${status}.${report === '' ? '' : ` Итог помощника: ${report}`}`
          if (sender !== undefined && sender !== null) {
            void sendProgressMessage(runtime, sender, callerParent, notice)
          }
        }
        summonedSessions.delete(child)
        summonedDepths.delete(child)
        summonedParents.delete(child)
        summonedExperts.delete(child)
      } catch {
        // A settling record must never break the event dispatch.
      }
    })
    if (typeof agents?.list === 'function') {
      for (const agent of agents.list()) attachRoleSection(agent)
    }
    return () => {
      onCreated()
      onDisposed()
      onInboxClaimed()
      onStatus()
      onSubagentEnd()
      teamTurns.clear()
      summonedDepths.clear()
      summonedParents.clear()
      summonedExperts.clear()
      for (const controller of reflectionControllers) {
        try {
          controller.abort()
        } catch {
          // already settled
        }
      }
      reflectionControllers.clear()
      for (const controller of gapControllers) {
        try {
          controller.abort()
        } catch {
          // already settled
        }
      }
      gapControllers.clear()
      gapSignatures.clear()
      for (const [id, dispose] of roleAttachments) {
        try {
          dispose()
        } catch {
          // already unwound with the agent scope
        }
        roleAttachments.delete(id)
      }
    }
  }, 'dsh_experts_plgn: role prompt sections')

  logger.info(`[dsh_experts_plgn] catalog at ${store.file}`)
}
