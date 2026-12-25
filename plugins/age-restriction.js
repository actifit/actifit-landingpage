// An account the API refuses as under 18 (403 { error: 'age_restricted' } on a session
// request) is signed out here and told why, once, on whatever page it is on.
// See utils/ageRestriction.js.
import Vue from 'vue'
import escapeHtml from '~/utils/escapeHtml'
import { guardFetch, signOutLocally } from '~/utils/ageRestriction'

export default ({ app, store }) => {
  window.fetch = guardFetch(window.fetch.bind(window), () => {
    signOutLocally(store)
    // toasts render HTML; it stays until closed. The support line is our own markup (links)
    const text = escapeHtml(app.i18n.t('age_restricted_notice')) + '<br>' + app.i18n.t('age_restricted_support')
    Vue.notify({ group: 'age-restricted', text, duration: -1 })
  }, { apiBase: process.env.actiAppUrl })
}
