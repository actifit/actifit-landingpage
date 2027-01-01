// The store module 'steemconnect': who is logged in, for every way to log in (Keychain, HiveAuth,
// posting key). The name is historical; many pages read it, so it stays.
const SESSION_KEYS = ['access_token', 'std_login', 'std_login_name', 'acti_login_method', '3s_access_token']

const endSession = (commit) => {
  SESSION_KEYS.forEach((key) => localStorage.removeItem(key))
  commit('logout')
  commit('setStdLogin', false)
  commit('setAccessToken', null)
}

const accountUrl = (route) => new URL(process.env.actiAppUrl + route + '/?user=' + localStorage.getItem('std_login_name') +
  '&bchain=' + (localStorage.getItem('cur_bchain') || ''))

// { account, rejected, status, error }: a Keychain session reads the public account data, the others ask
// with their token. Only the latter can be rejected.
const fetchAccount = async (accessToken) => {
  if (localStorage.getItem('acti_login_method') === 'keychain') {
    const json = await (await fetch(accountUrl('getAccountData'))).json()
    return { account: json && json.HIVE }
  }
  const res = await fetch(accountUrl('fetchUserData'), {
    headers: new Headers({ 'Content-Type': 'application/json', 'x-acti-token': 'Bearer ' + accessToken })
  })
  const outcome = await res.json()
  if (outcome.error || !outcome.success) return { rejected: true, status: res.status, error: outcome.error }
  return { account: outcome.userdata }
}

export default {
  namespaced: true,
  state: () => ({
    user: null, // { account }
    accessToken: null,
    stdLogin: false
  }),
  getters: {
    user: (state) => state.user,
    accessToken: (state) => state.accessToken,
    stdLogin: (state) => state.stdLogin
  },
  mutations: {
    login (state, user) { state.user = user },
    logout (state) { state.user = null },
    setAccessToken (state, accessToken) { state.accessToken = accessToken },
    setStdLogin (state, stdLogin) { state.stdLogin = stdLogin }
  },
  actions: {
    // Restores the session on page load. As before, the promise stays pending when there is no session
    // to restore or the request fails: pages that wait for it do so only for a logged-in user.
    login ({ commit, state }) {
      return new Promise(async (resolve, reject) => {
        try {
          const stdLogin = localStorage.getItem('std_login')
          if (state.user) {
            commit('setStdLogin', stdLogin)
            return resolve()
          }
          const accessToken = localStorage.getItem('access_token')
          if (!accessToken) return
          // a token without the rest of the session cannot be used
          if (!stdLogin) return localStorage.removeItem('access_token')

          const { account, rejected, status, error } = await fetchAccount(accessToken)
          if (rejected) {
            // Expired or revoked: clear it, or the stored posting key would be restored on every page
            // load with no logout left to clear it. A 5xx is a server problem, not a dead session.
            if (status < 500) endSession(commit)
            return reject(error)
          }
          if (account) {
            commit('setStdLogin', true)
            commit('login', { account })
            commit('setAccessToken', accessToken)
          }
          resolve()
        } catch (err) {
          console.log(err)
        }
      })
    },
    async refreshUser ({ commit }) {
      const accessToken = localStorage.getItem('access_token')
      if (!localStorage.getItem('std_login') || !accessToken) return
      const { account, rejected } = await fetchAccount(accessToken)
      if (rejected) return endSession(commit)
      if (account) {
        commit('setStdLogin', true)
        commit('login', { account })
      }
    },
    logout ({ commit }) {
      endSession(commit)
    }
  }
}
