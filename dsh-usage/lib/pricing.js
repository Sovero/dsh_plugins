// Pure pricing, tariff, token-usage and balance logic for dsh-usage.
// No Node APIs and no I/O here: everything in this file is deterministic and
// unit-tested directly (see test/pricing.test.mjs).

export const DEFAULTS = Object.freeze({
  usdRub: 83,
  cnyRub: 12,
  cacheReadUsd: 0.028,
  inputUsd: 0.28,
  outputUsd: 0.42,
  priceNote: '21.12.2026',
  providers: Object.freeze(['deepseek']),
})

export const RATE_ERROR = 'Курсы должны быть числами больше 0 и не больше 10 000.'
export const KEY_ERROR_EMPTY = 'Введите ключ DeepSeek API.'
export const KEY_ERROR_FORMAT = 'Ключ должен быть одной строкой без пробелов и управляющих символов.'
export const BALANCE_PAYLOAD_ERROR = 'DeepSeek вернул неожиданный ответ.'

const NBSP = '\u00A0'
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

// ── Tariff (UTC) ───────────────────────────────────────────────────────────
// Expensive: Monday–Friday, [01:00, 04:00) and [06:00, 10:00) UTC (×2).
// Everything else, including the whole weekend, is cheap (×0.5).
// The same semantics as lib/tariff.js of the sibling dsh-tariff plugin.

function asDate(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) throw new RangeError('Invalid date')
  return date
}

function utcMinuteOfDay(date) {
  return date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60 + date.getUTCMilliseconds() / 60000
}

function isWeekdayUtc(date) {
  const day = date.getUTCDay()
  return day >= 1 && day <= 5
}

function isExpensiveWindow(date) {
  const minute = utcMinuteOfDay(date)
  return (minute >= 60 && minute < 240) || (minute >= 360 && minute < 600)
}

/** First moment of the next expensive window strictly after `date` (epoch ms). */
function nextExpensiveStart(date) {
  const now = date.getTime()
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth()
  const day = date.getUTCDate()
  for (let offset = 0; offset <= 8; offset++) {
    const weekday = new Date(Date.UTC(year, month, day + offset, 0, 0, 0, 0)).getUTCDay()
    if (weekday === 0 || weekday === 6) continue
    for (const hour of [1, 6]) {
      const candidate = Date.UTC(year, month, day + offset, hour, 0, 0, 0)
      if (candidate > now) return candidate
    }
  }
  // Unreachable for real calendar dates; keeps the function total.
  return now + 7 * DAY_MS
}

/**
 * Real DeepSeek tariff at a moment in time.
 * @returns {{kind:'cheap'|'expensive', multiplier:0.5|2, label:string, endsAt:number}}
 */
export function getTariff(date = new Date()) {
  const d = asDate(date)
  const year = d.getUTCFullYear()
  const month = d.getUTCMonth()
  const day = d.getUTCDate()
  if (isWeekdayUtc(d) && isExpensiveWindow(d)) {
    const endHour = utcMinuteOfDay(d) < 240 ? 4 : 10
    return {
      kind: 'expensive',
      multiplier: 2,
      label: 'Дорогое время',
      endsAt: Date.UTC(year, month, day, endHour, 0, 0, 0),
    }
  }
  return {
    kind: 'cheap',
    multiplier: 0.5,
    label: 'Дешёвое время',
    endsAt: nextExpensiveStart(d),
  }
}

/** Epoch ms of the nearest tariff change (cheap→expensive or expensive→cheap). */
export function getNextTransition(date = new Date()) {
  return getTariff(date).endsAt
}

/** 0.5 during the cheap time, 2 during the expensive time. */
export function getMultiplier(date = new Date()) {
  return getTariff(date).multiplier
}

/** True when the UTC moment belongs to an expensive window. */
export function isExpensiveUtc(date = new Date()) {
  return getTariff(date).kind === 'expensive'
}

