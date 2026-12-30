<template>
  <div>
    <NavbarBrand />

    <div v-if="!isLoading && report && report.author" class="container-fluid px-md-3 pt-5 mt-5 pb-5">

      <div class="row" ref="pageRow">
        <!-- Main Content Column -->
        <div class="col-md-8 order-md-2">

          <!-- This container now uses CSS 'sticky' to achieve the two-stage scroll -->
          <div class="main-content-scroll-container" ref="mainContentScroller">

            <!-- The wrapper with 'row' class solves the scrollbar issue -->
            <div class="content-wrapper row">

              <!-- THE FINAL FIX: Adding col-12 restores the design -->
              <div class="col-12 text-right">
                <ChainSelection />
              </div>
              <div class="report-head mb-3 col-md-12" ref="reportHead">
                <div v-if="report.parent_author" class="text-right">
                  <UserHoverCard :username="report.parent_author" />
                  <i class="fas fa-reply text-brand"></i> {{ $t('viewing_comment_note') }} <a
                    :href="buildParentLink">{{ $t('view_parent_thread') }}</a>
                </div>

                <h1>{{ report.title }}</h1>
                <div class="main-user-info pl-4" ref="reportTarget">
                  <h5 class="text-brand">
                    <UserHoverCard :username="report.author" show-cosmetics />
                  </h5>
                  <a :href="buildLink" class="p-1"><span class="date-head spec-btns" :title="date">{{ $getTimeDifference(report.created) }}</span> <i class="fas fa-link spec-btns"></i></a>
                  <i :title="$t('copy_link')" class="fas fa-copy spec-btns" v-on:click="copyContent"></i>
                  <i v-if="translationLoading" class="fas fa-spinner fa-spin spec-btns" :title="$t('translating_content')"></i>
                  <i v-else-if="!showTranslated" class="fa-solid fa-language spec-btns" v-on:click="translateContent" :title="$t('translate_content')"></i>
                  <div class="header-post-actions">
                    <CardActions
                      :cardData="report"
                      :user="user"
                      :voteCount="getVoteCount"
                      :hasVoted="userVotedThisPost()"
                      :showReply="!!user"
                      :showEdit="!!(user && user.account.name === report.author)"
                      :showDelete="!!(user && user.account.name === report.author && postDeletable())"
                      :deleting="deleting"
                      @reply="toggleCommentBox"
                      @vote-prompt="votePrompt($event)"
                      @open-modal="headToComments"
                      @reblog="$reblog(user, report)"
                      @edit="editThisPost"
                      @delete="deletePost"
                    />
                  </div>
                  <div class="modal-header">
                    <div class="report-tags p-1" v-html="$fetchReportTags(report)"></div>
                  </div>
                </div>
                <div v-if="showTranslated" class="translation-notice">
                  <span>{{ $t('auto_translated_content') }}</span>
                  <a href="#" v-on:click="cancelTranslation">{{ $t('click_to_view_original') }}</a>
                </div>
              </div>

              <div class="post-body col-md-12">
                <PhishingGuard :author="report.author" :body="report.body">
                  <SafeRemarkable ref="remarkableContent" :source="proxiedBody"
                    :options="{ 'html': true, 'breaks': true, 'typographer': true }"></SafeRemarkable>
                </PhishingGuard>
              </div>


              <div class="col-md-12 post-detail-footer" id="main-footer">
                <div class="post-detail-footer__summary">
                  <CardActions
                    :cardData="report"
                    :user="user"
                    :voteCount="getVoteCount"
                    :hasVoted="userVotedThisPost()"
                    :showReply="!!user"
                    @reply="toggleCommentBox"
                    @vote-prompt="votePrompt($event)"
                    @open-modal="headToComments"
                    @reblog="$reblog(user, report)"
                  />

                  <div class="post-detail-footer__payout">
                    <span class="post-detail-payout" :title="postPayout">
                      <span :title="afitReward + ' ' + $t('AFIT_Token')">
                        <i class="fas fa-running text-brand mr-1"></i>{{ afitReward }} {{ $t('AFIT_Token') }}
                      </span>
                      <img src="/img/STEEM.png" class="currency-logo-small" v-if="cur_bchain == 'STEEM'" alt="">
                      <img src="/img/HIVE.png" class="currency-logo-small" v-else-if="cur_bchain == 'HIVE'" alt="">
                      <img src="/img/BLURT.png" class="currency-logo-small" v-else-if="cur_bchain == 'BLURT'" alt="">
                      <span v-if="postPaid()">
                        <span :class="{ 'declined-payout': isDeclined }" :title="$t('author_payout')">
                          <i class="fa-solid fa-user"></i> {{ paidValue() }}
                        </span>
                        <span :class="{ 'declined-payout': isDeclined }" :title="$t('voters_payout')">
                          <i class="fa-solid fa-users"></i> {{ report.curator_payout_value }}
                        </span>
                        <i class="fa-solid fa-check post-detail-payout__paid"></i>
                      </span>
                      <span v-else>
                        <span :class="{ 'declined-payout': isDeclined }">{{ report.pending_payout_value.replace('SBD', '') }}</span>
                        <i class="fa-solid fa-hourglass-half post-detail-payout__wait" :title="$t('hive_payouts_wait')"></i>
                      </span>
                      <span v-if="hasBeneficiaries()" class="post-detail-payout__muted" :title="beneficiariesDisplay()">
                        <i class="fas fa-user-pen"><sup>{{ report.beneficiaries.length }}</sup></i>
                      </span>
                    </span>
                    <button type="button" class="post-detail-payout-toggle"
                      @click="displayMorePayoutData = !displayMorePayoutData" :title="$t('more_token_rewards')"
                      :aria-expanded="displayMorePayoutData ? 'true' : 'false'">
                      <i class="fas fa-chevron-circle-down" v-if="!displayMorePayoutData"></i>
                      <i class="fas fa-chevron-circle-up" v-else></i>
                    </button>
                  </div>
                </div>

                <div class="post-detail-footer__tokens" v-if="displayMorePayoutData">
                  <small v-for="(token, index) in tokenRewards" :key="index" :title="displayTokenValue(token)">
                    {{ displayTokenValue(token) }} |
                  </small>
                </div>

                <div class="post-detail-footer__sharing">
                  <social-sharing :url="formattedReportUrl" :title="report.title" :description="socialSharingDesc" network-tag="a"
                    :quote="socialSharingQuote" :hashtags="hashtags" twitter-user="actifit_fitness" inline-template>
                    <div class="share-links-actifit">
                      <network network="facebook"><i class="fab fa-facebook" title="facebook"></i></network>
                      <network network="twitter"><i class="fab fa-twitter" title="twitter"></i></network>
                      <network network="telegram"><i class="fab fa-telegram" title="telegram"></i></network>
                      <network network="whatsapp"><i class="fab fa-whatsapp" title="whatsapp"></i></network>
                      <network network="linkedin"><i class="fab fa-linkedin" title="linkedin"></i></network>
                      <network network="reddit"><i class="fab fa-reddit" title="reddit"></i></network>
                      <network network="skype"><i class="fab fa-skype" title="skype"></i></network>
                      <network network="sms"><i class="fas fa-comment" title="SMS"></i></network>
                      <network network="email"><i class="fa fa-envelope" title="email"></i></network>
                    </div>
                  </social-sharing>
                </div>
              </div>
              <div class="modal-footer col-md-12" v-if="meta.full_afit_pay == 'on'">
                <div class="text-brand"><i class="fas fa-star"></i><small> {{ $t('Full_AFIT_Payout_Mode') }} </small><i class="fas fa-star"></i></div>
                <div class="text-brand" v-if="!postPaid()"><small> {{ $t('Pending_Pay') }} </small></div>
                <div class="text-brand" v-else><small> {{ fullAFITReward }} {{ $t('AFIT_Token') }} </small></div>
              </div>
              <div class="modal-footer col-md-12 text-brand" v-if="meta.charity">
                <i class="fas fa-dove"></i><small> {{ $t('Charity_Post') }} </small><i class="fas fa-dove"></i>
                <small><a :href="$hiveProfileUrl(meta.charity[0])" target="_blank" rel="noopener noreferrer">@{{ meta.charity[0] }}</a></small>
              </div>
              <transition name="fade">
                <div class="report-reply col-md-12" v-if="commentBoxOpen">
                  <CustomTextEditor ref="editor" :initialContent="replyBody"></CustomTextEditor>
                  <a href="#" @click.prevent="postResponse($event)" class="btn btn-brand border reply-btn w-25">
                    {{ $t('Post') }}
                    <i class="fas fa-spin fa-spinner" v-if="loading"></i>
                  </a>
                  <a href="#" @click.prevent="resetOpenComment()" class="btn btn-brand border reply-btn w-25">{{ $t('Cancel') }}</a>
                  <a href="#" @click.prevent="insertModSignature" class="btn btn-brand border reply-btn w-25"
                    v-if="(user && moderators.find(mod => mod.name == user.account.name && mod.title == 'moderator'))">{{ $t('Short_Signature') }}</a>
                  <a href="#" @click.prevent="insertFullModSignature" class="btn btn-brand border reply-btn w-25"
                    v-if="(user && moderators.find(mod => mod.name == user.account.name && mod.title == 'moderator'))">{{ $t('Full_Signature') }}</a>
                </div>
              </transition>
              <div class="report-reply col-md-12" v-if="responsePosted">
                <a target="_blank" rel="noopener noreferrer"><div class="comment-user-section"><UserHoverCard :username="user.account.name" /></div></a>
                <SafeRemarkable :source="responseBody" :options="{ 'html': true, 'breaks': true, 'typographer': true }"></SafeRemarkable>
              </div>

              <div class="report-comments modal-body" v-if="report.children > 0" ref="commentsSection">
                <div v-if="commentsLoading" class="pb-md-2 text-center">
                  <i class="fas fa-spinner fa-spin text-brand"></i>
                </div>
                <Comments v-if="commentsAvailable" :author="commentEntries.author" :body="commentEntries.body"
                  :reply_entries.sync="commentEntries.reply_entries" :main_post_author="report.author"
                  :main_post_permlink="report.permlink" :main_post_cat="report.category" :depth="0" :key="reload" />
              </div>

            </div>

          </div>

        </div>

        <UserSidebar
          ref="userSidebar"
          :report="report"
          :author-account-info="authorAccountInfo"
          :author-afit-balance="authorAfitBalance"
          :user-rank="userRank"
          class="align-to-content"
        />
      </div>
    </div>

    <!-- The server render of a post: its title, author and text, so crawlers and link
         previews read the post instead of a spinner. The full page above replaces it once
         the browser has loaded the post. Same layout classes, so little moves when it does.
         Ahead of errorDisplay: if the browser's own load fails (say the Actifit API is
         down), the reader keeps the post the server already sent instead of an error. -->
    <div v-else-if="ssrArticle" class="container-fluid px-md-3 pt-5 mt-5 pb-5">
      <div class="row">
        <div class="col-md-8 order-md-2">
          <div class="main-content-scroll-container">
            <article class="content-wrapper row">
              <div class="report-head mb-3 col-md-12">
                <h1>{{ ssrArticle.title }}</h1>
                <div class="main-user-info pl-4">
                  <h5 class="text-brand"><a :href="'/@' + ssrArticle.author">@{{ ssrArticle.author }}</a></h5>
                </div>
              </div>
              <div v-if="notOnChain" class="col-md-12 alert alert-warning not-on-chain" role="status">
                <span>{{ errorDisplay }}</span>
                <button type="button" class="btn btn-brand btn-sm" v-on:click="switchToHive">{{ $t('switch_to_hive') }}</button>
              </div>
              <div class="post-body col-md-12">
                <div><div>
                  <!-- No v-html in the browser: an empty <span> leaves the server's HTML in
                       place during hydration, where v-html would replace it. -->
                  <span v-if="ssrBodyHtml" v-html="ssrBodyHtml"></span>
                  <span v-else></span>
                </div></div>
              </div>
            </article>
          </div>
        </div>
        <!-- The sidebar's column and loading state, so the text sits where the full page
             puts it instead of jumping across when the page swaps in. -->
        <!-- permlink too: this instance is reused for the full page, and its recent-posts
             list leaves out the post being read. Hidden (space kept) if the load failed,
             since its spinner would never stop. -->
        <UserSidebar :report="{ author: ssrArticle.author, permlink: $route.params.permlink }"
          class="align-to-content" :class="{ invisible: !!errorDisplay }" />
      </div>
    </div>

    <div v-else-if="errorDisplay" class="container pt-5 mt-5 pb-5">
      <div class="mb-3 text-center"><h4>{{ errorDisplay }}</h4></div>
      <div v-if="notOnChain" class="text-center">
        <button type="button" class="btn btn-brand" v-on:click="switchToHive">{{ $t('switch_to_hive') }}</button>
      </div>
    </div>

    <div v-else class="container pt-5 mt-5 pb-5">
      <div class="mb-3 text-center"><i class="fas fa-spin fa-spinner fa-3x text-brand"></i></div>
    </div>

    <VoteModal />
    <EditPostModal />
    <NotifyModal :modalTitle="$t('Actifit_Info')" :modalText="$t('VP_desc')" />

    <client-only>
      <div>
        <notifications :group="'success'" :position="'top center'" :classes="'vue-notification success'" />
        <notifications :group="'warn'" :position="'top center'" :classes="'vue-notification warn'" />
        <notifications :group="'error'" :position="'top center'" :classes="'vue-notification error'" />
      </div>
    </client-only>
    <Footer />
  </div>

