import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULTS,
  RATE_ERROR,
  KEY_ERROR_EMPTY,
  KEY_ERROR_FORMAT,
  BALANCE_PAYLOAD_ERROR,
  getTariff,
  getNextTransition,
  getMultiplier,
  isExpensiveUtc,
  formatNumber,
  formatRub,
  formatUsd,
  formatPercent,
  formatTokens,
  formatRate,
  normalizeUsage,
  normalizeProviders,
  isDeepSeekProvider,
  parseUsageEvent,
  stampMultiplier,
  normalizeCall,
  callKey,
  pendingKey,
  resolvePricing,
  parseRateValue,
  validateRates,
  validateApiKey,
  callCostUsd,
  aggregate,
  convertBalance,
  parseBalance,
} from '../lib/pricing.js'

// 2026-12-21 is a Monday; the week in these tests is Mon 21 … Mon 28 December 2026.
function utc(day, hours = 0, minutes = 0, seconds = 0, ms = 0, month = 11) {
  return Date.UTC(2026, month, day, hours, minutes, seconds, ms)
}

function messageEvent(overrides = {}) {
  const options = {
    seq: 20,
    time: utc(21, 2, 0),
    provider: 'deepseek-account',
    model: 'deepseek-flash',
    usage: { inputTokens: 42409, outputTokens: 349, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 42758 },
    ...overrides,
  }
  return {
    type: 'assistant/message',
    seq: options.seq,
    time: options.time,
    data: {
      turn: 1,
      step: 1,
      message: { role: 'assistant', source: { kind: 'model', provider: options.provider, model: options.model } },
      usage: options.usage,
      stream: [],
    },
  }
}

test('calendar sanity: 21.12.2026 is a Monday and 25.12.2026 is a Friday', () => {
  assert.equal(new Date(Date.UTC(2026, 11, 21, 12)).getUTCDay(), 1)
  assert.equal(new Date(Date.UTC(2026, 11, 25, 12)).getUTCDay(), 5)
  assert.equal(new Date(Date.UTC(2026, 11, 26, 12)).getUTCDay(), 6)
  assert.equal(new Date(Date.UTC(2026, 11, 28, 12)).getUTCDay(), 1)
})

test('tariff: expensive windows are [01:00,04:00) and [06:00,10:00) UTC on weekdays', () => {
  assert.deepEqual(getTariff(utc(21, 0, 59, 59, 999)), {
    kind: 'cheap', multiplier: 0.5, label: 'Дешёвое время', endsAt: utc(21, 1, 0),
  })
  assert.deepEqual(getTariff(utc(21, 1, 0)), {
    kind: 'expensive', multiplier: 2, label: 'Дорогое время', endsAt: utc(21, 4, 0),
  })
  assert.deepEqual(getTariff(utc(21, 3, 59, 59, 999)), {
    kind: 'expensive', multiplier: 2, label: 'Дорогое время', endsAt: utc(21, 4, 0),
  })
  assert.equal(getTariff(utc(21, 4, 0)).kind, 'cheap')
  assert.equal(getTariff(utc(21, 4, 0)).endsAt, utc(21, 6, 0))
  assert.deepEqual(getTariff(utc(21, 6, 0)), {
    kind: 'expensive', multiplier: 2, label: 'Дорогое время', endsAt: utc(21, 10, 0),
  })
  assert.equal(getTariff(utc(21, 9, 59, 59, 999)).kind, 'expensive')
  assert.equal(getTariff(utc(21, 9, 59, 59, 999)).endsAt, utc(21, 10, 0))
  assert.equal(getTariff(utc(21, 10, 0)).kind, 'cheap')
  assert.equal(getTariff(utc(21, 10, 0)).endsAt, utc(22, 1, 0))
  assert.equal(getTariff(utc(21, 12, 0)).endsAt, utc(22, 1, 0))
})

