import { familyClaimableCount, activityLevelTarget, activityClaimedLevel } from '~/utils/badgeClaims'

// the profile nudge: how many badges the owner can claim right now
const CATALOG = { limited: [{ id: 'rush', claim_until: '2027-01-07T23:59:59Z' }] }
const NOW = Date.parse('2026-12-20T00:00:00Z')

describe('utils/badgeClaims', () => {
  it('counts each family whose next level is claimable and each open, unclaimed limited badge', () => {
    const progress = {
      status: 'success',
      families: [
        { id: 'a', next: { claimable: true } },
        { id: 'b', next: { claimable: false } },
        { id: 'c', next: null }
      ],
      limited: [{ id: 'rush', claimable: true, claimed: false }]
    }
    expect(familyClaimableCount(progress, CATALOG, NOW)).toBe(2)
    // a claimed one, or one past its claim window, is not counted
    expect(familyClaimableCount({ ...progress, limited: [{ id: 'rush', claimable: true, claimed: true }] }, CATALOG, NOW)).toBe(1)
    expect(familyClaimableCount(progress, CATALOG, Date.parse('2027-01-08T00:00:00Z'))).toBe(1)
  })

  it('a failed or missing progress reply counts nothing', () => {
    for (const bad of [null, undefined, {}, { status: 'error' }, 'x']) expect(familyClaimableCount(bad, CATALOG, NOW)).toBe(0)
    expect(familyClaimableCount({ status: 'success' }, null, NOW)).toBe(0)
  })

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
