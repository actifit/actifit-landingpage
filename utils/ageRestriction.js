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
  const headers = (init && init.headers) || (input && typeof input === 'object' ? input.headers : null)
  return hasSessionHeader(headers) && isActifitApi(urlOf(input), apiBase)
}

/**
 * Wrap `fetch` so a 403 { error: 'age_restricted' } on a session request to Actifit's API
 * calls `onRestricted` once. A later successful session request (someone signed in again)
 * re-arms it. The caller still gets the untouched response, so every other 403 is handled
 * exactly as before.
 */
export function guardFetch (fetchFn, onRestricted, { apiBase } = {}) {
  let fired = false
  return (input, init) =>
    fetchFn(input, init).then((res) => {
      if (res && isSessionRequest(input, init, apiBase)) {
        if (res.ok) {
          fired = false
        } else if (!fired && res.status === 403) {
          res.clone().json().then((body) => {
            if (!fired && body && body.error === AGE_RESTRICTED) {
              fired = true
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
