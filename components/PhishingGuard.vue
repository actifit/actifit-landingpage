<template>
  <div v-if="flagged" class="phishing-guard" :class="{ 'phishing-guard--inset': inset }" role="note">
    <p class="phishing-guard__notice">
      <i class="fas fa-shield-halved" aria-hidden="true"></i>
      {{ $t('phishing_hidden_notice', [author]) }}
    </p>
    <button type="button" class="btn btn-sm btn-outline-secondary" @click="revealed = !revealed">
      {{ revealed ? $t('phishing_hide_text') : $t('phishing_show_text') }}
    </button>
    <!-- interpolated, never v-html: the text cannot render links, images or markup -->
    <p v-if="revealed" class="phishing-guard__text">{{ plainText }}</p>
  </div>
  <div v-else>
    <slot></slot>
  </div>
</template>

<script>
// Shows a post or comment by an account on @hiveio's phishing blacklist behind a warning
// (utils/phishingAccounts.js). The reader can still read the text - many listed accounts
// are hacked, not malicious - but only as plain text with its web addresses broken.
import { isPhishingAccount, loadPhishingAccounts, defangedText } from '~/utils/phishingAccounts'

export default {
  name: 'PhishingGuard',
  props: {
    author: { type: String, default: '' },
    body: { type: String, default: '' },
    // extra side margin, inside a modal whose body has no padding of its own
    inset: { type: Boolean, default: false },
  },
  data () {
    return { revealed: false }
  },
  computed: {
    flagged () { return isPhishingAccount(this.author) },
    plainText () { return this.revealed ? defangedText(this.body) : '' },
  },
  watch: {
    author () { this.revealed = false },
  },
  mounted () {
    loadPhishingAccounts()
  },
}
</script>

<style scoped>
.phishing-guard {
  border: 1px solid #e0a800;
  border-radius: 6px;
  background: #fff8e1;
  color: #5c4400;
  padding: 10px 12px;
  margin: 6px 0;
}
.phishing-guard--inset {
  margin: 12px 16px;
}
.phishing-guard__notice {
  margin: 0 0 8px;
  font-weight: 600;
}
.phishing-guard__text {
  margin: 10px 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-weight: normal;
}
</style>
