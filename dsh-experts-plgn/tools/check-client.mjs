// Structural checks for the dsh_experts_plgn bundle before installation.
// usage: node tools/check-client.mjs
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const read = (relative) => readFileSync(join(root, relative), 'utf8')
const pkg = JSON.parse(read('package.json'))
const client = read('client.js')
const host = read('index.js')
const patch = read('cordis.patch.yml')

const checks = []
/** @param {string} name @param {() => void} fn */
function check(name, fn) {
  try {
    fn()
    checks.push({ name, ok: true })
    console.log(`ok - ${name}`)
  } catch (error) {
    checks.push({ name, ok: false, error })
    console.error(`not ok - ${name}`)
    console.error(error)
  }
}

check('package name matches the requested plugin id', () => {
  assert.equal(pkg.name, 'dsh_experts_plgn')
  assert.equal(pkg.type, 'module')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.ok(Array.isArray(pkg.dsh.client.inject))
})

check('client module id equals the package name and exports a client loader', () => {
  assert.match(client, /window\.__ModuleLoader__\.load\(\{/u)
  assert.match(client, /id:\s*'dsh_experts_plgn'/u)
  assert.match(client, /factory\(require\)/u)
  assert.match(client, /return \{\s*inject: \['slots', 'locale'\]/u)
})

check('client registers both the sidebar row and the main page under one id', () => {
  assert.match(client, /const PANEL_ID = 'experts'/u)
  assert.match(client, /inject\('sidebar\.panellist'/u)
  assert.match(client, /name: 'sidebar\.panellist',\s*id: PANEL_ID/u)
  assert.match(client, /inject\('main'/u)
  assert.match(client, /name: 'main', key: PANEL_ID/u)
})

check('client adds the composer role picker and the settings section', () => {
  assert.match(client, /inject\('conversation\.input\.right'/u)
  assert.match(client, /name: 'conversation\.input\.right', id: 'experts-role'/u)
  assert.match(client, /inject\('settings\.section'/u)
  assert.match(client, /name: 'settings\.section',\s*id: PANEL_ID/u)
  assert.match(client, /role\.view/u)
  assert.match(client, /selectable\.set/u)
  assert.match(client, /createPortal/u)
})

check('client imports only browser-allowed modules', () => {
  const requires = [...client.matchAll(/require\('([^']+)'\)/gu)].map((match) => match[1])
  assert.deepEqual([...new Set(requires)].sort(), ['react', 'react-dom'])
  assert.doesNotMatch(client, /@deepseek-ai\/dsh-client-/u)
  assert.doesNotMatch(client, /https?:\/\//u)
})

check('styles use theme tokens, not literal colours', () => {
  // The role icon set is fixed artwork and deliberately carries its own palette;
  // UI chrome must still come from theme tokens, so scan only the CSS template.
  const cssStart = client.indexOf('const CSS = `')
  const cssEnd = client.indexOf('\n`', cssStart)
  const styles = cssStart >= 0 && cssEnd > cssStart ? client.slice(cssStart, cssEnd) : client
  const literals = [...styles.matchAll(/#[0-9a-fA-F]{3,8}\b/gu)].map((match) => match[0])
  assert.deepEqual(literals, [], `literal colours in client styles: ${literals.join(', ')}`)
  assert.match(client, /var\(--dsw-alias-bg-base\)/u)
})

check('visible copy goes through the locale service', () => {
  assert.match(client, /locale\.register\(NS, id, dict\)/u)
  assert.match(client, /locale\.bind\(NS\)/u)
  assert.match(client, /'panel\.label': 'Эксперты'/u)
})

check('host registers the authenticated bridge, roles, the model path and the agent tool', () => {
  assert.match(host, /\/api\/dsh-experts-plgn\/rpc/u)
  assert.match(host, /connection\.admit/u)
  assert.match(host, /ctx\.get\('llm'\)/u)
  assert.match(host, /ctx\.tools\.register/u)
  assert.match(host, /export const inject = \['webServer', 'tools'\]/u)
  assert.match(host, /case 'role\.view'/u)
  assert.match(host, /case 'role\.set'/u)
  assert.match(host, /case 'selectable\.set'/u)
  assert.match(host, /agent\/created/u)
  assert.match(host, /systemPrompt\.section/u)
  assert.match(host, /order: 9000/u)
})

check('host imports only Node builtins and local modules', () => {
  const imports = [...host.matchAll(/from '([^']+)'/gu)].map((match) => match[1])
  for (const specifier of imports) {
    assert.ok(specifier.startsWith('node:') || specifier.startsWith('./'), `unexpected Host import ${specifier}`)
  }
})

check('role icons are shipped as a complete asset set', () => {
  const faces = readdirSync(join(root, 'assets', 'icons')).filter((name) => /^face-\d+\.webp$/u.test(name))
  const groups = readdirSync(join(root, 'assets', 'icons')).filter((name) => /^group-\d+\.webp$/u.test(name))
  assert.equal(faces.length, 36)
  assert.equal(groups.length, 48)
})

check('catalog ships versioned Russian role briefs and a seed migration', () => {
  const store = read('store.js')
  const seeds = read('seed-content.js')
  const extra = read('seed-extra.js')
  const game = read('seed-game.js')
  const workbuddy = read('seed-workbuddy.js')
  const icons = read('icon-catalog.js')
  const client = read('client.js')
  assert.match(store, /export const DATA_VERSION = 11/u)
  assert.match(store, /description: 12000/u)
  assert.match(store, /export function upgradeSeedContent/u)
  assert.match(store, /from '\.\/seed-workbuddy\.js'/u)
  assert.match(store, /\.\.\.WORKBUDDY_SEED_EXPERTS/u)
  assert.match(store, /\.\.\.WORKBUDDY_SEED_GROUPS/u)
  assert.match(seeds, /export const SEED_REVISION = 30/u)
  assert.match(seeds, /Ты — \*\*Ведущий разработчик\*\*/u)
  assert.match(seeds, /Ты — \*\*GameDesigner\*\*/u)
  assert.match(extra, /seed-team-lead/u)
  assert.match(extra, /seed-cio/u)
  assert.match(extra, /seed-1c-analyst/u)
  assert.match(extra, /seed-product-manager/u)
  assert.match(extra, /seed-group-architecture/u)
  assert.match(game, /seed-game-producer/u)
  assert.match(game, /seed-unity-developer/u)
  assert.match(game, /seed-game-qa/u)
  assert.match(game, /seed-group-games/u)
  assert.match(workbuddy, /export const WORKBUDDY_SEED_EXPERTS = \[/u)
  assert.match(workbuddy, /export const WORKBUDDY_SEED_GROUPS = \[/u)
  assert.match(workbuddy, /seed-wb-/u)
  assert.match(workbuddy, /seed-group-wb-/u)
  assert.ok((game.match(/id: 'seed-/gu) ?? []).length >= 13)
  assert.ok((seeds.match(/id: 'seed-/gu) ?? []).length >= 22)
  assert.ok((extra.match(/id: 'seed-/gu) ?? []).length >= 11)
  assert.ok((workbuddy.match(/"id": "seed-wb-/gu) ?? []).length >= 400, 'the WorkBuddy catalog is imported into the seed')
  assert.match(icons, /length: 36/u)
  assert.match(icons, /length: 48/u)
  assert.match(client, /const EXPERT_ICON_COUNT = 36/u)
  assert.match(client, /const ICON_DATA = \{/u)
  assert.match(client, /data:image\/webp;base64,/u)
  assert.match(client, /function IconPicker/u)
  assert.match(client, /FEMALE_FACE_IDS/u)
  assert.match(client, /MALE_FACE_IDS/u)
  assert.match(client, /dx-expert-gender/u)
  assert.match(client, /dx-role-tabs/u)
  assert.match(client, /role\.teams/u)
  assert.match(client, /dx-card-switch/u)
  assert.match(client, /toggleEntry/u)
  assert.ok(!/ActiveRoleChip|dx-active-role|conversation\.input\.dock/u.test(client), 'the duplicate role pill above the composer is gone')
  assert.match(client, /function ExpertsToolCard/u)
  assert.match(client, /tool\.call\.toolview/u)
  assert.ok(!/WorkingRoleNotice|conversation\.session\.header\.utilities|dx-working/u.test(client), 'no role indicator sits in the conversation header')
  assert.match(client, /tool\.finished/u)
  assert.match(host, /retiredWorkers/u)
  assert.match(host, /function canSpawnSubagents/u)
  assert.match(host, /action === 'summon'/u)
  assert.match(host, /startActivation/u)
  assert.match(host, /function summonRuntime/u)
  assert.match(client, /action !== 'summon'|action === 'summon'/u)
  assert.match(client, /function workerSignature/u)
  assert.match(host, /action === 'work'/u)
  assert.match(host, /function roleWorkersView/u)
  assert.match(host, /roles\.setWorkers/u)
  assert.match(host, /function sessionTeamId/u)
  assert.match(host, /teamId: selection\.team\.group\.id|view\.team = \{/u)
  const delegation = read('delegation.js')
  assert.match(delegation, /export function routeDelegation/u)
  assert.match(host, /routeDelegation/u)
  assert.match(host, /action === 'delegate'/u)
  assert.match(host, /role\.current/u)
  assert.match(host, /autoSelected/u)
  assert.match(host, /action === 'assign'/u)
  assert.match(client, /sameRoleSelection/u)
  assert.match(client, /role\.current/u)
  assert.match(delegation, /needsConfirmation/u)
  assert.match(delegation, /SPECIALTY_HINTS/u)
  const rolePrompt = read('role-prompt.js')
  assert.match(rolePrompt, /action `delegate`/u)
  assert.match(rolePrompt, /mcp__deft__search_skills/u)
  assert.match(rolePrompt, /bold line/u)
  assert.match(rolePrompt, /action `work`/u)
  assert.match(rolePrompt, /no subagent tool/u)
})

check('bundle patch inserts the package row once', () => {
  assert.match(patch, /id: experts-plgn/u)
  assert.match(patch, /name: dsh_experts_plgn/u)
  assert.equal((patch.match(/name: dsh_experts_plgn/gu) ?? []).length, 1)
})

check('display metadata is present in both locales and the detail document resolves', () => {
  for (const id of ['ru', 'en']) {
    const locale = JSON.parse(read(`locale/${id}.json`))
    assert.ok(typeof locale.meta?.title === 'string' && locale.meta.title !== '')
    assert.ok(typeof locale.meta?.description === 'string' && locale.meta.description.length > 80)
  }
  const ru = JSON.parse(read('locale/ru.json'))
  assert.equal(ru.meta.detail, 'docs/DETAIL.md')
  assert.ok(existsSync(join(root, 'docs', 'DETAIL.md')))
  const detail = read('docs/DETAIL.md').trim()
  assert.match(detail, /^!\[[^\]]+\]\(preview\.svg\)$/u)
  assert.ok(existsSync(join(root, 'docs', 'preview.svg')))

  const en = JSON.parse(read('locale/en.json'))
  assert.equal(en.meta.detail, 'docs/DETAIL.en.md')
  assert.ok(existsSync(join(root, 'docs', 'DETAIL.en.md')))
  assert.match(read('docs/DETAIL.en.md').trim(), /^!\[[^\]]+\]\(preview\.svg\)$/u)
})

check('icon is a self-contained SVG within the icon rules', () => {
  const icon = read('icon.svg').trim()
  assert.match(icon, /^<svg[^>]+viewBox="0 0 36 36"/u)
  assert.match(icon, /<\/svg>$/u)
  for (const banned of ['<script', '<style', '<image', 'foreignObject', ' onload=']) {
    assert.equal(icon.includes(banned), false, `icon must not contain ${banned}`)
  }
  assert.ok(Buffer.byteLength(icon, 'utf8') <= 256 * 1024)
})

check('manifest exports and files cover every runtime resource', () => {
  for (const exported of ['./index.js', './client.js', './locale/*.json', './icon.svg']) {
    assert.ok(Object.values(pkg.exports).includes(exported), `missing export ${exported}`)
  }
  for (const file of ['index.js', 'memory.js', 'reflect.js', 'checkpoints.js', 'store.js', 'seed-content.js', 'seed-groups.js', 'seed-extra.js', 'seed-game.js', 'seed-workbuddy.js', 'delegation.js', 'icon-catalog.js', 'improve.js', 'roles.js', 'role-prompt.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'assets/icons', 'docs', 'locale/*.json']) {
    assert.ok(pkg.files.includes(file), `missing files entry ${file}`)
  }
  for (const file of ['index.js', 'memory.js', 'reflect.js', 'checkpoints.js', 'store.js', 'seed-content.js', 'seed-groups.js', 'seed-extra.js', 'seed-game.js', 'seed-workbuddy.js', 'delegation.js', 'icon-catalog.js', 'improve.js', 'roles.js', 'role-prompt.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'README.md', 'LICENSE', 'NOTICE']) {
    assert.ok(existsSync(join(root, file)), `missing file ${file}`)
  }
})

check('expert ids and subagent names never start with a digit', () => {
  const store = read('store.js')
  const index = read('index.js')
  assert.ok(store.includes('function newId()'), 'store has a letter-start id generator')
  assert.ok(store.includes('/^\\d/u.test(id)'), 'id generator retries ids that start with a digit')
  assert.ok(index.includes('/^[a-z]/u.test(slugBody)'), 'subagent slug gets a letter prefix')
})

check('memory notebook is wired to the host, the tool and the settings page', () => {
  const index = read('index.js')
  const prompt = read('role-prompt.js')
  const memory = read('memory.js')
  assert.match(host, /from '\.\/memory\.js'/u)
  assert.match(memory, /export function createMemoryStore/u)
  assert.match(index, /action === 'remember' \|\| action === 'recall' \|\| action === 'forget'/u)
  assert.match(index, /memory\.captureExperience/u)
  assert.match(index, /reflectWithModel/u)
  assert.match(read('reflect.js'), /export async function reflectWithModel/u)
  assert.match(prompt, /Self-learning/u)
  assert.match(client, /memory\.set/u)
  assert.match(client, /toggleMemoryEntry/u)
  assert.match(client, /settings\.memoryAria/u)
})

check('intermediate results are wired to the prompt, the work tool and the executor card', () => {
  const index = read('index.js')
  const prompt = read('role-prompt.js')
  assert.match(index, /from '\.\/checkpoints\.js'/u)
  assert.match(index, /cleanArtifact\(args\?\.artifact\)/u)
  assert.match(index, /row\.artifact = worker\.artifact/u)
  assert.match(prompt, /checkpointInstruction\(checkpointFor\(expert\)/u)
  assert.match(prompt, /checkpointInstruction\(checkpointFor\(group, 'group'\)/u)
  assert.match(read('checkpoints.js'), /export function checkpointFor/u)
  assert.match(client, /dx-exec-artifact/u)
  assert.match(client, /tool\.checkpoint/u)
})

check('team turns re-engage the lead on every user task', () => {
  const index = read('index.js')
  const prompt = read('role-prompt.js')
  assert.match(index, /buildRolePrompt, buildTeamTurnReminder/u)
  assert.match(index, /name: 'dsh-experts-plgn:team-turn'/u)
  assert.match(index, /agent\/inbox\/claimed/u)
  assert.match(index, /roles\.setWorkers\(id, \[\]\)/u)
  assert.match(index, /leadRequired: teamLeadRequired/u)
  assert.match(index, /leadStarted: markTeamLeadStarted/u)
  assert.match(index, /code: 'lead-first'/u)
  assert.match(index, /hooks\.leadRequired\(sessionId\)/u)
  assert.match(prompt, /export function buildTeamTurnReminder/u)
  assert.match(prompt, /Finishing one task NEVER releases the team/u)
  assert.match(prompt, /Never answer a new user task as a solo assistant/u)
  assert.match(prompt, /MANDATORY FIRST TOOL CALL of this turn/u)
})

check('Tencent experts and duplicate role cards are removed by the seed generator', () => {
  const build = read('tools/build-workbuddy-seed.mjs')
  const store = read('store.js')
  assert.match(build, /TENCENT_MARK = \/tencent\|тенсент\/iu/u)
  assert.match(build, /function roleKey\(expert\)/u)
  assert.match(build, /curatedByRole/u)
  assert.match(build, /function survivorKey\(expert\)/u)
  assert.match(build, /replacement\.set\(expert\.id, curated\.id\)/u)
  assert.match(build, /if \(!retiredExperts\.includes\(id\)\) retiredExperts\.push\(id\)/u)
  assert.match(store, /'Безопасность и комплаенс',\s*'Глобальная разработка'/u)
  assert.doesNotMatch(store, /'Зона Tencent'/u)
})

check('every expert can bring helpers up to four delegation levels with upward notices', () => {
  const index = read('index.js')
  const prompt = read('role-prompt.js')
  assert.match(prompt, /Bringing in colleagues and helpers is allowed for EVERY expert/u)
  assert.match(prompt, /delegationLevel/u)
  assert.match(prompt, /maxDelegationLevel/u)
  assert.match(prompt, /action `summon`/u)
  assert.match(prompt, /search the whole catalog with the `experts` tool, action `list`/u)
  assert.match(prompt, /deepest allowed delegation level/u)
  assert.match(index, /const MAX_SUMMON_DEPTH = 4/u)
  assert.match(index, /maxDepth: MAX_SUMMON_DEPTH/u)
  assert.match(index, /const callerDepth = summonedDepths\.get\(sessionId\) \?\? 0/u)
  assert.match(index, /code: 'delegation-depth'/u)
  assert.match(index, /summonedDepths\.set\(childId, callerDepth \+ 1\)/u)
  assert.match(index, /summonedParents\.set\(childId, sessionId\)/u)
  assert.match(index, /summonedExperts\.set\(childId/u)
  assert.match(index, /sendProgressMessage/u)
  assert.match(index, /привлёк помощников при начале работы/u)
  assert.match(index, /сообщает при завершении работы/u)
  assert.match(index, /const colleagues = \[\.\.\.colleagueMap\.values\(\)\]/u)
  assert.match(prompt, /const colleagues = Array\.isArray\(selection\.colleagues\)/u)
})

check('live executor dock reports finished helpers and intermediate artifacts promptly', () => {
  const clientCode = read('client.js')
  const checkpoints = read('checkpoints.js')
  const index = read('index.js')
  assert.match(clientCode, /conversation\.composer\.dock/u)
  assert.match(clientCode, /id: 'experts-live-executors'/u)
  assert.match(clientCode, /function ExecutorsDock/u)
  assert.match(clientCode, /function LiveWorkerRow/u)
  assert.match(clientCode, /live\.working/u)
  assert.match(clientCode, /dx-live-artifact/u)
  assert.match(clientCode, /\}, 700\)/u)
  assert.match(clientCode, /worker\?\.status/u)
  assert.match(clientCode, /const finished = Array\.isArray\(data\.retiredWorkers\)/u)
  assert.match(checkpoints, /publish the compact artifact upward/u)
  assert.match(index, /checkpoint: true/u)
  assert.match(index, /return \{ \.\.\.worker, artifact: checkpointInput \}/u)
})

const failed = checks.filter((entry) => !entry.ok)
if (failed.length > 0) {
  console.error(`\n${failed.length} structural check(s) failed`)
  process.exit(1)
}
console.log(`\nAll ${checks.length} structural checks passed`)
