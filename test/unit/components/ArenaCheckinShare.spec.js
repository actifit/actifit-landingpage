import { mount } from '@vue/test-utils'
import ArenaCheckinShare from '~/components/ArenaCheckinShare.vue'

const mockCallAsync = jest.fn()
jest.mock('@hiveio/hive-js', () => ({ api: { callAsync: (...a) => mockCallAsync(...a) } }))

const ch = { id: 'core_round_3', parent_id: 'core_series', title: '14-Day Mobility' }
const cells = [{ day: '2026-12-08', state: 'done' }, { day: '2026-12-09', state: 'missed' }, { day: '2026-12-10', state: 'done' }, { day: '2026-12-11', state: 'future' }]
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }

const make = (opts = {}) => mount(ArenaCheckinShare, {
  propsData: { ch, cells, routine: null, username: 'alice', day: '2026-12-10', ...(opts.props || {}) },
  mocks: {
    $t: (k, p) => k + (p ? JSON.stringify(p) : ''),
    $processTrxFunc: opts.trx || jest.fn().mockResolvedValue({ success: true }),
    $config: { appVersion: '1.14.77' },
    $store: { getters: { 'steemconnect/user': { account: { name: 'alice' } } } }
  }
})

describe('components/ArenaCheckinShare', () => {
  beforeEach(() => {
    localStorage.clear()
    mockCallAsync.mockReset()
    mockCallAsync.mockImplementation((m, q) => Promise.resolve([{ author: q.account, permlink: q.account.replace('.', '-') + '-thread' }]))
  })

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
    expect(mockCallAsync).toHaveBeenCalledWith('bridge.get_account_posts', { sort: 'posts', account: 'ecency.waves', limit: 1 })
    const [op, params, active] = trx.mock.calls[0]
    expect(op).toBe('comment')
    expect(active).toBe(false)
    expect(params.author).toBe('alice')
    expect(params.parent_author).toBe('ecency.waves')
    expect(params.parent_permlink).toBe('ecency-waves-thread')
    expect(params.permlink).toMatch(/^re-ecency-waves-\d+$/)
    expect(JSON.parse(params.json_metadata)).toEqual({
      app: 'actifit/1.14.77',
      tags: ['actifit', 'actifitarena'],
      arena: { challenge_id: 'core_series', round_id: 'core_round_3', day: 2 }
    })
    // success: link to the reply, the button is gone, and today is remembered
    expect(w.find('.arena-share__ok a').attributes('href')).toBe('https://ecency.com/@alice/' + params.permlink)
    expect(w.find('.arena-share__btn').exists()).toBe(false)
    expect(localStorage.getItem('arena_shared_core_round_3_alice_2026-12-10')).toBe('1')
  })

  it('switching the container replies under that container instead', async () => {
    const trx = jest.fn().mockResolvedValue({ success: true })
    const w = make({ trx })
    await w.find('.arena-share__btn').trigger('click')
    await w.find('select').setValue('leothreads')
    await w.find('textarea').setValue('my own words')
    await w.find('form').trigger('submit')
    await flush()
    expect(mockCallAsync).toHaveBeenCalledWith('bridge.get_account_posts', { sort: 'posts', account: 'leothreads', limit: 1 })
    expect(trx.mock.calls[0][1].parent_author).toBe('leothreads')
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

  it('a missing container thread or a failed lookup is reported without broadcasting', async () => {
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
    expect(w.find('.arena-share__error').text()).toBe('Arena_Share_No_Thread')
    expect(trx).not.toHaveBeenCalled()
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
    localStorage.setItem('arena_shared_core_round_3_alice_2026-12-10', '1')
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
