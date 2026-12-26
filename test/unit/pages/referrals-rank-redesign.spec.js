// Referrals and user rank pages, redesigned (Trello Web 1 #227 / #228): display only.
import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import { shallowMount } from '@vue/test-utils'

// both AFITX lookups (the two token sidechains) go through this
const mockFindOne = jest.fn(() => Promise.resolve(null))
jest.mock('sscjs', () => jest.fn().mockImplementation(() => ({ findOne: (...a) => mockFindOne(...a) })))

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
// loaded: the store's replies (tokens, rank, referrals, both AFITX lookups) are already in
function mountPage (Page, { getters = {}, claim = null, locale = 'en', dispatch = null, loaded = true } = {}) {
  const store = {
    getters: Object.assign({ 'steemconnect/user': user, userTokens: 129.677, referrals: [], userRank: '0.14', userRankObj: RANK }, getters),
    dispatch: dispatch || jest.fn((action) => Promise.resolve(action === 'fetchClaimableSignupLinks' ? claim : null)),
    commit: jest.fn(),
    subscribe: jest.fn(() => jest.fn()),
    state: {},
    _modulesNamespaceMap: { 'steemconnect/': {} }
  }
  const ready = Page === ReferralsPage && loaded ? { stats: { tokens: 'ok', rank: 'ok', refs: 'ok' }, afitxAnswers: 2 } : {}
  return shallowMount(Page, {
    data: () => ready,
    mocks: { $t: t, $store: store, $notify: jest.fn(), $i18n: { locale } },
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
    expect(html).toContain('Still needed: 37,500 AFIT')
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
    expect(html).toContain('Your user rank is <bdi dir="ltr" class="rank-title__num">0.14</bdi>.')
    expect(html).toContain('Parts adding to your rank: 1 of 5')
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
    expect(card('afit').text()).toContain('Counted for your rank: 129.677 AFIT')
    expect(card('afit').text()).toContain('Next tier: 1,000 AFIT')
    expect(card('delegation').text()).toContain(t('rank_not_reached'))
    expect(card('delegation').text()).toContain('Next tier: 10 HP')
    expect(card('posts').find('.rank-tier.is-next').text()).toContain('10')
    expect(card('recent').text()).toContain('Activity reports rewarded in the last 10 days.')
  })

  it('a top tier and a reached tier read as such', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: { user_rank: '40', delegation_score: 30, tot_posts_score: 6, recent_posts_score: 4, afit_tokens_score: 0, afitx_rank: 0, full_afit_bal: 0, full_afitx_bal: 0 } } })
    expect(w.find('.rank-comp--delegation').text()).toContain(t('rank_top_tier'))
    expect(w.find('.rank-comp--posts').text()).toContain('Reached: 60')
    expect(w.find('.rank-comp--posts').text()).not.toMatch(/\d posts/)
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

