// Referrals and user rank pages, redesigned (Trello Web 1 #227 / #228): display only.
import fs from 'fs'
import path from 'path'
import { shallowMount } from '@vue/test-utils'

jest.mock('sscjs', () => jest.fn().mockImplementation(() => ({ findOne: () => Promise.resolve(null) })))

const ReferralsPage = require('~/pages/referrals.vue').default
const RankPage = require('~/pages/userrank.vue').default

const ROOT = path.join(__dirname, '../../..')
const LOCALES = fs.readdirSync(path.join(ROOT, 'lang')).filter((f) => f.endsWith('.js'))
const en = require('~/lang/en_US.js').default || require('~/lang/en_US.js')
const t = (k) => (k in en ? en[k] : k)
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const user = { account: { name: 'alice' } }
const RANK = { user_rank: '0.14', afitx_rank: 0, delegation_score: 0, afit_tokens_score: 0.143581, tot_posts_score: 0, recent_posts_score: 0, full_afit_bal: 129.677, full_afitx_bal: 0 }

// claim: what GET /claimableFreeAccounts answers (through the store action)
function mountPage (Page, { getters = {}, claim = null } = {}) {
  const store = {
    getters: Object.assign({ 'steemconnect/user': user, userTokens: 129.677, referrals: [], userRank: '0.14', userRankObj: RANK }, getters),
    dispatch: jest.fn((action) => Promise.resolve(action === 'fetchClaimableSignupLinks' ? claim : null)),
    state: {},
    _modulesNamespaceMap: { 'steemconnect/': {} }
  }
  return shallowMount(Page, {
    mocks: { $t: t, $store: store, $notify: jest.fn() },
    stubs: { NavbarBrand: true, Footer: true, LoginModal: true, Referral: true, ListHeadingSection: true, 'social-sharing': true, network: true }
  })
}

