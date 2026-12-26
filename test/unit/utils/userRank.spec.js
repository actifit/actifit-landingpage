// User rank tiers shown on /userrank must match actifit-bot app.js calcRank with the production
// weights (delegation 30, AFIT 30, rewarded posts 20, recent posts 20, AFITX 0.1 each up to 150).
import { TIERS, WEIGHTS, AFITX_MAX, BASE_MAX, afitPoints, tiersFromScore, tiersFromValue, rankView, rankLoaded, shortNumber } from '~/utils/userRank'
import { formatNumber, localeTag, roundUp, roundDown } from '~/utils/numberFormat'

const pts = (tiers) => tiers.map((t) => [t.from, t.points])

describe('tiers (from the bot)', () => {
  it('delegated HP', () => {
    expect(pts(TIERS.delegation)).toEqual([[10, 1.5], [500, 3], [1000, 6], [5000, 9], [10000, 12], [20000, 16.5], [50000, 19.5], [100000, 22.5], [500000, 27], [1000000, 30]])
  })
  it('AFIT held, at the start of each tier', () => {
    expect(pts(TIERS.afit)).toEqual([[10, 0], [1000, 1.2], [5000, 3], [10000, 5.4], [20000, 8.4], [50000, 12], [100000, 16.2], [500000, 21], [1000000, 24], [5000000, 30]])
  })
  it('posts rewarded: +2 per tier up to 20', () => {
    expect(pts(TIERS.posts)).toEqual([[10, 2], [30, 4], [60, 6], [90, 8], [120, 10], [180, 12], [360, 14], [540, 16], [720, 18], [1080, 20]])
  })
  it('recent posts rewarded: +4 per tier up to 20', () => {
    expect(pts(TIERS.recent)).toEqual([[1, 4], [3, 8], [5, 12], [7, 16], [9, 20]])
  })
  it('AFITX: 0.1 each, capped at 150', () => {
    expect(pts(TIERS.afitx)).toEqual([[1, 0.1], [10, 1], [100, 10], [500, 50], [1500, 150]])
    expect(AFITX_MAX).toBe(150)
    expect(BASE_MAX).toBe(100)
    expect(WEIGHTS).toEqual({ delegation: 30, afit: 30, posts: 20, recent: 20 })
  })
})

describe('afitPoints (calcScoreExtended)', () => {
  it('rises gradually inside a band and is capped at 30', () => {
    expect(afitPoints(0)).toBe(0)
    expect(afitPoints(9)).toBe(0)
    expect(afitPoints(129.677)).toBeCloseTo(0.1436, 4) // a real account's score from /getRank
    expect(afitPoints(999)).toBeCloseTo(1.1868, 4)
    expect(afitPoints(3000)).toBeCloseTo(30 * (10 + 0.00375 * 2000) / 250, 6)
    expect(afitPoints(5000000)).toBe(30)
    expect(afitPoints(9e9)).toBe(30)
    expect(afitPoints('abc')).toBe(0)
  })
})

describe('reached tiers', () => {
  it('from a score, tolerant of float noise', () => {
    expect(tiersFromScore(TIERS.delegation, 0)).toBe(0)
    expect(tiersFromScore(TIERS.delegation, 1.5)).toBe(1)
    expect(tiersFromScore(TIERS.delegation, 16.499999999)).toBe(6)
    expect(tiersFromScore(TIERS.delegation, 30)).toBe(10)
    expect(tiersFromScore(TIERS.posts, 6.000000001)).toBe(3)
    expect(tiersFromScore(TIERS.recent, 20)).toBe(5)
    expect(tiersFromScore(TIERS.recent, undefined)).toBe(0)
  })
  it('from a balance', () => {
    expect(tiersFromValue(TIERS.afit, 129.677)).toBe(1)
    expect(tiersFromValue(TIERS.afit, 999.9)).toBe(1)
    expect(tiersFromValue(TIERS.afit, 1000)).toBe(2)
    expect(tiersFromValue(TIERS.afitx, 0)).toBe(0)
    expect(tiersFromValue(TIERS.afitx, 2000)).toBe(5)
  })
})

