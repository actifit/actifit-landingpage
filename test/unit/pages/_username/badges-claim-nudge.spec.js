import ProfilePage from '~/pages/_username/index.vue'

// Profile badges tab: older badges in the new rows, and the claim nudge
const C = ProfilePage.computed
const M = ProfilePage.methods
const RULES = [[9, 0], [29, 1], [59, 2], [89, 3], [119, 4], [179, 5], [359, 6], [539, 7], [719, 8], [1079, 9], [1080, 10]]

const ctx = (over = {}) => {
  const c = {
    user: { account: { name: 'alice' } },
    displayUser: 'alice',
    userBadges: [],
    rewarded_posts_rules: RULES,
    rewardedPostCount: 0,
    rew_activity_badge: 'rewarded_activity_lev_',
    iso_badge: 'iso',
    doubledup_badge: 'doubledup_badge',
    charity_badge: 'charity_badge',
    isoParticipant: [],
    doubledupWinner: [],
    charityDonor: [],
    familyClaimable: 0,
    ...over
  }
  c.calcScore = M.calcScore
  c.userHasBadge = M.userHasBadge.bind(c)
  c.getUserActivityLevel = M.getUserActivityLevel.bind(c)
  c.badgeClaimable = M.badgeClaimable.bind(c)
  c.isProfileOwner = C.isProfileOwner.call(c)
  c.activityClaimed = C.activityClaimed.call(c)
  c.specialBadges = C.specialBadges.call(c)
  c.legacyClaimable = C.legacyClaimable.call(c)
  return c
}

describe('pages/_username badges: claim nudge', () => {
  it('counts every rewarded-activity level earned but not claimed, plus claimable special badges', () => {
    // 35 rewarded reports = level 2; level 1 claimed → 1 to claim; ISO participant, not claimed → 1
    const c = ctx({ rewardedPostCount: 35, userBadges: [{ user: 'alice', badge: 'rewarded_activity_lev_1' }], isoParticipant: [{}] })
    expect(c.activityClaimed).toBe(1)
    expect(c.legacyClaimable).toBe(2)
    expect(C.claimableCount.call({ ...c, familyClaimable: 3 })).toBe(5)
  })

  it('review: no activity levels are counted before the rewarded-report count loads, or if it fails', () => {
    for (const count of ['', null, undefined, 'n/a']) {
      const c = ctx({ rewardedPostCount: count })
      expect(c.getUserActivityLevel()).toBe(0)
      expect(c.legacyClaimable).toBe(0)
      expect(c.badgeClaimable('rewarded_activity_lev_1')).toBe(false)
    }
    expect(ctx({ rewardedPostCount: 0 }).getUserActivityLevel()).toBe(0)
    expect(ctx({ rewardedPostCount: '1200' }).getUserActivityLevel()).toBe(10)
  })

  it('nothing to claim once claimed; visitors never see a count', () => {
    const done = ctx({ isoParticipant: [{}], userBadges: [{ user: 'alice', badge: 'iso' }] })
    expect(done.legacyClaimable).toBe(0)
    const visitor = ctx({ user: { account: { name: 'bob' } }, isoParticipant: [{}], familyClaimable: 2 })
    expect(visitor.isProfileOwner).toBe(false)
    expect(visitor.legacyClaimable).toBe(0)
    expect(C.claimableCount.call(visitor)).toBe(0)
    expect(C.isProfileOwner.call({ user: null, displayUser: 'alice' })).toBe(false)
  })

  it('activity progress bar runs toward the next unclaimed level and is full at level 10', () => {
    const c = ctx({ rewardedPostCount: 15, userBadges: [{ user: 'alice', badge: 'rewarded_activity_lev_1' }] })
    expect(C.activityPct.call(c)).toBe(50) // 15 of 30
    const top = ctx({ rewardedPostCount: 5000, userBadges: [{ user: 'alice', badge: 'rewarded_activity_lev_10' }] })
    expect(C.activityPct.call(top)).toBe(100)
  })

  it('special badges say why they are missing only when the user does not qualify', () => {
    const c = ctx({ doubledupWinner: [{}] })
    const byId = Object.fromEntries(c.specialBadges.map(b => [b.id, b]))
    expect(byId.iso.missed).toBe('missed_event_notice')
    expect(byId.doubledup_badge.missed).toBe('')
    expect(byId.charity_badge.missed).toBe('')
  })

  describe('loadFamilyClaimable', () => {
    const realFetch = global.fetch
    afterEach(() => { global.fetch = realFetch })

    it('fetches wave-1 progress for the owner only, and ignores a reply for another profile', async () => {
      process.env.actiAppUrl = 'https://api.test/'
      global.fetch = jest.fn(url => Promise.resolve({
        json: () => Promise.resolve(url.includes('badgeCatalog') ? { families: [], limited: [] }
          : { status: 'success', families: [{ id: 'a', next: { claimable: true } }], limited: [] })
      }))
      const owner = { displayUser: 'alice', isProfileOwner: true, familyClaimable: 9 }
      await M.loadFamilyClaimable.call(owner)
      expect(owner.familyClaimable).toBe(1)

      const visitor = { displayUser: 'alice', isProfileOwner: false, familyClaimable: 9 }
      global.fetch.mockClear()
      await M.loadFamilyClaimable.call(visitor)
      expect(visitor.familyClaimable).toBe(0)
      expect(global.fetch).not.toHaveBeenCalled()

      const moved = { displayUser: 'alice', isProfileOwner: true, familyClaimable: 0 }
      const p = M.loadFamilyClaimable.call(moved)
      moved.displayUser = 'bob'
      await p
      expect(moved.familyClaimable).toBe(0)
    })

    it('a failed fetch shows no count', async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error('down'))
      const owner = { displayUser: 'alice', isProfileOwner: true, familyClaimable: 0 }
      await M.loadFamilyClaimable.call(owner)
      expect(owner.familyClaimable).toBe(0)
    })
  })
})
