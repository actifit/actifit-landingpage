<template>
  <section class="arena-spot" :class="{ 'is-highlight': highlight }" aria-labelledby="arena-spot-title">
    <h2 id="arena-spot-title" class="arena-spot__title"><i class="fas fa-star" aria-hidden="true"></i> {{ $t('Arena_Spotlight_Title') }}</h2>
    <p v-if="replyUrl" class="arena-spot__ok" role="status">
      <i class="fas fa-check-circle" aria-hidden="true"></i> {{ $t('Arena_Spotlight_Done') }}
      <a :href="replyUrl" target="_blank" rel="noopener noreferrer">{{ $t('Arena_Share_View') }}</a>
    </p>
    <template v-else>
      <p class="arena-spot__body">{{ $t('Arena_Spotlight_Body') }}</p>
      <form class="arena-spot__form" @submit.prevent="post">
        <label class="arena-spot__label" for="arena-spot-container">{{ $t('Arena_Share_Where') }}</label>
        <select id="arena-spot-container" v-model="container" class="arena-spot__select" :disabled="posting">
          <option v-for="c in containers" :key="c.account" :value="c.account">{{ c.label }}</option>
        </select>
        <label class="arena-spot__label" for="arena-spot-text">{{ $t('Arena_Share_Message') }}</label>
        <textarea id="arena-spot-text" v-model="text" class="arena-spot__text" rows="4" maxlength="2000" :placeholder="$t('Arena_Spotlight_Placeholder')" :disabled="posting"></textarea>
        <p v-if="!enough" class="arena-spot__hint">{{ $t('Arena_Spotlight_Min_Words', { n: minWords }) }}</p>
        <p v-if="error" class="arena-spot__error" role="alert">{{ error }}</p>
        <div class="arena-spot__actions">
          <button type="submit" class="arena-spot__post" :disabled="posting || !enough">
            <i v-if="posting" class="fas fa-circle-notch fa-spin" aria-hidden="true"></i>
            {{ posting ? $t('Arena_Share_Posting') : $t('Arena_Share_Post') }}
          </button>
        </div>
      </form>
    </template>
  </section>
</template>

