import fs from 'fs'
import path from 'path'
import confirmFetch from '~/utils/confirmFetch'

const URL_ = 'https://api.example/addFriend/a/b/1/2/HIVE'

const WITH_LOGIN = { headers: { 'x-acti-token': 'Bearer aaa.bbb-1_2.ccc' }, keepalive: true }

describe('confirmFetch', () => {
  const realFetch = global.fetch
  beforeEach(() => { global.fetch = jest.fn(() => Promise.resolve('reply')); localStorage.clear() })
  afterEach(() => { global.fetch = realFetch; jest.restoreAllMocks() })

  it('sends the session and returns the reply', async () => {
    localStorage.setItem('access_token', 'aaa.bbb-1_2.ccc')
    expect(await confirmFetch(URL_)).toBe('reply')
    expect(global.fetch.mock.calls).toEqual([[URL_, WITH_LOGIN]])
  })

  it('sends the call once more without the login when no answer came', async () => {
    localStorage.setItem('access_token', 'aaa.bbb-1_2.ccc')
    global.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect(await confirmFetch(URL_)).toBe('reply')
    expect(global.fetch.mock.calls).toEqual([[URL_, WITH_LOGIN], [URL_, { keepalive: true }]])
  })

  it('tries no third time, and the caller gets the error', async () => {
    localStorage.setItem('access_token', 'aaa.bbb-1_2.ccc')
    global.fetch.mockRejectedValueOnce(new Error('first')).mockRejectedValueOnce(new Error('second'))
    await expect(confirmFetch(URL_)).rejects.toThrow('second')
    expect(global.fetch).toHaveBeenCalledTimes(2)
  })

  it.each([200, 403, 429, 502, 503])('does not repeat a call that was answered (%i)', async (status) => {
    localStorage.setItem('access_token', 'aaa.bbb-1_2.ccc')
    global.fetch.mockResolvedValueOnce({ status })
    expect(await confirmFetch(URL_)).toEqual({ status })
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it.each([null, '', 'bad\nvalue', 'ключ', 'a b'])('still makes the call without a usable session (%p)', async (value) => {
    if (value !== null) localStorage.setItem('access_token', value)
    await confirmFetch(URL_)
    expect(global.fetch.mock.calls).toEqual([[URL_]])
  })

  it('still makes the call when storage cannot be read', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    await confirmFetch(URL_)
    expect(global.fetch.mock.calls).toEqual([[URL_]])
  })
})

// Every place that builds one of these routes' addresses must hand it to confirmFetch.
describe('callers', () => {
  const FILES = { 'components/CartModal.vue': 3, 'components/Product.vue': 4, 'components/FriendshipModal.vue': 1, 'pages/_username/friends.vue': 4, 'pages/_username/index.vue': 4 }
  const ROUTE = /'(?:buy|activate|deactivate)(?:Multi)?Gadget\w*\/'|'(?:addFriend|cancelFriendRequest|acceptFriend|dropFriendship)\w*\/'/g

  it.each(Object.entries(FILES))('%s', (file, calls) => {
    const code = fs.readFileSync(path.join(process.cwd(), file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(code.match(/await confirmFetch\(url\)/g)).toHaveLength(calls)
    expect(code).toMatch(/import confirmFetch from '~\/utils\/confirmFetch'/)
    // after each address, the next request is a confirmFetch
    for (const m of code.matchAll(ROUTE)) {
      expect(code.slice(m.index).match(/\b(?:confirmFetch|fetch)\(/)[0]).toBe('confirmFetch(')
    }
  })
})
