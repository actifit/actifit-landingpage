import { ownEntry } from '~/utils/arenaCatalog'

/**
 * The most that stacked gadgets may add to one report, per boost kind ("AFIT:unit"). The voter
 * applies these limits and the API serves them; nothing here is a limit of its own. Without them
 * (an older API, a failed read) every function below says nothing, and the market looks as before.
 *
 * A gadget over the limit is not applied and loses no uses: it waits for a report with room.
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
const boostsOf = p => (p && p.benefits && Array.isArray(p.benefits.boosts)) ? p.benefits.boosts : []
const isConditional = boosts => boosts.some(b => b.boost_condition)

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
 * What the user's active gadgets do on their next report, in the voter's order: their own
 * first, then those a friend points at them.
 * Returns { states: { <gadget row id>: 'boosting' | 'waiting' }, used: { <kind>: amount } }.
 * After a gadget whose boosts are not known here, or that depends on a condition, 'boosting' is
 * no longer certain and is left out; 'waiting' still holds.
 */
export function boostStates (active, products, caps) {
  const out = { states: {}, used: {} }
  if (!active || !Object.keys(caps || {}).length) return out
  const byId = new Map((products || []).map(p => [String(p._id), p]))
  const seen = new Set()
  let certain = true
  const rows = active.own.map(r => [r, 'self']).concat(active.benefic.map(r => [r, 'friend']))
  for (const [row, side] of rows) {
    const id = String(row._id)
    if (seen.has(id)) continue
    seen.add(id)
    const product = byId.get(String(row.gadget))
    if (!product || isConditional(boostsOf(product))) {
      certain = false
      continue
    }
    const state = apply(boostsOf(product), side, out.used, caps)
    if (state === 'waiting' || (state && certain)) out.states[id] = state
  }
  return out
}

// The boost that would make one more copy of `product` wait, given what is in use; else null.
export function wouldWaitFor (product, used, caps) {
  const boosts = boostsOf(product)
  if (isConditional(boosts) || apply(boosts, 'self', { ...used }, caps) !== 'waiting') return null
  return boosts.find(b => b.boost_beneficiary === 'self' && capOf(b, caps) !== null) || null
}
