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
    claimableTotal: 0,
    ...over
  }
  c.calcScore = M.calcScore
  c.userHasBadge = M.userHasBadge.bind(c)
  c.getUserActivityLevel = M.getUserActivityLevel.bind(c)
  c.badgeClaimable = M.badgeClaimable.bind(c)
  c.isProfileOwner = C.isProfileOwner.call(c)
  c.activityNext = C.activityNext.call(c)
  c.specialBadges = C.specialBadges.call(c)
  return c
}

describe('pages/_username badges: layout logic', () => {
  it('review: no activity level before the rewarded-report count loads, or if it fails', () => {
    for (const count of ['', null, undefined, 'n/a']) {
      const c = ctx({ rewardedPostCount: count })
      expect(c.getUserActivityLevel()).toBe(0)
      expect(c.badgeClaimable('rewarded_activity_lev_1')).toBe(false)
    }
    expect(ctx({ rewardedPostCount: 0 }).getUserActivityLevel()).toBe(0)
    expect(ctx({ rewardedPostCount: '1200' }).getUserActivityLevel()).toBe(10)
  })

  it('activity progress runs toward the next unclaimed level and is full at level 10', () => {
    const c = ctx({ rewardedPostCount: 15, userBadges: [{ user: 'alice', badge: 'rewarded_activity_lev_1' }] })
    expect(c.activityNext).toBe(2)
    expect(C.activityPct.call(c)).toBe(50) // 15 of 30
    const top = ctx({ rewardedPostCount: 5000, userBadges: [{ user: 'alice', badge: 'rewarded_activity_lev_10' }] })
    expect(C.activityPct.call(top)).toBe(100)
  })

  it('review (bot #220 round 2): a gap below the highest held level is offered and claimable', () => {
    const c = ctx({ rewardedPostCount: 200, userBadges: [{ user: 'alice', badge: 'rewarded_activity_lev_3' }] })
    expect(c.activityNext).toBe(1)
    expect(C.activityPct.call(c)).toBe(100)
    expect(c.badgeClaimable('rewarded_activity_lev_1')).toBe(true)
    expect(c.userHasBadge('rewarded_activity_lev_3')).toBe(true)
    expect(c.userHasBadge('rewarded_activity_lev_2')).toBe(false)
    // claiming the gap moves the row to the next one
    c.userBadges.push({ user: 'alice', badge: 'rewarded_activity_lev_1' })
    expect(C.activityNext.call(c)).toBe(2)
    const all = ctx({ rewardedPostCount: 5000, userBadges: Array.from({ length: 10 }, (_, i) => ({ user: 'alice', badge: 'rewarded_activity_lev_' + (i + 1) })) })
    expect(all.activityNext).toBe(0)
  })

  it('special badges say why they are missing only when the user does not qualify', () => {
    const byId = Object.fromEntries(ctx({ doubledupWinner: [{}] }).specialBadges.map(b => [b.id, b]))
    expect(byId.iso.missed).toBe('missed_event_notice')
    expect(byId.doubledup_badge.missed).toBe('')
    expect(byId.charity_badge.missed).toBe('')
  })
})

