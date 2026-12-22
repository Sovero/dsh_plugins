// Live end-to-end verification for dsh_experts_plgn against a running DSH GUI.
//
// It drives the installed panel through the same browser session the user sees,
// exercises every user flow (both tabs, CRUD, the model-backed description
// button, filters, validation, keyboard, persistence, both colour schemes) and
// checks the real JSON document on disk after each mutation.
//
// It creates records named `E2E …` and removes them again, including on failure.
//
// usage: node tools/e2e.cjs [url]
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { homedir } = require('node:os')
const { join } = require('node:path')
const { open, sleep, OUT_DIR } = require('./gui.cjs')

const URL = process.argv[2] || process.env.DSH_WEB_URL || 'http://127.0.0.1:61644'
const DATA_FILE = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'experts-plgn', 'data.json')
const EXPERT = 'E2E Эксперт'
const EXPERT_EDITED = 'E2E Эксперт (изм.)'
const GROUP = 'E2E Группа'
const GROUP_EDITED = 'E2E Группа (изм.)'
const PREFIX = 'E2E '
const ANNA = 'Анна — Backend-разработчик (Python)'
const SERGEY = 'Сергей — Разработчик 1С'

const report = { steps: [], shots: [], failures: [], startedAt: new Date().toISOString() }
let gui
let currentStep = 'startup'
/** Session created by the composer checks, archived manually after the run. */
let composerSessionId = null
let previousSessionId = null

function note(message) {
  console.log(`  · ${message}`)
}

async function step(name, fn) {
  currentStep = name
  const started = Date.now()
  console.log(`STEP ${name}`)
  try {
    await fn()
    report.steps.push({ name, ok: true, ms: Date.now() - started })
    console.log(`  ok (${Date.now() - started} ms)`)
  } catch (error) {
    report.steps.push({ name, ok: false, ms: Date.now() - started, error: String(error && error.stack ? error.stack : error) })
    report.failures.push({ step: name, error: String(error && error.message ? error.message : error) })
    console.error(`  FAILED: ${error && error.message ? error.message : error}`)
    throw error
  }
}

async function evaluate(expression) {
  return gui.cdp.evaluate(expression)
}

async function waitFor(expression, label, timeout = 60_000) {
  const started = Date.now()
  let last
  while (Date.now() - started < timeout) {
    try {
      last = await evaluate(expression)
    } catch (error) {
      last = undefined
    }
    if (last) return last
    await sleep(300)
  }
  const diagnostic = await evaluate(`(() => {
    const root = document.querySelector('[data-dsh-experts-view]')
    return {
      panel: !!root,
      text: root ? root.innerText.slice(0, 500) : document.body.innerText.slice(0, 300),
      dialog: document.querySelector('.dx-dialog') ? document.querySelector('.dx-dialog').innerText.slice(0, 500) : null,
    }
  })()`).catch(() => null)
  throw new Error(`timeout waiting for ${label}${diagnostic === null ? '' : `; state=${JSON.stringify(diagnostic)}`}`)
}

/** Click a control by exact text or aria-label. */
async function click(label, scopeSelector) {
  const clicked = await evaluate(`(() => {
    const scope = ${scopeSelector ? `document.querySelector(${JSON.stringify(scopeSelector)})` : 'document'}
    if (!scope) return false
    const candidates = [...scope.querySelectorAll('button, [role="button"], [role="tab"], [role="menuitem"], a')]
    const hit = candidates.find((element) => (element.innerText || '').trim() === ${JSON.stringify(label)} || element.getAttribute('aria-label') === ${JSON.stringify(label)})
    if (!hit) return false
    hit.focus()
    hit.click()
    return true
  })()`)
  assert.equal(clicked, true, `control not found: ${label}${scopeSelector ? ` in ${scopeSelector}` : ''}`)
  return clicked
}

/** Click a control whose visible text starts with the label (compact button + count rows). */
async function clickStartsWith(label, scopeSelector) {
  const clicked = await evaluate(`(() => {
    const scope = ${scopeSelector ? `document.querySelector(${JSON.stringify(scopeSelector)})` : 'document'}
    if (!scope) return false
    const candidates = [...scope.querySelectorAll('button, [role="tab"], [role="menuitem"]')]
      .filter((element) => (element.innerText || '').trim().startsWith(${JSON.stringify(label)}))
      .sort((a, b) => a.innerText.length - b.innerText.length)
    if (candidates.length === 0) return false
    candidates[0].focus()
    candidates[0].click()
    return true
  })()`)
  assert.equal(clicked, true, `control not found starting with: ${label}`)
  return clicked
}

/** React controlled field: use the prototype setter, then dispatch input. */
async function setField(selector, value) {
  const applied = await evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return false
    const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set
    setter.call(element, ${JSON.stringify(value)})
    element.dispatchEvent(new Event('input', { bubbles: true }))
    return element.value
  })()`)
  assert.equal(applied, value, `field ${selector} did not accept the value`)
}

async function fieldValue(selector) {
  return evaluate(`(() => document.querySelector(${JSON.stringify(selector)})?.value ?? null)()`)
}

async function setSelect(selector, value) {
  const applied = await evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)})
    if (!element) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set
    setter.call(element, ${JSON.stringify(value)})
    element.dispatchEvent(new Event('change', { bubbles: true }))
    return element.value
  })()`)
  assert.equal(applied, value, `select ${selector} did not accept the value`)
}

async function findControl(selector, label) {
  return evaluate(`(() => {
    const scope = document.querySelector(${JSON.stringify(selector)})
    if (!scope) return null
    const button = [...scope.querySelectorAll('button')]
      .find((element) => (element.innerText || '').trim().includes(${JSON.stringify(label)}) || element.getAttribute('aria-label') === ${JSON.stringify(label)})
    return button === undefined ? null : { disabled: button.disabled === true, text: (button.innerText || '').trim() }
  })()`)
}

async function cardNames() {
  return evaluate(`(() => [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card .dx-name')].map((element) => (element.innerText || '').trim()))()`)
}

