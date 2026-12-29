<template>
  <div>
    <!-- Shown on every page until dismissed. It has to live here rather than in the
         login components, which tear themselves down on success. -->
    <SecurityNoticeBanner />
    <!-- Collects a private key for ONE signing operation; see utils/keyPrompt.js. Lives
         in the layout so any page or modal can request a key. -->
    <KeyPromptModal />
    <!-- "Hive Keychain was not detected" (plugins/keychain-missing.js): here so it shows on
         every page, including ones that render no error toasts of their own. -->
    <client-only>
      <notifications group="keychain-missing" position="top center" classes="vue-notification error" />
      <notifications group="key-text" position="top center" classes="vue-notification error" />
      <!-- "Actifit is for users 18 and over" (plugins/age-restriction.js) -->
      <notifications group="age-restricted" position="top center" classes="vue-notification error" />
    </client-only>
    <nuxt/>
  </div>
</template>

<script>
import { getCanonicalUrl } from '~/utils/seo'
import SecurityNoticeBanner from '~/components/SecurityNoticeBanner.vue'
import KeyPromptModal from '~/components/KeyPromptModal.vue'

export default {
  components: { SecurityNoticeBanner, KeyPromptModal },
  head () {
    const canonicalUrl = getCanonicalUrl(this.$route.path)

    return {
      // Apply the active locale's writing direction to <html> (Trello #162).
      // @nuxtjs/i18n knows each locale's `dir` (ar = rtl) but doesn't set it
      // itself; without this every Arabic page renders LTR.
      htmlAttrs: {
        lang: (this.$i18n && this.$i18n.locale) || 'en',
        dir: (this.$i18n && this.$i18n.localeProperties && this.$i18n.localeProperties.dir) || 'ltr'
      },
      link: [
        { hid: 'canonical', rel: 'canonical', href: canonicalUrl }
      ],
      meta: [
        { hid: 'url', property: 'og:url', content: canonicalUrl }
      ]
    }
  }
}
</script>
