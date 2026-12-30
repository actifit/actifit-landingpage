import DetailPage from '~/pages/arena/_id.vue'
import ListPage from '~/pages/arena/index.vue'
import { lastUsefulStart } from '~/utils/arenaRoutine'

// Trello #203: a scheduled routine challenge (routine_sessions, Mon/Wed/Fri) whose
// routine is served by the bot for ch.routine_id.
const C = DetailPage.computed
const M = DetailPage.methods
const t = (k, p) => k + (p ? JSON.stringify(p) : '')
const HOLD = {
  id: 'def_hold_strong', state: 'open', routine_id: 'hold_strong_v1', origin_tier: 'official', created_by: 'actifit',
  scoring: { metric: 'routine_sessions', rule: 'threshold', threshold: 10 },
  schedule: { days: ['mon', 'wed', 'fri'], sessions: 12 },
  rewards: { afit: 0, badges: ['hold_strong'] },
  window: { start: '2027-01-04T00:00:00.000Z', end: '2027-02-01T00:00:00.000Z' }
}
const SERVED = {
  id: 'hold_strong_v1', title: 'Hold Strong', minutes: 10, safety: 'Breathe.', default_level: 'standard',
  art: { base: 'https://actifit.io/img/arena/moves/', moves: {} },
  levels: {
    easy: { moves: [{ key: 'plank', name: 'Plank', dose: { type: 'hold', value: 20 }, cues: [] }] },
    standard: { moves: [{ key: 'plank', name: 'Plank', dose: { type: 'hold', value: 40 }, cues: [] }] }
  },
  i18n: {}
}

