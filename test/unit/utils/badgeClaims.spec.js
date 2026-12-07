import { activityLevelTarget, activityClaimedLevel } from '~/utils/badgeClaims'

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

  it('claimed rewarded-activity level is the highest one held', () => {
    const p = 'rewarded_activity_lev_'
    expect(activityClaimedLevel([], p)).toBe(0)
    expect(activityClaimedLevel([{ badge: p + '2' }, { badge: p + '10' }, { badge: p + '9' }, { badge: 'iso' }, null], p)).toBe(10)
  })
})
