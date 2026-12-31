import { catalogFor, artUrl, formatDuration, formatDate, scoredByLabel, humanize, featuredEvent, formatUnit, recurrenceKey, metricKey } from '@/utils/arenaCatalog'

describe('utils/arenaCatalog', () => {
  describe('catalogFor', () => {
    it('returns per-id copy for a known default contest', () => {
      const c = catalogFor({ id: 'def_weekly_step_league', type: 'league_fixture', origin_tier: 'official', created_by: 'actifit' })
      expect(c.recurrence).toBe('Weekly')
      expect(c.tagline).toMatch(/weekly leaderboard/i)
      expect(c.prizes).toMatch(/AFIT/)
    })

    it('falls back to type copy for an unknown id', () => {
      const c = catalogFor({ id: 'user_made_123', type: 'liveops' })
      expect(c.recurrence).toBe('Event')
      expect(c.tagline).toBeTruthy()
    })

    it('falls back to a safe default for an unknown type', () => {
      const c = catalogFor({ id: 'x', type: 'something_new' })
      expect(c.tagline).toBeTruthy()
      expect(c.prizes).toMatch(/AFIT/)
    })

    it('prefers real fields on the challenge over catalog copy', () => {
      const c = catalogFor({ id: 'def_daily_focus', type: 'daily_focus', description: 'Custom copy', recurrence: 'Fortnightly' })
      expect(c.tagline).toBe('Custom copy')
      expect(c.recurrence).toBe('Fortnightly')
    })

    it('is safe on null', () => {
      expect(catalogFor(null).tagline).toBeTruthy()
    })
  })

  describe('artUrl', () => {
    it('maps a known id to its webp banner', () => {
      expect(artUrl({ id: 'def_global? ' })).toBe('/img/arena/step-league.webp') // unknown -> default
      expect(artUrl({ id: 'def_weekly_top_n', type: 'liveops', origin_tier: 'official', created_by: 'actifit' })).toBe('/img/arena/global-top.webp')
    })
  })

  describe('formatDuration', () => {
    const win = (days) => ({ start: '2026-01-01T00:00:00Z', end: new Date(Date.UTC(2026, 0, 1 + days)).toISOString() })
    it('formats single day, days, weeks and months', () => {
      expect(formatDuration(win(1))).toBe('1 day')
      expect(formatDuration(win(7))).toBe('7 days')
      expect(formatDuration(win(14))).toBe('2 weeks')
      expect(formatDuration(win(30))).toBe('1 month')
    })
    it('uses the page language', () => {
      expect(formatDuration(win(28), 'ar')).toBe('شهر')
      expect(formatDuration(win(7), 'de')).toBe('7 Tage')
      expect(formatDuration(win(14), 'ru')).toBe('2 недели')
    })
    it('returns empty string for a missing/invalid window', () => {
      expect(formatDuration(null)).toBe('')
      expect(formatDuration({ start: 'x', end: 'y' })).toBe('')
      expect(formatDuration({ start: '2026-01-02T00:00:00Z', end: '2026-01-01T00:00:00Z' })).toBe('')
    })
  })

  describe('formatUnit', () => {
    it('picks the Arabic noun by the number', () => {
      const min = n => formatUnit(n, 'minute', 'ar')
      expect([1, 2, 3, 6, 10, 11, 15].map(min)).toEqual(['دقيقة', 'دقيقتان', '3 دقائق', '6 دقائق', '10 دقائق', '11 دقيقة', '15 دقيقة'])
    })
    it('falls back to English where units are not supported', () => {
      const spy = jest.spyOn(Intl, 'NumberFormat').mockImplementation(() => { throw new RangeError('unit') })
      expect(formatUnit(1, 'week', 'pl')).toBe('1 week')
      expect(formatUnit(3, 'week', 'pl')).toBe('3 weeks')
      expect(formatUnit(3, 'week', 'pl', 'narrow')).toBe('3w')
      spy.mockRestore()
    })
  })

  describe('lang keys', () => {
    it('knows the catalog words and leaves others alone', () => {
      expect(recurrenceKey('Series')).toBe('Arena_Rec_Series')
      expect(recurrenceKey('Fortnightly')).toBeFalsy()
      expect(recurrenceKey('constructor')).toBeFalsy()
      expect(metricKey({ scoring: { metric: 'routine_sessions' } })).toBe('Arena_Metric_Sessions')
      expect(metricKey({ scoring: { metric: 'constructor' } })).toBeFalsy()
      expect(metricKey(null)).toBeFalsy()
    })
  })

  describe('scoredByLabel', () => {
    it('maps known metrics to friendly labels', () => {
      expect(scoredByLabel({ scoring: { metric: 'activity_count' } })).toBe('total activity')
      expect(scoredByLabel({ scoring: { metric: 'goal_hit' } })).toBe('daily goal hits')
    })
    it('humanizes an unknown metric and defaults when absent', () => {
      expect(scoredByLabel({ scoring: { metric: 'floors_climbed' } })).toBe('floors climbed')
      expect(scoredByLabel({})).toBe('activity')
    })
  })

  describe('recurrence instances (parent_id)', () => {
    it('resolves catalog copy + art by parent_id for a rolled instance', () => {
      const rolled = { id: 'def_weekly_step_league@2026-09-11', parent_id: 'def_weekly_step_league', type: 'league_fixture', origin_tier: 'official', created_by: 'actifit' }
      const c = catalogFor(rolled)
      expect(c.recurrence).toBe('Weekly')
      expect(c.tagline).toMatch(/weekly leaderboard/i)
      expect(artUrl(rolled)).toBe('/img/arena/step-league.webp')
    })
    it('honors an on-chain art field over the catalog default', () => {
      const c = catalogFor({ id: 'ch_x', type: 'league_fixture', art: 'weekend-warrior' })
      expect(c.art).toBe('weekend-warrior')
      expect(artUrl({ id: 'ch_x', type: 'league_fixture', art: 'weekend-warrior' })).toBe('/img/arena/weekend-warrior.webp')
    })
    it('prefers on-chain presentation copy when present', () => {
      const c = catalogFor({ id: 'def_daily_focus', tagline: 'Custom tagline', how_it_works: 'Custom HIW', prize_summary: 'Custom prizes' })
      expect(c.tagline).toBe('Custom tagline')
      expect(c.howItWorks).toBe('Custom HIW')
      expect(c.prizes).toBe('Custom prizes')
    })
  })

  describe('humanize / formatDate', () => {
    it('humanize swaps underscores and passes non-strings through', () => {
      expect(humanize('league_fixture')).toBe('league fixture')
      expect(humanize(undefined)).toBe(undefined)
    })
    it('formatDate never returns "Invalid Date"', () => {
      expect(formatDate('garbage')).toBe('')
      expect(formatDate('2026-08-26T00:00:00Z')).not.toBe('')
      expect(formatDate(undefined, 'en', true)).toBe('')
    })
    it('formatDate shows the UTC day, and the last day of an exclusive end', () => {
      expect(formatDate('2027-01-04T00:00:00.000Z', 'en')).toBe('Jan 4, 2027')
      expect(formatDate('2027-02-01T00:00:00.000Z', 'en', true)).toBe('Jan 31, 2027')
      expect(formatDate('2027-01-04T00:00:00.000Z', 'not a locale')).toBe('Jan 4, 2027')
    })
  })
})

