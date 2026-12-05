import {
  MOBILITY_ROUTINE, isRoutineChallenge, isScheduledChallenge, routineFor, fromServedRoutine, doseText,
  moveArtUrl, moveLoopUrl, isScheduledDay, sessionCells, currentSessionStreak, routineCells, inSessionCutoff
} from '~/utils/arenaRoutine'

// Trello #203: routine content served by the bot (GET /arena/routines/:id) and
// scheduled routine challenges (metric routine_sessions, e.g. Mon/Wed/Fri).
const t = (k, p) => k + (p ? JSON.stringify(p) : '')

const SERVED = {
  id: 'hold_v1', version: 1, title: 'Hold routine', minutes: 12, safety: 'Breathe.', default_level: 'standard',
  art: { base: 'https://actifit.io/img/arena/moves/', moves: { plank: { still: 'https://x/plank.svg', loop: 'https://x/plank.webp', loop_sm: 'https://x/plank-sm.webp' } } },
  levels: {
    hard: { moves: [{ key: 'plank', name: 'Plank', focus: 'Core', dose: { type: 'hold', value: 60, sets: 3, rest_s: 30 }, cues: ['Tight'] }] },
    easy: { moves: [{ key: 'plank', name: 'Plank', focus: 'Core', dose: { type: 'hold', value: 20 }, cues: ['Knees down'] }] },
    standard: { moves: [{ key: 'plank', name: 'Plank', focus: 'Core', dose: { type: 'hold', value: 40, sets: 2 }, cues: ['Straight line'] }] }
  },
  i18n: {
    es: { title: 'Rutina', safety: 'Respira.', moves: { plank: { name: 'Plancha', focus: 'Abdomen', cues: ['Línea recta'] } } },
    // half-translated: no safety, no focus
    fr: { title: 'Routine', moves: { plank: { name: 'Planche', cues: ['Ligne droite'] } } }
  }
}

const HOLD_CH = {
  id: 'def_hold_strong', state: 'open', routine_id: 'hold_strong_v1',
  scoring: { metric: 'routine_sessions', rule: 'threshold', threshold: 10 },
  schedule: { days: ['mon', 'wed', 'fri'], sessions: 12 },
  window: { start: '2027-01-04T00:00:00.000Z', end: '2027-02-01T00:00:00.000Z' }
}