describe('referrals page', () => {
  it('keeps the order: list, link, how it works, reward, boosts, free links', () => {
    const html = mountPage(ReferralsPage).html()
    const at = (s) => html.indexOf(s)
    const order = [t('ref_list_title'), t('ref_link_label'), t('ref_how_title'), t('Referral_Reward_Breakdown'), t('ref_boost_title'), t('Referral_Free_Signup_Links')].map(at)
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('says the boosts count as recorded when the friend signs up', () => {
    expect(t('ref_boost_hint')).toMatch(/recorded when your friend signs up/)
    expect(mountPage(ReferralsPage).html()).toContain(t('ref_boost_hint'))
  })

  it('boost rows use the page rules: met, missing amount and progress', () => {
    const w = mountPage(ReferralsPage, { getters: { userRank: '31.5', userTokens: 12500 } })
    const [rank, afit, afitx] = w.vm.boosts
    expect([rank.met, rank.min]).toEqual([true, 30])
    expect([afit.met, afit.missing, afit.pct]).toEqual([false, 37500, 25])
    expect([afitx.met, afitx.min, afitx.unit]).toEqual([false, 50, 'AFITX'])
    expect(w.vm.totalPercentBonus).toBe('25%')
    const html = w.html()
    expect(html).toContain(t('ref_boost_met'))
    expect(html).toContain('You need 37,500 AFIT to meet this requirement')
    expect(html).toContain('12,500 of 50,000')
  })

  it('a value exactly at the threshold meets it (as the page always counted: >=)', () => {
    const w = mountPage(ReferralsPage, { getters: { userRank: '30', userTokens: 50000 } })
    w.setData({ afitx_balance: 50 })
    expect(w.vm.boosts.map((b) => b.met)).toEqual([true, true, true])
    expect(w.vm.totalPercentBonus).toBe('35%')
  })

  it('the referral link keeps its UTM tags; the share buttons keep Reddit and drop Skype', () => {
    const w = mountPage(ReferralsPage)
    // fetchUserInfo builds it from the page's own origin; only actifit.io links get UTM tags
    expect(w.vm.refUrl).toBe(window.location.origin + '/signup?referrer=alice')
    w.setData({ refUrl: 'https://actifit.io/signup?referrer=alice' })
    expect(w.vm.refCopyUrl).toBe('https://actifit.io/signup?referrer=alice&utm_source=copy&utm_medium=social&utm_campaign=referral')
    expect(w.vm.refShareUrl).toContain('utm_source=share')
    const src = fs.readFileSync(path.join(ROOT, 'pages/referrals.vue'), 'utf8')
    expect(src).toMatch(/<network network="reddit">/)
    expect(src).not.toMatch(/skype/i)
  })

  it('free signup links: unavailable, claimable with progress, refused with its message', async () => {
    const unavailable = mountPage(ReferralsPage)
    await flush()
    expect(unavailable.html()).toContain(t('free_signup_links_unavailable'))

    const claimable = mountPage(ReferralsPage, { claim: { status: true, rewarded: 6, needed: 5 } })
    await flush()
    expect(claimable.html()).toContain(t('Claim_free_links'))
    expect(claimable.vm.freeLinksProgress).toBe(100)
    expect(claimable.html()).not.toContain(t('free_signup_links_unavailable'))

    const refused = mountPage(ReferralsPage, { claim: { status: false, reason: 'not_enough_reports', rewarded: 2, needed: 5 } })
    await flush()
    expect(refused.vm.freeLinksProgress).toBe(40)
    expect(refused.html()).toContain('Rewarded reports since your last claim (last 60 days): 2 of 5.')
    expect(refused.html()).not.toContain(t('Claim_free_links'))
  })

  it('free links already claimed are listed with their expiry', async () => {
    const w = mountPage(ReferralsPage, { claim: { status: false, reason: 'unused_codes', rewarded: 0, needed: 5 } })
    await flush()
    w.setData({ freeLinks: [{ code: 'ABC', expires_at: '2027-01-20T00:00:00Z' }] })
    await w.vm.$nextTick()
    expect(w.find('#freeRefLnk_0').element.value).toContain('promo=ABC')
    expect(w.html()).toContain('Expires ')
  })

  it('logged out: the login and signup prompt', () => {
    const html = mountPage(ReferralsPage, { getters: { 'steemconnect/user': null } }).html()
    expect(html).toContain(t('login_required_referrals'))
    expect(html).not.toContain(t('ref_list_title'))
  })
})

describe('user rank page', () => {
  it('total, share per part, then one card per part with tiers', () => {
    const w = mountPage(RankPage)
    const html = w.html()
    expect(html).toContain('Your user rank is <span class="rank-title__num">0.14</span>.')
    expect(html).toContain('1 of 5 parts adding to your rank')
    expect(w.findAll('.rank-comp')).toHaveLength(5)
    expect(w.findAll('.rank-legend li')).toHaveLength(5)
    expect(w.findAll('.rank-stack span')).toHaveLength(1)
  })

  it('tier points from the bot, reached and next states, current value or tier', () => {
    const w = mountPage(RankPage)
    const card = (key) => w.find('.rank-comp--' + key)
    const subs = (key) => card(key).findAll('.rank-tier__sub').wrappers.map((x) => x.text())
    expect(subs('delegation')).toEqual(['+1.5', '+3', '+6', '+9', '+12', '+16.5', '+19.5', '+22.5', '+27', '+30'])
    expect(subs('afit')).toEqual(['+0', '+1.2', '+3', '+5.4', '+8.4', '+12', '+16.2', '+21', '+24', '+30'])
    expect(subs('posts')).toEqual(['+2', '+4', '+6', '+8', '+10', '+12', '+14', '+16', '+18', '+20'])
    expect(subs('recent')).toEqual(['+4', '+8', '+12', '+16', '+20'])
    expect(subs('afitx')).toEqual(['+0.1', '+1', '+10', '+50', '+150'])
    expect(card('afit').findAll('.rank-tier.is-on')).toHaveLength(1)
    expect(card('afit').find('.rank-tier.is-next').text()).toContain('1k')
    expect(card('afit').text()).toContain('You hold 129.677 AFIT')
    expect(card('afit').text()).toContain('Next tier: 1,000 AFIT')
    expect(card('delegation').text()).toContain(t('rank_not_reached'))
    expect(card('delegation').text()).toContain('Next tier: 10 HP')
    expect(card('posts').find('.rank-tier.is-next').text()).toContain('10')
    expect(card('recent').text()).toContain('Activity reports rewarded in the last 10 days.')
  })

  it('a top tier and a reached tier read as such', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: { user_rank: '40', delegation_score: 30, tot_posts_score: 6, recent_posts_score: 4, afit_tokens_score: 0, afitx_rank: 0, full_afit_bal: 0, full_afitx_bal: 0 } } })
    expect(w.find('.rank-comp--delegation').text()).toContain(t('rank_top_tier'))
    expect(w.find('.rank-comp--posts').text()).toContain('Reached: 60 posts')
    expect(w.find('.rank-comp--recent').find('.rank-tier.is-next').text()).toContain('3')
  })

  it('logged out: the login and signup prompt', () => {
    const html = mountPage(RankPage, { getters: { 'steemconnect/user': null } }).html()
    expect(html).toContain(t('login_required'))
    expect(html).not.toContain('rank-comp')
  })
})

