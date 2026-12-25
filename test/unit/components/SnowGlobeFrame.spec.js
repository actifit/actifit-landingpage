import { mount } from '@vue/test-utils'
import SnowGlobeFrame from '~/components/SnowGlobeFrame.vue'
import { clearCosmeticsCache } from '~/utils/cosmetics'
import UserHoverCard from '~/components/UserHoverCard.vue'

jest.mock('@hiveio/hive-js', () => ({ api: { setOptions: jest.fn() } }))

const future = () => new Date(Date.now() + 86400000).toISOString()
const flush = () => new Promise(resolve => setTimeout(resolve, 0))

const answers = {
  owner: [{ id: 'snow_globe', kind: 'frame', until: future() }],
  expired: [{ id: 'snow_globe', kind: 'frame', until: '2020-01-01T00:00:00Z' }],
  other: [{ id: 'reindeer', kind: 'frame', until: future() }],
  nobody: []
}

let prevBase
beforeEach(() => {
  clearCosmeticsCache()
  prevBase = process.env.actiAppUrl
  process.env.actiAppUrl = 'https://api.example/'
  global.fetch = jest.fn(async (url) => {
    const user = url.split('/').pop()
    if (user === 'broken') throw new Error('offline')
    return { ok: true, json: async () => answers[user] || [] }
  })
})
afterEach(() => {
  process.env.actiAppUrl = prevBase
  delete global.fetch
})

const make = (username, size) => mount(SnowGlobeFrame, {
  propsData: { username, size },
  mocks: { $t: k => (k === 'snow_globe_frame_label' ? 'Snow Globe frame (holiday 2026)' : k) }
})

describe('components/SnowGlobeFrame', () => {
  it('draws the frame, with a label, only for an owner', async () => {
    const w = make('owner')
    await flush()
    const frame = w.find('.snow-globe-frame')
    expect(frame.exists()).toBe(true)
    expect(frame.attributes('role')).toBe('img')
    expect(frame.attributes('aria-label')).toBe('Snow Globe frame (holiday 2026)')
    expect(frame.attributes('title')).toBe('Snow Globe frame (holiday 2026)')
    expect(frame.classes()).toContain('snow-globe-frame--large')
    expect(w.find('.snow-globe-badge').exists()).toBe(true)
  })
  it.each(['expired', 'other', 'nobody', 'broken', ''])('draws nothing for %p', async (name) => {
    const w = make(name)
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(false)
  })
  it.each(['small', 'medium'])('the %s size (inside a link or heading) is decoration only', async (size) => {
    const w = make('owner', size)
    await flush()
    const frame = w.find('.snow-globe-frame--' + size)
    expect(frame.exists()).toBe(true)
    expect(frame.attributes('aria-hidden')).toBe('true')
    expect(frame.attributes('role')).toBeUndefined()
    expect(frame.attributes('aria-label')).toBeUndefined()
    expect(frame.attributes('title')).toBeUndefined()
    expect(w.find('.snow-globe-badge').exists()).toBe(false)
  })
  it('many avatars of one user send one request', async () => {
    make('owner'); make('owner', 'small'); make('owner', 'medium')
    await flush()
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })
  it('follows a username change and drops the old frame', async () => {
    const w = make('owner')
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(true)
    await w.setProps({ username: 'nobody' })
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(false)
  })
})

describe('components/SnowGlobeFrame username races', () => {
  // a fetch whose answers are released by hand, per user
  let pending
  beforeEach(() => {
    pending = {}
    global.fetch = jest.fn((url) => new Promise(resolve => {
      const user = url.split('/').pop()
      pending[user] = () => resolve({ ok: true, json: async () => answers[user] || [] })
    }))
  })
  it('a late answer for the old user never draws on the new one', async () => {
    const w = make('owner')
    await flush()
    await w.setProps({ username: 'nobody' })
    pending.nobody()
    await flush()
    pending.owner()
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(false)
  })
  it('the old frame goes as soon as the user changes, before the new answer', async () => {
    const w = make('owner')
    await flush()
    pending.owner()
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(true)
    await w.setProps({ username: 'nobody' })
    expect(w.find('.snow-globe-frame').exists()).toBe(false)
  })
})

describe('UserHoverCard shows the frame only when asked', () => {
  const mountCard = (props) => mount(UserHoverCard, {
    propsData: { displayMode: 'full', ...props },
    mocks: { $t: k => k, $store: { state: {} } }
  })
  it('is off by default, so feeds and lists send no cosmetics request', async () => {
    const w = mountCard({ username: 'owner' })
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(false)
    expect(global.fetch.mock.calls.map(c => c[0]).filter(u => u.includes('activeCosmetics'))).toEqual([])
  })
  it('draws the frame for an owner when show-cosmetics is on', async () => {
    const w = mountCard({ username: 'owner', showCosmetics: true })
    await flush()
    expect(w.find('.user-avatar.cosmetic-host .snow-globe-frame--small').exists()).toBe(true)
  })
  it('draws nothing for a non-owner even when on', async () => {
    const w = mountCard({ username: 'nobody', showCosmetics: true })
    await flush()
    expect(w.find('.snow-globe-frame').exists()).toBe(false)
  })
})