// ── Formatting (Russian: U+00A0 thousands, comma decimals) ─────────────────

export function formatNumber(value, digits = 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const d = Number.isInteger(digits) && digits >= 0 && digits <= 12 ? digits : 2
  const negative = value < 0
  const fixed = Math.abs(value).toFixed(d)
  const dot = fixed.indexOf('.')
  const intPart = dot === -1 ? fixed : fixed.slice(0, dot)
  const fracPart = dot === -1 ? '' : fixed.slice(dot + 1)
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
  return (negative ? '−' : '') + grouped + (fracPart ? ',' + fracPart : '')
}

/** Format an amount already denominated in rubles, e.g. "1234,50 ₽". */
export function formatRub(amountRub, digits = 2) {
  if (typeof amountRub !== 'number' || !Number.isFinite(amountRub)) return '—'
  const sign = amountRub < 0 ? '−' : ''
  return sign + formatNumber(Math.abs(amountRub), digits) + NBSP + '₽'
}

/** Format a USD amount with 4 digits by default, e.g. "$12,3456". */
export function formatUsd(amountUsd, digits = 4) {
  if (typeof amountUsd !== 'number' || !Number.isFinite(amountUsd)) return '—'
  const sign = amountUsd < 0 ? '−' : ''
  return sign + '$' + formatNumber(Math.abs(amountUsd), digits)
}

export function formatPercent(value, digits = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return formatNumber(value, digits) + '%'
}

/** Integer token counter with U+00A0 thousands separators. */
export function formatTokens(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return formatNumber(Math.round(value), 0)
}

/** Compact editable rate: up to 4 decimals, trailing zeros trimmed ("83", "83,5", "0,028"). */
export function formatRate(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  let text = formatNumber(value, 4)
  if (text.includes(',')) text = text.replace(/0+$/, '').replace(/,$/, '')
  return text
}

// ── Token usage & events ───────────────────────────────────────────────────

function tokenCount(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null
  return Math.round(value)
}

/**
 * Normalize the DSH `TokenUsage` shape into the four disjoint counters stored
 * per call. Missing cache counters mean zero; a missing or invalid input/output
 * counter (or a negative/NaN cache counter) invalidates the whole usage.
 */
export function normalizeUsage(usage) {
  if (!usage || typeof usage !== 'object') return null
  const input = tokenCount(usage.inputTokens)
  const output = tokenCount(usage.outputTokens)
  if (input === null || output === null) return null
  const cacheRead = usage.cacheReadTokens === undefined ? 0 : tokenCount(usage.cacheReadTokens)
  const cacheWrite = usage.cacheWriteTokens === undefined ? 0 : tokenCount(usage.cacheWriteTokens)
  if (cacheRead === null || cacheWrite === null) return null
  return { input, output, cacheRead, cacheWrite }
}

/** Normalized non-empty provider filter list ("deepseek" by default). */
export function normalizeProviders(providers) {
  const list = Array.isArray(providers) ? providers : typeof providers === 'string' ? [providers] : []
  const cleaned = list
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : [...DEFAULTS.providers]
}

/** True when a provider route name matches one of the configured filters. */
export function isDeepSeekProvider(provider, providers = DEFAULTS.providers) {
  if (typeof provider !== 'string' || provider.length === 0) return false
  const route = provider.toLowerCase()
  return normalizeProviders(providers).some((filter) => route.includes(filter))
}

/**
 * Parse one DSH session event. Returns the tariff-independent part of a call
 * record, or null when the event is not a DeepSeek assistant message with a
 * valid usage. `data.usage` counters are disjoint, so they are stored as is.
 */
