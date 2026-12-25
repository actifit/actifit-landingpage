/**
 * Actifit is for users 18 and over. The API (actifit-bot) refuses an account it knows
 * belongs to someone younger:
 *  - signup (/app/signupQuote, /app/signupWithKeys): 403 { reason: 'age_restricted' }
 *  - login (/loginChallenge, /loginVerify, /loginAuth) and every session route
 *    (x-acti-token): 403 { error: 'age_restricted' }
 * The site never asks for an age; it only reacts to these answers.
 */
export const AGE_RESTRICTED = 'age_restricted'

const LOGIN_ROUTE = /\/login(Challenge|Verify|Auth)\b/

// does this request carry the login session? the site passes headers as a Headers or an object
function hasSessionToken (init) {
  const headers = init && init.headers
  if (!headers) return false
  if (typeof headers.has === 'function') return headers.has('x-acti-token')
  return Object.keys(headers).some((name) => name.toLowerCase() === 'x-acti-token')
}

export function isSessionRequest (url, init) {
  return LOGIN_ROUTE.test(String(url)) || hasSessionToken(init)
}

/**
 * Wrap `fetch` so a 403 { error: 'age_restricted' } on a login or session request calls
 * `onRestricted` once. The caller still gets the untouched response, so every other 403
 * is handled exactly as before.
 */
export function guardFetch (fetchFn, onRestricted) {
  let fired = false
  return (input, init) =>
    fetchFn(input, init).then((res) => {
      if (!fired && res.status === 403 && isSessionRequest(input, init)) {
        res.clone().json().then((body) => {
          if (!fired && body && body.error === AGE_RESTRICTED) {
            fired = true
            onRestricted()
          }
        }).catch(() => {})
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
