// A bare recurring-series link (/arena/def_mobility_14d) must open the series'
// current round, not its first record; an over round points at the current one.
import DetailPage from '~/pages/arena/_id.vue'
import { currentRound, seriesIdOf, isRoundOver, displayState, countdownFor } from '~/utils/arenaCatalog'

const D = 24 * 3600000
const NOW = Date.parse('2026-12-10T12:00:00Z')
const round = (id, state, startDays, endDays, parent) => ({
  id, state, parent_id: parent,
  window: { start: new Date(NOW + startDays * D).toISOString(), end: new Date(NOW + endDays * D).toISOString() }
})
// the live data that produced the bug report (10 Dec)
const r1 = { ...round('def_mobility_14d', 'cancelled', -9, 5), recurrence: 'Seasonal' }
const r2 = round('def_mobility_14d@2026-12-07', 'open', -3, 11, 'def_mobility_14d')
const r3 = round('def_mobility_14d@2026-12-21', 'open', 11, 25, 'def_mobility_14d')

describe('currentRound', () => {
  it('picks the round running now over a cancelled first record', () => {
    expect(currentRound([r1, r2], NOW).id).toBe(r2.id)
  })
  it('picks the running round even when a later one is already scheduled', () => {
    expect(currentRound([r1, r3, r2], NOW).id).toBe(r2.id)
  })
  it('falls back to the next round to start when none is running', () => {
    const done = { ...r2, state: 'settled' }
    expect(currentRound([r1, done, r3], NOW).id).toBe(r3.id)
  })
  it('never offers a cancelled round while a settled one exists', () => {
    const cancelledNext = { ...r3, state: 'cancelled' }
    const s2 = { ...r2, state: 'settled' }
    expect(currentRound([r1, cancelledNext, s2], NOW).id).toBe(s2.id)
    expect(currentRound([r1, cancelledNext], NOW).id).toBe(cancelledNext.id) // all cancelled: latest
  })
  it('a round with no window is never treated as running', () => {
    const noWindow = { id: 'x@bad', state: 'open', parent_id: 'x' }
    expect(currentRound([noWindow, r2], NOW).id).toBe(r2.id)
  })
  it('falls back to the most recent round when all are over', () => {
    const s2 = { ...r2, state: 'settled' }
    expect(currentRound([r1, s2], NOW + 30 * D).id).toBe(s2.id)
  })
  it('returns null for no rounds', () => {
    expect(currentRound([], NOW)).toBeNull()
    expect(currentRound(undefined, NOW)).toBeNull()
  })
  it('a series with no rounds yet resolves to itself', () => {
    const hold = round('def_hold_strong', 'open', 25, 55)
    expect(currentRound([hold], NOW).id).toBe('def_hold_strong')
  })
})

describe('seriesIdOf / isRoundOver', () => {
  it('series id comes from parent_id, or the id without @date', () => {
    expect(seriesIdOf(r2)).toBe('def_mobility_14d')
    expect(seriesIdOf(r1)).toBe('def_mobility_14d')
    expect(seriesIdOf({ id: 'def_daily_focus@2026-12-10' })).toBe('def_daily_focus')
  })
  it('cancelled, settled or past-end rounds are over', () => {
    expect(isRoundOver(r1, NOW)).toBe(true)
    expect(isRoundOver(r2, NOW)).toBe(false)
    expect(isRoundOver(r2, NOW + 12 * D)).toBe(true)
  })
})

describe('cancelled rounds show no live clock', () => {
  it('displayState says cancelled and countdownFor is null inside the window', () => {
    expect(displayState(r1, NOW)).toBe('cancelled')
    expect(countdownFor(r1, NOW)).toBeNull()
    expect(displayState({ ...r3, state: 'cancelled' }, NOW)).toBe('cancelled') // not "upcoming"
  })
})

