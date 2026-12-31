import DetailPage from '~/pages/arena/_id.vue'

describe('pages/arena/_id (detail)', () => {
  const challenge = { id: 'def_weekly_step_league', type: 'league_fixture', origin_tier: 'official', created_by: 'actifit', state: 'open', title: 'Weekly Step League', scoring: { metric: 'activity_count' }, window: { start: '2026-08-27T00:00:00Z', end: '2026-09-03T00:00:00Z' } }

  describe('computed', () => {
    // `ch` is itself a computed; when unit-calling other computeds that read
    // `this.ch` we supply it directly (Vue would resolve it in a real instance).
    const ctx = (overrides = {}) => ({ arenaChallenge: { challenge }, arenaStandings: null, ch: challenge, ...overrides })

    it('ch pulls the challenge out of the wrapper', () => {
      expect(DetailPage.computed.ch.call(ctx())).toBe(challenge)
    })
    it('rows returns [] when no standings, the rows array otherwise', () => {
      expect(DetailPage.computed.rows.call(ctx())).toEqual([])
      const rows = [{ entity: 'alice', rank: 1, score: 50 }]
      expect(DetailPage.computed.rows.call(ctx({ arenaStandings: { rows } }))).toBe(rows)
    })
    it('derives duration, start/end and scoredBy from the challenge', () => {
      const c = ctx()
      expect(DetailPage.computed.duration.call(c)).toBe('7 days')
      expect(DetailPage.computed.starts.call(c)).not.toBe('')
      expect(DetailPage.computed.ends.call(c)).not.toBe('')
      expect(DetailPage.computed.scoredBy.call({ ...c, $t: k => k })).toBe('Arena_Metric_Activity')
      expect(DetailPage.computed.scoredBy.call({ ch: { scoring: { metric: 'floors_climbed' } }, $t: k => k })).toBe('floors climbed')
    })
    it('cat exposes catalog copy for the challenge', () => {
      const c = ctx()
      // `cat` reads `this.ch`, so provide it
      const withCh = { ...c, ch: challenge }
      expect(DetailPage.computed.cat.call(withCh).recurrence).toBe('Weekly')
    })
  })

  describe('Arena Spotlight', () => {
    const settled = { ...challenge, id: 'def_weekly_step_league@2026-12-02', state: 'settled' }
    const doc = { round_id: settled.id, state: 'voting', winner_rule: { winners: 2 }, order: ['alice', 'bob', 'carol'], winners: [], skipped: [] }
    const spotCtx = (over = {}) => {
      const c = { isLoggedIn: true, ch: settled, myUsername: 'alice', spotlight: null, spotlightRun: 0, $route: { query: {} }, $refs: {}, $nextTick: (f) => f(), ...over }
      Object.defineProperty(c, 'showSpotlight', { get: () => DetailPage.computed.showSpotlight.call(c) })
      Object.defineProperty(c, 'spotlightHint', { get: () => DetailPage.computed.spotlightHint.call(c) })
      return c
    }
    afterEach(() => { delete global.fetch })

    it('loads the draw for a settled round and shows the composer to a pending winner', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(doc) })
      const c = spotCtx()
      await DetailPage.methods.loadSpotlight.call(c)
      expect(global.fetch.mock.calls[0][0]).toMatch(/arena\/spotlight\/def_weekly_step_league%40/)
      expect(c.spotlight).toEqual(doc)
      expect(c.showSpotlight).toBe(true)
      expect(spotCtx({ spotlight: doc, myUsername: 'carol' }).showSpotlight).toBe(false)
    })

    it('fetches nothing when logged out or the round is not settled; 404 shows nothing', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: false, json: () => Promise.resolve({ error: 'not found' }) })
      await DetailPage.methods.loadSpotlight.call(spotCtx({ isLoggedIn: false }))
      await DetailPage.methods.loadSpotlight.call(spotCtx({ ch: { ...settled, state: 'active' } }))
      expect(global.fetch).not.toHaveBeenCalled()
      const c = spotCtx()
      await DetailPage.methods.loadSpotlight.call(c)
      expect(c.spotlight).toBe(null)
      expect(c.showSpotlight).toBe(false)
    })

    it('drops a response for another round or a stale request', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve({ ...doc, round_id: 'other@1' }) })
      const c = spotCtx()
      await DetailPage.methods.loadSpotlight.call(c)
      expect(c.spotlight).toBe(null)
      let release
      global.fetch = jest.fn(() => new Promise((resolve) => { release = () => resolve({ ok: true, json: () => Promise.resolve(doc) }) }))
      const p = DetailPage.methods.loadSpotlight.call(c)
      c.spotlightRun++ // navigated away
      release()
      await p
      expect(c.spotlight).toBe(null)
    })

    it('?spotlight=1 scrolls to the composer', async () => {
      global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(doc) })
      const scrollIntoView = jest.fn()
      const c = spotCtx({ $route: { query: { spotlight: '1' } }, $refs: { spotlight: { scrollIntoView } } })
      await DetailPage.methods.loadSpotlight.call(c)
      expect(scrollIntoView).toHaveBeenCalled()
    })
  })

  describe('asyncData (server-side fetch)', () => {
    const makeStore = (dispatch) => ({ dispatch, commit: jest.fn() })
    const params = { id: 'def_weekly_step_league' }

    it('resets standings, fetches the challenge then the standings, notFound=false', async () => {
      const dispatch = jest.fn(() => Promise.resolve())
      const store = makeStore(dispatch)
      const result = await DetailPage.asyncData({ store, params })
      expect(store.commit).toHaveBeenCalledWith('setArenaStandings', null) // reset first — no stale-board leak
      expect(dispatch).toHaveBeenNthCalledWith(1, 'fetchArenaChallenge', params.id)
      expect(dispatch).toHaveBeenNthCalledWith(2, 'fetchArenaStandings', params.id)
      expect(result).toEqual({ notFound: false, currentRoundId: null })
    })

    it('sets notFound and never fetches standings when the challenge fetch fails', async () => {
      const dispatch = jest.fn((action) => action === 'fetchArenaChallenge' ? Promise.reject(new Error('404')) : Promise.resolve())
      const store = makeStore(dispatch)
      const result = await DetailPage.asyncData({ store, params })
      expect(result).toEqual({ notFound: true, currentRoundId: null })
      expect(store.commit).toHaveBeenCalledWith('setArenaChallenge', null)
      expect(dispatch).toHaveBeenCalledTimes(1)
    })

    it('tolerates a standings failure and clears standings (challenge still renders)', async () => {
      const dispatch = jest.fn((action) => action === 'fetchArenaStandings' ? Promise.reject(new Error('boom')) : Promise.resolve())
      const store = makeStore(dispatch)
      const result = await DetailPage.asyncData({ store, params })
      expect(result).toEqual({ notFound: false, currentRoundId: null })
      // committed null once at the start and again in the catch
      expect(store.commit.mock.calls.filter(c => c[0] === 'setArenaStandings' && c[1] === null).length).toBe(2)
    })
  })

  describe('participation (#181)', () => {
    const loggedIn = { account: { name: 'alice' } }

    it('isLoggedIn / myUsername reflect the steemconnect user', () => {
      expect(DetailPage.computed.isLoggedIn.call({ user: loggedIn })).toBe(true)
      expect(DetailPage.computed.isLoggedIn.call({ user: null })).toBe(false)
      expect(DetailPage.computed.myUsername.call({ user: loggedIn, isLoggedIn: true })).toBe('alice')
    })

    it('serverJoined is true only for a non-left participant row of mine', () => {
      const base = { myUsername: 'alice' }
      expect(DetailPage.computed.serverJoined.call({ ...base, participants: [{ entity: 'alice', state: 'enrolled' }] })).toBe(true)
      expect(DetailPage.computed.serverJoined.call({ ...base, participants: [{ entity: 'alice', state: 'left' }] })).toBe(false)
      expect(DetailPage.computed.serverJoined.call({ ...base, participants: [{ entity: 'bob', state: 'enrolled' }] })).toBe(false)
    })

    it('joined prefers the optimistic localJoined override', () => {
      expect(DetailPage.computed.joined.call({ localJoined: null, serverJoined: true })).toBe(true)
      expect(DetailPage.computed.joined.call({ localJoined: false, serverJoined: true })).toBe(false)
      expect(DetailPage.computed.joined.call({ localJoined: true, serverJoined: false })).toBe(true)
    })

    it('joinable only for open/active challenges', () => {
      expect(DetailPage.computed.joinable.call({ ch: { state: 'open' } })).toBe(true)
      expect(DetailPage.computed.joinable.call({ ch: { state: 'active' } })).toBe(true)
      expect(DetailPage.computed.joinable.call({ ch: { state: 'settled' } })).toBe(false)
    })

    it('loadAfitBalance reads the off-chain AFIT balance (not the retired Merit ledger)', async () => {
      const ctx = {
        myUsername: 'alice',
        afitBalance: null,
        $store: { dispatch: jest.fn().mockResolvedValue(240) }
      }
      await DetailPage.methods.loadAfitBalance.call(ctx)
      expect(ctx.$store.dispatch).toHaveBeenCalledWith('fetchUserTokensReturn', 'alice')
      expect(ctx.afitBalance).toBe(240)
    })

    it('loadAfitBalance leaves the balance null on failure so the pill hides instead of showing 0', async () => {
      const ctx = {
        myUsername: 'alice',
        afitBalance: null,
        $store: { dispatch: jest.fn().mockRejectedValue(new Error('offline')) }
      }
      await DetailPage.methods.loadAfitBalance.call(ctx)
      expect(ctx.afitBalance).toBeNull()
      // a non-numeric payload is treated the same way
      const ctx2 = { myUsername: 'alice', afitBalance: null, $store: { dispatch: jest.fn().mockResolvedValue(undefined) } }
      await DetailPage.methods.loadAfitBalance.call(ctx2)
      expect(ctx2.afitBalance).toBeNull()
    })

    it('arenaOp builds a signed actifit_arena custom_json for the challenge', () => {
      const op = DetailPage.methods.arenaOp.call({ myUsername: 'alice', ch: challenge }, 'join')
      expect(op.id).toBe('actifit_arena')
      expect(op.required_posting_auths).toEqual(['alice'])
      expect(op.required_auths).toEqual([])
      expect(JSON.parse(op.json)).toEqual({ op: 'join', v: 1, challenge_id: 'def_weekly_step_league' })
    })

    it('joinChallenge broadcasts and optimistically marks joined on success', async () => {
      const $processTrxFunc = jest.fn().mockResolvedValue({ success: true })
      const ctx = { isLoggedIn: true, acting: false, ch: challenge, myUsername: 'alice', localJoined: null, actionMsg: '', $t: (k) => k, $processTrxFunc }
      ctx.arenaOp = DetailPage.methods.arenaOp.bind(ctx)
      ctx.broadcastArenaOp = DetailPage.methods.broadcastArenaOp.bind(ctx)
      await DetailPage.methods.joinChallenge.call(ctx)
      expect($processTrxFunc).toHaveBeenCalledWith('custom_json', expect.objectContaining({ id: 'actifit_arena' }), false)
      expect(ctx.localJoined).toBe(true)
      expect(ctx.actionMsg).toBe('Arena_Join_Pending')
    })

    it('joinChallenge surfaces an error and does not mark joined on failure', async () => {
      const $processTrxFunc = jest.fn().mockResolvedValue({ success: false })
      const ctx = { isLoggedIn: true, acting: false, ch: challenge, myUsername: 'alice', localJoined: null, actionMsg: '', $t: (k) => k, $processTrxFunc }
      ctx.arenaOp = DetailPage.methods.arenaOp.bind(ctx)
      ctx.broadcastArenaOp = DetailPage.methods.broadcastArenaOp.bind(ctx)
      await DetailPage.methods.joinChallenge.call(ctx)
      expect(ctx.localJoined).toBe(null)
      expect(ctx.actionMsg).toBe('Arena_Action_Failed')
    })

    it('leaveChallenge optimistically marks left on success', async () => {
      const $processTrxFunc = jest.fn().mockResolvedValue({ success: true })
      const ctx = { isLoggedIn: true, acting: false, ch: challenge, myUsername: 'alice', localJoined: true, actionMsg: '', $t: (k) => k, $processTrxFunc }
      ctx.arenaOp = DetailPage.methods.arenaOp.bind(ctx)
      ctx.broadcastArenaOp = DetailPage.methods.broadcastArenaOp.bind(ctx)
      await DetailPage.methods.leaveChallenge.call(ctx)
      expect(JSON.parse($processTrxFunc.mock.calls[0][1].json).op).toBe('leave')
      expect(ctx.localJoined).toBe(false)
    })
  })

  describe('routine challenges (#189)', () => {
    const routineCh = {
      id: 'def_mobility_14d', type: 'daily_focus', state: 'open', origin_tier: 'official', recurrence: 'Seasonal',
      scoring: { metric: 'routine_completion', rule: 'threshold', threshold: 10 },
      rewards: { afit: 0, badges: ['mobility_14d'] },
      window: { start: '2026-12-01T00:00:00.000Z', end: '2026-12-15T00:00:00.000Z' }
    }
    const NOW = Date.parse('2026-12-06T10:00:00Z')
    const C = DetailPage.computed
    const t = (k, p) => k + (p ? JSON.stringify(p) : '')

    it('detects the routine, labels recurrence and prize without AFIT', () => {
      const ctx = { ch: routineCh, $t: t, cat: { recurrence: 'Seasonal' } }
      ctx.isRoutine = C.isRoutine.call(ctx)
      expect(ctx.isRoutine).toBe(true)
      expect(C.routine.call(ctx).moves).toHaveLength(5)
      expect(C.recurrenceLabel.call(ctx)).toBe('Arena_Every_2_Weeks')
      expect(C.recurrenceLabel.call({ ...ctx, isRoutine: false })).toBe('Arena_Rec_Seasonal')
      ctx.offeredBadges = C.offeredBadges.call(ctx)
      ctx.badgeLabel = DetailPage.methods.badgeLabel
      ctx.windowCells = new Array(14)
      expect(C.routinePrizeText.call(ctx)).toBe('Arena_Routine_Prize{"badge":"Mobility 14","threshold":10,"days":14}')
      expect(C.isRoutine.call({ ch: challenge })).toBe(false)
    })

    it('progress uses live check-in status first, the stored score as fallback', () => {
      const base = { ch: routineCh, clockMs: NOW, myUsername: 'alice', participants: [{ entity: 'alice', score: { completed_days: ['2026-12-01'] } }] }
      expect(C.myCompletedDays.call({ ...base, checkin: null })).toEqual(['2026-12-01'])
      const live = { completed_days: ['2026-12-01', '2026-12-05', '2026-12-06'], checked_in_today: true, days_remaining: 9 }
      const ctx = { ...base, checkin: live }
      ctx.myCompletedDays = C.myCompletedDays.call(ctx)
      expect(ctx.myCompletedDays).toEqual(live.completed_days)
      ctx.checkedInToday = C.checkedInToday.call(ctx)
      expect(ctx.checkedInToday).toBe(true)
      expect(C.myDaysDone.call(ctx)).toBe(3)
      expect(C.myStreak.call(ctx)).toBe(2)
      ctx.myCells = C.myCells.call(ctx)
      expect(C.myDaysLeft.call(ctx)).toBe(8) // Dec 7..14; today already done
      const notYet = { ...base, checkin: { completed_days: ['2026-12-05'] } }
      notYet.myCompletedDays = C.myCompletedDays.call(notYet)
      notYet.myCells = C.myCells.call(notYet)
      expect(C.myDaysLeft.call(notYet)).toBe(9) // today still to do
    })

    it('review: "done today" never outlives the UTC day, whatever the stored flag says', () => {
      // fetched on Dec 5 (done), clock now Dec 6 00:30 UTC
      const ctx = { ch: routineCh, clockMs: Date.parse('2026-12-06T00:30:00Z'), myUsername: 'a', participants: [], checkin: { completed_days: ['2026-12-05'], checked_in_today: true, days_remaining: 10 } }
      ctx.myCompletedDays = C.myCompletedDays.call(ctx)
      expect(C.checkedInToday.call(ctx)).toBe(false)
      ctx.myCells = C.myCells.call(ctx)
      expect(C.myDaysLeft.call(ctx)).toBe(9)
    })

    it('review: streaks keep their final value after the challenge ends', () => {
      const all = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`)
      const ctx = { ch: routineCh, clockMs: Date.parse('2026-12-20T12:00:00Z'), myCompletedDays: all }
      expect(C.myStreak.call(ctx)).toBe(14)
      const rows = C.routineRows.call({ isRoutine: true, ch: routineCh, clockMs: ctx.clockMs, myUsername: null, checkin: null, participants: [{ entity: 'pat', score: { verified: 14, completed_days: all } }] })
      expect(rows[0].streak).toBe(14)
    })

    it('check-ins are open only inside the window of a live challenge', () => {
      const ctx = (now, state = 'open') => ({ ch: { ...routineCh, state }, now, joinable: ['open', 'active'].includes(state) })
      expect(C.checkinOpen.call(ctx(Date.parse('2026-11-30T23:59:00Z')))).toBe(false)
      expect(C.checkinOpen.call(ctx(NOW))).toBe(true)
      expect(C.checkinOpen.call(ctx(Date.parse('2026-12-15T00:00:00Z')))).toBe(false)
      expect(C.checkinOpen.call(ctx(NOW, 'settled'))).toBe(false)
    })

    it('routine standings: ranked by days, ties share a rank, my row from live status, left excluded', () => {
      const ctx = {
        isRoutine: true, ch: routineCh, clockMs: NOW, myUsername: 'bob',
        checkin: { completed_days: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'] },
        participants: [
          { entity: 'amy', score: { verified: 6, completed_days: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'] } },
          { entity: 'bob', score: { verified: 2, completed_days: ['2026-12-01', '2026-12-02'] } },
          { entity: 'cat', score: { verified: 3, completed_days: ['2026-12-01', '2026-12-03', '2026-12-05'] } },
          { entity: 'gone', state: 'left', score: { verified: 9 } }
        ]
      }
      const rows = C.routineRows.call(ctx)
      expect(rows.map(r => [r.entity, r.score, r.displayRank])).toEqual([['amy', 6, 1], ['bob', 6, 1], ['cat', 3, 3]])
      expect(rows[0].streak).toBe(6)
      expect(rows[2].streak).toBe(1)
      expect(rows[0].cells).toHaveLength(14)
      expect(C.myRank.call({ routineRows: rows, myUsername: 'bob' })).toBe(1)
      expect(C.routineRows.call({ ...ctx, isRoutine: false })).toEqual([])
    })

    describe('checkIn flow', () => {
      beforeEach(() => { jest.useFakeTimers() })
      afterEach(() => { jest.useRealTimers() })

      const makeCtx = (statuses, broadcastOk = true) => {
        const ctx = {
          isLoggedIn: true, recording: false, acting: false, checkinOpen: true, checkinFailed: false,
          actionMsg: '', pollTimer: null, pollRun: 0, ch: routineCh,
          $store: { dispatch: jest.fn().mockResolvedValue() },
          openLogin: jest.fn(),
          broadcastArenaOp: jest.fn().mockResolvedValue(broadcastOk),
          loadCheckinStatus: jest.fn()
        }
        statuses.forEach(st => ctx.loadCheckinStatus.mockResolvedValueOnce(st))
        ctx.loadCheckinStatus.mockResolvedValue(statuses[statuses.length - 1] || null)
        ctx.stopPolling = DetailPage.methods.stopPolling.bind(ctx)
        return ctx
      }
      const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }

      it('broadcasts a checkin op, polls until checked_in_today, then refreshes the board', async () => {
        const ctx = makeCtx([{ checked_in_today: false }, { checked_in_today: true }])
        await DetailPage.methods.checkIn.call(ctx)
        expect(ctx.broadcastArenaOp).toHaveBeenCalledWith('checkin', 'Arena_Checkin_Pending')
        expect(ctx.recording).toBe(true)
        jest.advanceTimersByTime(3000); await flush()
        expect(ctx.recording).toBe(true)
        jest.advanceTimersByTime(3000); await flush()
        expect(ctx.recording).toBe(false)
        expect(ctx.checkinFailed).toBe(false)
        expect(ctx.$store.dispatch).toHaveBeenCalledWith('fetchArenaChallenge', 'def_mobility_14d')
        expect(ctx.pollTimer).toBe(null)
      })

      it('a check-in sent before 00:00 UTC confirms from completed_days after midnight', async () => {
        const realNow = Date.now
        Date.now = () => Date.parse('2026-12-05T23:59:55Z')
        try {
          const ctx = makeCtx([{ checked_in_today: false, completed_days: ['2026-12-05'] }])
          await DetailPage.methods.checkIn.call(ctx)
          jest.advanceTimersByTime(3000); await flush()
          expect(ctx.recording).toBe(false)
          expect(ctx.checkinFailed).toBe(false)
        } finally {
          Date.now = realNow
        }
      })

      it('review: the confirm day is taken before signing, so signing across midnight still confirms', async () => {
        const realNow = Date.now
        let t = Date.parse('2026-12-05T23:59:58Z')
        Date.now = () => t
        try {
          const ctx = makeCtx([{ checked_in_today: false, completed_days: ['2026-12-05'] }])
          ctx.broadcastArenaOp = jest.fn(async () => { t = Date.parse('2026-12-06T00:00:03Z'); return true })
          await DetailPage.methods.checkIn.call(ctx)
          jest.advanceTimersByTime(3000); await flush()
          expect(ctx.recording).toBe(false)
          expect(ctx.checkinFailed).toBe(false)
        } finally {
          Date.now = realNow
        }
      })

      it('a rejected broadcast shows the error state without polling', async () => {
        const ctx = makeCtx([], false)
        await DetailPage.methods.checkIn.call(ctx)
        expect(ctx.checkinFailed).toBe(true)
        expect(ctx.recording).toBe(false)
        expect(ctx.loadCheckinStatus).not.toHaveBeenCalled()
      })

      it('gives up after about a minute without confirmation', async () => {
        const realNow = Date.now
        let fake = 1000000
        Date.now = () => fake
        try {
          const ctx = makeCtx([{ checked_in_today: false }])
          await DetailPage.methods.checkIn.call(ctx)
          for (let i = 0; i < 25 && ctx.recording; i++) { fake += 3000; jest.advanceTimersByTime(3000); await flush() }
          expect(ctx.recording).toBe(false)
          expect(ctx.checkinFailed).toBe(true)
          expect(ctx.loadCheckinStatus.mock.calls.length).toBeLessThanOrEqual(21)
        } finally {
          Date.now = realNow
        }
      })

      it('review: a poll in flight when the page is left never re-arms or touches the store', async () => {
        let release
        const ctx = makeCtx([])
        ctx.pollRun = 0
        ctx.loadCheckinStatus = jest.fn(() => new Promise(r => { release = r }))
        await DetailPage.methods.checkIn.call(ctx)
        jest.advanceTimersByTime(3000); await flush() // first poll is now in flight
        expect(ctx.loadCheckinStatus).toHaveBeenCalledTimes(1)
        ctx.stopPolling() // beforeDestroy / route change
        release({ checked_in_today: true })
        await flush()
        jest.advanceTimersByTime(30000); await flush()
        expect(ctx.loadCheckinStatus).toHaveBeenCalledTimes(1)
        expect(ctx.$store.dispatch).not.toHaveBeenCalled()
        expect(ctx.pollTimer).toBe(null)
      })

      it('review: a destroyed page stops polling too', async () => {
        const ctx = makeCtx([{ checked_in_today: false }])
        ctx.pollRun = 0
        await DetailPage.methods.checkIn.call(ctx)
        ctx._isDestroyed = true
        jest.advanceTimersByTime(3000); await flush()
        jest.advanceTimersByTime(9000); await flush()
        expect(ctx.loadCheckinStatus).toHaveBeenCalledTimes(1)
      })

      it('beforeDestroy and a route change both stop polling', () => {
        const ctx = { stopPolling: jest.fn() }
        DetailPage.beforeDestroy.call(ctx)
        expect(ctx.stopPolling).toHaveBeenCalled()
        const nav = { stopPolling: jest.fn(), isLoggedIn: false, isRoutine: true, loadCheckinStatus: jest.fn(), loadRoutine: jest.fn(), loadSpotlight: jest.fn(), loadSignupOffer: jest.fn(), signupOffer: { open: true, code: 'old' }, servedRoutine: { id: 'old' }, routineLevel: 'hard', routineFailed: true }
        DetailPage.watch['$route.params.id'].call(nav)
        expect(nav.stopPolling).toHaveBeenCalled()
        expect(nav.checkin).toBe(null)
        expect(nav.recording).toBe(false)
        // the previous challenge's served routine never shows on the next one
        expect(nav).toMatchObject({ servedRoutine: null, routineLevel: null, routineFailed: false })
        expect(nav.signupOffer).toBe(null) // no free signup carried over from the last page
        expect(nav.loadSignupOffer).toHaveBeenCalled()
        expect(nav.loadRoutine).toHaveBeenCalled()
        expect(nav.loadSpotlight).toHaveBeenCalled() // the next round's draw, never the previous one's
      })

      it('logged out → opens login; outside the window or mid-recording → no broadcast', async () => {
        const out = makeCtx([]); out.isLoggedIn = false
        await DetailPage.methods.checkIn.call(out)
        expect(out.openLogin).toHaveBeenCalled()
        expect(out.broadcastArenaOp).not.toHaveBeenCalled()
        const closed = makeCtx([]); closed.checkinOpen = false
        await DetailPage.methods.checkIn.call(closed)
        const busy = makeCtx([]); busy.recording = true
        await DetailPage.methods.checkIn.call(busy)
        expect(closed.broadcastArenaOp).not.toHaveBeenCalled()
        expect(busy.broadcastArenaOp).not.toHaveBeenCalled()
      })
    })

    it('review: loadCheckinStatus stores the answer (with or without challenge_id), but not after navigating away', async () => {
      const realFetch = global.fetch
      try {
        const body = { participant: true, checked_in_today: true, completed_days: ['2026-12-06'] }
        global.fetch = jest.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(body) })
        const ctx = { ch: routineCh, myUsername: 'bob', checkin: null }
        await DetailPage.methods.loadCheckinStatus.call(ctx)
        expect(ctx.checkin).toBe(body)
        expect(global.fetch.mock.calls[0][0]).toMatch(/arena\/challenges\/def_mobility_14d\/checkins\/bob$/)
        let resolve
        global.fetch = jest.fn(() => new Promise(r => { resolve = r }))
        const nav = { ch: routineCh, myUsername: 'bob', checkin: null }
        const p = DetailPage.methods.loadCheckinStatus.call(nav)
        nav.ch = { ...routineCh, id: 'other' }
        resolve({ ok: true, json: () => Promise.resolve(body) })
        await p
        expect(nav.checkin).toBe(null)
      } finally {
        global.fetch = realFetch
      }
    })

    it('review: check-ins open at the exact window start, even mid-day', () => {
      const ch = { ...routineCh, window: { start: '2026-12-01T18:00:00.000Z', end: '2026-12-15T18:00:00.000Z' } }
      expect(C.checkinOpen.call({ ch, now: Date.parse('2026-12-01T20:00:00Z'), joinable: true })).toBe(true)
      expect(C.checkinOpen.call({ ch, now: Date.parse('2026-12-01T17:59:00Z'), joinable: true })).toBe(false)
    })

    it('review: Leave is blocked while a check-in is recording', async () => {
      expect(C.leaveDisabled.call({ acting: false, recording: true })).toBe(true)
      expect(C.leaveDisabled.call({ acting: true, recording: false })).toBe(true)
      expect(C.leaveDisabled.call({ acting: false, recording: false })).toBe(false)
      const ctx = { isLoggedIn: true, acting: false, recording: true, broadcastArenaOp: jest.fn() }
      await DetailPage.methods.leaveChallenge.call(ctx)
      expect(ctx.broadcastArenaOp).not.toHaveBeenCalled()
    })

    it('broadcastArenaOp shows the per-op pending message', async () => {
      const ctx = { myUsername: 'alice', ch: routineCh, $t: k => k, $processTrxFunc: jest.fn().mockResolvedValue({ success: true }), acting: false, actionMsg: '' }
      ctx.arenaOp = DetailPage.methods.arenaOp.bind(ctx)
      expect(await DetailPage.methods.broadcastArenaOp.call(ctx, 'checkin', 'Arena_Checkin_Pending')).toBe(true)
      expect(JSON.parse(ctx.$processTrxFunc.mock.calls[0][1].json)).toEqual({ op: 'checkin', v: 1, challenge_id: 'def_mobility_14d' })
      expect(ctx.actionMsg).toBe('Arena_Checkin_Pending')
      await DetailPage.methods.broadcastArenaOp.call(ctx, 'join')
      expect(ctx.actionMsg).toBe('Arena_Join_Pending')
    })
  })
})
