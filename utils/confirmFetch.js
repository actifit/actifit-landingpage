/**
 * GET a gadget or friend confirm route of actifit-bot with the member's session, when there is
 * one. The transaction is already signed and sent at this point, so nothing about the session
 * may stop the call: no session, unreadable storage or an unusable value just sends it without.
 */
const USABLE = /^[\w.-]+$/ // a JWT; anything else could make fetch() throw on the header

function sessionHeaders () {
  try {
    const token = localStorage.getItem('access_token')
    return token && USABLE.test(token) ? { 'x-acti-token': 'Bearer ' + token } : null
  } catch (e) {
    return null
  }
}

/**
 * The login header makes the browser ask the server's permission first (a CORS preflight):
 *  - keepalive lets the call go on when the member leaves the page during that step;
 *  - when no answer came at all, perhaps only that step failed, so the call is sent once more
 *    without the header. Safe if the first one did arrive: the bot uses a transaction once.
 * No timeout on purpose: the server may look for a new transaction for over two minutes.
 */
export default async function confirmFetch (url) {
  const headers = sessionHeaders()
  if (!headers) return fetch(url)
  try {
    return await fetch(url, { headers, keepalive: true })
  } catch (e) {
    return fetch(url, { keepalive: true })
  }
}