describe('asyncData series resolution', () => {
  const makeStore = (challenge, rounds) => ({
    commit: jest.fn(),
    dispatch: jest.fn((action) => {
      if (action === 'fetchArenaChallenge') return Promise.resolve({ challenge, participants: [] })
      if (action === 'fetchArenaSeriesRounds') return Promise.resolve(rounds)
      return Promise.resolve(null)
    })
  })

  beforeAll(() => { jest.useFakeTimers('modern'); jest.setSystemTime(NOW) })
  afterAll(() => { jest.useRealTimers() })

  it('redirects a bare series link to the current round, keeping the query', async () => {
    const store = makeStore(r1, [r1, r2])
    const redirect = jest.fn()
    const result = await DetailPage.asyncData({ store, params: { id: 'def_mobility_14d' }, redirect, route: { query: { utm_source: 'meta' } } })
    expect(store.dispatch).toHaveBeenCalledWith('fetchArenaSeriesRounds', 'def_mobility_14d')
    expect(redirect).toHaveBeenCalledWith(302, '/arena/def_mobility_14d@2026-12-07', { utm_source: 'meta' })
    expect(result).toEqual({ notFound: false, currentRoundId: null })
    expect(store.dispatch).not.toHaveBeenCalledWith('fetchArenaStandings', expect.anything())
  })

  it('does not redirect when the series record is itself current', async () => {
    const hold = { ...round('def_hold_strong', 'open', 25, 55), recurrence: 'Series' }
    const store = makeStore(hold, [hold])
    const redirect = jest.fn()
    const result = await DetailPage.asyncData({ store, params: { id: 'def_hold_strong' }, redirect, route: { query: {} } })
    expect(redirect).not.toHaveBeenCalled()
    expect(result).toEqual({ notFound: false, currentRoundId: null })
  })

  it('a dated cancelled round stays put but links to the current round', async () => {
    const store = makeStore({ ...r3, state: 'cancelled', window: r1.window }, [r1, r2])
    const redirect = jest.fn()
    const result = await DetailPage.asyncData({ store, params: { id: 'def_mobility_14d@2026-12-21' }, redirect, route: { query: {} } })
    expect(redirect).not.toHaveBeenCalled()
    expect(result.currentRoundId).toBe(r2.id)
  })

  it('a one-off challenge (no recurrence, no parent) never looks up a series', async () => {
    const oneOff = round('ch_tom45p_x', 'settled', -30, -20)
    const store = makeStore(oneOff, [])
    const redirect = jest.fn()
    await DetailPage.asyncData({ store, params: { id: 'ch_tom45p_x' }, redirect, route: { query: {} } })
    expect(store.dispatch).not.toHaveBeenCalledWith('fetchArenaSeriesRounds', expect.anything())
    expect(redirect).not.toHaveBeenCalled()
  })

  it('a dated open round past its end links to the current round', async () => {
    const ended = round('def_mobility_14d@2026-11-23', 'open', -17, -3, 'def_mobility_14d')
    const store = makeStore(ended, [r1, ended, r2])
    const result = await DetailPage.asyncData({ store, params: { id: ended.id }, redirect: jest.fn(), route: { query: {} } })
    expect(result.currentRoundId).toBe(r2.id)
  })

  it('a dated running round never looks up the series', async () => {
    const store = makeStore(r2, [r1, r2])
    await DetailPage.asyncData({ store, params: { id: r2.id }, redirect: jest.fn(), route: { query: {} } })
    expect(store.dispatch).not.toHaveBeenCalledWith('fetchArenaSeriesRounds', expect.anything())
  })

  it('shows the requested record when the series lookup finds nothing', async () => {
    const store = makeStore(r1, [])
    const redirect = jest.fn()
    const result = await DetailPage.asyncData({ store, params: { id: 'def_mobility_14d' }, redirect, route: { query: {} } })
    expect(redirect).not.toHaveBeenCalled()
    expect(result).toEqual({ notFound: false, currentRoundId: null })
  })
})

describe('fetchArenaSeriesRounds', () => {
  const actions = require('~/store/actions').default
  const rows = [{ id: 's' }, { id: 's@2026-12-07', parent_id: 's' }, { id: 'other' }, { id: 'other@1', parent_id: 'other' }]
  afterEach(() => { delete global.fetch })
  it('keeps the series record and its rounds only', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve(rows) }))
    expect((await actions.fetchArenaSeriesRounds({}, 's')).map(c => c.id)).toEqual(['s', 's@2026-12-07'])
  })
  it('resolves [] on a non-ok, non-array or failed response', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve(rows) }))
    expect(await actions.fetchArenaSeriesRounds({}, 's')).toEqual([])
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ error: 'x' }) }))
    expect(await actions.fetchArenaSeriesRounds({}, 's')).toEqual([])
    global.fetch = jest.fn(() => Promise.reject(new Error('down')))
    expect(await actions.fetchArenaSeriesRounds({}, 's')).toEqual([])
  })
})