// Review round 2 (HiveData, PR #717): no made-up zeros, weighted amounts named as such, numbers
// in the page's language, right-to-left signs, label-first counts, the page's own constants.
describe('user rank page: review fixes', () => {
  it('while loading: no rank, parts or amounts, only a placeholder', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: '' } })
    const html = w.html()
    expect(w.find('.rank-title__num').text()).toBe('—')
    expect(html).toContain(t('rank_loading'))
    expect(html).not.toContain('rank-comp')
    expect(html).not.toContain('Parts adding to your rank')
    expect(html).not.toContain('Counted for your rank')
  })

  it('a failed call, or an answer without a rank, says it could not be loaded', async () => {
    const failing = mountPage(RankPage, { getters: { userRankObj: '' }, dispatch: jest.fn((a) => a === 'fetchUserRank' ? Promise.reject(new Error('x')) : Promise.resolve(null)) })
    await flush()
    expect(failing.html()).toContain(t('rank_failed'))
    const errorBody = mountPage(RankPage, { getters: { userRankObj: { error: 'down' } } })
    expect(errorBody.html()).toContain(t('rank_failed'))
    expect(errorBody.html()).not.toContain('rank-comp')
  })

  it('names the AFIT and AFITX amounts as counted for the rank (BSC x2, LP x3), not held', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: Object.assign({}, RANK, { full_afitx_bal: 12.5, afitx_rank: 1.25 }) } })
    expect(w.find('.rank-comp--afit').text()).toContain('Counted for your rank: 129.677 AFIT')
    expect(w.find('.rank-comp--afitx').text()).toContain('Counted for your rank: 12.5 AFITX')
    expect(w.html()).not.toMatch(/You hold/)
  })

  it('numbers follow the page language', () => {
    const w = mountPage(RankPage, { locale: 'de' })
    expect(w.find('.rank-title__num').text()).toBe('0,14')
    expect(w.find('.rank-comp--afit').text()).toContain('129,677 AFIT')
    expect(w.find('.rank-comp--afit').text()).toContain('1.000 AFIT')
    expect(w.find('.rank-comp--delegation').findAll('.rank-tier__sub').at(0).text()).toBe('+1,5')
  })

  it('signs and numbers sit in left-to-right islands; recent posts top tier reads 9+', () => {
    const w = mountPage(RankPage)
    expect(w.find('bdi.rank-title__num').attributes('dir')).toBe('ltr')
    expect(w.find('.rank-legend b bdi').attributes('dir')).toBe('ltr')
    const recent = w.find('.rank-comp--recent')
    expect(recent.findAll('bdi.rank-tier__lbl').wrappers.map((x) => x.text())).toEqual(['1', '3', '5', '7', '9+'])
    expect(recent.findAll('bdi.rank-tier__sub').at(4).text()).toBe('+20')
  })

  it('post counts are never "1 posts": the card names what it counts', () => {
    const w = mountPage(RankPage)
    expect(w.find('.rank-comp--recent').text()).toContain('Next tier: 1')
    expect(w.find('.rank-comp--recent').text()).not.toMatch(/\d+\s+posts/i)
    const top = mountPage(RankPage, { getters: { userRankObj: Object.assign({}, RANK, { recent_posts_score: 16 }) } })
    expect(top.find('.rank-comp--recent').text()).toContain('Next tier: 9+')
  })

  it('posts and recent posts read their own scores', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: Object.assign({}, RANK, { tot_posts_score: 6, recent_posts_score: 4 }) } })
    expect(w.find('.rank-comp--posts').findAll('.rank-tier.is-on')).toHaveLength(3)
    expect(w.find('.rank-comp--recent').findAll('.rank-tier.is-on')).toHaveLength(1)
  })

  it('the share bar splits by score and leaves out a negative part', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: Object.assign({}, RANK, { afit_tokens_score: 3, delegation_score: 1, tot_posts_score: -2 }) } })
    const widths = w.findAll('.rank-stack span').wrappers.map((x) => x.attributes('style'))
    expect(widths).toEqual(['width: 75%;', 'width: 25%;'])
  })

  it('the AFITX text states the bot rule: 0.1 per AFITX, up to 150', () => {
    const { AFITX_PER_TOKEN, AFITX_MAX } = require('~/utils/userRank')
    expect([AFITX_PER_TOKEN, AFITX_MAX]).toEqual([0.1, 150])
    expect(t('rank_afitx_text')).toContain('0.1 points per AFITX, up to 150')
    expect(t('rank_max_note')).toContain('150')
  })

  it('recent posts say the latest 2 days are counted later', () => {
    expect(mountPage(RankPage).find('.rank-comp--recent').text()).toContain('The latest 2 days are counted later.')
  })

  it('dark mode keeps each part colour on its legend dot; text colours meet contrast', () => {
    const css = fs.readFileSync(path.join(ROOT, 'pages/userrank.vue'), 'utf8').split('<style')[1]
    const dark = css.indexOf('.dark-mode .rank-dot {')
    const keep = css.indexOf('.dark-mode .rank-dot[class*="is-"] { background: var(--part); }')
    expect(dark).toBeGreaterThan(0)
    expect(keep).toBeGreaterThan(dark)
    expect(css).not.toMatch(/#8f96a1|#7a808c|#6f7683/i)
  })
})

