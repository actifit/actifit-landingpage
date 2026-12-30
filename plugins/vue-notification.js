import Vue           from 'vue'
import DOMPurify     from 'dompurify'
import Notifications from 'vue-notification'

Vue.use(Notifications)

// A notification shows its title and text as HTML, and they can hold text that is not ours (a link,
// a name, a node's answer). Only plain formatting is left, whoever calls it.
const RULES = { ALLOWED_TAGS: ['b', 'strong', 'i', 'em', 'br'], ALLOWED_ATTR: [], ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false }
// the under-18 notice (age-restriction.js, our own text) says where to write
const LINK_RULES = { ...RULES, ALLOWED_TAGS: [...RULES.ALLOWED_TAGS, 'a'], ALLOWED_ATTR: ['href', 'target', 'rel'] }
const clean = (value, rules = RULES) => (value === undefined || value === null ? value : DOMPurify.sanitize(String(value), rules))

export function safeNotify (notify) {
  const safe = function (params) {
    if (typeof params === 'string') return notify.call(this, clean(params))
    if (!params || typeof params !== 'object') return undefined
    return notify.call(this, { ...params, title: clean(params.title), text: clean(params.text, params.group === 'age-restricted' ? LINK_RULES : RULES) })
  }
  safe.close = notify.close
  return safe
}

Vue.notify = safeNotify(Vue.notify)
Vue.prototype.$notify = safeNotify(Vue.prototype.$notify)