</template>

<script>
import hive from '@hiveio/hive-js'
import steem from 'steem'
import blurt from '@blurtfoundation/blurtjs'
import { mapGetters } from 'vuex'
import { postShareUrl } from '~/utils/utm'
import VueScrollTo from 'vue-scrollto'
import { translateTextWithGemini } from '~/components/gemini-client.js';
import NavbarBrand from '~/components/NavbarBrand'
import ChainSelection from '~/components/ChainSelection'
import Footer from '~/components/Footer'
import VoteModal from '~/components/VoteModal'
import NotifyModal from '~/components/NotifyModal'
import UserHoverCard from '~/components/UserHoverCard.vue'
import CustomTextEditor from '~/components/CustomTextEditor'
import Comments from '~/components/Comments'
import SocialSharing from 'vue-social-sharing'
import SafeRemarkable from '~/components/SafeRemarkable.vue'
import PhishingGuard from '~/components/PhishingGuard.vue'
import UserSidebar from '~/components/UserSidebar.vue'
import EditPostModal from '~/components/EditPostModal'
import DOMPurify from 'dompurify'
import { declinedPayoutMixin } from '~/plugins/commonCardMixin.js'
import CardActions from '~/components/CardActions.vue'
import { renderPostBodyHtml } from '~/utils/ssrPostBody'

