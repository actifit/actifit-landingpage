import { mount, shallowMount, RouterLinkStub } from '@vue/test-utils'
import ArenaHoldStrong from '~/components/ArenaHoldStrong.vue'
import DetailPage from '~/pages/arena/_id.vue'
import { isHoldStrong, insetCorner, HOLD_STRONG_MOVES, scheduleDaysShort } from '~/utils/arenaHoldStrong'
import { fromServedRoutine } from '~/utils/arenaRoutine'
import en from '~/lang/en_US.js'

const fs = require('fs')
const path = require('path')

// The Hold Strong photo hero and its four hold cards (def_hold_strong only).
const OFFICIAL = { origin_tier: 'official', created_by: 'actifit' }
const HOLD = {
  id: 'def_hold_strong', parent_id: null, state: 'open', title: 'Hold Strong', routine_id: 'hold_strong_v1', ...OFFICIAL,
  scoring: { metric: 'routine_sessions', rule: 'threshold', threshold: 10 },
  schedule: { days: ['mon', 'wed', 'fri'], sessions: 12 },
  rewards: { afit: 0, badges: ['hold_strong'] },
  window: { start: '2027-01-04T00:00:00.000Z', end: '2027-02-01T00:00:00.000Z', tz: 'UTC' }
}
const SIGNUP = '/signup?promo=hs_meta_jan&redirect=%2Farena%2Fdef_hold_strong'

// The doses of the bot's arena_routines/hold_strong_v1.json, per level.
const mv = (key, value, sets, perSide) => ({ key, name: key, dose: { type: 'hold', value, sets, rest_s: 30, ...(perSide ? { per_side: true } : {}) }, cues: [] })
const SERVED = {
  id: 'hold_strong_v1', title: 'Hold Strong routine', minutes: 15, default_level: 'standard', art: {}, i18n: {},
  levels: {
    easy: { moves: [mv('push-up-hold', 20, 4), mv('split-squat-hold', 20, 4, true), mv('doorway-push', 3, 5), mv('hollow-body-hold', 20, 4)] },
    standard: { moves: [mv('push-up-hold', 25, 4), mv('split-squat-hold', 25, 4, true), mv('doorway-push', 4, 5), mv('hollow-body-hold', 25, 4)] },
    hard: { moves: [mv('push-up-hold', 40, 4), mv('split-squat-hold', 40, 4, true), mv('doorway-push', 5, 5), mv('hollow-body-hold', 40, 4)] }
  }
}
const routineAt = level => fromServedRoutine(SERVED, { level, locale: 'en' })

// English through the real strings, with vue-i18n's {name} interpolation
const t = (k, p) => String(en[k] === undefined ? k : en[k]).replace(/\{(\w+)\}/g, (m, n) => (p && p[n] !== undefined ? p[n] : m))

const make = (props = {}) => mount(ArenaHoldStrong, {
  propsData: { ch: HOLD, routine: routineAt('standard'), signupPath: SIGNUP, promoCode: 'hs_meta_jan', joinable: true, joinLabel: 'Join', ...props },
  mocks: { $t: t, $i18n: { locale: 'en' } },
  stubs: { NuxtLink: RouterLinkStub }
})
const doses = w => w.findAll('.hs-card__dose').wrappers.map(x => x.text())

describe('utils/arenaHoldStrong', () => {
  it('matches the official series and its dated rounds only', () => {
    expect(isHoldStrong(HOLD)).toBe(true)
    expect(isHoldStrong({ id: 'def_hold_strong@2028-01-03', parent_id: 'def_hold_strong', ...OFFICIAL })).toBe(true)
    expect(isHoldStrong({ id: 'def_daily_hops', ...OFFICIAL })).toBe(false)
    expect(isHoldStrong({ id: 'def_hold_strong_extra', ...OFFICIAL })).toBe(false)
    // anyone can name the series as their parent
    expect(isHoldStrong({ id: 'ch_eve_1', parent_id: 'def_hold_strong', origin_tier: 'official', created_by: 'eve' })).toBe(false)
    expect(isHoldStrong({ id: 'def_hold_strong', origin_tier: 'community', created_by: 'actifit' })).toBe(false)
    expect(isHoldStrong(null)).toBe(false)
  })

  it('puts the stick figure top-right, clear of hands and feet; bottom-right on the doorway push', () => {
    const corners = Object.fromEntries(HOLD_STRONG_MOVES.map(m => [m.key, insetCorner(m)]))
    expect(corners).toEqual({
      'push-up-hold': 'top-right',
      'split-squat-hold': 'top-right',
      'doorway-push': 'bottom-right',
      'hollow-body-hold': 'top-right'
    })
  })

  it('lists the four live holds, each with its photo and stick figure on disk', () => {
    expect(HOLD_STRONG_MOVES.map(m => m.key)).toEqual(['push-up-hold', 'split-squat-hold', 'doorway-push', 'hollow-body-hold'])
    const root = path.resolve(__dirname, '../../..')
    for (const m of HOLD_STRONG_MOVES) {
      expect(fs.existsSync(path.join(root, 'static/img/arena/hold-strong-photos', m.key + '.webp'))).toBe(true)
      expect(fs.existsSync(path.join(root, 'static/img/arena/moves', m.key + '.svg'))).toBe(true)
    }
  })

  it('names the session weekdays briefly', () => {
    expect(scheduleDaysShort(['fri', 'mon', 'wed'], 'en')).toBe('Mon, Wed, Fri')
    expect(scheduleDaysShort(undefined, 'en')).toBe('')
  })
})