export function parseUsageEvent(event, sessionId, providers = DEFAULTS.providers) {
  if (!event || typeof event !== 'object' || event.type !== 'assistant/message') return null
  const data = event.data
  if (!data || typeof data !== 'object') return null
  const message = data.message
  const source = message && typeof message === 'object' ? message.source : null
  if (!source || typeof source !== 'object') return null
  if (source.kind !== undefined && source.kind !== 'model') return null
  const provider = typeof source.provider === 'string' ? source.provider : ''
  const model = typeof source.model === 'string' ? source.model : ''
  if (!isDeepSeekProvider(provider, providers)) return null
  const usage = normalizeUsage(data.usage)
  if (!usage) return null
  const seq = Number(event.seq)
  if (!Number.isFinite(seq)) return null
  const session = typeof sessionId === 'string' ? sessionId : ''
  if (!session) return null
  const t = typeof event.time === 'number' && Number.isFinite(event.time) ? event.time : 0
  return { s: session, seq, t, provider, model, u: usage }
}

/** Add the fixed tariff multiplier measured at `at` (defaults to event time). */
export function stampMultiplier(entry, at = entry.t) {
  return { ...entry, mult: getMultiplier(new Date(at)) }
}

/** Validate and normalize one stored call record. */
export function normalizeCall(entry) {
  if (!entry || typeof entry !== 'object') return null
  const s = typeof entry.s === 'string' && entry.s.length > 0 ? entry.s : null
  const seq = typeof entry.seq === 'number' && Number.isFinite(entry.seq) ? entry.seq : null
  if (s === null || seq === null) return null
  const u = entry.u
  if (!u || typeof u !== 'object') return null
  const input = tokenCount(u.input)
  const output = tokenCount(u.output)
  const cacheRead = tokenCount(u.cacheRead)
  const cacheWrite = tokenCount(u.cacheWrite)
  if (input === null || output === null || cacheRead === null || cacheWrite === null) return null
  const mult = entry.mult === 2 || entry.mult === 0.5 ? entry.mult : null
  if (mult === null) return null
  return {
    s,
    seq,
    t: typeof entry.t === 'number' && Number.isFinite(entry.t) ? entry.t : 0,
    provider: typeof entry.provider === 'string' ? entry.provider : '',
    model: typeof entry.model === 'string' ? entry.model : '',
    u: { input, output, cacheRead, cacheWrite },
    mult,
  }
}

/** Stable idempotency key of a stored call: session id + event seq. */
export function callKey(call) {
  return `${call.s}:${call.seq}`
}

/** Queue key for matching an `llm/stream` start with an `assistant/message`. */
export function pendingKey(sessionId, provider, model) {
  return [
    String(sessionId ?? ''),
    String(provider ?? '').trim().toLowerCase(),
    String(model ?? '').trim().toLowerCase(),
  ].join('\u0000')
}

// ── Pricing configuration & cost ───────────────────────────────────────────

function rateOr(value, fallback) {
  const n = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value.trim().replace(',', '.'))
      : NaN
  return Number.isFinite(n) && n > 0 && n <= 10000 ? n : fallback
}

function priceOr(value, fallback) {
  const n = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value.trim())
      : NaN
  return Number.isFinite(n) && n >= 0 && n <= 1_000_000 ? n : fallback
}

/**
 * Merge plugin config with persisted user rates. Persisted rates win over the
 * config defaults; out-of-range or non-finite values silently fall back.
 */
export function resolvePricing(config = {}, persisted = {}) {
  const src = config && typeof config === 'object' && !Array.isArray(config) ? config : {}
  const saved = persisted && typeof persisted === 'object' && !Array.isArray(persisted) ? persisted : {}
  const usdRub = rateOr(saved.usdRub, rateOr(src.usdRub, DEFAULTS.usdRub))
  const cnyRub = rateOr(saved.cnyRub, rateOr(src.cnyRub, DEFAULTS.cnyRub))
  const inputUsd = priceOr(src.inputUsd, DEFAULTS.inputUsd)
  const outputUsd = priceOr(src.outputUsd, DEFAULTS.outputUsd)
  const cacheReadUsd = priceOr(src.cacheReadUsd, DEFAULTS.cacheReadUsd)
  const cacheWriteUsd = priceOr(src.cacheWriteUsd, inputUsd)
  let priceNote = DEFAULTS.priceNote
  if (typeof src.priceNote === 'string' && src.priceNote.trim() !== '') priceNote = src.priceNote.trim().slice(0, 80)
  else if (typeof src.priceNote === 'number' && Number.isFinite(src.priceNote)) priceNote = String(src.priceNote)
  return {
    usdRub,
    cnyRub,
    cacheReadUsd,
    inputUsd,
    outputUsd,
    cacheWriteUsd,
    priceNote,
    providers: normalizeProviders(src.providers),
  }
}

