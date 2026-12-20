/**
 * dsh-experts-plgn — expert growth levels.
 *
 * A level is derived from durable evidence of work and learning, never typed
 * in by hand: notes saved by the role (explicit and reflection), participation
 * log entries, collaboration links and tenure in the catalog. A newly created
 * expert starts as Junior; self-learning and collaboration move it up through
 * Middle, Senior, Tech Lead and Team Lead.
 *
 * @module dsh-experts-plgn/growth
 */

export const EXPERT_LEVELS = Object.freeze([
  { id: 'junior', label: 'Junior', minPoints: 0 },
  { id: 'middle', label: 'Middle', minPoints: 6 },
  { id: 'senior', label: 'Senior', minPoints: 14 },
  { id: 'tech-lead', label: 'Tech Lead', minPoints: 24 },
  { id: 'team-lead', label: 'Team Lead', minPoints: 40 },
])

export const GROWTH_POINTS = Object.freeze({
  note: 2,
  reflectionBonus: 1,
  log: 1,
  collaboration: 1,
  tenurePerWeek: 1,
  tenureMax: 12,
})

/** @param {unknown} value @returns {number} */
function count(value) {
  return Number.isFinite(value) && value > 0 ? Math.trunc(value) : 0
}

/** @param {unknown} createdAt @param {number} nowMs @returns {number} */
export function tenureDays(createdAt, nowMs = Date.now()) {
  if (typeof createdAt !== 'string') return 0
  const started = Date.parse(createdAt)
  if (!Number.isFinite(started)) return 0
  return Math.max(0, Math.floor((nowMs - started) / 86_400_000))
}

/**
 * @param {{ createdAt?: string }} expert
 * @param {{ notes?: number, reflections?: number, logs?: number, collaborations?: number }} [stats]
 * @param {number} [nowMs]
 * @returns {{ level: { id: string, label: string, minPoints: number }, points: number, days: number, nextLevel: { id: string, label: string, minPoints: number } | null, nextAt: number | null, progress: number, breakdown: Record<string, number> }}
 */
export function computeGrowth(expert, stats = {}, nowMs = Date.now()) {
  const notes = count(stats?.notes)
  const reflections = Math.min(count(stats?.reflections), notes)
  const logs = count(stats?.logs)
  const collaborations = count(stats?.collaborations)
  const days = tenureDays(expert?.createdAt, nowMs)
  const tenure = Math.min(GROWTH_POINTS.tenureMax, Math.floor(days / 7))
  const breakdown = {
    notes: notes * GROWTH_POINTS.note,
    reflections: reflections * GROWTH_POINTS.reflectionBonus,
    logs: logs * GROWTH_POINTS.log,
    collaborations: collaborations * GROWTH_POINTS.collaboration,
    tenure,
  }
  const points = Object.values(breakdown).reduce((sum, value) => sum + value, 0)
  let index = 0
  for (let cursor = 0; cursor < EXPERT_LEVELS.length; cursor += 1) {
    if (points >= EXPERT_LEVELS[cursor].minPoints) index = cursor
  }
  const level = EXPERT_LEVELS[index]
  const next = EXPERT_LEVELS[index + 1] ?? null
  const progress = next === null
    ? 100
    : Math.max(0, Math.min(100, Math.round(((points - level.minPoints) / (next.minPoints - level.minPoints)) * 100)))
  return {
    level: { id: level.id, label: level.label, minPoints: level.minPoints },
    points,
    days,
    nextLevel: next === null ? null : { id: next.id, label: next.label, minPoints: next.minPoints },
    nextAt: next === null ? null : next.minPoints,
    progress,
    breakdown,
  }
}
