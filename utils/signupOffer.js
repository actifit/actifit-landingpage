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

export async function fetchSignupOffer (query) {
  const none = { open: false, reason: 'unknown', code: '' }
  let timer
  try {
    const qs = Object.keys(query).map(k => k + '=' + encodeURIComponent(query[k])).join('&')
    const res = await Promise.race([
      fetch(process.env.actiAppUrl + 'app/signupOffer?' + qs),
      new Promise((resolve, reject) => { timer = setTimeout(() => reject(new Error('timeout')), OFFER_TIMEOUT_MS) })
    ])
    if (!res.ok) return none
    const out = await res.json()
    const code = cleanPromo(out && out.code)
    if (out.open === true) return code ? { open: true, reason: 'open', code } : none
    return { open: false, reason: String(out.reason || 'unknown'), code: '' }
  } catch (e) {
    return none
  } finally {
    clearTimeout(timer)
  }
}
