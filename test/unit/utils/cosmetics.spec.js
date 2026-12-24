import { fetchActiveCosmetics, hasActiveFrame, clearCosmeticsCache, SNOW_GLOBE_ID } from '~/utils/cosmetics'

const BASE = 'https://api.example/'
const future = () => new Date(Date.now() + 86400000).toISOString()
const past = () => new Date(Date.now() - 1000).toISOString()
const ok = (body) => jest.fn(async () => ({ ok: true, json: async () => body }))

beforeEach(() => clearCosmeticsCache())

describe('utils/cosmetics fetchActiveCosmetics', () => {
  it('returns the array the API answers, from /activeCosmetics/<user>', async () => {
    const list = [{ id: 'snow_globe', kind: 'frame', until: future() }]
    const fetchImpl = ok(list)
    await expect(fetchActiveCosmetics('Alice', { baseUrl: BASE, fetchImpl })).resolves.toEqual(list)
    expect(fetchImpl).toHaveBeenCalledWith(BASE + 'activeCosmetics/alice')
  })
  it('treats a non-array body as none', async () => {
    await expect(fetchActiveCosmetics('a', { baseUrl: BASE, fetchImpl: ok({ error: 'x' }) })).resolves.toEqual([])
    await expect(fetchActiveCosmetics('b', { baseUrl: BASE, fetchImpl: ok(null) })).resolves.toEqual([])
  })
  it('treats a network error, a non-2xx answer and a bad JSON body as none', async () => {
    const boom = jest.fn(async () => { throw new Error('offline') })
    await expect(fetchActiveCosmetics('a', { baseUrl: BASE, fetchImpl: boom })).resolves.toEqual([])
    const http500 = jest.fn(async () => ({ ok: false, status: 500, json: async () => [] }))
    await expect(fetchActiveCosmetics('b', { baseUrl: BASE, fetchImpl: http500 })).resolves.toEqual([])
    const badJson = jest.fn(async () => ({ ok: true, json: async () => { throw new SyntaxError('x') } }))
    await expect(fetchActiveCosmetics('c', { baseUrl: BASE, fetchImpl: badJson })).resolves.toEqual([])
    const throwsSync = jest.fn(() => { throw new Error('sync') })
    await expect(fetchActiveCosmetics('d', { baseUrl: BASE, fetchImpl: throwsSync })).resolves.toEqual([])
  })
  it('asks once per user per page load, also for failures and other spellings', async () => {
    const fetchImpl = ok([])
    await Promise.all([
      fetchActiveCosmetics('bob', { baseUrl: BASE, fetchImpl }),
      fetchActiveCosmetics('Bob', { baseUrl: BASE, fetchImpl }),
      fetchActiveCosmetics('@bob', { baseUrl: BASE, fetchImpl })
    ])
    await fetchActiveCosmetics('bob', { baseUrl: BASE, fetchImpl })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const boom = jest.fn(async () => { throw new Error('offline') })
    await fetchActiveCosmetics('carol', { baseUrl: BASE, fetchImpl: boom })
    await fetchActiveCosmetics('carol', { baseUrl: BASE, fetchImpl: boom })
    expect(boom).toHaveBeenCalledTimes(1)
  })
  it('asks nothing for an empty or missing name, and encodes the name', async () => {
    const fetchImpl = ok([])
    await expect(fetchActiveCosmetics('', { baseUrl: BASE, fetchImpl })).resolves.toEqual([])
    await expect(fetchActiveCosmetics(undefined, { baseUrl: BASE, fetchImpl })).resolves.toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
    await fetchActiveCosmetics('a/b?c', { baseUrl: BASE, fetchImpl })
    expect(fetchImpl).toHaveBeenCalledWith(BASE + 'activeCosmetics/a%2Fb%3Fc')
  })
})

describe('utils/cosmetics hasActiveFrame', () => {
  it('is true only for an unexpired snow_globe frame', () => {
    expect(SNOW_GLOBE_ID).toBe('snow_globe')
    expect(hasActiveFrame([{ id: 'snow_globe', kind: 'frame', until: future() }])).toBe(true)
    expect(hasActiveFrame([{ id: 'snow_globe', kind: 'frame', until: past() }])).toBe(false)
    expect(hasActiveFrame([{ id: 'snow_globe', kind: 'frame' }])).toBe(false)
    expect(hasActiveFrame([{ id: 'snow_globe', kind: 'frame', until: 'not a date' }])).toBe(false)
    expect(hasActiveFrame([{ id: 'snow_globe', kind: 'badge', until: future() }])).toBe(false)
    expect(hasActiveFrame([{ id: 'reindeer', kind: 'frame', until: future() }])).toBe(false)
    expect(hasActiveFrame([null, 'x', { id: 'snow_globe', kind: 'frame', until: future() }])).toBe(true)
  })
  it('is false for anything that is not an array', () => {
    expect(hasActiveFrame(null)).toBe(false)
    expect(hasActiveFrame({ id: 'snow_globe', kind: 'frame', until: future() })).toBe(false)
    expect(hasActiveFrame('snow_globe')).toBe(false)
  })
  it('uses the given clock', () => {
    const list = [{ id: 'snow_globe', kind: 'frame', until: '2026-12-31T00:00:00Z' }]
    expect(hasActiveFrame(list, 'snow_globe', Date.parse('2026-12-30T00:00:00Z'))).toBe(true)
    expect(hasActiveFrame(list, 'snow_globe', Date.parse('2026-12-31T00:00:00Z'))).toBe(false)
  })
})
