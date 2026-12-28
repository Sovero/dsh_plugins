// Growth levels, collaboration links and missing-role proposals.
// usage: node tools/test-growth.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeGrowth, tenureDays, EXPERT_LEVELS } from '../growth.js'
import { createCollaborationStore } from '../collaboration.js'
import {
  createSuggestionStore,
  parseGapSuggestions,
  analyzeGapsWithModel,
  buildAutoRoleBrief,
  buildAutoTeamBrief,
  resolveTeamMembers,
  chooseGroupForExpert,
  buildUpdatedGroupDescription,
  buildGroupUpdate,
  proposeGroupForExpert,
  MAX_SUGGESTIONS,
  buildGapPrompt,
} from '../suggestions.js'
import { seedData, createStore } from '../store.js'
import { dispatch } from '../index.js'
import { routeDelegation } from '../delegation.js'

const checks = []
async function test(name, fn) {
  try {
    await fn()
    checks.push({ name, ok: true })
    console.log(`ok ${checks.length} - ${name}`)
  } catch (error) {
    checks.push({ name, ok: false, error })
    console.error(`not ok - ${name}`)
    console.error(error)
  }
}

const DAY = 86_400_000
const NOW = Date.parse('2026-12-20T12:00:00Z')
const temp = mkdtempSync(join(tmpdir(), 'dsh-experts-growth-'))
try {
  await test('levels grow with learning, collaboration and tenure', () => {
    const created = new Date(NOW).toISOString()
    const fresh = computeGrowth({ createdAt: created }, {}, NOW)
    assert.equal(fresh.level.id, 'junior')
    assert.equal(fresh.points, 0)
    assert.equal(fresh.progress, 0)
    assert.equal(EXPERT_LEVELS[0].label, 'Junior')
    const middle = computeGrowth({ createdAt: created }, { notes: 2, reflections: 2, logs: 1, collaborations: 1 }, NOW)
    assert.equal(middle.level.id, 'middle', '6 points move a fresh expert to Middle')
    const senior = computeGrowth({ createdAt: created }, { notes: 4, reflections: 2, logs: 2, collaborations: 2 }, NOW)
    assert.equal(senior.level.id, 'senior')
    const lead = computeGrowth({ createdAt: new Date(NOW - 70 * DAY).toISOString() }, { notes: 20, reflections: 10, logs: 10, collaborations: 10 }, NOW)
    assert.equal(lead.level.id, 'team-lead')
    assert.equal(lead.nextLevel, null)
    assert.equal(lead.progress, 100)
    assert.ok(lead.points >= 40)
    assert.equal(tenureDays(created, NOW + 3 * DAY), 3)
    assert.equal(tenureDays('not a date', NOW), 0)
  })

  await test('collaboration store counts outgoing and incoming links, persists and deduplicates by kind', () => {
    const file = join(temp, 'collaboration.json')
    const store = createCollaborationStore({ file })
    assert.equal(store.record({ fromId: 'a', fromName: 'Анна', toId: 'b', toName: 'Борис', kind: 'summon', teamName: 'Группа' }), true)
    assert.equal(store.record({ fromId: 'a', fromName: 'Анна', toId: 'b', toName: 'Борис', kind: 'summon', teamName: 'Группа' }), true)
    assert.equal(store.record({ fromId: 'a', fromName: 'Анна', toId: 'c', toName: 'Вера', kind: 'delegate' }), true)
    assert.equal(store.record({ fromId: 'a', toId: 'a', kind: 'summon' }), false, 'self links are ignored')
    assert.equal(store.record({ fromId: '', toId: 'b' }), false)
    const stats = store.byExpert()
    assert.equal(stats.a.outgoing, 3)
    assert.equal(stats.a.incoming, 0)
    assert.equal(stats.a.total, 3)
    assert.equal(stats.b.incoming, 2)
    assert.equal(stats.b.topPartners[0].name, 'Анна')
    assert.equal(stats.b.topPartners[0].count, 2)
    assert.equal(stats.c.incoming, 1)
    assert.deepEqual(stats.a.teams, ['Группа'])
    const again = createCollaborationStore({ file })
    assert.equal(again.byExpert().a.total, 3, 'links survive a reload')
    assert.equal(again.list()[0].count, 2)
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(raw.version, 1)
  })

  await test('collaboration history follows merged teams and renames their labels', () => {
    const file = join(temp, 'collaboration-remap.json')
    const store = createCollaborationStore({ file })
    store.record({ fromId: 'a', fromName: 'Анна', toId: 'b', toName: 'Борис', kind: 'summon', teamId: 'seed-group-wb-gamedevelopmentstudio', teamName: 'Студия разработки игр' })
    store.record({ fromId: 'a', fromName: 'Анна', toId: 'c', toName: 'Вера', kind: 'delegate', teamId: 'seed-group-platform', teamName: 'Платформа и инфраструктура' })
    const mapping = { 'seed-group-wb-gamedevelopmentstudio': 'seed-group-games' }
    const names = { 'seed-group-games': 'Разработка игр', 'seed-group-platform': 'Архитектура и платформа' }
    assert.equal(store.remapTeams(mapping, names), 2)
    const rows = store.list()
    assert.equal(rows.find((edge) => edge.toId === 'b').teamId, 'seed-group-games')
    assert.equal(rows.find((edge) => edge.toId === 'b').teamName, 'Разработка игр')
    assert.equal(rows.find((edge) => edge.toId === 'c').teamId, 'seed-group-platform')
    assert.equal(rows.find((edge) => edge.toId === 'c').teamName, 'Архитектура и платформа')
    assert.equal(createCollaborationStore({ file }).list().find((edge) => edge.toId === 'b').teamId, 'seed-group-games', 'remapped team survives a reload')
    assert.equal(store.remapTeams(mapping, names), 0, 'remapping is idempotent')
  })

  await test('suggestion store persists, deduplicates, bounds and removes proposals', () => {
    const file = join(temp, 'suggestions.json')
    const store = createSuggestionStore({ file })
    const first = store.add({
      kind: 'expert', name: 'Док — Docker-инженер', direction: 'DevOps / инфраструктура',
      role: 'Docker-инженер', reason: 'Не было специалиста по контейнерам.', source: 'gap',
    })
    assert.equal(first.added, true)
    const duplicate = store.add({ kind: 'expert', name: 'док — docker-инженер', reason: 'Другое' })
    assert.equal(duplicate.added, false)
    assert.equal(store.list().length, 1)
    const team = store.add({ kind: 'team', name: 'Контейнеры', description: 'Бриф', reason: 'Нужна команда', memberNames: ['Анна'] })
    assert.equal(team.added, true)
    assert.equal(store.list().length, 2)
    const again = createSuggestionStore({ file })
    assert.equal(again.list().length, 2)
    assert.equal(again.get(team.suggestion.id).kind, 'team')
    assert.equal(again.remove(first.suggestion.id), true)
    assert.equal(again.remove(first.suggestion.id), false)
    assert.equal(again.list().length, 1)
    for (let index = 0; index < 60; index += 1) store.add({ kind: 'expert', name: `Роль ${index} — Специалист`, reason: 'x' })
    assert.ok(store.list().length <= MAX_SUGGESTIONS)
  })

  await test('gap prompt, parser and model stream return only bounded proposals', async () => {
    const prompt = buildGapPrompt({ roleKind: 'expert', roleName: 'Виктория', task: 'Поднять Docker', report: 'Не смог развернуть контейнер: нет эксперта.' })
    assert.match(prompt, /JSON-объект/u)
    assert.match(prompt, /suggestions/u)
    assert.match(prompt, /Docker/u)
    const promptWithGroups = buildGapPrompt({
      roleKind: 'expert', roleName: 'Виктория', task: 'Поднять Docker', report: 'Не смог развернуть контейнер: нет эксперта.',
      groups: [{ id: 'seed-group-platform', name: 'Платформа и инфраструктура', roles: 'DevOps-инженер', directions: 'DevOps / инфраструктура' }],
    })
    assert.match(promptWithGroups, /Платформа и инфраструктура/u)
    assert.match(promptWithGroups, /groupReason/u)
    const parsed = parseGapSuggestions(JSON.stringify({
      suggestions: [
        { kind: 'expert', name: 'Док — Docker-инженер', direction: 'DevOps / инфраструктура', role: 'Docker-инженер', group: 'Платформа и инфраструктура', groupReason: 'В команде уже есть DevOps-инженер.', reason: 'Нет специалиста по контейнерам.', description: 'Ты — Docker-инженер.' },
        { kind: 'team', name: 'Контейнерная платформа', reason: 'Нужны роли для контейнеров.', memberNames: ['Док'] },
        { kind: 'expert', name: 'Третья — Лишняя', reason: 'x' },
        { name: '' },
      ],
    }))
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].kind, 'expert')
    assert.equal(parsed[0].groupName, 'Платформа и инфраструктура')
    assert.equal(parsed[0].groupReason, 'В команде уже есть DevOps-инженер.')
    assert.equal(parsed[1].kind, 'team')
    const lowerDirection = parseGapSuggestions(JSON.stringify({
      suggestions: [{ kind: 'expert', name: 'Тоня — Звукорежиссёр', direction: 'игровой аудиодизайн', reason: 'x' }],
    }))
    assert.equal(lowerDirection[0].direction, 'Игровой аудиодизайн', 'proposal direction is capitalised')
    const calls = []
    const llm = {
      stream(options) {
        calls.push(options)
        return (async function* () {
          yield { type: 'text-delta', text: '```json\n{"suggestions":[{"kind":"expert","name":"Док — Docker-инженер","direction":"DevOps / инфраструктура","role":"Docker-инженер","reason":"Не было специалиста по контейнерам.","description":"Ты — Docker-инженер."}]}\n```' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    }
    const items = await analyzeGapsWithModel({ llm, route: { provider: 'p', model: 'm' }, input: { roleName: 'Виктория', task: 'Docker', report: 'Не смог.' } })
    assert.equal(items.length, 1)
    assert.equal(items[0].name, 'Док — Docker-инженер')
    assert.equal(calls.length, 1)
    assert.ok(calls[0].maxTokens >= 1500)
    const failing = { stream() { throw new Error('network down') } }
    assert.deepEqual(await analyzeGapsWithModel({ llm: failing, route: { provider: 'p', model: 'm' }, input: {} }), [])
    assert.deepEqual(await analyzeGapsWithModel({ llm: null, route: { provider: 'p', model: 'm' }, input: {} }), [])
    const junk = parseGapSuggestions('not json')
    assert.deepEqual(junk, [])
  })

  await test('fallback briefs and team member resolution make proposals actionable', () => {
    const suggestion = {
      kind: 'expert', name: 'Док — Docker-инженер', role: 'Docker-инженер',
      direction: 'DevOps / инфраструктура', reason: 'Не было эксперта по контейнерам.',
    }
    const brief = buildAutoRoleBrief(suggestion)
    assert.match(brief, /Docker-инженер/u)
    assert.match(brief, /DevOps/u)
    assert.match(brief, /Критерии успеха/u)
    const teamBrief = buildAutoTeamBrief({ name: 'Контейнеры', reason: 'Нужна команда' })
    assert.match(teamBrief, /Контейнеры/u)
    assert.match(teamBrief, /Руководитель команды/u)
    const data = seedData()
    const experts = [
      { id: 'e1', name: 'Анна — DevOps', direction: 'DevOps / инфраструктура', enabled: true },
      { id: 'e2', name: 'Борис — Backend', direction: 'Backend', enabled: true },
      { id: 'e3', name: 'Вера — Дизайнер', direction: 'Дизайн', enabled: true },
    ]
    assert.deepEqual(resolveTeamMembers({ kind: 'team', memberIds: ['e2', 'missing'] }, experts), ['e2'])
    assert.deepEqual(resolveTeamMembers({ kind: 'team', memberNames: ['Анна'] }, experts), ['e1'])
    assert.deepEqual(resolveTeamMembers({ kind: 'team', direction: 'DevOps / инфраструктура' }, experts), ['e1'])
    assert.equal(data.experts.find((expert) => expert.id === 'seed-devops')?.origin, 'seed')
  })

  await test('group-aware suggestions persist the chosen group and updated description', () => {
    const file = join(temp, 'suggestions-group.json')
    const store = createSuggestionStore({ file })
    const added = store.add({
      kind: 'expert', name: 'Док — Инженер по контейнеризации', role: 'Инженер по контейнеризации',
      direction: 'DevOps / инфраструктура', reason: 'Не было специалиста по контейнерам.',
      groupId: 'seed-group-platform', groupName: 'Платформа и инфраструктура', groupReason: 'Команда про инфраструктуру.',
      groupDescription: 'Ты — **Руководитель платформы и инфраструктуры**.\n- **Состав:** DevOps-инженер, Инженер по контейнеризации.',
    })
    assert.equal(added.added, true)
    const loaded = createSuggestionStore({ file }).get(added.suggestion.id)
    assert.equal(loaded.groupId, 'seed-group-platform')
    assert.equal(loaded.groupName, 'Платформа и инфраструктура')
    assert.equal(loaded.groupReason, 'Команда про инфраструктуру.')
    assert.match(loaded.groupDescription, /Инженер по контейнеризации/u)
  })

  await test('expert proposal chooses a matching group and describes the new roster and description', () => {
    const data = seedData()
    const platform = data.groups.find((group) => group.id === 'seed-group-platform')
    assert.ok(platform !== undefined)
    const docker = {
      kind: 'expert', name: 'Док — Инженер по контейнеризации', role: 'Инженер по контейнеризации',
      direction: 'DevOps / инфраструктура', reason: 'Не было специалиста по контейнерам и Docker.',
    }
    const chosen = chooseGroupForExpert(docker, data.groups, data.experts)
    assert.equal(chosen?.id, 'seed-group-platform')
    const proposal = proposeGroupForExpert(docker, data.groups, data.experts)
    assert.equal(proposal.groupId, 'seed-group-platform')
    assert.equal(proposal.groupName, 'Архитектура и платформа')
    assert.match(proposal.groupReason, /DevOps/u)
    assert.match(proposal.groupDescription, /Инженер по контейнеризации/u)
    assert.match(proposal.groupDescription, /Новый участник/u)
    // The model's explicit pick wins when it points to an existing group.
    const picked = proposeGroupForExpert({ ...docker, groupName: 'Разработка игр', groupReason: 'Нужны игры.' }, data.groups, data.experts)
    assert.equal(picked.groupId, 'seed-group-games')
    assert.match(picked.groupReason, /Нужны игры/u)
    assert.match(picked.groupDescription, /Инженер по контейнеризации/u)
    // Roster and description update: role joins the «Состав» line and the note names the expert.
    const update = buildGroupUpdate(platform, { id: 'new-container-expert', name: 'Док — Инженер по контейнеризации', role: 'Инженер по контейнеризации' }, 'Не было специалиста по контейнерам.')
    assert.ok(update.expertIds.includes('new-container-expert'))
    assert.equal(update.expertIds.length, platform.expertIds.length + 1)
    assert.match(update.description, /- \*\*Состав:\*\*.*Инженер по контейнеризации/u)
    assert.match(update.description, /Док — Инженер по контейнеризации/u)
    assert.match(buildUpdatedGroupDescription(platform, { name: 'Док — Инженер по контейнеризации', role: 'Инженер по контейнеризации' }), /Новый участник/u)
    // Repeating the same update is idempotent.
    const again = buildGroupUpdate({ ...platform, description: update.description, expertIds: update.expertIds }, { id: 'new-container-expert', name: 'Док — Инженер по контейнеризации', role: 'Инженер по контейнеризации' }, 'Не было специалиста по контейнерам.')
    assert.equal(again.description, update.description)
    assert.deepEqual(again.expertIds, update.expertIds)
    // Nothing relevant — no forced group.
    assert.equal(chooseGroupForExpert({ kind: 'expert', name: 'Кто-то — Мастер редких дел', role: 'Мастер редких дел', direction: 'Новое направление', reason: 'Разовое пожелание' }, data.groups, data.experts), null)
  })

  await test('accepting an expert proposal creates the expert and applies the group roster and description', async () => {
    const directory = join(temp, 'accept-group')
    const file = join(directory, 'data.json')
    const store = createStore({ file, log: { info() {}, warn() {} } })
    const suggestions = createSuggestionStore({ file: join(directory, 'suggestions.json') })
    const added = suggestions.add({
      kind: 'expert', name: 'Док — Инженер по контейнеризации', role: 'Инженер по контейнеризации',
      direction: 'DevOps / инфраструктура', reason: 'Не было специалиста по контейнерам и Docker.',
      groupId: 'seed-group-platform', groupName: 'Архитектура и платформа', groupReason: 'Команда про инфраструктуру.',
      groupDescription: 'Предпросмотр обновлённого описания.',
    })
    assert.equal(added.added, true)
    const before = store.state()
    const view = await dispatch(null, store, null, null, null, suggestions, 'suggestion.accept', { id: added.suggestion.id })
    const after = store.state()
    const created = after.experts.find((entry) => !before.experts.some((old) => old.id === entry.id))
    assert.ok(created !== undefined, 'new expert created')
    assert.equal(created.origin, 'auto')
    const group = after.groups.find((entry) => entry.id === 'seed-group-platform')
    assert.ok(group.expertIds.includes(created.id), 'new expert added to the group roster')
    assert.match(group.description, /Инженер по контейнеризации/u, 'role added to the group description')
    assert.match(group.description, /Новый участник/u)
    assert.equal(view.suggestions.length, 0, 'accepted proposal removed from the list')
    assert.equal(suggestions.list().length, 0)
  })

  await test('a Docker task without a container expert becomes a concrete proposal', () => {
    const data = seedData()
    const handoff = routeDelegation({
      task: 'Поднять Docker: собрать образ, описать compose и развернуть контейнеры приложения',
      experts: data.experts,
      groups: data.groups,
      fromId: 'seed-architect',
      coordinator: 'seed-solution-architect',
      specialist: '',
      team: '',
    })
    assert.equal(handoff.kind, 'proposal')
    assert.equal(handoff.needsConfirmation, true)
    assert.match(handoff.proposal.name, /Инженер по контейнеризации/u)
    assert.equal(handoff.proposal.direction, 'DevOps / инфраструктура')
  })
} finally {
  rmSync(temp, { recursive: true, force: true })
}

const failed = checks.filter((entry) => !entry.ok)
if (failed.length > 0) {
  console.error(`\n${failed.length} growth check(s) failed, ${checks.length - failed.length} passed`)
  process.exitCode = 1
} else {
  console.log(`\nAll ${checks.length} growth checks passed`)
}