test('tariff: weekends are cheap the whole day regardless of the hour', () => {
  for (const [day, hour] of [[26, 1], [26, 7], [26, 12], [27, 2], [27, 8], [27, 23]]) {
    const tariff = getTariff(utc(day, hour, 30))
    assert.equal(tariff.kind, 'cheap', `day ${day} ${hour}:30 must be cheap`)
    assert.equal(tariff.multiplier, 0.5)
    assert.equal(tariff.endsAt, utc(28, 1, 0))
  }
  assert.equal(getTariff(utc(28, 0, 59, 59, 999)).kind, 'cheap')
  assert.equal(getTariff(utc(28, 1, 0)).kind, 'expensive')
})

test('tariff: Friday after 10:00 UTC waits for Monday 01:00 UTC (62:37:14 from 10:22:46)', () => {
  const friday = utc(25, 10, 22, 46)
  const tariff = getTariff(friday)
  assert.equal(tariff.kind, 'cheap')
  assert.equal(tariff.endsAt, utc(28, 1, 0))
  assert.equal(tariff.endsAt - friday, 225_434_000)
  assert.equal(getNextTransition(friday), utc(28, 1, 0))
  assert.equal(getNextTransition(utc(25, 9, 0)), utc(25, 10, 0))
  assert.equal(getMultiplier(friday), 0.5)
  assert.equal(getMultiplier(utc(25, 2, 0)), 2)
  assert.equal(isExpensiveUtc(utc(25, 2, 0)), true)
  assert.equal(isExpensiveUtc(friday), false)
})

test('tariff: getTariff, getNextTransition and getMultiplier accept Date and epoch ms', () => {
  const moment = utc(22, 7, 0)
  assert.equal(getTariff(new Date(moment)).kind, 'expensive')
  assert.equal(getTariff(moment).kind, 'expensive')
  assert.equal(getNextTransition(new Date(moment)), utc(22, 10, 0))
  assert.equal(getMultiplier(new Date(moment)), 2)
})

test('tariff: invalid dates throw RangeError', () => {
  assert.throws(() => getTariff(new Date(Number.NaN)), RangeError)
  assert.throws(() => getTariff('not a date'), RangeError)
  assert.throws(() => getNextTransition(new Date(Number.NaN)), RangeError)
})

test('formatNumber uses U+00A0 thousands, comma decimals and a typographic minus', () => {
  assert.equal(formatNumber(1234567.891, 2), '1\u00A0234\u00A0567,89')
  assert.equal(formatNumber(1336.3, 4), '1\u00A0336,3000')
  assert.equal(formatNumber(0, 2), '0,00')
  assert.equal(formatNumber(-1234.5, 1), '−1\u00A0234,5')
  assert.equal(formatNumber(Number.NaN, 2), '—')
  assert.equal(formatNumber(Number.POSITIVE_INFINITY, 2), '—')
  assert.equal(formatNumber(42, 0), '42')
})

test('currency formatters follow the panel contract', () => {
  assert.equal(formatRub(110.9129, 2), '110,91\u00A0₽')
  assert.equal(formatRub(1234567.5, 2), '1\u00A0234\u00A0567,50\u00A0₽')
  assert.equal(formatUsd(1.3363, 4), '$1,3363')
  assert.equal(formatUsd(0.028, 3), '$0,028')
  assert.equal(formatUsd(0, 4), '$0,0000')
  assert.equal(formatPercent(57.142857), '57,1%')
  assert.equal(formatPercent(0), '0,0%')
  assert.equal(formatTokens(1003800), '1\u00A0003\u00A0800')
  assert.equal(formatTokens(0), '0')
  assert.equal(formatRate(83), '83')
  assert.equal(formatRate(83.5), '83,5')
  assert.equal(formatRate(0.028), '0,028')
  assert.equal(formatRate(12.34567), '12,3457')
  assert.equal(formatRate(Number.NaN), '')
})