describe('featuredEvent', () => {
  const NOW = Date.parse('2026-12-22T12:00:00Z')
  const ch = (id, start, end, extra = {}) => ({ id, origin_tier: 'official', state: 'open', window: { start, end }, ...extra })
  const hold = ch('def_hold_strong', '2027-01-04T00:00:00Z', '2027-02-01T00:00:00Z', { recurrence: 'Series', scoring: { metric: 'routine_sessions' } })
  const hops = ch('def_hops_28d', '2027-02-01T00:00:00Z', '2027-03-01T00:00:00Z', { recurrence: 'Series', scoring: { metric: 'routine_sessions' } })
  const mobility = ch('def_mobility_14d@2026-12-21', '2026-12-21T00:00:00Z', '2027-01-04T00:00:00Z', { recurrence: 'Seasonal', scoring: { metric: 'routine_completion' } })
  const ladder = ch('def_season_ladder@2026-12-16', '2026-12-16T00:00:00Z', '2026-12-30T00:00:00Z', { recurrence: 'Seasonal', scoring: { metric: 'activity_count' } })
  const league = ch('def_weekly_step_league@2026-12-16', '2026-12-16T00:00:00Z', '2026-12-23T00:00:00Z', { recurrence: 'Weekly', scoring: { metric: 'activity_count' } })
  const daily = ch('def_daily_focus@2026-12-22', '2026-12-22T00:00:00Z', '2026-12-23T00:00:00Z', { recurrence: 'Daily', scoring: { metric: 'activity_count' } })
  const all = [hold, hops, mobility, ladder, league, daily]

  it('features a running challenge over an upcoming Series (today: the Mobility round, not Hold Strong)', () => {
    expect(featuredEvent(all, NOW).id).toBe('def_mobility_14d@2026-12-21')
  })
  it('among running ones: Series, then routine, then the longest window, then the latest start', () => {
    expect(featuredEvent(all, Date.parse('2027-01-10T00:00:00Z')).id).toBe('def_hold_strong')
    expect(featuredEvent([league, daily, ladder], NOW).id).toBe('def_season_ladder@2026-12-16')
    expect(featuredEvent([daily, league], NOW).id).toBe('def_weekly_step_league@2026-12-16')
    const ladderLater = { ...ladder, id: 'later', window: { start: '2026-12-17T00:00:00Z', end: '2026-12-31T00:00:00Z' } }
    expect(featuredEvent([ladder, ladderLater], NOW).id).toBe('later')
  })
  it('a shorter routine round beats a longer step round', () => {
    const longLadder = { ...ladder, window: { start: '2026-12-01T00:00:00Z', end: '2027-01-31T00:00:00Z' } }
    expect(featuredEvent([longLadder, mobility], NOW).id).toBe('def_mobility_14d@2026-12-21')
  })
  it('a running challenge without a window end is not featured', () => {
    expect(featuredEvent([ch('noend', '2026-12-01T00:00:00Z', null, { recurrence: 'Series' }), daily], NOW).id).toBe('def_daily_focus@2026-12-22')
  })
  it('the 1 Feb handover goes to Daily Hops (end is exclusive)', () => {
    expect(featuredEvent([hold, hops], Date.parse('2027-02-01T00:00:00Z')).id).toBe('def_hops_28d')
  })
  it('only when nothing is underway: the next to start, priority breaking ties', () => {
    expect(featuredEvent([hops, hold], NOW).id).toBe('def_hold_strong')
    const sameStart = ch('w', '2027-01-04T00:00:00Z', '2027-01-11T00:00:00Z', { recurrence: 'Weekly' })
    expect(featuredEvent([sameStart, hold], NOW).id).toBe('def_hold_strong')
  })
  it('never features community, finished or ended challenges', () => {
    expect(featuredEvent([{ ...mobility, origin_tier: 'community' }], NOW)).toBeNull()
    expect(featuredEvent([{ ...mobility, state: 'settled' }], NOW)).toBeNull()
    expect(featuredEvent([ch('old', '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z')], NOW)).toBeNull()
  })
  it('handles empty or bad input', () => {
    expect(featuredEvent(null, NOW)).toBeNull()
    expect(featuredEvent([null, {}, ch('nowin', null, null)], NOW)).toBeNull()
  })
})