/** A single editable rate value: finite number or numeric string in (0, 10000]. */
export function parseRateValue(value) {
  let n
  if (typeof value === 'number') n = value
  else if (typeof value === 'string' && value.trim() !== '') n = Number(value.trim().replace(',', '.'))
  else return null
  if (!Number.isFinite(n) || n <= 0 || n > 10000) return null
  return n
}

/**
 * Validate a POST /rates body. A missing field keeps its current value, so a
 * single-field patch is allowed; a present but invalid field rejects the whole
 * update and leaves the stored rates untouched.
 */
export function validateRates(body, current = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Курсы должны быть переданы объектом с полями usdRub и cnyRub.' }
  }
  const hasUsd = Object.prototype.hasOwnProperty.call(body, 'usdRub')
  const hasCny = Object.prototype.hasOwnProperty.call(body, 'cnyRub')
  const usdRub = hasUsd ? parseRateValue(body.usdRub) : rateOr(current.usdRub, DEFAULTS.usdRub)
  const cnyRub = hasCny ? parseRateValue(body.cnyRub) : rateOr(current.cnyRub, DEFAULTS.cnyRub)
  if (usdRub === null || cnyRub === null) return { ok: false, error: RATE_ERROR }
  return { ok: true, value: { usdRub, cnyRub } }
}

/**
 * Validate an API key before it reaches the DSH credential store. It is never
 * logged or echoed; only trimmed printable ASCII without whitespace is accepted
 * so it cannot break out of an HTTP header.
 */
export function validateApiKey(rawKey) {
  if (typeof rawKey !== 'string') return { ok: false, error: KEY_ERROR_EMPTY }
  const value = rawKey.trim()
  if (value.length === 0) return { ok: false, error: KEY_ERROR_EMPTY }
  if (value.length > 512 || !/^[\x21-\x7E]+$/.test(value)) return { ok: false, error: KEY_ERROR_FORMAT }
  return { ok: true, value }
}

/**
 * USD cost of one call using base prices per 1M tokens and the recorded
 * multiplier: (cacheRead*rateCacheRead + input*rateInput + cacheWrite*rateCacheWrite
 * + output*rateOutput) / 1e6 × mult. cacheWrite defaults to the input price.
 */
export function callCostUsd(call, prices = {}) {
  const inputRate = priceOr(prices.inputUsd, DEFAULTS.inputUsd)
  const cacheReadRate = priceOr(prices.cacheReadUsd, DEFAULTS.cacheReadUsd)
  const outputRate = priceOr(prices.outputUsd, DEFAULTS.outputUsd)
  const cacheWriteRate = priceOr(prices.cacheWriteUsd, inputRate)
  const u = call.u
  const base = (
    u.cacheRead * cacheReadRate
    + u.input * inputRate
    + u.cacheWrite * cacheWriteRate
    + u.output * outputRate
  ) / 1_000_000
  return base * call.mult
}

/**
 * Aggregate stored calls into the numbers shown by the panel.
 * total = input + cacheRead + cacheWrite + output
 * newInput = input + cacheWrite; cache = cacheRead; output = output
 * cacheHitRate = cacheRead / (cacheRead + input + cacheWrite) × 100 (0 when empty)
 * usd = Σ callCostUsd; rub = usd × usdRub; cny = rub / cnyRub
 */
