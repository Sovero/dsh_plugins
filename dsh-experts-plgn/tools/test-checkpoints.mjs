// Intermediate-result (checkpoint) tests for dsh_experts_plgn.
// usage: node tools/test-checkpoints.mjs
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CHECKPOINT_MAX_CHARS, GROUP_CHECKPOINT, checkpointFor, checkpointInstruction, cleanArtifact } from '../checkpoints.js'
import { buildRolePrompt } from '../role-prompt.js'
import { createRoleStore } from '../roles.js'
import { seedData, sanitizeData, createStore } from '../store.js'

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
const root = mkdtempSync(join(tmpdir(), 'dsh-experts-checkpoints-test-'))

try {
  await test('every shipped expert and team resolves to a non-empty specialty checkpoint', () => {
    const data = seedData()
    for (const expert of data.experts) {
      const spec = checkpointFor(expert)
      assert.ok(typeof spec === 'string' && spec.length > 20, `empty checkpoint for ${expert.id}`)
    }
    for (const group of data.groups) {
      assert.ok(checkpointFor(group, 'group').length > 20)
    }
    assert.equal(GROUP_CHECKPOINT.length > 20, true)
  })

  await test('key specialties receive matching intermediate-result formats', () => {
    const data = seedData()
    const byId = new Map(data.experts.map((entry) => [entry.id, entry]))
    const wireframe = /ASCII-набросок|вайрфрейм|SVG-набросок/u
    const code = /\+N\/−M строк|изменённые файлы|Сводка кода/u
    const drawing = /SVG-скетч|рисунок|раскадровк|палитра/u
    assert.match(checkpointFor(byId.get('seed-frontend')), wireframe)
    assert.match(checkpointFor(byId.get('seed-frontend')), /ASCII-набросок блоков/u)
    assert.match(checkpointFor(byId.get('seed-backend-python')), code)
    assert.match(checkpointFor(byId.get('seed-backend-python')), /\+N\/−M/u)
    assert.match(checkpointFor(byId.get('seed-system-analyst')), /Мини-схема или таблица/u)
    assert.match(checkpointFor(byId.get('seed-qa-manual')), /Мини-отчёт проверки/u)
    assert.match(checkpointFor(byId.get('seed-tech-writer')), /Мини-макет документа/u)
    const designer = data.experts.find((entry) => entry.name === 'София — Продуктовый дизайнер')
    assert.ok(designer !== undefined)
    assert.match(checkpointFor(designer), /ASCII-набросок блоков/u)
    const artist = data.experts.find((entry) => entry.name === 'Алиса — 3D-художник')
    assert.ok(artist !== undefined)
    assert.match(checkpointFor(artist), drawing)
    assert.match(checkpointFor(artist), /SVG-скетч|ASCII-набросок/u)
    const gameDesigner = data.experts.find((entry) => entry.name === 'Маргарита — Геймдизайнер')
    assert.ok(gameDesigner !== undefined)
    assert.match(checkpointFor(gameDesigner), /Мини-схема механики|ASCII-карта/u)
  })

  await test('explicit catalog checkpoint overrides the derived one; fallback covers unknown roles', () => {
    assert.equal(checkpointFor({ name: 'Анна — Backend', direction: 'Backend', checkpoint: 'Показать diffstat и 1 пример вызова.' }), 'Показать diffstat и 1 пример вызова.')
    assert.equal(checkpointFor({ name: 'Группа', checkpoint: 'Своя сводка команды.' }, 'group'), 'Своя сводка команды.')
    assert.match(checkpointFor({ name: 'Неизвестный мудрец', direction: 'Космос', description: 'Просто роль.' }), /Короткий промежуточный итог/u)
    assert.equal(checkpointFor(null), checkpointFor(null))
  })

  await test('cleanArtifact keeps line structure, trims noise and bounds the size', () => {
    const sketch = '┌─────────┐\r\n│ Шапка   │   \r\n├─────────┤\r\n│ Карточка│\r\n└─────────┘\r\n\r\n\r\n\r\n+ 12 строк'
    const cleaned = cleanArtifact(sketch)
    assert.equal(cleaned.split('\n').length, 7, 'CRLF normalizes and long blank runs collapse to one blank line')
    assert.ok(cleaned.includes('└─────────┘\n\n+ 12 строк'))
    assert.ok(cleaned.includes('┌─────────┐\n│ Шапка   │'))
    assert.ok(!cleaned.includes('   \n'), 'trailing spaces are removed')
    assert.equal(cleanArtifact(''), '')
    assert.equal(cleanArtifact(123), '')
    const long = cleanArtifact('x'.repeat(2000))
    assert.equal(long.length, CHECKPOINT_MAX_CHARS)
    assert.ok(long.endsWith('…'))
  })

  await test('checkpoint instruction differs for inline expert, team and summoned subagent', () => {
    const inline = checkpointInstruction('Diffstat: файлы, +N/−M строк.')
    assert.match(inline, /action `work`/u)
    assert.match(inline, /`artifact`/u)
    assert.match(inline, /600/u)
    assert.match(inline, /Статус: в работе/u)
    assert.match(inline, /Сделано:/u)
    assert.match(inline, /Дальше:/u)
    assert.match(inline, /Артефакт:/u)
    assert.match(inline, /Статус: выполнено/u)
    const summoned = checkpointInstruction('ASCII-набросок экрана.', { summoned: true })
    assert.match(summoned, /final report/u)
    assert.match(summoned, /action `work`/u, 'a summoned expert publishes its artifact upward')
    assert.match(summoned, /publish the compact artifact upward/u)
    assert.match(summoned, /no `agent`/u)
    assert.match(summoned, /Статус: в работе/u)
    assert.match(summoned, /Статус: выполнено/u)
    const team = checkpointInstruction(GROUP_CHECKPOINT, { group: true })
    assert.match(team, /Intermediate result of the team/u)
    assert.match(team, /action `work`/u)
    assert.match(team, /`artifact`/u)
    assert.match(team, /Статус: в работе/u)
    assert.match(team, /Статус: выполнено/u)
  })

  await test('role prompt carries the checkpoint instruction for expert and team', () => {
    const expert = { id: 'e1', name: 'Илья — Frontend', direction: 'Frontend', description: 'Ты — frontend.' }
    const prompt = buildRolePrompt({ kind: 'expert', expert }, {})
    assert.match(prompt, /Intermediate result of your specialty/u)
    assert.match(prompt, /ASCII-набросок/u)
    assert.match(prompt, /`artifact`/u)
    const summoned = buildRolePrompt({ kind: 'expert', expert }, { summoned: true })
    assert.match(summoned, /Статус: в работе/u)
    assert.match(summoned, /### Итог/u)
    const custom = buildRolePrompt({ kind: 'expert', expert: { ...expert, checkpoint: 'Показать 3 строки кода и число тестов.' } }, {})
    assert.match(custom, /Показать 3 строки кода и число тестов/u)
    const group = { id: 'g1', name: 'Команда', description: 'Ты — руководитель.' }
    const teamPrompt = buildRolePrompt({ kind: 'group', group, members: [{ id: 'e1', name: 'Илья', direction: 'Frontend', description: 'x' }] }, {})
    assert.match(teamPrompt, /Intermediate result of the team/u)
    assert.match(teamPrompt, /Мини-сводка команды/u)
  })

  await test('catalog keeps an explicit checkpoint through sanitize, save and reload', () => {
    const sanitized = sanitizeData({
      experts: [{ id: 'x', name: 'X', direction: 'QA', description: '', checkpoint: '  Показать 2 проверки и результат.  ' }],
      groups: [{ id: 'g', name: 'G', description: '', expertIds: ['x'], checkpoint: 'Сводка команды.' }],
    })
    assert.equal(sanitized.experts[0].checkpoint, 'Показать 2 проверки и результат.')
    assert.equal(sanitized.groups[0].checkpoint, 'Сводка команды.')
    assert.equal(sanitizeData({ experts: [{ id: 'y', name: 'Y', direction: 'QA', description: '' }], groups: [] }).experts[0].checkpoint, '')
    const file = join(root, 'catalog', 'data.json')
    const store = createStore({ file, log: silent })
    const expert = store.state().experts[0]
    const updated = store.saveExpert({ id: expert.id, name: expert.name, direction: expert.direction, description: expert.description, checkpoint: 'Свой промежуточный итог.' })
    assert.equal(updated.experts.find((entry) => entry.id === expert.id).checkpoint, 'Свой промежуточный итог.')
    const reopened = createStore({ file, log: silent })
    assert.equal(reopened.state().experts.find((entry) => entry.id === expert.id).checkpoint, 'Свой промежуточный итог.')
    const kept = reopened.saveExpert({ id: expert.id, name: expert.name, direction: expert.direction, description: expert.description })
    assert.equal(kept.experts.find((entry) => entry.id === expert.id).checkpoint, 'Свой промежуточный итог.', 'editing other fields keeps the checkpoint')
    const group = reopened.state().groups[0]
    const groupUpdated = reopened.saveGroup({ id: group.id, name: group.name, description: group.description, expertIds: group.expertIds, checkpoint: 'Командный итог.' })
    assert.equal(groupUpdated.groups.find((entry) => entry.id === group.id).checkpoint, 'Командный итог.')
  })

  await test('worker artifact survives roles.json round-trip and is cleaned', () => {
    const file = join(root, 'roles.json')
    const roles = createRoleStore({ file, log: silent })
    roles.setWorkers('session-1', [{ expertId: 'e1', since: new Date().toISOString(), note: 'верстаю', artifact: '┌───┐\n│ UI│\n└───┘' }])
    const reopened = createRoleStore({ file, log: silent })
    const workers = reopened.workers('session-1')
    assert.equal(workers.length, 1)
    assert.equal(workers[0].artifact, '┌───┐\n│ UI│\n└───┘')
    assert.equal(workers[0].note, 'верстаю')
  })
} finally {
  const failed = checks.filter((entry) => !entry.ok)
  if (failed.length > 0) {
    console.error(`\n${failed.length} checkpoint check(s) failed, ${checks.length - failed.length} passed`)
    process.exitCode = 1
  } else {
    console.log(`\nAll ${checks.length} checkpoint checks passed`)
  }
}
