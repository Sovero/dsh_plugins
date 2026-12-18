// Reflection tests for dsh_experts_plgn self-learning memory.
// usage: node tools/test-reflect.mjs
import assert from 'node:assert/strict'
import { buildReflectionPrompt, parseReflectionResponse, reflectWithModel, REFLECT_MAX_NOTES } from '../reflect.js'
import { MEMORY_LIMITS } from '../memory.js'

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

try {
  await test('reflection prompt carries the role, task, bounded report and known notes', () => {
    const prompt = buildReflectionPrompt({
      roleKind: 'group',
      roleName: 'Команда разработки',
      task: 'Починить сборку',
      report: 'Собрали. Причина была в устаревшем lock-файле.',
      known: ['Проект использует pnpm.', 'Уже известная заметка.'],
    })
    assert.match(prompt, /Роль \(команда\): Команда разработки/u)
    assert.match(prompt, /Задача пользователя:\nПочинить сборку/u)
    assert.match(prompt, /Причина была в устаревшем lock-файле/u)
    assert.match(prompt, /- Проект использует pnpm\./u)
    assert.match(prompt, /От 0 до 3 заметок/u)
    assert.match(prompt, /Верни строго один JSON-массив/u)
    const huge = buildReflectionPrompt({ roleName: 'X', task: 'a'.repeat(5000), report: 'b'.repeat(9000), known: [] })
    assert.ok(huge.length < 6000, 'prompt input is bounded')
    assert.match(huge, /Уже известные заметки этой роли: нет/u)
    assert.equal(buildReflectionPrompt({ roleKind: 'expert', roleName: 'Анна' }).includes('не передан'), true)
  })

  await test('parser accepts JSON arrays, code fences and the notes wrapper', () => {
    const direct = parseReflectionResponse('[{"kind":"lesson","text":"Всегда запускайте тесты перед коммитом."},{"kind":"fact","text":"Сборка проекта идёт через pnpm build."}]')
    assert.equal(direct.length, 2)
    assert.equal(direct[0].kind, 'lesson')
    assert.equal(direct[1].kind, 'fact')
    const fenced = parseReflectionResponse('```json\n[{"kind":"decision","text":"Выбрали SQLite для локального кэша."}]\n```')
    assert.equal(fenced.length, 1)
    assert.equal(fenced[0].kind, 'decision')
    const wrapped = parseReflectionResponse('Вот результат:\n{"notes":[{"kind":"preference","text":"Пользователь предпочитает краткие ответы без вступлений."}]}')
    assert.equal(wrapped.length, 1)
    assert.equal(wrapped[0].kind, 'preference')
    const noisy = parseReflectionResponse('Вот заметки: [{"kind":"lesson","text":"Сначала проверяем схему данных, потом пишем миграцию."}] — готово.')
    assert.equal(noisy.length, 1)
  })

  await test('parser sanitizes kinds, drops short items, deduplicates and bounds the result', () => {
    const result = parseReflectionResponse(JSON.stringify([
      { kind: 'unknown', text: 'Секретная заметка про правильный процесс.' },
      { text: '   ' },
      { kind: 'fact', text: 'ok' },
      { kind: 'lesson', text: 'Секретная заметка про правильный процесс.' },
      { kind: 'decision', text: 'Вторая уникальная заметка про выбор библиотеки.' },
      { kind: 'preference', text: 'Третья уникальная заметка про стиль ответов.' },
      { kind: 'lesson', text: 'Четвёртая заметка должна быть отброшена по лимиту.' },
    ]))
    assert.equal(result.length, REFLECT_MAX_NOTES)
    assert.equal(result[0].kind, 'lesson', 'unknown kind falls back to lesson')
    assert.equal(new Set(result.map((item) => item.text)).size, result.length)
    const long = parseReflectionResponse(JSON.stringify([{ kind: 'fact', text: 'ж'.repeat(2000) }]))
    assert.equal(long.length, 1)
    assert.ok(long[0].text.length <= MEMORY_LIMITS.noteChars)
    assert.deepEqual(parseReflectionResponse('not json at all'), [])
    assert.deepEqual(parseReflectionResponse('{"foo":1}'), [])
    assert.deepEqual(parseReflectionResponse(''), [])
    assert.deepEqual(parseReflectionResponse(null), [])
    assert.deepEqual(parseReflectionResponse('[{"kind":"fact","text":123}]'), [])
  })

  await test('reflectWithModel streams model text and returns parsed notes', async () => {
    const calls = []
    const llm = {
      stream(options) {
        calls.push(options)
        return (async function* () {
          yield { type: 'text-delta', text: '```json\n[{"kind":"lesson","text":"' }
          yield { type: 'text-delta', text: 'Перед коммитом запускайте именно затронутые тесты."}]\n```' }
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    }
    const notes = await reflectWithModel({ llm, route: { provider: 'p', model: 'm' }, input: { roleName: 'Анна', task: 'Фикс', report: 'Готово.' } })
    assert.equal(notes.length, 1)
    assert.equal(notes[0].kind, 'lesson')
    assert.match(notes[0].text, /затронутые тесты/u)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].provider, 'p')
    assert.equal(calls[0].model, 'm')
    assert.ok(calls[0].signal instanceof AbortSignal)
    assert.ok(calls[0].maxTokens <= 1000)
  })

  await test('reflectWithModel returns an empty list on errors, aborts and bad finish reasons', async () => {
    const failing = { stream() { throw new Error('network down') } }
    assert.deepEqual(await reflectWithModel({ llm: failing, route: { provider: 'p', model: 'm' }, input: {} }), [])
    const junk = { stream: () => (async function* () { yield { type: 'text-delta', text: 'не JSON' }; yield { type: 'finish', reason: { kind: 'stop' } } })() }
    assert.deepEqual(await reflectWithModel({ llm: junk, route: { provider: 'p', model: 'm' }, input: {} }), [])
    const aborted = { stream: () => (async function* () { yield { type: 'finish', reason: { kind: 'error', failure: { message: 'boom' } } } })() }
    assert.deepEqual(await reflectWithModel({ llm: aborted, route: { provider: 'p', model: 'm' }, input: {} }), [])
    const controller = new AbortController()
    controller.abort()
    let observedSignal
    const slow = { stream(options) { observedSignal = options.signal; return (async function* () { yield { type: 'text-delta', text: '[]' } })() } }
    assert.deepEqual(await reflectWithModel({ llm: slow, route: { provider: 'p', model: 'm' }, input: {}, signal: controller.signal }), [])
    assert.equal(observedSignal.aborted, true, 'caller abort is forwarded to the model request')
    assert.deepEqual(await reflectWithModel({ llm: null, route: { provider: 'p', model: 'm' }, input: {} }), [])
    assert.deepEqual(await reflectWithModel({ llm: junk, route: null, input: {} }), [])
  })
} finally {
  const failed = checks.filter((entry) => !entry.ok)
  if (failed.length > 0) {
    console.error(`\n${failed.length} reflection check(s) failed, ${checks.length - failed.length} passed`)
    process.exitCode = 1
  } else {
    console.log(`\nAll ${checks.length} reflection checks passed`)
  }
}