describe('referrals page: review fixes', () => {
  it('the page constants: 20% base, +5% per boost, up to 35%', () => {
    const w = mountPage(ReferralsPage)
    expect([w.vm.basePct, w.vm.boostPct]).toEqual([20, 5])
    expect(w.find('.ref-tile__big bdi').text()).toBe('20%')
    expect(w.findAll('.ref-brow__pct').wrappers.map((x) => x.text())).toEqual(['+5%', '+5%', '+5%'])
    expect(w.vm.totalPercentBonus).toBe('20%')
    expect(t('ref_tile2_max')).toContain('35%')
    expect(t('ref_boost_hint')).toContain('+5%, up to 35%')
  })

  it('the signup bonus says what the referrer gets', () => {
    expect(t('ref_tile1_text')).toBe('Of the AFIT your friend earns at signup: usually 20 AFIT for you.')
  })

  it('counts referrals label first; a non-list answer shows none', () => {
    const two = mountPage(ReferralsPage, { getters: { referrals: [{ account_name: 'b' }, { account_name: 'c' }] } })
    expect(two.find('.ref-refs__count').text()).toBe('Sign-ups: 2')
    expect(two.findAll('referral-stub')).toHaveLength(2)
    const bad = mountPage(ReferralsPage, { getters: { referrals: { error: 'x' } } })
    expect(bad.find('.ref-refs__count').text()).toBe('Sign-ups: 0')
    expect(bad.findAll('referral-stub')).toHaveLength(0)
    expect(bad.html()).toContain(t('ref_empty_text'))
  })

  it('progress bars: width from the value, kept between 0 and 100', () => {
    const w = mountPage(ReferralsPage, { getters: { userRank: '45', userTokens: 12500 } })
    const widths = w.findAll('.ref-brow .ref-bar span').wrappers.map((x) => x.attributes('style'))
    expect(widths).toEqual(['width: 100%;', 'width: 25%;', 'width: 0%;'])
    const neg = mountPage(ReferralsPage, { getters: { userRank: '-3' } })
    expect(neg.vm.boosts[0].pct).toBe(0)
  })

  it('an unmet requirement never shows 0 missing; the value never rounds up to the threshold', () => {
    const w = mountPage(ReferralsPage, { getters: { userTokens: 49999.9999 } })
    const afit = w.vm.boosts[1]
    expect(afit.met).toBe(false)
    expect(afit.missing).toBe(0.001)
    expect(w.html()).toContain('Still needed: 0.001 AFIT')
    expect(w.html()).toContain('49,999.999 of 50,000')
  })

  it('the rank row says points needed, label first; an infinite value counts as 0', () => {
    const w = mountPage(ReferralsPage, { getters: { userRank: '29' } })
    expect(w.html()).toContain('Points still needed: 1')
    const inf = mountPage(ReferralsPage, { getters: { userRank: 'Infinity' } })
    expect(inf.vm.boosts[0].value).toBe(0)
    expect(inf.html()).not.toContain('∞')
  })

  it('AFITX is the sum of both token sidechains', async () => {
    mockFindOne.mockImplementation(() => Promise.resolve({ balance: '30' }))
    try {
      const w = mountPage(ReferralsPage)
      await flush()
      expect(w.vm.afitx_balance).toBe(60)
      expect(w.vm.boosts[2].met).toBe(true)
    } finally {
      mockFindOne.mockImplementation(() => Promise.resolve(null))
    }
  })

  it('numbers follow the page language', () => {
    const w = mountPage(ReferralsPage, { locale: 'de', getters: { userTokens: 12500.5 } })
    expect(w.html()).toContain('Still needed: 37.499,5 AFIT')
    expect(w.html()).toContain('12.500,5 of 50.000')
  })

  it('a free link earns no referral reward, and the page says so', () => {
    expect(mountPage(ReferralsPage).html()).toContain(t('ref_free_no_reward'))
  })

  it('the free-links progress bar shows only beside its own words, labelled by them', async () => {
    const cooldown = mountPage(ReferralsPage, { claim: { status: false, reason: 'cooldown', rewarded: 3, needed: 5, next_claim_at: '2027-01-20T00:00:00Z' } })
    await flush()
    expect(cooldown.vm.freeLinksProgress).toBe(null)
    expect(cooldown.find('.ref-free__bar').exists()).toBe(false)
    const progress = mountPage(ReferralsPage, { claim: { status: false, reason: 'not_enough_reports', rewarded: 2, needed: 5 } })
    await flush()
    expect(progress.find('.ref-free__bar').attributes('aria-label')).toBe('Rewarded reports since your last claim (last 60 days): 2 of 5.')
  })

  it('another account without a reload: nothing of the previous one stays', () => {
    const w = mountPage(ReferralsPage)
    w.setData({ afitx_he_balance: 40, afitx_se_balance: 20, afitx_balance: 60, freeLinks: [{ code: 'X' }], claimInfo: { status: true, needed: 5 }, claimingLinks: true })
    w.vm.$options.watch.user.call(w.vm, { account: { name: 'bob' } }, user)
    expect([w.vm.afitx_balance, w.vm.afitx_he_balance, w.vm.afitx_se_balance, w.vm.freeLinks.length, w.vm.claimingLinks, w.vm.claimInfo]).toEqual([0, 0, 0, 0, false, null])
    // the previous account's tokens, rank and referrals go too, and read as loading
    expect(w.vm.$store.commit).toHaveBeenCalledWith('resetUserStats')
    expect(w.vm.stats).toEqual({ tokens: 'loading', rank: 'loading', refs: 'loading' })
    expect([w.vm.afitxAnswers, w.vm.totalPercentBonus]).toEqual([0, '—'])
    expect(w.vm.stillShowing('alice')).toBe(true)
    expect(w.vm.stillShowing('bob')).toBe(false)
  })

  it('the claim button stays off until the refreshed status is in', async () => {
    let release
    const status = new Promise((resolve) => { release = resolve })
    const dispatch = jest.fn((a) => {
      if (a === 'claimSignupLinks') return Promise.resolve({ status: 'success' })
      if (a === 'fetchClaimableSignupLinks') return status
      return Promise.resolve(null)
    })
    const w = mountPage(ReferralsPage, { dispatch })
    const claimed = w.vm.claimSignupLinks()
    await flush()
    expect(w.vm.claimingLinks).toBe(true)
    release({ status: false, reason: 'unused_codes', rewarded: 0, needed: 5 })
    await claimed
    expect(w.vm.claimingLinks).toBe(false)
  })

  it('links read left to right in Arabic; the + after a number and @actifit keep their place', () => {
    const src = fs.readFileSync(path.join(ROOT, 'pages/referrals.vue'), 'utf8')
    expect((src.match(/<input type="text" dir="ltr"/g) || []).length).toBe(2)
    const ar = require('~/lang/ar_AE.js').default || require('~/lang/ar_AE.js')
    for (const k of ['ref_boost_rank', 'ref_boost_afit', 'ref_boost_afitx']) expect([k, ar[k].endsWith('_MIN_+\u200e')]).toEqual([k, true])
    expect(ar.rank_delegation_text).toContain('\u200e@actifit')
  })

  it('label-first counts in every language (no "1 sign-ups")', () => {
    for (const loc of LOCALES) {
      const m = require(path.join(ROOT, 'lang', loc))
      const o = m.default || m
      expect([loc, /^_N_/.test(o.ref_signups)]).toEqual([loc, false])
      expect([loc, /_N_|_AMNT_/.test(o.rank_unit_posts)]).toEqual([loc, false])
    }
  })
})