<script>
  import hive from '@hiveio/hive-js'
  import {
    SHARE_CONTAINERS, DEFAULT_SHARE_CONTAINER, sharePermlink, buildShareComment, shareReplyUrl, pickContainerPost
  } from '~/utils/arenaShare'
  import { SPOTLIGHT_MIN_WORDS, spotlightWordCount, buildSpotlightMeta, spotlightStorageKey } from '~/utils/arenaSpotlight'

  // The Spotlight composer for a drawn winner (the page decides eligibility from
  // GET /arena/spotlight/:id). Same signing path and containers as the check-in
  // share; the text starts empty on purpose: the bot only votes a reply with the
  // winner's own words in it.
  export default {
    name: 'ArenaSpotlightShare',
    props: {
      ch: { type: Object, required: true },
      username: { type: String, required: true },
      highlight: { type: Boolean, default: false }
    },
    data () {
      return {
        containers: SHARE_CONTAINERS,
        container: DEFAULT_SHARE_CONTAINER,
        text: '',
        posting: false,
        error: '',
        replyUrl: '',
        minWords: SPOTLIGHT_MIN_WORDS,
        // A retry re-sends the same permlink under the same parent (an edit, never a
        // duplicate). Reset when the container changes.
        permlink: '',
        parent: null
      }
    },
    computed: {
      storageKey () {
        return spotlightStorageKey(this.ch.id, this.username)
      },
      enough () {
        return spotlightWordCount(this.text) >= SPOTLIGHT_MIN_WORDS
      }
    },
    watch: {
      container () {
        this.permlink = ''
        this.parent = null
      },
      storageKey () {
        this.error = ''
        this.readPosted()
      }
    },
    mounted () {
      this.readPosted()
    },
    methods: {
      readPosted () {
        let saved = null
        try { saved = localStorage.getItem(this.storageKey) } catch (e) { saved = null }
        this.replyUrl = saved && /^https:\/\//.test(saved) ? saved : ''
      },
      async latestContainerPost (account) {
        const posts = await hive.api.callAsync('bridge.get_account_posts', { sort: 'posts', account, limit: 5 })
        return pickContainerPost(posts, account)
      },
      async post () {
        if (this.posting || !this.enough) return
        this.error = ''
        if (this.$keychainMissing && this.$keychainMissing()) { this.error = this.$t('Arena_Spotlight_Failed'); return }
        this.posting = true
        const container = this.container
        const permlink = this.permlink || sharePermlink(container, Date.now())
        this.permlink = permlink
        try {
          if (!this.parent) {
            const parent = await this.latestContainerPost(container)
            if (!parent) { this.error = this.$t('Arena_Share_No_Thread'); return }
            this.parent = parent
          }
          const version = this.$config && this.$config.appVersion
          const params = buildShareComment({
            author: this.username,
            parent: this.parent,
            body: this.text.trim() + ' #actifit',
            meta: buildSpotlightMeta(this.ch, version),
            permlink
          })
          const res = await this.$processTrxFunc('comment', params, false)
          if (res && res.success) {
            this.replyUrl = shareReplyUrl(container, this.username, permlink)
            try { localStorage.setItem(this.storageKey, this.replyUrl) } catch (e) { /* remembered for this view only */ }
            this.$emit('posted', this.replyUrl)
            return
          }
          if (res && res.cancelled) return
          this.error = (res && typeof res.error === 'string' && res.error) || this.$t('Arena_Spotlight_Failed')
        } catch (e) {
          this.error = this.$t('Arena_Spotlight_Failed')
        } finally {
          this.posting = false
        }
      }
    }
  }
</script>

<style scoped>
  .arena-spot { margin-top: 16px; padding: 14px 16px; border-radius: 12px; background: #fff8e6; border: 2px solid #f5c04a; }
  .arena-spot.is-highlight { box-shadow: 0 0 0 4px rgba(227, 19, 55, 0.25); }
  .arena-spot__title { font-size: 1.05rem; font-weight: 800; color: #7a4b00; margin: 0 0 6px; }
  .arena-spot__title i { color: #e0a100; }
  .arena-spot__body { color: #4b3a14; font-size: 0.92rem; margin: 0 0 10px; }
  .arena-spot__label { display: block; font-size: 0.8rem; font-weight: 700; color: #4b5563; margin: 0 0 4px; }
  .arena-spot__select, .arena-spot__text { display: block; width: 100%; border: 1px solid #d1d5db; border-radius: 8px; padding: 6px 8px; font-size: 0.9rem; margin-bottom: 10px; background: #fff; }
  .arena-spot__text { resize: vertical; }
  .arena-spot__hint { font-size: 0.8rem; color: #6b7280; margin: -4px 0 10px; }
  .arena-spot__error { background: #fdecef; color: #b0102b; border-radius: 8px; padding: 8px 10px; font-size: 0.85rem; margin: 0 0 10px; }
  .arena-spot__actions { display: flex; justify-content: flex-end; }
  .arena-spot__post { background: #e31337; border: 0; color: #fff; font-weight: 700; padding: 7px 16px; border-radius: 8px; }
  .arena-spot__post:disabled { opacity: 0.6; }
  .arena-spot__post:focus-visible, .arena-spot__ok a:focus-visible { outline: 2px solid #e31337; outline-offset: 2px; }
  .arena-spot__ok { background: #e9f7ef; color: #1a8f4c; border-radius: 10px; padding: 10px 12px; font-size: 0.9rem; margin: 0; }
  .arena-spot__ok a { color: #1a8f4c; font-weight: 700; text-decoration: underline; margin-left: 4px; }
</style>
