import { getProductPurchaseCurrencies } from './marketPricing'

export function getGadgetLevelClass(level) {
  const normalizedLevel = Number(level)
  return [1, 2, 3].includes(normalizedLevel) ? `gadget-level-${normalizedLevel}` : ''
}

/**
 * Where an event product (specialevent) is in its sale window, by the server's rule
 * (actifit-bot gadget_rules.js): sale_start inclusive (none = already started), sale_end
 * exclusive, and an event product with no sale_end is not sold.
 * Answers 'on_sale', 'upcoming' or 'ended'.
 */
export function eventSaleState(product, now = Date.now()) {
  // a reward-only gadget is never on sale: no "until" tag, no on-sale banner
  if (product && product.reward_only === true) return 'ended'
  const start = product && product.sale_start ? Date.parse(product.sale_start) : NaN
  const end = product && product.sale_end ? Date.parse(product.sale_end) : NaN
  // an unreadable start is refused by the server ('inactive'), so it is not on sale here either
  if (product && product.sale_start && !Number.isFinite(start)) return 'ended'
  if (Number.isFinite(start) && now < start) return 'upcoming'
  if (!Number.isFinite(end) || now >= end) return 'ended'
  return 'on_sale'
}

/**
 * The event products, one group per event (product.event, ignoring case and punctuation):
 * [{ key (unique, safe in a DOM id), event, endsAt (ms, the latest sale_end, or null),
 * onSale (an item is on sale now), items }]. Events on sale first, then the one ending first.
 */
export function groupEventProducts(products, now = Date.now()) {
  const groups = new Map()
  for (const product of Array.isArray(products) ? products : []) {
    if (!product || !product.specialevent) continue
    const event = String(product.event || '').trim() || 'Event'
    const key = event.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'event'
    const group = groups.get(key) || { key, event, endsAt: null, onSale: false, items: [] }
    const end = product.sale_end ? Date.parse(product.sale_end) : NaN
    if (Number.isFinite(end) && (group.endsAt === null || end > group.endsAt)) group.endsAt = end
    if (eventSaleState(product, now) === 'on_sale') group.onSale = true
    group.items.push(product)
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => (b.onSale - a.onSale) ||
    ((a.endsAt === null) - (b.endsAt === null)) || ((a.endsAt || 0) - (b.endsAt || 0)))
}

/**
 * The last day an event product is on sale, for labels ("until 5 Jan"): sale_end is
 * exclusive, so a 6 Jan 00:00 UTC end means the 5th is the last day. Fixed locale and UTC,
 * so the server render and the browser agree. '' when there is no end.
 */