describe('pages/arena/_id: scheduled routine challenges (#203)', () => {
  it('check-ins open only on a session day inside the window', () => {
    const ctx = now => ({ ch: HOLD, now, joinable: true })
    expect(C.checkinOpen.call(ctx(Date.parse('2027-01-04T10:00:00Z')))).toBe(true) // Mon
    expect(C.checkinOpen.call(ctx(Date.parse('2027-01-05T10:00:00Z')))).toBe(false) // Tue
    expect(C.checkinOpen.call(ctx(Date.parse('2027-01-08T23:58:59Z')))).toBe(true) // Fri, 61 s before midnight
    // parity rule: the last 60 s of a session day are closed (could land in a rest-day block)
    expect(C.checkinOpen.call(ctx(Date.parse('2027-01-08T23:59:00Z')))).toBe(false)
    expect(C.checkinOpen.call(ctx(Date.parse('2027-01-08T23:59:59Z')))).toBe(false)
    expect(C.checkinOpen.call(ctx(Date.parse('2027-02-01T10:00:00Z')))).toBe(false) // after the end (a Mon)
    expect(C.windowOpen.call(ctx(Date.parse('2027-01-05T10:00:00Z')))).toBe(true)
  })

  it('the last-minute cutoff applies to scheduled session days only (daily routines have none)', () => {
    const at = (now, ch = HOLD) => ({ ch, now, joinable: true, windowOpen: C.windowOpen.call({ ch, now, joinable: true }) })
    const late = Date.parse('2027-01-04T23:59:30Z') // Mon
    expect(C.sessionClosing.call(at(late))).toBe(true)
    expect(C.sessionClosing.call(at(Date.parse('2027-01-04T23:58:00Z')))).toBe(false)
    expect(C.sessionClosing.call(at(Date.parse('2027-01-05T23:59:30Z')))).toBe(false) // Tue: rest day, not a session
    const daily = { ...HOLD, scoring: { metric: 'routine_completion' }, schedule: undefined, routine_id: undefined }
    expect(C.checkinOpen.call(at(late, daily))).toBe(true)
    expect(C.sessionClosing.call(at(late, daily))).toBe(false)
  })

  it('the failed-routine note retries the fetch', () => {
    const ctx = { routineFailed: true, loadRoutine: jest.fn() }
    M.retryRoutine.call(ctx)
    expect(ctx.routineFailed).toBe(false)
    expect(ctx.loadRoutine).toHaveBeenCalled()
  })

  it('cells, session number, streak and next session on a rest day', () => {
    const clockMs = Date.parse('2027-01-12T12:00:00Z') // Tue
    const ctx = { ch: HOLD, clockMs, sessionLabel: M.sessionLabel, $i18n: { locale: 'en' }, myCompletedDays: ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11'] }
    ctx.windowCells = C.windowCells.call(ctx)
    expect(ctx.windowCells).toHaveLength(12)
    expect(C.todayIndex.call(ctx)).toBe(4) // Mon 11 was session 4
    expect(C.myStreak.call(ctx)).toBe(4)
    ctx.myCells = C.myCells.call(ctx)
    expect(C.myDaysLeft.call(ctx)).toBe(8)
    expect(C.nextSessionLabel.call(ctx)).toMatch(/13/)
    const last = { ...ctx, clockMs: Date.parse('2027-01-29T12:00:00Z') }
    last.windowCells = C.windowCells.call(last)
    expect(C.nextSessionLabel.call(last)).toBe('')
  })

  it('before joining: the last day to start for the badge, and the local closing time', () => {
    const notes = (now, over) => C.joinNotes.call({ ch: HOLD, now: now && Date.parse(now), isScheduled: true, joined: false, joinable: true, resetTime: '19:00', sessionLabel: M.sessionLabel, $i18n: { locale: 'en' }, $t: t, ...over })
    // 12 sessions, 10 needed: the third one, Friday 8 January
    const before = notes('2027-01-01T10:00:00Z')
    expect(before[0]).toMatch(/^Arena_Start_By.*Fri.*8/)
    expect(before[1]).toContain('19:00 (00:00 UTC)')
    expect(notes('2027-01-08T23:58:00Z')[0]).toMatch(/^Arena_Start_By/)
    // check-ins close exactly 60 s before midnight, and so does the last useful start
    expect(notes('2027-01-08T23:58:59.999Z')[0]).toMatch(/^Arena_Start_By/)
    expect(notes('2027-01-08T23:59:00.000Z')[0]).toBe('Arena_Start_Too_Late')
    // the viewer's time zone is only known in the browser
    expect(notes(null)).toHaveLength(1)
    expect(notes('2027-01-01T10:00:00Z', { joined: true })).toEqual([])
    expect(notes('2027-01-01T10:00:00Z', { joinable: false })).toEqual([])
    expect(notes('2027-01-01T10:00:00Z', { isScheduled: false })).toEqual([])
    expect(lastUsefulStart({ ...HOLD, scoring: { metric: 'routine_sessions' } }, 0)).toBe(null)
    expect(lastUsefulStart({ ...HOLD, scoring: { ...HOLD.scoring, threshold: 13 } }, 0)).toBe(null)
  })

  it('the end date is the last day of the challenge, on the page and on its card', () => {
    const ctx = { ch: HOLD, $i18n: { locale: 'en' } }
    expect([C.starts.call(ctx), C.ends.call(ctx)]).toEqual(['Jan 4, 2027', 'Jan 31, 2027'])
    expect(ListPage.methods.ends.call(ctx, HOLD)).toBe('Jan 31, 2027')
  })

  it('our own test accounts are not in the standings, except for themselves', () => {
    const rows = me => C.routineRows.call({ isRoutine: true, ch: HOLD, clockMs: Date.parse('2027-01-12T12:00:00Z'), myUsername: me, checkin: null,
      participants: [{ entity: 'alice', state: 'enrolled' }, { entity: 'tester', state: 'enrolled', internal: true }] }).map(r => r.entity)
    expect(rows(null)).toEqual(['alice'])
    expect(rows('alice')).toEqual(['alice'])
    expect(rows('tester')).toEqual(['alice', 'tester'])
  })

  it('prize and join copy talk about sessions', () => {
    const ctx = { ch: HOLD, $t: t, isScheduled: true, offeredBadges: ['hold_strong'], badgeLabel: M.badgeLabel, windowCells: new Array(12) }
    expect(C.routinePrizeText.call(ctx)).toBe('Arena_Sessions_Prize{"badge":"Hold Strong","threshold":10,"days":12}')
    const days = C.scheduleDaysLabel.call({ schedule: HOLD.schedule, $i18n: { locale: 'en' } })
    expect(days.split(', ')).toHaveLength(3)
  })

  it('badge labels capitalise every word', () => {
    expect(M.badgeLabel('daily_hops')).toBe('Daily Hops')
    expect(M.badgeLabel('hold_strong')).toBe('Hold Strong')
    expect(M.badgeLabel('mobility_14d')).toBe('Mobility 14')
    expect(M.badgeLabel('')).toBe('')
  })

  it('Daily Hops (all seven days): join copy says every day; Mon/Wed/Fri keeps the weekday list', () => {
    const every = { schedule: { days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], sessions: 28 } }
    expect(C.everyDaySchedule.call(every)).toBe(true)
    expect(C.everyDaySchedule.call({ schedule: HOLD.schedule })).toBe(false)
    expect(C.everyDaySchedule.call({ schedule: null })).toBe(false)
    expect(C.everyDaySchedule.call({ schedule: { days: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] } })).toBe(false)
  })

  it('routine comes from the served payload at the chosen level; none until it loads', () => {
    const base = { ch: HOLD, $i18n: { locale: 'en' }, routineLevel: null }
    expect(C.routine.call({ ...base, servedRoutine: null })).toBeNull()
    expect(C.routine.call({ ...base, servedRoutine: SERVED }).moves[0].dose.value).toBe(40)
    expect(C.routine.call({ ...base, servedRoutine: SERVED, routineLevel: 'easy' }).moves[0].dose.value).toBe(20)
  })

  it('review: the guided routine cannot open before the served routine has loaded', () => {
    const ctx = { routine: null, playerOpen: false, playerStart: 0 }
    M.openPlayer.call(ctx, 2)
    expect(ctx.playerOpen).toBe(false)
    M.openPlayer.call({ ...ctx, routine: {} }, 2)
  })

  describe('loadRoutine / setLevel', () => {
    const realFetch = global.fetch
    afterEach(() => { global.fetch = realFetch; localStorage.clear() })

    it('fetches /arena/routines/:id, restores the remembered level, ignores a late answer', async () => {
      localStorage.setItem('arena_level_hold_strong_v1', 'easy')
      global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(SERVED) })
      const ctx = { ch: HOLD, servedRoutine: null, routineFailed: false, routineLevel: null }
      await M.loadRoutine.call(ctx)
      expect(global.fetch.mock.calls[0][0]).toMatch(/arena\/routines\/hold_strong_v1$/)
      expect(ctx.servedRoutine).toBe(SERVED)
      expect(ctx.routineLevel).toBe('easy')

      let resolve
      global.fetch = jest.fn(() => new Promise(r => { resolve = r }))
      const moved = { ch: HOLD, servedRoutine: null, routineFailed: false, routineLevel: null }
      const p = M.loadRoutine.call(moved)
      moved.ch = { ...HOLD, routine_id: 'other_v1' }
      resolve({ ok: true, json: () => Promise.resolve(SERVED) })
      await p
      expect(moved.servedRoutine).toBeNull()
    })

    it('a failed fetch shows the unavailable note; no routine_id means no fetch', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 })
      const ctx = { ch: HOLD, servedRoutine: null, routineFailed: false, routineLevel: null }
      await M.loadRoutine.call(ctx)
      expect(ctx.routineFailed).toBe(true)
      global.fetch = jest.fn()
      await M.loadRoutine.call({ ch: { ...HOLD, routine_id: undefined } })
      expect(global.fetch).not.toHaveBeenCalled()
    })

    it('setLevel remembers the choice per routine', () => {
      const ctx = { ch: HOLD, routineLevel: null }
      M.setLevel.call(ctx, 'easy')
      expect(ctx.routineLevel).toBe('easy')
      expect(localStorage.getItem('arena_level_hold_strong_v1')).toBe('easy')
    })
  })
})
