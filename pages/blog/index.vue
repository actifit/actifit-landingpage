<template>
  <div>
    <NavbarBrand />

    <main class="container pt-5 mt-5 pb-5 blog">
      <header class="blog-head">
        <h1 class="blog-head__title">{{ $t('Blog_Title') }}</h1>
        <p class="blog-head__intro">{{ $t('Blog_Intro') }}</p>
      </header>

      <div v-if="!cards.length" class="blog-empty" role="status">
        <p>{{ failed ? $t('Blog_Failed') : $t('Blog_Empty') }}</p>
        <button v-if="failed" type="button" class="blog-more" :disabled="loading" @click="retry">
          <i class="fas fa-redo" aria-hidden="true"></i> {{ $t('Blog_Retry') }}
        </button>
      </div>

      <template v-else>
        <!-- the newest article, large -->
        <article class="blog-featured">
          <nuxt-link :to="featured.url" class="blog-featured__link">
            <div class="blog-featured__media">
              <img v-if="featured.image" :src="thumb(featured.image, 1200)" alt="" />
            </div>
            <div class="blog-featured__body">
              <p class="blog-meta">{{ dateLabel(featured.created) }} · {{ $t('Blog_Read_Time', { n: featured.minutes }) }}</p>
              <h2 class="blog-featured__title">{{ featured.title }}</h2>
              <p class="blog-featured__excerpt">{{ featured.excerpt }}</p>
              <span class="blog-read">{{ $t('Blog_Read') }} <i class="fas fa-arrow-right" aria-hidden="true"></i></span>
            </div>
          </nuxt-link>
        </article>

        <div class="blog-grid">
          <article v-for="c in rest" :key="c.permlink" class="blog-card">
            <nuxt-link :to="c.url" class="blog-card__link">
              <div class="blog-card__media">
                <img v-if="c.image" :src="thumb(c.image, 640)" alt="" loading="lazy" />
              </div>
              <div class="blog-card__body">
                <p class="blog-meta">{{ dateLabel(c.created) }} · {{ $t('Blog_Read_Time', { n: c.minutes }) }}</p>
                <h2 class="blog-card__title">{{ c.title }}</h2>
                <p class="blog-card__excerpt">{{ c.excerpt }}</p>
              </div>
            </nuxt-link>
          </article>
        </div>

        <p v-if="failed" class="blog-error" role="alert">{{ $t('Blog_Failed') }}</p>
        <div v-if="hasMore" class="text-center">
          <button type="button" class="blog-more" :disabled="loading" @click="loadMore">
            <i v-if="loading" class="fas fa-circle-notch fa-spin" aria-hidden="true"></i> {{ $t('Blog_Load_More') }}
          </button>
        </div>
      </template>
    </main>

    <Footer />
  </div>
</template>

