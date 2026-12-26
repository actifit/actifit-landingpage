<template>
  <div>
    <NavbarBrand />

    <main class="ref-page container pt-5 mt-5 pb-5" v-if="user">
      <div class="ref-eyebrow">{{ $t('Referrals') }}</div>
      <h1 class="ref-title">{{ $t('ref_title_1') }}<span>{{ $t('ref_title_2') }}</span></h1>
      <p class="ref-lead">{{ $t('ref_lead') }}</p>

      <!-- referrals list -->
      <section class="ref-card ref-refs">
        <div class="ref-refs__head">
          <h2 class="ref-h3">{{ $t('ref_list_title') }}</h2>
          <div class="ref-refs__count">{{ around('ref_signups', '_N_')[0] }}<b><bdi dir="ltr">{{ stats.refs === 'ok' ? fmt(refList.length, 0) : '—' }}</bdi></b>{{ around('ref_signups', '_N_')[1] }}</div>
        </div>
        <!-- until the list is in (or when the call failed), never "No referrals yet" -->
        <p v-if="stats.refs !== 'ok'" class="ref-hint ref-pending" role="status">{{ $t(stats.refs === 'failed' ? 'ref_failed' : 'ref_loading') }}</p>
        <div v-else-if="refList.length === 0" class="ref-empty">
          <div class="ref-empty__ic" aria-hidden="true"><i class="fas fa-user-friends"></i></div>
          <div>
            <b>{{ $t('No_referrals_notice') }}</b>
            <p>{{ $t('ref_empty_text') }}</p>
          </div>
        </div>
        <Referral v-for="(referral, index) in refList" :key="index" :referral="referral" />
      </section>

      <!-- referral link -->
      <section class="ref-card ref-linkcard">
        <label class="ref-label" for="referral-link">{{ $t('ref_link_label') }}</label>
        <div class="ref-linkrow">
          <input type="text" dir="ltr" class="ref-input" name="refLink" ref="refLink" id="referral-link" :value="refCopyUrl" readonly/>
          <button v-on:click="copyContent" data-targetEl="refLink" class="btn btn-brand ref-btn">{{ $t('Copy_Link') }}</button>
        </div>
        <div class="ref-share">
          <span class="ref-share__label">{{ $t('Share') }}</span>
          <social-sharing :url="refShareUrl"
              :title="socialSharingTitle"
              description="Signup to Actifit, the mobile dapp that incentivizes healthy lifestyle and rewards your everyday activity "
              quote="Signup to Actifit, the mobile dapp that incentivizes healthy lifestyle and rewards your everyday activity"
              :hashtags="hashtags"
              twitter-user="actifit_fitness"
              inline-template>
            <div class="share-links-actifit">
              <network network="facebook"><i class="fab fa-facebook-f" title="facebook"></i></network>
              <network network="twitter"><i class="fab fa-x-twitter" title="X (twitter)"></i></network>
              <network network="telegram"><i class="fab fa-telegram-plane" title="telegram"></i></network>
              <network network="whatsapp"><i class="fab fa-whatsapp" title="whatsapp"></i></network>
              <network network="linkedin"><i class="fab fa-linkedin-in" title="linkedin"></i></network>
              <network network="reddit"><i class="fab fa-reddit-alien" title="reddit"></i></network>
              <network network="sms"><i class="fas fa-comment" title="SMS"></i></network>
              <network network="email"><i class="fa fa-envelope" title="email"></i></network>
            </div>
          </social-sharing>
        </div>
      </section>

      <!-- how it works -->
      <section class="ref-sec">
        <h2 class="ref-h2">{{ $t('ref_how_title') }}</h2>
        <ol class="ref-steps">
          <li v-for="n in 3" :key="n" class="ref-step">
            <div class="ref-step__num">{{ n }}</div>
            <h3 class="ref-h3">{{ $t('ref_step' + n + '_title') }}</h3>
            <p>{{ $t('ref_step' + n + '_text') }}</p>
          </li>
        </ol>
      </section>

      <!-- reward -->
      <section class="ref-sec">
        <h2 class="ref-h2">{{ $t('Referral_Reward_Breakdown') }}</h2>
        <div class="ref-tiles">
          <div class="ref-tile">
            <div class="ref-tile__k">{{ $t('ref_tile1_k') }}</div>
            <div class="ref-tile__big"><bdi dir="ltr">{{ fmt(basePct, 0) }}%</bdi></div>
            <p>{{ $t('ref_tile1_text') }}</p>
          </div>
          <div class="ref-tile">
            <div class="ref-tile__k">{{ $t('ref_tile2_k') }}</div>
            <div class="ref-tile__big"><bdi dir="ltr">{{ totalPercentBonus }}</bdi> <small>{{ $t('ref_tile2_max') }}</small></div>
            <p>{{ $t('ref_tile2_text') }}</p>
          </div>
        </div>

        <div class="ref-card ref-boosts">
          <h3 class="ref-h3">{{ $t('ref_boost_title') }}</h3>
          <p class="ref-hint">{{ $t('ref_boost_hint') }}</p>
          <div v-for="b in boosts" :key="b.key" class="ref-brow" :class="{ 'is-met': b.met }">
            <div class="ref-brow__pct"><bdi dir="ltr">+{{ fmt(boostPct, 0) }}%</bdi></div>
            <div>
              <div class="ref-brow__nm">{{ b.name }}</div>
              <p class="ref-brow__exp">
                <template v-if="b.text">{{ b.text }} </template>
                <span v-if="b.met" class="ref-brow__met"><i class="fas fa-check" aria-hidden="true"></i> {{ $t('ref_boost_met') }}</span>
                <span v-else-if="b.state !== 'ok'" class="ref-pending">{{ $t(b.state === 'failed' ? 'ref_failed' : 'ref_loading') }}</span>
                <span v-else>{{ b.unit ? $t('ref_missing_amount').replace('_AMNT_', fmt(b.missing, 3)).replace('_UNIT_', b.unit) : $t('ref_missing_points').replace('_AMNT_', fmt(b.missing, 3)) }}</span>
              </p>
            </div>
            <div class="ref-brow__prog">
              <div class="ref-bar" role="progressbar" :aria-valuenow="Math.round(b.pct)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: b.pct + '%' }"></span></div>
              <div class="ref-brow__need">{{ $t('ref_progress_of').replace('_VAL_', b.state === 'ok' ? fmt(b.value, 3) : '—').replace('_MIN_', fmt(b.min, 0)) }}</div>
            </div>
          </div>
          <div class="ref-boosts__btns">
            <a href="/wallet" class="ref-ghost">{{ $t('ref_open_wallet') }}</a>
            <a href="/userrank" class="ref-ghost">{{ $t('ref_see_rank') }}</a>
          </div>
        </div>
      </section>

      <!-- free signup links: the server decides who may claim (utils/earnedSignupLinks.js);
           switched off there, or an older API, reads as unavailable -->
      <section class="ref-sec">
        <div class="ref-card ref-free">
          <div>
            <h3 class="ref-h3">{{ $t('Referral_Free_Signup_Links') }}</h3>
            <p class="ref-free__def">{{ $t('ref_free_def') }}</p>
            <p>{{ $t('ref_free_no_reward') }}</p>
            <p>{{ $t('referral_free_signup_links_notice') }}</p>
            <template v-if="freeSignupLinksAvailable && freeLinksView.state !== 'unavailable'">
              <!-- only beside its own words (rewarded reports so far of those needed) -->
              <div v-if="freeLinksProgress !== null" class="ref-bar ref-free__bar" role="progressbar" :aria-label="freeLinksMessage" :aria-valuenow="Math.round(freeLinksProgress)" aria-valuemin="0" aria-valuemax="100"><span :style="{ width: freeLinksProgress + '%' }"></span></div>
              <p v-if="freeLinksMessage" class="free-links-status">{{ freeLinksMessage }}</p>
            </template>
          </div>
          <div>
            <div v-if="!freeSignupLinksAvailable || freeLinksView.state === 'unavailable'" class="alert alert-warning" role="alert">{{ $t('free_signup_links_unavailable') }}</div>
            <template v-else>
              <div v-if="freeLinksView.state === 'claimable'">
                <button v-on:click="claimSignupLinks" :disabled="claimingLinks" class="btn btn-brand ref-btn">{{ $t('Claim_free_links') }}</button>
              </div>
              <div v-for="(link, index) in freeLinks" :key="link.code" :link="link" class="ref-freelink">
                <label class="ref-label" :for="'freeRefLnk_'+index">{{ $t('Free_referral_link').replace('_COUNT_', index+1) }}</label>
                <div class="ref-linkrow">
                  <input type="text" dir="ltr" class="ref-input" :name="'freeRefLnk'+index" :ref="'freeRefLnk'+index" :id="'freeRefLnk_'+index" :value="freeLinkUrl(link.code)" readonly/>
                  <button v-on:click="copyContent" :data-targetEl="'freeRefLnk'+index" class="btn btn-brand ref-btn">{{ $t('Copy_Link') }}</button>
                </div>
                <small v-if="link.expires_at" class="d-block">{{ $t('free_links_expires').replace('_DATE_', fmtDate(link.expires_at)) }}</small>
              </div>
            </template>
          </div>
        </div>
      </section>
    </main>

    <div :class="smallScreenClasses" class="container mt-5 pb-5 pt-5" v-else>
      <div class="text-center p-5">
        <ListHeadingSection :textualDisplay="$t('Referrals')" />
        <div class="row pb-3">
          <div class="text-center text-brand w-100 lead">
            {{ $t('login_required_referrals') }}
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
  import NavbarBrand from '~/components/NavbarBrand'
  import Referral from '~/components/Referral'
  import Footer from '~/components/Footer'
  import LoginModal from '~/components/LoginModal'
  import ListHeadingSection from '~/components/ListHeadingSection';

  import SocialSharing from 'vue-social-sharing'

  import { mapGetters } from 'vuex'

  import SSC from 'sscjs'

  import { FREE_SIGNUP_LINKS_AVAILABLE } from '~/utils/sessionActions'
  import { claimView } from '~/utils/earnedSignupLinks'
  import { withUtm } from '~/utils/utm'
  import { formatNumber, roundUp, roundDown } from '~/utils/numberFormat'
  import { rankLoaded } from '~/utils/userRank'

  const ssc = new SSC(process.env.steemEngineRpc);

  const hsc = new SSC(process.env.hiveEngineRpc);

  export default {
	head () {
		return {
		  title: `Actifit Referrals - Actifit.io`,
		  meta: [
			{ hid: 'description', name: 'description', content: `Invite friends to Actifit and earn AFIT token rewards for every referral. Grow the move-to-earn fitness community and get rewarded.` },
			{ hid: 'ogdescription', property: 'og:description', content: `Invite friends to Actifit and earn AFIT token rewards for every referral.` },
			{ hid: 'ogtitle', property: 'og:title', content: 'Actifit Referrals - Actifit.io' }
		  ]
		}
	},
    components: {
      NavbarBrand,
      Referral, // single referral block
      Footer,
	    SocialSharing,
	    LoginModal,
      ListHeadingSection
    },
	data (){
	  return {
		showModal: false,
    freeSignupLinksAvailable: FREE_SIGNUP_LINKS_AVAILABLE,
    refUrl: '',
		screenWidth: 1200,
		afitx_he_balance: 0,
		afitx_se_balance: 0,
		afitx_balance: 0,
		userTokensMin: 50000,
		userRankMin: 30,
		afitxMin: 50,
		// the bot's referral share: 20% base, +5% per boost met (three boosts, so up to 35%)
		basePct: 20,
		boostPct: 5,
		socialSharingTitle: process.env.socialSharingTitle,
		socialSharingDesc: process.env.socialSharingDesc,
		socialSharingQuote: process.env.socialSharingQuote,
		hashtags: process.env.socialSharingHashtags,
    claimInfo: null,
    claimingLinks: false,
    freeLinks: [],
    // 'loading' | 'ok' | 'failed' for the store's tokens, rank and referrals of this account
    stats: { tokens: 'loading', rank: 'loading', refs: 'loading' },
    afitxAnswers: 0, // Steem-Engine and Hive-Engine answers in for this account (2 = loaded)
    afitxFailed: false,
    // request ids: an answer for an older request (or another account) is dropped
    claimReq: 0,
    infoReq: 0,
	  }
	},
    computed: {
      freeLinksView () {
        return claimView(this.claimInfo)
      },
      freeLinksMessage () {
        const v = this.freeLinksView
        if (!v.key) return ''
        return this.$t(v.key).replace('_COUNT_', v.params.count).replace('_NEEDED_', v.params.needed)
          .replace('_DATE_', v.params.date ? this.fmtDate(v.params.date) : '')
      },
      // the referral link as copied, and as sent through the share buttons (UTM-tagged, #210)
      refCopyUrl () {
        return withUtm(this.refUrl, { source: 'copy', medium: 'social', campaign: 'referral' })
      },
      refShareUrl () {
        return withUtm(this.refUrl, { source: 'share', medium: 'social', campaign: 'referral' })
      },
      ...mapGetters('steemconnect', ['user']),
      ...mapGetters(['userTokens', 'referrals', 'userRank']),
      // /signups answers a list; anything else (an error body) shows as none
      refList () {
        return this.stats.refs === 'ok' && Array.isArray(this.referrals) ? this.referrals : []
      },
      locale () {
        return (this.$i18n && this.$i18n.locale) || 'en'
      },
	  displayUserRank () {
		return this.userRank
	  },
	  smallScreenClasses () {
		//use proper classes for neat display
		if (this.screenWidth < 768){
		  return "w-100";
		}
		return "w-50";
	  },
      // the three +5% boosts, as the page shows them (rules unchanged: the bot applies them
      // from the rank and balances recorded with each friend's signup)
      boosts () {
        // shown amounts round toward "not there yet": the value down, the missing part up
        // a value not in yet (or failed) shows as such, never as a made-up 0
        const row = (key, name, value, min, unit, text, state) => {
          const n = parseFloat(value)
          const v = state === 'ok' && isFinite(n) ? n : 0
          return { key, name, state, value: roundDown(v), min, unit, text, met: v >= min, missing: v >= min ? 0 : roundUp(min - v), pct: Math.min(100, Math.max(0, v / min * 100)) }
        }
        const afitx = this.afitxAnswers >= 2 ? 'ok' : (this.afitxFailed ? 'failed' : 'loading')
        return [
          row('rank', this.$t('ref_boost_rank').replace('_MIN_', this.fmt(this.userRankMin, 0)), this.userRank, this.userRankMin, '', this.$t('ref_boost_rank_text'), this.stats.rank),
          row('afit', this.$t('ref_boost_afit').replace('_MIN_', this.fmt(this.userTokensMin, 0)), this.userTokens, this.userTokensMin, 'AFIT', '', this.stats.tokens),
          row('afitx', this.$t('ref_boost_afitx').replace('_MIN_', this.fmt(this.afitxMin, 0)), this.afitx_balance, this.afitxMin, 'AFITX', '', afitx)
        ]
      },
      // progress toward the next claim, when the server sends it
      freeLinksProgress () {
        if (this.freeLinksView.key !== 'free_links_progress') return null
        const p = this.freeLinksView.params || {}
        if (typeof p.needed !== 'number' || !(p.needed > 0)) return null
        return Math.min(100, Math.max(0, (Number(p.count) || 0) / p.needed * 100))
      },
	  totalPercentBonus () {
		if (this.boosts.some((b) => b.state !== 'ok')) return '—'
		return this.fmt(this.basePct + this.boosts.filter((b) => b.met).length * this.boostPct, 0) + '%';
	  }
    },
    async mounted () {
	  this.screenWidth = screen.width;
	  // a reply is in once the store commits it (the actions settle only when they fail);
	  // the store drops replies for another account, so a commit is this account's
	  this.unsubscribe = this.$store.subscribe((m) => {
		const key = { setUserTokens: 'tokens', setReferrals: 'refs', setUserRank: 'rank' }[m.type]
		if (key) this.stats[key] = key !== 'rank' || rankLoaded(m.payload) ? 'ok' : 'failed'
	  })
	  this.fetchUserInfo();
    },
	beforeDestroy () {
	  if (this.unsubscribe) this.unsubscribe()
	},
	created () {
	  this.$store.dispatch('steemconnect/login')
	},
	watch: {
	  // another account (no reload): nothing of the previous one may stay on the page. The same
	  // account refreshed (a new user object) keeps everything, a claim in progress included.
	  user (now, before) {
		const name = (u) => (u && u.account && u.account.name) || ''
		if (name(now) === name(before)) return
		this.$store.commit('resetUserStats')
		this.stats = { tokens: 'loading', rank: 'loading', refs: 'loading' }
		this.claimReq++
		this.infoReq++
		this.afitxAnswers = 0
		this.afitxFailed = false
		this.afitx_he_balance = 0
		this.afitx_se_balance = 0
		this.afitx_balance = 0
		this.claimInfo = null
		this.freeLinks = []
		this.claimingLinks = false
		this.fetchUserInfo()
	  }
	},
	methods: {
      fmt (n, digits = 3) {
        return formatNumber(n, this.locale, digits)
      },
      // a string's text before and after a placeholder, to style the value between
      around (key, ph) {
        const t = this.$t(key)
        const i = t.indexOf(ph)
        return i < 0 ? [t + ' ', ''] : [t.slice(0, i), t.slice(i + ph.length)]
      },
      freeLinkUrl (code) {
        return withUtm(this.refUrl + '&promo=' + encodeURIComponent(code), { source: 'copy', medium: 'social', campaign: 'free_signup' })
      },
	  copyContent (event) {
		  /* Get the text field */
		  var copyText = this.$refs[event.currentTarget.getAttribute('data-targetEl')];
      /* Select the text field */
      if (Array.isArray(copyText)){
        copyText[0].select();
      }else{
        copyText.select();
      }
		  /* Copy the text inside the text field */
		  document.execCommand("copy");
		  return;
	  },
	  showModalFunc() {
		this.$nextTick(() => {
			this.showModal = true;
			// If you're still using jQuery, make sure it's properly imported
			if ($ && typeof $.fn.modal === 'function') {
			$('#loginModal').modal('show');
			}
		});
		},
	  async fetchUserInfo () {
		if (typeof this.user != 'undefined' && this.user != null){
		  const account = this.user.account.name
		  this.track('tokens', this.$store.dispatch('fetchUserTokens'), account)
		  this.track('refs', this.$store.dispatch('fetchReferrals'), account)
		  this.track('rank', this.$store.dispatch('fetchUserRank'), account)

      if (this.freeSignupLinksAvailable) this.loadClaimInfo()
		  let baseUrl = window.location.origin;
		  this.refUrl = baseUrl + '/signup?referrer=' + this.user.account.name;
		  this.fetchAFITXSE();
		  this.fetchAFITXHE();
		}
	  },
	  fetchAFITXSE() {
		  let parnt = this
		  const account = this.user.account.name
		  ssc.findOne('tokens', 'balances', { account, symbol: 'AFITX' }).then(
				function(bal) {
					if (!parnt.stillShowing(account)) return
					if (bal){
						  parnt.afitx_se_balance = bal.balance;
						  parnt.afitx_balance = parseFloat(parnt.afitx_he_balance)+parseFloat(parnt.afitx_se_balance)
					  }
					parnt.afitxAnswers++
				}
			// the older Steem-Engine API may be gone (its host no longer resolves): its AFITX
			// counts as 0, so it never hides the share; only the main lookup can fail the row
			).catch(() => { if (parnt.stillShowing(account)) parnt.afitxAnswers++ })
	  },
	  fetchAFITXHE() {
		  let parnt = this
		  const account = this.user.account.name
		  hsc.findOne('tokens', 'balances', { account, symbol: 'AFITX' }).then(
				function(bal) {
					if (!parnt.stillShowing(account)) return
					if (bal){
						  parnt.afitx_he_balance = bal.balance;
						  parnt.afitx_balance = parseFloat(parnt.afitx_he_balance)+parseFloat(parnt.afitx_se_balance)
					  }
					parnt.afitxAnswers++
				}
			).catch(() => { if (parnt.stillShowing(account)) parnt.afitxFailed = true })
	  },
    fmtDate (d) {
      const t = new Date(d)
      return isNaN(t.getTime()) ? '' : t.toLocaleDateString()
    },
    // true while `account` is still the one shown (a late answer for another account is dropped)
    stillShowing (account) {
      return !!this.user && this.user.account.name === account
    },
    // a failed store call for this account shows as failed (not as a 0)
    track (key, p, account) {
      if (p && typeof p.catch === 'function') {
        p.catch(() => { if (this.stillShowing(account) && this.stats[key] === 'loading') this.stats[key] = 'failed' })
      }
    },
    async loadClaimInfo () {
      if (!this.user) return
      const account = this.user.account.name
      const req = ++this.infoReq
      let info = null
      try {
        info = await this.$store.dispatch('fetchClaimableSignupLinks')
      } catch (e) {
        // unavailable: stays null
      }
      if (req !== this.infoReq || !this.stillShowing(account)) return
      this.claimInfo = info
      if (this.freeLinksView.state !== 'unavailable') this.loadSignupLinks()
    },
    async claimSignupLinks () {
      if (!this.freeSignupLinksAvailable || this.claimingLinks || !this.user) return
      this.claimingLinks = true
      const account = this.user.account.name
      const req = ++this.claimReq
      // false once another account is shown (or after logout): this claim's result is not shown
      const current = () => req === this.claimReq && this.stillShowing(account)
      let outcome = null
      try {
        outcome = await this.$store.dispatch('claimSignupLinks')
      } catch (e) {
        outcome = null
      }
      if (!current()) return
      if (outcome && outcome.status === 'success') {
        this.$notify({ group: 'success', text: this.$t('Claim_links_success'), position: 'top center' })
      } else if (!(outcome && outcome.reason)) {
        this.$notify({ group: 'error', text: this.$t('error'), position: 'top center' })
      }
      // a refusal (reason) is shown by the refreshed status line; the button stays off until
      // that status is in, so a second click cannot send a second claim
      await this.loadClaimInfo()
      if (current()) this.claimingLinks = false
    },
    async loadSignupLinks(){
      if (!this.user) return
      const account = this.user.account.name
      try {

        let accToken = localStorage.getItem('access_token')
        if (!accToken) return // no session: the status line already asks to log in again

        let url = new URL(process.env.actiAppUrl + 'myFreeSignupLinks/?user=' + account.toLowerCase());

				let reqHeads = new Headers({
				  'Content-Type': 'application/json',
				  'x-acti-token': 'Bearer ' + accToken,
				});
				let res = await fetch(url, {
					//method: 'POST',
					headers: reqHeads,
					//body: JSON.stringify({'operation': JSON.stringify(operation), 'active': this.userActvKey})
				});

        if (!res.ok) {
          if (!this.stillShowing(account)) return
          this.$notify({
            group: 'error',
            text: this.$t('error'),
            position: 'top center'
          })
          return;
        }
				const json = await res.json();
        if (!this.stillShowing(account)) return
        if (json && Array.isArray(json.result)) {
					this.freeLinks = json.result;
				}else{
					this.freeLinks = [];
				}
      } catch (error) {
        console.error("Error fetching user signup links:", error);
        if (this.stillShowing(account)) this.freeLinks = [];
      }
    }
	},
  }