export function aggregate(entries, pricing = {}) {
  let calls = 0
  let input = 0
  let output = 0
  let cacheRead = 0
  let cacheWrite = 0
  let usd = 0
  for (const raw of Array.isArray(entries) ? entries : []) {
    const call = normalizeCall(raw)
    if (!call) continue
    calls++
    input += call.u.input
    output += call.u.output
    cacheRead += call.u.cacheRead
    cacheWrite += call.u.cacheWrite
    usd += callCostUsd(call, pricing)
  }
  const newInput = input + cacheWrite
  const total = newInput + cacheRead + output
  const cacheBase = cacheRead + input + cacheWrite
  const cacheHitRate = cacheBase > 0 ? (cacheRead / cacheBase) * 100 : 0
  const usdRub = rateOr(pricing.usdRub, DEFAULTS.usdRub)
  const cnyRub = rateOr(pricing.cnyRub, DEFAULTS.cnyRub)
  const rub = usd * usdRub
  return {
    calls,
    tokens: { total, input, output, cacheRead, cacheWrite, newInput },
    cacheHitRate,
    usd,
    rub,
    cny: rub / cnyRub,
  }
}

// ── Balance ────────────────────────────────────────────────────────────────

function balanceAmount(value) {
  const n = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value.trim())
      : NaN
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * Convert raw balance infos (USD / CNY totals in their own currency) to USD,
 * RUB and CNY equivalents: USD balance as is, CNY × cnyRub / usdRub.
 */
export function convertBalance(infos, pricing = {}) {
  const usdRub = rateOr(pricing.usdRub, DEFAULTS.usdRub)
  const cnyRub = rateOr(pricing.cnyRub, DEFAULTS.cnyRub)
  let usd = 0
  const items = []
  for (const raw of Array.isArray(infos) ? infos : []) {
    if (!raw || typeof raw !== 'object') continue
    const currency = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : ''
    const total = balanceAmount(raw.total)
    if ((currency !== 'USD' && currency !== 'CNY') || total === null) continue
    const inUsd = currency === 'USD' ? total : (total * cnyRub) / usdRub
    usd += inUsd
    items.push({
      currency,
      total,
      granted: balanceAmount(raw.granted) ?? 0,
      toppedUp: balanceAmount(raw.toppedUp) ?? 0,
      usd: inUsd,
    })
  }
  const rub = usd * usdRub
  return { usd, rub, cny: rub / cnyRub, items }
}

/**
 * Validate the DeepSeek `/user/balance` payload, keep only USD/CNY infos and
 * compute the equivalents. Throws BALANCE_PAYLOAD_ERROR on an unexpected shape
 * (including an empty or unsupported balance_infos list) — never a fake zero.
 */
export function parseBalance(payload, pricing = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.balance_infos)) {
    throw new Error(BALANCE_PAYLOAD_ERROR)
  }
  const infos = []
  for (const raw of payload.balance_infos) {
    if (!raw || typeof raw !== 'object') continue
    const currency = typeof raw.currency === 'string' ? raw.currency.trim().toUpperCase() : ''
    if (currency !== 'USD' && currency !== 'CNY') continue
    const total = balanceAmount(raw.total_balance)
    const granted = raw.granted_balance === undefined ? 0 : balanceAmount(raw.granted_balance)
    const toppedUp = raw.topped_up_balance === undefined ? 0 : balanceAmount(raw.topped_up_balance)
    if (total === null || granted === null || toppedUp === null) throw new Error(BALANCE_PAYLOAD_ERROR)
    infos.push({ currency, total, granted, toppedUp })
  }
  if (infos.length === 0) throw new Error(BALANCE_PAYLOAD_ERROR)
  const converted = convertBalance(infos, pricing)
  return {
    isAvailable: payload.is_available === true,
    infos,
    usd: converted.usd,
    rub: converted.rub,
    cny: converted.cny,
  }
}
