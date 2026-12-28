// Unit checks for dsh_experts_plgn's data layer and model-text helpers.
// Runs without the DSH runtime: `node tools/test-store.mjs`.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CatalogError,
  LIMITS,
  createStore,
  normalizeExpert,
  normalizeGender,
  inferGenderFromName,
  normalizeGroup,
  sanitizeData,
  seedData,
} from '../store.js'
import { buildImprovePrompt, sanitizeModelText } from '../improve.js'
import { createRoleStore } from '../roles.js'
import { buildRolePrompt, buildTeamTurnReminder, MAX_MEMBER_SUMMARY } from '../role-prompt.js'
import { classifyTask, routeDelegation } from '../delegation.js'
import { chooseExpertIcon, faceMatchesGender } from '../icon-catalog.js'
import { createMemoryStore } from '../memory.js'
import { createCollaborationStore } from '../collaboration.js'
import { makeExpertsTool } from '../index.js'
import {
  FINAL_CARD_TEMPLATE,
  INTERMEDIATE_CARD_TEMPLATE,
  REPORT_FORMAT_REMINDER,
  genderInstruction,
  reportFormatInstruction,
  roleGender,
} from '../report-style.js'
import { WORKBUDDY_SEED_GROUPS, WORKBUDDY_SEED_EXPERTS } from '../seed-workbuddy.js'
import { SEED_GROUPS } from '../seed-groups.js'
import { EXTRA_SEED_GROUPS } from '../seed-extra.js'
import { GAME_SEED_GROUPS } from '../seed-game.js'
import { CURATED_GROUP_REMAP } from '../seed-curated-groups.js'
import { CURATED_EXPERT_REMAP, CURATED_MERGE_AUDIT, CURATED_RETIRED_EXPERTS } from '../seed-curated-experts.js'

const silent = {}
let passed = 0
const failures = []

/** Detect UTF-16 surrogate code units that are not part of a valid pair. */
function hasLoneSurrogate(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true
      index += 1
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true
    }
  }
  return false
}

/**
 * @param {string} name
 * @param {() => void | Promise<void>} fn
 */
async function test(name, fn) {
  try {
    await fn()
    passed += 1
    console.log(`ok ${passed} - ${name}`)
  } catch (error) {
    failures.push({ name, error })
    console.error(`not ok - ${name}`)
    console.error(error)
  }
}

const root = mkdtempSync(join(tmpdir(), 'dsh-experts-test-'))

