// Holiday cosmetics (for now only the Snow Globe avatar frame).
//
// The bot API answers GET /activeCosmetics/<user> with a bare array such as
// [{ id: 'snow_globe', kind: 'frame', until: '<ISO date>' }], and [] for nobody.
// Cosmetics are only looks: they never change rewards.
//
// One request per user per page load, shared by every avatar of that user on screen.
// Any failure (network, non-2xx, a body that is not an array) counts as "no cosmetics"
// and is kept too, so a broken answer is not asked for again and again.

export const SNOW_GLOBE_ID = 'snow_globe'

const cache = new Map()

function normalizeUser (user) {
  if (typeof user !== 'string') return ''
  return user.trim().replace(/^@/, '').toLowerCase()
}

export function fetchActiveCosmetics (user, { baseUrl = process.env.actiAppUrl, fetchImpl } = {}) {
  const name = normalizeUser(user)
  if (!name) return Promise.resolve([])
  const hit = cache.get(name)
  if (hit) return hit

  const promise = Promise.resolve()
    .then(() => (fetchImpl || fetch)(baseUrl + 'activeCosmetics/' + encodeURIComponent(name)))
    .then(res => (res.ok ? res.json() : []))
    .then(body => (Array.isArray(body) ? body : []))
    .catch(() => [])
  cache.set(name, promise)
  return promise
}

// True when the list holds an unexpired frame with this id.
export function hasActiveFrame (list, id = SNOW_GLOBE_ID, now = Date.now()) {
  if (!Array.isArray(list)) return false
  return list.some(entry => {
    if (!entry || entry.id !== id || entry.kind !== 'frame') return false
    const until = Date.parse(entry.until)
    return Number.isFinite(until) && until > now
  })
}

export function clearCosmeticsCache () {
  cache.clear()
}