describe('utils/arenaRoutine: served routines and schedules (#203)', () => {
  it('both routine metrics are routines; only routine_sessions is scheduled', () => {
    expect(isRoutineChallenge(HOLD_CH)).toBe(true)
    expect(isScheduledChallenge(HOLD_CH)).toBe(true)
    const mob = { scoring: { metric: 'routine_completion' } }
    expect(isRoutineChallenge(mob)).toBe(true)
    expect(isScheduledChallenge(mob)).toBe(false)
    expect(isRoutineChallenge({ scoring: { metric: 'steps' } })).toBe(false)
  })

  it('bundled Mobility only for a daily routine challenge with no routine_id', () => {
    expect(routineFor({ scoring: { metric: 'routine_completion' } })).toBe(MOBILITY_ROUTINE)
    expect(routineFor({ scoring: { metric: 'routine_completion' }, routine_id: 'mobility_v1' })).toBeNull()
    expect(routineFor({ ...HOLD_CH, routine_id: undefined })).toBeNull()
    expect(routineFor(HOLD_CH)).toBeNull()
  })

  it('fromServedRoutine: levels in easy/standard/hard order, default and chosen level', () => {
    const r = fromServedRoutine(SERVED)
    expect(r.levels).toEqual(['easy', 'standard', 'hard'])
    expect(r.level).toBe('standard')
    expect(r.moves[0]).toMatchObject({ key: 'plank', name: 'Plank', dose: { type: 'hold', value: 40, sets: 2 }, art: SERVED.art.moves.plank })
    expect(r.lang).toBe('en')
    expect(fromServedRoutine(SERVED, { level: 'hard' }).moves[0].dose.value).toBe(60)
    expect(fromServedRoutine(SERVED, { level: 'extreme' }).level).toBe('standard')
    expect(fromServedRoutine({ ...SERVED, default_level: 'nope' }).level).toBe('easy')
  })

  it('fromServedRoutine: a complete translation is used and marked; a partial one falls back to English', () => {
    const es = fromServedRoutine(SERVED, { locale: 'es' })
    expect(es).toMatchObject({ title: 'Rutina', safety: 'Respira.', lang: 'es' })
    expect(es.moves[0]).toMatchObject({ name: 'Plancha', focus: 'Abdomen', cues: ['Línea recta'] })
    // review: English text must never be marked as another language
    const fr = fromServedRoutine(SERVED, { locale: 'fr' })
    expect(fr).toMatchObject({ title: 'Hold routine', lang: 'en' })
    expect(fr.moves[0].name).toBe('Plank')
    expect(fromServedRoutine(SERVED, { locale: 'de' }).lang).toBe('en')
  })

  it('fromServedRoutine: bad payloads give null', () => {
    for (const bad of [null, {}, { levels: {} }, { levels: { standard: { moves: [] } } }, 'x']) {
      expect(fromServedRoutine(bad)).toBeNull()
    }
  })

  it('doseText: bundled reps text, else reps/hold, per side and sets', () => {
    expect(doseText(MOBILITY_ROUTINE.moves[0], t)).toBe('20 each side')
    expect(doseText({ dose: { type: 'reps', value: 12 } }, t)).toBe('Arena_Dose_Reps{"n":12}')
    expect(doseText({ dose: { type: 'reps', value: 8, per_side: true } }, t)).toBe('Arena_Dose_Reps_Side{"n":8}')
    expect(doseText({ dose: { type: 'hold', value: 30 } }, t)).toBe('Arena_Dose_Hold{"n":30}')
    expect(doseText({ dose: { type: 'hold', value: 20, per_side: true, sets: 3 } }, t))
      .toBe('Arena_Dose_Sets{"sets":3,"dose":"Arena_Dose_Hold_Side{\\"n\\":20}"}')
    expect(doseText({}, t)).toBe('')
  })

  it('served art URLs win; bundled moves use our files', () => {
    const m = fromServedRoutine(SERVED).moves[0]
    expect(moveArtUrl(m)).toBe('https://x/plank.svg')
    expect(moveLoopUrl(m)).toBe('https://x/plank.webp')
    expect(moveLoopUrl(m, 'sm')).toBe('https://x/plank-sm.webp')
    expect(moveArtUrl(MOBILITY_ROUTINE.moves[0])).toBe('/img/arena/moves/couch-knee-drop.svg')
  })

  it('sessionCells: Hold Strong has 12 Mon/Wed/Fri sessions, numbered 1..12', () => {
    const now = Date.parse('2027-01-12T12:00:00Z') // a Tuesday
    const cells = sessionCells(HOLD_CH.window, HOLD_CH.schedule, ['2027-01-04', '2027-01-08', '2027-01-11'], now)
    expect(cells).toHaveLength(12)
    expect(cells[0]).toEqual({ n: 1, day: '2027-01-04', state: 'done' })
    expect(cells[1]).toEqual({ n: 2, day: '2027-01-06', state: 'missed' })
    expect(cells[4]).toEqual({ n: 5, day: '2027-01-13', state: 'future' })
    expect(routineCells(HOLD_CH, [], now)).toHaveLength(12)
    expect(routineCells({ ...HOLD_CH, scoring: { metric: 'routine_completion' } }, [], now)).toHaveLength(28)
    expect(isScheduledDay(HOLD_CH.schedule, Date.parse('2027-01-05T10:00:00Z'))).toBe(false)
    expect(isScheduledDay(null, Date.parse('2027-01-04T10:00:00Z'))).toBe(false)
  })

  it('currentSessionStreak runs across sessions, and an open session today does not break it', () => {
    const cellsAt = (done, now) => sessionCells(HOLD_CH.window, HOLD_CH.schedule, done, now)
    // Mon 4, Wed 6, Fri 8, Mon 11 done; Tue 12 → streak 4
    const done = ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11']
    expect(currentSessionStreak(cellsAt(done, Date.parse('2027-01-12T09:00:00Z')), Date.parse('2027-01-12T09:00:00Z'))).toBe(4)
    // Wed 13, not done yet → still 4; Thu 14 after missing Wed → 0
    expect(currentSessionStreak(cellsAt(done, Date.parse('2027-01-13T09:00:00Z')), Date.parse('2027-01-13T09:00:00Z'))).toBe(4)
    expect(currentSessionStreak(cellsAt(done, Date.parse('2027-01-14T09:00:00Z')), Date.parse('2027-01-14T09:00:00Z'))).toBe(0)
    expect(currentSessionStreak([], Date.now())).toBe(0)
  })

  it('inSessionCutoff: the last 60 s before 00:00 UTC', () => {
    expect(inSessionCutoff(Date.parse('2027-01-04T23:58:59.999Z'))).toBe(false)
    expect(inSessionCutoff(Date.parse('2027-01-04T23:59:00Z'))).toBe(true)
    expect(inSessionCutoff(Date.parse('2027-01-04T23:59:59.999Z'))).toBe(true)
    expect(inSessionCutoff(Date.parse('2027-01-05T00:00:00Z'))).toBe(false)
    expect(inSessionCutoff(NaN)).toBe(false)
  })
})
