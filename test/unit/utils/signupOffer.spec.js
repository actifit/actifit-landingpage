import { fetchSignupOffer } from '~/utils/signupOffer'

const reply = (body, ok = true) => { global.fetch = jest.fn(() => Promise.resolve({ ok, json: () => Promise.resolve(body) })) }
const NONE = { open: false, reason: 'unknown', code: '' }

describe('utils/signupOffer: free only when the server clearly says so', () => {
  const realFetch = global.fetch
  afterEach(() => { global.fetch = realFetch; jest.useRealTimers() })

  it('asks by page or by code and passes the answer on', async () => {
    reply({ open: true, reason: 'open', code: 'hs_page' })
    await expect(fetchSignupOffer({ page: 'def_hold_strong' })).resolves.toEqual({ open: true, reason: 'open', code: 'hs_page' })
    expect(global.fetch).toHaveBeenCalledWith(process.env.actiAppUrl + 'app/signupOffer?page=def_hold_strong')
    reply({ open: false, reason: 'daily_limit' })
    await expect(fetchSignupOffer({ code: 'a&b' })).resolves.toEqual({ open: false, reason: 'daily_limit', code: '' })
    expect(global.fetch.mock.calls[0][0]).toMatch(/\?code=a%26b$/)
  })

  it('an API without the route, a broken answer or a bad code is never free', async () => {
    reply({ open: true, code: 'x' }, false)
    await expect(fetchSignupOffer({ page: 'p' })).resolves.toEqual(NONE)
    for (const body of [null, {}, { open: 'yes', code: 'x' }, { open: true }, { open: true, code: '<x>' }]) {
      reply(body)
      expect((await fetchSignupOffer({ page: 'p' })).open).toBe(false)
    }
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')))
    await expect(fetchSignupOffer({ page: 'p' })).resolves.toEqual(NONE)
  })

  it('knows only the closed reasons it has a text for', async () => {
    for (const reason of ['paused', 'closed', 'daily_limit', 'network_limit']) {
      reply({ open: false, reason })
      expect((await fetchSignupOffer({ page: 'p' })).reason).toBe(reason)
    }
    // 'open' and 'checking' are page states, never a reason to be closed
    for (const reason of ['open', 'checking', 'constructor', 'new_reason', 5, undefined]) {
      reply({ open: false, reason })
      await expect(fetchSignupOffer({ page: 'p' })).resolves.toEqual(NONE)
    }
  })

  it('gives up on an answer that starts and never ends', async () => {
    jest.useFakeTimers()
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => new Promise(() => {}) }))
    const p = fetchSignupOffer({ page: 'p' })
    await Promise.resolve()
    jest.advanceTimersByTime(6000)
    await expect(p).resolves.toEqual(NONE)
  })

  it('gives up on an API that does not answer', async () => {
    jest.useFakeTimers()
    global.fetch = jest.fn(() => new Promise(() => {}))
    const p = fetchSignupOffer({ page: 'p' })
    jest.advanceTimersByTime(6000)
    await expect(p).resolves.toEqual(NONE)
  })
})
