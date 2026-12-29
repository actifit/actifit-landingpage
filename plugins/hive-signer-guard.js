// Stops Hive Keychain and HiveAuth from signing a Blurt-meant action on Hive.
// See utils/hiveSignerGuard.js for what is refused and why.
import Vue from 'vue'
import hive from '@hiveio/hive-js'
import blurt from '@blurtfoundation/blurtjs'
import { guardKeychain, guardHiveAuth, guardKeyText } from '~/utils/hiveSignerGuard'
import escapeHtml from '~/utils/escapeHtml'

const CHAIN_NAMES = { BLURT: 'Blurt', STEEM: 'Steem' }

export default ({ app }) => {
  const refuse = (chain) => {
    // the toast renders HTML; the chain comes from localStorage
    const message = app.i18n.t('signer_hive_only').replace('_CHAIN_', () => CHAIN_NAMES[chain] || escapeHtml(chain))
    if (Vue.notify) Vue.notify({ group: 'error', text: message, position: 'top center', duration: 10000 })
    return message
  }

  // a private key or password inside something about to be published
  const refuseKey = () => {
    const message = app.i18n.t('key_in_text')
    // a container of its own in the layout, so that it shows on every page
    if (Vue.notify) Vue.notify({ group: 'key-text', text: escapeHtml(message), duration: 10000 })
    return message
  }

  guardHiveAuth(Vue.prototype.$HAS, localStorage, refuse, refuseKey)
  // account_update (the password page) sends the profile text back as it already is on chain: refusing
  // it would stop somebody whose profile holds a key from changing that key
  const newText = ([tx]) => tx && Array.isArray(tx.operations) && tx.operations.filter((op) => !op || op[0] !== 'account_update')
  for (const chain of [hive, blurt]) guardKeyText(chain.broadcast, 'send', newText, refuseKey)
  guardKeyText(Vue.prototype.$steemconnect, 'broadcast', ([operations]) => operations, refuseKey)

  const guard = (keychain) => guardKeychain(keychain, localStorage, refuse, refuseKey)
  guard(window.hive_keychain)
  // The extension adds window.hive_keychain itself, usually before the site's scripts run but
  // not always (a slow extension, Keychain installed mid-session, a mobile in-app browser), and
  // a provider can replace it. Wrap whatever is assigned, whenever it is assigned.
  try {
    let current = window.hive_keychain
    Object.defineProperty(window, 'hive_keychain', {
      configurable: true,
      enumerable: true,
      get: () => current,
      set: (value) => { current = value; guard(value) },
    })
  } catch (e) {
    console.warn('Keychain guard: cannot watch window.hive_keychain', e)
  }
  // in case it was defined in a way the trap cannot see
  const retry = () => guard(window.hive_keychain)
  window.addEventListener('load', retry)
  setTimeout(retry, 1500)
  setTimeout(retry, 5000)
  // and right before any user action, ahead of the site's handlers (capture phase): `click`
  // and `submit` too, since screen readers and voice control send a bare click.
  for (const type of ['pointerdown', 'keydown', 'click', 'submit']) {
    document.addEventListener(type, retry, { capture: true, passive: true })
  }
}