const scot_steemengine_api = process.env.steemEngineScot;
const scot_hive_api_param = process.env.hiveEngineScotParam;

export default {
  mixins: [declinedPayoutMixin],
  components: {
    NavbarBrand, ChainSelection, Footer, VoteModal, NotifyModal, UserHoverCard,
    CustomTextEditor, Comments, SocialSharing, SafeRemarkable, UserSidebar, EditPostModal,
    CardActions, PhishingGuard
  },
  head() {
    const title = `${this.pageTitle} - Actifit`;
    const description = `${this.desc} by ${this.username}`;
    // Twitter/Facebook require an https image; normalize protocol-relative and
    // legacy http (Steem-era) URLs, and fall back to the Actifit logo when a report
    // carries no usable image — so a preview never emits a dropped or
    // `content="undefined"` image.
    let image = this.postImg || '';
    if (image.indexOf('//') === 0) image = 'https:' + image;
    else if (image.indexOf('http://') === 0) image = 'https://' + image.slice(7);
    if (!/^https:\/\//i.test(image)) image = 'https://actifit.io/img/actifit_logo_med.png';
    const url = this.canonicalUrl;
    return {
      title: `${this.pageTitle}`,
      meta: [
        { hid: 'ogtitle', property: 'og:title', content: title },
        { hid: 'description', name: 'description', content: `${this.desc} by ${this.username} on Actifit — a move-to-earn fitness activity report rewarded with AFIT tokens.` },
        { hid: 'ogdescription', property: 'og:description', content: description },
        { hid: 'ogimage', property: 'og:image', content: image },
        { hid: 'url', property: 'og:url', content: url },
        { hid: 'ogtype', property: 'og:type', content: 'article' },
        // Twitter falls back to og:* but an explicit large-image card makes the post
        // image render prominently instead of a small thumbnail.
        { hid: 'twitter:card', name: 'twitter:card', content: 'summary_large_image' },
        { hid: 'twitter:title', name: 'twitter:title', content: title },
        { hid: 'twitter:description', name: 'twitter:description', content: description },
        { hid: 'twitter:image', name: 'twitter:image', content: image }
      ],
      link: [
        { hid: 'canonical', rel: 'canonical', href: url }
      ]
    }
  },
  async asyncData({ params, app, error, ssrContext }) {
    //let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE')
    //if (cur_bchain == 'HIVE'){
    //set HIVE as default chain, since we cannot use localstorage in here
    // This runs on EVERY render of a post URL, including ones that do not exist.
    // It only builds SEO meta tags - the post itself is fetched client-side in
    // mounted() - so a miss here costs nothing functional: the page still renders,
    // it just carries default meta. That is what makes the guards below safe.
    //
    // 2026-09-28 incident: this used to fall through to a BLURT lookup on ANY Hive
    // miss. Actifit is a Hive app, so in practice that fired almost exclusively on
    // URLs for posts that do not exist - which meant a crawler walking nonexistent
    // permlinks cost TWO upstream RPC round-trips each instead of one. Under a bot
    // flood that was enough to get us HTTP 429'd by api.hive.blog AND the Blurt node
    // simultaneously, and because neither call was inside the try below, every
    // rejection escaped asyncData unhandled. The SSR heap grew until V8 aborted with
    // "Reached heap limit - JavaScript heap out of memory", crash-looping the
    // container and taking actifit.io down repeatedly over several days.
    //
    // Both lookups are now individually guarded, and the Blurt fallback is OFF by
    // default: set BLURT_META_FALLBACK=true to restore it. A missing post now returns
    // safe default meta immediately instead of querying a second chain.
    const user_name = params.username.replace('@', '');
    let result = null;
    // true only when the node itself says there is no such post
    let hiveSaysMissing = false;
    try {
      await hive.api.setOptions({ url: process.env.hiveApiNode });
      result = await hive.api.getContentAsync(user_name, params.permlink);
      // hivemind answers a missing post with error -32602 ("Post a/b does not exist"),
      // which hive-js hands back as a JSON *string* instead of throwing
      hiveSaysMissing = typeof result === 'string' || (!!result && result.author === '');
    } catch (hiveErr) {
      // An upstream 429/timeout must not reject out of asyncData - that is the
      // unhandled rejection that filled the heap.
      console.log('asyncData: hive lookup failed - ' + (hiveErr && hiveErr.message));
    }
    if ((!result || !result.author) && process.env.blurtMetaFallback) {
      try {
        await blurt.api.setOptions({ url: process.env.blurtApiNode });
        result = await blurt.api.getContentAsync(user_name, params.permlink);
      } catch (blurtErr) {
        console.log('asyncData: blurt lookup failed - ' + (blurtErr && blurtErr.message));
      }
    }
    if (!result || !result.author) {
      // The node answered and there is no such post: 410 Gone on the server render, with
      // a short page (api/gone-page.js), so crawlers drop the URL instead of retrying it.
      // A failed lookup is not an answer and still renders the page; so does any
      // client-side navigation.
      if (process.server && hiveSaysMissing && !process.env.blurtMetaFallback && typeof error === 'function') {
        error({ statusCode: 410, message: 'Post not found' });
        return;
      }
      // Unknown or non-existent post: default meta, zero further upstream cost.
      return { desc: '', postImg: '' };
    }
    //console.log('pre-flight');
    //console.log(result);
    try {
      let post_meta = {};
      if (result.json_metadata && typeof result.json_metadata === 'string') {
        try {
          post_meta = JSON.parse(result.json_metadata);
        } catch (e) {
          console.warn('Failed to parse json_metadata:', e);
          // Fallback to empty object if parsing fails
        }
      }

      let imgs = post_meta.image;
      let meta_spec = {
        pageTitle: (result.title || 'Comment')+' by @'+result.author, //since $t is not accessible at this point
      }
      if (Array.isArray(imgs) && imgs.length > 0) {
        meta_spec.postImg = imgs[0];
      }

      //console.log(result);
      //console.log(result.body);

      // The description is 140 characters, so only the start of the body is needed. The
      // image-link regexes below backtrack on long crafted bodies (64 KB of repeated
      // steemitimages URLs took ~0.6 s of the server's single thread per request).
      const descSource = String(result.body || '').slice(0, 4000);
      //remove all tags from text
      let desc = descSource;
      if (process.client) {
        desc = DOMPurify.sanitize(descSource, { ALLOWED_TAGS: [] });
      } else {
        // Fallback for server-side execution where DOMPurify lacks a DOM
        desc = descSource.replace(/<[^>]*>?/gm, '');
      }

      //remove all links/image links
      let img_links_reg = /[!]?\[[\d\w\s-\.\(\)]*\]\(((((https?:\/\/usermedia\.actifit\.io\/))|((https:\/\/ipfs\.busy\.org\/ipfs\/))|((https:\/\/steemitimages\.com\/)))[\d\w-[\:\/\.\%]+|(https?:\/\/[.\d\w-\/\:\%\(\)]*\.(?:png|jpg|jpeg|gif)))[)]/igm;
      desc = desc.replace(img_links_reg, '');

      /* let's find images sent as pure URLs */
      img_links_reg = /(((https?:\/\/usermedia\.actifit\.io\/)[\d\w-]+)|((https:\/\/ipfs\.busy\.org\/ipfs\/)[\d\w-]+)|((https:\/\/steemitimages\.com\/)[\d\w-[\:\/\.]+)|(https?:\/\/[.\/\d\w-]*\.(?:png|jpg|jpeg|gif)))[\s]/igm;
      desc = desc.replace(img_links_reg, '');

      /* replace spaces with single separating space */
      desc = desc.replace(/\s+/g, ' ');

      /* cleanup some markdown known syntax */
      desc = desc.replace(/\#/g, '')
        .replace(/\*/g, '')
        .replace(/\_/g, '');

      //make sure we don't over consume desc size
      if (desc.length > 140) {
        desc = desc.substr(0, 140) + '...';
      }
      //console.log(desc);
      //prefer the author's on-chain preview description (json_metadata.description); fall back to the body-derived snippet
      const onchainDesc = (post_meta && typeof post_meta.description === 'string') ? post_meta.description.trim() : '';
      meta_spec.desc = onchainDesc || desc;

      // Server render only: the post's text for crawlers (see the ssrArticle block in the
      // template). The HTML goes on the request's ssrContext, not into the returned data,
      // so it is not sent a second time in the page's data payload.
      // Not for an account on @hiveio's phishing blacklist: the server render shows the
      // bait text with no warning in front of it, until the page's own guard loads.
      // The check is published by server/phishingAccounts.js (loaded by nuxt.config.js), not
      // required here: a require would also land in the browser bundle. (Under `nuxt dev`
      // the server bundle runs in its own context and does not see it: this omission is
      // only active with `nuxt build` + `nuxt start`, as in production.)
      const phishingCheck = process.server ? globalThis.__actifitIsPhishingAccount : null;
      const phishingAuthor = typeof phishingCheck === 'function' ? await phishingCheck(result.author) : false;
      if (phishingAuthor) {
        // nor the bait title, text and banner in the page's head and share previews
        meta_spec.pageTitle = 'Post by @' + result.author;
        meta_spec.desc = '';
        delete meta_spec.postImg;
      }
      if (process.server && ssrContext && !phishingAuthor) {
        try {
          const html = renderPostBodyHtml(result.body);
          if (html) {
            ssrContext.actifitPostHtml = html;
            meta_spec.ssrArticle = { title: result.title || '', author: result.author };
          }
        } catch (renderErr) {
          console.log('asyncData: post body render failed - ' + (renderErr && renderErr.message));
        }
      }
      return meta_spec;
    } catch (preerr) {
      console.log(preerr);
      // Return an object (not '') with safe meta defaults so head() never emits
      // "undefined …" when the post can't be loaded; pageTitle keeps its data() value.
      return { desc: '', postImg: '' };
    }
  },
  data() {
    return {
      isLoading: true, report: null, errorDisplay: '', authorAccountInfo: null,
      authorAfitBalance: null, userRank: null, afitReward: 0, fullAFITReward: '',
      tokenRewards: [], commentsLoading: true, commentBoxOpen: false, replyBody: '',
      responsePosted: false, responseBody: '', moderatorSignature: '', loading: false,
      pageTitle: 'Actifit Report', desc: '', postImg: '', showTranslated: false, safety_post_content: '',
	    translationLoading: false, translatedText: '', reload: 0, resizeObserver: null,
      displayMorePayoutData: false, cur_bchain: 'HIVE',
      socialSharingDesc: process.env.socialSharingDesc,
      socialSharingQuote: process.env.socialSharingQuote,
      hashtags: process.env.socialSharingHashtags,
      heightSyncObserver: null,
      deleting: false,
      loadSeq: 0,
      ssrArticle: null,
      // the chain the post was looked up on and not found (a Hive post opened with Blurt selected)
      notOnChain: '',
    }
  },
  computed: {
    cardData() { return this.report },
    // The post HTML asyncData left on this request's ssrContext; nothing in the browser.
    ssrBodyHtml() {
      if (!process.server) return '';
      const ctx = this.$ssrContext;
      return (ctx && ctx.actifitPostHtml) || '';
    },
    ...mapGetters('steemconnect', ['user', 'stdLogin']),
    ...mapGetters(['commentEntries', 'newlyVotedPosts', 'bchain', 'moderators', 'commentCountToday']),

    proxiedBody() {
      if (!this.report || !this.report.body) return '';
      // All the complex logic is now handled inside $cleanBody
      return this.$cleanBody(this.report.body);
    },

    body() { return this.report ? this.$cleanBody(this.report.body) : ''; },
    commentsAvailable() { return this.commentEntries != null && !this.commentsLoading; },
    date() {
      if (!this.report) return '';
      const date = new Date(this.report.created)
      const minutes = date.getMinutes()
      return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()} ${date.getHours()}:${minutes < 10 ? '0' + minutes : minutes}`
    },
    meta() {
      try { if (this.report && this.report.json_metadata) { return JSON.parse(this.report.json_metadata); } } catch (e) {}
      return {};
    },
    // Author handle usable at SSR (head() reads it for the OG/Twitter description).
    // `report` is client-only, so during the server render fall back to the route
    // param — which carries the '@author' — otherwise the description said
    // "… by undefined" for every post.
    username() {
      if (this.report && this.report.author) return this.report.author;
      const p = this.$route && this.$route.params && this.$route.params.username;
      return p ? p.replace('@', '') : '';
    },
    // Canonical post URL usable at SSR. `report` is populated client-side only, so
    // during the server render (when head() emits og:url/canonical for crawlers) it
    // is null — fall back to the route params, which ARE present server-side.
    canonicalUrl() {
      if (this.report) return `https://actifit.io/@${this.report.author}/${this.report.permlink}`;
      const p = this.$route && this.$route.params;
      if (p && p.username && p.permlink) {
        const author = p.username.charAt(0) === '@' ? p.username : '@' + p.username;
        return `https://actifit.io/${author}/${p.permlink}`;
      }
      return 'https://actifit.io';
    },
    buildLink() { return this.report ? `/@${this.report.author}/${this.report.permlink}` : '#'; },
    buildParentLink() { return this.report && this.report.parent_author ? `/@${this.report.parent_author}/${this.report.parent_permlink}` : '#'; },
    getVoteCount() { return (this.report && Array.isArray(this.report.active_votes)) ? this.report.active_votes.length : 0; },
    formattedReportUrl() { return this.report ? postShareUrl(this.report.author, this.report.permlink, 'share') : ''; },
    postPayout() {
      if (!this.report || this.postPaid()) return '';
      return this.report.pending_payout_value.replace('SBD', '').replace('STEEM', '').replace('HBD', '').replace('HIVE', '') + ' $';
    },
  },
  watch: {
    '$route.path': 'fetchPageData',
     bchain: async function (newBchain) {
      this.cur_bchain = newBchain;
      this.fetchPageData();
    },
  },
  methods: {
    toggleCommentBox() {
      this.commentBoxOpen = !this.commentBoxOpen;
    },
    headToComments() {
      if (this.$refs.commentsSection) {
        VueScrollTo.scrollTo(this.$refs.commentsSection, 500, {
          easing: 'ease-in-out',
          offset: -20,
          container: this.$refs.commentsSection.parentElement  // ✅ KEY FIX
        });
      }
    },
    syncColumnHeights() {
		if (!this.$refs.mainContentScroller || !this.$refs.userSidebar) {
		  return;
		}

		this.$nextTick(() => {
		  const mainContentEl = this.$refs.mainContentScroller;
		  const sidebarEl = this.$refs.userSidebar.$el;

		  if (!mainContentEl || !sidebarEl) return;

		  const sidebarHeight = sidebarEl.scrollHeight;
		  const viewportHeight = window.innerHeight - 90; // Top offset
		  const finalHeight = Math.max(sidebarHeight, viewportHeight);

		  mainContentEl.style.height = `${finalHeight}px`;
		});
	  },

    handleStorageChange(event) {
      if (event.key === 'access_token' || event.key === 'ssc_auth' || event.key === 'username') {
        this.$store.dispatch('steemconnect/login');
        this.fetchPageData();
      }
    },
    alignSidebar() {
      if (process.client) {
        this.$nextTick(() => {
          const sidebar = document.querySelector('.user-sidebar.align-to-content');
          const target = this.$refs.reportTarget;
          if (window.innerWidth < 768) {
            if (sidebar) sidebar.style.marginTop = '2rem';
            return;
          }
          if (sidebar && target) {
            const sidebarContainer = sidebar.parentElement;
            const targetRect = target.getBoundingClientRect();
            const sidebarContainerRect = sidebarContainer.getBoundingClientRect();
            const requiredMargin = targetRect.top - sidebarContainerRect.top;
            sidebar.style.marginTop = `${requiredMargin}px`;
          }
        });
      }
    },
    async fetchPageData() {
      this.isLoading = true; this.resetData();
      this.loadSeq = (this.loadSeq || 0) + 1;
      // A later load (chain switch, route change) supersedes this one: its late answer,
      // success or failure, must not land on the newer page.
      const seq = this.loadSeq;
      const author = this.$route.params.username.replace('@', '');
      const permlink = this.$route.params.permlink;
      try {
        this.cur_bchain = process.client ? localStorage.getItem('cur_bchain') || 'HIVE' : 'HIVE';
        let chainLnk = hive; let nodeUrl = process.env.hiveApiNode;
        if (this.cur_bchain === 'STEEM') { chainLnk = steem; nodeUrl = process.env.steemApiNode; }
        else if (this.cur_bchain === 'BLURT') { chainLnk = blurt; nodeUrl = process.env.blurtApiNode; }
        await chainLnk.api.setOptions({ url: nodeUrl });
        const reportData = await chainLnk.api.getContentAsync(author, permlink);
        if (seq !== this.loadSeq) return;
        if (!reportData || !reportData.author) throw new Error('Post not found');
        this.report = reportData;
        this.pageTitle = this.report.title || 'Comment' + ` by @${this.report.author}`;
        // Not awaited: the post shows as soon as it loads, and the sidebar fills in when
        // these arrive (it has its own loading state). A failure here only leaves the
        // sidebar empty; it no longer replaces a loaded post with an error.
        this.fetchSupplementaryData();
        this.fetchReportCommentData();
      } catch (err) {
        if (seq !== this.loadSeq) return;
        // Links to posts are mostly Hive posts. With another chain selected the lookup finds
        // nothing, and without this the reader was left on the server's plain-text copy
        // with no idea why.
        if (err && err.message === 'Post not found' && this.cur_bchain !== 'HIVE') {
          this.notOnChain = this.cur_bchain;
          this.errorDisplay = this.$t('post_not_on_chain').replace('_CHAIN_', this.cur_bchain === 'BLURT' ? 'Blurt' : 'Steem');
        } else {
          this.errorDisplay = "Could not load post. It may not exist or the network is busy.";
        }
        console.error(err);
      } finally {
        if (seq === this.loadSeq) {
          this.isLoading = false; this.alignSidebar();
          // The server's article stands in until the full page shows, which is now. Dropped
          // only then: dropped earlier, the short spinner showed in between and the page
          // jumped twice (CLS 1.4). Afterwards a reload (switching chain) shows the spinner,
          // not a stale title over an empty body. A failed load keeps it.
          if (this.report) this.ssrArticle = null;
        }
      }
    },
    async fetchSupplementaryData() {
        if (!this.report) return;
        const { author, url, permlink } = this.report;
        // A reload (chain switch, login in another tab) starts a new load; answers for an
        // earlier one are dropped so they cannot land on the new page.
        const seq = this.loadSeq;
        const set = (fn) => (val) => { if (seq === this.loadSeq) fn(val); };
        const scotApiUrl = this.cur_bchain === 'STEEM' ? `${scot_steemengine_api}@${author}/${permlink}` : `${scot_steemengine_api}@${author}/${permlink}${scot_hive_api_param}`;
        fetch(scotApiUrl).then(res => res.json()).then(set(json => { this.tokenRewards = Array.isArray(json) ? json : [] })).catch(e => { console.error("Scot API fetch failed:", e); this.tokenRewards = []; });
        const getJson = (path) => fetch(`${process.env.actiAppUrl}${path}`).then(res => res.json());
        const logFail = (what) => (err) => console.error(`${what} failed:`, err);
        // Each fills its part of the page as it arrives. The sidebar shows once the Hive
        // account is in; a slow or failing Actifit API no longer keeps it spinning.
        await Promise.all([
            hive.api.getAccountsAsync([author])
                .then(set(accounts => { if (accounts && accounts.length > 0) this.authorAccountInfo = accounts[0]; }))
                .catch(logFail('Author account')),
            getJson(`user/${author}`).then(set(afitData => { if (afitData) this.authorAfitBalance = afitData.tokens; }))
                .catch(logFail('AFIT balance')),
            getJson(`getRank/${author}`).then(set(rankData => { if (rankData) this.userRank = rankData; }))
                .catch(logFail('User rank')),
            getJson(`getPostReward?user=${author}&url=${url}`).then(set(json => { this.afitReward = json.token_count; }))
                .catch(logFail('Post reward')),
            getJson(`getPostFullAFITPayReward?user=${author}&url=${url}`).then(set(json => { this.fullAFITReward = json.token_count; }))
                .catch(logFail('Full AFIT reward')),
        ]);
    },
    fetchReportCommentData() {
      if (!this.report) return;
      this.commentsLoading = true;
      this.$store.dispatch('fetchReportComments', this.report)
        .catch(err => {
          console.error("Failed to refresh comments:", err);
          this.$notify({ group: 'error', text: 'Comment posted, but could not refresh the list.', position: 'top center' });
        })
        .finally(() => {
          this.commentsLoading = false;
          this.responsePosted = false;
          this.responseBody = '';
        });
    },
    // Same as picking Hive in the header's chain list; the bchain watcher reloads the post.
    // The store can already say HIVE while the saved choice says otherwise (the page reads
    // the saved one), and then the watcher does not fire, so reload directly.
    switchToHive() {
      const storeChanges = this.bchain !== 'HIVE';
      localStorage.setItem('cur_bchain', 'HIVE');
      this.$store.commit('setBchain', 'HIVE');
      if (!storeChanges) this.fetchPageData();
    },
    resetData() {
      this.isLoading = true; this.report = null; this.errorDisplay = ''; this.notOnChain = ''; this.authorAccountInfo = null; this.authorAfitBalance = null;
      this.userRank = null; this.afitReward = 0; this.tokenRewards = []; this.pageTitle = 'Loading...'; this.fullAFITReward = '';
      if (this.user) { this.moderatorSignature = ''; }
      if (this.$store) this.$store.commit('setCommentEntries', null);
    },
    copyContent(event) {
      navigator.clipboard.writeText(postShareUrl(this.report.author, this.report.permlink, 'copy'))
        .then(() => { this.$notify({ group: 'success', text: this.$t('copied_successfully'), position: 'top center' }) })
        .catch((error) => { this.$notify({ group: 'error', text: this.$t('error_copying'), position: 'top center' }) });
    },
    userVotedThisPost() {
        if (!this.user || !this.report) return false;
        const curUser = this.user.account.name;
        return this.report.active_votes.some(voter => voter.voter === curUser);
    },
    postPaid() {
      if (!this.report) return false;
      if (this.report.is_paidout) return true;
      const last_payout = new Date(this.report.last_payout);
      const cashout_time = new Date(this.report.cashout_time);
      return last_payout.getTime() > cashout_time.getTime();
    },
    paidValue() {
      if (!this.report) return '0.000';
      if (this.report.total_payout_value) return this.report.total_payout_value;
      if (this.report.author_payout_value) return this.report.author_payout_value;
      return '0.000';
    },
    hasBeneficiaries() { return this.report && Array.isArray(this.report.beneficiaries) && this.report.beneficiaries.length > 0; },
    beneficiariesDisplay() {
      if (!this.hasBeneficiaries()) return '';
      return 'Beneficiaries:\n' + this.report.beneficiaries.map(b => `${b.account}: ${b.weight / 100}%`).join('\n');
    },
    displayTokenValue(token) {
        let val;
        if (parseFloat(token.total_payout_value) > 0) { val = parseFloat(token.total_payout_value) / Math.pow(10, token.precision); } else { val = parseFloat(token.pending_token) / Math.pow(10, token.precision); }
        if (isNaN(val)) return '';
        return new Intl.NumberFormat('en-EN', { maximumFractionDigits: token.precision }).format(val) + ' ' + token.token;
    },
    async translateContent() {
      if (this.translatedText) { this.report.body = this.translatedText; this.showTranslated = true; return; }
      this.translationLoading = true; this.safety_post_content = this.report.body;
      try {
        const translationResult = await translateTextWithGemini(this.report.body);
        this.translatedText = translationResult; this.report.body = this.translatedText; this.showTranslated = true;
      } catch (error) {
        console.error('Translation process failed:', error); this.report.body = this.safety_post_content;
        this.$notify({ group: 'error', text: 'Translation service failed. Please try again later.', position: 'top center' });
      } finally { this.translationLoading = false; }
    },
    cancelTranslation() { this.report.body = this.safety_post_content; this.showTranslated = false; },
    votePrompt() { if (this.report) this.$store.commit('setPostToVote', this.report); },
    editThisPost() {
      this.$store.commit('setEditPost', this.report);
      this.$nextTick(() => { try { window.$('#editPostModal').modal('show'); } catch (e) { /* jQuery/bootstrap not ready */ } });
    },
    resetOpenComment() { this.commentBoxOpen = false; this.replyBody = ''; },
    postDeletable() {
      if (!this.report) return false;
      return (parseInt(this.report.children) == 0
        && this.user && this.user.account.name == this.report.author
        && parseInt(this.report.pending_payout_value.replace('SBD', '').replace('STEEM', '')) == 0
        && parseInt(this.report.total_payout_value.replace('SBD', '').replace('STEEM', '')) == 0
        && parseInt(this.report.curator_payout_value.replace('SBD', '').replace('STEEM', '')) == 0)
    },
    async deletePost() {
      var confirmPopup = confirm(this.$t('confirm_delete_comment'));
      if (!confirmPopup) {
        return;
      }
      this.deleting = true;
      if (!localStorage.getItem('std_login')) {
        this.$steemconnect.deleteComment(
          this.report.author,
          this.report.permlink,
          (err) => {
            this.deleteSuccess(err);
          }
        );
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        let cstm_params = {
          "author": this.report.author,
          "permlink": this.report.permlink
        };
        let res = await this.processTrxFunc('delete_comment', cstm_params);
      } else {
        let cstm_params = {
          "author": this.report.author,
          "permlink": this.report.permlink
        };
        let res = await this.processTrxFunc('delete_comment', cstm_params);
        if (res.success) {
          this.deleteSuccess();
        }
      }
    },
    deleteSuccess(err) {
      this.deleting = false;
      this.$notify({
        group: err ? 'error' : 'success',
        text: err ? this.$t('Delete_Error') : this.$t('Delete_Success'),
        position: 'top center'
      });
      if (!err) {
        // If it's a comment, go to parent; if root post, go to profile
        if (this.report.parent_author) {
          this.$router.push('/@' + this.report.parent_author + '/' + this.report.parent_permlink);
        } else {
          this.$router.push('/' + this.report.author);
        }
      }
    },

    async postResponse(event) {
      if (!this.user || !this.user.account) return; // reply needs a logged-in user; button is hidden when logged out, but guard defensively
      this.loading = true
      const comment_perm = this.user.account.name.replace('.', '-') + '-re-' + this.report.author.replace('.', '-') + '-' + this.report.permlink + new Date().toISOString().replace(/[^a-zA-Z0-9]+/g, '').toLowerCase();
      const meta = {
        tags: ['hive-193552', 'actifit'],
        app: 'actifit/0.4.1',
        suppEdit: 'actifit.io.comment'
      };
      this.replyBody = this.$refs.editor.content;

      if (!localStorage.getItem('std_login')) {
        this.$steemconnect.comment(
          this.report.author,
          this.report.permlink,
          this.user.account.name,
          comment_perm,
          '',
          this.replyBody,
          meta,
          (err) => {
            this.commentSuccess(err, !err, 'HIVE');
          }
        )
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        let comment_options = {
          author: this.user.account.name,
          permlink: comment_perm,
          max_accepted_payout: '1000000.000 HBD',
          percent_hbd: 10000,
          allow_votes: true,
          allow_curation_rewards: true,
          extensions: []
        };
        window.hive_keychain.requestPost(
          this.user.account.name, "", this.replyBody, this.report.permlink,
          this.report.author, JSON.stringify(meta), comment_perm,
          JSON.stringify(comment_options), (response) => {
            if (response.success) {
              this.commentSuccess(null, true, this.cur_bchain);
            } else {
              this.commentSuccess(response.message, false, this.cur_bchain);
            }
          });
      } else {
        let cstm_params = {
          "author": this.user.account.name, "title": "", "body": this.replyBody,
          "parent_author": this.report.author, "parent_permlink": this.report.permlink,
          "permlink": comment_perm, "json_metadata": JSON.stringify(meta)
        };
        let res = await this.processTrxFunc('comment', cstm_params);
        if (res.success) {
          this.commentSuccess(null, true, this.cur_bchain);
        } else {
          this.commentSuccess('error saving', false, this.cur_bchain);
        }
      }
    },
    commentSuccess(err, finalize, bchain) {
      if (err) this.loading = false;
      this.$notify({
        group: err ? 'error' : 'success',
        text: err ? this.$t('Comment_Error') : this.$t('Comment_Success'),
        position: 'top center'
      })
      if (finalize) {
        this.loading = false
        this.responsePosted = true;
        this.responseBody = this.replyBody;
        setTimeout(this.fetchReportCommentData, 10000);
        if (this.responseBody.length >= 50) {
          if (isNaN(this.commentCountToday)) {
            this.$store.commit('setCommentCountToday', 0);
          }
          this.$store.commit('setCommentCountToday', this.commentCountToday + 1);
        }
        if (this.commentCountToday >= 3) {
          this.rewardUserComment();
        }
        this.resetOpenComment();
      }
    },
    async processTrxFunc(op_name, cstm_params) {
      if (!localStorage.getItem('std_login')) {
        let res = await this.$steemconnect.broadcast([[op_name, cstm_params]]);
        if (res.result.ref_block_num) {
          return { success: true, trx: res.result };
        } else {
          return { success: false, trx: null };
        }
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        await window.hive_keychain.requestBroadcast(
          this.user.account.name,
          [[op_name, cstm_params]],
          'Posting', (response) => {
            console.log(response);
            if (op_name == 'delete_comment') {
              // a refused or cancelled delete is not a success (the post page would also navigate away)
              this.deleteSuccess(response && response.success ? null : true);
            }
          });
      } else if (localStorage.getItem('acti_login_method') == 'hiveauth') {
        return new Promise((resolve) => {
          const auth = {
            username: this.user.account.name,
            token: localStorage.getItem('hiveauth_has_token'),//should be changed in V1 (current V0.8)
            expire: localStorage.getItem('expires'),
            key: localStorage.getItem('key')
          }
          let operation = [[op_name, cstm_params]];
          this.$HAS.broadcast(auth, 'posting', operation, (evt) => {
            let msg = this.$t('verify_hiveauth_app');
            this.$notify({ group: 'warn', text: msg, duration: -1, position: 'top center' })
          })
            .then(response => {
              this.$notify({ group: 'warn', clean: true })
              if (response.cmd && response.cmd === 'sign_ack') {
                resolve({ success: true, trx: { id: response.data } })
                if (op_name == 'delete_comment') {
                  this.deleteSuccess();
                }
              } else if (response.cmd && response.cmd === 'sign_nack') {
                resolve({ success: false })
                // refused (e.g. Blurt selected) or declined: stop the delete spinner
                if (op_name == 'delete_comment') this.deleteSuccess(true);
              }
            })
            .catch(err => {
              this.$notify({ group: 'warn', clean: true })
              console.log(err);
              resolve({ success: false })
            })
        });
      } else {
        let accToken = localStorage.getItem('access_token')
        let op_json = JSON.stringify([[op_name, cstm_params]])
        // Signed IN THE BROWSER with the user's own key - /performTrx is gone.
        // Same response shape as before, so the handling below is unchanged.
        let outcome = await this.$broadcastWithKey([[op_name, cstm_params]], { active: false, bchain: this.cur_bchain });
        if (outcome.error) {
          let err_msg = outcome.trx.tx.error;
          if (err_msg.includes('missing') && err_msg.includes('authority')) {
            localStorage.removeItem('access_token');
            this.$store.dispatch('steemconnect/logout');
          }
          this.$notify({ group: 'error', text: err_msg, position: 'top center' })
          return { success: false, trx: null };
        } else {
          return { success: true, trx: outcome.trx };
        }
      }
    },
    async rewardUserComment() {
      let url = new URL('/api/proxy/reward-comment', window.location.origin);
      let postUrl = this.report.url;
      if (!postUrl || !postUrl.startsWith('http')) {
        postUrl = 'https://actifit.io' + (postUrl || '');
      }
      let params = { user: this.user.account.name, url: postUrl, }
      Object.keys(params).forEach(key => url.searchParams.append(key, params[key]))
      try {
        let res = await fetch(url, { headers: { 'x-acti-token': localStorage.getItem('access_token') || '' } });
        let outcome = await res.json();
        if (outcome.rewarded) {
          this.$notify({
            group: 'success',
            text: this.$t('youve_been_rewarded') + outcome.amount + this.$t('reward_for_comment'),
            position: 'top center'
          })
        }
      } catch (err) {
        console.error(err);
      }
    },
    insertModSignature() {
      if (this.user && this.moderators.find(mod => mod.name == this.user.account.name && mod.title == 'moderator')) {
        this.moderatorSignature = process.env.shortModeratorSignature; this.replyBody += this.moderatorSignature;
      }
    },
    insertFullModSignature() {
      if (this.user && this.moderators.find(mod => mod.name == this.user.account.name && mod.title == 'moderator')) {
        this.moderatorSignature = process.env.standardModeratorSignature; this.replyBody += this.moderatorSignature;
      }
    },
  },
  mounted() {
    this.$store.dispatch('steemconnect/login');
    this.fetchPageData();

    if (process.client) {
      window.addEventListener('storage', this.handleStorageChange);
      this.resizeObserver = new ResizeObserver(() => this.alignSidebar());
      this.$nextTick(() => {
        if (this.$refs.reportHead) this.resizeObserver.observe(this.$refs.reportHead);
         this.heightSyncObserver = new ResizeObserver(() => {
			this.syncColumnHeights();
		});

		this.$nextTick(() => {
		  if (this.$refs.userSidebar && this.$refs.userSidebar.$el) {
			this.heightSyncObserver.observe(this.$refs.userSidebar.$el);
		  }
		});

		window.addEventListener('resize', this.syncColumnHeights);

      });
      window.addEventListener('resize', this.alignSidebar);
    }
  },
  beforeDestroy() {
    if (process.client) {
      window.removeEventListener('storage', this.handleStorageChange);
      if (this.resizeObserver) this.resizeObserver.disconnect();

		if (this.heightSyncObserver) this.heightSyncObserver.disconnect();
		window.removeEventListener('resize', this.syncColumnHeights);

      window.removeEventListener('resize', this.alignSidebar);
    }
  }
}
</script>
<style scoped>
.not-on-chain { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.text-muted { color: #adb5bd !important; }
.mid-avatar { width: 30px !important; height: 30px !important; }
.report-head { border-bottom: 1px solid red; }
img { max-width: 100%; }
.post-body ::v-deep img { max-width: 100%; height: auto; }
.modal-author { margin-left: 10px !important; }
.actifit-link-plain { color: white; }
.modal-body { word-break: break-word; }
a:hover, a:hover, .text-brand:hover, .actifit-link-plain:hover { text-decoration: none; }
.reply-btn { float: right; }
.date-head { padding-left: 2px; }
.report-comments .date-head { color: #6c757d !important; }
.report-reply { padding-left: 40px; padding-bottom: 40px; }

/* Header action strip reuses CardActions, which reads --post-footer-* vars; define them here
   (they're otherwise scoped to the footer). The header sits on the brand-colored report head,
   so its icons are WHITE by default (like master); the vote turns brand-red only when the
   logged-in user has voted, via CardActions' --active state (--post-footer-brand). The footer
   strip keeps its own muted styling and is intentionally left untouched. */
.header-post-actions {
  --post-footer-brand: #FF112D;
  --post-footer-brand-dark: #D40E24;
  --post-footer-border: #E6E8EB;
  --post-footer-muted: #FFFFFF;
  --post-footer-muted-soft: #FFFFFF;
  --post-footer-green: #1E8E5A;
}

#main-footer.post-detail-footer {
  --post-footer-brand: #FF112D;
  --post-footer-brand-dark: #D40E24;
  --post-footer-border: #E6E8EB;
  --post-footer-muted: #6B7280;
  --post-footer-muted-soft: #9AA0A6;
  --post-footer-green: #1E8E5A;
  margin-top: 12px;
  padding: 14px 15px 9px;
  border-top: 1px solid var(--post-footer-border);
  border-bottom: 1px solid var(--post-footer-border);
  background: transparent !important;
  color: var(--post-footer-muted) !important;
  font-size: 12.5px;
}

#main-footer .post-detail-footer__summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 20px;
}

#main-footer .post-detail-footer__payout,
#main-footer .post-detail-payout,
#main-footer .post-detail-payout > span {
  display: flex;
  align-items: center;
}

#main-footer .post-detail-footer__payout {
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 12px;
  flex: 0 0 auto;
  margin-left: auto;
}

#main-footer .post-detail-payout {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--post-footer-brand-dark);
  font-weight: 700;
}

#main-footer .post-detail-payout > span {
  gap: 8px;
}