describe('components/ArenaHoldStrong: cards', () => {
  it('takes every set time from the routine, for the level picked', () => {
    expect(doses(make())).toEqual(['4 × 25 s hold', '4 × 25 s hold each side', '5 × 4 s hold', '4 × 25 s hold'])
    expect(doses(make({ routine: routineAt('easy') }))).toEqual(['4 × 20 s hold', '4 × 20 s hold each side', '5 × 3 s hold', '4 × 20 s hold'])
    expect(doses(make({ routine: routineAt('hard') }))).toEqual(['4 × 40 s hold', '4 × 40 s hold each side', '5 × 5 s hold', '4 × 40 s hold'])
  })

  it('matches doses by move key, not by position in the routine', () => {
    const shuffled = { ...SERVED, levels: { standard: { moves: [...SERVED.levels.standard.moves].reverse() } } }
    expect(doses(make({ routine: fromServedRoutine(shuffled, {}) }))).toEqual(['4 × 25 s hold', '4 × 25 s hold each side', '5 × 4 s hold', '4 × 25 s hold'])
  })

  it('shows no set time until the routine has loaded, and the cards are not buttons yet', () => {
    const w = make({ routine: null })
    expect(doses(w).every(d => d === '')).toBe(true)
    expect(w.findAll('button.hs-card')).toHaveLength(0)
    expect(w.find('.hs-levels').exists()).toBe(false)
  })

  it('renders each card with its own name, photo, alt text and inset corner', () => {
    const cards = make().findAll('.hs-card').wrappers
    expect(cards).toHaveLength(4)
    expect(cards.map(c => c.find('.hs-card__inset').classes().includes('is-top-right'))).toEqual([true, true, false, true])
    expect(cards.map(c => c.find('.hs-card__inset').attributes('src'))).toEqual(HOLD_STRONG_MOVES.map(m => '/img/arena/moves/' + m.key + '.svg'))
    expect(cards.map(c => c.find('.hs-card__photo').attributes('src'))).toEqual(HOLD_STRONG_MOVES.map(m => '/img/arena/hold-strong-photos/' + m.key + '.webp'))
    expect(cards.map(c => c.find('.hs-card__photo').attributes('alt'))).toEqual(HOLD_STRONG_MOVES.map(m => en['Arena_HS_Alt_' + m.id]))
    expect(cards.map(c => c.find('.hs-card__name').text())).toEqual(HOLD_STRONG_MOVES.map((m, i) => (i + 1) + '. ' + en['Arena_HS_Move_' + m.id]))
  })

  it('the inset uses a physical right edge, so RTL never moves it onto the hands', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../../components/ArenaHoldStrong.vue'), 'utf8')
    const css = src.slice(src.indexOf('.hs-card__inset {'), src.indexOf('}', src.indexOf('.hs-card__inset {')))
    expect(css).toMatch(/\bright: 8px/)
    expect(css).not.toMatch(/inset-inline-end/)
  })

  it('level buttons and cards hand the choice back to the page', async () => {
    const w = make()
    await w.findAll('.hs-levels__btn').at(0).trigger('click')
    expect(w.emitted('level')[0]).toEqual(['easy'])
    await w.findAll('button.hs-card').at(3).trigger('click')
    expect(w.emitted('open')[0]).toEqual(['hollow-body-hold'])
  })

  it('loads the hero eagerly with its size, and the card photos lazily, all with alt text', () => {
    const w = make()
    const hero = w.find('.hs-hero__img')
    expect(hero.attributes()).toMatchObject({ loading: 'eager', width: '1920', height: '1080', alt: en.Arena_HS_Hero_Alt })
    for (const img of w.findAll('.hs-card__photo').wrappers) {
      expect(img.attributes('loading')).toBe('lazy')
      expect(img.attributes('alt')).toBeTruthy()
    }
  })
})

