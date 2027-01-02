/**
 * Counts where people stop on a campaign link: tells the bot (POST /app/signupStep) that this
 * visit reached a step. Only the campaign code and the step's name are sent, each step once per
 * page load, and the page never waits for it or shows an error.
 * Steps: actifit-bot signup_steps.js.
 */
const sent = new Set()

export function countStep (code, step) {
  const key = code + '|' + step
  if (!code || sent.has(key)) return
  sent.add(key)
  try {
    // form-encoded: no CORS preflight; keepalive: still sent when the visitor leaves right away
    fetch(process.env.actiAppUrl + 'app/signupStep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, step }).toString(),
      keepalive: true
    }).catch(() => {})
  } catch (e) { /* counting must never get in the way of a signup */ }
}

const STOPS = {
  username_taken: 'stop_details',
  invalid_username: 'stop_details',
  invalid_email: 'stop_details',
  captcha_required: 'stop_captcha',
  captcha_failed: 'stop_captcha',
  captcha_unavailable: 'stop_captcha',
  promo_invalid: 'stop_limit',
  promo_paused: 'stop_limit',
  promo_daily_limit: 'stop_limit',
  promo_ip_limit: 'stop_limit',
  promo_ip_total: 'stop_limit',
  rate_limited: 'stop_limit'
}

/** The step for a refused signup, by the server's (or the form's) reason. */
export function stopStep (reason) {
  return STOPS[reason] || 'stop_other'
}
