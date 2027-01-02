import DetailPage from '~/pages/arena/_id.vue'
import SignupPage from '~/pages/signup.vue'

// Trello #208: "Join me in this challenge" invites.
const C = DetailPage.computed
const S = SignupPage.computed
const ROUND = { id: 'def_daily_focus@2026-12-12', parent_id: 'def_daily_focus', state: 'active', recurrence: 'daily' }
const ONE_OFF = { id: 'ch_tom45p_mvdox42a9621', state: 'open' }

describe('pages/arena/_id: invites (#208)', () => {
  it('a round of a series invites to the series, so the link outlives the round', () => {
    expect(C.inviteId.call({ ch: { ...ROUND, origin_tier: 'official' } })).toBe('def_daily_focus')
    expect(C.inviteId.call({ ch: { id: 'def_hold_strong', parent_id: null, origin_tier: 'official', recurrence: 'Series' } })).toBe('def_hold_strong')
    expect(C.inviteId.call({ ch: ONE_OFF })).toBe('ch_tom45p_mvdox42a9621')
    expect(C.inviteId.call({ ch: null })).toBe('')
  })
  it('a challenge naming someone else\'s series as parent_id invites to itself', () => {
    expect(C.inviteId.call({ ch: { id: 'ch_eve_1', parent_id: 'def_hold_strong', origin_tier: 'friendly', created_by: 'eve', state: 'open' } })).toBe('ch_eve_1')
    expect(C.inviteId.call({ ch: { id: 'ch_eve_2', parent_id: 'alice', origin_tier: 'friendly', created_by: 'eve', state: 'open' } })).toBe('ch_eve_2')
    // a real round of a user series still invites to its series
    expect(C.inviteId.call({ ch: { id: 'alice@2026-12-20', parent_id: 'alice', origin_tier: 'friendly', created_by: 'alice', state: 'open' } })).toBe('alice')
  })

  it('only a logged-in athlete in an open challenge gets the panel', () => {
    const base = { isLoggedIn: true, joined: true, joinable: true, inviteId: 'def_hold_strong', myUsername: 'alice' }
    expect(C.canInvite.call(base)).toBe(true)
    expect(C.canInvite.call({ ...base, isLoggedIn: false })).toBe(false)
    expect(C.canInvite.call({ ...base, joined: false })).toBe(false)
    expect(C.canInvite.call({ ...base, joinable: false })).toBe(false)
    // no valid link, no panel (never an empty link box)
    expect(C.canInvite.call({ ...base, myUsername: 'x' })).toBe(false)
    expect(C.canInvite.call({ ...base, inviteId: 'a/b' })).toBe(false)
  })

  it('reads the inviter from the link only when it is a valid account name', () => {
    expect(C.invitedBy.call({ $route: { query: { referrer: 'Bob ' } } })).toBe('bob')
    expect(C.invitedBy.call({ $route: { query: { referrer: 'ab.cd' } } })).toBe('')
    expect(C.invitedBy.call({ $route: { query: { referrer: ['bob'] } } })).toBe('')
    expect(C.invitedBy.call({ $route: { query: {} } })).toBe('')
  })

  it('the signup link keeps the inviter and the way back to the series', () => {
    expect(C.signupPath.call({ inviteId: 'def_daily_focus', invitedBy: 'bob' })).toBe('/signup?referrer=bob&redirect=%2Farena%2Fdef_daily_focus')
    expect(C.signupPath.call({ inviteId: 'def_daily_focus', invitedBy: '' })).toBe('/signup?redirect=%2Farena%2Fdef_daily_focus')
  })

  it('an invited visitor still gets signup when the challenge is closed', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/arena/_id.vue'), 'utf8')
    expect(src).toMatch(/<template v-else-if="invitedBy && !isLoggedIn">[\s\S]*?:to="signupPath" no-prefetch/)
  })
})

describe('pages/signup: back to the challenge (#208)', () => {
  it('honours only /arena/<id>', () => {
    expect(S.returnPath.call({ $route: { query: { redirect: '/arena/def_hold_strong' } } })).toBe('/arena/def_hold_strong')
    for (const r of ['/wallet', '//evil.com', 'https://evil.com', '/arena/x/y', undefined]) {
      expect(S.returnPath.call({ $route: { query: { redirect: r } } })).toBe('')
    }
  })

  it('logs in back to the challenge, or plain login without one', () => {
    expect(S.loginPath.call({ returnPath: '/arena/def_hold_strong@2027-01-04' })).toBe('/login?redirect=%2Farena%2Fdef_hold_strong%402027-01-04')
    expect(S.loginPath.call({ returnPath: '' })).toBe('/login')
  })

  it('shows the way back only after the account exists', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/signup.vue'), 'utf8')
    // the normal form (a campaign link's short form: signup-campaign-form.spec.js)
    const created = src.indexOf('<div v-else-if="accountCreated" class="text-left mt-3">')
    const back = src.indexOf('<button v-if="returnPath" type="button"', created)
    const failed = src.indexOf('error_account_creation')
    expect(created).toBeGreaterThan(0)
    expect(back).toBeGreaterThan(created)
    expect(back).toBeLessThan(failed)
  })
})

