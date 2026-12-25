// Holiday cosmetics (for now only the Snow Globe avatar frame).
//
// The bot API answers GET /activeCosmetics/<user> with a bare array such as
// [{ id: 'snow_globe', kind: 'frame', until: '<ISO date>' }], and [] for nobody.
// Cosmetics are only looks: they never change rewards.
//
// One request per user, shared by every avatar of that user on screen. A good answer is
// reused for a few minutes (so a buyer sees their frame soon after, without a reload);
// a failure (network, non-2xx, a body that is not an array) counts as "no cosmetics" for
// that call and is dropped at once, like utils/sharedFetch.js, so it is asked again on
// the next mount and never in a loop.

export const SNOW_GLOBE_ID = 'snow_globe'

const TTL_MS = 5 * 60 * 1000
const MAX_ENTRIES = 500

const cache = new Map()

function normalizeUser (user) {
  if (typeof user !== 'string') return ''
  return user.trim().replace(/^@+/, '').toLowerCase()
}

export function fetchActiveCosmetics (user, { baseUrl = process.env.actiAppUrl, fetchImpl } = {}) {
  const name = normalizeUser(user)
  if (!name) return Promise.resolve([])
  const now = Date.now()
  const hit = cache.get(name)
  if (hit && now - hit.at < TTL_MS) return hit.promise

  let entry = null
  const fail = () => {
    if (cache.get(name) === entry) cache.delete(name)
    return []
  }
  const promise = Promise.resolve()
    .then(() => (fetchImpl || fetch)(baseUrl + 'activeCosmetics/' + encodeURIComponent(name)))
    .then(res => {
      if (!res.ok) throw new Error('HTTP ' + res.status)
      return res.json()
    })
    .then(body => (Array.isArray(body) ? body : fail()))
    .catch(fail)
  entry = { promise, at: now }
  cache.delete(name) // re-insert at the end: eviction drops the earliest-fetched entry
  cache.set(name, entry)
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value)
  return promise
}

// True when the list holds an unexpired frame with this id.
export function hasActiveFrame (list, id = SNOW_GLOBE_ID, now = Date.now()) {
  if (!Array.isArray(list)) return false
  return list.some(entry => {
    if (!entry || entry.id !== id || entry.kind !== 'frame' || typeof entry.until !== 'string') return false
    const until = Date.parse(entry.until)
    return Number.isFinite(until) && until > now
  })
}

export function clearCosmeticsCache () {
  cache.clear()
}
