<template>
  <!-- single post item for activity pages -->
  <div>
    <div :class="[isOnlyPost ? 'card post single' : { 'card-pinned': isPostPinned, 'card post': isStandardPost }, { 'is-comment': post.parent_author }]">
      <CardHeader :title="post.title" :link="buildLink" :showExternalLink="false">
        <span v-if="isPostPinned" :title="$t('pinned_post')"> <i class="fas fa-thumbtack text-warning"></i></span>
      </CardHeader>

      <div class="post-body p-1">
        <div class="row" v-if="post.parent_author">
          <div class="col-12">
            <span class="d-flex justify-content-end align-items-center">
              <div>
                <span v-if="isPostReblog"><i class="far fa-share-square text-brand" /></span>
                <i class="fas fa-reply text-brand"></i> 
                <UserHoverCard :username="post.parent_author" />
              </div>
            </span>
          </div>
        </div>
        <div class="row">
          <div class="col-1 align-content-around" v-if="isPostReblog"><i class="far fa-share-square text-brand" /></div>
          <div :class="isPostReblog ? 'col-6 post-reblog' : 'col-8'">
            <UserHoverCard :username="post.author" />
          </div>
          <div class="col-4 text-right m-auto">
            <small class="text-muted d-block" :title="date">{{ $getTimeDifference(this.post.created) }}</small>
          </div>
        </div>

        <CardBody

          :cardData="post"
          modalTarget="#postModal"
          :snippet="postDescription"
          :readMoreUrl="buildLink"
          expandableSnippet
          :imageLoadFailed="imageLoadFailed"
          :imageLoading="imageLoading"
          :imageGeneration="imageGeneration"
          :currentImageSrc="currentImageSrc"
          :allImages="allImages"
          :currentImageIndex="currentImageIndex"
          @open-modal="post.pstId = pstId; $store.commit('setActivePost', post)"
          @image-load="onImageLoad"
          @image-error="onImageError"
          @next-image="nextImage"
          @prev-image="prevImage"
          @go-to-image="goToImage"
        />
      </div>

      <div class="post-footer mt-auto p-1">
        <CardActions
          :cardData="post"
          modalTarget="#postModal"
          voteModalTarget="#voteModal"
          :user="user"
          :voteCount="getVoteCount"
          :hasVoted="postUpvoted"
          @vote-prompt="votePrompt($event)"
          @reblog="$reblog(user, post)"
          @open-modal="post.pstId = pstId; $store.commit('setActivePost', post)"
        >
          <template #extra-actions>
            <social-sharing :url="shareUrl" :title="post.title" :description="socialSharingDesc" :quote="socialSharingQuote" :hashtags="hashtags" twitter-user="actifit_fitness" network-tag="a" inline-template>
              <span class="share-links-actifit">
                <network network="twitter"><i class="fab fa-x-twitter text-brand" title="twitter"></i></network>
              </span>
            </social-sharing>
            <a href="#" class="text-brand" @click="$store.commit('setEditPost', post)" data-toggle="modal" data-target="#editPostModal" v-if="user && post.author === user.account.name" :title="$t('Edit_note')"><i class="fas fa-edit"></i></a>
            <a :href="buildLink" target="_blank" rel="noopener noreferrer" class="text-brand" :title="$t('read_more_small')"><i class="fas fa-book-open"></i></a>
          </template>
        </CardActions>

        <!-- Payout info remains here as it is unique -->
        <div class="row details mt-2">
          <div class="col-12">
            <img src="/img/STEEM.png" class="mr-1 currency-logo-small" v-if="cur_bchain == 'STEEM'" alt="">
            <img src="/img/HIVE.png" class="mr-1 currency-logo-small" v-else-if="cur_bchain == 'HIVE'" alt="">
            <span v-if="postPaid()">
              <span class="m-1" :class="{ 'declined-payout': isDeclined }" :title="$t('author_payout')"><i class="fa-solid fa-user"></i> {{ paidValue() }}</span>
              <span class="m-1" :class="{ 'declined-payout': isDeclined }" :title="$t('voters_payout')"><i class="fa-solid fa-users"></i> {{ post.curator_payout_value }}</span>
              <i class="fa-solid fa-check text-green text-bold"></i>
            </span>
            <span v-else>
              <span class="text-brand text-bold" :class="{ 'declined-payout': isDeclined }">{{ post.pending_payout_value.replace('SBD', '') }}</span>
              <i class="fa-solid fa-hourglass-half text-brand m-1" :title="$t('hive_payouts_wait')"></i>
            </span>
            <span v-if="hasBeneficiaries()" :title="beneficiariesDisplay()" @click="toggleTooltip()" @mouseenter="showTooltip()" @mouseleave="hideTooltip()" @touchstart="showTooltip()" @touchend="hideTooltip()">
              <i class="fas fa-user-pen"><sup>{{ post.beneficiaries.length }}</sup></i>
              <div class="custom-tooltip" v-if="isTooltipVisible">{{ beneficiariesDisplay() }}</div>
            </span>
          </div>
          <div class="col-6 text-right" v-if="afitReward != ''">
            <small><img src="/img/actifit_logo.png" class="mr-1 currency-logo-small" alt="">{{ afitReward }} {{ $t('AFIT_Token') }}</small>
          </div>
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

