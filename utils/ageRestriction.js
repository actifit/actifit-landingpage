/**
 * Actifit is for users 18 and over. The API (actifit-bot) refuses an account it knows
 * belongs to someone younger:
 *  - signup (/app/signupQuote, /app/signupWithKeys): 403 { reason: 'age_restricted' }
 *  - login (/loginVerify, /loginAuth, after the key or signature is checked) and every
 *    session route (x-acti-token): 403 { error: 'age_restricted' }
 *    (/loginChallenge never refuses: it only keeps the age signal for /loginVerify)
 * The site never asks for an age; it only reacts to these answers. The login form shows its
 * own message (mixins/signedChallengeLogin.js); the guard below signs out a session the API
 * refuses.
 */
export const AGE_RESTRICTED = 'age_restricted'

const SESSION_HEADER = 'x-acti-token'
const PROXY_PATH = '/api/proxy/'

// headers as the site and the Fetch API pass them: a Headers object, [name, value] pairs or
// a plain object
function hasSessionHeader (headers) {
  if (!headers) return false
  if (typeof headers.has === 'function') return headers.has(SESSION_HEADER)
  if (Array.isArray(headers)) return headers.some((h) => Array.isArray(h) && String(h[0]).toLowerCase() === SESSION_HEADER)
  return Object.keys(headers).some((name) => name.toLowerCase() === SESSION_HEADER)
}

function headersOf (input, init) {
  return (init && init.headers) || (input && typeof input === 'object' ? input.headers : null)
}

function urlOf (input) {
  return input && typeof input === 'object' && typeof input.url === 'string' ? input.url : String(input)
}

// Actifit's API (`apiBase`, the site's actiAppUrl) or the site's own /api/proxy/: a token
// sent anywhere else is not ours, and its answer must not sign anyone out
function isActifitApi (url, apiBase) {
  const here = typeof window !== 'undefined' ? window.location.href : 'http://localhost/'
  try {
    const u = new URL(url, here)
    if (typeof window !== 'undefined' && u.origin === window.location.origin && u.pathname.startsWith(PROXY_PATH)) return true
    if (!apiBase) return false
    const base = new URL(apiBase, here)
    return u.origin === base.origin && u.pathname.startsWith(base.pathname)
  } catch (e) {
    return false
  }
}

/** A request to Actifit's API that carries the login session (from fetch's arguments). */
export function isSessionRequest (input, init, apiBase) {
  return hasSessionHeader(headersOf(input, init)) && isActifitApi(urlOf(input), apiBase)
}

// the session token a request sent, without its 'Bearer ' prefix ('' when none)
function sentToken (input, init) {
  const headers = headersOf(input, init)
  let v = null
  if (!headers) return ''
  if (typeof headers.get === 'function') v = headers.get(SESSION_HEADER)
  else if (Array.isArray(headers)) { const h = headers.find((x) => Array.isArray(x) && String(x[0]).toLowerCase() === SESSION_HEADER); v = h && h[1] }
  else { const k = Object.keys(headers).find((name) => name.toLowerCase() === SESSION_HEADER); v = k && headers[k] }
  return typeof v === 'string' ? v.replace(/^Bearer\s+/i, '').trim() : ''
}

const storedToken = () => {
  try {
    return (localStorage.getItem('access_token') || '').replace(/^Bearer\s+/i, '').trim()
  } catch (e) {
    return ''
  }
}

/**
 * Wrap `fetch` so a 403 { error: 'age_restricted' } on a session request to Actifit's API
 * calls `onRestricted`, once per refused token, and only while that token is still the
 * signed-in one (a late answer for an account that has since signed out must not sign out
 * the next one). The caller still gets the untouched response, so every other 403 is
 * handled exactly as before.
 */
export function guardFetch (fetchFn, onRestricted, { apiBase, currentToken = storedToken } = {}) {
  let lastRefused = ''
  return (input, init) =>
    fetchFn(input, init).then((res) => {
      if (res && res.status === 403 && isSessionRequest(input, init, apiBase)) {
        const token = sentToken(input, init)
        if (token && token !== lastRefused && token === currentToken()) {
          res.clone().json().then((body) => {
            // the login library may already have removed this token by now (it does on its own
            // 403): still ours, unless another account has signed in meanwhile
            if (body && body.error === AGE_RESTRICTED && token !== lastRefused && ['', token].includes(currentToken())) {
              lastRefused = token
              onRestricted()
            }
          }).catch(() => {})
        }
      }
      return res
    })
}

// the site's logout (components/UserMenu.vue proceedLogout)
export function signOutLocally (store) {
  store.commit('setStdLoginUser', false)
  localStorage.removeItem('std_login')
  localStorage.removeItem('std_login_name')
  return store.dispatch('steemconnect/logout')
}