#main-footer .post-detail-payout i:not(.post-detail-payout__paid),
#main-footer .post-detail-payout__wait,
#main-footer .post-detail-payout__muted {
  color: var(--post-footer-muted-soft);
}

#main-footer .post-detail-payout__paid {
  color: var(--post-footer-green);
}

#main-footer .post-detail-payout-toggle {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--post-footer-muted-soft);
  cursor: pointer;
}

#main-footer .post-detail-payout-toggle:hover {
  color: var(--post-footer-brand);
}

#main-footer .post-detail-payout-toggle:focus-visible {
  outline: 2px solid var(--post-footer-brand);
  outline-offset: 3px;
}

#main-footer .post-detail-footer__tokens {
  margin-top: 10px;
  color: var(--post-footer-muted);
  text-align: right;
}

#main-footer .post-detail-footer__sharing {
  flex: 0 0 100%;
  margin-top: 6px;
  text-align: right;
}

#main-footer.post-detail-footer .share-links-actifit {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}

#main-footer.post-detail-footer .share-links-actifit span,
#main-footer.post-detail-footer .share-links-actifit network,
#main-footer.post-detail-footer .share-links-actifit i,
#main-footer.post-detail-footer .share-links-actifit ::v-deep a {
  cursor: pointer;
}

#main-footer.post-detail-footer .share-links-actifit span,
#main-footer.post-detail-footer .share-links-actifit ::v-deep a {
  padding: 2px 4px;
  color: var(--post-footer-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: color .15s ease, background .15s ease;
}

