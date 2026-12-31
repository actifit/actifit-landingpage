import { MOBILITY_ROUTINE, isRoutineChallenge, routineFor, dayCells, dayIndex, currentStreak, sharedRanks, localResetTime, clockLocale, utcDay, moveArtUrl, moveLoopUrl, streakClock } from '~/utils/arenaRoutine'

const WIN = { start: '2026-12-01T00:00:00.000Z', end: '2026-12-15T00:00:00.000Z' }
const at = s => Date.parse(s)

describe('utils/arenaRoutine', () => {
  it('recognises routine challenges by metric only', () => {
    expect(isRoutineChallenge({ scoring: { metric: 'routine_completion' } })).toBe(true)
    expect(isRoutineChallenge({ scoring: { metric: 'Routine_Completion' } })).toBe(false)
    expect(isRoutineChallenge({ scoring: { metric: 'activity_count' } })).toBe(false)
    expect(isRoutineChallenge(null)).toBe(false)
    expect(routineFor({ scoring: { metric: 'routine_completion' } })).toBe(MOBILITY_ROUTINE)
    expect(routineFor({ scoring: { metric: 'steps' } })).toBe(null)
  })

  it('the mobility routine is the approved five moves, each with art, reps and cues', () => {
    expect(MOBILITY_ROUTINE.moves.map(m => m.name)).toEqual([
      'Couch knee drop', 'Figure-4 hip thrust', 'Seated windshield wipers', 'Couch hip lift', 'Tabletop kicks'
    ])
    expect(MOBILITY_ROUTINE.moves.map(m => m.reps)).toEqual(['20 each side', '20 each side', '15 reps', '10 reps', '8 each side'])
    for (const m of MOBILITY_ROUTINE.moves) {
      expect(moveArtUrl(m)).toMatch(/^\/img\/arena\/moves\/[a-z0-9-]+\.svg$/)
      expect(moveLoopUrl(m)).toBe(moveArtUrl(m).replace(/\.svg$/, '.webp'))
      // the animated loop and the still both ship for every move
      expect(require('fs').existsSync(require('path').join(__dirname, '../../../static', moveLoopUrl(m)))).toBe(true)
      expect(require('fs').existsSync(require('path').join(__dirname, '../../../static', moveArtUrl(m)))).toBe(true)
      expect(moveLoopUrl(m, 'sm')).toBe(moveLoopUrl(m).replace(/\.webp$/, '-sm.webp'))
      expect(require('fs').existsSync(require('path').join(__dirname, '../../../static', moveLoopUrl(m, 'sm')))).toBe(true)
      expect(m.cues.length).toBeGreaterThan(0)
    }
    expect(MOBILITY_ROUTINE.safety).toMatch(/comfortable range/)
  })

  it('dayCells: 14 UTC days with done / today / missed / future', () => {
    const cells = dayCells(WIN, ['2026-12-01', '2026-12-02', '2026-12-04'], at('2026-12-05T13:00:00Z'))
    expect(cells).toHaveLength(14)
    expect(cells[0]).toEqual({ n: 1, day: '2026-12-01', state: 'done' })
    expect(cells.slice(0, 7).map(c => c.state)).toEqual(['done', 'done', 'missed', 'done', 'today', 'future', 'future'])
    expect(cells[13]).toEqual({ n: 14, day: '2026-12-14', state: 'future' })
    // today done counts as done
    expect(dayCells(WIN, ['2026-12-05'], at('2026-12-05T23:59:59Z'))[4].state).toBe('done')
    expect(dayCells(null, [], 0)).toEqual([])
    expect(dayCells({ start: 'x', end: 'y' }, [], 0)).toEqual([])
  })

  it('dayIndex: 0 before the start, 1-based inside, clamped after the end', () => {
    expect(dayIndex(WIN, at('2026-11-30T23:00:00Z'))).toBe(0)
    expect(dayIndex(WIN, at('2026-12-01T00:00:00Z'))).toBe(1)
    expect(dayIndex(WIN, at('2026-12-06T10:00:00Z'))).toBe(6)
    expect(dayIndex(WIN, at('2026-12-20T00:00:00Z'))).toBe(14)
  })

  it('currentStreak runs back from today, or from yesterday while today is still open', () => {
    const done = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05']
    expect(currentStreak(done, at('2026-12-05T10:00:00Z'))).toBe(2) // today done
    expect(currentStreak(done, at('2026-12-06T10:00:00Z'))).toBe(2) // today not yet done
    expect(currentStreak(done, at('2026-12-07T10:00:00Z'))).toBe(0) // missed yesterday
    expect(currentStreak([], at('2026-12-07T10:00:00Z'))).toBe(0)
  })

  it('sharedRanks: ties share a rank (1, 1, 3)', () => {
    const out = sharedRanks([{ entity: 'a', score: 6 }, { entity: 'b', score: 6 }, { entity: 'c', score: 5 }, { entity: 'd', score: 0 }])
    expect(out.map(r => r.displayRank)).toEqual([1, 1, 3, 4])
    expect(sharedRanks(null)).toEqual([])
    // order-independent and fast (review: was O(n^2))
    expect(sharedRanks([{ score: 1 }, { score: 9 }, { score: 9 }]).map(r => r.displayRank)).toEqual([3, 1, 1])
    const big = Array.from({ length: 20000 }, (_, i) => ({ entity: 'u' + i, score: i % 15 }))
    const t0 = Date.now()
    const ranked = sharedRanks(big)
    expect(Date.now() - t0).toBeLessThan(500)
    expect(ranked.find(r => r.score === 14).displayRank).toBe(1)
  })

  it('streakClock caps at the window end', () => {
    expect(streakClock(WIN, at('2026-12-20T00:00:00Z'))).toBe(at('2026-12-15T00:00:00Z') - 1)
    expect(streakClock(WIN, at('2026-12-05T00:00:00Z'))).toBe(at('2026-12-05T00:00:00Z'))
    expect(streakClock(null, 5)).toBe(5)
  })

  it('clockLocale follows the page language, in the visitor\'s own variant', () => {
    expect(clockLocale('ar', ['en-US', 'en'])).toBe('ar')
    expect(clockLocale('en', ['fr', 'en-GB', 'en-US'])).toBe('en-GB')
    expect(clockLocale(undefined, undefined)).toMatch(/^en/)
    expect(clockLocale('de', null)).toBe('de')
    expect(localResetTime(at('2026-12-05T10:00:00Z'), 'ar')).not.toMatch(/[AP]M/)
  })

  it('localResetTime formats the next 00:00 UTC; utcDay is the ISO date', () => {
    expect(localResetTime(at('2026-12-05T10:00:00Z'), 'en-GB')).toMatch(/^\d{2}:\d{2}$/)
    expect(utcDay(at('2026-12-05T23:59:59Z'))).toBe('2026-12-05')
  })

  // review: a re-encode once set 6.7 s per frame (a slideshow). Guard the timing.
  it('every move loop is a real animation: many frames, ~67 ms each, a few seconds per cycle', () => {
    const fs = require('fs')
    const path = require('path')
    const frames = (file) => {
      const b = fs.readFileSync(file)
      const out = []
      for (let i = 12; i + 8 <= b.length;) {
        const id = b.toString('ascii', i, i + 4)
        const size = b.readUInt32LE(i + 4)
        if (id === 'ANMF') out.push(b.readUIntLE(i + 8 + 12, 3)) // frame duration, ms
        i += 8 + size + (size & 1)
      }
      return out
    }
    for (const m of MOBILITY_ROUTINE.moves) {
      for (const size of [undefined, 'sm']) {
        const d = frames(path.join(__dirname, '../../../static', moveLoopUrl(m, size)))
        expect(d.length).toBeGreaterThan(20)
        expect(Math.max(...d)).toBeLessThanOrEqual(500) // identical frames merge, summing their time
        const total = d.reduce((a, b) => a + b, 0)
        expect(total).toBeGreaterThan(2000)
        expect(total).toBeLessThan(9000)
      }
    }
  })
})