describe('rankView', () => {
  // the shape /getRank answers (calcRank's JSON)
  const answer = { user_rank: '0.14', afitx_rank: 0, delegation_score: 0, afit_tokens_score: 0.143581, tot_posts_score: 0, recent_posts_score: 0, full_afit_bal: 129.677, full_afitx_bal: 0 }

  it('one part earning, all of the share, next tiers named', () => {
    const v = rankView(answer)
    expect(v.total).toBe(0.14)
    expect(v.earning).toBe(1)
    expect(v.parts.map((p) => p.key)).toEqual(['afit', 'delegation', 'posts', 'recent', 'afitx'])
    const afit = v.parts[0]
    expect([afit.reached, afit.next.from, afit.value, afit.share]).toEqual([1, 1000, 129.677, 1])
    const deleg = v.parts[1]
    expect([deleg.reached, deleg.next.from, deleg.value, deleg.share]).toEqual([0, 10, null, 0])
  })

  it('shares add up, a top tier has no next', () => {
    const v = rankView({ user_rank: '190.5', delegation_score: 30, afit_tokens_score: 3, tot_posts_score: 4, recent_posts_score: 20, afitx_rank: 150, full_afit_bal: 5000, full_afitx_bal: 3000 })
    expect(v.earning).toBe(5)
    expect(v.parts.reduce((a, p) => a + p.share, 0)).toBeCloseTo(1, 9)
    const by = Object.fromEntries(v.parts.map((p) => [p.key, p]))
    expect(by.delegation.next).toBe(null)
    expect(by.recent.next).toBe(null)
    expect(by.afitx.next).toBe(null)
    expect([by.posts.reached, by.posts.next.from]).toEqual([2, 60])
    expect([by.afit.reached, by.afit.next.from]).toEqual([3, 10000])
  })

  it('each part reads its own score: posts and recent are not swapped', () => {
    const by = Object.fromEntries(rankView({ user_rank: '6', tot_posts_score: 2, recent_posts_score: 4 }).parts.map((p) => [p.key, p]))
    expect([by.posts.score, by.recent.score]).toEqual([2, 4])
    expect([by.posts.share, by.recent.share]).toEqual([1 / 3, 2 / 3])
  })

  it('a negative score adds nothing to the bar (no negative share)', () => {
    const v = rankView({ user_rank: '10', delegation_score: -5, afit_tokens_score: 10 })
    const by = Object.fromEntries(v.parts.map((p) => [p.key, p]))
    expect([by.delegation.share, by.afit.share]).toEqual([0, 1])
    expect(v.earning).toBe(1)
  })

  it('no answer yet (the store starts with an empty string)', () => {
    const v = rankView('')
    expect([v.total, v.earning]).toEqual([0, 0])
    expect(v.parts.every((p) => p.reached === 0 && p.share === 0)).toBe(true)
  })
})

it('short tier labels', () => {
  expect([10, 500, 1000, 1500, 1080, 100000, 1000000, 5000000].map((n) => shortNumber(n, 'en'))).toEqual(['10', '500', '1k', '1,500', '1,080', '100k', '1M', '5M'])
  expect([1080, 1500].map((n) => shortNumber(n, 'de'))).toEqual(['1.080', '1.500'])
})

it('roundUp / roundDown are not thrown off by float noise', () => {
  expect(roundUp(0.1 + 0.2, 1)).toBe(0.3) // 0.30000000000000004 is not 0.4
  expect(roundDown(4.35, 2)).toBe(4.35) // 4.35 * 100 = 434.99999999999994 is not 4.34
  expect(roundUp(1.0001, 3)).toBe(1.001)
  expect(roundDown(999.9996, 3)).toBe(999.999)
})

describe('rankLoaded', () => {
  it('only a numeric user_rank counts as loaded', () => {
    expect([rankLoaded(''), rankLoaded(null), rankLoaded({}), rankLoaded({ error: 'x' }), rankLoaded({ user_rank: 'abc' })]).toEqual([false, false, false, false, false])
    expect([rankLoaded({ user_rank: '0.00' }), rankLoaded({ user_rank: 12.5 })]).toEqual([true, true])
  })
})

describe('numberFormat', () => {
  it('formats in the page language; Arabic keeps Latin digits', () => {
    expect(formatNumber(129.677, 'de', 3)).toBe('129,677')
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5')
    expect(formatNumber(12.5, 'ar')).toMatch(/^12.5$/)
    expect(localeTag('ar')).toBe('ar-u-nu-latn')
    expect([formatNumber(Infinity, 'en'), formatNumber('x', 'en')]).toEqual(['0', '0'])
  })
  it('rounds missing amounts up and values down, ignoring float noise', () => {
    expect(roundUp(0.0001)).toBe(0.001)
    expect(roundUp(37500)).toBe(37500)
    expect(roundDown(49999.9999)).toBe(49999.999)
    expect(roundDown(49870.323000000004)).toBe(49870.323)
    expect([roundUp(Infinity), roundDown(NaN)]).toEqual([0, 0])
  })
})
