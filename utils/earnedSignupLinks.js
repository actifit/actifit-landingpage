/**
 * Earned free-signup links (referrals page): what to show for the API's answer to
 * GET /claimableFreeAccounts/:user ({ status, reason, rewarded, needed, next_claim_at }).
 *
 * Only that full answer can offer the claim button: the feature switched off on the
 * server ({ status: false, reason: 'disabled' }), an older API without `needed`, or an
 * error all read as "unavailable", so the page is safe to show before the server side is on.
 */

const REASON_KEYS = {
  cooldown: 'free_links_cooldown',
  not_enough_reports: 'free_links_progress',
  unused_codes: 'free_links_unused',
  account_too_new: 'free_links_too_new',
  promo_account: 'free_links_promo_account',
  signups_closed: 'free_links_closed'
}

/** { state: 'unavailable' | 'claimable' | 'refused', key, params } */
export function claimView (r) {
  // no session token on this device: ask to log in again rather than calling the API
  if (r && r.reason === 'no_session') return { state: 'refused', key: 'session_expired_login_again', params: {} }
  if (!r || typeof r !== 'object' || typeof r.needed !== 'number' || r.reason === 'disabled') {
    return { state: 'unavailable', key: null, params: {} }
  }
  const params = { count: Number(r.rewarded) || 0, needed: r.needed, date: r.next_claim_at || null }
  if (r.status === true) return { state: 'claimable', key: 'free_links_progress', params }
  return { state: 'refused', key: REASON_KEYS[r.reason] || 'free_links_not_allowed', params }
}