test('normalizeUsage: disjoint counters, optional cache fields, strict validation', () => {
  assert.deepEqual(
    normalizeUsage({ inputTokens: 10, outputTokens: 20, cacheReadTokens: 30, cacheWriteTokens: 40, totalTokens: 999 }),
    { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 },
  )
  assert.deepEqual(normalizeUsage({ inputTokens: 10, outputTokens: 20 }), { input: 10, output: 20, cacheRead: 0, cacheWrite: 0 })
  assert.equal(normalizeUsage(null), null)
  assert.equal(normalizeUsage({ inputTokens: 10 }), null)
  assert.equal(normalizeUsage({ inputTokens: -1, outputTokens: 2 }), null)
  assert.equal(normalizeUsage({ inputTokens: 1, outputTokens: Number.NaN }), null)
  assert.equal(normalizeUsage({ inputTokens: 1, outputTokens: 2, cacheReadTokens: -5 }), null)
  assert.equal(normalizeUsage({ inputTokens: 1, outputTokens: 2, cacheWriteTokens: '3' }), null)
})

test('provider filter: deepseek routes by default, case-insensitive, configurable', () => {
  assert.deepEqual(normalizeProviders(undefined), ['deepseek'])
  assert.deepEqual(normalizeProviders([' DeepSeek ', 'deepseek', 'openrouter', '']), ['deepseek', 'openrouter'])
  assert.deepEqual(normalizeProviders('DeepSeek'), ['deepseek'])
  assert.equal(isDeepSeekProvider('deepseek-account'), true)
  assert.equal(isDeepSeekProvider('DEEPSEEK-official'), true)
  assert.equal(isDeepSeekProvider('openai'), false)
  assert.equal(isDeepSeekProvider('', ['deepseek']), false)
  assert.equal(isDeepSeekProvider('my-proxy', ['my-proxy']), true)
  assert.equal(isDeepSeekProvider('deepseek-account', []), true, 'empty list falls back to the default filter')
})

test('parseUsageEvent extracts a real-shaped assistant/message record', () => {
  const parsed = parseUsageEvent(messageEvent(), 'session-1')
  assert.deepEqual(parsed, {
    s: 'session-1',
    seq: 20,
    t: utc(21, 2, 0),
    provider: 'deepseek-account',
    model: 'deepseek-flash',
    u: { input: 42409, output: 349, cacheRead: 0, cacheWrite: 0 },
  })
})

test('parseUsageEvent ignores other routes, events and invalid usage', () => {
  assert.equal(parseUsageEvent(messageEvent({ provider: 'openai' }), 'session-1'), null)
  assert.equal(parseUsageEvent(messageEvent({ provider: 'openrouter', model: 'deepseek-chat' }), 'session-1'), null)
  assert.equal(parseUsageEvent(messageEvent(), 'session-1', ['openrouter']), null)
  assert.equal(parseUsageEvent({ ...messageEvent(), type: 'assistant/attempt' }, 'session-1'), null)
  assert.equal(parseUsageEvent({ ...messageEvent(), type: 'user/message' }, 'session-1'), null)
  assert.equal(parseUsageEvent(null, 'session-1'), null)
  assert.equal(parseUsageEvent(messageEvent({ usage: undefined }), 'session-1'), null)
  assert.equal(parseUsageEvent(messageEvent({ usage: { inputTokens: -5, outputTokens: 1 } }), 'session-1'), null)
  assert.equal(parseUsageEvent(messageEvent({ usage: { inputTokens: Number.NaN, outputTokens: 1 } }), 'session-1'), null)
  const noSource = messageEvent()
  delete noSource.data.message.source
  assert.equal(parseUsageEvent(noSource, 'session-1'), null)
  const noSession = messageEvent()
  assert.equal(parseUsageEvent(noSession, ''), null)
  assert.equal(parseUsageEvent(noSession, undefined), null)
  const noSeq = messageEvent({ seq: 'x' })
  assert.equal(parseUsageEvent(noSeq, 'session-1'), null)
  assert.equal(parseUsageEvent(messageEvent({ provider: 'DeepSeek-Account' }), 'session-1').provider, 'DeepSeek-Account')
})