describe('components/ArenaHoldStrong: hero', () => {
  it('says the approved copy, with dates and days from the challenge', () => {
    const w = make()
    expect(w.find('h1').text()).toBe('Start the year stronger')
    expect(w.find('.hs-hero__meta').text()).toBe('Four holds · 15 min · Mon, Wed, Fri')
    expect(w.find('.hs-hero__free').text()).toBe('Free · 4–31 January')
    // another round, another window: the hero follows the API
    const next = { ...HOLD, window: { start: '2028-01-03T00:00:00.000Z', end: '2028-01-31T00:00:00.000Z' } }
    expect(make({ ch: next }).find('.hs-hero__free').text()).toBe('Free · 3–30 January')
    expect(make({ ch: { ...HOLD, window: null } }).find('.hs-hero__free').text()).toBe('Free')
  })

  it('shows no currency figure, token, prize or video link', () => {
    const text = make({ freeOpen: true }).text()
    expect(text).toContain(en.Arena_Join_Free)
    expect(text).not.toMatch(/[$€£¥₹]|\b0\s*(AFIT|HIVE)\b|AFIT|Tribaldex|Hive-Engine|Steem|watch|18\+/i)
    expect(make().find('a[href*="youtube"], video').exists()).toBe(false)
  })

  it('says free signup only while it is on offer; otherwise what an account costs', () => {
    const closed = make().text()
    expect(closed).toContain('Join Hold Strong')
    expect(closed).toContain('A new Actifit account costs $2 once')
    expect(closed).not.toContain(en.Arena_Join_Free)
    expect(make({ freeOpen: true }).text()).not.toContain('$2')
    // nothing to sell to someone with an account, or once it is over
    expect(make({ isLoggedIn: true }).text()).not.toContain('$2')
    expect(make({ joinable: false }).text()).not.toContain('$2')
  })

  it('shows the page\'s notes on when to start and when sessions close', () => {
    const notes = make({ notes: ['start by', 'closes at'] }).findAll('.hs-hero__note').wrappers.map(n => n.text())
    expect(notes).toEqual([en.Arena_Signup_Cost, 'start by', 'closes at'])
  })

  it('logged out: the page\'s signup path and login', async () => {
    window.dataLayer = []
    const w = make()
    expect(w.findComponent(RouterLinkStub).props('to')).toBe(SIGNUP)
    await w.find('.hs-hero__login').trigger('click')
    expect(w.emitted('login')).toHaveLength(1)
    expect(Array.from(window.dataLayer[0])).toEqual(['event', 'arena_campaign_cta', { challenge_id: 'def_hold_strong', cta: 'hero_login', promo: 'hs_meta_jan' }])
    delete window.dataLayer
  })

  it('logged in: the page\'s join; joined: start the routine; closed: no way in', async () => {
    const w = make({ isLoggedIn: true })
    await w.find('button.hs-cta').trigger('click')
    expect(w.emitted('join')).toHaveLength(1)
    expect(make({ isLoggedIn: true, acting: true }).find('button.hs-cta').attributes('disabled')).toBe('disabled')
    const joined = make({ isLoggedIn: true, joined: true })
    expect(joined.find('.hs-hero__joined').exists()).toBe(true)
    await joined.find('button.hs-cta').trigger('click')
    expect(joined.emitted('start')).toHaveLength(1)
    expect(joined.emitted('join')).toBeUndefined()
    const closed = make({ joinable: false })
    expect(closed.find('.hs-cta').exists()).toBe(false)
    expect(closed.find('.hs-hero__login').exists()).toBe(false)
    expect(closed.find('.hs-hero__ended').text()).toBe(en.Arena_Round_Ended)
    expect(make({ joinable: false, ch: { ...HOLD, state: 'cancelled' } }).find('.hs-hero__ended').text()).toBe(en.Arena_Round_Cancelled)
    expect(make().find('.hs-hero__ended').exists()).toBe(false)
  })

  it('shows the state badge and the countdown, as other challenge pages do', async () => {
    jest.useFakeTimers('modern')
    jest.setSystemTime(new Date('2027-01-02T00:00:00Z'))
    try {
      const w = make()
      await w.vm.$nextTick()
      expect(w.find('.hs-badge.state-upcoming').text()).toBe(en.Arena_State_Upcoming)
      expect(w.find('.hs-badge.is-countdown').text()).toContain(en.Arena_Starts_In)
      w.destroy()
    } finally {
      jest.useRealTimers()
    }
  })

  it('a join message from the page shows under the hero button', () => {
    expect(make().find('.hs-hero__msg').exists()).toBe(false)
    const msg = make({ isLoggedIn: true, actionMsg: 'Arena_Action_Failed' }).find('.hs-hero__msg')
    expect(msg.text()).toBe('Arena_Action_Failed')
    expect(msg.attributes('role')).toBe('status')
  })
})

