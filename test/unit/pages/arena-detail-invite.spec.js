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
    const created = src.indexOf('<div v-if="accountCreated" class="text-left mt-3">')
    const back = src.indexOf('v-if="returnPath" :to="loginPath"')
    const failed = src.indexOf('error_account_creation')
    expect(created).toBeGreaterThan(0)
    expect(back).toBeGreaterThan(created)
    expect(back).toBeLessThan(failed)
  })
})
