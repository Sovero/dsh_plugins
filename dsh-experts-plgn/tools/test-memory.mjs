// Memory notebook tests for dsh_experts_plgn.
// usage: node tools/test-memory.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createMemoryStore, experienceFromReport, MEMORY_LIMITS, normalizeProject } from '../memory.js'
import { buildRolePrompt } from '../role-prompt.js'
import { createStore, sanitizeData, seedData } from '../store.js'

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

const silent = { info() {}, warn() {} }
const root = mkdtempSync(join(tmpdir(), 'dsh-experts-memory-test-'))
const PROJECT = normalizeProject('C:/Projects/Demo')
const OTHER = normalizeProject('C:/Projects/Other')

try {
  await test('memory store saves, deduplicates and recalls notes', () => {
    const file = join(root, 'basic', 'memory.json')
    const memory = createMemoryStore({ file, log: silent })
    const first = memory.remember('expert', 'e1', { text: 'Проект использует pnpm.', kind: 'fact', project: 'C:/Projects/Demo', sourceSessionId: 's1' })
    assert.equal(first.deduplicated, false)
    assert.equal(first.entry.scope, 'project')
    assert.equal(first.entry.project, PROJECT)
    const again = memory.remember('expert', 'e1', { text: '  Проект использует   pnpm. ', project: 'C:/Projects/Demo' })
    assert.equal(again.deduplicated, true)
    assert.equal(again.entry.id, first.entry.id)
    assert.equal(memory.remember('expert', 'e1', { text: 'Always check migrations.', scope: 'global', pinned: true }).entry.scope, 'global')
    assert.equal(memory.list('expert', 'e1').length, 2)
    assert.equal(memory.recall('expert', 'e1', { query: 'pnpm' }).length, 1)
    assert.equal(memory.recall('expert', 'e1', { query: 'migrations' })[0].pinned, true)
    assert.equal(memory.recall('expert', 'e1', { query: 'nothing-like-this' }).length, 0)
    assert.throws(() => memory.remember('expert', 'e1', { text: '' }), (error) => error.code === 'text-required')
    assert.throws(() => memory.remember('expert', 'e1', { text: 'x'.repeat(MEMORY_LIMITS.noteChars + 1) }), (error) => error.code === 'too-long')
    assert.throws(() => memory.remember('expert', 'e1', { text: 'no project note' }), (error) => error.code === 'project-unavailable')
    assert.ok(existsSync(file))
    assert.deepEqual(readdirSync(join(root, 'basic')), ['memory.json'], 'no temporary file survives')
  })

  await test('forget removes one entry, purge removes the whole notebook', () => {
    const memory = createMemoryStore({ file: join(root, 'forget', 'memory.json'), log: silent })
    const note = memory.remember('group', 'g1', { text: 'Team rule one.', scope: 'global' }).entry
    memory.remember('group', 'g1', { text: 'Team rule two.', scope: 'global' })
    memory.forget('group', 'g1', note.id)
    assert.equal(memory.list('group', 'g1').length, 1)
    assert.throws(() => memory.forget('group', 'g1', 'missing'), (error) => error.code === 'not-found')
    memory.purge('group', 'g1')
    assert.equal(memory.list('group', 'g1').length, 0)
  })

  await test('participation log is automatic, deduplicated, capped and never injected', () => {
    const memory = createMemoryStore({ file: join(root, 'log', 'memory.json'), log: silent, limits: { maxLogs: 2 } })
    memory.logParticipation('expert', 'e1', { sessionId: 's1', task: 'Fix bug A', mode: 'inline', project: 'C:/Projects/Demo' })
    memory.logParticipation('expert', 'e1', { sessionId: 's1', task: 'Fix bug A', mode: 'inline', project: 'C:/Projects/Demo' })
    assert.equal(memory.list('expert', 'e1').filter((entry) => entry.type === 'log').length, 1)
    memory.logParticipation('expert', 'e1', { sessionId: 's2', task: 'Fix bug B', mode: 'subagent', project: 'C:/Projects/Demo' })
    memory.logParticipation('expert', 'e1', { sessionId: 's3', task: 'Fix bug C', mode: 'subagent', project: 'C:/Projects/Demo' })
    const logs = memory.list('expert', 'e1').filter((entry) => entry.type === 'log')
    assert.equal(logs.length, 2)
    assert.ok(logs.some((entry) => entry.text === 'Fix bug B'))
    assert.ok(logs.some((entry) => entry.text === 'Fix bug C'))
    assert.equal(memory.recall('expert', 'e1', { query: 'bug', includeLog: true }).length, 2)
    assert.equal(memory.recall('expert', 'e1', { query: 'bug' }).length, 0)
    assert.equal(memory.renderBlock({ targetKind: 'expert', targetId: 'e1', project: PROJECT }), '', 'log alone gives no prompt block')
  })

  await test('automatic experience capture stores a bounded project note', () => {
    const memory = createMemoryStore({ file: join(root, 'experience', 'memory.json'), log: silent })
    assert.equal(memory.captureExperience('expert', 'e1', { text: 'Learned something.', project: '', sessionId: 's1', mode: 'inline' }), null)
    const saved = memory.captureExperience('expert', 'e1', { text: 'Learned something useful about the build.', project: 'C:/Projects/Demo', sessionId: 's1', mode: 'inline' })
    assert.ok(saved !== null)
    assert.equal(saved.entry.kind, 'experience')
    assert.equal(saved.entry.project, PROJECT)
    const block = memory.renderBlock({ targetKind: 'expert', targetId: 'e1', project: PROJECT })
    assert.match(block, /Memory of this expert/u)
    assert.match(block, /experience/u)
    assert.match(block, /Learned something useful/u)
  })

  await test('prompt block filters by project, respects pinned and task relevance, stays within budget', () => {
    const memory = createMemoryStore({ file: join(root, 'render', 'memory.json'), log: silent })
    memory.remember('expert', 'e1', { text: 'Project fact about pytest.', project: 'C:/Projects/Demo' })
    memory.remember('expert', 'e1', { text: 'Other project secret fact.', project: 'C:/Projects/Other' })
    memory.remember('expert', 'e1', { text: 'Global preference: concise answers.', scope: 'global', pinned: true })
    memory.remember('expert', 'e2', { text: 'Notebook of another expert.', scope: 'global' })
    const full = memory.renderBlock({ targetKind: 'expert', targetId: 'e1', label: 'Анна', project: 'C:/Projects/Demo' })
    assert.match(full, /Memory of this expert — Анна/u)
    assert.match(full, /Global preference/u)
    assert.match(full, /Project fact about pytest/u)
    assert.ok(!full.includes('Other project secret'))
    assert.ok(!full.includes('Notebook of another expert'))
    const inOther = memory.renderBlock({ targetKind: 'expert', targetId: 'e1', project: 'C:/Projects/Other' })
    assert.ok(!inOther.includes('Project fact about pytest'))
    assert.ok(inOther.includes('Other project secret'))
    assert.ok(inOther.includes('Global preference'))
    const relevant = memory.renderBlock({ targetKind: 'expert', targetId: 'e1', project: PROJECT, taskText: 'pytest failure' })
    assert.match(relevant, /Project fact about pytest/u)
    assert.match(relevant, /Global preference/u)
    const irrelevant = memory.renderBlock({ targetKind: 'expert', targetId: 'e1', project: PROJECT, taskText: 'design logo' })
    assert.ok(!irrelevant.includes('Project fact about pytest'), 'non-pinned note without overlap is skipped for a task read')
    assert.match(irrelevant, /Global preference/u)
    const small = memory.renderBlock({ targetKind: 'expert', targetId: 'e1', project: PROJECT, budget: 260 })
    assert.ok(small.length <= 260)
    assert.match(small, /Global preference/u)
    assert.equal(memory.renderBlock({ targetKind: 'group', targetId: 'g1', project: PROJECT }), '')
  })

  await test('archived notes leave the prompt, stay in recall with includeArchived', () => {
    const memory = createMemoryStore({ file: join(root, 'cap', 'memory.json'), log: silent, limits: { maxNotes: 2 } })
    memory.remember('expert', 'e1', { text: 'First note old.', scope: 'global' })
    memory.remember('expert', 'e1', { text: 'Second note.', scope: 'global' })
    memory.remember('expert', 'e1', { text: 'Third note new.', scope: 'global' })
    assert.equal(memory.counts('expert', 'e1').notes, 2)
    assert.equal(memory.counts('expert', 'e1').archived, 1)
    assert.ok(!memory.renderBlock({ targetKind: 'expert', targetId: 'e1' }).includes('First note old'))
    assert.equal(memory.recall('expert', 'e1').length, 2)
    assert.equal(memory.recall('expert', 'e1', { includeArchived: true, query: 'First' }).length, 1)
  })

  await test('corrupt memory file is moved aside and the store recovers', () => {
    const dir = join(root, 'corrupt')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'memory.json')
    writeFileSync(file, '{ definitely not json', 'utf8')
    const memory = createMemoryStore({ file, log: silent })
    assert.equal(memory.list('expert', 'e1').length, 0)
    memory.remember('expert', 'e1', { text: 'After recovery.', scope: 'global' })
    assert.equal(memory.list('expert', 'e1').length, 1)
    assert.equal(readdirSync(dir).filter((name) => name.includes('.corrupt-')).length, 1)
  })

  await test('experienceFromReport strips the role header and bounds the note', () => {
    assert.equal(experienceFromReport(''), '')
    assert.equal(experienceFromReport('**Анна — Backend-разработчик (Python)**\n\nГотово: тесты зелёные.'), 'Готово: тесты зелёные.')
    const long = `**Максим — Backend**\n\n${'Вступление. '.repeat(30)}Вывод: важно кэшировать конфиг. ${'Детали. '.repeat(120)}`
    const summary = experienceFromReport(long)
    assert.ok(summary.length > 0 && summary.length <= MEMORY_LIMITS.noteChars)
    assert.match(summary, /Вывод: важно/u)
  })

  await test('role prompt injects memory, self-learning instruction and team guidance', () => {
    const expert = { id: 'e1', name: 'Анна — Backend', direction: 'Backend', description: 'Ты — backend.' }
    const withMemory = buildRolePrompt({ kind: 'expert', expert }, { memoryText: '## Memory of this expert — Анна\n- [lesson] X', memoryAvailable: true })
    assert.match(withMemory, /## Memory of this expert/u)
    assert.match(withMemory, /Self-learning/u)
    assert.match(withMemory, /action `remember`/u)
    assert.match(withMemory, /id `e1`/u)
    const summoned = buildRolePrompt({ kind: 'expert', expert }, { memoryText: '## Memory of this expert — Анна\n- [lesson] X', memoryAvailable: true, summoned: true })
    assert.match(summoned, /## Memory of this expert/u)
    assert.ok(!/Self-learning/u.test(summoned), 'summoned child keeps memory context but is not told to self-learn')
    const disabled = buildRolePrompt({ kind: 'expert', expert }, { memoryAvailable: false })
    assert.ok(!/Memory of this expert/u.test(disabled))
    assert.ok(!/Self-learning/u.test(disabled))
    const group = { id: 'g1', name: 'Команда', description: 'Ты — руководитель.' }
    const teamPrompt = buildRolePrompt({ kind: 'group', group, members: [{ id: 'e1', name: 'Анна', direction: 'Backend', description: 'x' }] }, { memoryText: '## Memory of this team — Команда\n- [decision] Y', memoryAvailable: true })
    assert.match(teamPrompt, /## Memory of this team/u)
    assert.match(teamPrompt, /action `recall`/u)
    assert.match(teamPrompt, /with `remember`, id `g1`/u)
  })

  await test('catalog memory is one global switch, defaults on, persists and ignores legacy per-role flags', () => {
    const seeded = seedData()
    assert.equal(seeded.memoryEnabled, true)
    assert.ok(seeded.experts.every((entry) => !('memoryEnabled' in entry)), 'per-expert switches are gone')
    assert.ok(seeded.groups.every((entry) => !('memoryEnabled' in entry)), 'per-team switches are gone')
    const sanitized = sanitizeData({
      experts: [{ id: 'x', name: 'X', direction: 'QA', description: '', enabled: false, memoryEnabled: false }],
      groups: [{ id: 'g', name: 'G', description: '', expertIds: [], memoryEnabled: false }],
      memoryEnabled: false,
    })
    assert.equal(sanitized.memoryEnabled, false)
    assert.equal('memoryEnabled' in sanitized.experts[0], false)
    assert.equal(sanitizeData({ experts: [{ id: 'y', name: 'Y', direction: 'QA', description: '' }], groups: [] }).memoryEnabled, true)
    assert.equal(sanitizeData({
      experts: [{ id: 'z', name: 'Z', direction: 'QA', description: '', memoryEnabled: false }],
      groups: [],
    }).memoryEnabled, true, 'legacy per-role flags do not disable the global switch')
    const file = join(root, 'store', 'data.json')
    const store = createStore({ file, log: silent })
    const first = store.state().experts[0]
    const off = store.setMemoryEnabled(false)
    assert.equal(off.memoryEnabled, false)
    assert.equal(off.experts.find((entry) => entry.id === first.id).enabled, true, 'availability switch is untouched')
    const reopened = createStore({ file, log: silent })
    assert.equal(reopened.state().memoryEnabled, false)
    assert.equal(reopened.setMemoryEnabled(true).memoryEnabled, true)
    const saved = reopened.saveExpert({ id: first.id, name: 'Новое имя', direction: 'QA', description: 'Описание' })
    assert.equal(saved.memoryEnabled, true, 'editing an expert keeps the global memory switch')
  })

  await test('merging teams moves notebooks and deduplicates identical notes', () => {
    const file = join(root, 'remap', 'memory.json')
    const memory = createMemoryStore({ file, log: silent })
    const oldNote = memory.remember('group', 'old-a', { text: 'Общий урок.', scope: 'global' }).entry
    memory.remember('group', 'new-a', { text: 'Общий урок.', scope: 'global' })
    memory.remember('group', 'old-a', { text: 'Уникальный урок.', scope: 'global' })
    memory.remember('group', 'new-a', { text: 'Правило новой команды.', scope: 'global' })
    memory.remember('group', 'unrelated', { text: 'Не трогать.', scope: 'global' })
    assert.equal(memory.remapGroups({ 'old-a': 'new-a' }), 1)
    assert.equal(memory.list('group', 'old-a').length, 0, 'old notebook is removed')
    const notes = memory.list('group', 'new-a')
    assert.equal(notes.length, 3)
    assert.ok(notes.some((entry) => entry.text === oldNote.text))
    assert.ok(notes.some((entry) => entry.text === 'Уникальный урок.'))
    assert.equal(memory.list('group', 'unrelated').length, 1)
    assert.equal(memory.remapGroups({ 'old-a': 'new-a' }), 0, 'remapping is idempotent')
    const reloaded = createMemoryStore({ file, log: silent })
    assert.equal(reloaded.list('group', 'new-a').length, 3)
  })
} finally {
  const failed = checks.filter((entry) => !entry.ok)
  if (failed.length > 0) {
    console.error(`\n${failed.length} memory check(s) failed, ${checks.length - failed.length} passed`)
    process.exitCode = 1
  } else {
    console.log(`\nAll ${checks.length} memory checks passed`)
  }
}
