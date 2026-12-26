/**
 * Why an AFIT gadget / product buy failed, in words the user can act on.
 *
 * actifit-bot's buy routes (/buyGadget*, /buyMultiGadget*, /processBuyOrder) answer
 * {error: <text>} with a specific reason (a purchase-rule refusal adds {reason, product_id},
 * the reason codes of /productBuyCheck), and the multi-buy answers
 * {error, delivered: [ids]} when only the first items were delivered. The server tries to
 * give back the AFIT of the rest, but that can fail; only `refunded: true` (once the
 * server sends it) lets us tell the user they were not charged for them. The buy flows
 * used to show one generic error for all of these and only log the reason.
 *
 * Known server texts map to our own translation keys; anything else falls back to the
 * generic error. The server's text is never returned as-is: the one exception, the
 * key-rotation gate message (its instruction is the point), comes back HTML-escaped,
 * because errorProceed is rendered with v-html. The result is safe for v-html.
 *
 * Kept out of the components so it can be unit-tested (jest cannot load them well).
 */

import escapeHtml from './escapeHtml'
import { cleanReferrer } from './arenaInvite'

// actifit-bot app.js AFIT_BUSY_ERROR (the per-account AFIT lock is held)
export const AFIT_BUSY_ERROR = 'Another AFIT transaction for this account is being processed. Please try again in a moment.'

const INSUFFICIENT = /not have enough AFIT funds/i
const BUSY = /AFIT transaction for this account is being processed/i
// gadgetDeliveryError() / gadgetAfitPrice() in buyGadgets(): refused before any AFIT is taken
const UNAVAILABLE = /^(Product not found|Product is not an in-game gadget|Product cannot be bought|Product price is not valid)/i

// actifit-bot /productBuyCheck and buy-route refusal reasons (gadget_rules.js ERRORS) -> our translation keys
const CHECK_REASONS = {
  inactive: 'gadget_buy_unavailable',
  ended: 'gadget_buy_unavailable',
  no_sale_window: 'gadget_buy_unavailable',
  not_found: 'gadget_buy_unavailable',
  invalid: 'gadget_buy_unavailable',
  not_started: 'gadget_buy_not_started',
  sold_out: 'cannot_buy_none_available',
  max_per_user: 'gadget_buy_max_per_user',
  requirements: 'cannot_buy_reqts_not_filled',
  requirements_unavailable: 'gadget_buy_check_failed'
}
const knownReason = (o) => typeof o.reason === 'string' && Object.prototype.hasOwnProperty.call(CHECK_REASONS, o.reason)

/**
 * @param outcome     the route's JSON reply
 * @param t           translate function (key -> text)
 * @param gateMessage optional (outcome) -> key-rotation gate text or null ($gateMessage)
 * @param products    optional products the order held. A purchase-rule refusal
 *                    ({reason, product_id}) gets the reason's text, prefixed with the
 *                    refused product's name (escaped) when it is one of these
 */
export function gadgetBuyErrorText (outcome, t, gateMessage, products) {
  const o = outcome || {}
  const gate = typeof gateMessage === 'function' ? gateMessage(o) : null
  if (gate) return escapeHtml(gate)
  if (Array.isArray(o.delivered) && o.delivered.length > 0) {
    return t(o.refunded === true ? 'gadget_buy_partial_delivery' : 'gadget_buy_partial_check_balance')
  }
  if (knownReason(o)) {
    const product = (Array.isArray(products) ? products : []).find((p) => p && String(p._id) === String(o.product_id))
    return (product ? escapeHtml(product.name) + ': ' : '') + gadgetCheckText(o, t)
  }
  const err = typeof o.error === 'string' ? o.error : ''
  if (INSUFFICIENT.test(err)) return t('gadget_buy_insufficient_afit')
  if (BUSY.test(err)) return t('gadget_buy_busy')
  if (UNAVAILABLE.test(err)) return t('gadget_buy_unavailable')
  return t('error_performing_operation')
}

/**
 * The product a buy route (or /productBuyCheck) refused on its purchase rules
 * ({reason, product_id}, nothing delivered), so the cart can offer to take it out; null for
 * any other failure, and for requirements_unavailable (a check that could not run, not a
 * reason to drop the item).
 */
