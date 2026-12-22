import { catalogFor, artUrl, formatDuration, formatDate, scoredByLabel, humanize, featuredEvent } from '@/utils/arenaCatalog'

describe('utils/arenaCatalog', () => {
  describe('catalogFor', () => {
    it('returns per-id copy for a known default contest', () => {
      const c = catalogFor({ id: 'def_weekly_step_league', type: 'league_fixture' })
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
      expect(artUrl({ id: 'def_weekly_top_n', type: 'liveops' })).toBe('/img/arena/global-top.webp')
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
    it('returns empty string for a missing/invalid window', () => {
      expect(formatDuration(null)).toBe('')
      expect(formatDuration({ start: 'x', end: 'y' })).toBe('')
      expect(formatDuration({ start: '2026-01-02T00:00:00Z', end: '2026-01-01T00:00:00Z' })).toBe('')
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
      const rolled = { id: 'def_weekly_step_league@2026-09-11', parent_id: 'def_weekly_step_league', type: 'league_fixture' }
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
    })
  })
})

describe('featuredEvent', () => {
  const NOW = Date.parse('2026-12-22T12:00:00Z')
  const ev = (id, start, end, extra = {}) => ({ id, recurrence: 'Series', origin_tier: 'official', state: 'open', window: { start, end }, ...extra })
  const hold = ev('def_hold_strong', '2027-01-04T00:00:00Z', '2027-02-01T00:00:00Z')
  const hops = ev('def_hops_28d', '2027-02-01T00:00:00Z', '2027-03-01T00:00:00Z')
  const mobility = { id: 'def_mobility_14d@2026-12-21', recurrence: 'Seasonal', origin_tier: 'official', state: 'open', window: { start: '2026-12-21T00:00:00Z', end: '2027-01-04T00:00:00Z' } }

  it('before any Series runs, features the next one to start', () => {
    expect(featuredEvent([mobility, hops, hold], NOW).id).toBe('def_hold_strong')
  })
  it('features the Series running now, then the next after it ends', () => {
    expect(featuredEvent([hops, hold, mobility], Date.parse('2027-01-10T00:00:00Z')).id).toBe('def_hold_strong')
    expect(featuredEvent([hops, hold], Date.parse('2027-02-01T00:00:00Z')).id).toBe('def_hops_28d')
  })
  it('never features shorter rounds, community Series or finished ones', () => {
    expect(featuredEvent([mobility], NOW)).toBeNull()
    expect(featuredEvent([ev('c1', '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z', { origin_tier: 'community' })], NOW)).toBeNull()
    expect(featuredEvent([ev('x', '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z', { state: 'settled' })], NOW)).toBeNull()
    expect(featuredEvent([ev('old', '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z')], NOW)).toBeNull()
  })
  it('handles empty or bad input', () => {
    expect(featuredEvent(null, NOW)).toBeNull()
    expect(featuredEvent([null, {}, ev('nowin', null, null)], NOW)).toBeNull()
  })
})