test('stampMultiplier fixes the tariff at the given moment (default: event time)', () => {
  const parsed = parseUsageEvent(messageEvent(), 'session-1')
  assert.equal(stampMultiplier(parsed, utc(21, 4, 30)).mult, 0.5)
  assert.equal(stampMultiplier(parsed, utc(21, 5, 30)).mult, 0.5, '05:30 UTC is the cheap gap between the two windows')
  assert.equal(stampMultiplier(parsed, utc(21, 6, 30)).mult, 2)
  assert.equal(stampMultiplier(parsed).mult, 2, '02:00 UTC on a weekday is expensive')
  assert.deepEqual(Object.keys(stampMultiplier(parsed)).sort(), ['model', 'mult', 'provider', 's', 'seq', 't', 'u'])
})

test('normalizeCall, callKey and pendingKey', () => {
  const record = { s: 'a', seq: 3, t: 100, provider: 'deepseek-account', model: 'deepseek-flash', u: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }, mult: 0.5 }
  assert.deepEqual(normalizeCall(record), record)
  assert.equal(normalizeCall({ ...record, mult: 1 }), null)
  assert.equal(normalizeCall({ ...record, u: { input: 1, output: 2, cacheRead: 3 } }), null)
  assert.equal(normalizeCall({ ...record, s: '' }), null)
  assert.equal(normalizeCall({ ...record, seq: '3' }), null)
  assert.equal(normalizeCall(null), null)
  assert.equal(callKey(record), 'a:3')
  assert.equal(pendingKey('s', 'DeepSeek-Account', 'DeepSeek-Flash'), pendingKey('s', 'deepseek-account', 'deepseek-flash'))
  assert.notEqual(pendingKey('s1', 'deepseek-account', 'm'), pendingKey('s2', 'deepseek-account', 'm'))
})

test('resolvePricing: defaults, config overrides, persisted rates win, invalid values fall back', () => {
  assert.deepEqual(resolvePricing(), {
    usdRub: 83, cnyRub: 12, cacheReadUsd: 0.028, inputUsd: 0.28, outputUsd: 0.42, cacheWriteUsd: 0.28,
    priceNote: '21.12.2026', providers: ['deepseek'],
  })
  const custom = resolvePricing({ usdRub: 90.5, cnyRub: '13,25', inputUsd: 0.5, outputUsd: 1.2, cacheReadUsd: 0.05, priceNote: '01.01.2027', providers: ['DeepSeek', 'my-gateway'] })
  assert.equal(custom.usdRub, 90.5)
  assert.equal(custom.cnyRub, 13.25)
  assert.equal(custom.inputUsd, 0.5)
  assert.equal(custom.outputUsd, 1.2)
  assert.equal(custom.cacheReadUsd, 0.05)
  assert.equal(custom.cacheWriteUsd, 0.5, 'cacheWrite defaults to the input price')
  assert.equal(custom.priceNote, '01.01.2027')
  assert.deepEqual(custom.providers, ['deepseek', 'my-gateway'])

  const persisted = resolvePricing({ usdRub: 70, cnyRub: 10, cacheWriteUsd: 0.6 }, { usdRub: 91.25, cnyRub: 13 })
  assert.equal(persisted.usdRub, 91.25)
  assert.equal(persisted.cnyRub, 13)
  assert.equal(persisted.cacheWriteUsd, 0.6)

  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 10001, 'abc', null, {}]) {
    const pricing = resolvePricing({ usdRub: bad, cnyRub: bad })
    assert.equal(pricing.usdRub, DEFAULTS.usdRub)
    assert.equal(pricing.cnyRub, DEFAULTS.cnyRub)
  }
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1_000_001, 'abc', null, {}]) {
    const pricing = resolvePricing({ inputUsd: bad, outputUsd: bad, cacheReadUsd: bad })
    assert.equal(pricing.inputUsd, DEFAULTS.inputUsd)
    assert.equal(pricing.outputUsd, DEFAULTS.outputUsd)
    assert.equal(pricing.cacheReadUsd, DEFAULTS.cacheReadUsd)
  }
  assert.equal(resolvePricing({ usdRub: 10000 }).usdRub, 10000, 'upper bound is inclusive')
  assert.equal(resolvePricing({ inputUsd: 0, outputUsd: 0, cacheReadUsd: 0 }).inputUsd, 0, 'zero base price is allowed')
  assert.equal(resolvePricing(null, null).usdRub, 83)
})

