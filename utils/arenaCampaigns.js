import { seriesIdOf } from '~/utils/arenaCatalog'

/**
 * Campaign blocks for Arena challenges that ads and posts send new visitors to.
 * Logged-out visitors see the block above the challenge details: what the
 * challenge asks, that it is free, and a way in. Keyed by series id, so every
 * round of a recurring challenge gets the same block.
 *
 * Copy is fitness-first: no token, price or earning lines (ad rules, and
 * routine check-ins never pay AFIT). Text lives in lang/ under
 * Arena_Campaign_<copy>_*; each point is Arena_Campaign_<copy>_Point_<key>.
 */
const CAMPAIGNS = {
  def_hold_strong: {
    copy: 'HS',
    points: [
      { key: 'Home', icon: 'fas fa-home' },
      { key: 'Schedule', icon: 'far fa-calendar-check' },
      { key: 'Badge', icon: 'fas fa-medal' },
      { key: 'Friends', icon: 'fas fa-user-friends' }
    ]
  }
}

export function campaignFor (ch) {
  return CAMPAIGNS[seriesIdOf(ch)] || null
}

// "4–31 January" for a window whose end is exclusive (1 Feb 00:00 UTC).
export function campaignDates (win, locale) {
  const start = Date.parse(win && win.start)
  const end = Date.parse(win && win.end) - 1
  if (!(start < end)) return ''
  const fmt = new Intl.DateTimeFormat(locale || 'en', { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const text = typeof fmt.formatRange === 'function'
    ? fmt.formatRange(new Date(start), new Date(end))
    : fmt.format(new Date(start)) + ' – ' + fmt.format(new Date(end))
  // ICU versions differ on thin and no-break spaces; plain spaces keep the server
  // render and the browser's hydration identical
  return text.replace(/[\u2009\u202f\u00a0]/g, ' ')
}
