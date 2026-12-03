/**
 * The website server's copy of @hiveio's phishing blacklist, for the server render of a post
 * page: a listed author's page is served without its text, description or image, so a shared
 * link shows no bait in its preview.
 *
 * The list itself lives on the Actifit API (GET <ACTI_API_URL>/phishingAccounts, see
 * actifit-bot's phishing_accounts.js), the one source for the website and both apps. Browsers
 * read it from there directly (utils/phishingAccounts.js); this copy is refreshed from it at
 * most every 10 minutes and kept in memory, so page renders never wait on the API. If the API
 * cannot be reached, the last good copy is used, and with none yet nothing is flagged (fail
 * open).
 *
 * Loaded once by nuxt.config.js. The post page reaches isFlagged() through globalThis: the
 * page is bundled separately, and a require there would also pull this file into the browser
 * bundle.
 */
const axios = require('axios')

const TTL_MS = 10 * 60 * 1000
const RETRY_MS = 60 * 1000 // after a failed refresh, before asking the API again
const CALL_MS = 8 * 1000
const MAX_ACCOUNTS = 2000
const SAFE_NAME = /^[a-z][a-z0-9.-]{1,14}[a-z0-9]$/

const listUrl = () => (process.env.ACTI_API_URL || 'https://api.actifit.io').replace(/\/?$/, '/') + 'phishingAccounts'

const http = axios.create({ maxContentLength: 2 * 1024 * 1024 })
// a hard deadline (axios's `timeout` only bounds the gap between packets on Node)
let get = async (url) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CALL_MS)
  try { return await http.get(url, { signal: controller.signal }) } finally { clearTimeout(timer) }
}

const freshState = () => ({ set: new Set(), loadedAt: 0, failedAt: 0, loading: null })
let current = freshState()

async function fetchList () {
  const { data } = await get(listUrl())
  if (!data || !Array.isArray(data.accounts)) throw new Error('no accounts in the answer')
  const names = new Set()
  for (const name of data.accounts) {
    if (typeof name === 'string' && SAFE_NAME.test(name)) names.add(name)
    if (names.size >= MAX_ACCOUNTS) break
  }
  return names
}

// Starts a refresh when one is due and returns it (it never rejects); null when none is due.
function refreshIfDue (now = Date.now()) {
  const s = current
  if (s.loading) return s.loading
  if (s.loadedAt && now - s.loadedAt < TTL_MS) return null
  if (now - s.failedAt < RETRY_MS) return null
  s.loading = fetchList()
    .then((names) => {
      s.set = names
      s.loadedAt = now
      s.failedAt = 0
    })
    .catch((err) => {
      console.log('phishing accounts: refresh failed - ' + (err && err.message))
      s.failedAt = now
    })
    .finally(() => { s.loading = null })
  return s.loading
}

// Only the very first load (nothing loaded or tried yet) is waited for, up to waitMs; a
// routine refresh, or retries while the API is down, never delay a page.
async function isFlagged (name, waitMs = 1500) {
  const s = current
  const cold = !s.loadedAt && !s.failedAt
  const pending = refreshIfDue()
  if (pending && cold && waitMs > 0) {
    let timer
    await Promise.race([pending, new Promise((resolve) => { timer = setTimeout(resolve, waitMs) })])
    clearTimeout(timer)
  }
  return typeof name === 'string' && current.set.has(name)
}

module.exports = { isFlagged }
// for the server render of a post page, which cannot require this file (see the page)
globalThis.__actifitIsPhishingAccount = isFlagged
module.exports._test = {
  refreshIfDue, listUrl,
  reset: () => { current = freshState() },
  setGet: (fn) => { get = fn },
  constants: { TTL_MS, RETRY_MS },
}
