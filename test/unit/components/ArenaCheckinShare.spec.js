import { mount } from '@vue/test-utils'
import ArenaCheckinShare from '~/components/ArenaCheckinShare.vue'

const mockCallAsync = jest.fn()
jest.mock('@hiveio/hive-js', () => ({ api: { callAsync: (...a) => mockCallAsync(...a) } }))

const ch = { id: 'core_series@2026-12-01', parent_id: 'core_series', title: '14-Day Mobility' }
const KEY = 'arena_shared_core_series@2026-12-01_alice_2026-12-10'
const cells = [{ day: '2026-12-08', state: 'done' }, { day: '2026-12-09', state: 'missed' }, { day: '2026-12-10', state: 'done' }, { day: '2026-12-11', state: 'future' }]
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }

const make = (opts = {}) => mount(ArenaCheckinShare, {
  propsData: { ch, cells, routine: null, username: 'alice', day: '2026-12-10', ...(opts.props || {}) },
  mocks: {
    $t: (k, p) => k + (p ? JSON.stringify(p) : ''),
    $processTrxFunc: opts.trx || jest.fn().mockResolvedValue({ success: true }),
    $config: { appVersion: '1.14.77' },
    ...(opts.keychainMissing ? { $keychainMissing: opts.keychainMissing } : {}),
    $store: { getters: { 'steemconnect/user': { account: { name: 'alice' } } } }
  }
})

