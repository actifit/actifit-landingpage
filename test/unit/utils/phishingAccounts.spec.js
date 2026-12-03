import { loadPhishingAccounts, isPhishingAccount, defangedText, resetPhishingAccounts } from '~/utils/phishingAccounts'
import { clearSharedFetchCache } from '~/utils/sharedFetch'

const respond = (json, ok = true) => { global.fetch = jest.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => json })) }

beforeEach(() => { process.env.actiAppUrl = 'https://api.test/'; clearSharedFetchCache(); resetPhishingAccounts() })
afterEach(() => { delete global.fetch })

describe('utils/phishingAccounts', () => {
  it('flags the accounts our server lists', async () => {
    respond({ accounts: ['hive.airdrop', 'karenb54'] })
    await loadPhishingAccounts()
    expect(global.fetch).toHaveBeenCalledWith('https://api.test/phishingAccounts')
    expect(isPhishingAccount('hive.airdrop')).toBe(true)
    expect(isPhishingAccount('actifit')).toBe(false)
    expect(isPhishingAccount(undefined)).toBe(false)
    expect(isPhishingAccount('constructor')).toBe(false)
  })

  it('ignores entries that are not names', async () => {
    respond({ accounts: ['ok.name', 7, null] })
    await loadPhishingAccounts()
    expect(isPhishingAccount('ok.name')).toBe(true)
    expect(isPhishingAccount('7')).toBe(false)
  })

  it('keeps the current list when loading fails (fail open, never throws)', async () => {
    respond({ accounts: ['hive.notice'] })
    await loadPhishingAccounts()
    clearSharedFetchCache()
    respond({}, false)
    await expect(loadPhishingAccounts()).resolves.toBeUndefined()
    expect(isPhishingAccount('hive.notice')).toBe(true)
  })

  it('after a failure, does not ask again for a minute', async () => {
    respond({}, false)
    await loadPhishingAccounts()
    await loadPhishingAccounts()
    await loadPhishingAccounts()
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('shares one request between many guards', async () => {
    respond({ accounts: ['hive.notice'] })
    await Promise.all([loadPhishingAccounts(), loadPhishingAccounts(), loadPhishingAccounts()])
    expect(global.fetch).toHaveBeenCalledTimes(1)
  })

  it('defangedText strips markup and breaks web addresses', () => {
    const out = defangedText('Claim <a href="https://evil.example/x">here</a> at https://hive-airdrop.example or www.evil.example <img src=x onerror=alert(1)>')
    expect(out).not.toMatch(/<|>/)
    expect(out).not.toMatch(/https?:\/\//i)
    expect(out).toContain('hxxps://hive-airdrop[.]example')
    expect(out).toContain('www[.]evil[.]example')
  })

  it('defangedText also breaks addresses glued to text and bare domains', () => {
    const out = defangedText('_https://phish.example/x_ or 1https://a.io or hive-claim.net/airdrop. Price 1.5 HIVE.')
    expect(out).not.toMatch(/https?:\/\//i)
    expect(out).toContain('phish[.]example')
    expect(out).toContain('hive-claim[.]net/airdrop')
    expect(out).toContain('Price 1.5 HIVE.')
  })
})

describe('utils/phishingAccounts without fetch', () => {
  it('never throws, even where fetch is missing', async () => {
    delete global.fetch
    resetPhishingAccounts()
    await expect(loadPhishingAccounts()).resolves.toBeUndefined()
  })
})
