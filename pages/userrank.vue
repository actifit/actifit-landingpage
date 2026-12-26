<template>
  <div>
    <NavbarBrand />

    <main class="rank-page container pt-5 mt-5 pb-5" v-if="user">
      <div class="rank-eyebrow">{{ $t('rank_eyebrow') }}</div>
      <h1 class="rank-title">{{ titleParts[0] }}<bdi dir="ltr" class="rank-title__num">{{ loaded ? fmt(view.total) : '—' }}</bdi>{{ titleParts[1] }}</h1>
      <p class="rank-lead">{{ $t('rank_lead') }}</p>

      <!-- until a real answer is in (or when the call failed), no made-up zeros -->
      <section v-if="!loaded" class="rank-card rank-score rank-pending" role="status">
        <div>
          <div class="rank-k">{{ $t('rank_your_rank') }}</div>
          <div class="rank-bignum">—</div>
        </div>
        <p class="rank-hint">{{ $t(failed ? 'rank_failed' : 'rank_loading') }}</p>
      </section>

      <template v-else>
      <!-- total and share per part -->
      <section class="rank-card rank-score">
        <div>
          <div class="rank-k">{{ $t('rank_your_rank') }}</div>
          <div class="rank-bignum"><bdi dir="ltr">{{ fmt(view.total) }}</bdi></div>
          <div class="rank-hint">{{ $t('rank_earning').replace('_N_', fmt(view.earning, 0)) }}</div>
          <div class="rank-hint">{{ $t('rank_max_note') }}</div>
        </div>
        <div>
          <div class="rank-k rank-sharelbl">{{ $t('rank_share') }}</div>
          <div class="rank-stack">
            <span v-for="p in view.parts.filter((x) => x.share > 0)" :key="p.key" :class="'is-' + p.key" :style="{ width: (p.share * 100) + '%' }" :title="partName(p.key)"></span>
          </div>
          <ul class="rank-legend">
            <li v-for="p in view.parts" :key="p.key">
              <span class="rank-dot" :class="p.score > 0 ? 'is-' + p.key : ''"></span>
              <span class="rank-legend__nm">{{ partName(p.key) }}</span>
              <b><bdi dir="ltr">{{ p.score > 0 ? '+' + fmt(p.score) : fmt(0) }}</bdi></b>
            </li>
          </ul>
        </div>
      </section>

      <!-- one card per part -->
      <section class="rank-sec">
        <div class="rank-sechead">
          <h2 class="rank-h2">{{ $t('rank_how') }}</h2>
          <div class="rank-key"><i class="is-on"></i>{{ $t('rank_key_reached') }}<i class="is-next"></i>{{ $t('rank_key_next') }}</div>
        </div>

        <div v-for="p in view.parts" :key="p.key" class="rank-card rank-comp" :class="'rank-comp--' + p.key">
          <div class="rank-comp__head">
            <div>
              <h3 class="rank-h3">{{ partName(p.key) }}</h3>
              <p>{{ $t('rank_' + p.key + '_text').replace('_DAYS_', recentDays) }}</p>
            </div>
            <div class="rank-contrib" :class="{ 'is-on': p.score > 0 }">
              <span class="rank-contrib__cl">{{ $t('rank_adds') }}</span>
              <b><bdi dir="ltr">{{ p.score > 0 ? '+' + fmt(p.score) : fmt(0) }}</bdi></b>
            </div>
          </div>
          <div class="rank-ladtop"><span>{{ $t('rank_tiers') }}</span><span>{{ unit(p.key) }} · {{ $t('rank_points_at') }}</span></div>
          <ol class="rank-ladder" :class="{ 'is-short': p.tiers.length <= 5 }">
            <li v-for="(t, i) in p.tiers" :key="t.from" class="rank-tier" :class="{ 'is-on': i < p.reached, 'is-next': i === p.reached }">
              <span class="rank-tier__seg"></span>
              <bdi dir="ltr" class="rank-tier__lbl">{{ tierLabel(p.key, t.from) }}</bdi>
              <bdi dir="ltr" class="rank-tier__sub">+{{ fmt(t.points) }}</bdi>
            </li>
          </ol>
          <div class="rank-comp__foot">
            <!-- the amount the bot counted: BSC x2 and LP tokens x3 included; rounded down, so it never
                 reads as a tier not reached (999.9996 is not 1,000) -->
            <span v-if="p.value !== null">{{ $t('rank_counted').replace('_AMOUNT_', fmtDown(p.value) + ' ' + unit(p.key)) }}</span>
            <span v-else-if="p.reached > 0">{{ $t('rank_reached_tier').replace('_TIER_', tierText(p.key, p.tiers[p.reached - 1].from)) }}</span>
            <span v-else>{{ $t('rank_not_reached') }}</span>
            <span class="rank-comp__nxt" v-if="p.next">{{ $t('rank_next_tier').replace('_TIER_', tierText(p.key, p.next.from)) }}</span>
            <span class="rank-comp__nxt" v-else>{{ $t('rank_top_tier') }}</span>
          </div>
        </div>
      </section>
      </template>
    </main>

    <div :class="smallScreenClasses" class="container mt-5 pb-5 pt-5" v-else>
      <div class="text-center p-5">
        <h1 class="mb-4 h3">{{ $t('User_rank_details') }}</h1>
        <div class="row pb-3">
          <div class="text-center text-brand w-100 lead">
            {{ $t('login_required') }}
          </div>
        </div>
        <div class="row pb-3">
          <div class="w-50">
            <a href="#" data-toggle="modal" data-target="#loginModal" @click="showModalFunc" class="btn btn-brand btn-lg w-75">{{ $t('Login') }}</a>
          </div>
          <div class="w-50">
            <a href="/signup" class="btn btn-brand btn-lg w-75">{{ $t('Sign_Up') }}</a>
          </div>
        </div>
      </div>
    </div>

    <Footer />
    <LoginModal v-if="showModal" @close="showModal = false" />
  </div>
