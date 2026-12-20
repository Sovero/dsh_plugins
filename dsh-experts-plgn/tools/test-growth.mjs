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
  MAX_SUGGESTIONS,
  buildGapPrompt,
} from '../suggestions.js'
import { seedData } from '../store.js'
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
    const parsed = parseGapSuggestions(JSON.stringify({
      suggestions: [
        { kind: 'expert', name: 'Док — Docker-инженер', direction: 'DevOps / инфраструктура', role: 'Docker-инженер', reason: 'Нет специалиста по контейнерам.', description: 'Ты — Docker-инженер.' },
        { kind: 'team', name: 'Контейнерная платформа', reason: 'Нужны роли для контейнеров.', memberNames: ['Док'] },
        { kind: 'expert', name: 'Третья — Лишняя', reason: 'x' },
        { name: '' },
      ],
    }))
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].kind, 'expert')
    assert.equal(parsed[1].kind, 'team')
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