export function eventLastDay(endsAt) {
  const end = typeof endsAt === 'number' ? endsAt : Date.parse(endsAt)
  if (!Number.isFinite(end)) return ''
  return new Date(end - 1).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export function filterMarketProducts(products, currentFilter, currentStatus, gadgetStats, currentCurrency, searchQuery, buyabilityContext, now = Date.now()) {
  if (!Array.isArray(products)) {
    return []
  }

  const normalizedSearch = String(searchQuery || '').trim().toLowerCase()

  return products.filter(product => {
    if (!product || (currentFilter && product.type !== currentFilter)) {
      return false
    }
    // an event product is listed while on sale, and always to whoever owns a copy (they
    // switch it on from here)
    if (product.specialevent && eventSaleState(product, now) !== 'on_sale' &&
        getGadgetOwnership(gadgetStats, product._id).total <= 0) {
      return false
    }
    // a reward-only gadget has no purchase currency, but its owner still finds their copy
    if (currentCurrency && !getProductPurchaseCurrencies(product).includes(currentCurrency) &&
        !(product.reward_only === true && getGadgetOwnership(gadgetStats, product._id).total > 0)) {
      return false
    }
    if (normalizedSearch) {
      const searchableText = [
        product.name,
        product.description,
        product.provider,
        product.provider_name
      ].filter(Boolean).join(' ').toLowerCase()
      if (!searchableText.includes(normalizedSearch)) {
        return false
      }
    }
    if (!currentStatus) {
      return true
    }

    const state = getProductMarketState(product, {
      ...(buyabilityContext || {}),
      gadgetStats: buyabilityContext && buyabilityContext.gadgetStats
        ? buyabilityContext.gadgetStats
        : gadgetStats
    })
    if (currentStatus === 'active' || currentStatus === 'activated') {
      return state === 'activated'
    }
    if (currentStatus === 'inactive' || currentStatus === 'bought') {
      return state === 'bought'
    }
    if (currentStatus === 'available' || currentStatus === 'unavailable') {
      return state === currentStatus
    }
    return true
  })
}

export function getProductMarketState(product, context = {}) {
  if (!product) {
    return 'unavailable'
  }

  if (product.type === 'ingame') {
    const ownership = getGadgetOwnership(context.gadgetStats, product._id)
    if (ownership.active > 0) {
      return 'activated'
    }
    if (ownership.inactive > 0) {
      return 'bought'
    }
  }

  if (product.type === 'real' && Array.isArray(context.realProducts)) {
    const owned = context.realProducts.some(entry => (
      entry && String(entry.gadget) === String(product._id)
    ))
    if (owned) {
      return 'bought'
    }
  }

  return isProductBuyable(product, context) ? 'available' : 'unavailable'
}

export function isProductBuyable(product, context = {}) {
  if (!product) {
    return false
  }
  // given as a reward (Sleigh Bell, Spotlight Star), never sold
  if (product.reward_only === true) {
    return false
  }

  const inventoryManaged = product.type === 'ingame' || product.type === 'real'
  if (inventoryManaged && Number(product.count) <= 0) {
    return false
  }

  const requirements = Array.isArray(product.requirements)
    ? product.requirements.filter(requirement => requirement && requirement.item)
    : []
  if (requirements.length === 0) {
    return true
  }

  return requirements.every(requirement => {
    const item = String(requirement.item).trim().toLowerCase()
    if (item === 'user rank') {
      return Number(context.userRank) >= Number(requirement.level)
    }
    if (item === 'afit') {
      return Number(context.userTokens) >= Number(requirement.count)
    }
    if (typeof requirement.met === 'boolean') {
      return requirement.met
    }
    // Finishing an Arena round: only the bot can tell (Product.vue arenaReqtMet sets
    // requirement.met from its buy check). Never look it up as a gadget name.
    if (item === 'arena challenge') {
      return false
    }

    const catalog = Array.isArray(context.products) ? context.products : []
    const prerequisite = catalog.find(candidate => (
      candidate &&
      String(candidate.name || '').trim().toLowerCase() === item &&
      Number(candidate.level) === Number(requirement.level)
    ))
    if (!prerequisite || !Array.isArray(context.gadgetStats)) {
      return false
    }

    const consumed = context.gadgetStats.reduce((total, entry) => {
      if (!entry || !entry._id ||
          String(entry._id.gadget) !== String(prerequisite._id) ||
          String(entry._id.status || '').trim().toLowerCase() !== 'consumed') {
        return total
      }
      const count = Number(entry.count)
      return Number.isFinite(count) && count > 0 ? total + count : total
    }, 0)
    return consumed >= Number(requirement.count)
  })
}

export function getGadgetOwnership(gadgetStats, gadgetId) {
  const ownership = { active: 0, inactive: 0, total: 0 }
  if (!Array.isArray(gadgetStats) || gadgetId == null) {
    return ownership
  }

  gadgetStats.forEach(entry => {
    if (!entry || !entry._id || String(entry._id.gadget) !== String(gadgetId)) {
      return
    }

    const status = String(entry._id.status || '').trim().toLowerCase()
    const count = Number(entry.count)
    if (!Number.isFinite(count) || count <= 0) {
      return
    }

    if (status === 'active') {
      ownership.active += count
      ownership.total += count
    } else if (status === 'bought' || status === 'inactive' || status === 'deactivated') {
      ownership.inactive += count
      ownership.total += count
    }
  })

  return ownership
}

export function getOwnedGadgetProducts(products, gadgetStats) {
  if (!Array.isArray(products)) {
    return []
  }

  return products.filter(product => (
    product &&
    product.type === 'ingame' &&
    getGadgetOwnership(gadgetStats, product._id).total > 0
  ))
}

/* the market snows while a winter-season event (Christmas, Winter, New Year) is on sale */
export function isSnowyEvent(event) {
  return /christmas|xmas|winter|new year/i.test(String(event || ''))
}