async function cardCount() {
  return evaluate(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length`)
}

async function clickCardAction(cardTitle, action) {
  const clicked = await evaluate(`(() => {
    const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')]
      .find((element) => (element.querySelector('.dx-name')?.innerText || '').trim() === ${JSON.stringify(cardTitle)})
    if (!card) return false
    const button = [...card.querySelectorAll('button')]
      .find((element) => (element.innerText || '').trim() === ${JSON.stringify(action)})
    if (!button) return false
    button.click()
    return true
  })()`)
  assert.equal(clicked, true, `card action ${action} not found on ${cardTitle}`)
}

async function openPanel() {
  const clicked = await evaluate(`(() => {
    const element = [...document.querySelectorAll('[aria-label="Эксперты"], [aria-label="Experts"]')]
      .find((candidate) => { const rect = candidate.getBoundingClientRect(); return rect.width > 0 && rect.height > 0 })
    if (!element) return false
    element.click()
    return true
  })()`)
  assert.equal(clicked, true, 'sidebar entry «Эксперты» not found')
  await waitFor(`!!document.querySelector('[data-dsh-experts-view]')`, 'experts panel root')
  await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length > 0`, 'expert cards')
}

async function openTab(label) {
  await clickStartsWith(label)
  await sleep(250)
}

async function pageFetch(op, payload) {
  return evaluate(`(async () => {
    try {
      const response = await fetch('/api/dsh-experts-plgn/rpc', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ op: ${JSON.stringify(op)}, payload: ${JSON.stringify(payload ?? null)} }),
      })
      const text = await response.text()
      return { status: response.status, body: text }
    } catch (error) {
      return { status: 0, body: String(error) }
    }
  })()`)
}

function readDocument() {
  return JSON.parse(readFileSync(DATA_FILE, 'utf8'))
}

async function shot(name, clip) {
  const file = await gui.shot(name, clip)
  report.shots.push(file)
  return file
}

async function panelRect() {
  return evaluate(`(() => {
    const root = document.querySelector('[data-dsh-experts-view]')
    if (!root) return null
    const rect = root.getBoundingClientRect()
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
  })()`)
}

async function setTheme(label) {
  await click('Меню аккаунта')
  await sleep(700)
  await clickStartsWith('Настройки')
  await sleep(1400)
  await clickStartsWith('Общие')
  await sleep(700)
  await waitFor(
    `(() => [...document.querySelectorAll('button')].some((element) => /^(Светлая|Тёмная|Система|Light|Dark|System)$/u.test((element.innerText || '').trim())))()`,
    'appearance controls',
  )
  const themeButton = await evaluate(`(() => {
    const button = [...document.querySelectorAll('button')]
      .find((element) => (element.innerText || '').trim().endsWith(${JSON.stringify(label)}))
    if (!button) return false
    button.focus()
    button.click()
    return true
  })()`)
  assert.equal(themeButton, true, `theme control «${label}» not found`)
  await sleep(900)
  await gui.key('Escape', 'Escape', 27, 0)
  await sleep(800)
}

async function closeDialog() {
  await gui.key('Escape', 'Escape', 27, 0)
  await waitFor(`!document.querySelector('.dx-dialog')`, 'dialog closed')
}

async function cleanup() {
  if (gui === undefined) return
  const state = await pageFetch('state')
  if (state.status !== 200) return
  let body
  try {
    body = JSON.parse(state.body)
  } catch {
    return
  }
  if (body.ok !== true) return
  // Restore any role the checks disabled, then drop temporary catalog records.
  for (const expert of body.value.experts.filter((entry) => entry.enabled === false)) {
    await pageFetch('selectable.set', { kind: 'expert', id: expert.id, enabled: true })
  }
  for (const group of body.value.groups.filter((entry) => entry.enabled === false)) {
    await pageFetch('selectable.set', { kind: 'group', id: group.id, enabled: true })
  }
  if (composerSessionId !== null && (previousSessionId === null || composerSessionId !== previousSessionId)) {
    await pageFetch('role.clear', { sessionId: composerSessionId })
  }
  for (const group of body.value.groups.filter((entry) => String(entry.name).startsWith(PREFIX))) {
    await pageFetch('group.delete', { id: group.id })
  }
  for (const expert of body.value.experts.filter((entry) => String(entry.name).startsWith(PREFIX))) {
    await pageFetch('expert.delete', { id: expert.id })
  }
}

/** Open Settings and switch to the plugin's «Эксперты» section. */
async function openExpertsSettings() {
  await click('Меню аккаунта')
  await sleep(650)
  await clickStartsWith('Настройки')
  await sleep(1400)
  const clicked = await evaluate(`(() => {
    const hit = [...document.querySelectorAll('button')]
      .filter((element) => (element.innerText || '').trim() === 'Эксперты'
        && !element.classList.contains('wtg9ga_panelRow')
        && !element.classList.contains('dx-role-trigger')
        && element.getBoundingClientRect().width > 0)
      .sort((left, right) => left.getBoundingClientRect().x - right.getBoundingClientRect().x)[0]
    if (!hit) return false
    hit.focus(); hit.click(); return true
  })()`)
  assert.equal(clicked, true, 'settings nav item «Эксперты» not found')
  await waitFor(`!!document.querySelector('.dx-settings')`, 'experts settings page')
  await waitFor(`document.querySelectorAll('.dx-settings-row').length > 0`, 'settings role rows')
}

/** Set one settings row switch to the requested state. */
async function setSettingsRole(name, enabled) {
  const current = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.dx-settings-row')].find((element) => (element.innerText || '').includes(${JSON.stringify(name)}))
    if (!row) return null
    return row.querySelector('.dx-switch')?.getAttribute('aria-checked') ?? null
  })()`)
  assert.notEqual(current, null, `settings row not found: ${name}`)
  if ((current === 'true') === enabled) return
  const clicked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.dx-settings-row')].find((element) => (element.innerText || '').includes(${JSON.stringify(name)}))
    const button = row?.querySelector('.dx-switch')
    if (!button) return false
    button.focus(); button.click(); return true
  })()`)
  assert.equal(clicked, true, `switch not clickable: ${name}`)
  await waitFor(
    `(() => {
      const row = [...document.querySelectorAll('.dx-settings-row')].find((element) => (element.innerText || '').includes(${JSON.stringify(name)}))
      return row?.querySelector('.dx-switch')?.getAttribute('aria-checked') === ${JSON.stringify(enabled ? 'true' : 'false')}
    })()`,
    `settings switch ${name}=${enabled}`,
  )
}