describe('components/ArenaCheckinShare', () => {
  beforeEach(() => {
    localStorage.clear()
    mockCallAsync.mockReset()
    mockCallAsync.mockImplementation((m, q) => Promise.resolve([
      { author: q.account, permlink: 'announcement' },
      { author: q.account, permlink: { 'ecency.waves': 'waves-2026-12-10', 'peak.snaps': 'snap-container-2026-12-10', leothreads: 'leothread-2026-10-20' }[q.account] }
    ]))
  })
  afterEach(() => { jest.restoreAllMocks() })

  it('starts as a single button; opening prefills the text and defaults to Ecency Waves', async () => {
    const w = make()
    expect(w.find('form').exists()).toBe(false)
    await w.find('.arena-share__btn').trigger('click')
    expect(w.find('select').element.value).toBe('ecency.waves')
    const text = w.find('textarea').element.value
    expect(text).toContain('Arena_Share_Text_Day{"n":2,"total":4,"title":"14-Day Mobility"} ✅ — Arena_Share_Join: https://actifit.io/arena #actifit #actifitarena')
  })

  it('posts a reply under the latest post of the default container with the arena metadata', async () => {
    const trx = jest.fn().mockResolvedValue({ success: true })
    const w = make({ trx })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('form').trigger('submit')
    await flush()
    expect(mockCallAsync).toHaveBeenCalledWith('bridge.get_account_posts', { sort: 'posts', account: 'ecency.waves', limit: 5 })
    const [op, params, active] = trx.mock.calls[0]
    expect(op).toBe('comment')
    expect(active).toBe(false)
    expect(params.author).toBe('alice')
    expect(params.parent_author).toBe('ecency.waves')
    expect(params.parent_permlink).toBe('waves-2026-12-10') // the thread, not the newer announcement
    expect(params.permlink).toMatch(/^re-ecency-waves-\d+$/)
    expect(JSON.parse(params.json_metadata)).toEqual({
      app: 'actifit/1.14.77',
      tags: ['actifit', 'actifitarena'],
      arena: { challenge_id: 'core_series', round_id: 'core_series@2026-12-01', day: 2, date: '2026-12-10' }
    })
    // success: link to the reply, the button is gone, and today is remembered
    expect(w.find('.arena-share__ok a').attributes('href')).toBe('https://ecency.com/@alice/' + params.permlink)
    expect(w.find('.arena-share__btn').exists()).toBe(false)
    expect(localStorage.getItem(KEY)).toBe('https://ecency.com/@alice/' + params.permlink)
  })

  it('switching the container replies under that container instead', async () => {
    const trx = jest.fn().mockResolvedValue({ success: true })
    const w = make({ trx })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('select').setValue('leothreads')
    await w.find('textarea').setValue('my own words')
    await w.find('form').trigger('submit')
    await flush()
    expect(mockCallAsync).toHaveBeenCalledWith('bridge.get_account_posts', { sort: 'posts', account: 'leothreads', limit: 5 })
    expect(trx.mock.calls[0][1].parent_author).toBe('leothreads')
    expect(trx.mock.calls[0][1].parent_permlink).toBe('leothread-2026-10-20')
    expect(trx.mock.calls[0][1].body).toBe('my own words')
    expect(w.find('.arena-share__ok a').attributes('href')).toMatch(/^https:\/\/inleo\.io\/threads\/view\/alice\/re-leothreads-\d+$/)
  })

  it('a failed broadcast shows the error inline and keeps the composer open', async () => {
    const w = make({ trx: jest.fn().mockResolvedValue({ success: false, error: 'RC exhausted' }) })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('form').trigger('submit')
    await flush()
    expect(w.find('.arena-share__error').text()).toBe('RC exhausted')
    expect(w.find('form').exists()).toBe(true)
    expect(localStorage.length).toBe(0)
    expect(w.emitted()).toEqual({}) // nothing reaches the page
  })

  it('an empty container says No_Thread; a failed lookup says Failed; neither broadcasts', async () => {
    const trx = jest.fn()
    mockCallAsync.mockResolvedValueOnce([])
    const w = make({ trx })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('form').trigger('submit')
    await flush()
    expect(w.find('.arena-share__error').text()).toBe('Arena_Share_No_Thread')
    mockCallAsync.mockRejectedValueOnce(new Error('node down'))
    await w.find('form').trigger('submit')
    await flush()
    expect(w.find('.arena-share__error').text()).toBe('Arena_Share_Failed')
    expect(trx).not.toHaveBeenCalled()
  })

  it('a retry re-sends the same permlink under the same parent; a container change makes a new one', async () => {
    const trx = jest.fn().mockResolvedValue({ success: false, error: 'busy' })
    const w = make({ trx })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('form').trigger('submit'); await flush()
    await w.find('form').trigger('submit'); await flush()
    expect(trx).toHaveBeenCalledTimes(2)
    expect(trx.mock.calls[1][1].permlink).toBe(trx.mock.calls[0][1].permlink)
    expect(trx.mock.calls[1][1].parent_permlink).toBe(trx.mock.calls[0][1].parent_permlink)
    expect(mockCallAsync).toHaveBeenCalledTimes(1) // parent kept for the retry
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-10T12:00:09Z'))
    await w.find('select').setValue('peak.snaps')
    await w.find('form').trigger('submit'); await flush()
    expect(trx.mock.calls[2][1].permlink).toBe('re-peak-snaps-' + Date.parse('2026-12-10T12:00:09Z'))
    expect(trx.mock.calls[2][1].parent_author).toBe('peak.snaps')
  })

  it('a double submit broadcasts once', async () => {
    let resolveTrx
    const trx = jest.fn(() => new Promise(r => { resolveTrx = r }))
    const w = make({ trx })
    await w.find('.arena-share__btn').trigger('click')
    const a = w.vm.post()
    const b = w.vm.post()
    await flush()
    resolveTrx({ success: true })
    await Promise.all([a, b])
    expect(trx).toHaveBeenCalledTimes(1)
    expect(mockCallAsync).toHaveBeenCalledTimes(1)
  })

  it('a Keychain session without Keychain stops before any lookup or broadcast', async () => {
    const trx = jest.fn()
    const w = make({ trx, keychainMissing: jest.fn(() => true) })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('form').trigger('submit'); await flush()
    expect(mockCallAsync).not.toHaveBeenCalled()
    expect(trx).not.toHaveBeenCalled()
    expect(w.find('.arena-share__error').text()).toBe('Arena_Share_Failed')
    expect(w.vm.posting).toBe(false)
  })

  it('after a reload the stored reply URL still shows "View your post"', async () => {
    localStorage.setItem(KEY, 'https://peakd.com/@alice/re-peak-snaps-1')
    const w = make()
    await flush()
    expect(w.find('.arena-share__ok a').attributes('href')).toBe('https://peakd.com/@alice/re-peak-snaps-1')
    expect(w.find('.arena-share__btn').exists()).toBe(false)
  })

  it('blocked storage on read just shows the button', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError') })
    const w = make()
    await flush()
    expect(w.find('.arena-share__btn').exists()).toBe(true)
    expect(w.vm.shared).toBe(false)
  })

  it('a cancelled signing prompt is not an error; Cancel closes the composer', async () => {
    const w = make({ trx: jest.fn().mockResolvedValue({ success: false, cancelled: true }) })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('form').trigger('submit')
    await flush()
    expect(w.find('.arena-share__error').exists()).toBe(false)
    await w.find('.arena-share__cancel').trigger('click')
    expect(w.find('form').exists()).toBe(false)
    expect(w.find('.arena-share__btn').exists()).toBe(true)
  })

  it('stays hidden once today was shared, and comes back on a new day', async () => {
    localStorage.setItem(KEY, '1') // an older value: hidden, no link
    const w = make()
    await flush()
    expect(w.find('.arena-share__btn').exists()).toBe(false)
    await w.setProps({ day: '2026-12-11' })
    expect(w.find('.arena-share__btn').exists()).toBe(true)
  })

  it('adds today\'s routine and level when the routine has them', async () => {
    const w = make({ props: { routine: { title: 'Hip Flow', levels: ['easy', 'standard'], level: 'easy' } } })
    await w.find('.arena-share__btn').trigger('click')
    expect(w.find('textarea').element.value).toContain('✅ Hip Flow (Arena_Level_easy) — ')
  })
})