#main-footer.post-detail-footer .share-links-actifit span:hover,
#main-footer.post-detail-footer .share-links-actifit network:hover,
#main-footer.post-detail-footer .share-links-actifit i:hover,
#main-footer.post-detail-footer .share-links-actifit ::v-deep a:hover,
#main-footer.post-detail-footer .share-links-actifit ::v-deep a:hover i {
  color: var(--post-footer-brand) !important;
}

.dark-mode #main-footer.post-detail-footer {
  --post-footer-brand: #FF5266;
  --post-footer-brand-dark: #FF7181;
  --post-footer-border: rgba(255, 255, 255, .14);
  --post-footer-muted: #ADB5BD;
  --post-footer-muted-soft: #8F969D;
  --post-footer-green: #62C995;
}

@media (max-width: 767px) {
  #main-footer .post-detail-footer__summary,
  #main-footer .post-detail-footer__payout {
    align-items: flex-start;
    flex-direction: column;
  }

  #main-footer .post-detail-footer__payout {
    align-items: center;
    flex-direction: row;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
  }

  #main-footer .post-detail-payout {
    flex: 1 1 auto;
    justify-content: flex-start;
    text-align: left;
    margin-left: 0;
  }

  #main-footer.post-detail-footer .post-detail-footer__tokens,
  #main-footer.post-detail-footer .post-detail-footer__sharing,
  #main-footer.post-detail-footer .share-links-actifit {
    margin-left: auto;
    text-align: right;
  }
}
.pointer-cur-cls { cursor: pointer; }
.translation-notice { background-color: #fcf8e3; border: 1px solid #faebcc; padding: 10px; margin-top: 15px; border-radius: 4px; color: #8a6d3b; }
.text-green { color: #28a745; }

/* Main container handles ONLY vertical scrolling and acts as a flex parent */
.main-content-scroll-container {
  position: -webkit-sticky;
  position: sticky;
  top: 90px;
  max-height: calc(100vh - 90px);

  overflow-y: auto;
  overflow-x: hidden; /* Hide horizontal scrollbar here */

  /* Make it a flex container so its child can fill its height */
  display: flex;

  /* --- Vertical Scrollbar Styling (Firefox) --- */
  scrollbar-width: auto;
  scrollbar-color: red #f1f1f1;
}

/* The inner wrapper handles ONLY horizontal scrolling */
.content-wrapper {
  overflow-x: auto; /* Let this div handle the horizontal overflow */
  width: 100%;     /* Ensure it takes up the full width */

  /* --- Horizontal Scrollbar Styling (Firefox) --- */
  scrollbar-width: auto;
  scrollbar-color: red #f1f1f1;
}


/* --- Webkit Scrollbar Styling --- */
/* THIS IS THE CRITICAL FIX: STYLES ARE NOW SEPARATED */

/* Container's VERTICAL scrollbar */
.main-content-scroll-container::-webkit-scrollbar {
  width: 12px;
}
.main-content-scroll-container::-webkit-scrollbar-track {
  background: #f1f1f1;
}
.main-content-scroll-container::-webkit-scrollbar-thumb {
  background-color: red;
  border-radius: 10px;
}

/* Wrapper's HORIZONTAL scrollbar */
.content-wrapper::-webkit-scrollbar {
  height: 12px;
}
.content-wrapper::-webkit-scrollbar-track {
  background: #f1f1f1;
}
.content-wrapper::-webkit-scrollbar-thumb {
  background-color: red;
  border-radius: 10px;
}


/* --- DARK MODE OVERRIDES --- */
.dark-mode .main-content-scroll-container,
.dark-mode .content-wrapper {
  scrollbar-color: red #303030;
}

.dark-mode .main-content-scroll-container::-webkit-scrollbar-track,
.dark-mode .content-wrapper::-webkit-scrollbar-track {
  background: #303030;
}
</style>