/** Start a fresh session and return its id. */
async function openNewSession() {
  // Remember what was open before the click: the suite must not act on it.
  previousSessionId = await evaluate(`(() => {
    const row = document.querySelector('.wnFoaW_sessionRow[data-row-key^="session:"][aria-selected="true"]')
    return row === null ? null : row.getAttribute('data-row-key').replace(/^session:/u, '')
  })()`)
  const clicked = await evaluate(`(() => {
    const candidates = [...document.querySelectorAll('button')].filter((element) => element.getBoundingClientRect().width > 0)
    const hit = candidates.find((element) => element.classList.contains('wtg9ga_newSession'))
      ?? candidates.find((element) => /Новая сессия|New session/u.test((element.innerText || '') + ' ' + (element.getAttribute('aria-label') || '')))
    if (!hit) return false
    hit.focus(); hit.click(); return true
  })()`)
  assert.equal(clicked, true, 'new-session button not found')
  await waitFor(`!!document.querySelector('.dx-role-trigger')`, 'composer role button')
  await sleep(500)
  const id = await evaluate(`(() => {
    const row = document.querySelector('.wnFoaW_sessionRow[data-row-key^="session:"][aria-selected="true"]')
    return row === null ? null : row.getAttribute('data-row-key').replace(/^session:/u, '')
  })()`)
  assert.notEqual(id, null, 'new session id not found')
  const rowTitle = await evaluate(`(() => { const row = document.querySelector('.wnFoaW_sessionRow[data-row-key^="session:"][aria-selected="true"]'); return row === null ? null : (row.innerText || '').replace(/\\s+/g, ' ').trim() })()`)
  assert.match(String(rowTitle), /Новая сессия|New session/u, 'the test runs only in a fresh blank conversation')
  // The suite must never touch a conversation the user already had open: if the
  // new-session click did not switch the selection, stop before any cleanup can
  // clear someone else's role.
  if (previousSessionId !== null) {
    assert.notEqual(id, previousSessionId, 'the new-session button did not switch the conversation')
  }
  return id
}

async function openRoleMenu() {
  // Меню могло остаться открытым с прошлого шага: повторный клик его закроет.
  if (await evaluate(`!!document.querySelector('.dx-role-menu')`)) return
  const opened = await evaluate(`(() => {
    const button = document.querySelector('.dx-role-trigger')
    if (!button) return false
    button.focus(); button.click(); return true
  })()`)
  assert.equal(opened, true, 'composer role button not found')
  await waitFor(`!!document.querySelector('.dx-role-menu')`, 'composer role menu')
}

/** Открыть вкладку меню роли и дождаться ожидаемого числа строк. */
async function ensureRoleTab(label, expected) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (!(await evaluate(`!!document.querySelector('.dx-role-menu')`))) await openRoleMenu()
    await openRoleTab(label)
    await sleep(250)
    const total = await evaluate(`document.querySelectorAll('.dx-role-menu .dx-role-item').length`)
    if (total === expected) return
    await gui.key('Escape', 'Escape', 27, 0)
    await sleep(220)
  }
  throw new Error(`role tab "${label}" did not render ${expected} items`)
}

async function pickRoleItem(label) {
  const clicked = await evaluate(`(() => {
    const hit = [...document.querySelectorAll('.dx-role-menu .dx-role-item, .dx-role-menu .dx-role-clear')]
      .find((element) => (element.innerText || '').includes(${JSON.stringify(label)}))
    if (!hit) return false
    hit.focus(); hit.click(); return true
  })()`)
  assert.equal(clicked, true, `role menu item not found: ${label}`)
  await waitFor(`!document.querySelector('.dx-role-menu')`, 'role menu closed')
}

/** Switch the role popover to Experts or Teams. */
async function openRoleTab(label) {
  const clicked = await evaluate(`(() => {
    const hit = [...document.querySelectorAll('.dx-role-menu .dx-role-tab')]
      .find((element) => (element.innerText || '').includes(${JSON.stringify(label)}))
    if (!hit) return false
    hit.focus(); hit.click(); return true
  })()`)
  assert.equal(clicked, true, `role tab not found: ${label}`)
  await sleep(120)
}

async function roleLabel() {
  return evaluate(`(() => (document.querySelector('.dx-role-trigger')?.innerText ?? '').trim())()`)
}