test('rate validation: finite numbers in (0, 10000], strings with a comma allowed', () => {
  assert.deepEqual(validateRates({ usdRub: 91.5, cnyRub: 13 }, { usdRub: 83, cnyRub: 12 }), { ok: true, value: { usdRub: 91.5, cnyRub: 13 } })
  assert.deepEqual(validateRates({ usdRub: '91,5' }, { usdRub: 83, cnyRub: 12 }).value, { usdRub: 91.5, cnyRub: 12 })
  assert.deepEqual(validateRates({ cnyRub: 13 }, { usdRub: 83, cnyRub: 12 }).value, { usdRub: 83, cnyRub: 13 })
  assert.deepEqual(validateRates({}, { usdRub: 83, cnyRub: 12 }).value, { usdRub: 83, cnyRub: 12 })
  assert.equal(parseRateValue(10000), 10000)
  for (const bad of [0, -1, -0.001, 10000.0001, 10001, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '', ' ', 'abc', '1e9', null, undefined, true, [], {}]) {
    assert.equal(parseRateValue(bad), null, `expected rejection for ${String(bad)}`)
  }
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, 10001, 'abc', '', ' ', null, true, []]) {
    const result = validateRates({ usdRub: bad, cnyRub: 12 }, { usdRub: 83, cnyRub: 12 })
    assert.equal(result.ok, false, `usdRub=${String(bad)} must be rejected`)
    assert.equal(result.error, RATE_ERROR)
    const second = validateRates({ usdRub: 83, cnyRub: bad }, { usdRub: 83, cnyRub: 12 })
    assert.equal(second.ok, false, `cnyRub=${String(bad)} must be rejected`)
    assert.equal(second.error, RATE_ERROR)
  }
  assert.equal(validateRates(null).ok, false)
  assert.equal(validateRates([]).ok, false)
  assert.equal(validateRates('nope').ok, false)
  assert.equal(validateRates({ usdRub: 80, cnyRub: 12, extra: 'ignored' }).ok, true)
})

test('API key validation: trims, rejects blanks, spaces, control characters and huge input', () => {
  assert.deepEqual(validateApiKey('  sk-test-123  '), { ok: true, value: 'sk-test-123' })
  assert.deepEqual(validateApiKey('abc_DEF-123.45'), { ok: true, value: 'abc_DEF-123.45' })
  assert.deepEqual(validateApiKey(''), { ok: false, error: KEY_ERROR_EMPTY })
  assert.deepEqual(validateApiKey('   '), { ok: false, error: KEY_ERROR_EMPTY })
  assert.deepEqual(validateApiKey(null), { ok: false, error: KEY_ERROR_EMPTY })
  assert.deepEqual(validateApiKey(42), { ok: false, error: KEY_ERROR_EMPTY })
  assert.deepEqual(validateApiKey('sk-test key'), { ok: false, error: KEY_ERROR_FORMAT })
  assert.deepEqual(validateApiKey('sk-test\nHeader: evil'), { ok: false, error: KEY_ERROR_FORMAT })
  assert.deepEqual(validateApiKey('sk-ключ'), { ok: false, error: KEY_ERROR_FORMAT })
  assert.deepEqual(validateApiKey('k'.repeat(513)), { ok: false, error: KEY_ERROR_FORMAT })
  assert.equal(validateApiKey('k'.repeat(512)).ok, true)
})

