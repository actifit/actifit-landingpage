/**
 * The website server's copy of the phishing list (for the server render of post pages), read
 * from the Actifit API's /phishingAccounts at most every 10 minutes. It fails open: when the
 * API cannot be reached, the last good copy (or nothing) is flagged, never an error.
 */
const mod = require('../../../server/phishingAccounts')

const { refreshIfDue, listUrl, reset, setGet, constants } = mod._test
const { isFlagged } = mod

function fakeApi (accounts, { fail = false } = {}) {
  const calls = []
  setGet(async (url) => {
    calls.push(url)
    if (fail) throw new Error('down')
    return { data: { accounts } }
  })
  return calls
}

const quiet = () => jest.spyOn(console, 'log').mockImplementation(() => {})

beforeEach(() => reset())
afterEach(() => { jest.restoreAllMocks(); delete process.env.ACTI_API_URL })

describe('server copy of the phishing list', () => {
  it('reads the Actifit API, the one source for the website and the apps', async () => {
    const calls = fakeApi(['hive.airdrop'])
    expect(await isFlagged('hive.airdrop')).toBe(true)
    expect(calls).toEqual(['https://api.actifit.io/phishingAccounts'])
  })

  it('follows ACTI_API_URL, with or without a trailing slash', () => {
    process.env.ACTI_API_URL = 'https://api2.actifit.io'
    expect(listUrl()).toBe('https://api2.actifit.io/phishingAccounts')
    process.env.ACTI_API_URL = 'http://localhost:3120/'
    expect(listUrl()).toBe('http://localhost:3120/phishingAccounts')
  })

  it('keeps only valid account names', async () => {
    fakeApi(['hive.notice', 'Bad<Name>', 'a', null, 42, 'x'.repeat(17), 'karenb54'])
    expect(await isFlagged('hive.notice')).toBe(true)
    expect(await isFlagged('karenb54')).toBe(true)
    expect(await isFlagged('Bad<Name>')).toBe(false)
  })

  it('reads the API at most once per 10 minutes', async () => {
    const calls = fakeApi(['hive.airdrop'])
    const t0 = Date.now()
    await refreshIfDue(t0)
    expect(refreshIfDue(t0 + constants.TTL_MS - 1)).toBeNull()
    await refreshIfDue(t0 + constants.TTL_MS + 1)
    expect(calls.length).toBe(2)
  })

  it('fails open: nothing flagged when the API was never reached', async () => {
    quiet()
    fakeApi([], { fail: true })
    expect(await isFlagged('hive.airdrop')).toBe(false)
  })

  it('fails open on an answer without a list', async () => {
    quiet()
    setGet(async () => ({ data: '<html>Post not found</html>' }))
    expect(await isFlagged('hive.airdrop')).toBe(false)
  })

  it('keeps the last good copy when a later refresh fails', async () => {
    quiet()
    fakeApi(['hive.airdrop'])
    const t0 = Date.now()
    await refreshIfDue(t0)
    fakeApi([], { fail: true })
    await refreshIfDue(t0 + constants.TTL_MS + 1)
    expect(await isFlagged('hive.airdrop', 0)).toBe(true)
  })

  it('does not wait past its budget for a slow API', async () => {
    setGet(() => new Promise(() => {})) // never answers
    const started = Date.now()
    expect(await isFlagged('hive.airdrop', 50)).toBe(false)
    expect(Date.now() - started).toBeLessThan(1000)
  })

  it('never makes a page wait for a routine refresh once a list is loaded', async () => {
    fakeApi(['hive.airdrop'])
    await refreshIfDue(Date.now() - constants.TTL_MS - 1) // loaded long ago: a refresh is now due
    setGet(() => new Promise(() => {})) // the refresh hangs
    const started = Date.now()
    expect(await isFlagged('hive.airdrop', 5000)).toBe(true)
    expect(Date.now() - started).toBeLessThan(200)
  })
})

describe('server render hook', () => {
  it('publishes isFlagged for the post page on globalThis', () => {
    expect(globalThis.__actifitIsPhishingAccount).toBe(isFlagged)
  })

  it('is loaded by nuxt.config.js, and no longer served as a website route', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../../../nuxt.config.js'), 'utf8')
    expect(src).toMatch(/require\('\.\/server\/phishingAccounts'\)/)
    expect(src).not.toMatch(/api\/phishing-accounts/)
  })
})