</template>

<script>
  import LoginModal from '~/components/LoginModal'

  import NavbarBrand from '~/components/NavbarBrand'
  import Footer from '~/components/Footer'
  

  import { mapGetters } from 'vuex'
  import { rankView, rankLoaded, shortNumber, RECENT_DAYS } from '~/utils/userRank'
  import { formatNumber, roundDown } from '~/utils/numberFormat'
  
  export default {
	head () {
		return {
		  title: `Actifit User Rank - Actifit.io`,
		  meta: [
			{ hid: 'description', name: 'description', content: `Check your Actifit user rank based on activity, engagement, and fitness achievements. Climb the ranks and earn more AFIT token rewards.` },
			{ hid: 'ogdescription', property: 'og:description', content: `Check your Actifit user rank and earn more AFIT token rewards.` },
			// The whole page body is behind v-if="user", so a logged-out crawler sees an
			// empty container. Indexing it can only produce a blank result; it is a
			// signed-in utility page, not a search landing page. Also removed from
			// static/sitemap.xml so the two signals agree (SEO audit A5/A6).
			{ name: 'robots', content: 'noindex, nofollow' },
			{ hid: 'ogtitle', property: 'og:title', content: 'Actifit User Rank - Actifit.io' }
		  ]
		}
	},
    components: {
      NavbarBrand,
      Footer,
	  LoginModal,
    },
	data (){
	  return {
		showModal: false,
		screenWidth: 1200,
		recentDays: RECENT_DAYS,
		rankFailed: false,
	  }
	},
    computed: {
      ...mapGetters('steemconnect', ['user']),
      ...mapGetters(['userTokens', 'userRankObj', 'userRank']),
	  loaded () {
		return rankLoaded(this.userRankObj)
	  },
	  // the call failed, or answered something without a rank (an error body)
	  failed () {
		const r = this.userRankObj
		return this.rankFailed || (!!r && typeof r === 'object' && !this.loaded)
	  },
	  view () {
		return rankView(this.userRankObj)
	  },
	  locale () {
		return (this.$i18n && this.$i18n.locale) || 'en'
	  },
	  // 'Your user rank is _RANK_.' around the number, in each language's own order
	  titleParts () {
		const t = this.$t('rank_title')
		const i = t.indexOf('_RANK_')
		return i < 0 ? [t + ' ', ''] : [t.slice(0, i), t.slice(i + 6)]
	  },
	  smallScreenClasses () {
		//use proper classes for neat display
		if (this.screenWidth < 768){
		  return "w-100";
		}
		return "w-50";
	  }
    },
    async mounted () {
	  this.screenWidth = screen.width;
	  this.fetchUserInfo();
    },
	created () {
	  this.$store.dispatch('steemconnect/login')
	},
	watch: {
	  // another account (no reload): the previous one's rank goes until the new one is in
	  user (now, before) {
		const name = (u) => (u && u.account && u.account.name) || ''
		if (name(now) !== name(before)) this.$store.commit('resetUserStats')
		this.fetchUserInfo()
	  },
	  // a reply after a failed call means the rank is in
	  userRankObj () { if (this.loaded) this.rankFailed = false }
	},
	methods: {
		showModalFunc() {
			this.$nextTick(() => {
			this.showModal = true;
			if ($ && typeof $.fn.modal === 'function') {
				$('#loginModal').modal('show');
			}
			});
		},
	  fetchUserInfo () {
		if (typeof this.user != 'undefined' && this.user != null){
		  this.$store.dispatch('fetchUserTokens')
		  this.rankFailed = false
		  // the action only settles when it fails (a reply is committed to the store)
		  const account = this.user.account.name
		  const p = this.$store.dispatch('fetchUserRank')
		  // a failure for an account that is no longer signed in says nothing about this one
		  if (p && typeof p.catch === 'function') p.catch(() => { if (this.user && this.user.account.name === account) this.rankFailed = true })
		}
	  },
	  fmt (n, digits = 2) {
		return formatNumber(n, this.locale, digits)
	  },
	  fmtDown (n) {
		return this.fmt(roundDown(n, 3), 3)
	  },
	  partName (key) {
		return this.$t('rank_' + key + '_name')
	  },
	  // a unit label; posts are counted in a heading ("Posts"), never as "1 posts"
	  unit (key) {
		return { delegation: 'HP', afit: 'AFIT', afitx: 'AFITX', posts: this.$t('rank_unit_posts'), recent: this.$t('rank_unit_posts') }[key]
	  },
	  tierLabel (key, from) {
		return key === 'recent' && from === 9 ? '9+' : shortNumber(from, this.locale)
	  },
	  // the tier in a sentence: '10 HP', '1,000 AFIT'; a post count stands alone (the card says what it counts)
	  tierText (key, from) {
		const n = this.fmt(from, 0) + (key === 'recent' && from === 9 ? '+' : '')
		return key === 'posts' || key === 'recent' ? n : n + ' ' + this.unit(key)
	  }
	},
  }
