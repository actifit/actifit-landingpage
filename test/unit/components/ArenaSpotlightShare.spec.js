import { mount } from '@vue/test-utils'
import ArenaSpotlightShare from '~/components/ArenaSpotlightShare.vue'

const mockCallAsync = jest.fn()
jest.mock('@hiveio/hive-js', () => ({ api: { callAsync: (...a) => mockCallAsync(...a) } }))

const ch = { id: 'def_weekly_step_league@2026-12-02', parent_id: 'def_weekly_step_league', origin_tier: 'official', title: 'Weekly Step League' }
const KEY = 'arena_spotlight_def_weekly_step_league@2026-12-02_alice'
const GOOD = 'Long walk along the river this morning, legs felt strong'
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve() }

const make = (opts = {}) => mount(ArenaSpotlightShare, {
  propsData: { ch, username: 'alice', ...(opts.props || {}) },
  mocks: {
    $t: (k, p) => k + (p ? JSON.stringify(p) : ''),
    $processTrxFunc: opts.trx || jest.fn().mockResolvedValue({ success: true }),
    $config: { appVersion: '1.14.79' },
    $store: { getters: { 'steemconnect/user': { account: { name: 'alice' } } } }
  }
})

describe('components/ArenaSpotlightShare', () => {
  beforeEach(() => {
    localStorage.clear()
    mockCallAsync.mockReset()
    mockCallAsync.mockImplementation((m, q) => Promise.resolve([
      { author: q.account, permlink: 'announcement' },
      { author: q.account, permlink: { 'ecency.waves': 'waves-2026-12-10', 'peak.snaps': 'snap-container-2026-12-10', leothreads: 'leothread-2026-10-20' }[q.account] }
    ]))
  })

  it('gives the signer the logged-in user', () => {
    expect(make().vm.user.account.name).toBe('alice')
  })

  it('opens with an empty text; Post stays disabled until the text passes the bot\'s quality check', async () => {
    const w = make()
    expect(w.find('textarea').element.value).toBe('')
    expect(w.find('.arena-spot__post').attributes('disabled')).toBe('disabled')
    expect(w.find('.arena-spot__hint').exists()).toBe(false) // nothing typed: no nagging
    await w.find('textarea').setValue('Glad I made it this week')
    expect(w.find('.arena-spot__post').attributes('disabled')).toBe('disabled')
    expect(w.find('.arena-spot__hint').text()).toBe('Arena_Spotlight_Hint_More')
    await w.find('textarea').setValue('Nice post, thanks for sharing, keep it up! Great work')
    expect(w.find('.arena-spot__hint').text()).toBe('Arena_Spotlight_Hint_Generic')
    await w.find('textarea').setValue('asdf qwer zxcv hjkl uiop asdfgh qwerty zxcvb')
    expect(w.find('.arena-spot__hint').text()).toBe('Arena_Spotlight_Hint_Real')
    await w.find('textarea').setValue(GOOD)
    expect(w.find('.arena-spot__post').attributes('disabled')).toBeUndefined()
    expect(w.find('.arena-spot__hint').exists()).toBe(false)
  })

  it('a short Hangul reply the bot accepts can be posted', async () => {
    const w = make()
    await w.find('textarea').setValue('오늘 많이 걸었어요')
    expect(w.find('.arena-spot__post').attributes('disabled')).toBeUndefined()
  })

  it('posts a reply tagged with this round under the current container thread', async () => {
    const trx = jest.fn().mockResolvedValue({ success: true })
    const w = make({ trx })
    await w.find('textarea').setValue(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    const [op, params, active] = trx.mock.calls[0]
    expect(op).toBe('comment')
    expect(active).toBe(false)
    expect(params.parent_author).toBe('ecency.waves')
    expect(params.parent_permlink).toBe('waves-2026-12-10')
    expect(params.body).toBe(GOOD + ' #actifit')
    expect(JSON.parse(params.json_metadata)).toEqual({
      app: 'actifit/1.14.79',
      tags: ['actifit', 'actifitarena'],
      arena: { challenge_id: 'def_weekly_step_league', round_id: 'def_weekly_step_league@2026-12-02', spotlight: true }
    })
    expect(w.find('.arena-spot__ok a').attributes('href')).toBe('https://ecency.com/@alice/' + params.permlink)
    expect(w.find('form').exists()).toBe(false)
    expect(localStorage.getItem(KEY)).toBe('https://ecency.com/@alice/' + params.permlink)
    expect(w.emitted('posted')).toBeTruthy()
  })

  it('a reload after posting shows the posted state, and "Post another reply" reopens an empty composer', async () => {
    localStorage.setItem(KEY, 'https://ecency.com/@alice/re-ecency-waves-1')
    const trx = jest.fn().mockResolvedValue({ success: true })
    const w = make({ trx })
    await w.vm.$nextTick()
    expect(w.find('.arena-spot__ok').text()).toContain('Arena_Spotlight_Done')
    expect(w.find('.arena-spot__ok a').attributes('href')).toBe('https://ecency.com/@alice/re-ecency-waves-1')
    expect(w.find('form').exists()).toBe(false)
    await w.find('.arena-spot__again').trigger('click')
    expect(w.find('textarea').element.value).toBe('')
    await w.find('textarea').setValue(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    const permlink = trx.mock.calls[0][1].permlink
    expect(permlink).not.toBe('re-ecency-waves-1')
    expect(localStorage.getItem(KEY)).toBe('https://ecency.com/@alice/' + permlink)
    expect(w.find('form').exists()).toBe(false)
  })

  it('a parent fetched over an hour ago is looked up again, with a new permlink', async () => {
    const trx = jest.fn().mockResolvedValueOnce({ success: false }).mockResolvedValueOnce({ success: true })
    const now = jest.spyOn(Date, 'now').mockReturnValue(1765353600000)
    const w = make({ trx })
    await w.find('textarea').setValue(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    now.mockReturnValue(1765353600000 + 2 * 60 * 60 * 1000)
    await w.find('form').trigger('submit')
    await flush()
    expect(mockCallAsync).toHaveBeenCalledTimes(2)
    expect(trx.mock.calls[1][1].permlink).not.toBe(trx.mock.calls[0][1].permlink)
    now.mockRestore()
  })

  it('a failed broadcast shows the error and keeps the text; a retry reuses the permlink', async () => {
    const trx = jest.fn().mockResolvedValueOnce({ success: false }).mockResolvedValueOnce({ success: true })
    const w = make({ trx })
    await w.find('textarea').setValue(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    expect(w.find('.arena-spot__error').text()).toBe('Arena_Spotlight_Failed')
    expect(w.find('textarea').element.value).toBe(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    expect(trx.mock.calls[1][1].permlink).toBe(trx.mock.calls[0][1].permlink)
    expect(localStorage.getItem(KEY)).toMatch(/^https:\/\/ecency\.com\/@alice\//)
  })

  it('a cancelled signature shows nothing and posts nothing', async () => {
    const trx = jest.fn().mockResolvedValue({ cancelled: true })
    const w = make({ trx })
    await w.find('textarea').setValue(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    expect(w.find('.arena-spot__error').exists()).toBe(false)
    expect(localStorage.getItem(KEY)).toBe(null)
  })

  it('no current thread for the container: explains it and does not sign', async () => {
    mockCallAsync.mockResolvedValue([])
    const trx = jest.fn()
    const w = make({ trx })
    await w.find('textarea').setValue(GOOD)
    await w.find('form').trigger('submit')
    await flush()
    expect(trx).not.toHaveBeenCalled()
    expect(w.find('.arena-spot__error').text()).toBe('Arena_Share_No_Thread')
  })
})
