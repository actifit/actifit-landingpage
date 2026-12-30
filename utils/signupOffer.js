import { cleanPromo } from '~/utils/arenaInvite'

/**
 * Asks the bot whether a free (campaign) signup works right now for this visitor
 * (GET /app/signupOffer), so a page never promises a free account it can't give.
 * `query` is { page: <series id> } or { code: <code from a link> }.
 *
 * Answers { open, reason, code }. Anything unexpected (no answer, an API without
 * the route, a malformed code) is { open: false, reason: 'unknown' }: never free.
 */
const OFFER_TIMEOUT_MS = 6000
const CLOSED_REASONS = ['paused', 'closed', 'daily_limit', 'network_limit']

export async function fetchSignupOffer (query) {
  const none = { open: false, reason: 'unknown', code: '' }
  let timer
  try {
    const qs = Object.keys(query).map(k => k + '=' + encodeURIComponent(query[k])).join('&')
    const out = await Promise.race([
      fetch(process.env.actiAppUrl + 'app/signupOffer?' + qs).then(res => res.ok ? res.json() : null),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('timeout')), OFFER_TIMEOUT_MS) })
    ])
    if (!out) return none
    const code = cleanPromo(out.code)
    if (out.open === true) return code ? { open: true, reason: 'open', code } : none
    return CLOSED_REASONS.includes(out.reason) ? { open: false, reason: out.reason, code: '' } : none
  } catch (e) {
    return none
  } finally {
    clearTimeout(timer)
  }
}
