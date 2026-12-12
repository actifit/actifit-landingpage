<template>
  <!-- single report item for activity pages -->
  <div>
    <div class="card report">
      <CardHeader :title="report.title" :link="report.url" :showRewardedCheck="this.afitReward > 0" :showExternalLink="false" accent />
      <div class="report-body p-2">
        <!-- Author/Date row (remains here) -->
        <div class="row pb-1">
          <div class="col-8">
            <UserHoverCard :username="report.author" />
          </div>
          <div class="col-4 text-right">
            <small class="text-muted" :title="date">{{ $getTimeDifference(report.created) }}</small>
          </div>
        </div>

        <CardBody
          :cardData="report"
          modalTarget="#reportModal"
          :snippet="reportDescription"
          :readMoreUrl="report.url"
          expandableSnippet
          :imageLoadFailed="imageLoadFailed"
          :imageLoading="imageLoading"
          :imageGeneration="imageGeneration"
          :currentImageSrc="currentImageSrc"
          :allImages="allImages"
          :currentImageIndex="currentImageIndex"
          @open-modal="report.rptId = rptId; $store.commit('setActiveReport', report)"
          @image-load="onImageLoad"
          @image-error="onImageError"
          @next-image="nextImage"
          @prev-image="prevImage"
          @go-to-image="goToImage"
        />

        <!-- Unique Report Details (remain here) -->
        <div class="row details mt-2">
          <div class="col-8">
            <small class="d-block"><b>{{ $t('Activity_Type') }}:</b></small>
            <small class="d-block text-truncate" :title="type">{{ type }}</small>
          </div>
          <div class="col-4 text-right">
            <small><b>{{ $t('Activity_Count') }}:</b><br>{{ steps }}</small>
          </div>
        </div>

        <!-- 3. Replaced with CardActions component -->
        <CardActions
          :cardData="report"
          modalTarget="#reportModal"
          voteModalTarget="#voteModal"
          :user="user"
          :voteCount="getVoteCount"
          :hasVoted="postUpvoted"
          @vote-prompt="votePrompt($event)"
          @reblog="$reblog(user, report)"
          @open-modal="report.rptId = rptId; $store.commit('setActiveReport', report)"
        >
          <!-- Slot for the report-specific right-side actions -->
          <template #extra-actions>
            <social-sharing :url="shareUrl" :title="report.title" :description="socialSharingDesc" :quote="socialSharingQuote" :hashtags="hashtags" twitter-user="actifit_fitness" network-tag="a" inline-template>
              <span class="share-links-actifit">
                <network network="twitter"><i class="fab fa-x-twitter text-brand" title="X (twitter)"></i></network>
              </span>
            </social-sharing>
            <a href="#" class="text-brand pr-2" @click="report.rptId = rptId; $store.commit('setActiveReport', report)" data-toggle="modal" data-target="#dailyActivityChartModal" :title="$t('Activity_chart')">
              <i class="fas fa-chart-line"></i>
            </a>
            <a href="#" class="text-brand" @click="$store.commit('setEditPost', report)" data-toggle="modal" data-target="#editPostModal" v-if="user && report.author === user.account.name" :title="$t('Edit_note')">
              <i class="fas fa-edit p-2"></i>
            </a>
            <a :href="report.url" target="_blank" rel="noopener noreferrer" class="text-brand" :title="$t('read_more_small')">
              <i class="fas fa-book-open"></i>
            </a>
          </template>
        </CardActions>

        <!-- Unique Payout/Charity/Moderator sections (remain here) -->
        <div class="row details mt-2">
          <div class="col-6 payoutCustomDisplay">
            <img src="/img/STEEM.png" class="mr-1 currency-logo-small" v-if="cur_bchain == 'STEEM'" alt="">
            <img src="/img/HIVE.png" class="mr-1 currency-logo-small" v-else-if="cur_bchain == 'HIVE'" alt="">
            <span v-if="postPaid()">
              <span class="m-1" :class="{ 'declined-payout': isDeclined }" :title="$t('author_payout')"><i class="fa-solid fa-user"></i> {{ paidValue() }}</span>
              <span class="m-1" :class="{ 'declined-payout': isDeclined }" :title="$t('voters_payout')"><i class="fa-solid fa-users"></i> {{ report.curator_payout_value }}</span>
              <i class="fa-solid fa-check text-green text-bold"></i>
            </span>
            <span v-else>
              <span class="text-brand text-bold" :class="{ 'declined-payout': isDeclined }">{{ report.pending_payout_value.replace('SBD', '') }}</span>
              <i class="fa-solid fa-hourglass-half text-brand m-1" :title="$t('hive_payouts_wait')"></i>
            </span>
            <span v-if="hasBeneficiaries()" :title="beneficiariesDisplay()" @click="toggleTooltip()" @mouseenter="showTooltip()" @mouseleave="hideTooltip()" @touchstart="showTooltip()" @touchend="hideTooltip()">
              <i class="fas fa-user-pen"><sup>{{ report.beneficiaries.length }}</sup></i>
              <div class="custom-tooltip" v-if="isTooltipVisible">{{ beneficiariesDisplay() }}</div>
            </span>
          </div>
          <div class="col-6 text-right">
            <img src="/img/actifit_logo.png" class="mr-1 currency-logo-small" :title="$t('afit_payout')" alt="">{{ afitReward }} {{ $t('AFIT_Token') }}
          </div>
        </div>
        <div class="row details mt-2 text-brand full-afit-txt" v-if="this.meta.full_afit_pay == 'on'">
          <div class="col-8">
            <i class="fas fa-star"></i><small> {{ $t('Full_AFIT_Payout_Mode') }} </small><i class="fas fa-star"></i>
          </div>
          <div class="col-4 text-right" v-if="!postPaid()"><small> {{ $t('Pending_Pay') }} </small></div>
          <div class="col-4 text-right" v-else><small> {{ fullAFITReward }} {{ $t('AFIT_Token') }} </small></div>
        </div>
        <div class="row details mt-2 text-brand full-afit-txt" v-if="this.meta.charity">
          <div class="col-6">
            <i class="fas fa-dove"></i><small> {{ $t('Charity_Post') }} </small><i class="fas fa-dove"></i>
          </div>
          <div class="col-6 text-right"><small><a :href="$hiveProfileUrl(this.meta.charity[0])" target="_blank" rel="noopener noreferrer">@{{ this.meta.charity[0] }}</a></small></div>
        </div>
        <div class="row details mt-2 text-brand full-afit-txt" v-if="isUserModerator">
          <div class="col-6 text-brand">
            <div v-if="appType == 'iOS'"><i class="fab fa-apple"></i> iOS</div>
            <div v-else-if="appType == 'Android'"><i class="fab fa-android"></i> Android</div>
            <div class="mt-2">App: {{ appVersion }}</div>
          </div>
          <div class="col-6" style="text-align: right">
            <span v-if="trackingDevice == 'Fitbit Tracking'"><img src="https://upload.wikimedia.org/wikipedia/commons/e/e0/Fitbit_logo.svg" width="60px" alt=""><div class="mt-2">{{ trackingDevice }}</div></span>
            <span v-else-if="trackingDevice == 'healthapp'"><img src="https://upload.wikimedia.org/wikipedia/commons/4/4e/Health_icon_iOS_12.png" width="60px" alt=""><div class="mt-2">{{ $t('healthapp') }}</div></span>
            <div v-else>{{ trackingDevice }}</div>
          </div>
          <div class="col-12 text-brand mt-2">UserID: {{ actUserID }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import UserHoverCard from './UserHoverCard.vue'
import { mapGetters } from 'vuex'
import SocialSharing from 'vue-social-sharing'
import { postShareUrl } from '~/utils/utm'
import { commonCardMixin } from '~/plugins/commonCardMixin.js'

// Import the new reusable components
import CardHeader from './CardHeader.vue'
import CardBody from './CardBody.vue'
import CardActions from './CardActions.vue'

export default {
  mixins: [commonCardMixin],
  props: ['report', 'rptId'],
  components: {
    SocialSharing,
    UserHoverCard,
    // Register the new components
    CardHeader,
    CardBody,
    CardActions
  },
  computed: {
    shareUrl () {
      return postShareUrl(this.report.author, this.report.permlink, 'share')
    },
    ...mapGetters('steemconnect', ['user']),
    ...mapGetters(['moderators']),
    cardData () {
      return this.report
    },
    reportDescription () {
      if (!this.report || !this.report.body) return ''
      return this.$cleanBody(this.report.body, true, true).replace(/<[^>]+>/g, '')
    },
    // Component-specific computed properties
    date () {
      const date = new Date(this.report.created)
      const minutes = date.getMinutes()
      return date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear() + ' ' + date.getHours() + ':' + (minutes < 10 ? '0' + minutes : minutes)
    },
    steps () {
      const raw = this.meta.step_count ? this.meta.step_count[0] : ''
      const n = Number(raw)
      // thousand separator for the activity count, e.g. 6495 -> 6,495
      return (raw !== '' && !isNaN(n)) ? n.toLocaleString('en-US') : raw
    },
    type () {
      return this.meta.activity_type ? this.meta.activity_type.join(', ') : ''
    },
    appType () {
      return this.meta.appType
    },
    appVersion () {
      return this.meta.app
    },
    actUserID () {
      return Array.isArray(this.meta.actifitUserID) && this.meta.actifitUserID.length > 0
        ? this.meta.actifitUserID[0]
        : this.meta.actifitUserID
    },
    trackingDevice () {
      return Array.isArray(this.meta.dataTrackingSource) && this.meta.dataTrackingSource.length > 0
        ? this.meta.dataTrackingSource[0]
        : this.meta.dataTrackingSource
    }
  },
  methods: {
    // Called by the card mixin once the card comes near the screen.
    fetchCardExtraStats () {
      fetch(process.env.actiAppUrl + 'getPostFullAFITPayReward?user=' + this.report.author + '&url=' + this.report.url)
        .then(res => res.json())
        .then(json => { this.fullAFITReward = json.token_count })
        .catch(e => console.error('Error fetching full AFIT reward:', e))
    }
  },
  async mounted () {
    // This now initializes the mixin logic for this component instance
    this.initializeCard()
  }
}
</script>

<style lang="sass" scoped>
/* Scoped SASS for elements remaining in Report.vue */
.report
  height: 100%
  a
    color: #333
    &:hover
      text-decoration: none
  .details
    line-height: 1rem
  .user-avatar
    width: 20px
    height: 20px
    background-position: center center
    background-size: cover
    border-radius: 50%
    float: left
    border: solid 1px #ddd
</style>
<style scoped>
/* Scoped CSS for elements remaining in Report.vue. Carousel styles were moved to CardBody.vue */
.full-afit-txt { font-style: italic; }
.check-tooltip { color: white; }
.card { box-shadow: 3px 3px 3px rgb(255 0 0 / 40%); }
.payoutCustomDisplay { line-height: 1.5; }

/* Normalize the share (X) button to match the blog card — same size / spacing as its siblings */
.share-links-actifit {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.share-links-actifit ::v-deep a,
.share-links-actifit ::v-deep button {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 4px;
  line-height: 1;
  color: inherit;
  text-decoration: none;
  transition: color .15s ease;
}
.share-links-actifit ::v-deep a:hover,
.share-links-actifit ::v-deep button:hover,
.share-links-actifit ::v-deep a:hover i,
.share-links-actifit ::v-deep button:hover i {
  color: #ff112d !important;
}
</style>