describe('Phase 1: a visitor from an ad (?promo=)', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/arena/_id.vue'), 'utf8')

  it('reads a well-formed promo code from the link and carries it into signup', () => {
    expect(C.promoCode.call({ $route: { query: { promo: 'hs_meta_jan' } } })).toBe('hs_meta_jan')
    expect(C.promoCode.call({ $route: { query: { promo: '<x>' } } })).toBe('')
    expect(C.promoCode.call({ $route: { query: {} } })).toBe('')
    // closed or not yet known: the link's code stays, so signup can say why it isn't free
    const path = (over) => {
      const ctx = { inviteId: 'def_hold_strong', invitedBy: '', promoCode: '', signupOffer: null, ...over }
      ctx.freeOpen = C.freeOpen.call(ctx)
      ctx.gaPromo = C.gaPromo.call(ctx)
      return C.signupPath.call(ctx)
    }
    expect(path({ promoCode: 'hs_meta_jan' })).toBe('/signup?promo=hs_meta_jan&redirect=%2Farena%2Fdef_hold_strong')
    expect(path({ promoCode: 'hs_meta_jan', signupOffer: { open: false, code: '' } })).toContain('promo=hs_meta_jan')
    // the page's own code, only while the bot says it is open
    expect(path({ signupOffer: { open: true, code: 'hs_page' } })).toBe('/signup?promo=hs_page&redirect=%2Farena%2Fdef_hold_strong')
    expect(path({ signupOffer: { open: false, code: '' } })).toBe('/signup?redirect=%2Farena%2Fdef_hold_strong')
  })

  it('while free places are open, the free signup is the main button and login the secondary link', () => {
    expect(src).toMatch(/<template v-if="freeOpen">\s*<nuxt-link :to="signupPath" no-prefetch class="arena-participate__cta">\s*\{\{ \$t\('Arena_Join_Free'\) \}\}/)
    expect(src).toMatch(/<a href="#" @click.prevent="openLogin" class="arena-participate__signup">\{\{ \$t\('Arena_Have_Account'\) \}\}<\/a>/)
  })

  it('asks the bot about free signups only for newcomers: the link\'s code first, else the campaign page', async () => {
    const realFetch = global.fetch
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ open: true, code: 'hs_page' }) }))
    const ch = { id: 'def_hold_strong@2028-01-03', parent_id: 'def_hold_strong' }
    const ask = async (over) => {
      const ctx = { ch, isLoggedIn: false, joinable: true, promoCode: '', campaign: { copy: 'HS' }, signupOffer: null, ...over }
      global.fetch.mockClear()
      await DetailPage.methods.loadSignupOffer.call(ctx)
      return [global.fetch.mock.calls.filter(c => c[0].includes('signupOffer')).map(c => c[0].split('?')[1]), ctx.signupOffer && ctx.signupOffer.open]
    }
    expect(await ask({})).toEqual([['page=def_hold_strong'], true])
    expect(await ask({ promoCode: 'hs_ad' })).toEqual([['code=hs_ad'], true])
    expect(await ask({ isLoggedIn: true })).toEqual([[], null])
    expect(await ask({ joinable: false })).toEqual([[], null])
    expect(await ask({ campaign: null })).toEqual([[], null])
    // a late answer for a challenge we have left is dropped
    const left = { ch, isLoggedIn: false, joinable: true, promoCode: '', campaign: {}, signupOffer: null }
    const p = DetailPage.methods.loadSignupOffer.call(left)
    left.ch = { id: 'other' }
    await p
    expect(left.signupOffer).toBe(null)
    global.fetch = realFetch
  })

  it('joining sends nothing to Meta from the browser (the server reports campaign joins)', () => {
    expect(src).not.toMatch(/JoinChallenge|\$pixel/)
  })

  it('back from signup (?join=1) brings the Join button into view, and never joins by itself', () => {
    expect(src).toMatch(/this\.\$route\.query\.join === '1' && this\.isLoggedIn && this\.joinable && !this\.joined/)
    const mounted = src.slice(src.indexOf('async mounted ()'), src.indexOf('methods: {', src.indexOf('async mounted ()')))
    expect(mounted).not.toContain('joinChallenge(')
  })
})

describe('Phase 1: signup opened from a free link', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../../pages/signup.vue'), 'utf8')
  it('leads with the free account and hides the fee card', () => {
    // only once the server says so: never from the link alone
    expect(S.freeSignup.call({ linkOffer: 'open' })).toBe(true)
    for (const linkOffer of ['', 'checking', 'unknown', 'paused', 'daily_limit']) expect(S.freeSignup.call({ linkOffer })).toBe(false)
    expect(src).toContain("$t(freeSignup ? 'signup.free_headline' : 'signup.headline')")
    expect(src).toContain('<div class="card signup-fee-card mb-3" v-if="showFee">')
  })
})