try {
  await test('seed catalog has the promised experts and groups', () => {
    const data = seedData()
    assert.equal(data.version, 13)
    assert.equal(data.seedRevision, 36)
    assert.equal(data.experts.length, 139)
    assert.equal(data.groups.length, 15, 'the catalog ships 15 curated teams without overlapping clones')
    // Hand-authored roles carry a portrait gender; the WorkBuddy import comes
    // from a catalog without gender, so its records stay neutral.
    const curated = data.experts.filter((expert) => !expert.id.startsWith('seed-wb-'))
    const imported = data.experts.filter((expert) => expert.id.startsWith('seed-wb-'))
    assert.equal(curated.length, 46, 'author roles plus two direction-level cards')
    assert.equal(imported.length, 93, 'WorkBuddy roles kept in the curated teams')
    assert.ok(curated.every((expert) => expert.gender === 'male' || expert.gender === 'female'), 'every hand-authored expert has a gender')
    assert.ok(curated.every((expert) => faceMatchesGender(expert.icon, expert.gender)), 'every hand-authored portrait matches the gender')
    assert.equal(curated.filter((expert) => expert.gender === 'female').length, 21)
    assert.equal(curated.filter((expert) => expert.gender === 'male').length, 25)
    assert.ok(imported.every((expert) => expert.gender === undefined || expert.gender === '' || expert.gender === 'male' || expert.gender === 'female'))
    assert.ok(imported.every((expert) => expert.gender === undefined || expert.gender === '' || faceMatchesGender(expert.icon, expert.gender)), 'imported portraits match the assigned gender')
    assert.ok(imported.every((expert) => /[\u0400-\u04FF]/u.test(expert.name.split(' — ')[0])), 'every imported role is named in Russian')
    assert.ok(imported.some((expert) => expert.gender === 'male') && imported.some((expert) => expert.gender === 'female'), 'both genders are represented')
    const canonicalGroups = data.groups.map((group) => [group.id, group.name, group.expertIds.length])
    assert.deepEqual(canonicalGroups, [
      ['seed-group-software-company', 'Разработка ПО', 16],
      ['seed-group-1c', 'Разработка 1С', 6],
      ['seed-group-analysts', 'Аналитика и данные', 10],
      ['seed-group-design', 'Дизайн и UX', 6],
      ['seed-group-qa', 'Качество и надёжность', 3],
      ['seed-group-platform', 'Архитектура и платформа', 13],
      ['seed-group-games', 'Разработка игр', 13],
      ['seed-group-wb-productstrategyteam', 'Продуктовая стратегия', 6],
      ['seed-group-wb-hroperationsteam', 'HR и операции', 5],
      ['seed-group-wb-empiricalresearchteam', 'Исследования и отчёты', 15],
      ['seed-group-wb-marketinggrowthteam', 'Маркетинг и рост', 15],
      ['seed-group-wb-aicontentcreatorteam', 'Контент и SEO', 14],
      ['seed-group-wb-contentdistributionteam', 'Дистрибуция и соцсети', 10],
      ['seed-group-wb-promocreatorteam', 'Видео и промо', 12],
      ['seed-group-wb-humanizepptteam', 'Презентации и документы', 11],
    ])
    assert.equal(data.groups.reduce((total, group) => total + group.expertIds.length, 0), 155, 'merged teams do not repeat shared members')
    assert.ok(data.groups.every((group) => group.expertIds.length >= 3), 'every curated team has at least three members')
    assert.ok(data.groups.every((group) => /^Ты — \*\*[^*]+\*\*/u.test(group.description)), 'each team prompt starts from its lead')
    assert.ok(data.groups.every((group) => group.description.includes('### 🚨 Правила делегирования')), 'each team prompt keeps the delegation rules')
    const importedGroups = data.groups.filter((group) => group.id.startsWith('seed-group-wb-'))
    assert.equal(importedGroups.length, 8, 'eight WorkBuddy-anchored teams survive curation')
    const removedGroupNames = [
      'Налоговый комплаенс',
      'Анализ данных Huashu',
      'Умная проверка счетов',
      'Эксперты NCRE',
      'Подбор научного журнала v3.1',
      'Контент для автопрома',
      'Makers Dev: разработка EdgeOne',
    ]
    for (const name of removedGroupNames) {
      assert.equal(data.groups.some((group) => group.name === name), false, `removed group ${name} is not seeded`)
    }
    assert.equal(data.experts.some((expert) => expert.id === 'seed-wb-m-tax-compliance-team-lead'), false, 'the solo tax role is absorbed into the security direction card')
    assert.match(data.experts.find((expert) => expert.id === 'seed-direction-security-compliance').description, /Руководитель налогового комплаенса/u)
    assert.match(data.experts.find((expert) => expert.id === 'seed-security').description, /Аудитор безопасности OWASP\+STRIDE/u)
    assert.match(data.experts.find((expert) => expert.id === 'seed-direction-global-markets').description, /Маркетолог рынка Египта/u)
    assert.ok(data.experts.every((expert) => expert.direction !== 'Зона Tencent'), 'the Tencent direction is removed')
    assert.ok(data.experts.every((expert) => !/tencent|тенсент/iu.test(`${expert.name} ${expert.direction} ${expert.description}`)), 'no Tencent expert remains')
    assert.ok(!data.experts.some((expert) => ['seed-wb-aishifu', 'seed-wb-migraqexpert'].includes(expert.id)), 'explicit (дубль) cards are removed')
    assert.ok(!data.experts.some((expert) => ['seed-wb-m-software-product-manager', 'seed-wb-m-mvp-dev-expert-team-pm', 'seed-wb-m-software-qa-engineer', 'seed-wb-m-software-architect'].includes(expert.id)), 'imported duplicates of curated roles are removed')
    const roleKey = (expert) => expert.name
      .split(' — ')
      .slice(1)
      .join(' — ')
      .replace(/\s*\(дубль\)\s*$/iu, '')
      .toLocaleLowerCase('ru')
      .replace(/ё/gu, 'е')
      .replace(/\s+/gu, ' ')
      .trim()
    const roles = data.experts.map((expert) => roleKey(expert))
    assert.equal(new Set(roles).size, roles.length, 'no duplicate role cards remain in the catalog')
    const groupNames = new Set(data.groups.map((group) => group.name))
    for (const expert of data.experts) {
      const title = roleKey(expert)
      assert.ok(title !== '', `expert ${expert.id} has a job title`)
      assert.equal(groupNames.has(title), false, `expert ${expert.id} is titled by a job, not a team name`)
    }
    for (const [id, name] of [
      ['seed-wb-m-product-director', 'Йонас — Директор по продукту'],
      ['seed-wb-m-qa', 'Элинор — QA-инженер поставки'],
      ['seed-game-qa', 'Вадим — QA-инженер игр'],
      ['seed-backend-node', 'Максим — Backend-разработчик (Node.js/TypeScript)'],
      ['seed-frontend', 'Илья — Frontend-разработчик (React)'],
      ['seed-direction-security-compliance', 'Ярослав — Руководитель «Безопасность и комплаенс»'],
      ['seed-direction-global-markets', 'Диана — Руководитель международного развития'],
    ]) {
      assert.equal(data.experts.find((expert) => expert.id === id).name, name)
    }
    for (const id of [
      'seed-wb-m-game-development-studio-team-lead',
      'seed-wb-aimeetingnotes',
      'seed-wb-kdocspptcreator',
      'seed-wb-egyptmarketing',
      'seed-wb-jinshujutableexpert',
      'seed-wb-m-gstack-qa-lead',
      'seed-wb-m-engineering-lead',
      'seed-wb-m-art-director',
      'seed-wb-kdocspdftoolbox',
      'seed-wb-ipexpert',
      'seed-wb-m-cn-pipeline-scout',
      'seed-wb-m-en-pipeline-scout',
      'seed-wb-aishifuexpert',
    ]) {
      assert.equal(data.experts.some((expert) => expert.id === id), false, `solo role ${id} is absorbed, not shipped as a separate card`)
    }
    assert.equal(CURATED_EXPERT_REMAP['seed-wb-egyptmarketing'], 'seed-direction-global-markets')
    assert.equal(CURATED_EXPERT_REMAP['seed-wb-m-engineering-lead'], 'seed-gameplay-programmer')
    assert.equal(CURATED_EXPERT_REMAP['seed-wb-kdocspptcreator'], 'seed-wb-m-humanize-ppt-team-lead')
    assert.equal(CURATED_EXPERT_REMAP['seed-wb-aimeetingnotes'], 'seed-tech-writer')
    assert.ok(Object.values(CURATED_EXPERT_REMAP).every((target) => data.experts.some((expert) => expert.id === target)), 'every absorbed role points to a shipped expert')
    assert.match(data.experts.find((expert) => expert.id === 'seed-game-producer').description, /Руководитель студии разработки игр/u)
    assert.match(data.experts.find((expert) => expert.id === 'seed-gameplay-programmer').description, /Ведущий инженер игрового движка/u)
    assert.match(data.experts.find((expert) => expert.id === 'seed-game-3d-artist').description, /Арт-директор игр/u)
    assert.match(data.experts.find((expert) => expert.id === 'seed-tech-writer').description, /Секретарь по заметкам встреч/u)
    const gameStudio = data.groups.find((group) => group.id === 'seed-group-wb-gamedevelopmentstudio')
    assert.equal(gameStudio, undefined, 'the duplicate WorkBuddy game studio team is retired')
    for (const expert of data.experts) {
      const title = roleKey(expert)
      assert.ok([...title].length <= 40, `job title fits the name field: ${expert.id} (${title})`)
      assert.equal(title.includes('…'), false, `job title is not truncated: ${expert.id} (${title})`)
    }
    assert.ok(data.experts.some((expert) => expert.id === 'seed-product-manager'))
    const aiCourseTarget = data.experts.find((expert) => expert.id === CURATED_EXPERT_REMAP['seed-wb-aishifuexpert'])
    assert.ok(aiCourseTarget !== undefined && /Продюсер AI-курсов/u.test(aiCourseTarget.description), 'the absorbed AI-course role is listed in its canonical card')
    assert.ok(imported.every((expert) => !expert.description.includes('WorkBuddy Expert Center')), 'imported briefs do not name the catalog')
    assert.ok(data.experts.some((expert) => expert.id === 'seed-premium-dev'))
    assert.ok(data.experts.some((expert) => expert.id === 'seed-game-designer'))
    assert.equal(data.experts.find((expert) => expert.id === 'seed-premium-dev').name, 'Иван — Ведущий разработчик')
    assert.equal(data.experts.find((expert) => expert.id === 'seed-game-designer').name, 'Маргарита — Геймдизайнер')
    for (const [id, name] of [
      ['seed-team-lead', 'Олег — Тимлид'],
      ['seed-cio', 'Светлана — CIO / ИТ-директор'],
      ['seed-project-manager', 'Андрей — Руководитель проекта'],
      ['seed-enterprise-architect', 'Михаил — Корпоративный архитектор'],
      ['seed-solution-architect', 'Елена — Архитектор решений'],
      ['seed-data-architect', 'Никита — Архитектор данных'],
      ['seed-integration-architect', 'Оксана — Архитектор интеграций'],
      ['seed-1c-architect', 'Дмитрий — Архитектор 1С'],
      ['seed-1c-analyst', 'Ирина — Аналитик 1С'],
      ['seed-product-manager', 'Мария — Продакт-менеджер'],
    ]) {
      const expert = data.experts.find((entry) => entry.id === id)
      assert.ok(expert !== undefined, `missing new role ${id}`)
      assert.equal(expert.name, name)
    }
    const platform = data.groups.find((group) => group.id === 'seed-group-platform')
    assert.ok(platform !== undefined, 'merged architecture and platform team exists')
    assert.equal(platform.name, 'Архитектура и платформа')
    assert.equal(platform.icon, 'group-8')
    assert.equal(platform.expertIds.length, 13)
    assert.match(platform.description, /Расширенный состав: стратегия и управление ИТ/u, 'merged team explains the absorbed roles')
    for (const id of [
      'seed-group-architecture',
      'seed-group-wb-aidatacopilot',
      'seed-group-wb-softwarecompany',
      'seed-group-wb-engineeringassuranceteam',
      'seed-group-wb-softwareworkshop',
      'seed-group-wb-designengineteam',
      'seed-group-wb-mvpdevexpertteam',
      'seed-group-wb-gamedevelopmentstudio',
      'seed-group-wb-aicodingarchitectureexpertteam',
      'seed-group-wb-gptresearcherteam',
      'seed-group-wb-marketingcampaignteam',
      'seed-group-wb-contentmonetizationteam',
      'seed-group-wb-seocontentteam',
      'seed-group-wb-socialengagementteam',
      'seed-group-wb-videogenteam',
      'seed-group-wb-videodissection',
      'seed-group-wb-openspecdocteam',
    ]) {
      assert.equal(data.groups.some((group) => group.id === id), false, `retired seed group ${id} is not shipped`)
    }
    const games = data.groups.find((group) => group.id === 'seed-group-games')
    assert.ok(games !== undefined, 'game studio team exists')
    assert.equal(games.name, 'Разработка игр')
    assert.equal(games.icon, 'group-11')
    assert.equal(games.expertIds.length, 13)
    assert.equal(data.groups.find((group) => group.id === 'seed-group-design').icon, 'group-40')
    for (const [id, name] of [
      ['seed-game-producer', 'Станислав — Продюсер игр'],
      ['seed-unity-developer', 'Денис — Unity-разработчик'],
      ['seed-unreal-developer', 'Владислав — Unreal-разработчик'],
      ['seed-gameplay-programmer', 'Глеб — Gameplay-программист'],
      ['seed-mobile-game-developer', 'Ксения — Мобильный игровой разработчик'],
      ['seed-game-network-engineer', 'Руслан — Сетевой инженер игр'],
      ['seed-game-3d-artist', 'Алиса — 3D-художник'],
      ['seed-game-technical-artist', 'Марк — Технический художник'],
      ['seed-level-designer', 'Полина — Дизайнер уровней'],
      ['seed-game-qa', 'Вадим — QA-инженер игр'],
      ['seed-game-audio-designer', 'Вера — Звуковой дизайнер'],
      ['seed-game-economy-designer', 'Семён — Экономист игр'],
    ]) {
      const expert = data.experts.find((entry) => entry.id === id)
      assert.ok(expert !== undefined, `missing game role ${id}`)
      assert.equal(expert.name, name)
    }
    assert.equal(data.groups.find((group) => group.id === 'seed-group-software-company').expertIds.length, 16)
    assert.equal(data.groups.find((group) => group.id === 'seed-group-1c').expertIds.length, 6)
    assert.equal(data.groups.find((group) => group.id === 'seed-group-design').expertIds.length, 6)
    assert.equal(data.groups.find((group) => group.id === 'seed-group-platform').expertIds.length, 13)
    assert.match(data.groups.find((group) => group.id === 'seed-group-design').description, /Ты — \*\*Руководитель студии дизайна\*\*/u)
    assert.ok(data.experts.every((expert) => /^face-(?:[1-9]|[12]\d|3[0-6])$/u.test(expert.icon)), 'every expert has a face icon')
    assert.ok(data.groups.every((group) => /^group-(?:[1-9]|[1-3]\d|4[0-8])$/u.test(group.icon)), 'every group has a group icon')
    assert.ok(data.experts.every((expert) => expert.name.includes(' — ')), 'seed names pair a person with a specialty')
    assert.ok(data.experts.every((expert) => expert.id.startsWith('seed-')))
    assert.ok(data.experts.every((expert) => expert.enabled === true))
    assert.ok(data.groups.every((group) => group.enabled === true))
    assert.ok(data.groups.every((group) => group.id.startsWith('seed-group-')))
    const ids = new Set(data.experts.map((expert) => expert.id))
    assert.equal(ids.size, data.experts.length, 'seed expert ids must be unique')
    const names = new Set(data.experts.map((expert) => expert.name))
    assert.equal(names.size, data.experts.length, 'seed expert names must be unique')
    for (const group of data.groups) {
      assert.ok(group.expertIds.length > 0, `${group.name} must have members`)
      for (const id of group.expertIds) assert.ok(ids.has(id), `${group.name} references unknown ${id}`)
    }
    for (const expert of data.experts) {
      assert.ok(expert.name.trim() !== '')
      assert.ok(expert.direction.trim() !== '')
      assert.ok(expert.description.length >= 100, `${expert.name} needs a substantive description`)
      assert.ok(expert.description.length <= LIMITS.description)
    }
    // The selected role briefs are full personas, not one-line summaries.
    const rich = data.experts.filter((expert) => expert.description.length >= 1000)
    assert.ok(rich.length >= 10, `expected rich role briefs, got ${rich.length}`)
    assert.match(data.experts.find((expert) => expert.id === 'seed-premium-dev').description, /Ты — \*\*Ведущий разработчик\*\*/u)
    assert.match(data.experts.find((expert) => expert.id === 'seed-game-designer').description, /Ты — \*\*GameDesigner\*\*/u)
    // Interest areas requested by the user must be represented.
    const directions = new Set(data.experts.map((expert) => expert.direction))
    for (const required of ['Backend', 'Аналитика', '1С', 'Дизайн', 'QA / тестирование', 'Управление', 'Архитектура', 'Разработка игр']) {
      assert.ok(directions.has(required), `missing direction ${required}`)
    }
  })

  await test('normalizeExpert validates and trims every field', () => {
    assert.deepEqual(normalizeExpert({ name: '  Имя  ', direction: ' Backend ', description: ' текст ' }), {
      name: 'Имя',
      direction: 'Backend',
      description: 'текст',
    })
    assert.equal(normalizeExpert({ name: 'Имя', direction: ' игровой аудиодизайн ', description: 'текст' }).direction, 'Игровой аудиодизайн', 'direction starts with a capital letter')
    assert.throws(() => normalizeExpert({ name: '', direction: 'Backend' }), (error) => error instanceof CatalogError && error.code === 'name-required')
    assert.throws(() => normalizeExpert({ name: 'Имя', direction: '' }), (error) => error.code === 'direction-required')
    assert.throws(() => normalizeExpert({ name: 'Имя', direction: 'Backend', description: 'x'.repeat(LIMITS.description + 1) }), (error) => error.code === 'description-too-long')
  })

  await test('normalizeGroup dedupes members and rejects an empty name', () => {
    const group = normalizeGroup({ name: ' Команда ', description: '', expertIds: ['a', 'a', 'b', 7, ''] })
    assert.deepEqual(group, { name: 'Команда', description: '', expertIds: ['a', 'b'] })
    assert.throws(() => normalizeGroup({ name: '  ' }), (error) => error.code === 'name-required')
  })

  await test('first open seeds the JSON document', () => {
    const file = join(root, 'fresh', 'data.json')
    const store = createStore({ file, log: silent })
    const state = store.state()
    assert.equal(state.experts.length, 139)
    assert.equal(state.groups.length, 15)
    assert.ok(existsSync(file))
    const onDisk = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(onDisk.version, 13)
    assert.equal(onDisk.seedRevision, 36)
    assert.equal(onDisk.experts.length, 139)
    assert.deepEqual(readdirSync(join(root, 'fresh')), ['data.json'], 'no temporary files may survive a write')
  })

  await test('every seeded and stored id starts with a letter', () => {
    const store = createStore({ file: join(root, 'ids', 'data.json'), log: silent })
    const state = store.state()
    assert.ok(state.experts.every((expert) => /^[A-Za-z]/u.test(expert.id)), 'expert ids start with a letter')
    assert.ok(state.groups.every((group) => /^[A-Za-z]/u.test(group.id)), 'group ids start with a letter')
  })

  await test('an id that starts with a digit is replaced on load', () => {
    const dir = join(root, 'numeric-id')
    mkdirSync(dir, { recursive: true })
    const file = join(dir, 'data.json')
    writeFileSync(file, JSON.stringify({
      version: 10,
      seedRevision: 36,
      experts: [{ id: '1-staryj', name: 'Старый эксперт', direction: 'Backend', description: 'Проверка id.', icon: 'face-1', enabled: true }],
      groups: [],
    }), 'utf8')
    const state = createStore({ file, log: silent }).state()
    const expert = state.experts.find((entry) => entry.name === 'Старый эксперт')
    assert.ok(expert !== undefined)
    assert.match(expert.id, /^[A-Za-z]/u, 'numeric id is replaced instead of kept')
  })

  await test('experts can be created, updated and deleted', () => {
    const file = join(root, 'crud', 'data.json')
    const store = createStore({ file, log: silent })
    const created = store.saveExpert({ name: 'Тест Тестов', direction: 'Backend', description: 'Пишет тесты.' })
    assert.equal(created.experts.length, 140)
    const newExpert = created.experts[0]
    assert.equal(newExpert.name, 'Тест Тестов')
    assert.ok(newExpert.id !== undefined && !newExpert.id.startsWith('seed-'))
    assert.match(newExpert.id, /^[A-Za-z]/u, 'expert id must start with a letter: delegation passes it as a tool argument')
    assert.match(newExpert.icon, /^face-(?:[1-9]|[12]\d|3[0-6])$/u, 'new expert gets a default face icon')

    const updated = store.saveExpert({ id: newExpert.id, name: 'Тест Обновлённый', direction: 'Backend', icon: 'face-7', description: 'Пишет и ревьюит тесты.' })
    assert.equal(updated.experts.length, 140)
    assert.equal(updated.experts.find((expert) => expert.id === newExpert.id).name, 'Тест Обновлённый')
    assert.equal(updated.experts.find((expert) => expert.id === newExpert.id).icon, 'face-7')

    const deleted = store.deleteExpert(newExpert.id)
    assert.equal(deleted.experts.length, 139)
    assert.equal(deleted.experts.some((expert) => expert.id === newExpert.id), false)
    assert.throws(() => store.deleteExpert(newExpert.id), (error) => error.code === 'not-found')
  })

  await test('deleting an expert prunes every group membership', () => {
    const file = join(root, 'prune', 'data.json')
    const store = createStore({ file, log: silent })
    const before = store.state()
    assert.ok(before.groups.some((group) => group.expertIds.includes('seed-qa-manual')))
    const after = store.deleteExpert('seed-qa-manual')
    assert.equal(after.groups.some((group) => group.expertIds.includes('seed-qa-manual')), false)
    assert.equal(after.experts.some((expert) => expert.id === 'seed-qa-manual'), false)
  })

  await test('groups can be created, updated and deleted; unknown members are dropped', () => {
    const file = join(root, 'groups', 'data.json')
    const store = createStore({ file, log: silent })
    const state = store.state()
    const memberIds = state.experts.slice(0, 2).map((expert) => expert.id)
    const created = store.saveGroup({
      name: 'Тестовая группа',
      description: 'Для проверки.',
      expertIds: [...memberIds, 'ghost-id'],
    })
    const group = created.groups.find((entry) => entry.name === 'Тестовая группа')
    assert.ok(group !== undefined)
    assert.match(group.id, /^[A-Za-z]/u, 'group id must start with a letter')
    assert.deepEqual(group.expertIds, memberIds)
    assert.match(group.icon, /^group-(?:[1-9]|[1-3]\d|4[0-8])$/u, 'new group gets a default group icon')

    const updated = store.saveGroup({ id: group.id, name: 'Тестовая группа 2', icon: 'group-3', description: 'Обновлено.', expertIds: [memberIds[0]] })
    assert.equal(updated.groups.find((entry) => entry.id === group.id).name, 'Тестовая группа 2')
    assert.equal(updated.groups.find((entry) => entry.id === group.id).icon, 'group-3')
    assert.deepEqual(updated.groups.find((entry) => entry.id === group.id).expertIds, [memberIds[0]])

    const deleted = store.deleteGroup(group.id)
    assert.equal(deleted.groups.some((entry) => entry.id === group.id), false)
    assert.throws(() => store.deleteGroup(group.id), (error) => error.code === 'not-found')
  })

  await test('experts and groups can be disabled for the composer without being removed', () => {
    const file = join(root, 'selectable', 'data.json')
    const store = createStore({ file, log: silent })
    const before = store.state()
    assert.equal(before.experts[0].enabled, true)
    const disabled = store.setSelectable('expert', before.experts[0].id, false)
    assert.equal(disabled.experts[0].enabled, false)
    assert.equal(disabled.experts.length, before.experts.length)
    assert.equal(disabled.groups.some((group) => group.expertIds.includes(before.experts[0].id)), true, 'group membership survives disabling')

    const enabledAgain = store.setSelectable('expert', before.experts[0].id, true)
    assert.equal(enabledAgain.experts[0].enabled, true)
    const group = store.setSelectable('group', before.groups[0].id, false)
    assert.equal(group.groups.find((entry) => entry.id === before.groups[0].id).enabled, false)
    const firstMember = before.groups[0].expertIds[0]
    const secondMember = before.groups[0].expertIds[1]
    assert.equal(group.experts.find((expert) => expert.id === firstMember).enabled, true, 'disabling a team keeps its experts enabled')
    store.setSelectable('expert', firstMember, false)
    store.setSelectable('expert', secondMember, false)
    const reEnabledGroup = store.setSelectable('group', before.groups[0].id, true)
    assert.equal(reEnabledGroup.groups.find((entry) => entry.id === before.groups[0].id).enabled, true)
    assert.equal(reEnabledGroup.experts.find((expert) => expert.id === firstMember).enabled, true, 'enabling a team re-enables its experts')
    assert.equal(reEnabledGroup.experts.find((expert) => expert.id === secondMember).enabled, true)
    assert.throws(() => store.setSelectable('nonsense', 'x', false), (error) => error.code === 'bad-kind')
    assert.throws(() => store.setSelectable('expert', 'missing', false), (error) => error.code === 'not-found')
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).experts[0].enabled, true)
  })

  await test('an older catalog upgrades built-in roles to the new revision and keeps user records', () => {
    const directory = join(root, 'upgrade')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'data.json')
    const legacy = seedData()
    legacy.version = 2
    legacy.seedRevision = 0
    const removedIds = new Set([
      'seed-premium-dev',
      'seed-game-designer',
      'seed-team-lead',
      'seed-cio',
      'seed-project-manager',
      'seed-enterprise-architect',
      'seed-solution-architect',
      'seed-data-architect',
      'seed-integration-architect',
      'seed-1c-architect',
      'seed-1c-analyst',
      'seed-game-producer',
      'seed-unity-developer',
      'seed-unreal-developer',
      'seed-gameplay-programmer',
      'seed-mobile-game-developer',
      'seed-game-network-engineer',
      'seed-game-3d-artist',
      'seed-game-technical-artist',
      'seed-level-designer',
      'seed-game-qa',
      'seed-game-audio-designer',
      'seed-game-economy-designer',
      'seed-product-manager',
    ])
    legacy.experts = legacy.experts.filter((entry) => !removedIds.has(entry.id))
    for (const entry of legacy.experts) {
      entry.name = 'Старое имя'
      entry.description = 'Старое короткое описание.'
      delete entry.icon
    }
    legacy.experts.push({
      id: 'user-expert',
      name: 'Мой эксперт',
      direction: 'Backend',
      description: 'Пользовательское описание, его нельзя перезаписывать.',
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    legacy.groups = [legacy.groups.find((entry) => entry.id === 'seed-group-software-company')]
    legacy.groups[0].name = 'Старое имя команды'
    legacy.groups[0].description = 'Старое описание команды.'
    delete legacy.groups[0].icon
    legacy.groups.push({
      id: 'user-group',
      name: 'Моя группа',
      description: 'Пользовательская группа.',
      expertIds: ['user-expert'],
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    writeFileSync(file, JSON.stringify(legacy, null, 2), 'utf8')
    const store = createStore({ file, log: silent })
    const state = store.state()
    assert.equal(state.seedRevision, 36)
    assert.equal(state.version, 13)
    assert.equal(state.experts.length, 140, '139 seeded − 24 removed + 1 user + 24 re-added')
    assert.ok(state.experts.some((entry) => entry.id === 'seed-premium-dev'), 'new agency role added')
    assert.ok(state.experts.some((entry) => entry.id === 'seed-game-designer'), 'new game role added')
    for (const id of ['seed-team-lead', 'seed-cio', 'seed-project-manager', 'seed-enterprise-architect', 'seed-solution-architect', 'seed-data-architect', 'seed-integration-architect', 'seed-1c-architect', 'seed-1c-analyst', 'seed-game-producer', 'seed-unity-developer', 'seed-unreal-developer', 'seed-gameplay-programmer', 'seed-mobile-game-developer', 'seed-game-network-engineer', 'seed-game-3d-artist', 'seed-game-technical-artist', 'seed-level-designer', 'seed-game-qa', 'seed-game-audio-designer', 'seed-game-economy-designer']) {
      assert.ok(state.experts.some((entry) => entry.id === id), `new role ${id} added`)
    }
    assert.match(state.experts.find((entry) => entry.id === 'seed-backend-python').description, /Ты — \*\*Backend-разработчик/u)
    assert.equal(state.experts.find((entry) => entry.id === 'seed-backend-python').name, 'Анна — Backend-разработчик (Python)')
    assert.equal(state.experts.find((entry) => entry.id === 'seed-backend-python').gender, 'female')
    assert.ok(faceMatchesGender(state.experts.find((entry) => entry.id === 'seed-backend-python').icon, 'female'), 'seed portrait matches the gender')
    assert.match(state.experts.find((entry) => entry.id === 'seed-premium-dev').icon, /^face-/u)
    assert.match(state.experts.find((entry) => entry.id === 'user-expert').icon, /^face-/u, 'user record gets a default icon')
    assert.equal(state.experts.find((entry) => entry.id === 'user-expert').description, 'Пользовательское описание, его нельзя перезаписывать.')
    const company = state.groups.find((entry) => entry.id === 'seed-group-software-company')
    assert.equal(company.name, 'Разработка ПО')
    assert.equal(company.icon, 'group-1')
    assert.match(company.description, /Руководитель компании/u)
    assert.ok(company.expertIds.includes('seed-premium-dev'))
    assert.equal(company.expertIds.length, 16)
    const architecture = state.groups.find((entry) => entry.id === 'seed-group-architecture')
    assert.equal(architecture, undefined, 'the absorbed architecture team is replaced by the merged platform team')
    const platform = state.groups.find((entry) => entry.id === 'seed-group-platform')
    assert.ok(platform !== undefined, 'merged architecture/platform team is present')
    assert.equal(platform.name, 'Архитектура и платформа')
    assert.equal(platform.icon, 'group-8')
    assert.equal(platform.expertIds.length, 13)
    assert.equal(state.groups.length, 16, '15 curated seed teams plus the user group')
    const games = state.groups.find((entry) => entry.id === 'seed-group-games')
    assert.ok(games !== undefined, 'game studio team added')
    assert.equal(games.name, 'Разработка игр')
    assert.equal(games.icon, 'group-11')
    assert.equal(games.expertIds.length, 13)
    const userGroup = state.groups.find((entry) => entry.id === 'user-group')
    assert.equal(userGroup.description, 'Пользовательская группа.')
    assert.match(userGroup.icon, /^group-/u, 'user group gets a default icon')
    assert.deepEqual(userGroup.expertIds, ['user-expert'])
    // A second load must not rewrite the file again.
    const before = readFileSync(file, 'utf8')
    const second = createStore({ file, log: silent })
    second.state()
    assert.equal(readFileSync(file, 'utf8'), before)
  })

  await test('retiring WorkBuddy teams removes their groups from an installed catalog and keeps their experts', () => {
    const directory = join(root, 'retired-groups')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'data.json')
    const legacy = seedData()
    legacy.seedRevision = 28
    const retiredGroupIds = [
      'seed-group-wb-taxcomplianceteam',
      'seed-group-wb-huashudatapro',
      'seed-group-wb-invoiceverifyworkbuddy',
      'seed-group-wb-ncreexpert',
      'seed-group-wb-academicjournalselector',
      'seed-group-wb-edgeonemakersexperts',
      'seed-group-wb-contentcreationexpertprod',
    ]
    const memberIds = ['seed-premium-dev', 'seed-architect', 'seed-product-manager', 'seed-qa-manual', 'seed-1c-dev', 'seed-devops', 'seed-game-designer']
    for (const [index, id] of retiredGroupIds.entries()) {
      legacy.groups.push({
        id,
        name: `Удалённая команда ${index + 1}`,
        icon: 'group-1',
        description: 'Старая команда из ревизии 28.',
        expertIds: [memberIds[index]],
        enabled: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      })
    }
    legacy.groups.push({
      id: 'user-group',
      name: 'Моя группа',
      description: 'Пользовательская группа.',
      expertIds: [memberIds[0]],
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    assert.equal(legacy.groups.length, 23, '15 curated seed teams, 7 synthetic retired teams and the user group')
    writeFileSync(file, JSON.stringify(legacy, null, 2), 'utf8')

    const state = createStore({ file, log: silent }).state()
    assert.equal(state.seedRevision, 36)
    assert.equal(state.experts.length, 139, 'retiring a team does not remove its member experts')
    assert.equal(state.groups.length, 16, '15 curated groups plus the user group')
    for (const id of retiredGroupIds) {
      assert.equal(state.groups.some((group) => group.id === id), false, `retired group ${id} removed`)
    }
    for (const id of memberIds) {
      assert.ok(state.experts.some((expert) => expert.id === id), `member ${id} stays as an individual expert`)
    }
    const userGroup = state.groups.find((group) => group.id === 'user-group')
    assert.ok(userGroup !== undefined, 'user group survives the migration')
    assert.deepEqual(userGroup.expertIds, [memberIds[0]], 'membership of a user group is preserved')
    const onDisk = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(onDisk.groups.length, 16)
    assert.ok(onDisk.experts.some((expert) => expert.id === memberIds[0]))
  })

  await test('migration from 32 teams merges rosters, keeps user data and preserves enable flags', () => {
    const directory = join(root, 'curated-migration')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'data.json')
    const oldGroups = [...SEED_GROUPS, ...EXTRA_SEED_GROUPS, ...GAME_SEED_GROUPS, ...WORKBUDDY_SEED_GROUPS]
    assert.equal(oldGroups.length, 32, 'fixture starts from the historical 32-team catalog')
    const enabled = {
      'seed-group-software-company': true,
      'seed-group-1c': true,
      'seed-group-analysts': true,
      'seed-group-wb-aidatacopilot': true,
      'seed-group-design': true,
      'seed-group-qa': false,
      'seed-group-platform': false,
      'seed-group-architecture': true,
      'seed-group-games': true,
      'seed-group-wb-productstrategyteam': false,
      'seed-group-wb-hroperationsteam': true,
      'seed-group-wb-empiricalresearchteam': false,
      'seed-group-wb-gptresearcherteam': true,
      'seed-group-wb-marketinggrowthteam': false,
      'seed-group-wb-marketingcampaignteam': false,
      'seed-group-wb-contentmonetizationteam': true,
      'seed-group-wb-aicontentcreatorteam': true,
      'seed-group-wb-seocontentteam': false,
      'seed-group-wb-contentdistributionteam': false,
      'seed-group-wb-socialengagementteam': false,
      'seed-group-wb-videogenteam': true,
      'seed-group-wb-videodissection': true,
      'seed-group-wb-promocreatorteam': true,
      'seed-group-wb-humanizepptteam': true,
      'seed-group-wb-openspecdocteam': true,
      'seed-group-wb-engineeringassuranceteam': false,
    }
    const legacy = seedData()
    legacy.seedRevision = 34
    legacy.groups = oldGroups.map((group) => ({
      ...group,
      expertIds: [...group.expertIds],
      origin: 'seed',
      enabled: enabled[group.id] !== false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }))
    legacy.experts.push({
      id: 'user-expert',
      name: 'Мой эксперт',
      direction: 'Backend',
      description: 'Пользовательский эксперт, которого миграция не должна трогать.',
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    legacy.groups.push({
      id: 'user-group',
      name: 'Моя группа',
      description: 'Пользовательская группа.',
      expertIds: ['user-expert'],
      origin: 'user',
      enabled: false,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    writeFileSync(file, JSON.stringify(legacy, null, 2), 'utf8')

    const state = createStore({ file, log: silent }).state()
    assert.equal(state.seedRevision, 36)
    assert.equal(state.experts.length, 140, 'all 139 seed experts and the user expert are kept')
    assert.ok(state.experts.some((expert) => expert.id === 'user-expert'))
    assert.equal(state.groups.length, 16, '15 canonical teams plus the user group')
    const expected = {
      'seed-group-software-company': [true, 16],
      'seed-group-1c': [true, 6],
      'seed-group-analysts': [true, 10],
      'seed-group-design': [true, 6],
      'seed-group-qa': [false, 3],
      'seed-group-platform': [true, 13],
      'seed-group-games': [true, 13],
      'seed-group-wb-productstrategyteam': [false, 6],
      'seed-group-wb-hroperationsteam': [true, 5],
      'seed-group-wb-empiricalresearchteam': [true, 15],
      'seed-group-wb-marketinggrowthteam': [true, 15],
      'seed-group-wb-aicontentcreatorteam': [true, 14],
      'seed-group-wb-contentdistributionteam': [false, 10],
      'seed-group-wb-promocreatorteam': [true, 12],
      'seed-group-wb-humanizepptteam': [true, 11],
    }
    const canonicalIds = new Set(Object.keys(expected))
    for (const [id, [isEnabled, members]] of Object.entries(expected)) {
      const group = state.groups.find((entry) => entry.id === id)
      assert.ok(group !== undefined, `canonical group ${id} exists`)
      assert.equal(group.enabled, isEnabled, `${id} enabled = any old source enabled`)
      assert.equal(group.expertIds.length, members, `${id} merged roster size`)
      assert.equal(group.origin, 'seed')
    }
    for (const old of oldGroups) {
      if (canonicalIds.has(old.id)) continue
      assert.equal(state.groups.some((group) => group.id === old.id), false, `old group ${old.id} is retired`)
    }
    assert.equal(state.groups.reduce((total, group) => total + group.expertIds.length, 0), 156, '155 canonical memberships plus the user group')
    assert.ok(state.groups.filter((group) => group.enabled).length === 12, '12 migrated teams stay enabled, 3 stay disabled')
    const userGroup = state.groups.find((group) => group.id === 'user-group')
    assert.ok(userGroup !== undefined, 'user group survives')
    assert.equal(userGroup.enabled, false, 'user group keeps its own enabled flag')
    assert.deepEqual(userGroup.expertIds, ['user-expert'])
    const onDisk = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(onDisk.seedRevision, 36)
    assert.equal(onDisk.groups.length, 16)
  })

  await test('revision 36 absorbs 318 solo experts into direction profiles and remaps saved data', () => {
    const directory = join(root, 'expert-merge')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'data.json')
    const legacy = seedData()
    legacy.seedRevision = 35
    const rawById = new Map(WORKBUDDY_SEED_EXPERTS.map((expert) => [expert.id, expert]))
    for (const id of CURATED_RETIRED_EXPERTS) {
      const raw = rawById.get(id)
      assert.ok(raw !== undefined, `historical role ${id} exists in the raw WorkBuddy seed`)
      legacy.experts.push({
        ...raw,
        id,
        origin: 'seed',
        gender: raw.gender ?? 'female',
        icon: raw.icon ?? 'face-1',
        enabled: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      })
    }
    assert.equal(CURATED_RETIRED_EXPERTS.length, 318)
    assert.equal(CURATED_MERGE_AUDIT.retired, 318)
    assert.equal(CURATED_MERGE_AUDIT.kept, 139)
    assert.equal(CURATED_MERGE_AUDIT.remapped, 318)
    assert.ok(Object.keys(CURATED_EXPERT_REMAP).every((id) => CURATED_RETIRED_EXPERTS.includes(id)), 'only retired ids are remapped')
    legacy.experts.push({
      id: 'custom-expert',
      name: 'Мой эксперт',
      direction: 'Дизайн',
      description: 'Пользовательское описание, его нельзя менять.',
      origin: 'auto',
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    writeFileSync(file, JSON.stringify(legacy, null, 2), 'utf8')

    const state = createStore({ file, log: silent }).state()
    assert.equal(state.seedRevision, 36)
    assert.equal(state.experts.length, 140, '139 shipped experts plus the user record')
    assert.equal(state.groups.length, 15)
    assert.equal(state.groups.reduce((total, group) => total + group.expertIds.length, 0), 155)
    assert.ok(state.experts.some((expert) => expert.id === 'custom-expert'), 'custom expert survives')
    assert.equal(state.experts.find((expert) => expert.id === 'custom-expert').description, 'Пользовательское описание, его нельзя менять.')
    for (const id of CURATED_RETIRED_EXPERTS) {
      assert.equal(state.experts.some((expert) => expert.id === id), false, `retired solo ${id} is removed`)
    }
    for (const [anchor, role] of [
      ['seed-direction-security-compliance', 'Аудитор комплаенса'],
      ['seed-direction-security-compliance', 'Руководитель налогового комплаенса'],
      ['seed-direction-global-markets', 'Маркетолог рынка Египта'],
      ['seed-game-producer', 'Руководитель студии разработки игр'],
      ['seed-wb-m-humanize-ppt-team-lead', 'Дизайнер презентаций'],
      ['seed-tech-writer', 'Секретарь по заметкам встреч'],
      ['seed-backend-python', 'Backend-инженер'],
    ]) {
      assert.match(state.experts.find((expert) => expert.id === anchor).description, new RegExp(role, 'u'), `${role} is documented in ${anchor}`)
    }

    const roles = createRoleStore({ file: join(directory, 'roles.json'), log: silent })
    roles.set('old-expert-session', 'expert', 'seed-wb-egyptmarketing')
    roles.set('old-worker-session', 'expert', 'seed-frontend')
    roles.setWorkers('old-worker-session', [{ expertId: 'seed-wb-m-engineering-lead', since: new Date().toISOString() }])
    assert.ok(roles.remapExperts(CURATED_EXPERT_REMAP) >= 2)
    assert.equal(roles.get('old-expert-session').id, 'seed-direction-global-markets')
    assert.equal(roles.workers('old-worker-session')[0].expertId, 'seed-gameplay-programmer')

    const memory = createMemoryStore({ file: join(directory, 'memory.json'), log: silent })
    memory.remember('expert', 'seed-wb-egyptmarketing', { text: 'Общий урок по рынкам.', scope: 'global' })
    memory.remember('expert', 'seed-direction-global-markets', { text: 'Общий урок по рынкам.', scope: 'global' })
    memory.remember('expert', 'seed-wb-egyptmarketing', { text: 'Уникальный урок по Египту.', scope: 'global' })
    assert.equal(memory.remapExperts({ 'seed-wb-egyptmarketing': 'seed-direction-global-markets' }), 1)
    assert.equal(memory.list('expert', 'seed-wb-egyptmarketing').length, 0)
    assert.equal(memory.list('expert', 'seed-direction-global-markets').length, 2, 'duplicate note text is merged once')
    assert.equal(createMemoryStore({ file: join(directory, 'memory.json'), log: silent }).list('expert', 'seed-direction-global-markets').length, 2)

    const collaboration = createCollaborationStore({ file: join(directory, 'collaboration.json') })
    collaboration.record({ fromId: 'seed-wb-egyptmarketing', fromName: 'Тодд — Маркетолог рынка Египта', toId: 'seed-frontend', toName: 'Илья — Frontend-разработчик (React)', kind: 'delegate' })
    collaboration.record({ fromId: 'seed-wb-m-game-development-studio-team-lead', toId: 'seed-wb-m-release-ops-lead', kind: 'summon' })
    const remappedEdges = collaboration.remapExperts(CURATED_EXPERT_REMAP, { 'seed-direction-global-markets': 'Диана — Руководитель международного развития', 'seed-frontend': 'Илья — Frontend-разработчик (React)' })
    assert.equal(remappedEdges, 2)
    const edges = collaboration.list()
    assert.equal(edges.length, 1, 'an edge whose two roles merged into one expert is dropped')
    assert.equal(edges[0].fromId, 'seed-direction-global-markets')
    assert.equal(edges[0].fromName, 'Диана — Руководитель международного развития')
  })

  await test('installed revision 29 catalog drops Tencent experts and duplicates and repairs group rosters', () => {
    const directory = join(root, 'cleanup-tencent-duplicates')
    mkdirSync(directory, { recursive: true })
    const file = join(directory, 'data.json')
    const legacy = seedData()
    legacy.seedRevision = 29
    const oldSoftware = WORKBUDDY_SEED_GROUPS.find((group) => group.id === 'seed-group-wb-softwarecompany')
    assert.ok(oldSoftware !== undefined, 'the historical WorkBuddy software team is kept for migration fixtures')
    legacy.groups.push({
      ...oldSoftware,
      expertIds: oldSoftware.expertIds.map((id) => id === 'seed-product-manager' ? 'seed-wb-m-software-product-manager' : id),
      origin: 'seed',
      enabled: true,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    })
    for (const id of ['seed-wb-m-software-product-manager', 'seed-wb-aishifu', 'seed-wb-tencentcharityexpert']) {
      legacy.experts.push({
        id,
        name: `Старый дубль ${id}`,
        direction: 'Зона Tencent',
        icon: 'face-1',
        description: 'Старая запись из ревизии 29.',
        enabled: true,
        memoryEnabled: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      })
    }
    writeFileSync(file, JSON.stringify(legacy, null, 2), 'utf8')

    const state = createStore({ file, log: silent }).state()
    assert.equal(state.seedRevision, 36)
    assert.equal(state.experts.length, 139, 'Tencent experts and duplicate role cards are removed')
    for (const id of ['seed-wb-m-software-product-manager', 'seed-wb-aishifu', 'seed-wb-tencentcharityexpert']) {
      assert.equal(state.experts.some((expert) => expert.id === id), false, `removed expert ${id}`)
    }
    assert.ok(state.experts.some((expert) => expert.id === 'seed-product-manager'), 'the curated survivor stays')
    assert.ok(state.experts.every((expert) => !/tencent|тенсент/iu.test(`${expert.name} ${expert.direction} ${expert.description}`)), 'no Tencent expert survives migration')
    assert.equal(state.groups.length, 15, 'the retired duplicate team is removed and only curated teams remain')
    assert.equal(state.groups.some((group) => group.id === 'seed-group-wb-softwarecompany'), false)
    const repaired = state.groups.find((group) => group.id === 'seed-group-software-company')
    assert.ok(repaired.expertIds.includes('seed-product-manager'), 'the curated team references the surviving product manager')
    assert.equal(repaired.expertIds.includes('seed-wb-m-software-product-manager'), false)
    const onDisk = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(onDisk.experts.length, 139)
    assert.equal(onDisk.seedRevision, 36)
  })

  await test('role selections are stored per session, survive reload, and can be cleared by target', () => {
    const file = join(root, 'roles', 'roles.json')
    const roles = createRoleStore({ file, log: silent })
    assert.equal(roles.size(), 0)
    assert.equal(roles.get('session-a'), null)
    roles.set('session-a', 'expert', 'seed-backend-python')
    roles.set('session-b', 'group', 'seed-group-1c')
    assert.deepEqual(roles.get('session-a'), { kind: 'expert', id: 'seed-backend-python', updatedAt: roles.get('session-a').updatedAt })
    assert.equal(roles.size(), 2)

    const reloaded = createRoleStore({ file, log: silent })
    assert.equal(reloaded.get('session-b').id, 'seed-group-1c')
    assert.equal(reloaded.clear('session-a'), true)
    assert.equal(reloaded.clear('session-a'), false)
    assert.equal(reloaded.size(), 1)

    reloaded.set('session-c', 'group', 'seed-group-1c')
    assert.equal(reloaded.clearByTarget('group', 'seed-group-1c'), 2)
    assert.equal(reloaded.size(), 0)
    assert.throws(() => reloaded.set('session-d', 'nonsense', 'x'), /invalid role kind/u)
  })

  await test('saved role selections follow merged and retired teams', () => {
    const file = join(root, 'roles-remap', 'roles.json')
    const roles = createRoleStore({ file, log: silent })
    roles.set('session-absorbed', 'group', 'seed-group-wb-openspecdocteam')
    roles.set('session-clone', 'group', 'seed-group-wb-gamedevelopmentstudio')
    roles.set('session-expert', 'expert', 'seed-game-designer', 'seed-group-wb-gamedevelopmentstudio')
    roles.set('session-plain', 'group', 'seed-group-1c')
    assert.equal(roles.remapGroups(CURATED_GROUP_REMAP), 3)
    assert.equal(roles.get('session-absorbed').id, 'seed-group-wb-humanizepptteam')
    assert.equal(roles.get('session-clone').id, 'seed-group-games')
    assert.equal(roles.get('session-expert').id, 'seed-game-designer', 'expert selection stays')
    assert.equal(roles.get('session-expert').teamId, 'seed-group-games', 'remembered team follows the merge')
    assert.equal(roles.get('session-plain').id, 'seed-group-1c')
    assert.equal(roles.remapGroups(CURATED_GROUP_REMAP), 0, 'remapping is idempotent')
    const reloaded = createRoleStore({ file, log: silent })
    assert.equal(reloaded.get('session-absorbed').id, 'seed-group-wb-humanizepptteam')
    assert.equal(reloaded.get('session-clone').id, 'seed-group-games')
    assert.equal(reloaded.size(), 4)
  })

  await test('an assigned team member remembers its team and survives the team being removed', () => {
    const file = join(root, 'roles-team', 'roles.json')
    const roles = createRoleStore({ file, log: silent })
    roles.set('session-a', 'expert', 'seed-frontend', 'seed-group-software-company')
    assert.equal(roles.get('session-a').teamId, 'seed-group-software-company')

    const reloaded = createRoleStore({ file, log: silent })
    assert.equal(reloaded.get('session-a').teamId, 'seed-group-software-company')
    // A member cannot carry itself as its own team context.
    reloaded.set('session-b', 'expert', 'seed-frontend', 'seed-frontend')
    assert.equal(reloaded.get('session-b').teamId, undefined)
    // Picking a role by hand drops the remembered team.
    reloaded.set('session-a', 'expert', 'seed-frontend')
    assert.equal(reloaded.get('session-a').teamId, undefined)

    reloaded.set('session-c', 'expert', 'seed-designer', 'seed-group-design')
    assert.equal(reloaded.clearByTarget('group', 'seed-group-design'), 0)
    assert.equal(reloaded.get('session-c').id, 'seed-designer')
    assert.equal(reloaded.get('session-c').teamId, undefined)
    assert.equal(reloaded.size(), 3)
  })

  await test('reported executors are stored per session and cleared with the role', () => {
    const file = join(root, 'roles-workers', 'roles.json')
    const roles = createRoleStore({ file, log: silent })
    roles.set('session-a', 'group', 'seed-group-software-company')
    roles.setWorkers('session-a', [
      { expertId: 'seed-frontend', since: new Date().toISOString(), note: 'вёрстка' },
      { expertId: 'seed-designer', since: new Date().toISOString(), agentId: 'session-child', agentName: 'designer' },
    ])
    assert.equal(roles.workers('session-a').length, 2)
    assert.equal(roles.workers('session-b').length, 0)

    const reloaded = createRoleStore({ file, log: silent })
    assert.equal(reloaded.workers('session-a')[1].agentName, 'designer')
    reloaded.setWorkers('session-a', reloaded.workers('session-a').filter((worker) => worker.agentId === undefined))
    assert.equal(reloaded.workers('session-a').length, 1)
    assert.equal(reloaded.clear('session-a'), true)
    assert.equal(reloaded.workers('session-a').length, 0)
    assert.equal(reloaded.size(), 0)
  })

  await test('role selections keep only the newest sessions', async () => {
    const file = join(root, 'roles-pruned', 'roles.json')
    const roles = createRoleStore({ file, limit: 2, log: silent })
    roles.set('first', 'expert', 'seed-backend-python')
    await new Promise((resolve) => { setTimeout(resolve, 5) })
    roles.set('second', 'expert', 'seed-frontend')
    await new Promise((resolve) => { setTimeout(resolve, 5) })
    roles.set('third', 'expert', 'seed-designer')
    assert.equal(roles.size(), 2)
    const reloaded = createRoleStore({ file, limit: 2, log: silent })
    assert.equal(reloaded.size(), 2)
    assert.equal(reloaded.get('first'), null)
  })

  await test('cross-role delegation selects a coordinator and a narrow specialist', () => {
    const data = seedData()
    assert.equal(classifyTask('Нарисуй логотип и продумай интерфейс').category, 'design')
    const design = routeDelegation({
      task: 'Нарисуй логотип и продумай интерфейс',
      experts: data.experts,
      fromId: 'seed-backend-python',
    })
    assert.equal(design.category, 'design')
    assert.equal(design.coordinator.id, 'seed-product-manager')
    assert.notEqual(design.specialist.id, 'seed-backend-python')
    assert.ok(['seed-designer', 'seed-ux-researcher', 'seed-art-director', 'seed-game-3d-artist', 'seed-game-technical-artist', 'seed-game-designer'].includes(design.specialist.id))
    assert.match(design.coordinator.description, /Продакт-менеджер/u)
    assert.match(design.specialist.description, /Ты —/u)
    assert.match(design.protocol, /coordinator/u)

    const game = routeDelegation({
      task: 'Сделай 3D-модель персонажа для Unity',
      experts: data.experts,
      fromId: 'seed-frontend',
    })
    assert.equal(game.category, 'game')
    assert.equal(game.coordinator.id, 'seed-game-producer')
    assert.ok(['seed-game-3d-artist', 'seed-game-technical-artist', 'seed-unity-developer', 'seed-gameplay-programmer', 'seed-level-designer'].includes(game.specialist.id))

    const oneC = routeDelegation({
      task: 'Настроить закрытие периода и проводки в 1С',
      experts: data.experts,
      fromId: 'seed-frontend',
    })
    assert.equal(oneC.category, '1c')
    assert.equal(oneC.coordinator.id, 'seed-1c-architect')
    assert.ok(['seed-1c-dev', 'seed-1c-analyst', 'seed-1c-consultant'].includes(oneC.specialist.id))

    const explicit = routeDelegation({
      task: 'Нарисуй иконку',
      experts: data.experts,
      specialist: 'seed-art-director',
    })
    assert.equal(explicit.specialist.id, 'seed-art-director')

    const legal = routeDelegation({
      task: 'Нужен юрист, чтобы проверить договор',
      experts: data.experts,
      groups: data.groups,
    })
    // Юридических ролей в каталоге больше нет: на такую задачу плагин
    // предлагает создать специалиста и ждёт подтверждения.
    assert.equal(legal.kind, 'proposal')
    assert.equal(legal.needsConfirmation, true)
    assert.equal(legal.proposal.direction, 'Право')
    assert.match(legal.proposal.name, /Юрист/u)

    const music = routeDelegation({
      task: 'Нужен композитор, чтобы написать музыку',
      experts: data.experts,
      groups: data.groups,
    })
    // A specialty the catalog still does not cover returns a proposal.
    assert.equal(music.kind, 'proposal')
    assert.equal(music.needsConfirmation, true)
    assert.equal(music.proposal.direction, 'Музыка')
    assert.match(music.proposal.name, /Композитор/u)

    const team = routeDelegation({
      task: 'Нужно собрать дизайн-систему',
      experts: data.experts,
      groups: data.groups,
      team: 'Дизайн и UX',
    })
    assert.equal(team.kind, 'group')
    assert.equal(team.team.name, 'Дизайн и UX')
    assert.equal(team.team.id, 'seed-group-design')
    assert.equal(team.team.memberCount, 6)
    assert.throws(() => routeDelegation({ task: '', experts: data.experts }), /task-required/u)
  })

  await test('normalizeGender accepts only the portrait genders', () => {
    assert.equal(normalizeGender('female'), 'female')
    assert.equal(normalizeGender('MALE'), 'male')
    assert.equal(normalizeGender('не указан'), '')
    assert.equal(normalizeGender(null), '')
  })

  await test('an expert gender keeps the icon inside the matching portrait set', () => {
    const file = join(root, 'gender', 'data.json')
    const store = createStore({ file, log: silent })
    const created = store.saveExpert({
      name: 'Тестовая женщина',
      direction: 'Дизайн',
      gender: 'female',
      icon: 'face-7',
      description: 'Проверяет фильтрацию портретов.',
    })
    const woman = created.experts[0]
    assert.equal(woman.gender, 'female')
    assert.ok(faceMatchesGender(woman.icon, 'female'), 'a male icon is replaced by a female portrait')
    assert.notEqual(woman.icon, 'face-7')

    const corrected = store.saveExpert({ id: woman.id, name: woman.name, direction: woman.direction, gender: 'male', description: 'Пол изменён.' })
    const man = corrected.experts.find((expert) => expert.id === woman.id)
    assert.equal(man.gender, 'male')
    assert.ok(faceMatchesGender(man.icon, 'male'), 'omitting the icon picks a portrait for the new gender')
  })

  await test('portraits match the name gender and the role context', () => {
    assert.equal(inferGenderFromName('Лена — Инженер визуальной регрессии'), 'female')
    assert.equal(inferGenderFromName('Аня — Godot VFX и рендер-инженер'), 'female')
    assert.equal(inferGenderFromName('Артём — Системный гейм-дизайнер'), 'male')
    const femaleQa = chooseExpertIcon({ name: 'Лена — Инженер визуальной регрессии', direction: 'QA', description: 'Проверяет визуальные контракты.', gender: 'female', key: 'lena' })
    assert.ok(faceMatchesGender(femaleQa, 'female'))
    assert.notEqual(femaleQa, 'face-9', 'builder icon is not for a QA engineer')
    const maleQa = chooseExpertIcon({ name: 'Роман — Автоматизатор тестов', direction: 'QA / тестирование', description: 'Пишет автотесты.', gender: 'male', key: 'roman' })
    assert.equal(maleQa, 'face-7', 'programmer portrait for a QA automation engineer')
    const designer = chooseExpertIcon({ name: 'Лиза — Дизайнер', direction: 'Дизайн UX', description: 'UI/UX.', gender: 'female', key: 'liza' })
    assert.ok(faceMatchesGender(designer, 'female'))
    assert.notEqual(designer, 'face-9')
    const builder = chooseExpertIcon({ name: 'Пётр — Строитель', direction: 'Строительство', description: 'Строит здания.', gender: 'male', key: 'petr' })
    assert.ok(['face-9', 'face-15'].includes(builder), 'builder or civil engineer portrait for construction')
    const repaired = sanitizeData({
      version: 13,
      experts: [{ id: 'auto-lena', name: 'Лена — Инженер визуальной регрессии', direction: 'QA', description: 'Проверяет визуальные контракты.', icon: 'face-9', gender: '', origin: 'auto' }],
      groups: [],
    })
    assert.equal(repaired.experts[0].gender, 'female', 'gender inferred from the female name')
    assert.ok(faceMatchesGender(repaired.experts[0].icon, 'female'))
    assert.notEqual(repaired.experts[0].icon, 'face-9')
  })

  await test('role prompt describes an expert or a team and hides unknown selections', () => {
    const longBrief = `Ты — **Backend-разработчик**, специалист.\\n\\n${'Правило. '.repeat(400)}`
    const expertPrompt = buildRolePrompt({
      kind: 'expert',
      expert: { name: 'Анна Соколова', direction: 'Backend', description: longBrief },
    })
    assert.match(expertPrompt, /Selected expert role/u)
    assert.match(expertPrompt, /Анна Соколова/u)
    assert.match(expertPrompt, /Backend/u)
    assert.match(expertPrompt, /Ты — \*\*Backend-разработчик\*\*/u)
    assert.match(expertPrompt, /action `delegate`/u)
    assert.match(expertPrompt, /Turn protocol, mandatory/u, 'the expert must report before any other tool')
    assert.match(expertPrompt, /mcp__deft__search_skills/u)
    assert.match(expertPrompt, /mcp__deft__get_skill/u)
    assert.match(expertPrompt, /Bringing in colleagues and helpers is allowed for EVERY expert/u, 'an individual expert may bring in help too')
    assert.match(expertPrompt, /too large or multi-part for one expert/u, 'large tasks trigger bringing in helpers')
    assert.match(expertPrompt, /parallel work will clearly speed up delivery/u, 'speed is a reason to bring helpers')
    assert.match(expertPrompt, /no pre-listed team colleagues/u, 'an expert without a team is pointed to the catalog search')
    assert.ok(expertPrompt.length > longBrief.length, 'the full role brief is preserved')
    assert.ok(expertPrompt.includes('Правило. '.repeat(20)), 'the repeated rules are present')

    const expertWithHelpers = buildRolePrompt({
      kind: 'expert',
      expert: { id: 'seed-backend-python', name: 'Анна — Backend-разработчик (Python)', direction: 'Backend', description: 'Backend-разработчик.' },
      colleagues: [
        { id: 'seed-frontend', name: 'Илья — Frontend-разработчик (React)', direction: 'Frontend', teams: ['Компания по разработке ПО'] },
        { id: 'seed-qa-auto', name: 'Роман — Автоматизатор тестов', direction: 'QA / тестирование', teams: ['Компания по разработке ПО'] },
      ],
    }, { summonAvailable: true })
    assert.match(expertWithHelpers, /Your team colleagues/u)
    assert.match(expertWithHelpers, /Илья — Frontend-разработчик \(React\).*id: seed-frontend.*Компания по разработке ПО/u)
    assert.match(expertWithHelpers, /Роман — Автоматизатор тестов.*id: seed-qa-auto/u)
    assert.match(expertWithHelpers, /action `summon`/u, 'a simple expert uses summon to bring colleagues in')
    assert.match(expertWithHelpers, /search the whole catalog with the `experts` tool, action `list`/u, 'external experts are found through the catalog')
    assert.match(expertWithHelpers, /you remain the responsible expert/u, 'the invoking expert keeps ownership of the result')
    assert.match(expertWithHelpers, /Read their completion notices/u)
    assert.match(expertWithHelpers, /Never invent an expert id/u)

    const deepestExpert = buildRolePrompt({
      kind: 'expert',
      expert: { id: 'deep-expert', name: 'Глубокий — Аналитик', direction: 'Аналитика', description: 'Аналитик.' },
    }, { summonAvailable: true, delegationLevel: 4, maxDelegationLevel: 4 })
    assert.match(deepestExpert, /deepest allowed delegation level \(4 of 4\)/u)
    assert.doesNotMatch(deepestExpert, /action `summon`/u, 'the fourth level cannot start another level')
    assert.doesNotMatch(deepestExpert, /How to bring helpers/u)

    const noHelpersPrompt = buildRolePrompt({
      kind: 'expert',
      expert: { id: 'solo', name: 'Соло — Аналитик', direction: 'Аналитика', description: 'Аналитик.' },
    }, { subagentsAvailable: false, summonAvailable: false })
    assert.match(noHelpersPrompt, /no subagent tool, so you cannot start helpers/u)
    assert.match(noHelpersPrompt, /Do not claim a helper is working/u)

    const groupPrompt = buildRolePrompt({
      kind: 'group',
      group: { name: 'Группа аналитиков', description: 'Требования и данные.' },
      members: [
        { id: 'seed-system-analyst', name: 'Алина Гусева', direction: 'Аналитика', description: 'Собирает требования.' },
        { id: 'seed-data-analyst', name: 'Наталья Фомина', direction: 'Данные', description: 'Строит отчёты.' },
      ],
    })
    assert.match(groupPrompt, /Selected expert team/u)
    assert.match(groupPrompt, /Группа аналитиков/u)
    assert.match(groupPrompt, /Алина Гусева/u)
    assert.match(groupPrompt, /seed-system-analyst/u)
    assert.match(groupPrompt, /Наталья Фомина/u)
    assert.match(groupPrompt, /`experts` tool/u)
    assert.match(groupPrompt, /mcp__deft__search_skills/u)
    assert.match(groupPrompt, /Turn protocol, mandatory/u, 'the team lead must report before any other tool')
    assert.match(groupPrompt, /spawn a subagent/u, 'the lead spawns a subagent per piece')
    assert.match(groupPrompt, /Run independent pieces in parallel/u, 'pieces run in parallel')
    assert.match(groupPrompt, /action: "work"/u, 'each subagent is reported through work')
    assert.match(groupPrompt, /жирная строка/u, 'the answer opens with the executor in bold')
    assert.match(groupPrompt, /Единый формат отчёта/u)
    assert.match(groupPrompt, /### Итог/u)
    assert.match(groupPrompt, /### Что сделано/u)
    assert.match(groupPrompt, /### Проверка/u)
    assert.match(groupPrompt, /### Риски и следующий шаг/u)
    assert.match(groupPrompt, /\*\*Статус:\*\*/u)
    assert.match(groupPrompt, /team lead opens the turn/u, 'the lead opens the team turn')
    assert.match(groupPrompt, /`lead: true`/u, 'the lead work call uses lead: true')
    assert.match(groupPrompt, /Finishing one task NEVER releases the team/u, 'completion does not end the team assignment')
    assert.match(groupPrompt, /Never answer a new user task as a solo assistant/u, 'new tasks are never answered alone')
    assert.match(groupPrompt, /Continuation rule: this team assignment is permanent/u, 'the group prompt repeats the rule for later turns')
    assert.equal(hasLoneSurrogate(groupPrompt), false, 'no unpaired surrogate in the group prompt')

    const sequentialPrompt = buildRolePrompt({
      kind: 'group',
      group: { name: 'Группа аналитиков', description: 'Требования и данные.' },
      members: [{ id: 'seed-system-analyst', name: 'Алина Гусева', direction: 'Аналитика', description: 'Собирает требования.' }],
    }, { subagentsAvailable: false })
    assert.match(sequentialPrompt, /no subagent tool/u, 'an environment without subagents is told so')
    assert.match(sequentialPrompt, /one piece at a time/u, 'the team works sequentially there')
    assert.doesNotMatch(sequentialPrompt, /spawn a subagent/u, 'no parallel subagent order without the tool')
    assert.match(sequentialPrompt, /cannot run in parallel/u, 'the prompt denies parallelism instead of promising it')
    assert.doesNotMatch(sequentialPrompt, /Run independent pieces in parallel/u, 'no parallel order without the tool')

    const summonPrompt = buildRolePrompt({
      kind: 'group',
      group: { name: 'Группа аналитиков', description: 'Требования и данные.' },
      members: [{ id: 'seed-system-analyst', name: 'Алина Гусева', direction: 'Аналитика', description: 'Собирает требования.' }],
    }, { subagentsAvailable: false, summonAvailable: true })
    assert.match(summonPrompt, /action `summon`/u, 'the lead starts experts through summon')
    assert.match(summonPrompt, /in parallel/u, 'summon starts pieces in parallel')
    assert.doesNotMatch(summonPrompt, /spawn a subagent/u, 'the model does not spawn agents itself when the plugin can')
    assert.match(summonPrompt, /Turn protocol, mandatory/u, 'the turn protocol stays in place')
    assert.match(summonPrompt, /First open the turn with the `experts` tool, `action: "work"`, `lead: true`/u, 'summon also opens with the lead')

    const childPrompt = buildRolePrompt({
      kind: 'expert',
      expert: { id: 'designer-1', name: 'София — Продуктовый дизайнер', direction: 'Дизайн', description: 'Дизайн.' },
      colleagues: [{ id: 'seed-frontend', name: 'Илья — Frontend-разработчик (React)', direction: 'Frontend', teams: ['Компания по разработке ПО'] }],
    }, { summoned: true, summonAvailable: true, delegationLevel: 1, maxDelegationLevel: 4 })
    assert.match(childPrompt, /summoned subagent of the expert above you/u, 'a summoned child knows it is a subagent')
    assert.doesNotMatch(childPrompt, /Turn protocol, mandatory/u, 'a child is not asked for a report it cannot make')
    assert.match(childPrompt, /action `summon`/u, 'a summoned expert can bring helpers in below the depth limit')
    assert.match(childPrompt, /Your team colleagues/u)
    assert.match(childPrompt, /id: seed-frontend/u)
    assert.match(childPrompt, /\*\*Имя — Направление\*\*/u, 'the child opens its answer with its own bold name')
    assert.match(childPrompt, /### Итог/u, 'a summoned child uses the same final report format')

    const deepestChild = buildRolePrompt({
      kind: 'expert',
      expert: { id: 'deep-child', name: 'Глубокий — Дизайнер', direction: 'Дизайн', description: 'Дизайн.' },
    }, { summoned: true, summonAvailable: true, delegationLevel: 4, maxDelegationLevel: 4 })
    assert.match(deepestChild, /deepest allowed delegation level \(4 of 4\)/u)
    assert.doesNotMatch(deepestChild, /action `summon`/u)

    const emojiGroupPrompt = buildRolePrompt({
      kind: 'group',
      group: { name: 'Тестовая группа', description: 'Проверка эмодзи.' },
      members: [{
        id: 'seed-emoji',
        name: 'Эмодзи — Тест',
        direction: 'Дизайн',
        description: `${'а'.repeat(MAX_MEMBER_SUMMARY - 1)}🧑‍🚀 хвост`,
      }],
    })
    assert.equal(hasLoneSurrogate(emojiGroupPrompt), false, 'a member summary never cuts a surrogate pair')

    assert.equal(buildRolePrompt(null), '')
    assert.equal(buildRolePrompt({ kind: 'expert', expert: { name: '' } }), '')
    assert.equal(buildRolePrompt({ kind: 'group', group: { name: '' } }), '')
  })

  await test('report format is unified, gender-aware and carries status and headings', () => {
    const female = reportFormatInstruction('expert', { gender: 'female' })
    for (const heading of ['### Итог', '### Что сделано', '### Проверка', '### Риски и следующий шаг']) {
      assert.ok(female.includes(heading), `final report carries ${heading}`)
    }
    assert.match(female, /\*\*Статус:\*\* выполнено \| частично \| не удалось/u)
    assert.match(female, /Грамматический род текущей роли — женский/u)
    assert.match(female, /сделала/u)
    const male = reportFormatInstruction('team', { gender: 'male' })
    assert.match(male, /Команда · Имя — Направление, Имя — Направление/u)
    assert.match(male, /Грамматический род текущей роли — мужской/u)
    assert.match(male, /сделал/u)
    assert.match(genderInstruction({}), /не указан/u)
    assert.equal(roleGender({ gender: 'FEMALE' }), 'female')
    assert.equal(roleGender({ gender: '' }), '')
    assert.match(INTERMEDIATE_CARD_TEMPLATE, /Статус: в работе/u)
    assert.match(INTERMEDIATE_CARD_TEMPLATE, /Сделано:/u)
    assert.match(INTERMEDIATE_CARD_TEMPLATE, /Дальше:/u)
    assert.match(INTERMEDIATE_CARD_TEMPLATE, /Артефакт:/u)
    assert.match(FINAL_CARD_TEMPLATE, /Статус: выполнено/u)
    assert.match(FINAL_CARD_TEMPLATE, /Проверено:/u)
    assert.match(REPORT_FORMAT_REMINDER, /жирная атрибуция/u)
    assert.match(REPORT_FORMAT_REMINDER, /task.*assignments.*note.*artifact.*по-русски/us, 'all user-visible tool fields are Russian')
    assert.doesNotMatch(REPORT_FORMAT_REMINDER, /<thinking>/u, 'the prompt does not suggest a reasoning tag pattern')
    assert.match(REPORT_FORMAT_REMINDER, /внутренние рассуждения/u, 'visible internal reasoning is forbidden')
    assert.doesNotMatch(female, /<thinking>/u, 'the final report instruction does not suggest a reasoning tag pattern')
    assert.match(female, /служебные теги рассуждений/u, 'the final report instruction forbids visible internal reasoning')
    assert.match(female, /task.*assignments.*note.*artifact/us, 'the report rules list every visible tool field')
    assert.match(female, /пиши по-русски/u, 'the report rules keep tool fields in Russian')
    assert.match(reportFormatInstruction('expert', { gender: 'female' }), /work.*done: true/us, 'closing card is described in the report rules')

    const womanPrompt = buildRolePrompt({
      kind: 'expert',
      expert: { name: 'Анна — Backend-разработчик', gender: 'female', direction: 'Backend', description: 'Backend.' },
    }, {})
    assert.match(womanPrompt, /Грамматический род текущей роли — женский/u)
    const manPrompt = buildRolePrompt({
      kind: 'expert',
      expert: { name: 'Илья — Frontend-разработчик', gender: 'male', direction: 'Frontend', description: 'Frontend.' },
    }, {})
    assert.match(manPrompt, /Грамматический род текущей роли — мужской/u)
    const teamPrompt = buildRolePrompt({
      kind: 'group',
      group: { id: 'g', name: 'Группа', description: 'Ты — руководитель.' },
      members: [{ id: 'm1', name: 'Мария — Аналитик', gender: 'female', direction: 'Аналитика', description: 'x' }],
    }, {})
    assert.match(teamPrompt, /Грамматический род текущей роли — женский/u, 'the lead gender comes from the first/leader member')
  })

  await test('team turn reminder changes every user turn and always opens with the lead', () => {
    const fresh = buildTeamTurnReminder({ teamName: 'Группа аналитиков', leadName: 'Алина Гусева', turn: 7, leadStarted: false, memberCount: 3 })
    assert.match(fresh, /ACTIVE EXPERT TEAM «Группа аналитиков»/u)
    assert.match(fresh, /team turn 7/u)
    assert.match(fresh, /NEW USER TASK/u)
    assert.match(fresh, /MANDATORY FIRST TOOL CALL/u)
    assert.match(fresh, /lead: true/u)
    assert.match(fresh, /no `id` and no `agent`/u)
    assert.match(fresh, /EVERY new user task/u)
    assert.match(fresh, /never answer it as a solo assistant/u)
    assert.match(fresh, /3 experts in the roster/u)
    const next = buildTeamTurnReminder({ teamName: 'Группа аналитиков', leadName: 'Алина Гусева', turn: 8, leadStarted: false, memberCount: 3 })
    assert.notEqual(fresh, next, 'reminder differs on the next user turn so DSH appends it again')
    const started = buildTeamTurnReminder({ teamName: 'Группа аналитиков', leadName: 'Алина Гусева', turn: 7, leadStarted: true, memberCount: 3 })
    assert.match(started, /has already opened this turn/u)
    assert.match(started, /next user message arrives, it is a new team task/u)
    assert.match(started, /Finishing a task never releases the team/u)
    assert.doesNotMatch(started, /MANDATORY FIRST TOOL CALL/u)
    assert.equal(buildTeamTurnReminder({}), buildTeamTurnReminder({}), 'empty input is deterministic')
    assert.match(buildTeamTurnReminder({}), /team turn 0/u)
  })

  await test('team work and summon are rejected until the lead opens the turn', async () => {
    const dir = join(root, 'lead-first')
    const file = join(dir, 'data.json')
    const store = createStore({ file, log: silent })
    const roles = createRoleStore({ file: join(dir, 'roles.json'), log: silent })
    const memory = createMemoryStore({ file: join(dir, 'memory.json'), log: silent })
    let leadPending = true
    let leadStarted = 0
    const tool = makeExpertsTool(store, roles, memory, {
      leadRequired: () => leadPending,
      leadStarted: () => {
        leadPending = false
        leadStarted += 1
      },
    })
    const context = { agent: { id: 'team-session' } }
    roles.set('team-session', 'group', store.state().groups[0].id)
    const memberFirst = JSON.parse(await tool.execute({ action: 'work', id: 'seed-frontend', note: 'Вёрстка' }, context))
    assert.equal(memberFirst.ok, false)
    assert.equal(memberFirst.error.code, 'lead-first', 'a member piece cannot start before the lead')
    const summonFirst = JSON.parse(await tool.execute({ action: 'summon', ids: ['seed-frontend'], task: 'Вёрстка' }, context))
    assert.equal(summonFirst.ok, false)
    assert.equal(summonFirst.error.code, 'lead-first', 'summon cannot start before the lead')
    assert.equal(leadStarted, 0)
    const lead = JSON.parse(await tool.execute({ action: 'work', lead: true, note: 'Распределить вёрстку' }, context))
    assert.equal(lead.ok, true)
    assert.equal(leadStarted, 1, 'the lead report opens the turn')
    assert.ok(lead.workers.some((worker) => worker.lead === true), 'the lead is the first worker in the turn')
    assert.equal(lead.reportedWorkers.length, 1, 'the lead work card names only the lead')
    assert.equal(lead.reportedWorkers[0].lead, true)
    const member = JSON.parse(await tool.execute({ action: 'work', id: 'seed-frontend', note: 'Вёрстка' }, context))
    assert.equal(member.ok, true, 'after the lead opens the turn, a member piece is accepted')
    assert.ok(member.workers.some((worker) => worker.id === 'seed-frontend'), 'the member is recorded after the lead')
    assert.deepEqual(member.reportedWorkers.map((worker) => worker.id), ['seed-frontend'], 'the member card does not repeat the lead and other workers')
  })

  await test('any expert can chain helpers four levels deep and reports helper starts upward', async () => {
    const dir = join(root, 'nested-delegation')
    const file = join(dir, 'data.json')
    const store = createStore({ file, log: silent })
    const roles = createRoleStore({ file: join(dir, 'roles.json'), log: silent })
    const memory = createMemoryStore({ file: join(dir, 'memory.json'), log: silent })
    const sent = []
    const runtime = {
      getProvider: () => ({ name: 'fake-spawn' }),
      startActivation: async (spec) => ({ childId: spec.childId }),
      listDescendants: async () => [],
      rootOf: () => ({ id: 'nested-root-test' }),
      sendMessage: async (sender, targetId, content) => {
        sent.push({ senderId: sender?.id, targetId, text: content?.[0]?.text ?? '' })
        return 'message-id'
      },
    }
    const contextFor = (id) => ({
      agent: { id, ctx: { get: (name) => name === 'subagents' ? runtime : undefined } },
      signal: new AbortController().signal,
    })
    const tool = makeExpertsTool(store, roles, memory, {})
    const rootId = 'nested-root-session'
    roles.set(rootId, 'expert', 'seed-backend-python')
    const first = JSON.parse(await tool.execute({ action: 'summon', ids: ['seed-frontend'], task: 'Собрать интерфейс' }, contextFor(rootId)))
    assert.equal(first.ok, true)
    let currentChild = first.started[0].childId
    const chain = [currentChild]
    for (const nextExpert of ['seed-qa-auto', 'seed-designer', 'seed-data-engineer']) {
      const result = JSON.parse(await tool.execute({ action: 'summon', ids: [nextExpert], task: `Кусок ${nextExpert}` }, contextFor(currentChild)))
      assert.equal(result.ok, true, `a summoned expert at depth ${chain.length} can bring the next helper`)
      currentChild = result.started[0].childId
      chain.push(currentChild)
    }
    assert.equal(chain.length, 4, 'four delegation levels are open below the root')
    const blocked = JSON.parse(await tool.execute({ action: 'summon', ids: ['seed-devops'], task: 'Ещё кусок' }, contextFor(currentChild)))
    assert.equal(blocked.ok, false)
    assert.equal(blocked.error.code, 'delegation-depth', 'the fifth level is rejected')
    assert.equal(sent.length, 3, 'each nested caller notifies its parent at helper start')
    assert.ok(sent.every((message) => /привлёк помощников при начале работы|привлекла помощников при начале работы|привлечены помощники при начале работы/u.test(message.text)))
    assert.equal(sent[0].targetId, rootId, 'the first nested caller reports to the root')
    assert.match(sent[0].text, /Илья — Frontend-разработчик \(React\)/u, 'the summoning expert is named')
    assert.match(sent[0].text, /Роман — Автоматизатор тестов/u, 'the invited helper is named')
    assert.match(sent[2].text, /София — Продуктовый дизайнер привлекла помощников/u, 'a female caller uses the feminine form in the notice')
    assert.match(sent[0].text, /Кусок seed-qa-auto/u, 'the start notice carries the nested task')
    assert.equal(sent[1].targetId, chain[0], 'the next level reports to its own caller')
    assert.equal(sent[2].targetId, chain[1])
    // A summoned expert publishes an intermediate result upward: it lands on
    // the caller's worker row, where the live plate shows it immediately.
    const checkpoint = JSON.parse(await tool.execute({
      action: 'work',
      id: 'seed-frontend',
      artifact: 'ASCII-набросок: [Шапка] [Карточка] [Кнопка]',
    }, contextFor(chain[0])))
    assert.equal(checkpoint.ok, true)
    assert.equal(checkpoint.checkpoint, true)
    const rootWorker = roles.workers(rootId).find((worker) => worker.agentId === chain[0])
    assert.match(rootWorker.artifact, /ASCII-набросок/u, 'the artifact reaches the caller worker row')
    assert.equal(roles.workers(chain[0]).some((worker) => worker.agentId === undefined), false, 'the checkpoint does not add a self-worker to the child session')
  })

  await test('summon gives every expert a personal piece and closing cards keep the final result', async () => {
    const dir = join(root, 'personal-pieces')
    const file = join(dir, 'data.json')
    const store = createStore({ file, log: silent })
    const roles = createRoleStore({ file: join(dir, 'roles.json'), log: silent })
    const memory = createMemoryStore({ file: join(dir, 'memory.json'), log: silent })
    const activations = []
    const runtime = {
      getProvider: () => ({ name: 'fake-spawn' }),
      startActivation: async (spec) => {
        activations.push(spec)
        return { childId: spec.childId }
      },
      listDescendants: async () => [],
      rootOf: () => ({ id: 'root-session' }),
      sendMessage: async () => 'message-id',
    }
    const context = {
      agent: { id: 'root-session', ctx: { get: (name) => name === 'subagents' ? runtime : undefined } },
      signal: new AbortController().signal,
    }
    const tool = makeExpertsTool(store, roles, memory, {})
    roles.set('root-session', 'expert', 'seed-backend-python')
    const summon = JSON.parse(await tool.execute({
      action: 'summon',
      ids: ['seed-system-analyst', 'seed-qa-manual'],
      task: 'Проверить сценарий запуска нового продукта.',
      assignments: {
        'seed-system-analyst': 'Собрать требования к сценарию запуска.',
        'seed-qa-manual': 'Проверить сценарий запуска и вернуть отчёт.',
      },
    }, context))
    assert.equal(summon.ok, true)
    assert.equal(summon.started.length, 2)
    assert.equal(summon.started[0].note, 'Собрать требования к сценарию запуска.')
    assert.equal(summon.started[1].note, 'Проверить сценарий запуска и вернуть отчёт.')
    assert.equal(summon.started[0].gender, 'female', 'worker payload carries the expert gender')
    assert.ok(summon.started.every((entry) => entry.gender === 'male' || entry.gender === 'female'))
    const firstPrompt = activations.find((spec) => spec.childId === summon.started[0].childId).prompt[0].text
    const secondPrompt = activations.find((spec) => spec.childId === summon.started[1].childId).prompt[0].text
    assert.match(firstPrompt, /Собрать требования к сценарию запуска/u)
    assert.doesNotMatch(firstPrompt, /Проверить сценарий запуска и вернуть отчёт/u)
    assert.match(secondPrompt, /Проверить сценарий запуска и вернуть отчёт/u)
    assert.doesNotMatch(secondPrompt, /Собрать требования к сценарию запуска/u)
    assert.match(firstPrompt, /Общий контекст и цель/u)
    assert.match(firstPrompt, /единому формату/u)

    const finalCard = 'Статус: выполнено\nСделано: требования собраны\nРезультат: specs/launch.md\nПроверено: сверено с задачей\nОсталось: нет'
    const done = JSON.parse(await tool.execute({
      action: 'work',
      done: true,
      agent: summon.started[0].agentName,
      note: 'Требования собраны',
      artifact: finalCard,
    }, context))
    assert.equal(done.ok, true)
    assert.equal(done.retired, 1)
    const row = done.retiredWorkers[0]
    assert.equal(row.artifact, finalCard, 'closing artifact is stored before the worker is retired')
    assert.equal(row.note, 'Требования собраны')
    assert.equal(row.gender, 'female')
    assert.equal(row.assignedBy, store.state().experts.find((expert) => expert.id === 'seed-backend-python').name)
    assert.ok(roles.workers('root-session').some((worker) => worker.agentName === summon.started[1].agentName), 'the other piece stays active')

    const fallback = JSON.parse(await tool.execute({
      action: 'summon',
      ids: ['seed-frontend'],
      task: 'Общая задача без персонального поручения.',
    }, context))
    assert.equal(fallback.ok, true)
    assert.equal(fallback.started[0].note, 'Общая задача без персонального поручения.')
  })

  await test('state survives a reload from disk', () => {
    const file = join(root, 'reload', 'data.json')
    const first = createStore({ file, log: silent })
    first.saveExpert({ name: 'Перезапуск', direction: '1С', description: 'Проверяет сохранность.' })
    const second = createStore({ file, log: silent })
    const state = second.state()
    assert.equal(state.experts.length, 140)
    assert.ok(state.experts.some((expert) => expert.name === 'Перезапуск'))
  })

  await test('a corrupted document is backed up and the catalog reseeded', () => {
    const directory = join(root, 'broken')
    const file = join(directory, 'data.json')
    const store = createStore({ file, log: silent })
    store.state()
    writeFileSync(file, '{ this is not json', 'utf8')
    const recovered = createStore({ file, log: silent })
    const state = recovered.state()
    assert.equal(state.experts.length, 139)
    assert.equal(state.groups.length, 15)
    const backups = readdirSync(directory).filter((name) => name.includes('.corrupt-'))
    assert.equal(backups.length, 1)
  })

  await test('sanitizeData repairs a missing direction and skips unusable records', () => {
    const clean = sanitizeData({
      version: 1,
      experts: [
        { id: 'keep', name: 'Живой эксперт', description: 'Описание.' },
        { id: 'drop', name: '', direction: 'Backend' },
        { id: 'keep', name: 'Дубликат', direction: 'QA' },
      ],
      groups: [{ id: 'g1', name: 'Группа', expertIds: ['keep', 'missing'] }],
    })
    assert.ok(clean !== null)
    assert.equal(clean.experts.length, 2, 'the nameless record is skipped, the duplicate survives with a fresh id')
    assert.equal(clean.version, 13)
    assert.equal(clean.seedRevision, 0)
    assert.equal(clean.experts[0].enabled, true, 'missing enabled defaults to true')
    assert.equal(clean.experts[0].direction, 'Без направления')
    assert.deepEqual(clean.groups[0].expertIds, ['keep'])
    assert.equal(clean.groups[0].enabled, true)

    const explicit = sanitizeData({
      version: 1,
      experts: [{ id: 'off', name: 'Выключенный', direction: 'QA', description: '', enabled: false }],
      groups: [{ id: 'g', name: 'Группа', description: '', expertIds: ['off'], enabled: false }],
    })
    assert.equal(explicit.experts[0].enabled, false)
    assert.equal(explicit.groups[0].enabled, false)
    assert.equal(sanitizeData(null), null)
    assert.equal(sanitizeData({ experts: [] }), null)
  })

  await test('improve prompt asks for a full Russian role persona', () => {
    const fromScratch = buildImprovePrompt({ name: 'Анна', direction: 'Backend', description: '' })
    assert.ok(fromScratch.includes('Анна'))
    assert.ok(fromScratch.includes('Backend'))
    assert.ok(fromScratch.includes('с нуля'))
    assert.ok(fromScratch.includes('500–900 слов'))
    assert.match(fromScratch, /Личность и память/u)
    assert.match(fromScratch, /Критические правила/u)
    assert.match(fromScratch, /только по-русски/u)
    assert.ok(fromScratch.includes('Выведи только текст описания роли'))

    const rewrite = buildImprovePrompt({ name: 'Анна', direction: 'Backend', description: 'Старое описание.' })
    assert.ok(rewrite.includes('Старое описание.'))
    assert.ok(rewrite.includes('сохрани все факты'))
  })

  await test('model text cleanup removes wrappers and clamps the length', () => {
    assert.equal(sanitizeModelText('```\nОписание: Пишет API.\n```'), 'Пишет API.')
    assert.equal(sanitizeModelText('  «Аккуратный текст.»  '), 'Аккуратный текст.')
    const long = sanitizeModelText('а'.repeat(LIMITS.description + 500))
    assert.equal(long.length, LIMITS.description)
    assert.ok(long.endsWith('…'))
    assert.equal(sanitizeModelText(''), '')
  })
} finally {
  rmSync(root, { recursive: true, force: true })
}

if (failures.length > 0) {
  console.error(`\n${failures.length} test(s) failed, ${passed} passed`)
  process.exit(1)
}
console.log(`\nAll ${passed} checks passed`)