export function refusedProductId (outcome) {
  const o = outcome || {}
  if (Array.isArray(o.delivered) && o.delivered.length > 0) return null
  if (!knownReason(o) || o.reason === 'requirements_unavailable') return null
  return o.product_id == null || o.product_id === '' ? null : String(o.product_id)
}

/**
 * Why /productBuyCheck refused a buy, from its reason code (never the server's text, so
 * it is safe for v-html). An unknown reason gets the generic error.
 */
export function gadgetCheckText (verdict, t) {
  return t(verdict && knownReason(verdict) ? CHECK_REASONS[verdict.reason] : 'error_performing_operation')
}

/**
 * The cart after a partial multi-buy: the delivered items are paid for, so they leave the
 * cart (a retry must not buy them again). `delivered` is the first N items in cart order;
 * each delivered id removes ONE matching entry - the store's removeCartEntry would drop
 * every duplicate of an id, including ones that were not delivered.
 */
export function cartAfterPartialDelivery (entries, delivered) {
  const rest = Array.isArray(entries) ? entries.slice() : []
  for (const id of (Array.isArray(delivered) ? delivered : [])) {
    const i = rest.findIndex((e) => e && String(e._id) === String(id))
    if (i !== -1) rest.splice(i, 1)
  }
  return rest
}

/**
 * GET /productBuyCheck for one product, giving up after 8s. Resolves to the verdict
 * ({ok} or {ok:false, reason, error}); throws when the check could not run.
 */
export async function fetchBuyCheck (baseUrl, user, productId, timeoutMs = 8000) {
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null
  try {
    const res = await fetch(baseUrl + 'productBuyCheck/' + encodeURIComponent(user) + '/' +
      encodeURIComponent(productId), ctrl ? { signal: ctrl.signal } : undefined)
    const verdict = await res.json()
    if (!verdict || typeof verdict.ok !== 'boolean') throw new Error('unexpected reply')
    return verdict
  } finally {
    if (timer) clearTimeout(timer)
  }
}

// actifit-bot activation refusals (activationPlan / activeCapCheck in app.js), by reason or
// fixed server text -> our translation keys
const ACTIVATE_REASONS = { friend_required: 'gift_friend_required', already_active: 'gadget_already_active', max_active: 'gadget_max_active' }
const ACTIVATE_TEXTS = [
  [/given cannot be gifted on/i, 'gift_cannot_regift'],
  [/Friend account name is not valid/i, 'gift_friend_invalid'],
  [/User & friend cannot be the same account/i, 'Cannot_use_same_account']
]

/** Why switching a gadget on failed (never the server's text, so it is safe for v-html). */
export function gadgetActivateErrorText (outcome, t) {
  const o = outcome || {}
  if (typeof o.reason === 'string' && Object.prototype.hasOwnProperty.call(ACTIVATE_REASONS, o.reason)) return t(ACTIVATE_REASONS[o.reason])
  const err = typeof o.error === 'string' ? o.error : ''
  for (const [re, key] of ACTIVATE_TEXTS) if (re.test(err)) return t(key)
  return t('error_performing_operation')
}

/**
 * Switching on a gift_pair gadget (e.g. Frosty Friend): a copy the user BOUGHT is shared with
 * a friend (required), a copy they RECEIVED switches on alone. `rows` = the user's rows of it.
 * show: offer the friend field; required: it must be filled in.
 */
export function giftFriendNeed (product, rows) {
  if (!product || product.gift_pair !== true) return { show: false, required: false }
  const bought = (Array.isArray(rows) ? rows : []).filter((r) => r && r.status === 'bought')
  const own = bought.some((r) => r.source !== 'gift')
  const received = bought.some((r) => r.source === 'gift')
  return { show: own, required: own && !received }
}

/** A typed friend's name as a Hive account name (no leading @, lower case), or '' when it is not one. */
export function cleanFriendName (value) {
  return cleanReferrer(String(value == null ? '' : value).trim().replace(/^@+/, ''))
}
