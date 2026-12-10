import DetailPage from '~/pages/arena/_id.vue'

// "Share your check-in": the page only decides WHEN the share button shows; the
// composer (components/ArenaCheckinShare) owns posting, so a failed share can
// never touch check-in state.
describe('pages/arena/_id — share your check-in', () => {
  const C = DetailPage.computed
  const routineCh = {
    id: 'def_mobility_14d', type: 'daily_focus', state: 'open',
    scoring: { metric: 'routine_completion', rule: 'threshold', threshold: 10 },
    window: { start: '2026-12-01T00:00:00.000Z', end: '2026-12-15T00:00:00.000Z' }
  }
  const ready = { isLoggedIn: true, joined: true, checkedInToday: true, recording: false, checkinFailed: false }

  it('registers the share component', () => {
    expect(DetailPage.components.ArenaCheckinShare).toBeTruthy()
  })

  it('the button shows only after a confirmed check-in', () => {
    expect(C.canShareCheckin.call(ready)).toBe(true)
    expect(C.canShareCheckin.call({ ...ready, checkedInToday: false })).toBe(false) // not checked in yet
    expect(C.canShareCheckin.call({ ...ready, recording: true })).toBe(false)       // still confirming
    expect(C.canShareCheckin.call({ ...ready, checkinFailed: true })).toBe(false)   // check-in failed
    expect(C.canShareCheckin.call({ ...ready, joined: false })).toBe(false)
    expect(C.canShareCheckin.call({ ...ready, isLoggedIn: false })).toBe(false)
  })

  it('todayUtc follows the page clock', () => {
    expect(C.todayUtc.call({ clockMs: Date.parse('2026-12-06T12:00:00Z') })).toBe('2026-12-06')
  })

  describe('check-in flow is unchanged by sharing', () => {
    beforeEach(() => { jest.useFakeTimers() })
    afterEach(() => { jest.useRealTimers() })
    const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve() }

    it('a confirmed check-in turns the share button on; it never waits on a share', async () => {
      const ctx = {
        isLoggedIn: true, joined: true, recording: false, acting: false, checkinOpen: true, checkinFailed: false,
        actionMsg: '', pollTimer: null, pollRun: 0, ch: routineCh, checkedInToday: false,
        $store: { dispatch: jest.fn().mockResolvedValue() },
        openLogin: jest.fn(),
        broadcastArenaOp: jest.fn().mockResolvedValue(true),
        $processTrxFunc: jest.fn().mockRejectedValue(new Error('share must not be called')),
        loadCheckinStatus: jest.fn().mockResolvedValue({ checked_in_today: true })
      }
      ctx.stopPolling = DetailPage.methods.stopPolling.bind(ctx)
      await DetailPage.methods.checkIn.call(ctx)
      expect(C.canShareCheckin.call(ctx)).toBe(false) // recording: no share yet
      jest.advanceTimersByTime(3000); await flush()
      expect(ctx.recording).toBe(false)
      expect(ctx.checkinFailed).toBe(false)
      ctx.checkedInToday = true // the live status now lists today
      expect(C.canShareCheckin.call(ctx)).toBe(true)
      // the check-in only ever broadcast its own custom_json, never a comment
      expect(ctx.broadcastArenaOp).toHaveBeenCalledTimes(1)
      expect(ctx.$processTrxFunc).not.toHaveBeenCalled()
    })

    it('a rejected check-in never offers a share', async () => {
      const ctx = {
        isLoggedIn: true, joined: true, recording: false, acting: false, checkinOpen: true, checkinFailed: false,
        ch: routineCh, checkedInToday: false, openLogin: jest.fn(),
        broadcastArenaOp: jest.fn().mockResolvedValue(false)
      }
      await DetailPage.methods.checkIn.call(ctx)
      expect(ctx.checkinFailed).toBe(true)
      expect(C.canShareCheckin.call(ctx)).toBe(false)
    })
  })
})
