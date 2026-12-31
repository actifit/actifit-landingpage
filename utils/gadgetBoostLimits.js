import { ownEntry } from '~/utils/arenaCatalog'

/**
 * The most that stacked gadgets may add to one report, per boost kind ("AFIT:unit"). The voter
 * applies these limits and the API serves them; nothing here is a limit of its own. Without them
 * (an older API, a failed read) every function below says nothing, and the market looks as before.
 *
 * A boost over the limit is not applied: its gadget waits for a report with room.
 */
export async function fetchBoostCaps (apiUrl) {
  try {
    const res = await fetch(apiUrl + 'gadgetBoostCaps')
    const body = res.ok ? await res.json() : null
    return (body && body.caps && typeof body.caps === 'object') ? body.caps : {}
  } catch (e) { return {} }
}

export async function fetchActiveGadgets (apiUrl, user) {
  try {
    const res = await fetch(apiUrl + 'activeGadgetsByUser/' + encodeURIComponent(user))
    const body = res.ok ? await res.json() : null
    return body && Array.isArray(body.own) && Array.isArray(body.benefic) ? body : null
  } catch (e) { return null }
}

const kindOf = b => b.boost_unit + ':' + b.boost_type
const boostsOf = p => (p && p.benefits && Array.isArray(p.benefits.boosts)) ? p.benefits.boosts.filter(Boolean) : []

// As the voter counts it: the amount, or the midpoint of a range.
function amountOf (b) {
  const n = parseFloat(b.boost_amount)
  if (Number.isFinite(n)) return n
  return (parseFloat(b.boost_min_amount) + parseFloat(b.boost_max_amount)) / 2 || 0
}

export function capOf (boost, caps) {
  const cap = boost && ownEntry(caps || {}, kindOf(boost))
  return Number.isFinite(cap) ? cap : null
}

// "+150% AFIT", "+20 User Rank"
export function capLabel (boost, caps) {
  const cap = capOf(boost, caps)
  if (cap === null) return ''
  return '+' + cap + (/percent/.test(boost.boost_type) ? '%' : '') + ' ' + boost.boost_unit
}

// Adds a gadget's boosts for `side` ('self' | 'friend') to `used`. Each kind is all or nothing.
// 'boosting' when any kind fits, 'waiting' when none does, null when it has none for this side.
function apply (boosts, side, used, caps) {
  let state = null
  for (const b of boosts) {
    const amount = amountOf(b)
    if (b.boost_beneficiary !== side || amount <= 0) continue
    const cap = capOf(b, caps)
    const now = used[kindOf(b)] || 0
    if (cap !== null && now + amount > cap + 1e-9) {
      state = state || 'waiting'
    } else {
      used[kindOf(b)] = now + amount
      state = 'boosting'
    }
  }
  return state
}

/**
 * What the user's active gadgets do on their next report: { <gadget row id>: 'boosting' | 'waiting' }.
 * In the voter's order: their own rows as the API lists them, then those a friend points at them.
 * A gadget not listed here, or one that depends on a condition, may or may not use up room, so
 * nothing is said about the rows after it.
 */
export function boostStates (active, products, caps) {
  const states = {}
  if (!active || !Object.keys(caps || {}).length) return states
  const byId = new Map((products || []).filter(Boolean).map(p => [String(p._id), p]))
  const used = {}
  const seen = new Set()
  const rows = active.own.map(r => [r, 'self']).concat(active.benefic.map(r => [r, 'friend']))
  for (const [row, side] of rows) {
    if (!row || seen.has(String(row._id))) continue
    seen.add(String(row._id))
    const boosts = boostsOf(byId.get(String(row.gadget)))
    if (!byId.has(String(row.gadget)) || boosts.some(b => b.boost_condition)) break
    const state = apply(boosts, side, used, caps)
    if (state) states[row._id] = state
  }
  return states
}

/**
 * The boost that would wait if `product` were switched on now, else null. `copy` is the user's
 * switched-off copy: it takes its own place among their rows (ids grow with time), which can be
 * before active ones. Without one, a new copy comes after all their own.
 */
export function wouldWaitFor (product, copy, active, products, caps) {
  if (!product || !active) return null
  const id = copy ? String(copy._id) : 'new'
  const own = active.own.filter(r => r && String(r._id) !== id)
  const next = copy ? own.findIndex(r => String(r._id) > id) : -1
  own.splice(next < 0 ? own.length : next, 0, { _id: id, gadget: product._id })
  if (boostStates({ own, benefic: active.benefic }, products, caps)[id] !== 'waiting') return null
  return boostsOf(product).find(b => b.boost_beneficiary === 'self' && capOf(b, caps) !== null) || null
}

// A gadget that also boosts a friend is used up by the friend's reports even while it waits here.
export function waitsForFree (product) {
  return !boostsOf(product).some(b => b.boost_beneficiary === 'friend')
}