// Import new components
import CardHeader from './CardHeader.vue'
import CardBody from './CardBody.vue'
import CardActions from './CardActions.vue'

export default {
  mixins: [commonCardMixin],
  props: ['post', 'displayUsername', 'pstId', 'explorePost'],
  components: {
    SocialSharing,
    UserHoverCard,
    CardHeader,
    CardBody,
    CardActions
  },
  computed: {
    shareUrl () {
      return postShareUrl(this.post.author, this.post.permlink, 'share')
    },
    ...mapGetters('steemconnect', ['user']),
    ...mapGetters(['moderators', 'userPosts']),
    cardData () { return this.post },
    // END: ADDED COMPUTED PROPERTY
    isOnlyPost () { return this.userPosts && this.userPosts.length === 1 },
    buildLink () { return this.post.url || ('/' + this.post.author + '/' + this.post.permlink) },
    // full cleaned body (like Report.vue's reportDescription) so CardBody clamps it and shows
    // "Read more" on overflow — bodySnippet is pre-truncated to 150 and never overflows
    postDescription () {
      if (!this.post || !this.post.body) return ''
      return this.$cleanBody(this.post.body, true, true).replace(/<[^>]+>/g, '')
    },
    isPostReblog () { return this.displayUsername && this.displayUsername !== this.post.author },
    isPostPinned () { return this.post.stats ? this.post.stats.is_pinned : false },
    isStandardPost () { return !this.explorePost },
    date () {
      const date = new Date(this.post.created)
      const minutes = date.getMinutes()
      return date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear() + ' ' + date.getHours() + ':' + (minutes < 10 ? '0' + minutes : minutes)
    }
  },
  mounted () {
    console.log('display user:',this.displayUsername);
    this.$nextTick(() => { this.initializeCard() })
  }
}
</script>

<style lang="sass" scoped>
/* Scoped SASS for elements remaining in Post.vue */
.post
  height: 100%
  a
    color: #333
    &:hover
      text-decoration: none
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
/* Scoped CSS for elements remaining in Post.vue */
.post-title { min-height: 60px; } /* Kept for backward compatibility, but CardHeader has its own */
.card { box-shadow: 3px 3px 3px rgb(255 0 0 / 40%); overflow: hidden; }
.card { min-height: 400px; }
/* When rendering a comment (post.parent_author present) don't force the large min-height */
.card.is-comment { min-height: auto; }
.card-pinned { box-shadow: 3px 3px 3px rgba(204, 204, 0, 0.4); overflow: hidden; }
.single { min-width: 17em; }
.post { vertical-align: top; }
.post-reblog { font-style:italic; }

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
