/**
 * Signed-challenge login, shared by components/LoginModal.vue and pages/login.vue.
 *
 * The server issues a single-use nonce plus the exact message to sign; the client returns
 * only a signature. The private posting key never leaves the browser.
 *
 * WHY THIS REPLACES THE OLD FLOWS
 *
 *   /loginAuth POSTed the user's raw private posting key to our servers. It was never
 *   forgeable -- the check is local key math -- but the key crossed the network and sat
 *   in our process memory for no functional reason.
 *
 *   /loginKeychain + /loginKeychainVerify compared a value derived from two PUBLIC inputs
 *   under a static server secret, so anyone holding that secret could mint a session for
 *   any account without holding a key at all.
 *
 * WHY A MIXIN RATHER THAN A COPY IN EACH FILE
 *
 *   These two components already carried near-duplicate login code, and they drifted:
 *   pages/login.vue's Keychain handler read `json.HIVE` where the API returns
 *   `json.userdata`, so Keychain login was broken there for every user while the modal
 *   worked. One implementation makes that class of divergence impossible.
 *
 * CONTRACT (actifit-bot #147)
 *   POST /loginChallenge {username}
 *     -> {success, nonce, message, expires_in}
 *   POST /loginVerify {username, nonce, signature, method, keeploggedin}
 *     -> {success, token, userdata, security_notice?}
 *     403 'Login request expired' once the nonce is spent or past its TTL.
 *
 * The consuming component must provide: error_proceeding, login_in_progress, error_msg,
 * keep_loggedin_val, and $t.
 */
import { isValidHiveAccountName } from '~/utils/hiveAccount'
import hive from '@hiveio/hive-js'
import { AGE_RESTRICTED } from '~/utils/ageRestriction'

const REQUEST_TIMEOUT_MS = 20000
// One quiet retry of /loginChallenge after a dropped connection or a 5xx: each try gets
// a fresh nonce, so repeating it is harmless, and a brief network blip no longer ends
// in an error. Not used for /loginVerify, whose nonce is single-use.
const CHALLENGE_RETRY_DELAY_MS = 1000
// Only a fast failure is worth repeating. A slow one (the proxy answers 503 after its own
// 15 s upstream timeout) would just double the wait before the same message.
const CHALLENGE_RETRY_IF_FASTER_THAN_MS = 5000

// A fetch that never got an answer: a network failure, not a slow or failing server.
// The 20s abort is excluded - that one means the server is too slow to answer.
// How long to wait for Keychain to answer its handshake. An extension that is locked
// or broken may never answer, which used to leave the Keychain button silent.
const KEYCHAIN_HANDSHAKE_TIMEOUT_MS = 3000

// hive-auth-wrapper's authenticate() never settles when the HAS websocket cannot
// connect (an assert inside an async Promise executor), which left the HiveAuth button
// spinning and, with the one-login-at-a-time guard, blocked every retry. Give up a
// little after HAS's own 60s request expiry.
export const HIVEAUTH_TIMEOUT_MS = 70000
export const HIVEAUTH_TIMEOUT = 'hiveauth_timeout'

const isConnectionFailure = (e) => !(e && e.name === 'AbortError')

// The login message actifit-bot asks us to sign.
//
// ONE LINE on purpose. Hive Keychain Mobile signs by pasting the message into a quoted
// JavaScript string, escaping quotes and backslashes but not line breaks, so a message
// with line breaks never gets signed: the Confirm button spins and login hangs, in its
// in-app browser and through HiveAuth alike.
// It is our own login text, never another site's, which is all this check is for.
const isLoginMessage = (message, username, nonce) =>
  message === 'Log in to actifit.io | user: ' + username + ' | nonce: ' + nonce

