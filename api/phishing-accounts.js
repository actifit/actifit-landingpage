/**
 * GET /api/phishing-accounts - the accounts on @hiveio's public blacklist, as
 * {"accounts": ["name", ...]}.
 *
 * @hiveio keeps that list for front ends to hide: accounts spreading phishing and fake
 * "airdrop" links, most of them hacked accounts. They are added automatically and taken
 * off again once the owner resecures the account. Actifit shows their posts and comments
 * behind a warning (components/PhishingGuard.vue).
 *
 * The list is read from Hive (bridge.get_follow_list) at most every 10 minutes and kept in
 * memory, so page views never turn into Hive calls. Only valid account names are kept;
 * nothing else from the list (its descriptions) is passed on. If Hive cannot be reached
 * the last good copy is served, and with none yet an empty list: content is then shown
 * normally (fail open), never blocked.
 *
 * The server render of a post page uses isFlagged() too, through globalThis: the page is
 * bundled separately from this server middleware, and a require there would also pull
 * this file into the browser bundle.
 */
const axios = require('axios')

const OBSERVER = 'hiveio'
const NODES = ['https://hiveapi.actifit.io', 'https://api.hive.blog']
const TTL_MS = 10 * 60 * 1000
const RETRY_MS = 60 * 1000 // after a failed refresh, before trying Hive again
const CALL_MS = 8 * 1000
const MAX_ACCOUNTS = 2000
const SAFE_NAME = /^[a-z][a-z0-9.-]{1,14}[a-z0-9]$/

const http = axios.create({ maxContentLength: 2 * 1024 * 1024 })
// a hard deadline (axios's `timeout` only bounds the gap between packets on Node)
let post = async (url, body) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), CALL_MS)
  try { return await http.post(url, body, { signal: controller.signal }) } finally { clearTimeout(timer) }
}

const freshState = () => ({ names: [], set: new Set(), loadedAt: 0, failedAt: 0, loading: null })
let current = freshState()

async function fetchList () {
  let lastErr
  for (const node of NODES) {
    try {
      const { data } = await post(node, {
        jsonrpc: '2.0',
        method: 'bridge.get_follow_list',
        params: { observer: OBSERVER, follow_type: 'blacklisted' },
        id: 1,
      })
      if (data && Array.isArray(data.result)) {
        const names = new Set()
        for (const item of data.result) {
          const name = item && item.name
          if (typeof name === 'string' && SAFE_NAME.test(name)) names.add(name)
          if (names.size >= MAX_ACCOUNTS) break
        }
        return [...names]
      }
      lastErr = new Error((data && data.error && data.error.message) || 'no result')
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr
}

// Starts a refresh when one is due and returns it (it never rejects); null when none is due.
function refreshIfDue (now = Date.now()) {
  const s = current
  if (s.loading) return s.loading
  if (s.loadedAt && now - s.loadedAt < TTL_MS) return null
  if (now - s.failedAt < RETRY_MS) return null
  s.loading = fetchList()
    .then((names) => {
      s.names = names
      s.set = new Set(names)
      s.loadedAt = now
      s.failedAt = 0
    })
    .catch((err) => {
      console.log('phishing-accounts: refresh failed - ' + (err && err.message))
      s.failedAt = now
    })
    .finally(() => { s.loading = null })
  return s.loading
}

// The current list. Only the very first load (nothing loaded or tried yet) is waited for,
// up to waitMs; a routine refresh, or retries while Hive is down, never delay a request.
async function currentAccounts (waitMs = 0) {
  const s = current
  const cold = !s.loadedAt && !s.failedAt
  const pending = refreshIfDue()
  if (pending && cold && waitMs > 0) {
    let timer
    await Promise.race([pending, new Promise((resolve) => { timer = setTimeout(resolve, waitMs) })])
    clearTimeout(timer)
  }
  return current.names
}

async function isFlagged (name, waitMs = 1500) {
  await currentAccounts(waitMs)
  return typeof name === 'string' && current.set.has(name)
}

async function handler (req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405
    res.setHeader('Allow', 'GET, HEAD')
    return res.end()
  }
  const accounts = await currentAccounts(3000)
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  // never let a cache keep the empty fallback once Hive is back
  res.setHeader('Cache-Control', current.loadedAt ? 'public, max-age=300' : 'no-store')
  res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ accounts }))
}

module.exports = handler
module.exports.isFlagged = isFlagged
// for the server render of a post page, which cannot require this file (see the page)
globalThis.__actifitIsPhishingAccount = isFlagged
module.exports._test = {
  currentAccounts, refreshIfDue,
  reset: () => { current = freshState() },
  setPost: (fn) => { post = fn },
  constants: { TTL_MS, RETRY_MS, OBSERVER },
}
