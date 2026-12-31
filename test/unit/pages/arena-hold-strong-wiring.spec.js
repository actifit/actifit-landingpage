/**
 * Hold Strong: the page (pages/arena/_id.vue) wires the photo hero's events to its own
 * flows. Mounted with the hero stubbed, each event is emitted and its effect checked.
 */
import { shallowMount } from '@vue/test-utils'
import DetailPage from '~/pages/arena/_id.vue'
import ArenaHoldStrong from '~/components/ArenaHoldStrong.vue'

const HOLD = {
  id: 'def_hold_strong', parent_id: null, state: 'open', origin_tier: 'official', created_by: 'actifit',
  type: 'routine', scoring: { metric: 'routine_completion' },
  window: { start: '2027-01-04T00:00:00.000Z', end: '2027-02-01T00:00:00.000Z', tz: 'UTC' }
}

const mountPage = (over = {}) => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: !!over.offer, json: () => Promise.resolve(over.offer || {}) }))
  const loaders = {
    loadAfitBalance: jest.fn(), loadCheckinStatus: jest.fn(), loadSpotlight: jest.fn(),
    loadRoutine: jest.fn(), loadStandings: jest.fn()
  }
  const w = shallowMount(DetailPage, {
    data: () => ({ ...over.data }),
    computed: {
      arenaChallenge: () => ({ challenge: HOLD }),
      arenaStandings: () => null,
      user: () => (over.loggedIn ? { account: { name: 'alice' } } : null),
      isLoggedIn: () => !!over.loggedIn,
      myUsername: () => (over.loggedIn ? 'alice' : ''),
      routine: () => over.routine || null,
      ...over.computed
    },
    methods: { ...loaders, ...over.methods },
    mocks: {
      $t: (k) => k,
      $i18n: { locale: 'en' },
      $route: { params: { id: HOLD.id }, query: {}, path: '/arena/' + HOLD.id },
      $store: { getters: {}, state: {}, dispatch: jest.fn(over.dispatch || (() => Promise.resolve())), commit: jest.fn() },
      $processTrxFunc: over.processTrx || jest.fn(() => Promise.resolve({ success: true })),
      $keychainMissing: () => false
    },
    stubs: { NavbarBrand: true, Footer: true, LoginModal: true, 'nuxt-link': { template: '<a><slot /></a>' }, 'client-only': { template: '<div><slot /></div>' } }
  })
  return { w, loaders, hero: () => w.findComponent(ArenaHoldStrong) }
}

afterEach(() => { delete global.fetch })

describe('pages/arena/_id: the Hold Strong hero is wired to the page', () => {
  it('renders the hero, not the generic one', () => {
    const { hero, w } = mountPage()
    expect(hero().exists()).toBe(true)
    expect(w.find('.arena-hero').exists()).toBe(false)
  })

  it('a logged-out visitor gets the free signup when it is open, though the login step never finishes', async () => {
    const { w, hero } = mountPage({ dispatch: () => new Promise(() => {}), offer: { open: true, code: 'hs_page' } })
    expect(hero().props('freeOpen')).toBe(false) // honest until the bot has answered
    await new Promise((resolve) => setTimeout(resolve, 0))
    await w.vm.$nextTick()
    expect(global.fetch.mock.calls.map(c => c[0])).toContain(process.env.actiAppUrl + 'app/signupOffer?page=def_hold_strong')
    expect(hero().props('freeOpen')).toBe(true)
    expect(hero().props('signupPath')).toBe('/signup?promo=hs_page&redirect=%2Farena%2Fdef_hold_strong')
  })

  it('login: the modal is rendered on the first click (not only on the second)', () => {
    const { w, hero } = mountPage()
    hero().vm.$emit('login')
    expect(w.vm.showLoginModal).toBe(true)
  })

  it('join: one broadcast, even on a double click', async () => {
    let release
    const processTrx = jest.fn(() => new Promise((resolve) => { release = () => resolve({ success: true }) }))
    const { w, hero } = mountPage({ loggedIn: true, processTrx })
    hero().vm.$emit('join')
    hero().vm.$emit('join')
    expect(processTrx).toHaveBeenCalledTimes(1)
    expect(JSON.parse(processTrx.mock.calls[0][1].json)).toEqual({ op: 'join', v: 1, challenge_id: HOLD.id })
    release()
    await w.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(w.vm.localJoined).toBe(true)
  })

  it('a failed join is passed to the hero, under its button', async () => {
    const processTrx = jest.fn(() => Promise.resolve({ success: false }))
    const { w, hero } = mountPage({ loggedIn: true, processTrx })
    hero().vm.$emit('join')
    await new Promise((resolve) => setTimeout(resolve, 0))
    await w.vm.$nextTick()
    expect(hero().props('actionMsg')).toBe('Arena_Action_Failed')
  })

  it('start, level and open reach the player and the level switch', () => {
    const openPlayer = jest.fn(); const setLevel = jest.fn(); const openMove = jest.fn()
    const { hero } = mountPage({ methods: { openPlayer, setLevel, openMove } })
    hero().vm.$emit('start')
    hero().vm.$emit('level', 2)
    hero().vm.$emit('open', 'doorway-push')
    expect(openPlayer).toHaveBeenCalledWith(0)
    expect(setLevel).toHaveBeenCalledWith(2)
    expect(openMove).toHaveBeenCalledWith('doorway-push')
  })
})