<script>
  import axios from 'axios'
  import NavbarBrand from '~/components/NavbarBrand'
  import Footer from '~/components/Footer'
  import { BLOG_NODES, BLOG_PAGE_SIZE, blogCards, blogPageParams, mergeCards } from '~/utils/blog'

  const BUDGET_MS = 6000 // the whole lookup, both nodes together
  const NODE_MS = 3000 // one node's share, so a slow first node still leaves the next one time

  // One page of articles after `cursor` (the last raw post seen), as cards, plus the
  // next cursor and whether Hive returned a full page (so there may be more). Tries
  // each node in turn within one hard deadline: axios's own timeout only bounds the
  // gap between packets on Node, so a trickling node could hold a server render open.
  // The deadline is a timer race plus an axios cancel token, not AbortController:
  // Nuxt runs page code on the server in a VM context that has no AbortController.
  function withDeadline (request, ms, cancel) {
    let timer
    const late = new Promise((resolve, reject) => {
      timer = setTimeout(() => { cancel(); reject(new Error('deadline')) }, ms)
    })
    return Promise.race([request, late]).finally(() => clearTimeout(timer))
  }

  async function fetchBlogPage (cursor) {
    const deadline = Date.now() + BUDGET_MS
    let lastErr = new Error('no time left')
    for (const [i, node] of BLOG_NODES.entries()) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      const left = i < BLOG_NODES.length - 1 ? Math.min(remaining, NODE_MS) : remaining
      const source = axios.CancelToken.source()
      try {
        const body = { jsonrpc: '2.0', method: 'bridge.get_account_posts', params: blogPageParams(cursor), id: 1 }
        const { data } = await withDeadline(axios.post(node, body, { cancelToken: source.token, timeout: left }), left, () => source.cancel('deadline'))
        if (data && Array.isArray(data.result)) {
          const last = data.result[data.result.length - 1]
          return {
            cards: blogCards(data.result),
            cursor: last && typeof last.permlink === 'string' ? { permlink: last.permlink } : null,
            full: data.result.length >= BLOG_PAGE_SIZE
          }
        }
        lastErr = new Error('no result')
      } catch (e) {
        lastErr = e
      }
    }
    throw lastErr
  }

  // Actifit blog (Trello #209): @actifit.social's long-form articles, rendered on the
  // server so the list and its links are in the HTML crawlers get.
  export default {
    components: { NavbarBrand, Footer },
    async asyncData () {
      // never rejects: a Hive outage renders the empty state with a retry, not an error page
      try {
        const page = await fetchBlogPage(null)
        return { cards: page.cards, cursor: page.cursor, hasMore: page.full, failed: false }
      } catch (e) {
        return { cards: [], cursor: null, hasMore: false, failed: true }
      }
    },
    data () {
      return { cards: [], cursor: null, hasMore: false, failed: false, loading: false }
    },
    head () {
      const title = this.$t('Blog_Title') + ' | Actifit.io'
      const desc = this.$t('Blog_Intro')
      const meta = [
        { hid: 'description', name: 'description', content: desc },
        { hid: 'ogtitle', property: 'og:title', content: title },
        { hid: 'ogdescription', property: 'og:description', content: desc },
        { hid: 'ogtype', property: 'og:type', content: 'website' }
      ]
      if (this.featured && this.featured.image) meta.push({ hid: 'ogimage', property: 'og:image', content: this.thumb(this.featured.image, 1200) })
      return { title, meta }
    },
    computed: {
      featured () {
        return this.cards[0] || null
      },
      rest () {
        return this.cards.slice(1)
      }
    },
    methods: {
      dateLabel (ms) {
        try {
          return new Date(ms).toLocaleDateString(this.$i18n && this.$i18n.locale ? this.$i18n.locale : 'en', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
        } catch (e) {
          return new Date(ms).toISOString().slice(0, 10)
        }
      },
      // resized through Hive's image proxy, which serves every post image on the site
      thumb (url, width) {
        return 'https://images.hive.blog/' + width + 'x0/' + url
      },
      async loadMore () {
        if (this.loading) return
        this.loading = true
        this.failed = false
        try {
          const page = await fetchBlogPage(this.cursor)
          this.cards = mergeCards(this.cards, page.cards)
          this.hasMore = page.full && !!page.cursor && page.cursor.permlink !== (this.cursor && this.cursor.permlink)
          this.cursor = page.cursor
        } catch (e) {
          this.failed = true
        } finally {
          this.loading = false
        }
      },
      async retry () {
        this.loading = true
        try {
          const page = await fetchBlogPage(null)
          this.cards = page.cards
          this.cursor = page.cursor
          this.hasMore = page.full
          this.failed = false
        } catch (e) {
          this.failed = true
        } finally {
          this.loading = false
        }
      }
    }
  }
</script>

<style scoped>
  .blog { max-width: 1140px; }
  .blog-head { text-align: center; max-width: 680px; margin: 0 auto 36px; }
  .blog-head__title { font-size: 2.4rem; font-weight: 800; color: #1f2430; margin-bottom: 10px; text-wrap: balance; }
  .blog-head__intro { font-size: 1.05rem; color: #5c6270; line-height: 1.55; margin: 0; }
  .blog-meta { font-size: 0.78rem; font-weight: 600; letter-spacing: 0.03em; text-transform: uppercase; color: #8a8f9c; margin: 0 0 8px; font-variant-numeric: tabular-nums; }

  .blog-featured { margin-bottom: 40px; }
  .blog-featured__link { display: grid; grid-template-columns: 3fr 2fr; gap: 32px; align-items: center; color: inherit; text-decoration: none; }
  .blog-featured__link:hover { text-decoration: none; color: inherit; }
  .blog-featured__media { aspect-ratio: 16 / 9; border-radius: 14px; overflow: hidden; background: #f3eef0; }
  .blog-featured__media img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.3s ease; }
  .blog-featured__link:hover img { transform: scale(1.02); }
  .blog-featured__title { font-size: 1.9rem; font-weight: 800; color: #1f2430; line-height: 1.2; margin: 0 0 12px; text-wrap: balance; }
  .blog-featured__link:hover .blog-featured__title { color: #e31337; }
  .blog-featured__excerpt { font-size: 1rem; color: #4b5563; line-height: 1.6; margin: 0 0 16px; }
  .blog-read { font-weight: 700; color: #e31337; }

  .blog-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px 24px; margin-bottom: 36px; }
  .blog-card__link { display: flex; flex-direction: column; height: 100%; color: inherit; text-decoration: none; }
  .blog-card__link:hover { text-decoration: none; color: inherit; }
  .blog-card__media { aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: #f3eef0; margin-bottom: 14px; }
  .blog-card__media img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.3s ease; }
  .blog-card__link:hover img { transform: scale(1.03); }
  .blog-card__title { font-size: 1.15rem; font-weight: 800; color: #1f2430; line-height: 1.3; margin: 0 0 8px; }
  .blog-card__link:hover .blog-card__title { color: #e31337; }
  .blog-card__excerpt { font-size: 0.92rem; color: #5c6270; line-height: 1.55; margin: 0; }

  .blog-featured__link:focus-visible, .blog-card__link:focus-visible, .blog-more:focus-visible { outline: 2px solid #e31337; outline-offset: 4px; border-radius: 12px; }
  .blog-more { background: #fff; border: 2px solid #e31337; color: #e31337; font-weight: 700; padding: 10px 24px; border-radius: 10px; }
  .blog-more:hover { background: #fdecef; }
  .blog-more:disabled { opacity: 0.6; }
  .blog-empty { text-align: center; color: #6b7280; padding: 48px 0; }
  .blog-error { text-align: center; color: #b0102b; font-size: 0.9rem; }

  .dark-mode .blog-head__title, .dark-mode .blog-featured__title, .dark-mode .blog-card__title { color: #f3f4f6; }
  .dark-mode .blog-head__intro, .dark-mode .blog-featured__excerpt, .dark-mode .blog-card__excerpt, .dark-mode .blog-empty { color: #c7cbd3; }
  .dark-mode .blog-meta { color: #9ca3af; }
  .dark-mode .blog-featured__media, .dark-mode .blog-card__media { background: #2a2a2a; }
  .dark-mode .blog-more { background: transparent; }
  .dark-mode .blog-more:hover { background: rgba(227, 19, 55, 0.15); }

  @media (prefers-reduced-motion: reduce) {
    .blog-featured__media img, .blog-card__media img { transition: none; }
    .blog-featured__link:hover img, .blog-card__link:hover img { transform: none; }
  }
  /* the mobile navbar wraps to two rows: clear it */
  @media (max-width: 767px) {
    .blog { padding-top: 5.5rem !important; }
  }
  @media (max-width: 991px) {
    .blog-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .blog-featured__link { grid-template-columns: 1fr; gap: 16px; }
  }
  @media (max-width: 575px) {
    .blog-head__title { font-size: 1.9rem; }
    .blog-grid { grid-template-columns: 1fr; }
    .blog-featured__title { font-size: 1.5rem; }
  }
</style>