</script>
<style scoped>
  .rank-page { max-width: 1128px; --rank-red: #ff112d; --rank-red-dark: #d6001a; --rank-tint: #ffe1e5; --rank-ink: #14161c; --rank-muted: #5f6672; --rank-line: #e6e8ee; --rank-card: #fff; --rank-soft: #eef0f4; text-align: left; color: var(--rank-ink); }
  [dir="rtl"] .rank-page { text-align: right; }
  .rank-eyebrow { display: inline-flex; align-items: center; gap: 10px; font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--rank-red-dark); }
  .rank-eyebrow:before { content: ""; display: block; width: 22px; height: 2px; background: var(--rank-red); border-radius: 2px; }
  .rank-title { font-size: clamp(34px, 5vw, 56px); line-height: 1.06; font-weight: 900; letter-spacing: -.025em; margin: 16px 0 14px; color: var(--rank-ink); }
  .rank-title__num { color: var(--rank-red); }
  .rank-lead { font-size: 18px; line-height: 1.5; color: var(--rank-muted); max-width: 64ch; }
  .rank-card { background: var(--rank-card); border: 1px solid var(--rank-line); border-radius: 20px; box-shadow: 0 1px 2px rgba(16, 24, 40, .04); }
  .rank-score { display: grid; grid-template-columns: 270px 1fr; gap: 34px; align-items: center; margin-top: 32px; padding: 26px 28px; }
  .rank-k { font-size: 12px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--rank-muted); }
  .rank-bignum { font-size: 64px; font-weight: 900; letter-spacing: -.035em; line-height: 1.05; margin: 4px 0 2px; font-variant-numeric: tabular-nums; }
  .rank-hint { font-size: 13.5px; color: var(--rank-muted); }
  .rank-pending .rank-hint { margin: 0; }
  .rank-sharelbl { margin-bottom: 8px; }
  .rank-stack { display: flex; height: 10px; border-radius: 999px; background: var(--rank-soft); overflow: hidden; }
  .rank-stack span { display: block; height: 100%; }
  /* one shade of the brand red per part, so the stacked bar reads */
  .is-afit { --part: #ff112d; }
  .is-delegation { --part: #b3001a; }
  .is-posts { --part: #ff6b7d; }
  .is-recent { --part: #ffadb7; }
  .is-afitx { --part: #7a0012; }
  .rank-stack span, .rank-dot[class*="is-"] { background: var(--part); }
  .rank-legend { list-style: none; margin: 14px 0 0; padding: 0; }
  .rank-legend li { display: flex; align-items: center; gap: 10px; padding: 7px 0; border-top: 1px solid var(--rank-soft); font-size: 14.5px; }
  .rank-legend li:first-child { border-top: 0; }
  .rank-dot { width: 10px; height: 10px; flex: 0 0 10px; border-radius: 50%; background: #dfe3ea; }
  .rank-legend__nm { flex: 1; color: var(--rank-muted); }
  .rank-legend b { font-variant-numeric: tabular-nums; }
  .rank-sec { margin-top: 46px; }
  .rank-sechead { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; flex-wrap: wrap; margin: 0 0 14px; }
  .rank-h2 { font-size: 26px; font-weight: 800; margin: 0; color: var(--rank-ink); }
  .rank-key { font-size: 13px; color: var(--rank-muted); }
  .rank-key i { display: inline-block; width: 10px; height: 10px; border-radius: 999px; vertical-align: -1px; margin: 0 4px 0 10px; }
  [dir="rtl"] .rank-key i { margin: 0 10px 0 4px; }
  .rank-key i.is-on { background: var(--rank-red); }
  .rank-key i.is-next { background: var(--rank-tint); box-shadow: inset 0 0 0 1.5px var(--rank-red); }
  .rank-comp { padding: 22px 26px 18px; margin-top: 14px; }
  .rank-comp__head { display: flex; justify-content: space-between; gap: 24px; align-items: flex-start; }
  .rank-h3 { font-size: 18px; font-weight: 700; margin: 0 0 4px; color: var(--rank-ink); }
  .rank-comp__head p { font-size: 14.5px; line-height: 1.45; color: var(--rank-muted); max-width: 72ch; margin: 0; }
  .rank-contrib { flex: 0 0 auto; text-align: right; }
  [dir="rtl"] .rank-contrib { text-align: left; }
  .rank-contrib__cl { display: block; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--rank-muted); margin-bottom: 2px; }
  .rank-contrib b { font-size: 26px; font-weight: 900; font-variant-numeric: tabular-nums; color: #646b78; }
  .rank-contrib.is-on b { color: var(--rank-red); }
  .rank-ladtop { display: flex; justify-content: space-between; gap: 12px; margin-top: 20px; font-size: 11px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--rank-muted); }
  .rank-ladder { list-style: none; padding: 0; display: flex; gap: 6px; margin: 8px 0 0; }
  .rank-tier { flex: 1; min-width: 0; }
  .rank-tier__seg { display: block; height: 10px; border-radius: 999px; background: var(--rank-soft); }
  .rank-tier.is-on .rank-tier__seg { background: var(--rank-red); }
  .rank-tier.is-next .rank-tier__seg { background: var(--rank-tint); box-shadow: inset 0 0 0 1.5px var(--rank-red); }
  .rank-tier__lbl { display: block; margin-top: 8px; font-size: 11.5px; color: var(--rank-muted); text-align: center; white-space: nowrap; }
  .rank-tier.is-on .rank-tier__lbl { color: var(--rank-ink); font-weight: 700; }
  .rank-tier.is-next .rank-tier__lbl { color: var(--rank-red-dark); font-weight: 700; }
  .rank-tier__sub { display: block; font-size: 10.5px; color: var(--rank-muted); text-align: center; margin-top: 1px; font-variant-numeric: tabular-nums; }
  .rank-comp__foot { display: flex; justify-content: space-between; gap: 14px; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--rank-soft); font-size: 13px; color: var(--rank-muted); }
  .rank-comp__nxt { text-align: right; color: var(--rank-ink); font-weight: 600; }
  [dir="rtl"] .rank-comp__nxt { text-align: left; }

  /* Dark mode: the site toggles .dark-mode on <html> (plugins/dark-mode.js) */
  .dark-mode .rank-page { --rank-ink: #f3f4f6; --rank-muted: #c3c8d0; --rank-line: #3a3a3a; --rank-card: #2a2a2a; --rank-soft: #3a3a3a; --rank-tint: #4a2128; --rank-red-dark: #ff8a99; }
  .dark-mode .rank-dot { background: #4a4a4a; }
  /* after the line above (same specificity): a part that adds points keeps its colour */
  .dark-mode .rank-dot[class*="is-"] { background: var(--part); }
  .dark-mode .rank-contrib b { color: #a0a6b0; }
  /* after the line above (it would grey them too): a part that adds points stays red */
  .dark-mode .rank-contrib.is-on b { color: var(--rank-red-dark); }
  /* the darkest part colour is near-invisible on the dark card (1.3:1); a rose that stays apart
     from the other reds (4:1 on #2a2a2a) */
  .dark-mode .is-afitx { --part: #e05a8a; }
  .dark-mode .rank-tier__sub, .dark-mode .rank-ladtop { color: #a0a6b0; }

  @media (max-width: 900px) {
    .rank-score { grid-template-columns: 1fr; gap: 22px; }
    .rank-bignum { font-size: 54px; }
  }
  @media (max-width: 560px) {
    .rank-score { padding: 20px 18px; }
    .rank-comp { padding: 20px 18px 16px; }
    .rank-comp__head { flex-direction: column-reverse; gap: 10px; }
    .rank-contrib { text-align: left; }
    [dir="rtl"] .rank-contrib { text-align: right; }
    .rank-contrib__cl { display: inline; margin-right: 8px; }
    [dir="rtl"] .rank-contrib__cl { margin-right: 0; margin-left: 8px; }
    .rank-ladder:not(.is-short) { display: grid; grid-template-columns: repeat(5, 1fr); row-gap: 14px; }
    .rank-comp__foot { flex-direction: column; gap: 4px; }
    .rank-comp__nxt, [dir="rtl"] .rank-comp__nxt { text-align: inherit; }
  }
</style>
