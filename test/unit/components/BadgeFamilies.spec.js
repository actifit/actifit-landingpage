import { mount } from '@vue/test-utils'
import BadgeFamilies from '~/components/BadgeFamilies.vue'

const API = 'https://api.test/'

const CATALOG = {
  families: [
    { id: 'contender', name: 'Contender', desc: 'Join Arena challenges.', unit: 'Arena challenges joined',
      tiers: [
        { level: 1, badge: 'contender_lev_1', target: 1, tier: 'bronze', art: '/img/badges/contender_lev_1.png' },
        { level: 2, badge: 'contender_lev_2', target: 10, tier: 'silver', art: '/img/badges/contender_lev_2.png' }
      ] },
    { id: 'champion', name: 'Champion', desc: 'Win Arena challenges.', unit: 'Arena wins',
      tiers: [{ level: 1, badge: 'champion_lev_1', target: 1, tier: 'bronze', art: '/img/badges/champion_lev_1.png' }] }
  ],
  limited: [{ id: 'endorphin_rush', badge: 'endorphin_rush', name: 'Endorphin Rush', desc: 'Limited.', unit: 'report days',
    target: 20, from: '2026-11-21T00:00:00Z', until: '2026-12-31T23:59:59Z', claim_until: '2099-01-07T23:59:59.000Z',
    art: '/img/badges/endorphin_rush.png' }]
}

const progress = (over = {}) => ({
  status: 'success',
  user: 'alice',
  families: [
    { id: 'contender', value: 3, claimedLevel: 0, next: { level: 1, badge: 'contender_lev_1', target: 1, claimable: true } },
    { id: 'champion', value: 2, claimedLevel: 1, next: null }
  ],
  limited: [{ id: 'endorphin_rush', value: 4, target: 20, open: true, claimed: false, claimable: false }],
  ...over
})

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

let replies
beforeEach(() => {
  process.env.actiAppUrl = API
  replies = { catalog: CATALOG, progress: progress(), claim: { status: 'success', user: 'alice', badge: 'contender_lev_1' } }
  global.fetch = jest.fn((url) => {
    const body = url.includes('badgeCatalog') ? replies.catalog
      : url.includes('badgeProgress') ? replies.progress
        : replies.claim
    if (body instanceof Error) return Promise.reject(body)
    return Promise.resolve({ json: () => Promise.resolve(body) })
  })
  localStorage.setItem('access_token', 'tok123')
})

const make = (props = {}, trx = jest.fn().mockResolvedValue({})) => mount(BadgeFamilies, {
  propsData: { username: 'alice', isOwner: true, ...props },
  mocks: { $t: (k, p) => k + (p ? JSON.stringify(p) : ''), $processTrxFunc: trx }
})

describe('components/BadgeFamilies (badges wave 1)', () => {
  it('shows each family with progress toward the next level, and the limited badge', async () => {
    const w = make()
    await flush()
    const text = w.text()
    expect(text).toContain('Contender')
    expect(text).toContain('Badges_level{"level":1}: 3 / 1 Arena challenges joined')
    expect(text).toContain('Endorphin Rush')
    expect(text).toContain('Badges_limited')
    expect(text).toContain('4 / 20 report days')
    expect(text).toContain('Badges_all_levels')
    expect(global.fetch).toHaveBeenCalledWith(API + 'badgeProgress/alice')
  })

  it('offers Claim only to the owner, and only where the server says claimable', async () => {
    const owner = make()
    await flush()
    expect(owner.findAll('button').length).toBe(1)
    const visitor = make({ isOwner: false })
    await flush()
    expect(visitor.findAll('button').length).toBe(0)
  })

  it('claims with the session token, writes the on-chain record, emits and reloads', async () => {
    const trx = jest.fn().mockResolvedValue({})
    const w = make({}, trx)
    await flush()
    await w.find('button').trigger('click')
    await flush()
    const claimCall = global.fetch.mock.calls.find(c => c[0].includes('claimBadge'))
    expect(claimCall[0]).toBe(API + 'claimBadge/?user=alice&badge=contender_lev_1')
    expect(claimCall[1].headers['x-acti-token']).toBe('Bearer tok123')
    expect(trx).toHaveBeenCalledWith('custom_json', expect.objectContaining({
      id: 'actifit', required_posting_auths: ['alice'], json: '{"claimed_badge":"contender_lev_1"}'
    }))
    expect(w.emitted().claimed[0][0]).toEqual({ user: 'alice', badge: 'contender_lev_1' })
    expect(global.fetch.mock.calls.filter(c => c[0].includes('badgeProgress')).length).toBe(2)
  })

  it('a failed on-chain write does not undo a stored claim; a repeat claim skips the write', async () => {
    const trx = jest.fn().mockRejectedValue(new Error('no keychain'))
    jest.spyOn(console, 'error').mockImplementation(() => {})
    const w = make({}, trx)
    await flush()
    await w.find('button').trigger('click')
    await flush()
    expect(w.emitted().claimed).toHaveLength(1)
    expect(w.find('.bf-error').exists()).toBe(false)

    replies.claim = { status: 'success', already: true }
    const trx2 = jest.fn()
    const again = make({}, trx2)
    await flush()
    await again.find('button').trigger('click')
    await flush()
    expect(trx2).not.toHaveBeenCalled()
    console.error.mockRestore()
  })

  it.each([
    [{ status: 'error', reason: 'previous_level' }, 'Badges_claim_previous'],
    [{ status: 'error', reason: 'requirements' }, 'badge_reqts_not_met'],
    [{ success: false, message: 'Authentication failed' }, 'Badges_claim_login'],
    [{ error: 'Authentication failed. Key not found' }, 'Badges_claim_login'],
    [new Error('network'), 'Badges_claim_failed']
  ])('maps a refused claim %j to a message', async (reply, key) => {
    replies.claim = reply
    const w = make()
    await flush()
    await w.find('button').trigger('click')
    await flush()
    expect(w.find('.bf-error').text()).toBe(key)
    expect(w.emitted().claimed).toBeUndefined()
  })

  it('shows a tier-coloured placeholder when the badge art is missing', async () => {
    const w = make()
    await flush()
    await w.find('img[alt="Contender 1"]').trigger('error')
    expect(w.find('img[alt="Contender 1"]').exists()).toBe(false)
    expect(w.find('.bf-placeholder.bf-tier--bronze').text()).toBe('1')
  })

  it('says so when the API cannot be reached or answers an error', async () => {
    replies.progress = { status: 'error' }
    const w = make()
    await flush()
    expect(w.text()).toContain('Badges_load_failed')
  })
})

describe('components/BadgeFamilies on a profile switch', () => {
  it('drops the previous user\'s progress and errors before loading the next one', async () => {
    replies.claim = { status: 'error', reason: 'requirements' }
    const w = make()
    await flush()
    await w.find('button').trigger('click')
    await flush()
    expect(w.find('.bf-error').exists()).toBe(true)
    let release
    global.fetch.mockImplementationOnce(() => new Promise(resolve => { release = resolve }))
    await w.setProps({ username: 'bob' })
    expect(w.find('.bf-error').exists()).toBe(false)
    expect(w.text()).not.toContain('Contender')
    release({ json: () => Promise.resolve(progress({ user: 'bob' })) })
    await flush()
    expect(w.text()).toContain('Contender')
    expect(global.fetch).toHaveBeenCalledWith(API + 'badgeProgress/bob')
  })
})
