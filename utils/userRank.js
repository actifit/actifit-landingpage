/**
 * User rank tiers, for display on /userrank. Mirrors actifit-bot app.js `calcRank` (and
 * utils.js calcScore / calcScoreExtended) with the production weights: changing a number
 * here changes only what the page shows, never anyone's rank. Keep it in step with the bot.
 *
 * The API (/getRank/:user) answers the scores, plus the AFIT and AFITX balances it counted;
 * it does not answer the delegated HP or post counts, so those tiers are found from the score.
 */

import { formatNumber } from '~/utils/numberFormat'

export const WEIGHTS = { delegation: 30, afit: 30, posts: 20, recent: 20 }
export const AFITX_PER_TOKEN = 0.1
export const AFITX_MAX = 150
export const RECENT_DAYS = 10
// the rank's maximum without AFITX: 30 + 30 + 20 + 20
export const BASE_MAX = WEIGHTS.delegation + WEIGHTS.afit + WEIGHTS.posts + WEIGHTS.recent

// [first value of the tier, share of the weight] (the bot's tables, read as tier starts)
const DELEGATION = [[10, 0.05], [500, 0.10], [1000, 0.20], [5000, 0.30], [10000, 0.40], [20000, 0.55], [50000, 0.65], [100000, 0.75], [500000, 0.90], [1000000, 1]]
const POSTS = [[10, 0.10], [30, 0.20], [60, 0.30], [90, 0.40], [120, 0.50], [180, 0.60], [360, 0.70], [540, 0.80], [720, 0.90], [1080, 1]]
const RECENT = [[1, 0.20], [3, 0.40], [5, 0.60], [7, 0.80], [9, 1]]

// AFIT: [max, factor, base, min, multiplier], rising gradually inside each band
const AFIT_RULES = [
  [9, 0, 0, 0, 0],
  [999, 10, 0, 10, 0.01],
  [4999, 20, 10, 1000, 0.00375],
  [9999, 30, 25, 5000, 0.004],
  [19999, 40, 45, 10000, 0.0035],
  [49999, 50, 70, 20000, 0.001],
  [99999, 60, 100, 50000, 0.0007],
  [499999, 70, 135, 100000, 0.0001],
  [999999, 80, 175, 500000, 0.00005],
  [4999999, 90, 200, 1000000, 0.00000625],
  [5000000, 100, 250, 5000000, 0]
]
const AFIT_MAX_VAL = 250

const round2 = (n) => Math.round(n * 100) / 100

/** Points the bot gives for holding `amount` AFIT (all of it counted, BSC x2 and LP x3 included). */
export function afitPoints (amount) {
  const v = Number(amount)
  if (!(v > 0)) return 0
  let rule = AFIT_RULES[AFIT_RULES.length - 1]
  for (const r of AFIT_RULES) {
    if (v <= r[0]) { rule = r; break }
  }
  return WEIGHTS.afit * (rule[2] + rule[4] * (v - rule[3])) / AFIT_MAX_VAL
}

const stepTiers = (rules, weight) => rules.map(([from, share]) => ({ from, points: round2(share * weight) }))

/** The tiers of each part: { from, points } (points at the start of the tier). */
export const TIERS = {
  delegation: stepTiers(DELEGATION, WEIGHTS.delegation),
  afit: [10, 1000, 5000, 10000, 20000, 50000, 100000, 500000, 1000000, 5000000].map((from) => ({ from, points: round2(afitPoints(from)) })),
  posts: stepTiers(POSTS, WEIGHTS.posts),
  recent: stepTiers(RECENT, WEIGHTS.recent),
  afitx: [1, 10, 100, 500, 1500].map((from) => ({ from, points: round2(Math.min(from * AFITX_PER_TOKEN, AFITX_MAX)) }))
}

const EPS = 1e-6

/** How many tiers a SCORE reaches (step parts: delegation, posts, recent). */
export function tiersFromScore (tiers, score) {
  const s = Number(score)
  if (!(s > 0)) return 0
  let n = 0
  tiers.forEach((t, i) => { if (s + EPS >= t.points) n = i + 1 })
  return n
}

/** How many tiers a BALANCE reaches (AFIT, AFITX). */
export function tiersFromValue (tiers, value) {
  const v = Number(value)
  if (!(v > 0)) return 0
  let n = 0
  tiers.forEach((t, i) => { if (v + EPS >= t.from) n = i + 1 })
  return n
}

const num = (v) => {
  const n = parseFloat(v)
  return isFinite(n) ? n : 0
}

/** True once a /getRank answer with a numeric user_rank is in (not while loading, not an error body). */
export function rankLoaded (r) {
  return !!r && typeof r === 'object' && r.user_rank !== undefined && r.user_rank !== null && isFinite(parseFloat(r.user_rank))
}

/**
 * The page's view of a /getRank answer: one entry per part, in the order shown, with the
 * score it adds, the tiers reached and the next tier ({ from, points } or null).
 */
export function rankView (r) {
  const o = r && typeof r === 'object' ? r : {}
  const part = (key, score, reached, value) => {
    const tiers = TIERS[key]
    return { key, score: num(score), reached, tiers, next: reached < tiers.length ? tiers[reached] : null, value }
  }
  const parts = [
    part('afit', o.afit_tokens_score, tiersFromValue(TIERS.afit, o.full_afit_bal), num(o.full_afit_bal)),
    part('delegation', o.delegation_score, tiersFromScore(TIERS.delegation, o.delegation_score), null),
    part('posts', o.tot_posts_score, tiersFromScore(TIERS.posts, o.tot_posts_score), null),
    part('recent', o.recent_posts_score, tiersFromScore(TIERS.recent, o.recent_posts_score), null),
    part('afitx', o.afitx_rank, tiersFromValue(TIERS.afitx, o.full_afitx_bal), num(o.full_afitx_bal))
  ]
  const total = num(o.user_rank)
  const sum = parts.reduce((a, p) => a + Math.max(p.score, 0), 0)
  parts.forEach((p) => { p.share = sum > 0 ? Math.max(p.score, 0) / sum : 0 })
  return { total, parts, earning: parts.filter((p) => p.score > 0).length }
}

/** Short tier label: 10, 500, 1k, 1M; a value that would round (1,080) stays whole, in `locale`. */
export function shortNumber (n, locale) {
  if (n >= 1000000 && n % 1000000 === 0) return n / 1000000 + 'M'
  if (n >= 1000 && n % 1000 === 0) return n / 1000 + 'k'
  return formatNumber(n, locale, 0)
}
