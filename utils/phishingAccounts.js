// Accounts on @hiveio's public blacklist: phishing and fake-airdrop spreaders, mostly
// hacked accounts. Their posts and comments are shown behind a warning by
// components/PhishingGuard.vue.
//
// One reactive copy for the whole tab, loaded from the Actifit API's /phishingAccounts, the
// list the apps use too (it reads Hive at most every 10 minutes). Until it arrives, or if it
// cannot be loaded, nothing is flagged: content is shown normally (fail open).

import Vue from 'vue'
import { fetchJsonShared } from '~/utils/sharedFetch'

const TTL_MS = 10 * 60 * 1000

const RETRY_MS = 60 * 1000 // after a failed load, before asking again

const state = Vue.observable({ accounts: {} })
let lastJson = null
let failedAt = 0

// Every guard calls this as it mounts; it is cheap. The shared fetch answers from one
// request per 10 minutes, an unchanged answer is not applied again (which would re-render
// every guard), and after a failure nothing is asked for a minute.
export function loadPhishingAccounts () {
  if (typeof window === 'undefined') return Promise.resolve()
  if (failedAt && Date.now() - failedAt < RETRY_MS) return Promise.resolve()
  // started inside a promise, so even a synchronous failure (no fetch) stays fail-open
  return Promise.resolve()
    .then(() => fetchJsonShared(process.env.actiAppUrl + 'phishingAccounts', TTL_MS))
    .then((json) => {
      failedAt = 0
      if (json === lastJson) return
      lastJson = json
      const list = json && Array.isArray(json.accounts) ? json.accounts : []
      const next = {}
      for (const name of list) if (typeof name === 'string') next[name] = true // names checked by the API
      state.accounts = next
    })
    .catch(() => { failedAt = Date.now() }) // fail open
}

// for tests
export function resetPhishingAccounts () {
  state.accounts = {}
  lastJson = null
  failedAt = 0
}

export function isPhishingAccount (name) {
  return typeof name === 'string' && state.accounts[name] === true
}

// A flagged post's text, shown on request: no HTML, and its web addresses broken
// (hxxps://) so they are neither links nor something to copy and paste by mistake.
export function defangedText (body) {
  return String(body || '')
    .replace(/<[^>]*>?/g, ' ')
    .replace(/(h)tt(ps?):\/\//gi, '$1xx$2://')
    // bare addresses too (hive-claim.net/airdrop, www.x.com): the dot before each part
    .replace(/([a-z0-9-])\.(?=[a-z]{2,24}\b)/gi, '$1[.]')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}
