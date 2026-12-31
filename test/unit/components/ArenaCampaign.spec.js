import { mount, RouterLinkStub } from '@vue/test-utils'
import ArenaCampaign from '~/components/ArenaCampaign.vue'
import DetailPage from '~/pages/arena/_id.vue'
import VoteProposalModal from '~/components/VoteProposalModal.vue'
import { campaignFor, campaignDates } from '~/utils/arenaCampaigns'
import en from '~/lang/en_US.js'

// The Hold Strong landing: a campaign block for logged-out visitors on the challenge page.
const OFFICIAL = { origin_tier: 'official', created_by: 'actifit' }
const HOLD = { id: 'def_hold_strong', parent_id: null, state: 'open', ...OFFICIAL, window: { start: '2027-01-04T00:00:00.000Z', end: '2027-02-01T00:00:00.000Z', tz: 'UTC' } }
const SIGNUP = '/signup?promo=hs_meta_jan&redirect=%2Farena%2Fdef_hold_strong'

const make = (props = {}) => mount(ArenaCampaign, {
  propsData: { campaign: campaignFor(HOLD), ch: HOLD, signupPath: SIGNUP, promoCode: 'hs_meta_jan', hasRoutine: true, ...props },
  mocks: { $t: (k, p) => k + (p ? JSON.stringify(p) : ''), $i18n: { locale: 'en' } },
  stubs: { NuxtLink: RouterLinkStub }
})

describe('utils/arenaCampaigns', () => {
  it('finds the campaign for the challenge and for any later round of it', () => {
    expect(campaignFor(HOLD).copy).toBe('HS')
    expect(campaignFor({ id: 'def_hold_strong@2028-01-03', parent_id: 'def_hold_strong', ...OFFICIAL }).copy).toBe('HS')
    expect(campaignFor({ id: 'def_daily_focus@2026-12-20' })).toBeNull()
    expect(campaignFor(null)).toBeNull()
  })

  it('shows the last day of an end-exclusive window, in UTC', () => {
    expect(campaignDates(HOLD.window, 'en')).toMatch(/^January 4 ?– ?31$/)
    // the dash's spacing varies by ICU version; the end day is what matters
    expect(campaignDates(HOLD.window, 'en-GB')).toMatch(/^4 ?– ?31 January$/)
    expect(campaignDates({ start: 'x', end: 'y' }, 'en')).toBe('')
  })

  it('every campaign string exists in English, with no token or earning lines', () => {
    const c = campaignFor(HOLD)
    const keys = ['Arena_Campaign_About', 'Arena_Campaign_See_Routine', 'Arena_Campaign_HS_Eyebrow', 'Arena_Campaign_HS_Title']
      .concat(c.points.map(p => 'Arena_Campaign_HS_Point_' + p.key))
    for (const k of keys) {
      expect(typeof en[k]).toBe('string')
      expect(en[k]).not.toMatch(/afit|token|crypto|reward|hive|steem/i)
    }
  })
})

describe('components/ArenaCampaign', () => {
  afterEach(() => { delete window.dataLayer })

  it('leads with the dates, the free signup and a login for members', () => {
    const w = make()
    expect(w.find('.arena-campaign__eyebrow').text()).toContain('Arena_Campaign_HS_Eyebrow')
    expect(w.find('.arena-campaign__eyebrow').text()).toMatch(/January 4 ?– ?31/)
    expect(w.findComponent(RouterLinkStub).props('to')).toBe(SIGNUP)
    expect(w.findAll('.arena-campaign__points li')).toHaveLength(5)
    expect(w.find('.arena-campaign__more a').attributes('href')).toBe('#arena-routine')
  })

  it('says free only while a free account is on offer, and the cost otherwise', () => {
    const open = make({ freeOpen: true })
    expect(open.find('.arena-campaign__cta').text()).toBe('Arena_Join_Free')
    expect(open.find('.arena-campaign__terms').exists()).toBe(false)
    const closed = make({ freeOpen: false })
    expect(closed.find('.arena-campaign__cta').text()).toBe('Arena_Invite_Signup')
    expect(closed.find('.arena-campaign__terms').text()).toBe('Arena_Signup_Cost')
  })

  it('hides the routine link until the routine has loaded', () => {
    expect(make({ hasRoutine: false }).find('.arena-campaign__more').exists()).toBe(false)
  })

  it('sends a GA4 event per click and asks the page to open the login', async () => {
    window.dataLayer = []
    const w = make()
    await w.find('.arena-campaign__login').trigger('click')
    expect(w.emitted('login')).toHaveLength(1)
    const ev = window.dataLayer[0]
    expect(Array.from(ev)).toEqual(['event', 'arena_campaign_cta', { challenge_id: 'def_hold_strong', cta: 'login', promo: 'hs_meta_jan' }])
    // gtag.js reads Arguments objects only
    expect(Object.prototype.toString.call(ev)).toBe('[object Arguments]')
  })

  it('does nothing when GA has not loaded', async () => {
    const w = make()
    await w.find('.arena-campaign__login').trigger('click')
    expect(window.dataLayer).toBeUndefined()
  })
})

describe('pages/arena/_id: when the campaign block shows', () => {
  const C = DetailPage.computed
  const show = over => C.showCampaign.call({ campaign: campaignFor(HOLD), isLoggedIn: false, joinable: true, ...over })

  it('only for logged-out visitors, while the challenge is open', () => {
    expect(show({})).toBe(true)
    expect(show({ isLoggedIn: true })).toBe(false)
    expect(show({ joinable: false })).toBe(false)
    expect(show({ campaign: null })).toBe(false)
  })

  it('not under the Hold Strong hero (it already has the title and the free signup)', () => {
    expect(show({ holdStrong: true })).toBe(false)
    expect(show({ holdStrong: false })).toBe(true)
  })
})

describe('VoteProposalModal: kept off the way in', () => {
  const hidden = (path, username = null) => VoteProposalModal.computed.hiddenHere.call({ $route: { path }, username })

  it('hides on signup, and on challenges for logged-out visitors', () => {
    expect(hidden('/signup')).toBe(true)
    expect(hidden('/de/signup')).toBe(true)
    expect(hidden('/arena/def_hold_strong')).toBe(true)
    expect(hidden('/de/arena/def_hold_strong')).toBe(true)
    expect(hidden('/arena/def_daily_focus@2026-12-20/')).toBe(true)
  })

  it('still shows elsewhere, and to logged-in users on challenges', () => {
    expect(hidden('/arena')).toBe(false)
    expect(hidden('/')).toBe(false)
    expect(hidden('/arena/def_hold_strong', 'alice')).toBe(false)
  })
})

describe('campaignFor trusts official challenges only', () => {
  it('a user challenge naming def_hold_strong gets no campaign block', () => {
    expect(campaignFor({ id: 'ch_eve_1', parent_id: 'def_hold_strong', origin_tier: 'official', created_by: 'eve' })).toBeNull()
    expect(campaignFor({ id: 'ch_eve_2', parent_id: 'def_hold_strong', origin_tier: 'community', created_by: 'actifit' })).toBeNull()
  })
  it('prototype keys find nothing', () => {
    expect(campaignFor({ id: '__proto__', ...OFFICIAL })).toBeNull()
    expect(campaignFor({ id: 'constructor', ...OFFICIAL })).toBeNull()
  })
})