test('callCostUsd: base prices per 1M tokens multiplied by the fixed multiplier', () => {
  const call = { s: 'a', seq: 1, t: 0, provider: 'deepseek-account', model: 'm', u: { input: 1000, output: 300, cacheRead: 2000, cacheWrite: 500 }, mult: 2 }
  // (2000*0.028 + 1000*0.28 + 500*0.28 + 300*0.42) / 1e6 * 2 = 0.001204
  assert.equal(callCostUsd(call, DEFAULTS), 0.001204)
  assert.equal(callCostUsd({ ...call, mult: 0.5 }, DEFAULTS), 0.000301)
  assert.ok(Math.abs(callCostUsd(call, DEFAULTS) - callCostUsd({ ...call, mult: 0.5 }, DEFAULTS) * 4) < 1e-15)
  assert.equal(callCostUsd(call, { ...DEFAULTS, cacheWriteUsd: 1 }), (2000 * 0.028 + 1000 * 0.28 + 500 * 1 + 300 * 0.42) / 1e6 * 2)
  assert.equal(callCostUsd({ ...call, mult: 0.5, u: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }, DEFAULTS), 0)
})

test('aggregate: totals, new input, cache hit rate, USD/RUB/CNY with known numbers', () => {
  const calls = [
    { s: 'a', seq: 1, t: 1, provider: 'deepseek-account', model: 'm', u: { input: 1000, output: 300, cacheRead: 2000, cacheWrite: 500 }, mult: 2 },
    { s: 'a', seq: 2, t: 2, provider: 'deepseek-account', model: 'm', u: { input: 0, output: 1000000, cacheRead: 0, cacheWrite: 0 }, mult: 0.5 },
  ]
  const result = aggregate(calls, DEFAULTS)
  assert.equal(result.calls, 2)
  assert.deepEqual(result.tokens, {
    total: 1003800,
    input: 1000,
    output: 1000300,
    cacheRead: 2000,
    cacheWrite: 500,
    newInput: 1500,
  })
  assert.ok(Math.abs(result.cacheHitRate - (2000 / 3500) * 100) < 1e-12)
  assert.ok(Math.abs(result.usd - 0.211204) < 1e-12)
  assert.ok(Math.abs(result.rub - 0.211204 * 83) < 1e-9)
  assert.ok(Math.abs(result.rub - 17.529932) < 1e-9)
  assert.ok(Math.abs(result.cny - 17.529932 / 12) < 1e-9)
})

test('aggregate: empty and invalid input produce calm zeros, never NaN', () => {
  for (const input of [[], undefined, null, 'nope']) {
    const result = aggregate(input, DEFAULTS)
    assert.deepEqual(result, {
      calls: 0,
      tokens: { total: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, newInput: 0 },
      cacheHitRate: 0,
      usd: 0,
      rub: 0,
      cny: 0,
    })
  }
  const mixed = aggregate([
    null,
    { garbage: true },
    { s: 'a', seq: 1, t: 1, provider: 'p', model: 'm', u: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 }, mult: 1 },
    { s: 'a', seq: 2, t: 2, provider: 'p', model: 'm', u: { input: 1, output: 0, cacheRead: 1, cacheWrite: 0 }, mult: 0.5 },
  ], DEFAULTS)
  assert.equal(mixed.calls, 1)
  // One valid call: input 1, cacheRead 1, output 0 → hit rate 1 / (1 + 1 + 0) = 50%.
  assert.equal(mixed.cacheHitRate, 50)
  assert.equal(mixed.tokens.total, 2)
})