describe('pages/_username badges: claim nudge from GET /badgeClaimable', () => {
  const realFetch = global.fetch
  beforeEach(() => { process.env.actiAppUrl = 'https://api.test/' })
  afterEach(() => { global.fetch = realFetch })
  const reply = body => jest.fn().mockResolvedValue({ json: () => Promise.resolve(body) })

  it('the owner gets the bot\'s count; visitors never see one', async () => {
    global.fetch = reply({ status: 'success', count: 4, badges: [] })
    const owner = { displayUser: 'alice', isProfileOwner: true, claimableTotal: 0 }
    await M.loadClaimable.call(owner)
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.test/badgeClaimable/alice')
    expect(owner.claimableTotal).toBe(4)
    expect(C.claimableCount.call(owner)).toBe(4)

    global.fetch = reply({ status: 'success', count: 4 })
    const visitor = { displayUser: 'alice', isProfileOwner: false, claimableTotal: 7 }
    await M.loadClaimable.call(visitor)
    expect(global.fetch).not.toHaveBeenCalled()
    expect(visitor.claimableTotal).toBe(0)
    expect(C.claimableCount.call({ isProfileOwner: false, claimableTotal: 7 })).toBe(0)
    expect(C.isProfileOwner.call({ user: null, displayUser: 'alice' })).toBe(false)
  })

  it('an error answer or a failed fetch shows no count; a late answer for another profile is ignored', async () => {
    global.fetch = reply({ status: 'error' })
    const a = { displayUser: 'alice', isProfileOwner: true, claimableTotal: 3 }
    await M.loadClaimable.call(a)
    expect(a.claimableTotal).toBe(0)

    global.fetch = jest.fn().mockRejectedValue(new Error('down'))
    const b = { displayUser: 'alice', isProfileOwner: true, claimableTotal: 3 }
    await M.loadClaimable.call(b)
    expect(b.claimableTotal).toBe(0)

    global.fetch = reply({ status: 'success', count: 9 })
    const moved = { displayUser: 'alice', isProfileOwner: true, claimableTotal: 0 }
    const p = M.loadClaimable.call(moved)
    moved.displayUser = 'bob'
    await p
    expect(moved.claimableTotal).toBe(0)
  })

  it('review: of two refreshes, a slower older answer never overwrites the newer one', async () => {
    let resolveOld
    global.fetch = jest.fn()
      .mockImplementationOnce(() => new Promise(r => { resolveOld = r }))
      .mockImplementationOnce(() => Promise.resolve({ json: () => Promise.resolve({ status: 'success', count: 2 }) }))
    const c = { displayUser: 'alice', isProfileOwner: true, claimableTotal: 0 }
    const older = M.loadClaimable.call(c)
    await M.loadClaimable.call(c)
    expect(c.claimableTotal).toBe(2)
    resolveOld({ json: () => Promise.resolve({ status: 'success', count: 3 }) })
    await older
    expect(c.claimableTotal).toBe(2)
  })

  it('?tab= changes in place switch the tab (whitelisted)', () => {
    const w = ProfilePage.watch['$route.query.tab']
    const c = { activeTab: 'about' }
    w.call(c, 'badges')
    expect(c.activeTab).toBe('badges')
    w.call(c, 'evil')
    expect(c.activeTab).toBe('badges')
  })

  it('claiming refreshes the count', () => {
    const c = { userBadges: [], displayUser: 'alice', loadClaimable: jest.fn() }
    c.userHasBadge = M.userHasBadge.bind(c)
    M.onBadgeFamilyClaimed.call(c, { user: 'alice', badge: 'on_fire_lev_1' })
    expect(c.userBadges).toHaveLength(1)
    expect(c.loadClaimable).toHaveBeenCalled()
  })
})

describe('pages/_username badges: claiming', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch })

  it('review: a saved claim shows at once, even when the on-chain note fails', async () => {
    process.env.actiAppUrl = 'https://api.test/'
    global.fetch = jest.fn().mockResolvedValue({ json: () => Promise.resolve({ status: 'success', user: 'alice', badge: 'iso' }) })
    const c = {
      user: { account: { name: 'alice' } },
      displayUser: 'alice',
      userBadges: [],
      iso_badge: 'iso',
      isoParticipant: [{}],
      claimingBadge: '',
      loadClaimable: jest.fn(),
      $processTrxFunc: jest.fn().mockRejectedValue(new Error('broadcast failed'))
    }
    c.userHasBadge = M.userHasBadge.bind(c)
    c.badgeClaimable = M.badgeClaimable.bind(c)
    const err = jest.spyOn(console, 'error').mockImplementation(() => {})
    await M.claimBadge.call(c, 'iso')
    expect(c.userBadges).toEqual([{ status: 'success', user: 'alice', badge: 'iso' }])
    expect(c.loadClaimable).toHaveBeenCalled()
    expect(c.claimingBadge).toBe('')
    err.mockRestore()
  })
})