describe('content rules', () => {
  const NEW_KEYS = Object.keys(en).filter((k) => /^(ref|rank)_/.test(k) && !/^ref(errer)?_?$/.test(k))
  const banned = /tribaldex|hive.?engine|diesel|how to get afitx|where to buy afit|steem|18\+/i

  it('no Hive-Engine, Tribaldex or buy/get advice on either page or in the new strings', () => {
    for (const f of ['pages/referrals.vue', 'pages/userrank.vue']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8')
      const template = src.slice(0, src.indexOf('<script>'))
      expect([f, banned.test(template)]).toEqual([f, false])
    }
    for (const loc of LOCALES) {
      const m = require(path.join(ROOT, 'lang', loc))
      const o = m.default || m
      for (const k of NEW_KEYS) expect([loc, k, banned.test(o[k] || '')]).toEqual([loc, k, false])
    }
    // the rendered pages too
    expect(banned.test(mountPage(ReferralsPage).html())).toBe(false)
    expect(banned.test(mountPage(RankPage).html())).toBe(false)
  })

  it('every new string exists in all locales, with the same placeholders', () => {
    expect(NEW_KEYS.length).toBeGreaterThanOrEqual(60)
    const ph = (s) => (String(s).match(/_[A-Z]+_/g) || []).sort()
    for (const loc of LOCALES) {
      const m = require(path.join(ROOT, 'lang', loc))
      const o = m.default || m
      for (const k of NEW_KEYS) {
        expect([loc, k, typeof o[k] === 'string' && o[k].length > 0]).toEqual([loc, k, true])
        expect([loc, k, ph(o[k])]).toEqual([loc, k, ph(en[k])])
      }
    }
  })

  it('right-to-left overrides use physical CSS (the build turns logical CSS into left/right)', () => {
    for (const f of ['pages/referrals.vue', 'pages/userrank.vue']) {
      const css = fs.readFileSync(path.join(ROOT, f), 'utf8').split('<style')[1]
      expect([f, /text-align:\s*(start|end)|margin-inline|padding-inline|inset-inline/.test(css)]).toEqual([f, false])
      expect([f, /\[dir="rtl"\] \.(ref|rank)-page \{ text-align: right; \}/.test(css)]).toEqual([f, true])
      expect([f, /\.dark-mode \.(ref|rank)-page \{/.test(css)]).toEqual([f, true])
    }
  })

  it('no Google Fonts or outside logo', () => {
    for (const f of ['pages/referrals.vue', 'pages/userrank.vue']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8')
      expect([f, /fonts\.googleapis|Panoply|actifit_logo\.png/.test(src)]).toEqual([f, false])
    }
  })
})