export default {
  methods: {
    // A password or key typed into the username box must not leave the browser.
    assertAccountName (username) {
      if (isValidHiveAccountName(username)) return true
      this.failLogin(this.$t('invalid_account_name'))
      return false
    },

    /**
     * Refuse a typed key that is actually the ACTIVE or OWNER key.
     *
     * Users paste the wrong key more often than you would think, and the consequences
     * are not symmetric: a posting key can post and vote, an active key can move funds,
     * an owner key can take the account. Someone typing an owner key into a web form has
     * made a much larger mistake than a failed login, and they will not find out from us
     * unless we tell them.
     *
     * hive.blog does the same check (condenser UserSaga.js): "This login gives owner or
     * active permissions and should not be used here."
     *
     * FAILS OPEN on any lookup problem. This guard protects the user from their own
     * slip, not us from an attacker — an attacker holding the owner key does not need to
     * get past a client-side check. Blocking login because a chain read failed would
     * trade a real outage for no security.
     */
    async assertPostingOnlyKey (username, wif) {
      if (!this.assertAccountName(username)) return false
      let pub
      try {
        pub = hive.auth.wifToPublic(wif)
      } catch (e) {
        return true // not a valid WIF at all; let the signer report that
      }
      let acct
      const controller = new AbortController()
      // Short on purpose: this is a courtesy check that fails open, so it must never be
      // the reason a login hangs. Neither this fetch nor the proxy's upstream call had
      // a timeout, so a stalled chain read used to stall typed-key login indefinitely.
      const timeoutId = setTimeout(() => controller.abort(), 8000)
      try {
        const res = await fetch('/api/proxy/getAccountData?user=' +
          encodeURIComponent(username) + '&bchain=HIVE', { signal: controller.signal })
        const json = await res.json()
        acct = json && (json.HIVE || json)
      } catch (e) {
        return true
      } finally {
        clearTimeout(timeoutId)
      }
      if (!acct || !acct.owner || !acct.active) return true

      const pubsOf = (auth) =>
        (auth && Array.isArray(auth.key_auths)) ? auth.key_auths.map((k) => k[0]) : []
      if (pubsOf(acct.owner).indexOf(pub) !== -1 || pubsOf(acct.active).indexOf(pub) !== -1) {
        this.failLogin(this.$t('posting_key_only_login'))
        return false
      }
      return true
    },

    // NEVER THROWS. Every failure is reported via failLogin and returns null. The callers
    // (Keychain and HiveAuth especially) are not wrapped in try/catch, so a throw here -
    // a network drop, the 20s abort, a non-JSON body - used to reject unhandled and leave
    // the spinner turning forever with no message. Fixing it once, here, covers them all.
    async requestLoginChallenge (username) {
      if (!this.assertAccountName(username)) return null
      let res = null
      let connectionFailed = false
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, CHALLENGE_RETRY_DELAY_MS))
        const controller = new AbortController()
        const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
        const started = Date.now()
        try {
          res = await fetch('/api/proxy/loginChallenge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username }),
            signal: controller.signal
          })
          connectionFailed = false
        } catch (e) {
          res = null
          connectionFailed = isConnectionFailure(e)
          if (!connectionFailed) break // timed out: the server is slow, do not wait again
        } finally {
          clearTimeout(timeoutId)
        }
        if (res && res.status < 500) break
        if (Date.now() - started > CHALLENGE_RETRY_IF_FASTER_THAN_MS) break
      }
      if (!res) {
        this.failLogin(this.$t(connectionFailed ? 'login_connection_problem' : 'login_service_unavailable'))
        return null
      }
      // 503 is the server saying "busy, try again", not "your credentials are wrong".
      // Reporting it as a credential failure is the same mistake that, during the
      // incident, told Keychain users their key was incorrect and sent them off
      // rotating keys that were perfectly fine.
      // ANY 5xx, not just 503. Cloudflare's own 502/504/52x come straight from the edge
      // and never reach the proxy code, so the proxy cannot translate them - and they
      // used to fall through to "your key is incorrect". Observed for real right after
      // the signed-challenge login deployed: login routes returned edge 504s, which
      // would have told every user caught in that window their key was wrong.
      if (res.status >= 500) {
        this.failLogin(this.$t('login_service_unavailable'))
        return null
      }
      const json = await res.json().catch(() => null)
      if (!res.ok || !json || !json.success || !json.nonce || !json.message) {
        this.failLogin(this.$t('login_error'))
        return null
      }

      // Refuse to sign anything that is not exactly our login message.
      //
      // Comparing is not the same as rebuilding: we still sign the server's string
      // verbatim, we just check it first. Without this the client signed WHATEVER the API
      // returned - silently, with no wallet prompt, on the typed-key path. A compromised
      // api.actifit.io (precisely this incident's threat model) could then use every
      // typed-key login as a signing oracle over arbitrary text, e.g. another Hive dApp's
      // login challenge. It cannot log in as someone else that way - the server binds the
      // key to the claimed user - but it can harvest signatures usable elsewhere.
      if (!/^[0-9a-f]{64}$/.test(json.nonce) || !isLoginMessage(json.message, username, json.nonce)) {
        console.error('Login challenge had an unexpected format; refusing to sign it.')
        this.failLogin(this.$t('login_error'))
        return null
      }
      return json
    },

    /**
     * Exchange a signature over the server's challenge for a session.
     *
     * `signFn` receives the server's message and returns a hex signature. Injecting the
     * signing step is what lets Keychain, a typed key and HiveAuth share one path: the
     * server sees the same proof shape whichever wallet produced it.
     *
     * The message is signed EXACTLY as returned. Never rebuild it client-side -- any
     * difference in whitespace or line endings signs different bytes, and the server
     * reports that as a failed login rather than a mismatch, so the cause is invisible.
     */
    async signedChallengeLogin (username, method, signFn) {
      // requestLoginChallenge reports its own failure, and reports it more precisely
      // than we could here — a 503 is "busy, try again", not a credential problem.
      // Re-reporting would overwrite that with the generic message.
      const challenge = await this.requestLoginChallenge(username)
      if (!challenge) { return null }

      let signature = null
      try {
        signature = await signFn(challenge.message)
      } catch (e) {
        // An invalid typed key throws here (signBufferSha256 asserts on it), as does a
        // wallet that rejects. Neither is worth a stack trace in the user's console.
        console.error('Login signing failed:', e && e.message)
      }
      if (!signature) {
        // A refused Keychain/HiveAuth prompt also lands here. It is not a bad credential,
        // but we cannot tell the cases apart from the callback alone.
        this.failLogin(this.$t('login_error'))
        return null
      }

      return await this.submitLoginVerify(username, challenge.nonce, signature, method)
    },

    // NEVER THROWS - same contract as requestLoginChallenge, same reason.
    async submitLoginVerify (username, nonce, signature, method) {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
      let res
      try {
        res = await fetch('/api/proxy/loginVerify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            nonce,
            signature,
            method,
            keeploggedin: this.keep_loggedin_val
          }),
          signal: controller.signal
        })
      } catch (e) {
        this.failLogin(this.$t(isConnectionFailure(e) ? 'login_connection_problem' : 'login_service_unavailable'))
        return null
      } finally {
        clearTimeout(timeoutId)
      }

      if (res.status >= 500) {
        this.failLogin(this.$t('login_service_unavailable'))
        return null
      }

      // The nonce is single-use with a short TTL, so a slow wallet prompt can outlive it.
      // Say that plainly rather than claiming the credentials were wrong -- during the
      // incident, a misleading "your key is incorrect" drove needless key resets.
      //
      // Matched on `message`, by prefix. The server answers
      //   403 {"success":false,"message":"Login request expired. Please try again."}
      // An earlier version compared `body.error === 'Login request expired'` - wrong field
      // AND wrong text - so it never matched, and an expired nonce showed "your key is
      // incorrect", the exact message this branch exists to stop showing.
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}))
        const msg = (body && typeof body.message === 'string') ? body.message : ''
        if (body && body.error === AGE_RESTRICTED) this.failLogin(this.$t('age_restricted_notice'))
        else if (/^Login request expired/i.test(msg)) this.failLogin(this.$t('login_request_expired'))
        else this.failLogin(this.$t('login_error'))
        return null
      }

      const json = await res.json().catch(() => null)
      if (!json) {
        this.failLogin(this.$t('login_service_unavailable'))
        return null
      }
      return json
    },

    // Is Hive Keychain installed and answering? Resolves true or false and never hangs:
    // with no extension, the old check never settled, so the button did nothing at all.
    verifyKeychain () {
      return new Promise((resolve) => {
        const keychain = typeof window !== 'undefined' && window.hive_keychain
        if (!keychain) {
          this.keychain_available = false
          resolve(false)
          return
        }
        const timer = setTimeout(() => resolve(false), KEYCHAIN_HANDSHAKE_TIMEOUT_MS)
        try {
          keychain.requestHandshake(() => {
            clearTimeout(timer)
            this.keychain = keychain
            this.keychain_available = true
            resolve(true)
          })
        } catch (e) {
          // a broken extension can throw here instead of answering
          clearTimeout(timer)
          resolve(false)
        }
      })
    },

    hiveauthAuthenticate (...args) {
      let timer
      const timeout = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(new Error(HIVEAUTH_TIMEOUT)), HIVEAUTH_TIMEOUT_MS)
      })
      return Promise.race([this.$HAS.authenticate(...args), timeout]).finally(() => clearTimeout(timer))
    },

    // Starts a typed-posting-key session from a successful /loginVerify answer. Shared by
    // pages/login.vue and pages/signup.vue (which logs a new account in with the posting
    // key it just made, so an ad visitor goes straight back to the challenge).
    startPostingSession (json, postingKey) {
      localStorage.setItem('actiToken', json.token)
      this.$store.commit('setStdLoginUser', true)
      this.$store.commit('setChatPostingKey', postingKey)
      localStorage.setItem('access_token', json.token)
      localStorage.setItem('std_login', true)
      localStorage.setItem('std_login_name', json.userdata.name)
      localStorage.setItem('acti_login_method', '')
      this.$store.commit('steemconnect/login', { account: json.userdata })
    },

    failLogin (msg) {
      this.error_proceeding = true
      this.login_in_progress = false
      this.error_msg = msg
    }
  }
}