describe('a referral row', () => {
  const Referral = require('~/components/Referral.vue').default
  const row = (referral, locale = 'en') => shallowMount(Referral, { propsData: { referral }, mocks: { $t: t, $i18n: { locale } } })

  it('rounds the reward to 3 decimals, in the page language; the name reads left to right', () => {
    const w = row({ account_name: 'bob', referrer_afit_reward: 33.333400000000005, date: '2026-12-01T10:05:00Z' })
    expect(w.text()).toContain('33.333')
    expect(w.text()).not.toContain('33.3334')
    expect(w.find('bdi').text()).toBe('@bob')
    expect(row({ account_name: 'bob', referrer_afit_reward: 1234.5 }, 'de').text()).toContain('1.234,5')
  })

  it('a missing reward or date shows 0 and nothing, not NaN', () => {
    const w = row({ account_name: 'bob' })
    expect(w.text()).not.toMatch(/NaN/)
    expect(w.text()).toContain(' 0 ')
  })

  it('name and reward wrap on a phone instead of colliding', () => {
    const css = fs.readFileSync(path.join(ROOT, 'components/Referral.vue'), 'utf8').split('<style')[1]
    expect(css).toMatch(/flex-wrap: wrap/)
    expect(css).toMatch(/min-width: 0/)
  })
})