</script>
<style scoped>
  .ref-page { max-width: 1128px; --ref-red: #ff112d; --ref-red-dark: #d6001a; --ref-tint: #ffe1e5; --ref-ink: #14161c; --ref-muted: #5f6672; --ref-line: #e6e8ee; --ref-card: #fff; --ref-soft: #eef0f4; --ref-step-num: #a80015; text-align: left; color: var(--ref-ink); }
  [dir="rtl"] .ref-page { text-align: right; }
  .ref-eyebrow { display: inline-flex; align-items: center; gap: 10px; font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--ref-red-dark); }
  .ref-eyebrow:before { content: ""; display: block; width: 22px; height: 2px; background: var(--ref-red); border-radius: 2px; }
  .ref-title { font-size: clamp(36px, 5.2vw, 58px); line-height: 1.04; font-weight: 900; letter-spacing: -.025em; margin: 16px 0 14px; color: var(--ref-ink); }
  .ref-title span { display: block; color: var(--ref-red); }
  .ref-lead { font-size: 18px; line-height: 1.5; color: var(--ref-muted); max-width: 64ch; }
  .ref-card { background: var(--ref-card); border: 1px solid var(--ref-line); border-radius: 20px; box-shadow: 0 1px 2px rgba(16, 24, 40, .04); padding: 24px 26px; margin-top: 16px; }
  .ref-h2 { font-size: 26px; font-weight: 800; margin: 0 0 14px; color: var(--ref-ink); }
  .ref-h3 { font-size: 17px; font-weight: 700; margin: 0 0 6px; color: var(--ref-ink); }
  .ref-sec { margin-top: 46px; }
  .ref-label { display: block; font-size: 12px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--ref-muted); margin: 0; }
  .ref-linkrow { display: flex; gap: 10px; margin-top: 10px; }
  .ref-input { flex: 1; min-width: 0; border: 1.5px solid #e2e5ec; background: #fafbfc; border-radius: 12px; padding: 14px 16px; font-size: 15px; color: var(--ref-ink); }
  .ref-btn { border-radius: 12px; font-weight: 700; padding: 0 24px; min-height: 50px; }
  .ref-share { display: flex; align-items: center; gap: 8px; margin-top: 16px; flex-wrap: wrap; }
  .ref-share__label { font-size: 13px; font-weight: 700; color: var(--ref-muted); margin-right: 4px; }
  [dir="rtl"] .ref-share__label { margin-right: 0; margin-left: 4px; }
  .ref-share >>> .share-links-actifit { display: flex; flex-wrap: wrap; gap: 8px; }
  .ref-share >>> .share-links-actifit span { cursor: pointer; }
  .ref-share >>> .share-links-actifit i { width: 40px; height: 40px; border-radius: 50%; border: 1px solid #e2e5ec; display: inline-flex; align-items: center; justify-content: center; color: #3d4350; background: #fff; font-size: 17px; transition: color .2s ease, border-color .2s ease; }
  .ref-share >>> .share-links-actifit i:hover { border-color: var(--ref-red); color: var(--ref-red); }
  .ref-refs { margin-top: 32px; }
  .ref-refs__head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
  .ref-refs__count { font-size: 14px; color: var(--ref-muted); }
  .ref-refs__count b { font-size: 22px; font-weight: 900; color: var(--ref-ink); margin-right: 4px; font-variant-numeric: tabular-nums; }
  [dir="rtl"] .ref-refs__count b { margin-right: 0; margin-left: 4px; }
  .ref-empty { display: flex; gap: 16px; align-items: center; border: 1px dashed #d8dce4; border-radius: 14px; padding: 20px 22px; background: #fafbfc; }
  .ref-empty__ic { flex: 0 0 46px; width: 46px; height: 46px; border-radius: 50%; background: var(--ref-tint); color: var(--ref-red-dark); display: flex; align-items: center; justify-content: center; }
  .ref-empty b { display: block; font-size: 16px; }
  .ref-empty p { margin: 2px 0 0; font-size: 14px; color: var(--ref-muted); }
  .ref-steps { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(3, 1fr); background: var(--ref-card); border: 1px solid var(--ref-line); border-radius: 20px; overflow: hidden; }
  .ref-step { padding: 22px 24px; border-left: 1px solid var(--ref-line); }
  .ref-step:first-child { border-left: 0; }
  [dir="rtl"] .ref-step { border-left: 0; border-right: 1px solid var(--ref-line); }
  [dir="rtl"] .ref-step:first-child { border-right: 0; }
  .ref-step__num { width: 30px; height: 30px; border-radius: 50%; background: var(--ref-tint); color: var(--ref-step-num); font-weight: 800; display: flex; align-items: center; justify-content: center; margin-bottom: 12px; }
  .ref-step p { font-size: 14.5px; line-height: 1.45; color: var(--ref-muted); margin: 0; }
  .ref-tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .ref-tile { padding: 24px 26px; border-radius: 20px; background: var(--ref-card); border: 1px solid var(--ref-line); }
  .ref-tile__k { font-size: 12px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--ref-red-dark); }
  .ref-tile__big { font-size: 46px; font-weight: 900; letter-spacing: -.03em; line-height: 1.05; margin: 8px 0 6px; color: var(--ref-ink); }
  .ref-tile__big small { font-size: 18px; font-weight: 700; color: var(--ref-muted); letter-spacing: 0; }
  .ref-tile p, .ref-hint { font-size: 14.5px; color: var(--ref-muted); line-height: 1.45; margin: 0; }
  .ref-hint { margin-bottom: 8px; }
  .ref-brow { display: grid; grid-template-columns: 46px minmax(0, 1fr) 190px; gap: 16px; align-items: start; padding: 16px 0; border-top: 1px solid var(--ref-soft); }
  .ref-brow__pct { font-weight: 800; color: var(--ref-red-dark); font-size: 16px; }
  .ref-brow__nm { font-weight: 600; font-size: 15px; }
  .ref-brow__exp { font-size: 13.5px; line-height: 1.45; color: var(--ref-muted); margin: 4px 0 0; }
  .ref-brow__met { color: #1a7f37; font-weight: 600; }
  .ref-brow__prog { padding-top: 6px; }
  .ref-brow__need { font-size: 13px; color: var(--ref-muted); margin-top: 6px; font-variant-numeric: tabular-nums; }
  .ref-bar { height: 8px; border-radius: 999px; background: var(--ref-soft); overflow: hidden; }
  .ref-bar span { display: block; height: 100%; border-radius: 999px; background: var(--ref-red); }
  [dir="rtl"] .ref-bar span { margin-left: auto; }
  .ref-boosts__btns { display: flex; gap: 10px; flex-wrap: wrap; padding-top: 14px; border-top: 1px solid var(--ref-soft); }
  .ref-ghost { display: inline-block; text-decoration: none; color: var(--ref-ink); font-weight: 600; font-size: 14px; border: 1px solid #e2e5ec; border-radius: 10px; padding: 9px 16px; }
  .ref-ghost:hover { border-color: var(--ref-red); color: var(--ref-red-dark); text-decoration: none; }
  .ref-free { display: grid; grid-template-columns: 1.05fr .95fr; gap: 26px; align-items: start; }
  .ref-free p { font-size: 14.5px; color: var(--ref-muted); line-height: 1.45; margin: 0 0 8px; }
  .ref-free .ref-free__def { color: var(--ref-ink); font-weight: 500; }
  .ref-free__bar { margin-top: 14px; }
  .ref-free .free-links-status { margin-top: 6px; font-size: 13px; }
  .ref-freelink { margin-top: 14px; }

  /* Dark mode: the site toggles .dark-mode on <html> (plugins/dark-mode.js) */
  .dark-mode .ref-page { --ref-ink: #f3f4f6; --ref-muted: #c3c8d0; --ref-line: #3a3a3a; --ref-card: #2a2a2a; --ref-soft: #3a3a3a; --ref-tint: #4a2128; --ref-red-dark: #ff8a99; --ref-step-num: #ffb3bd; }
  .dark-mode .ref-input, .dark-mode .ref-empty { background: #212121; border-color: #444; color: #f3f4f6; }
  .dark-mode .ref-share >>> .share-links-actifit i, .dark-mode .ref-ghost { background: #2a2a2a; border-color: #444; color: #e5e7eb; }
  .dark-mode .ref-brow__met { color: #5fd38a; }

  @media (max-width: 900px) {
    .ref-steps, .ref-tiles, .ref-free { grid-template-columns: 1fr; }
    .ref-step, [dir="rtl"] .ref-step { border-left: 0; border-right: 0; border-top: 1px solid var(--ref-line); }
    .ref-step:first-child, [dir="rtl"] .ref-step:first-child { border-top: 0; }
    .ref-brow { grid-template-columns: 40px minmax(0, 1fr); row-gap: 8px; }
    .ref-brow__prog { grid-column: 2; }
  }
  @media (max-width: 560px) {
    .ref-card, .ref-tile { padding: 20px 18px; }
    .ref-linkrow { flex-direction: column; }
    .ref-btn { width: 100%; }
    .ref-tile__big { font-size: 40px; }
    .ref-share__label { flex-basis: 100%; }
  }
</style>