describe('catalogFor: parent_id copy is for official challenges only', () => {
  const { catalogFor } = require('~/utils/arenaCatalog')
  it('a user challenge naming an official parent_id gets type copy, not the official entry', () => {
    const official = catalogFor({ id: 'def_weekly_step_league@x', parent_id: 'def_weekly_step_league', type: 'league_fixture', origin_tier: 'official', created_by: 'actifit' })
    const user = catalogFor({ id: 'ch_eve_1', parent_id: 'def_weekly_step_league', type: 'distance_race', origin_tier: 'friendly', created_by: 'eve' })
    expect(user.tagline).not.toBe(official.tagline)
    expect(user.prizes).not.toBe(official.prizes)
  })
  it('a non-official challenge whose id is an official id gets no official copy', () => {
    const official = catalogFor({ id: 'def_weekly_step_league', type: 'league_fixture', origin_tier: 'official', created_by: 'actifit' })
    const user = catalogFor({ id: 'def_weekly_step_league', type: 'distance_race', origin_tier: 'friendly', created_by: 'eve' })
    expect(user.tagline).not.toBe(official.tagline)
  })
  it('prototype keys fall back to the default copy', () => {
    expect(() => catalogFor({ id: '__proto__', parent_id: 'constructor', type: 'toString', origin_tier: 'official', created_by: 'actifit' })).not.toThrow()
    expect(typeof catalogFor({ id: '__proto__', type: 'toString' }).tagline).toBe('string')
  })
})