describe('review round 3', () => {
  const ar = require('~/lang/ar_AE.js').default || require('~/lang/ar_AE.js')
  const lang = (loc) => { const m = require(path.join(ROOT, 'lang', loc + '.js')); return m.default || m }
  const pageKeys = (o) => Object.keys(o).filter((k) => /^(ref|rank)_/.test(k))

  it('referrals: until the replies are in, "—" and a loading line, never made-up zeros', () => {
    // values still in the store (the previous answer) count for nothing until this account's are in
    const w = mountPage(ReferralsPage, { loaded: false, getters: { userTokens: 60000, userRank: '31' } })
    const html = w.html()
    expect(w.find('.ref-refs__count').text()).toContain('—')
    expect(html).toContain(t('ref_loading'))
    expect(html).not.toContain(t('No_referrals_notice'))
    expect(html).not.toContain('Points still needed')
    expect(html).toContain('— of 30')
    expect(w.vm.totalPercentBonus).toBe('—')
    expect(w.vm.boosts.map((b) => [b.state, b.met, b.value])).toEqual([['loading', false, 0], ['loading', false, 0], ['loading', false, 0]])
  })

  it('referrals: a failed call says so (for that account only)', async () => {
    const dispatch = jest.fn((a) => (a === 'fetchReferrals' || a === 'fetchUserRank' ? Promise.reject(new Error('x')) : Promise.resolve(null)))
    const w = mountPage(ReferralsPage, { loaded: false, dispatch })
    await flush()
    expect([w.vm.stats.refs, w.vm.stats.rank, w.vm.stats.tokens]).toEqual(['failed', 'failed', 'loading'])
    expect(w.html()).toContain(t('ref_failed'))
    // a failure that belongs to the previous account is not shown
    const late = mountPage(ReferralsPage, { loaded: false, dispatch })
    late.vm.stillShowing = () => false
    await flush()
    expect(late.vm.stats.refs).toBe('loading')
  })

  it('referrals: a reply is in once the store commits it; a rank without user_rank is a failure', async () => {
    const w = mountPage(ReferralsPage, { loaded: false })
    const [cb] = w.vm.$store.subscribe.mock.calls[0]
    cb({ type: 'setUserTokens', payload: 10 })
    cb({ type: 'setReferrals', payload: [] })
    cb({ type: 'setUserRank', payload: { error: 'x' } })
    expect(w.vm.stats).toEqual({ tokens: 'ok', rank: 'failed', refs: 'ok' })
    cb({ type: 'setUserRank', payload: { user_rank: '31' } })
    expect(w.vm.stats.rank).toBe('ok')
    await flush() // both AFITX lookups answered
    expect(w.vm.afitxAnswers).toBe(2)
    w.destroy()
    expect(w.vm.$store.subscribe.mock.results[0].value).toHaveBeenCalled()
  })

  it('referrals: a failed main AFITX lookup reads as failed, not as 0 AFITX', async () => {
    // calls: Steem-Engine first, then the main Hive-Engine lookup
    mockFindOne.mockImplementationOnce(() => Promise.resolve(null)).mockImplementationOnce(() => Promise.reject(new Error('down')))
    const w = mountPage(ReferralsPage, { loaded: false })
    await flush()
    expect(w.vm.boosts[2].state).toBe('failed')
  })

  it('referrals: the older Steem-Engine lookup failing counts as 0 and still shows the share', async () => {
    mockFindOne.mockImplementationOnce(() => Promise.reject(new Error('ENOTFOUND')))
    const w = mountPage(ReferralsPage, { loaded: false })
    await flush()
    expect(w.vm.afitxAnswers).toBe(2)
    expect(w.vm.afitxFailed).toBe(false)
    expect(w.vm.boosts[2].state).toBe('ok')
  })

  it('the same account refreshed (a new user object) keeps a claim in progress', () => {
    const w = mountPage(ReferralsPage)
    w.setData({ claimingLinks: true, claimInfo: { status: true } })
    w.vm.$options.watch.user.call(w.vm, { account: { name: 'alice' } }, user)
    expect([w.vm.claimingLinks, w.vm.claimInfo]).toEqual([true, { status: true }])
    expect(w.vm.$store.commit).not.toHaveBeenCalled()
  })

  it('a claim answered after an account switch shows nothing and leaves the new account alone', async () => {
    let answer
    const dispatch = jest.fn((a) => (a === 'claimSignupLinks' ? new Promise((resolve) => { answer = resolve }) : Promise.resolve(null)))
    const w = mountPage(ReferralsPage, { dispatch })
    const claimed = w.vm.claimSignupLinks()
    w.vm.$options.watch.user.call(w.vm, { account: { name: 'bob' } }, user)
    answer({ status: 'success' })
    await claimed
    expect(w.vm.$notify).not.toHaveBeenCalled()
    // the mount's and the new account's status calls only: the stale claim does not refresh it
    expect(dispatch.mock.calls.filter(([a]) => a === 'fetchClaimableSignupLinks').length).toBe(2)
  })

  it('an older claim-status answer never replaces a newer one', async () => {
    const answers = []
    const dispatch = jest.fn((a) => (a === 'fetchClaimableSignupLinks' ? new Promise((resolve) => answers.push(resolve)) : Promise.resolve(null)))
    const w = mountPage(ReferralsPage, { dispatch })
    const second = w.vm.loadClaimInfo()
    answers[1]({ status: false, reason: 'cooldown' })
    await second
    answers[0]({ status: true })
    await flush()
    expect(w.vm.claimInfo).toEqual({ status: false, reason: 'cooldown' })
  })

  it('after logout the claim status and links are not loaded (no error)', async () => {
    const w = mountPage(ReferralsPage, { getters: { 'steemconnect/user': null } })
    await expect(w.vm.loadClaimInfo()).resolves.toBeUndefined()
    await expect(w.vm.loadSignupLinks()).resolves.toBeUndefined()
    await expect(w.vm.claimSignupLinks()).resolves.toBeUndefined()
  })

  it('a late failed links request of the previous account neither warns nor empties the codes', async () => {
    localStorage.setItem('access_token', 'tok')
    const savedUrl = process.env.actiAppUrl
    process.env.actiAppUrl = 'https://api.test/'
    const saved = global.fetch
    global.fetch = jest.fn(() => Promise.resolve({ ok: false }))
    try {
      const w = mountPage(ReferralsPage)
      w.setData({ freeLinks: [{ code: 'B1' }] })
      w.vm.stillShowing = () => false
      await w.vm.loadSignupLinks()
      expect(global.fetch).toHaveBeenCalled()
      expect(w.vm.$notify).not.toHaveBeenCalled()
      global.fetch = jest.fn(() => Promise.reject(new Error('net')))
      await w.vm.loadSignupLinks()
      expect(w.vm.freeLinks).toEqual([{ code: 'B1' }])
    } finally {
      global.fetch = saved
      process.env.actiAppUrl = savedUrl
      localStorage.removeItem('access_token')
    }
  })

  it('rank page: a new account clears the previous rank; the same one refreshed does not', () => {
    const w = mountPage(RankPage)
    w.vm.$options.watch.user.call(w.vm, { account: { name: 'alice' } }, user)
    expect(w.vm.$store.commit).not.toHaveBeenCalled()
    w.vm.$options.watch.user.call(w.vm, { account: { name: 'bob' } }, user)
    expect(w.vm.$store.commit).toHaveBeenCalledWith('resetUserStats')
  })

  it('rank page: a failed rank call for an account that is no longer signed in shows no failure', async () => {
    let fail
    const dispatch = jest.fn((a) => a === 'fetchUserRank' ? new Promise((resolve, reject) => { fail = reject }) : Promise.resolve(null))
    const holder = Vue.observable({ u: user })
    const w = shallowMount(RankPage, {
      computed: { user () { return holder.u } },
      mocks: { $t: t, $store: { getters: { 'steemconnect/user': user, userTokens: 0, userRank: 0, userRankObj: '' }, dispatch, commit: jest.fn(), subscribe: jest.fn(() => jest.fn()), state: {}, _modulesNamespaceMap: { 'steemconnect/': {} } }, $notify: jest.fn(), $i18n: { locale: 'en' } },
      stubs: { NavbarBrand: true, Footer: true, LoginModal: true }
    })
    holder.u = { account: { name: 'someoneelse' } }
    fail(new Error('x'))
    await flush()
    expect(w.vm.rankFailed).toBe(false)
  })

  it('logging out clears the tokens, rank and referrals (store/index.js)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'store/index.js'), 'utf8')
    expect(src).toMatch(/mutation\.type === 'steemconnect\/logout'\) \{[^}]*store\.commit\('resetUserStats'\)/)
  })

  it('rank page: a counted amount rounds down, never up to a tier not reached', () => {
    const w = mountPage(RankPage, { getters: { userRankObj: Object.assign({}, RANK, { full_afit_bal: 999.9996 }) } })
    expect(w.text()).toContain('Counted for your rank: 999.999 AFIT')
    expect(w.text()).not.toContain('Counted for your rank: 1,000 AFIT')
  })

  it('rank page, dark mode: a part that adds points keeps its red; the AFITX colour stays visible', () => {
    const css = fs.readFileSync(path.join(ROOT, 'pages/userrank.vue'), 'utf8').split('<style')[1]
    const grey = css.indexOf('.dark-mode .rank-contrib b {')
    const on = css.indexOf('.dark-mode .rank-contrib.is-on b {')
    expect(grey).toBeGreaterThan(-1)
    expect(on).toBeGreaterThan(grey)
    expect(css).toMatch(/\.dark-mode \.is-afitx \{ --part: #(?!7a0012)[0-9a-f]{6}; \}/)
  })

  it('Arabic: numbers with signs get a mark on both sides; one word for rank', () => {
    for (const k of ['ref_boost_rank', 'ref_boost_afit', 'ref_boost_afitx']) expect([k, ar[k].includes('\u200e_MIN_+\u200e')]).toEqual([k, true])
    expect(ar.ref_boost_hint).toContain('\u200e+5%\u200e')
    for (const k of ['rank_reached_tier', 'rank_next_tier']) expect([k, ar[k].includes('\u200e_TIER_\u200e')]).toEqual([k, true])
    for (const k of pageKeys(ar)) expect([k, /رتب/.test(ar[k])]).toEqual([k, false])
  })

  it('one term per language: es informes, ja アクティビティ, ru баллы', () => {
    const es = lang('es_ES'); const ja = lang('ja_JP'); const ru = lang('ru_RU')
    for (const k of pageKeys(es)) expect([k, /Reportes/.test(es[k])]).toEqual([k, false])
    for (const k of pageKeys(ja)) expect([k, /活動レポート/.test(ja[k])]).toEqual([k, false])
    for (const k of pageKeys(ru)) expect([k, /очк/.test(ru[k])]).toEqual([k, false])
  })

  it('every language has the loading and failed lines', () => {
    for (const loc of LOCALES) {
      const m = require(path.join(ROOT, 'lang', loc)); const o = m.default || m
      expect([loc, !!o.ref_loading, !!o.ref_failed]).toEqual([loc, true, true])
    }
  })

  it('numbers in pt, pl and hi follow the language (pt: the missing AFIT too)', () => {
    const { formatNumber } = require('~/utils/numberFormat')
    expect(formatNumber(1234567.5, 'pt')).toBe('1.234.567,5')
    expect(formatNumber(1234567.5, 'pl')).toMatch(/^1\s234\s567,5$/)
    expect(formatNumber(1234567.5, 'hi')).toBe('12,34,567.5')
    const w = mountPage(ReferralsPage, { locale: 'pt', getters: { userTokens: 12500 } })
    expect(w.text()).toContain('Still needed: 37.500 AFIT')
    expect(w.text()).toContain('12.500 of 50.000')
  })

  it('the free-link note says there is NO referral reward, in German too', () => {
    expect(lang('de_DE').ref_free_no_reward).toMatch(/\bkeine\b/)
    expect(t('ref_free_no_reward')).toMatch(/does not earn/)
  })
})