describe('lang: Arena_HS_* strings', () => {
  const LANG = path.resolve(__dirname, '../../../lang')
  const files = fs.readdirSync(LANG).filter(f => /^[a-z]{2}_[A-Z]{2}\.js$/.test(f))
  const keys = Object.keys(en).filter(k => k.startsWith('Arena_HS_'))
  const used = ['Arena_HS_Hero_Headline', 'Arena_HS_Join', 'Arena_HS_Hero_Meta', 'Arena_HS_Hero_Free', 'Arena_HS_Free', 'Arena_HS_Hero_Alt', 'Arena_HS_Cards_Title']
    .concat(...HOLD_STRONG_MOVES.map(m => ['Arena_HS_Move_' + m.id, 'Arena_HS_Alt_' + m.id]))

  it('every key the section builds exists in English', () => {
    // the page itself uses the two texts below (arena-hold-strong-languages.spec.js)
    expect(keys.sort()).toEqual([...used, 'Arena_HS_How', 'Arena_HS_Tagline'].sort())
  })

  it.each(files)('%s has every key, translated, with the same placeholders and no money or age line', (file) => {
    const loc = require(path.join(LANG, file))
    for (const k of keys) {
      expect(typeof loc[k]).toBe('string')
      expect((loc[k].match(/\{\w+\}/g) || []).sort()).toEqual((en[k].match(/\{\w+\}/g) || []).sort())
      expect(loc[k]).not.toMatch(/[$€£¥₹]|\b0\b|AFIT|Tribaldex|Hive|Steem|18\+/i)
      if (file !== 'en_US.js' && !/^Arena_HS_Move_/.test(k)) expect(loc[k]).not.toBe(en[k])
    }
  })
})

describe('pages/arena/_id: where the section shows', () => {
  const render = (ch) => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
    return shallowMount(DetailPage, {
      mocks: {
        $t: k => k,
        $i18n: { locale: 'en' },
        $route: { query: {}, params: { id: ch.id }, path: '/arena/' + ch.id },
        $store: {
          getters: { arenaChallenge: { challenge: ch, participants: [] }, arenaStandings: null, 'steemconnect/user': null },
          _modulesNamespaceMap: { 'steemconnect/': {} }, // for mapGetters('steemconnect', ...)
          dispatch: jest.fn(() => Promise.resolve()),
          commit: jest.fn()
        }
      },
      stubs: { NuxtLink: RouterLinkStub }
    })
  }
  afterEach(() => { delete global.fetch })

  it('replaces the generic hero on Hold Strong and its rounds', () => {
    for (const ch of [HOLD, { ...HOLD, id: 'def_hold_strong@2028-01-03', parent_id: 'def_hold_strong' }]) {
      const w = render(ch)
      expect(w.findComponent(ArenaHoldStrong).exists()).toBe(true)
      expect(w.find('.arena-hero').exists()).toBe(false)
    }
  })

  it('leaves every other challenge page as it was', () => {
    for (const ch of [{ ...HOLD, id: 'def_daily_hops', routine_id: 'daily_hops_v1' }, { ...HOLD, id: 'ch_eve_1', parent_id: 'def_hold_strong', created_by: 'eve' }]) {
      const w = render(ch)
      expect(w.findComponent(ArenaHoldStrong).exists()).toBe(false)
      expect(w.find('.arena-hero').exists()).toBe(true)
    }
  })

  it('a card opens the guided player at that hold', () => {
    const ctx = { routine: routineAt('standard'), openPlayer: jest.fn() }
    DetailPage.methods.openMove.call(ctx, 'doorway-push')
    expect(ctx.openPlayer).toHaveBeenCalledWith(2)
    DetailPage.methods.openMove.call({ routine: null, openPlayer: ctx.openPlayer }, 'doorway-push')
    expect(ctx.openPlayer).toHaveBeenCalledTimes(1)
  })
})

describe('right-to-left (Arabic)', () => {
  // the build compiles logical CSS (text-align: start, margin-inline-end) to left/right,
  // so the component uses physical values with a [dir="rtl"] override
  const css = fs.readFileSync(path.join(__dirname, '../../../components/ArenaHoldStrong.vue'), 'utf8').split('<style')[1]
  it('uses no logical alignment or one-sided logical margin', () => {
    expect(css).not.toMatch(/text-align:\s*(start|end)/)
    expect(css).not.toMatch(/margin-inline-(start|end)/)
  })
  it('right-aligns the hero text and the cards in RTL, and flips the icon and label gaps', () => {
    expect(css).toMatch(/\[dir="rtl"\] \.hs-hero__text \{ text-align: right; \}/)
    expect(css).toMatch(/\[dir="rtl"\] \.hs-card \{ text-align: right; \}/)
    expect(css).toMatch(/\[dir="rtl"\] \.hs-badge\.is-countdown i \{ margin-right: 0; margin-left: 4px; \}/)
    expect(css).toMatch(/\[dir="rtl"\] \.hs-levels__label \{ margin-right: 0; margin-left: 4px; \}/)
  })
})
