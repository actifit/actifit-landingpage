/**
 * /api/phishing-accounts: @hiveio's public blacklist (phishing spreaders), read from Hive
 * at most every 10 minutes and served from memory. It fails open: when Hive cannot be
 * reached, the last good copy (or an empty list) is served, never an error.
 */
const handler = require('../../../api/phishing-accounts')

const { currentAccounts, refreshIfDue, reset, setPost, constants } = handler._test
const NODES = ['https://hiveapi.actifit.io', 'https://api.hive.blog']

function fakeHive (result, { failNodes = [] } = {}) {
  const calls = []
  setPost(async (url, body) => {
    calls.push({ url, body })
    if (failNodes.includes(url)) throw new Error('down')
    return { data: { result } }
  })
  return calls
}

const names = (...n) => n.map((name) => ({ name, blacklist_description: '<script>x</script>', muted_list_description: '' }))

function fakeRes () {
  const res = { statusCode: 0, headers: {}, body: undefined }
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v }
  res.end = (b) => { res.body = b }
  return res
}

beforeEach(() => reset())
afterEach(() => jest.restoreAllMocks())

describe('phishing accounts list', () => {
  it('asks the bridge for the @hiveio blacklist', async () => {
    const calls = fakeHive(names('hive.airdrop'))
    expect(await currentAccounts(1000)).toEqual(['hive.airdrop'])
    expect(calls[0].url).toBe(NODES[0])
    expect(calls[0].body).toMatchObject({ method: 'bridge.get_follow_list', params: { observer: constants.OBSERVER, follow_type: 'blacklisted' } })
  })

  it('keeps only valid, distinct account names and nothing else from the list', async () => {
    fakeHive([...names('hive.notice', 'Bad<Name>', 'a', 'hive.notice', 'x'.repeat(17)), null, 'string', { name: 42 }, ...names('karenb54')])
    expect(await currentAccounts(1000)).toEqual(['hive.notice', 'karenb54'])
  })

  it('tries the second node when the first fails', async () => {
    const calls = fakeHive(names('airdrop-notice'), { failNodes: [NODES[0]] })
    expect(await currentAccounts(1000)).toEqual(['airdrop-notice'])
    expect(calls.map((c) => c.url)).toEqual(NODES)
  })

  it('reads Hive at most once per 10 minutes', async () => {
    const calls = fakeHive(names('hive.airdrop'))
    const t0 = Date.now()
    await refreshIfDue(t0)
    expect(refreshIfDue(t0 + constants.TTL_MS - 1)).toBeNull()
    await refreshIfDue(t0 + constants.TTL_MS + 1)
    expect(calls.length).toBe(2)
  })

  it('fails open: an empty list when Hive was never reached', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    fakeHive([], { failNodes: NODES })
    expect(await currentAccounts(1000)).toEqual([])
    expect(await handler.isFlagged('hive.airdrop')).toBe(false)
  })

  it('keeps the last good copy when a later refresh fails', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    fakeHive(names('hive.airdrop'))
    const t0 = Date.now()
    await refreshIfDue(t0)
    fakeHive([], { failNodes: NODES })
    await refreshIfDue(t0 + constants.TTL_MS + 1)
    expect(await handler.isFlagged('hive.airdrop', 0)).toBe(true)
  })

  it('does not wait past its budget for a slow node', async () => {
    setPost(() => new Promise(() => {})) // never answers
    const started = Date.now()
    expect(await handler.isFlagged('hive.airdrop', 50)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('never makes a request wait for a routine refresh once a list is loaded', async () => {
    fakeHive(names('hive.airdrop'))
    const t0 = Date.now()
    await refreshIfDue(t0 - constants.TTL_MS - 1) // loaded long ago: a refresh is now due
    setPost(() => new Promise(() => {})) // the refresh hangs
    const started = Date.now()
    expect(await handler.isFlagged('hive.airdrop', 5000)).toBe(true)
    expect(Date.now() - started).toBeLessThan(200)
  })

  it('isFlagged answers for listed accounts only', async () => {
    fakeHive(names('hive.airdrop'))
    expect(await handler.isFlagged('hive.airdrop')).toBe(true)
    expect(await handler.isFlagged('actifit')).toBe(false)
    expect(await handler.isFlagged(undefined)).toBe(false)
  })
})

describe('GET /api/phishing-accounts', () => {
  it('serves the names as JSON, cacheable for 5 minutes', async () => {
    fakeHive(names('hive.airdrop', 'hive.notice'))
    const res = fakeRes()
    await handler({ method: 'GET' }, res)
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toMatch(/application\/json/)
    expect(res.headers['cache-control']).toBe('public, max-age=300')
    expect(JSON.parse(res.body)).toEqual({ accounts: ['hive.airdrop', 'hive.notice'] })
    expect(res.body).not.toMatch(/script/) // descriptions are never passed on
  })

  it('answers 200 with an empty, uncached list when Hive is down', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {})
    fakeHive([], { failNodes: NODES })
    const res = fakeRes()
    await handler({ method: 'GET' }, res)
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ accounts: [] })
    expect(res.headers['cache-control']).toBe('no-store')
  })

  it('refuses other methods', async () => {
    const res = fakeRes()
    await handler({ method: 'POST' }, res)
    expect(res.statusCode).toBe(405)
  })
})

describe('server render hook', () => {
  it('publishes isFlagged for the post page on globalThis', () => {
    expect(globalThis.__actifitIsPhishingAccount).toBe(handler.isFlagged)
  })
})
