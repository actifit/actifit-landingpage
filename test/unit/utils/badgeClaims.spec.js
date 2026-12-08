import { activityLevelTarget, activityNextLevel } from '~/utils/badgeClaims'

describe('utils/badgeClaims', () => {
  it('rewarded-activity level targets follow the profile rules (more than the previous cap)', () => {
    const rules = [[9, 0], [29, 1], [59, 2], [89, 3], [119, 4], [179, 5], [359, 6], [539, 7], [719, 8], [1079, 9], [1080, 10]]
    expect(activityLevelTarget(rules, 1)).toBe(10)
    expect(activityLevelTarget(rules, 2)).toBe(30)
    expect(activityLevelTarget(rules, 10)).toBe(1080)
    // there is no level above 10 (or below 1)
    expect(activityLevelTarget(rules, 11)).toBeNull()
    expect(activityLevelTarget(rules, 0)).toBeNull()
  })

  it('next rewarded-activity level is the lowest one not held, gaps first', () => {
    const p = 'rewarded_activity_lev_'
    expect(activityNextLevel([], p)).toBe(1)
    expect(activityNextLevel([{ badge: p + '1' }, { badge: p + '2' }, { badge: 'iso' }, null], p)).toBe(3)
    // review (bot #220 round 2): a user who holds only level 3 is offered level 1, not 4
    expect(activityNextLevel([{ badge: p + '3' }], p)).toBe(1)
    const all = Array.from({ length: 10 }, (_, i) => ({ badge: p + (i + 1) }))
    expect(activityNextLevel(all, p)).toBe(0)
    // level 11 (accepted by an old bot rule) does not count toward the 10 shown
    expect(activityNextLevel(all.slice(0, 9).concat({ badge: p + '11' }), p)).toBe(10)
    // malformed ids never count as held (the bot matches exact ids too)
    expect(activityNextLevel([{ badge: p + '01' }, { badge: p }, { badge: 7 }], p)).toBe(1)
  })
})