async function main() {
  gui = await open({ url: URL })
  try {
    await gui.load('light')
    await sleep(1200)

    await step('sidebar entry opens the page and the seeded catalog renders', async () => {
      await openPanel()
      assert.equal(await evaluate(`document.querySelectorAll('[data-dsh-experts-view] .dx-tab').length`), 2)
      assert.equal(await cardCount(), 455, 'four hundred fifty five seeded experts')
      const tabs = await evaluate(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-tab')].map((element) => (element.innerText || '').trim())`)
      assert.match(tabs[0], /Эксперты/u)
      assert.match(tabs[1], /Группы/u)
      assert.match(tabs[0], /455/u)
      assert.match(tabs[1], /32/u)
      assert.equal(await evaluate(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card .dx-switch').length`), 455, 'every expert card has a switch')
      const cardSwitch = await evaluate(`(() => {
        const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')].find((element) => (element.innerText || '').includes(${JSON.stringify(ANNA)}))
        const button = card?.querySelector('.dx-switch')
        if (!button) return false
        button.click(); return true
      })()`)
      assert.equal(cardSwitch, true, 'expert card switch exists')
      await waitFor(`(() => { const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')].find((element) => (element.innerText || '').includes(${JSON.stringify(ANNA)})); return card?.querySelector('.dx-switch')?.getAttribute('aria-checked') === 'false' })()`, 'expert switch off')
      await waitFor(`(() => { const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')].find((element) => (element.innerText || '').includes(${JSON.stringify(ANNA)})); return (card?.innerText || '').includes('Скрыт в диалоге') })()`, 'expert hidden tag')
      const afterOff = await pageFetch('state', {})
      assert.equal(JSON.parse(afterOff.body).value.experts.find((entry) => entry.name === ANNA).enabled, false, 'expert switch is persisted')
      await evaluate(`(() => { const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')].find((element) => (element.innerText || '').includes(${JSON.stringify(ANNA)})); card.querySelector('.dx-switch').click(); return true })()`)
      await waitFor(`(() => { const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')].find((element) => (element.innerText || '').includes(${JSON.stringify(ANNA)})); return card?.querySelector('.dx-switch')?.getAttribute('aria-checked') === 'true' })()`, 'expert switch on')
      await shot('expert-card-switch')
      const directions = await evaluate(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-chip')].map((element) => (element.innerText || '').trim())`)
      for (const required of ['Все', 'Backend', '1С', 'Аналитика', 'Дизайн', 'QA / тестирование']) {
        assert.ok(directions.some((label) => label.startsWith(required)), `direction chip ${required}`)
      }
      const rect = await panelRect()
      assert.ok(rect.width > 600 && rect.height > 500, 'panel fills the main column')
      await shot('experts-panel-light', rect)
      await shot('experts-page-light')
      await evaluate('window.scrollTo(0, 0)')
    })

    await step('search and direction filters work and can be cleared', async () => {
      await setField('[data-dsh-experts-view] .dx-search input', '1С')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 4`, 'filtered expert cards')
      const directions = await evaluate(`[...document.querySelectorAll('[data-dsh-experts-view] article.dx-card .dx-direction')].map((element) => (element.innerText || '').trim())`)
      assert.deepEqual(directions, ['1С', '1С', '1С', '1С'])

      await setField('[data-dsh-experts-view] .dx-search input', 'нет-такого-запроса-zzz')
      await waitFor(`!!document.querySelector('[data-dsh-experts-view] .dx-empty')`, 'no-results state')
      assert.match(await evaluate(`document.querySelector('[data-dsh-experts-view] .dx-empty').innerText`), /Ничего не найдено/u)
      await click('Сбросить фильтры')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 455`, 'cards restored')

      await clickStartsWith('Аналитика')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 2`, 'direction-filtered cards')
      const filtered = await evaluate(`[...document.querySelectorAll('[data-dsh-experts-view] article.dx-card .dx-direction')].map((element) => (element.innerText || '').trim())`)
      assert.deepEqual(filtered, ['Аналитика', 'Аналитика'])
      await clickStartsWith('Все')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 455`, 'cards restored again')
    })

    await step('the add form validates and closes on Escape', async () => {
      await click('Добавить эксперта')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'expert dialog')
      assert.equal(await evaluate(`!!document.querySelector('#dx-expert-name')`), true)
      const improve = await findControl('.dx-dialog', 'Улучшить нейросетью')
      assert.ok(improve !== null, 'improve control exists')
      assert.equal(improve.disabled, true, 'improve is disabled without a name and direction')
      await click('Сохранить', '.dx-dialog')
      await waitFor(`!!document.querySelector('.dx-dialog .dx-banner[data-kind="error"]')`, 'validation banner')
      assert.match(await evaluate(`document.querySelector('.dx-dialog .dx-banner').innerText`), /Укажите имя эксперта/u)
      assert.equal(await evaluate(`document.querySelector('#dx-expert-name').getAttribute('aria-invalid')`), 'true', 'invalid name marked')
      assert.equal(await evaluate(`document.activeElement?.id`), 'dx-expert-name', 'focus moved to the invalid field')
      await shot('expert-form-validation')
      await closeDialog()
      assert.equal(await evaluate(`!!document.querySelector('.dx-dialog')`), false)
      const focused = await evaluate(`(() => ({ tag: document.activeElement?.tagName ?? null, text: ((document.activeElement?.innerText ?? '').trim()).slice(0, 40) }))()`)
      assert.equal(focused.text, 'Добавить эксперта', `focus restored to the opener, got ${focused.tag}:${focused.text}`)
    })

    await step('a new expert is generated, saved and persisted across a reload', async () => {
      await click('Добавить эксперта')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'expert dialog')
      await setField('#dx-expert-name', EXPERT)
      await setField('#dx-expert-direction', 'Backend')
      await setSelect('#dx-expert-gender', 'female')
      const iconChoices = await evaluate(`document.querySelectorAll('.dx-dialog .dx-icon-choice').length`)
      assert.equal(iconChoices, 13, 'thirteen female portraits are offered')
      await evaluate(`document.querySelectorAll('.dx-dialog .dx-icon-choice')[9].click()`)
      assert.equal(await evaluate(`document.querySelectorAll('.dx-dialog .dx-icon-choice[data-selected="true"]').length`), 1, 'one face icon is selected')
      const improve = await findControl('.dx-dialog', 'Улучшить нейросетью')
      assert.equal(improve.disabled, false, 'improve is enabled with a name and direction')
      await click('Улучшить нейросетью', '.dx-dialog')
      const improveOutcome = await waitFor(
        `(() => {
          const dialog = document.querySelector('.dx-dialog')
          if (dialog === null) return { state: 'gone' }
          const field = document.querySelector('#dx-expert-description')
          if (field !== null && field.value.length > 100) return { state: 'done', length: field.value.length }
          const banner = dialog.querySelector('.dx-banner[data-kind="error"]')
          if (banner !== null) return { state: 'error', message: banner.innerText.slice(0, 500) }
          return null
        })()`,
        'generated description',
        240_000,
      )
      assert.equal(improveOutcome.state, 'done', `description generation ended as ${improveOutcome.state}: ${improveOutcome.message ?? ''}`)
      const description = await fieldValue('#dx-expert-description')
      assert.ok(description.length > 100, 'description long enough')
      assert.match(description, /[А-Яа-яЁё]/u, 'description is Russian')
      assert.equal((await findControl('.dx-dialog', 'Модель пишет')) === null, true, 'improve finished')
      const improvementNote = await evaluate(`document.querySelector('.dx-dialog')?.innerText.includes('Текст подготовлен моделью') ?? false`)
      assert.equal(improvementNote, true, 'model attribution is shown')
      await shot('expert-form-improved')
      await click('Сохранить', '.dx-dialog')
      await waitFor(`!document.querySelector('.dx-dialog')`, 'dialog closed after save')
      await waitFor(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-name')].some((element) => element.innerText.trim() === ${JSON.stringify(EXPERT)})`, 'new expert card')
      assert.equal(await cardCount(), 456)
      await shot('expert-created')
      const document = readDocument()
      const stored = document.experts.find((entry) => entry.name === EXPERT)
      assert.ok(stored !== undefined, 'expert written to disk')
      assert.ok(stored.description.length > 100)
      assert.equal(stored.direction, 'Backend')
      assert.equal(stored.gender, 'female', 'the chosen gender is stored')
      assert.equal(stored.icon, 'face-24', 'the chosen face icon is stored')

      await gui.load('light')
      await sleep(1000)
      await openPanel()
      await waitFor(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-name')].some((element) => element.innerText.trim() === ${JSON.stringify(EXPERT)})`, 'persisted expert after reload')
      assert.equal(await cardCount(), 456)
    })

    await step('an expert can be edited', async () => {
      await clickCardAction(EXPERT, 'Изменить')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'edit dialog')
      assert.equal(await fieldValue('#dx-expert-name'), EXPERT)
      await setField('#dx-expert-name', EXPERT_EDITED)
      await setField('#dx-expert-description', 'E2E-описание после редактирования: проверяет сохранение и обновление карточки.')
      await click('Сохранить', '.dx-dialog')
      await waitFor(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-name')].some((element) => element.innerText.trim() === ${JSON.stringify(EXPERT_EDITED)})`, 'edited expert card')
      const names = await cardNames()
      assert.equal(names.includes(EXPERT), false)
      const stored = readDocument().experts.find((entry) => entry.name === EXPERT_EDITED)
      assert.ok(stored !== undefined)
      assert.match(stored.description, /E2E-описание/u)
      assert.equal(stored.gender, 'female', 'editing keeps the chosen gender')
      assert.equal(stored.icon, 'face-24', 'editing keeps the chosen icon')
    })

    await step('an expert can be deleted, and groups keep working', async () => {
      await clickCardAction(EXPERT_EDITED, 'Удалить')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'delete confirmation')
      assert.match(await evaluate(`document.querySelector('.dx-dialog').innerText`), /Удалить эксперта/u)
      await shot('expert-delete-confirm')
      await click('Удалить', '.dx-dialog')
      await waitFor(`!document.querySelector('.dx-dialog')`, 'confirmation closed')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 455`, 'deleted expert gone')
      assert.equal(readDocument().experts.some((entry) => entry.name === EXPERT_EDITED), false)
    })

    await step('the groups tab shows the seeded teams', async () => {
      await openTab('Группы')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 32`, 'thirty two seeded groups')
      const names = await cardNames()
      for (const expected of ['Компания по разработке ПО', 'Группа разработчиков 1С', 'Группа аналитиков', 'Студия дизайна', 'Отдел контроля качества', 'Платформа и инфраструктура', 'Архитектура и управление ИТ', 'Разработка игр']) {
        assert.ok(names.includes(expected), `group ${expected}`)
      }
      for (const removed of ['Налоговый комплаенс', 'Анализ данных Huashu', 'Умная проверка счетов', 'Эксперты NCRE', 'Подбор научного журнала v3.1', 'Контент для автопрома', 'Makers Dev: разработка EdgeOne']) {
        assert.ok(!names.includes(removed), `removed group ${removed} is absent`)
      }
      const disableAnna = await pageFetch('selectable.set', { kind: 'expert', id: 'seed-backend-python', enabled: false })
      assert.equal(disableAnna.status, 200, 'expert disabled before team switch')
      const groupCard = `[...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')].find((element) => (element.innerText || '').includes('Компания по разработке ПО'))`
      const groupSwitch = await evaluate(`(() => { const card = ${groupCard}; const button = card?.querySelector('.dx-switch'); if (!button) return false; button.click(); return true })()`)
      assert.equal(groupSwitch, true, 'group card switch exists')
      await waitFor(`(() => { const card = ${groupCard}; return card?.querySelector('.dx-switch')?.getAttribute('aria-checked') === 'false' })()`, 'group switch off')
      await evaluate(`(() => { const card = ${groupCard}; card.querySelector('.dx-switch').click(); return true })()`)
      await waitFor(`(() => { const card = ${groupCard}; return card?.querySelector('.dx-switch')?.getAttribute('aria-checked') === 'true' })()`, 'group switch on')
      const afterGroupOn = await pageFetch('state', {})
      const afterGroups = JSON.parse(afterGroupOn.body).value
      assert.equal(afterGroups.experts.find((entry) => entry.id === 'seed-backend-python').enabled, true, 'enabling a team enables its disabled experts')
      await shot('group-card-switch')
      const first = await evaluate(`(() => {
        const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')][0]
        return { text: card.innerText.slice(0, 200), icon: card.querySelectorAll('.dx-card-head .dx-role-visual img').length }
      })()`)
      assert.ok(first.icon > 0, 'group icon renders')
      assert.match(first.text, /Состав|участник/u)
      await shot('groups-tab-light')

      const expanded = await evaluate(`(() => {
        const card = [...document.querySelectorAll('[data-dsh-experts-view] article.dx-card')]
          .find((element) => (element.querySelector('.dx-name')?.innerText || '').includes('Компания по разработке ПО'))
        if (!card) return false
        const button = [...card.querySelectorAll('button')].find((element) => (element.innerText || '').trim().startsWith('Состав'))
        if (!button) return false
        button.click()
        return true
      })()`)
      assert.equal(expanded, true, 'member list toggle found')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] .dx-members .dx-member').length === 16`, 'expanded member list')
      const memberLines = await evaluate(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-members .dx-member')].map((element) => element.innerText.replace(/\\n+/gu, ' | '))`)
      assert.ok(memberLines.some((line) => line.includes(ANNA)), 'member names in expanded list')
      assert.ok(memberLines.every((line) => line.includes('|')), 'every member shows a direction')
      await shot('group-members-expanded')
      await click('Скрыть состав', '[data-dsh-experts-view]')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] .dx-members').length === 0`, 'member list collapsed')
    })

    await step('a group is created with members, edited and deleted', async () => {
      await click('Добавить группу')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'group dialog')
      await click('Сохранить', '.dx-dialog')
      await waitFor(`!!document.querySelector('.dx-dialog .dx-banner[data-kind="error"]')`, 'group name validation')
      assert.equal(await evaluate(`document.querySelector('#dx-group-name').getAttribute('aria-invalid')`), 'true', 'invalid group name marked')
      assert.equal(await evaluate(`document.activeElement?.id`), 'dx-group-name', 'focus moved to the group name')
      await setField('#dx-group-name', GROUP)
      await setField('#dx-group-description', 'E2E: группа для проверки выбора участников и сохранения.')
      const groupIconChoices = await evaluate(`document.querySelectorAll('.dx-dialog .dx-icon-choice').length`)
      assert.equal(groupIconChoices, 48, 'forty-eight group icons are offered')
      await evaluate(`document.querySelectorAll('.dx-dialog .dx-icon-choice')[3].click()`)
      const picked = await evaluate(`(() => {
        const wanted = ['Анна ', 'Сергей ']
        const done = new Set()
        let count = 0
        for (const row of document.querySelectorAll('.dx-dialog .dx-member-row')) {
          const hit = wanted.find((name) => !done.has(name) && (row.innerText || '').includes(name))
          if (hit === undefined) continue
          done.add(hit)
          row.click()
          count += 1
          if (done.size === wanted.length) break
        }
        return count
      })()`)
      assert.equal(picked, 2, 'two members picked')
      assert.match(await evaluate(`document.querySelector('.dx-dialog').innerText`), /Выбрано: 2/u)
      await click('Сохранить', '.dx-dialog')
      await waitFor(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-name')].some((element) => element.innerText.trim() === ${JSON.stringify(GROUP)})`, 'new group card')
      assert.equal(await cardCount(), 33)
      const stored = readDocument().groups.find((entry) => entry.name === GROUP)
      assert.ok(stored !== undefined)
      assert.equal(stored.expertIds.length, 2)
      assert.equal(stored.icon, 'group-4', 'the chosen group icon is stored')
      await shot('group-created')
      await clickCardAction(GROUP, 'Изменить')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'group edit dialog')
      await setField('#dx-group-name', GROUP_EDITED)
      await click('Сохранить', '.dx-dialog')
      await waitFor(`[...document.querySelectorAll('[data-dsh-experts-view] .dx-name')].some((element) => element.innerText.trim() === ${JSON.stringify(GROUP_EDITED)})`, 'edited group card')
      assert.ok(readDocument().groups.some((entry) => entry.name === GROUP_EDITED))
      await clickCardAction(GROUP_EDITED, 'Удалить')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'group delete confirmation')
      await click('Удалить', '.dx-dialog')
      await waitFor(`document.querySelectorAll('[data-dsh-experts-view] article.dx-card').length === 32`, 'group deleted')
      assert.equal(readDocument().groups.some((entry) => String(entry.name).startsWith(PREFIX)), false)
    })

    await step('Settings → Experts can hide a role from the composer', async () => {
      composerSessionId = await openNewSession()
      report.composerSessionId = composerSessionId
      const geometry = await evaluate(`(() => {
        const trigger = document.querySelector('.dx-role-trigger')
        const model = [...document.querySelectorAll('[aria-label]')]
          .find((element) => /Выберите модель|Select model/u.test(element.getAttribute('aria-label') || '') && element.getBoundingClientRect().width > 0)
        if (!trigger || !model) return null
        const t = trigger.getBoundingClientRect()
        const m = model.getBoundingClientRect()
        return { trigger: { x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.width) }, model: { x: Math.round(m.x), y: Math.round(m.y), w: Math.round(m.width) } }
      })()`)
      assert.notEqual(geometry, null, 'composer role button or model selector missing')
      assert.ok(geometry.trigger.x + geometry.trigger.w <= geometry.model.x + 1, 'role button sits left of the model selector')
      assert.equal(geometry.trigger.y, geometry.model.y, 'role button and model selector share the row')
      await shot('composer-role-button')

      await openExpertsSettings()
      const page = await evaluate(`(() => {
        const root = document.querySelector('.dx-settings')
        return {
          title: root?.querySelector('.dx-settings-title')?.innerText ?? null,
          rows: root?.querySelectorAll('.dx-settings-row').length ?? 0,
          switches: root?.querySelectorAll('.dx-settings-row .dx-switch').length ?? 0,
          tabs: [...(root?.querySelectorAll('.dx-tabs .dx-tab') ?? [])].map((element) => (element.innerText || '').trim().replace(/\\s+/gu, ' ')),
          groups: [...(root?.querySelectorAll('.dx-settings-group-head') ?? [])].map((element) => (element.innerText || '').trim().replace(/\\n+/gu, ' | ')),
        }
      })()`)
      assert.match(page.title, /Роли экспертов/u)
      assert.equal(page.rows, 455, 'the default Experts tab lists only the 455 experts')
      assert.equal(page.switches, 455, 'one availability switch per expert row')
      assert.match(page.tabs[0], /Эксперты\s+455/u)
      assert.match(page.tabs[1], /Группы\s+32/u)
      assert.ok(page.groups.some((line) => line.includes('Эксперты')))
      await shot('settings-roles')

      const groupsTab = await evaluate(`(() => {
        document.querySelector('#dx-settings-tab-groups')?.click()
        return true
      })()`)
      assert.equal(groupsTab, true)
      await waitFor(`document.querySelectorAll('.dx-settings-row').length === 32`, 'Groups tab lists 32 groups')
      assert.equal(await evaluate(`document.querySelectorAll('.dx-settings-row .dx-switch').length`), 32, 'one switch per group row')
      await shot('settings-roles-groups')
      await evaluate(`document.querySelector('#dx-settings-tab-experts')?.click()`)
      await waitFor(`document.querySelectorAll('.dx-settings-row').length === 455`, 'Experts tab comes back')

      await setSettingsRole(ANNA, false)
      const disabledRow = await evaluate(`(() => {
        const row = [...document.querySelectorAll('.dx-settings-row')].find((element) => (element.innerText || '').includes(${JSON.stringify(ANNA)}))
        return row === null ? null : { checked: row.querySelector('.dx-switch').getAttribute('aria-checked'), disabled: row.getAttribute('data-disabled'), text: row.innerText.replace(/\\n+/gu, ' | ') }
      })()`)
      assert.equal(disabledRow.checked, 'false')
      assert.equal(disabledRow.disabled, 'true')
      assert.match(disabledRow.text, /выключен/u)
      await shot('settings-roles-disabled')
      await gui.key('Escape', 'Escape', 27, 0)
      await waitFor(`!document.querySelector('.dx-settings')`, 'settings closed')
      await sleep(500)

      await openRoleMenu()
      const menuWithout = await evaluate(`document.querySelector('.dx-role-menu').innerText`)
      assert.equal(menuWithout.includes(ANNA), false, 'disabled expert is not offered')
      assert.ok(menuWithout.includes('Максим — Backend-разработчик (Node.js/TypeScript)'), 'other experts stay offered')
      await shot('role-menu-disabled-filtered')
      await gui.key('Escape', 'Escape', 27, 0)
      await waitFor(`!document.querySelector('.dx-role-menu')`, 'role menu closed')

      await openExpertsSettings()
      await setSettingsRole(ANNA, true)
      await gui.key('Escape', 'Escape', 27, 0)
      await waitFor(`!document.querySelector('.dx-settings')`, 'settings closed again')
      await sleep(500)
      await openRoleMenu()
      assert.ok((await evaluate(`document.querySelector('.dx-role-menu').innerText`)).includes(ANNA), 're-enabled expert is offered again')
      const menuRect = await evaluate(`(() => { const rect = document.querySelector('.dx-role-menu').getBoundingClientRect(); return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, viewport: { w: innerWidth, h: innerHeight } } })()`)
      assert.ok(menuRect.x >= 0 && menuRect.right <= menuRect.viewport.w + 1, 'role menu fits horizontally')
      assert.ok(menuRect.y >= 0 && menuRect.bottom <= menuRect.viewport.h + 1, 'role menu fits vertically')
    })

    await step('the composer button shows the selected expert, group and clear state', async () => {
      assert.equal(await evaluate(`document.querySelectorAll('.dx-role-menu .dx-role-tab').length`), 2, 'two role tabs')
      assert.equal(await evaluate(`document.querySelector('.dx-role-menu .dx-role-tab[data-active="true"]')?.innerText.includes('Эксперты') ?? false`), true, 'experts tab is active by default')
      await pickRoleItem(ANNA)
      await waitFor(`(document.querySelector('.dx-role-trigger')?.innerText ?? '').trim() === ${JSON.stringify(ANNA)}`, 'expert label')
      assert.equal(await evaluate(`document.querySelector('.dx-role-trigger').getAttribute('data-selected')`), 'true')
      const expertSelection = await pageFetch('role.view', { sessionId: composerSessionId })
      assert.equal(JSON.parse(expertSelection.body).value.selection.name, ANNA)
      await shot('composer-role-expert')

      await openRoleMenu()
      await ensureRoleTab('Команды', 32)
      await pickRoleItem('Группа аналитиков')
      await waitFor(`(document.querySelector('.dx-role-trigger')?.innerText ?? '').trim() === 'Группа аналитиков'`, 'group label')
      const groupSelection = await pageFetch('role.view', { sessionId: composerSessionId })
      assert.equal(JSON.parse(groupSelection.body).value.selection.kind, 'group')
      await shot('composer-role-group')

      const autoSwitch = await pageFetch('role.set', { sessionId: composerSessionId, kind: 'expert', id: 'seed-backend-node' })
      assert.equal(autoSwitch.status, 200, 'external role switch accepted')
      await waitFor(`(document.querySelector('.dx-role-trigger')?.innerText ?? '').trim() === 'Максим — Backend-разработчик (Node.js/TypeScript)'`, 'composer follows an external role switch')
      await shot('composer-role-auto-switched')

      await openRoleMenu()
      await pickRoleItem('Без роли')
      await waitFor(`(document.querySelector('.dx-role-trigger')?.innerText ?? '').trim().toLocaleUpperCase('ru') === 'ЭКСПЕРТЫ'`, 'cleared label')
      assert.equal(await evaluate(`document.querySelector('.dx-role-trigger').getAttribute('data-selected')`), 'false')
      const cleared = await pageFetch('role.view', { sessionId: composerSessionId })
      assert.equal(JSON.parse(cleared.body).value.selection, null)
      await shot('composer-role-cleared')
    })

    await step('the bridge answers protocol errors and refuses non-POST calls', async () => {
      const invalid = await pageFetch('unknown-operation', {})
      assert.equal(invalid.status, 200)
      const invalidBody = JSON.parse(invalid.body)
      assert.equal(invalidBody.ok, false)
      assert.equal(invalidBody.error.code, 'unknown-op')

      const rejected = await pageFetch('expert.save', { name: '', direction: 'Backend' })
      assert.equal(rejected.status, 200)
      const rejectedBody = JSON.parse(rejected.body)
      assert.equal(rejectedBody.ok, false)
      assert.equal(rejectedBody.error.code, 'name-required')

      const getCall = await evaluate(`(async () => { const response = await fetch('/api/dsh-experts-plgn/rpc', { method: 'GET', credentials: 'same-origin' }); return response.status })()`)
      assert.equal(getCall, 405)

      const crossSite = await evaluate(`(async () => {
        const response = await fetch('/api/dsh-experts-plgn/rpc', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'state' }) })
        return response.status
      })()`)
      assert.ok([200, 401, 403, 503].includes(crossSite), `unexpected unauthenticated status ${crossSite}`)
      note(`unauthenticated bridge status: ${crossSite}`)
    })

    await step('the panel renders in the dark theme and restores the light preference', async () => {
      await setTheme('Тёмная')
      await openPanel()
      await sleep(500)
      const darkState = await evaluate(`(() => {
        const root = document.querySelector('[data-dsh-experts-view]')
        const card = root.querySelector('article.dx-card')
        const parse = (value) => {
          const match = value.match(/rgba?\\(([^)]+)\\)/u)
          return match === null ? null : match[1].split(',').slice(0, 3).map((part) => Number(part.trim()) / 255)
        }
        const rootColor = parse(getComputedStyle(root).backgroundColor)
        const cardColor = parse(getComputedStyle(card).backgroundColor)
        const textColor = parse(getComputedStyle(card.querySelector('.dx-name')).color)
        return {
          darkAttribute: document.body.hasAttribute('data-ds-dark-theme'),
          rootColor, cardColor, textColor,
          overflow: root.scrollWidth > root.clientWidth + 1,
        }
      })()`)
      assert.equal(darkState.overflow, false)
      assert.ok(darkState.rootColor !== null && darkState.textColor !== null, 'resolved colours')
      const luminance = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
      assert.ok(luminance(darkState.rootColor) < 0.35, `dark root background, got ${JSON.stringify(darkState.rootColor)}`)
      assert.ok(luminance(darkState.textColor) > 0.55, `light text on dark, got ${JSON.stringify(darkState.textColor)}`)
      assert.ok(luminance(darkState.cardColor) < 0.4, `dark card surface, got ${JSON.stringify(darkState.cardColor)}`)
      await shot('experts-page-dark')
      const rect = await panelRect()
      await shot('experts-panel-dark', rect)
      await setTheme('Светлая')
      await openPanel()
      await sleep(400)
      const lightRoot = await evaluate(`getComputedStyle(document.querySelector('[data-dsh-experts-view]')).backgroundColor`)
      assert.ok(lightRoot !== null)
    })

    await step('the panel and the form fit a narrow 720 px viewport', async () => {
      await gui.cdp.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 900, deviceScaleFactor: 1, mobile: false })
      await gui.load('light')
      await sleep(900)
      await openPanel()
      const metrics = await evaluate(`(() => {
        const root = document.querySelector('[data-dsh-experts-view]')
        const cards = [...root.querySelectorAll('article.dx-card')]
        const first = cards[0]?.getBoundingClientRect()
        return {
          viewport: innerWidth,
          overflow: root.scrollWidth > root.clientWidth + 1,
          cardWidth: Math.round(first?.width ?? 0),
          headingVisible: (root.querySelector('.dx-title')?.getBoundingClientRect().width ?? 0) > 0,
        }
      })()`)
      assert.equal(metrics.viewport, 720)
      assert.equal(metrics.overflow, false, 'no horizontal overflow at 720 px')
      assert.ok(metrics.cardWidth > 260, `cards remain usable at 720 px (${metrics.cardWidth})`)
      await shot('experts-narrow-720')
      await click('Добавить эксперта')
      await waitFor(`!!document.querySelector('.dx-dialog')`, 'dialog at 720 px')
      const dialogFit = await evaluate(`(() => {
        const dialog = document.querySelector('.dx-dialog')
        const rect = dialog.getBoundingClientRect()
        return { x: rect.x, width: rect.width, overflow: dialog.scrollWidth > dialog.clientWidth + 1, viewport: innerWidth }
      })()`)
      assert.equal(dialogFit.overflow, false, 'dialog content does not overflow at 720 px')
      assert.ok(dialogFit.x >= 0 && dialogFit.x + dialogFit.width <= dialogFit.viewport + 1, 'dialog fits horizontally')
      await shot('expert-dialog-720')
      await closeDialog()
      await gui.cdp.send('Emulation.clearDeviceMetricsOverride')
      await gui.load('light')
      await sleep(800)
      await openPanel()
    })

    await step('the panel is clean in the browser console', async () => {
      const relevant = gui.cdp.events.filter((event) => {
        if (event.method === 'Runtime.exceptionThrown') {
          const text = event.params?.exceptionDetails?.exception?.description ?? event.params?.exceptionDetails?.text ?? ''
          return /expert|dx-|slot entry crashed/iu.test(text)
        }
        if (event.method === 'Log.entryAdded' && event.params?.entry?.level === 'error') {
          return /experts|slot entry crashed/iu.test(event.params.entry.text)
        }
        if (event.method === 'Runtime.consoleAPICalled' && event.params?.type === 'error') {
          const text = (event.params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ')
          return /experts|slot entry crashed/iu.test(text)
        }
        return false
      })
      assert.deepEqual(relevant, [], `console errors: ${JSON.stringify(relevant, null, 1)}`)
    })
  } finally {
    try {
      if (gui !== undefined) {
        const dark = await evaluate('document.body.hasAttribute("data-ds-dark-theme")').catch(() => false)
        if (dark) await setTheme('Светлая')
      }
    } catch (error) {
      console.error('theme restore failed:', error)
    }
    try {
      await cleanup()
    } catch (error) {
      console.error('cleanup failed:', error)
    }
    report.finishedAt = new Date().toISOString()
    report.shots = [...new Set(report.shots)]
    const fs = require('node:fs')
    fs.mkdirSync(OUT_DIR, { recursive: true })
    fs.writeFileSync(join(OUT_DIR, 'e2e-report.json'), JSON.stringify(report, null, 1))
    await gui.close()
  }

  if (report.failures.length > 0) {
    console.error(`\nFAILED at «${currentStep}»`)
    process.exitCode = 1
    return
  }
  console.log(`\nE2E OK — ${report.steps.length} steps`)
  console.log('shots:\n' + report.shots.join('\n'))
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error) => {
    console.error('FAILED', error)
    if (report.failures.length === 0) report.failures.push({ step: currentStep, error: String(error && error.message ? error.message : error) })
    process.exit(1)
  },
)
