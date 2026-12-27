<template>
  <!-- activity report listing -->
  <div>
    <NavbarBrand />

    <!-- listing -->
    <div class="container pt-5 mt-5 pb-5">
      <ListHeadingSection :textualDisplay="$t('Activity_Reports')" />
      <!-- Server-rendered page intro (SEO issue A2, 2026-09-11 audit). This route
         populates its list client-side, so without static copy the SERVED html is
         near-empty for anything that does not execute JavaScript - GPTBot,
         ClaudeBot, PerplexityBot and most social link scrapers. Googlebot renders
         JS and was never affected, which is why the audit's 'thin content' flags
         were false positives for Google and real for AI search. -->
      <section class="row">
        <div class="col-12 pb-4">
          <p class="text-muted">{{ $t('seo_intro_activity') }}</p>
        </div>
      </section>

	  <!-- show voting counter -->
	  <VotingStatus v-if="reports.length" />

	  <!--<div class="col-md-12 goog-ad-horiz-90"><adsbygoogle ad-slot="6804482273"/></div>-->

	  <!-- enable display of up to 2 ads among content -->
	 <div v-if="reports.length">
		<div class="row"  v-for="iterx in Math.ceil(reports.length / splitFactor)" :key="iterx">
			<div v-for="itery in splitFactor" :key="itery" class="col-md-6 col-lg-4 mb-4">
				<Report v-if="(iterx - 1) * splitFactor + (itery - 1) < reports.length" :report="reports[(iterx - 1) * splitFactor + (itery - 1)]" :rptId="(iterx - 1) * splitFactor + (itery - 1)"/>
			</div>
			<!--<div class="col-md-6 col-lg-4 mb-4" v-if="(iterx - 1) < inlineAds">
				<adsbygoogle ad-slot="7038919015" ad-format="fluid" ad-layout-key="-fb+5w+4e-db+86"/>
			</div>-->
		</div>
      </div>

	  <div class="col-md-12 text-center" v-else-if="loading">
		<i class="fas fa-spinner fa-spin fa-3x text-brand"></i>
	  </div>

	  <!-- nothing loaded (chain or API unreachable): say so and offer a retry -->
	  <div class="col-md-12 text-center py-4 activity-load-failed" v-else>
		<p class="text-muted">{{ $t('Activity_Load_Failed') }}</p>
		<button type="button" class="btn btn-brand" @click="loadReports()">
		  <i class="fas fa-redo" aria-hidden="true"></i> {{ $t('Blog_Retry') }}
		</button>
	  </div>

      <!-- show load more button if there are more posts available -->
      <div class="text-center" v-if="moreReportsAvailable">
        <a href="#" class="btn btn-brand" @click.prevent="loadMore()">
          {{ $t('load_more') }}
          <i class="fas fa-spinner fa-spin" v-if="loadingMore"></i>
        </a>
      </div>
    </div>

    <Footer />
    <client-only>
      <div>

		<ReportModal :report="activeReport" @nextReport="nextReport(1)" @prevReport="nextReport(-1)"/>
		<DailyActivityChartModal :report="activeReport" />
		<EditPostModal />
		<VoteModal :report="activeReport"/>
		<NotifyModal :modalTitle="$t('Actifit_Info')" :modalText="$t('VP_desc')"/>
		<NotifyModal id="notifyModalRC" ref="notifyModalRC" :modalTitle="$t('Actifit_Info')" :modalText="$t('RC_desc')"/>
        <notifications :group="'success'" :position="'top center'" :classes="'vue-notification success'" />
		<notifications :group="'warn'" :position="'top center'" :classes="'vue-notification warn'" />
        <notifications :group="'error'" :position="'top center'" :classes="'vue-notification error'" />
      </div>
    </client-only>
  </div>
</template>

<script>
  import NavbarBrand from '~/components/NavbarBrand'
  import Report from '~/components/Report'
  import Footer from '~/components/Footer'
  import ReportModal from '~/components/ReportModal'
  import EditPostModal from '~/components/EditPostModal'
  import VoteModal from '~/components/VoteModal'
  import VotingStatus from '~/components/VotingStatus'
  import NotifyModal from '~/components/NotifyModal'
  import DailyActivityChartModal from '~/components/DailyActivityChartModal'
  import ListHeadingSection from '~/components/ListHeadingSection.vue'

  import { mapGetters } from 'vuex'

  export default {
    head () {
		return {
		  title: `Activity Reports - Actifit.io`,
		  meta: [
			{ hid: 'description', name: 'description', content: `Browse fitness activity reports from the Actifit community. See how members earn crypto rewards for walking, running, and daily exercise.` },
			{ hid: 'ogdescription', property: 'og:description', content: `Browse fitness activity reports from the Actifit move-to-earn community.` },
			{ hid: 'ogtitle', property: 'og:title', content: 'Activity Reports - Actifit.io' }
		  ]
		}
	},
	components: {
      NavbarBrand,
      Report,
      Footer,
      ReportModal,
	    EditPostModal,
      VoteModal,
      ListHeadingSection,
      VotingStatus,
      NotifyModal,
      DailyActivityChartModal
    },
    data () {
      return {
        loading: true, // initial loading state
        loadingMore: false, // loading state for loading more reports
		splitFactor: 9,
		inlineAds: 2,
      }
    },
    computed: {
	  ...mapGetters('steemconnect', ['user']),
      ...mapGetters(['reports', 'moreReportsAvailable', 'activeReport'])
    },
	watch: {
	  user: 'fetchUserData',
	},
    methods: {
	  nextReport (direction){
		let rptId = this.activeReport.rptId;
		console.log(rptId);
		let proceed = false;
		if (direction < 0){
			console.log('move back');
			if (rptId >= 1){
				rptId -= 1;
				proceed = true;
			}
		}else{
			console.log('move front');
			if (rptId < this.reports.length){
				rptId += 1;
				proceed = true;
			}
		}
		if (proceed){
			this.reports[rptId].rptId = rptId;
			this.$store.commit('setActiveReport', this.reports[rptId]);
		}
	  },
      async loadMore () {
        this.loadingMore = true
		let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
		this.$store.commit('setBchain', cur_bchain);
        try {
          await this.$store.dispatch('fetchReports')
        } catch (e) {
          console.error('activity: could not load more reports', e)
        } finally {
          this.loadingMore = false
        }
      },
	  async loadReports () {
		this.loading = true
		try {
		  await this.$store.dispatch('fetchReports')
		} catch (e) {
		  console.error('activity: could not load reports', e)
		} finally {
		  this.loading = false
		}
	  },
	  fetchUserData () {
		if (typeof this.user != 'undefined' && this.user != null){
		  this.$store.dispatch('fetchUserTokens')
		  this.$store.dispatch('fetchUserRank')
		  this.$store.dispatch('fetchReferrals')
		}
	  },
    },
    async mounted () {
      // reset previously fetched posts to get latest
      this.$store.commit('setReports', [])

      // disable load more button and only show if there actually are more posts to load
      this.$store.commit('setMoreReportsAvailable', false)

	  this.$store.dispatch('steemconnect/login')
	  this.fetchUserData();

      // fetch reports
	  let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'');
	  this.$store.commit('setBchain', cur_bchain);

      await this.loadReports()
    }
  }
</script>
<style>

</style>