test('aggregate: cache hit rate is 0 when the cache denominator is empty', () => {
  const result = aggregate([{ s: 'a', seq: 1, t: 0, provider: 'p', model: 'm', u: { input: 0, output: 10, cacheRead: 0, cacheWrite: 0 }, mult: 0.5 }], DEFAULTS)
  assert.equal(result.tokens.total, 10)
  assert.equal(result.cacheHitRate, 0)
  assert.ok(Number.isFinite(result.usd))
  assert.equal(result.usd, 10 * 0.42 / 1e6 * 0.5)
})

test('balance conversion: USD as is, CNY via cnyRub/usdRub, both to RUB', () => {
  const converted = convertBalance([
    { currency: 'CNY', total: 100, granted: 10, toppedUp: 90 },
    { currency: 'USD', total: 5, granted: 0, toppedUp: 5 },
    { currency: 'EUR', total: 7 },
  ], { usdRub: 83, cnyRub: 12 })
  assert.ok(Math.abs(converted.usd - (5 + 100 * 12 / 83)) < 1e-12)
  assert.ok(Math.abs(converted.rub - 1615) < 1e-9)
  assert.ok(Math.abs(converted.cny - 1615 / 12) < 1e-9)
  assert.equal(converted.items.length, 2)
  assert.deepEqual(converted.items[0], { currency: 'CNY', total: 100, granted: 10, toppedUp: 90, usd: 100 * 12 / 83 })
  assert.deepEqual(converted.items[1], { currency: 'USD', total: 5, granted: 0, toppedUp: 5, usd: 5 })
  assert.deepEqual(convertBalance([], { usdRub: 83, cnyRub: 12 }).usd, 0)
})

test('parseBalance accepts the DeepSeek /user/balance payload and rejects junk', () => {
  const payload = {
    is_available: true,
    balance_infos: [
      { currency: 'CNY', total_balance: '100.00', granted_balance: '10.00', topped_up_balance: '90.00' },
      { currency: 'USD', total_balance: '5.00', granted_balance: '0.00', topped_up_balance: '5.00' },
      { currency: 'EUR', total_balance: '7.00', granted_balance: '0.00', topped_up_balance: '7.00' },
    ],
  }
  const parsed = parseBalance(payload, { usdRub: 83, cnyRub: 12 })
  assert.equal(parsed.isAvailable, true)
  assert.equal(parsed.infos.length, 2)
  assert.deepEqual(parsed.infos[0], { currency: 'CNY', total: 100, granted: 10, toppedUp: 90 })
  assert.deepEqual(parsed.infos[1], { currency: 'USD', total: 5, granted: 0, toppedUp: 5 })
  assert.ok(Math.abs(parsed.usd - (5 + 1200 / 83)) < 1e-12)
  assert.ok(Math.abs(parsed.rub - 1615) < 1e-9)

  const cnyOnly = parseBalance({ is_available: false, balance_infos: [{ currency: 'CNY', total_balance: 12, granted_balance: 0, topped_up_balance: 12 }] }, { usdRub: 80, cnyRub: 12 })
  assert.equal(cnyOnly.isAvailable, false)
  assert.ok(Math.abs(cnyOnly.usd - 1.8) < 1e-12)
  assert.ok(Math.abs(cnyOnly.rub - 144) < 1e-9)

  for (const bad of [
    null,
    [],
    {},
    { is_available: true },
    { is_available: true, balance_infos: [] },
    { is_available: true, balance_infos: [{ currency: 'EUR', total_balance: '1.00' }] },
    { is_available: true, balance_infos: [{ currency: 'USD', total_balance: 'abc' }] },
    { is_available: true, balance_infos: [{ currency: 'USD', total_balance: '-1' }] },
    { is_available: true, balance_infos: [{ currency: 'USD', total_balance: '1', granted_balance: 'x' }] },
  ]) {
    assert.throws(() => parseBalance(bad, DEFAULTS), (error) => error.message === BALANCE_PAYLOAD_ERROR, `expected payload error for ${JSON.stringify(bad)}`)
  }
})
