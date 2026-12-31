<template>
  <!-- single card item for approved product -->
  <div class="card form mx-auto p-3 mt-3 mt-md-5 text-center pro-card product-card col-sm-4"
    :class="[productTypeBorder, { 'christmas-card': product.specialevent && product.event == 'Christmas' }]">

    <header class="product-card-header">
      <div
        v-if="this.product.type == 'ingame' || this.product.type == 'real'"
        class="product-header-media"
        :title="this.product.name"
      >
        <div
          v-if="this.product.image && this.product.image.startsWith('http')"
          class="avatar pro-card-av"
          :style="'background-image: url(' + this.product.image + ');'"
        ></div>
        <div
          v-else-if="this.product.image"
          class="avatar pro-card-av"
          :style="'background-image: url(' + gadgetIcon + ');'"
        ></div>
        <!-- no image: plain avatar, never url(img/gadgets/null) -->
        <div v-else class="avatar pro-card-av"></div>
      </div>
      <a v-else :href="'/' + this.product.provider" class="product-header-media">
        <div class="avatar pro-card-av" :style="'background-image: url(' + product_prov_pic + ');'"></div>
      </a>

      <div class="product-header-copy">
        <div class="product-meta-row">
          <span class="product-type-badge">
            <i v-if="this.product.type == 'ingame'" class="fas fa-gamepad"></i>
            <i v-else-if="this.product.type == 'real'" class="fas fa-box"></i>
            <i v-else-if="this.product.type == 'ebook'" class="fas fa-book"></i>
            <i v-else class="fas fa-phone-volume"></i>
            {{ renderProdType }}
          </span>
          <span class="level-badge" :class="gadgetLevelClass(product.level)"
            v-if="!product.specialevent && this.product.level">
            {{ $t('level_short') }}{{ this.product.level }}
          </span>
          <button type="button" class="save-product-btn" :class="{ saved: isSaved }"
            :aria-pressed="isSaved ? 'true' : 'false'" :title="$t('Save')"
            @click.prevent="$emit('toggle-save', product)">
            <i :class="isSaved ? 'fas fa-bookmark' : 'far fa-bookmark'"></i>
            <span>{{ $t('Save') }}</span>
          </button>
        </div>

        <h3 class="pro-name">{{ this.product.name }}</h3>

        <div class="provider-link">
          <template v-if="hasProviderName">
            <span class="provider-prefix">{{ $t('By') }}</span>
            <a v-if="this.product.type == 'service'" :href="'/consultants/?prof=' + providerName">
              {{ providerName }}
            </a>
            <a v-else :href="'/' + this.product.provider">{{ providerName }}</a>
          </template>
          <span class="purchase-currency-list" :aria-label="$t('purchase_currency')">
            <span v-for="currency in purchaseCurrencies" :key="currency"
              class="purchase-currency-badge" :class="'currency-' + currency.toLowerCase()">
              <img :src="currency === 'HIVE' ? '/img/HIVE.png' : '/img/actifit_logo.png'" alt="">
              {{ currency }}
            </span>
          </span>
        </div>

        <div class="level-stars" v-if="this.product.type == 'ingame' && this.product.level">
          <span v-for="iterl in this.product.level" :key="iterl"><i class="fas fa-star"></i></span>
        </div>
      </div>
    </header>

    <div class="body-container">

        <!-- REAL PRODUCT BODY -->
        <div class="card-body product-details-stack real-product-details" v-if="this.product.type == 'real'">
          <section class="product-gallery-section">
            <div class="section-heading">
              <span class="section-heading-icon"><i class="fas fa-images"></i></span>
              <span>{{ $t('product_images') }}</span>
            </div>
            <div class="gallery-frame">
              <button v-if="galleryImages.length > 1" class="slider-btn prev" @click.prevent="prevGalleryImage">
                <i class="fas fa-chevron-left"></i>
              </button>
              <img :src="galleryCurrentImage" :alt="product.name" class="gallery-main-image" />
              <button v-if="galleryImages.length > 1" class="slider-btn next" @click.prevent="nextGalleryImage">
                <i class="fas fa-chevron-right"></i>
              </button>
            </div>
            <div class="image-indicators" v-if="galleryImages.length > 1">
              <span
                v-for="(img, index) in galleryImages"
                :key="index"
                class="image-indicator"
                :class="{ active: galleryIndex === index }"
                @click.prevent="galleryIndex = index">
              </span>
            </div>
          </section>

          <section class="product-information-panel">
            <div class="product-fact-row">
              <div class="product-fact-label">
                <span class="fact-icon"><i class="fas fa-box-open"></i></span>
                <span>{{ $t('Available') }}</span>
              </div>
              <div class="availability-value">
                <strong>{{ product.count }}</strong>
                <span>{{ $t('units') }}</span>
              </div>
            </div>

            <div class="product-fact-row product-requirements-row">
              <div class="product-fact-label">
                <span class="fact-icon">
                  <i
                    v-if="user"
                    class="fas"
                    :class="realRequirementsMet ? 'fa-check' : 'fa-exclamation'"
                  ></i>
                  <i v-else class="fas fa-clipboard-check"></i>
                </span>
                <span>{{ $t('Requirements') }}</span>
              </div>

              <div
                v-if="product.requirements &&
                      !(product.requirements.length == 1 && product.requirements[0].item == null)"
                class="detail-pill-list"
              >
                <div
                  v-for="(req, index) in product.requirements"
                  :key="index"
                  class="detail-pill req-chip"
                  :class="{ met: user && req.met, notmet: user && !req.met }"
                >
                  <template v-if="req.item.toLowerCase() == 'user rank'">
                    {{ req.item }} &gt; {{ req.level }}
                  </template>
                  <template v-else-if="req.item.toLowerCase() == 'afit'">
                    {{ req.count }} AFIT
                  </template>
                  <template v-else>
                    {{ req.count }} × {{ req.item }} L{{ req.level }}
                  </template>
                </div>
              </div>
              <div v-else class="detail-pill detail-pill-neutral">{{ $t('None') }}</div>
            </div>

            <div v-if="user && !checkout_product && realProdBuyStatus &&
              (hasQuantityOptions || hasColorOptions)" class="product-fact-row product-options-row">
              <div class="product-options-grid">
                <div v-if="hasQuantityOptions" class="product-option-field">
                  <label class="product-fact-label">
                    <span class="fact-icon"><i class="fas fa-sort-numeric-up"></i></span>
                    <span>{{ $t('quantity') }}</span>
                  </label>
                  <select v-model="order_quantity" class="form-control sel-adj">
                    <option value="1">1</option>
                    <option v-for="quant in product.allowedQuantity - 1" :value="quant + 1" :key="quant + 1">
                      {{ quant + 1 }}
                    </option>
                  </select>
                </div>

                <div v-if="hasColorOptions" class="product-option-field">
                  <label class="product-fact-label">
                    <span class="fact-icon"><i class="fas fa-palette"></i></span>
                    <span>{{ $t('color_choice') }}</span>
                  </label>
                  <select v-model="color_choice" class="form-control sel-adj">
                    <option v-for="colr in product.colorOptions" :value="colr" :key="colr">{{ colr }}</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="product-description-section">
              <div class="product-fact-label">
                <span class="fact-icon"><i class="fas fa-align-left"></i></span>
                <span>{{ $t('details') }}</span>
              </div>
              <p class="detail-text">{{ this.product.description }}</p>
            </div>
          </section>
        </div>

        <!-- INGAME PRODUCT BODY -->
        <div class="card-body product-details-stack" v-if="this.product.type == 'ingame'">
          <div class="card-section product-summary-section">
            <div class="info-grid">
              <div class="info-tile" v-if="!isRewardOnly">
                <span class="info-tile-label">{{ $t('Available') }}</span>
                <span class="info-tile-value">{{ this.product.count }} {{ $t('units') }}</span>
              </div>
              <div class="info-tile">
                <span class="info-tile-label">{{ $t('Validity') }}</span>
                <span class="info-tile-value">{{ this.product.benefits.time_span }} {{
                  this.product.benefits.time_unit }}</span>
              </div>
              <div class="info-tile info-tile-event" v-if="product.specialevent">
                <span class="info-tile-label">{{ $t('event_limited') }}</span>
                <span class="info-tile-value">{{ eventUntilText }}</span>
              </div>
              <div class="info-tile" v-if="Number(product.max_per_user) > 0">
                <span class="info-tile-label">{{ $t('max_per_user_label') }}</span>
                <span class="info-tile-value">{{ product.max_per_user }}</span>
              </div>

            </div>
            <!-- what the holiday gadgets come with, worded as on Android -->
            <ul class="product-notes" v-if="product.gift_pair === true || hasBadgeNote || isRewardOnly">
              <li v-if="isRewardOnly"><span aria-hidden="true">🎀</span> {{ $t('gadget_reward_only_note') }}</li>
              <li v-if="product.gift_pair === true"><span aria-hidden="true">🎁</span> {{ $t('gadget_gift_pair_note') }}</li>
              <li v-if="hasBadgeNote"><span aria-hidden="true">🏅</span> {{ $t('gadget_grants_badge', { name: product.name }) }}</li>
            </ul>
          </div>

          <div class="card-section">
            <div class="card-section-title">{{ $t('Boosts') }}</div>
            <ul class="boost-list">
              <li v-for="(boost, index) in product.benefits.boosts" :key="index" class="boost-item">
                <span v-if="boost.boost_beneficiary == 'friend'" :title="$t('Boost') + ' ' + $t('to_a_friend')"><i
                    class="fas fa-user-friends"></i></span>
                <span v-else :title="$t('Boost') + ' ' + $t('to_you')"><i class="fas fa-user"></i></span>

                <span v-if="boost.boost_amount" class="boost-detail">
                  <span class="color-dots">
                    <span v-for="iterx in Math.ceil(boost.boost_amount / 5)" :key="iterx">
                      <span class="color-box-afit" v-if="boost.boost_unit == 'AFIT'"></span>
                      <span class="color-box-sports" v-else-if="boost.boost_unit == 'SPORTS'"></span>
                      <span class="color-box-steem" v-else-if="boost.boost_unit == 'SP'"></span>
                      <span class="color-box-rank" v-else-if="boost.boost_unit == 'User Rank'"></span>
                    </span>
                  </span>
                  <span class="boost-text">+{{ boost.boost_amount }}{{ boost.boost_type.replace('percent_reward',
                    '%').replace('percent', '%').replace('unit', ' ') }} {{ boost.boost_unit }} {{
                      $t('rewards') }} {{ $t('per_report') }}</span>
                </span>
                <span v-else-if="boost.boost_min_amount" class="boost-detail">
                  <span class="color-dots">
                    <span v-for="iterx in Math.ceil(boost.boost_max_amount / 5)" :key="iterx">
                      <span class="color-box-afit" v-if="boost.boost_unit == 'AFIT'"></span>
                    </span>
                  </span>
                  <span class="boost-text">+{{ boost.boost_type.replace('percent_reward', '%').replace('percent',
                    '%').replace('unit', ' ') }} {{ boost.boost_min_amount }}-{{
                      boost.boost_max_amount }} {{ boost.boost_unit }} {{ $t('rewards') }} {{ $t('per_report') }}</span>
                </span>
                <span class="boost-target" v-if="boost.boost_beneficiary == 'friend'">{{ $t('to_a_friend') }}</span>
                <span class="boost-target" v-else>{{ $t('to_you') }}</span>
                <span class="boost-condition" v-if="boostConditionText(boost)">{{ boostConditionText(boost) }}</span>
                <span class="boost-condition" v-if="boostLimit(boost)">{{ $t('boost_limit', { limit: boostLimit(boost) }) }}</span>
              </li>
            </ul>
          </div>

          <div class="card-section">
            <div class="card-section-title">{{ $t('Requirements') }}</div>
            <div
              v-if="product.requirements == null || product.requirements.length == 0 || product.requirements.length == 1 && product.requirements[0].item == null">
              <span class="text-muted">{{ $t('none') }}</span>
            </div>
            <ul class="requirement-list" v-else>
              <li v-for="(reqt, index) in product.requirements" :key="index" class="requirement-item">
                <span v-if="user" class="reqt-icon">
                  <i class="fas fa-check text-success" :title="$t('reqt_met')" v-if="reqt.met"></i>
                  <i class="fas fa-times-circle text-red" :title="$t('reqt_not_met')"  v-else></i>
                </span>
                <span v-if="reqt.item && reqt.item.toLowerCase() == 'User Rank'.toLowerCase()"
                  :title="$t('user_rank_reqt').replace('_VAL_', reqt.level)">{{ reqt.item }} &gt; {{ reqt.level
                  }}</span>
                <span v-else
                  :title="$t('consumed_reqt').replace('_AMOUNT_', reqt.count).replace('_ITEM_', reqt.item).replace('_LEVEL_', reqt.level)">{{
                    $t('At_Least') }}
                  {{ reqt.count }} '{{ reqt.item }} {{ $t('level_short') }} {{ reqt.level }}' {{ $t('consumed')
                  }}</span>
              </li>
            </ul>
          </div>

          <div class="card-section">
            <div class="card-section-title">{{ $t('details') }}</div>
            <p class="detail-text">{{ this.product.description }}</p>
          </div>
        </div>

        <!-- EBOOK / SERVICE BODY -->
        <div v-else-if="this.product.type == 'ebook' || this.product.type == 'service'" class="card-body product-details-stack">

          <div class="card-section">
            <div class="card-section-title">{{ $t('details') }}</div>
            <p class="detail-text">{{ this.product.description }}</p>
          </div>
        </div>

    </div> <!-- body-container -->

    <div class="card-footer product-card-footer">
      <div v-if="product.type == 'real'">
        <div class="buy-actions-block" v-if="!checkout_product && realProdBuyStatus && realProductPurchaseAvailable">
          <a class="btn btn-success book-button buy-cta" @click.prevent="prepareCheckout()"
            :class="productBuyColor">
            <span class="buy-cta-label">{{ $t('Buy_now') }}</span>
            <span class="buy-cta-price">
              <span v-if="this.item_price_extra > 0">{{ numberFormat(this.item_price_extra, 2) }}
                {{ this.item_extra_currency }}<img class="token-logo-sm" src="/img/HIVE.png" alt="">+</span>
              {{ numberFormat(this.item_price, 2) }} {{ this.item_currency }}<img class="token-logo-sm"
                src="/img/actifit_logo.png" alt="">
            </span>
          </a>
        </div>
        <!-- /purchaseRealProduct is disabled server side for now: no Buy, no checkout form -->
        <div v-else-if="!checkout_product && realProdBuyStatus" class="text-brand p-2">{{ $t('real_product_purchase_unavailable') }}</div>
        <div v-else-if="!checkout_product" class="pending-order-block">
          <span class="pending-order-text">{{ $t('pending_real_order_notification') }}</span>
          <div v-for="(entry, index) in pendingOrders" :key="index" :entry="entry" class="pending-order-entry">
            <i class="fas fa-check text-success"></i> {{ $t('item_bought') }}
            {{ showDate(entry.date_bought) }} {{ $t('with_status') }} {{ entry.status }}
          </div>
          <textarea rows="4" cols="30" class="form-control text-brand mt-2" ref="prodFeedback" id="prodFeedback"
            :placeholder="$t('your_feedback')">
					</textarea>
          <a class="btn btn-success btn-lg book-button mt-2" @click.prevent="confirmReceipt()">{{ $t('confirm_receipt')
            }}</a>
        </div>
      </div>

      <div v-else-if="product.type == 'ingame'">
        <p v-if="waitWarning" class="boost-wait-note" role="status"><i class="fas fa-hourglass-half" aria-hidden="true"></i> {{ waitWarning }}</p>
        <div v-if="grabConsumableItem()" class="ingame-status-panel">
          <a
            class="btn btn-lg w-100 book-button ingame-action-btn"
            @click.prevent="grabConsumableItem().status == 'active' ? deactivateGadget() : activateGadget()"
            :class="grabConsumableItem().status == 'active' ? 'btn-success' : 'btn-danger'"
          >
            <span>{{ grabConsumableItem().status == 'active' ? $t('deactivate_gadget') : $t('activate_gadget') }}</span>
            <i
              class="fas ml-2"
              :class="grabConsumableItem().status == 'active' ? 'fa-times' : 'fa-check'"
            ></i>
          </a>

          <div class="count-summary-grid ingame-status-grid">
            <div class="count-summary-item">
              <span class="count-summary-label">{{ $t('Status') }}</span>
              <span
                class="ingame-status-badge"
                :class="grabConsumableItem().status == 'active' ? 'status-active' : 'status-inactive'"
                @click.prevent="grabConsumableItem().status == 'active' ? deactivateGadget() : activateGadget()"
              >
                <i class="fas" :class="grabConsumableItem().status == 'active' ? 'fa-toggle-on' : 'fa-toggle-off'"></i>
                {{ grabConsumableItem().status == 'active' ? $t('Active') : $t('Inactive') }}
              </span>
              <small v-if="boostState()" class="d-block boost-state" :class="'is-' + boostState()">{{ $t(boostState() === 'waiting' ? 'boost_state_waiting' : 'boost_state_boosting') }}</small>
            </div>

            <div class="count-summary-item">
              <span class="count-summary-label">{{ $t('Remaining_boost') }}</span>
              <span class="count-summary-value">
                {{ grabConsumableItem().span - grabConsumableItem().consumed }}
                <small class="ingame-summary-small">{{ $t('Activity_Reports') }}</small>
              </span>
            </div>

            <div class="count-summary-item" v-if="prodHasFriendBenefic() || giftNeed().show">
              <span class="count-summary-label">{{ product.gift_pair === true ? $t('Gift_friend') : $t('Benef_friend') }}</span>
              <small v-if="product.gift_pair === true && (grabConsumableItem() || {}).status != 'active'" class="d-block">{{ $t(giftNeed().required ? 'Gift_friend_hint' : 'Gift_friend_hint_optional') }}</small>
              <span v-if="grabConsumableItem().status == 'active' && grabConsumableItem().benefic" class="ingame-status-value">
                <i class="fas fa-user-friends"></i>
                <a :href="'/' + grabConsumableItem().benefic" target="_blank" rel="noopener noreferrer">
                  {{ grabConsumableItem().benefic }}
                </a>
              </span>
              <input
                v-else-if="grabConsumableItem().status != 'active'"
                type="text"
                name="friend"
                id="friend"
                ref="friend"
                class="form-control ingame-friend-input"
                :value="grabConsumableItem().benefic"
              >
            </div>
          </div>
        </div>
        <div v-else-if="isRewardOnly" class="text-brand p-2 reward-only-buy">{{ $t('gadget_reward_only_buy') }}</div>
        <div v-else>
          <div class="action-grid">
            <a class="btn btn-success book-button buy-cta" @click.prevent="buyNow()" :class="productBuyColor">
              <span class="buy-cta-label">{{ $t('Buy_now') }}</span>
              <span class="buy-cta-price">{{ numberFormat(this.item_price, 2) }} {{ this.item_currency }}<img
                  class="token-logo-xs" src="/img/actifit_logo.png" alt=""></span>
            </a>
            <a class="btn btn-success book-button buy-cta" @click.prevent="buyNowHive()"
              :class="productBuyColor">
              <span class="buy-cta-label">{{ $t('Buy_now') }}</span>
              <span class="buy-cta-price">{{ numberFormat(this.item_price *
                this.afitPrice.afitHiveLastPrice, 3) }} {{ this.hive_currency }}<img class="token-logo-xs"
                  src="/img/HIVE.png" alt=""></span>
            </a>
          </div>
          <div class="buy-panel" v-if="buyHiveExpand && !isKeychainActive && !isHiveauthActive">
            <label for="active-key" class="field-label">{{ $t('Active_Key') }} *</label>
            <input type="password" id="active-key" name="active-key" ref="active-key" class="form-control"
              v-model="userActvKey">
          </div>
          <div class="buy-actions" v-if="buyHiveExpand">
            <button v-on:click="proceedBuyNowHive()" v-if="this.userTokens >= this.minAfitBuyTicket"
              :disabled="paymentInFlight" class="btn btn-brand buy-btn">{{ $t('Proceed') }}</button>
            <button data-toggle="modal" v-else :data-target="'#buyOptionsModal' + _uid"
              class="btn btn-brand buy-btn">{{ $t('Proceed') }}</button>
          </div>
          <div class="action-grid action-grid-secondary" v-if="user && this.allReqtsFilled">
            <a class="btn btn-success book-button mini-action" @click.prevent="addCart()"
              v-if="this.cartEntries.filter(obj => obj._id === this.product._id).length < 1"><span
                v-html="$t('Add_Cart')"></span></a>
            <a class="btn btn-success book-button mini-action" @click.prevent="removeCart()"
              v-else><span v-html="$t('Remove_Cart')"></span></a>
            <a class="btn btn-success book-button mini-action" data-toggle="modal" data-target="#cartModal"><span
                v-html="$t('Checkout')"></span> </a>
          </div>
        </div>
      </div>

      <div v-else-if="!productBought && !this.errorProceed && ebookPurchaseAvailable">
        <a class="btn btn-brand book-button buy-cta w-100" @click.prevent="buyNow()">
          <span class="buy-cta-label">{{ $t('Buy_now') }}</span>
          <span class="buy-cta-price">{{ numberFormat(this.item_price, 2) }}
            {{ this.item_currency }}<img class="token-logo-sm" src="/img/actifit_logo.png" alt=""></span>
        </a>
      </div>
      <!-- ebook / service orders (/processBuyOrder) are disabled server side for now: say so
           instead of a Buy that would sign a buy_product and then fail -->
      <div v-else-if="!productBought && !ebookPurchaseAvailable" class="text-brand p-2">{{ $t('ebook_purchase_unavailable') }}</div>
      <div v-else>
        <!-- re-issued for the logged-in session (GET /reissueDownloadToken), no funds password -->
        <div v-if="!this.downloadAgainReady">
          <a class="btn btn-brand btn-lg w-100 book-button" @click.prevent="downloadAgain()">{{
            $t('Download_again') }} <i class="fas fa-spin fa-spinner" v-if="downloadAgainRunning"></i></a>
          <div v-if="this.errorDownloadAgain" class="text-brand pt-2">{{ errorDownloadAgain }}</div>
        </div>
        <div v-if="this.downloadAgainReady">
          <div class="text-brand">{{ $t('download_ready_again_text') }}</div>
          <a class="btn btn-brand btn-lg w-100 book-button" :href="this.downloadHref"
            @click.prevent="handleDownloadClick">
            {{ $t('purchase_success_ebook_part2') }}
          </a>
        </div>
      </div>
    </div>

    <div v-if="product.type == 'ingame' && this.boughtCount > 0" class="card-footer count-footer">
      <div class="count-summary-grid">
        <div class="count-summary-item">
          <span class="count-summary-label">{{ $t('bought_count') }}</span>
          <span class="count-summary-value">{{ this.boughtCount }}</span>
        </div>
        <div class="count-summary-item">
          <span class="count-summary-label">{{ $t('consumed_count') }}</span>
          <span class="count-summary-value">{{ this.consumedCount }}</span>
        </div>
      </div>
    </div>

    <div class="pb-md-2 text-center attempt-panel" v-if="buyAttempt">
      <div v-if="buyInProgress && errorProceed == ''">
        <i class="fas fa-spin fa-spinner"></i>
      </div>
      <div v-if="errorProceed != ''">
        <span class="text-brand" v-html="this.errorProceed"></span>
        <a class="btn btn-brand" :href="this.firstDownloadHref" v-if="this.firstDownloadHref"
          @click.prevent="handleFirstDownloadClick">
          {{ $t('purchase_success_ebook_part2') }}
        </a>
      </div>
      <div v-if="!user" class="auth-prompt">
        <a href="#" data-toggle="modal" data-target="#loginModal" @click="showModalFunc"
          class="btn btn-brand btn-lg auth-btn">{{ $t('Login') }}</a>
        <a href="/signup" class="btn btn-brand btn-lg auth-btn">{{ $t('Sign_Up') }}</a>
      </div>
    </div>

    <div v-if="checkout_product" class="checkout-form">
      <div class="buy-row" v-if="item_price_extra > 0 && !isKeychainActive && !isHiveauthActive">
        <label for="rl-active-key" class="field-label">{{ $t('Active_Key') }} *</label>
        <input type="password" id="rl-active-key" name="rl-active-key" ref="rl-active-key"
          class="form-control" v-model="userRlActvKey">
      </div>
      <div class="card-section-title">{{ $t('shipping_details') }}</div>
      <div class="form-grid">
        <input type="text" name="buyer_name" id="buyer_name" ref="buyer_name" :placeholder="$t('buyer_name')"
          class="form-control">
        <input type="text" name="buyer_phone" id="buyer_phone" ref="buyer_phone" :placeholder="$t('buyer_phone')"
          class="form-control">
        <input type="text" name="buyer_address" id="buyer_address" ref="buyer_address"
          :placeholder="$t('buyer_address')" class="form-control form-grid-full">
        <input type="text" name="buyer_address2" id="buyer_address2" ref="buyer_address2"
          :placeholder="$t('buyer_address2')" class="form-control form-grid-full">
        <select v-model="buyer_country" class="form-control sel-adj">
          <option value="" disabled selected>{{ $t('buyer_country') }}</option>
          <option v-for="country_inst in this.product.countries" :value="country_inst" :key="country_inst">
            {{ country_inst }}</option>
        </select>
        <input type="text" name="buyer_state" id="buyer_state" ref="buyer_state" class="form-control"
          :placeholder="$t('buyer_state')">
        <input type="text" name="buyer_city" id="buyer_city" ref="buyer_city" class="form-control"
          :placeholder="$t('buyer_city')">
        <input type="text" name="buyer_zip" id="buyer_zip" ref="buyer_zip" class="form-control"
          :placeholder="$t('buyer_zip')">
      </div>
      <div class="shipping-notice" v-html="$t('real_prod_notice')"></div>
      <div class="buy-actions">
        <button v-on:click="checkout_product = false" class="btn btn-outline-secondary buy-btn">{{ $t('Cancel') }}</button>
        <button v-on:click="proceedBuyReal()" class="btn btn-brand buy-btn">{{ $t('Proceed') }}</button>
      </div>
      <div v-if="buyInProgress && errorProceed == ''">
        <i class="fas fa-spin fa-spinner"></i>
      </div>
      <div v-else>
        <span class="text-brand">{{ errorProceed }}</span>
      </div>
    </div>

    <BuyOptionsModal :id="'buyOptionsModal' + _uid" :ref="'buyOptionsModal' + _uid"
      :containerID="'#buyOptionsModal' + _uid" :modalTitle="$t('Buy_product')"
      :modalText="$t('buy_now_modal_desc').replace('_AMNT_', minAfitBuyTicket)" @proceed-purchase="proceedBuyNowHive" />



    <client-only>
      <div>
        <notifications :group="'success'" :position="'top center'" :classes="'vue-notification success'" />
        <notifications :group="'warn'" :position="'top center'" :classes="'vue-notification warn'" />
        <notifications :group="'error'" :position="'top center'" :classes="'vue-notification error'" />
      </div>
    </client-only>


    <LoginModal v-if="showModal" @close="showModal = false" />
  </div>

</template>
<style scoped>
/* =========================================================
   Brand palette used throughout this component
   primary red   #ff112d   /  darker red #d6001a
   tints         rgba(255, 17, 45, .05 / .08 / .12 / .14)
   success       #1f8f43 on #eaf8ee  (dark: #8be3a9 on rgba(40,167,69,.18))
   danger/inactive #c62828 on #fdecef (dark: #ffffff on rgba(198,40,40,.18))
   ========================================================= */

/* ---------- card shell ---------- */
.pro-card {
  border: 1px solid #eef1f3;
  border-radius: 18px;
  background: #fff;
  box-sizing: border-box;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08);
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}

.pro-card:hover {
  transform: translateY(-5px);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.14);
}

@media (max-width: 575px) {
  .pro-card {
    margin: 4px 4px 12px;
  }
}

@media (min-width: 576px) {
  .pro-card.col-sm-4 {
    flex: 0 0 calc(33.333333% - 12px);
    max-width: calc(33.333333% - 12px);
  }
}

.christmas-card {
  border: 2px solid #c41e3a !important;
  background: linear-gradient(to bottom, #fff, #f0fff4);
  position: relative;
  overflow: hidden;
}

.christmas-card::before {
  content: '🎄';
  position: absolute;
  top: 5px;
  right: 5px;
  font-size: 1.5rem;
  opacity: 0.8;
}

/* ---------- header ---------- */
.product-card-header {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 4px 2px 18px;
  border-bottom: 1px solid #e8eaed;
  text-align: left;
}

.product-header-media {
  flex: 0 0 auto;
  border-radius: 14px;
}

.product-header-copy {
  flex: 1 1 auto;
  min-width: 0;
}

.product-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-bottom: 7px;
}

.product-type-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 9px;
  border-radius: 7px;
  background: #f3f4f6;
  color: #4e555c;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1;
  text-transform: uppercase;
}

.level-badge {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  padding: 3px 7px;
  border: 1px solid #dbe1e6;
  border-radius: 999px;
  background: #eef1f4;
  color: #52606d;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 1;
}

.level-badge.gadget-level-2 {
  border-color: #f0a23b;
  background: #fff6e8;
  color: #9a5700;
}

.level-badge.gadget-level-3 {
  border-color: #ff112d;
  background: #fff0f2;
  color: #c60019;
}

.pro-name {
  overflow-wrap: anywhere;
  margin: 0 0 5px;
  padding: 0;
  color: #20262c;
  font-size: 1.22rem;
  font-weight: 800;
  line-height: 1.25;
}

.provider-link {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  color: #747b82;
  font-size: 0.8rem;
}

.provider-link a {
  color: #343a40;
  font-weight: 700;
}

.provider-prefix {
  color: #8a9198;
}

.purchase-currency-list {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: 4px;
}

.save-product-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  margin-left: auto;
  padding: 5px 9px;
  border: 1px solid #dce2e7;
  border-radius: 8px;
  background: #fff;
  color: #66727c;
  font-size: 0.7rem;
  font-weight: 700;
  cursor: pointer;
}

.save-product-btn:hover,
.save-product-btn.saved {
  border-color: #ff112d;
  background: #fff;
  color: #d6001a;
}

.purchase-currency-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid rgba(255, 17, 45, 0.14);
  border-radius: 999px;
  background: #fff5f6;
  color: #b80018;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.04em;
}

.purchase-currency-badge img {
  width: 16px;
  height: 16px;
  object-fit: contain;
}

.level-stars {
  display: flex;
  gap: 3px;
  margin-top: 7px;
  color: #f2b01e;
  font-size: 0.72rem;
}

@media (max-width: 575px) {
  .product-card-header {
    display: grid;
    grid-template-columns: 68px minmax(0, 1fr);
    align-items: start;
    column-gap: 12px;
    row-gap: 5px;
  }

  .product-header-copy {
    display: contents;
  }

  .product-meta-row {
    grid-column: 1 / -1;
    grid-row: 1;
    flex-wrap: nowrap;
    width: 100%;
    margin-bottom: 7px;
  }

  .product-type-badge {
    min-width: 0;
  }

  .save-product-btn {
    flex: 0 0 auto;
  }

  .product-header-media {
    grid-column: 1;
    grid-row: 2 / span 3;
  }

  .product-card .pro-card-av {
    width: 68px;
    height: 68px;
  }

  .pro-name {
    grid-column: 2;
    grid-row: 2;
    margin-bottom: 0;
  }

  .provider-link {
    grid-column: 2;
    grid-row: 3;
  }

  .level-stars {
    grid-column: 2;
    grid-row: 4;
    margin-top: 1px;
  }
}

/* ---------- body layout ---------- */
.product-details-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* ---------- shared "card-section" blocks (ingame + ebook/service) ---------- */
.card-section {
  text-align: left;
  padding: 14px 16px;
  border: 1px solid rgba(255, 17, 45, 0.12);
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(255, 247, 248, 0.96) 0%, rgba(255, 255, 255, 0.99) 100%);
  box-shadow: 0 8px 20px rgba(255, 17, 45, 0.06);
}

.card-section-title {
  font-weight: 700;
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #ff112d;
  margin-bottom: 6px;
}

.product-summary-section {
  padding: 14px 16px;
  border-radius: 16px;
  background: rgba(255, 17, 45, 0.05);
  border: 1px solid rgba(255, 17, 45, 0.12);
}

.info-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.product-notes {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
  display: grid;
  gap: 6px;
}

.product-notes li {
  font-weight: 600;
  color: #263138;
}

.info-tile {
  min-height: 72px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: linear-gradient(180deg, rgba(255, 241, 243, 1) 0%, rgba(255, 255, 255, 1) 100%);
  border: 1px solid rgba(255, 17, 45, 0.14);
  border-radius: 12px;
  padding: 14px 12px;
  text-align: center;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.info-tile-label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  color: #d6001a;
  text-transform: uppercase;
}

.info-tile-value {
  display: block;
  font-size: 1rem;
  font-weight: 700;
  color: #d6001a;
}

.detail-text {
  font-size: 0.94rem;
  line-height: 1.7;
  margin-bottom: 0;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid rgba(255, 17, 45, 0.12);
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(255, 17, 45, 0.05);
}

/* boosts / requirements lists (ingame) */
.requirement-list,
.boost-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.requirement-item,
.boost-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 12px 12px;
  font-size: 0.92rem;
  background: #fff;
  border: 1px solid rgba(255, 17, 45, 0.12);
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(255, 17, 45, 0.05);
}

.reqt-icon {
  flex: 0 0 auto;
}

.reqt-icon i {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(255, 17, 45, 0.08);
}

.boost-detail {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.color-dots {
  display: inline-flex;
  gap: 2px;
}

.boost-text,
.boost-target {
  font-size: 0.88rem;
}

/* ---------- new real-product panel (gallery + facts) ---------- */
.real-product-details {
  gap: 20px;
  padding-right: 0;
  padding-left: 0;
}

.section-heading {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 10px;
  color: #343a40;
  font-size: 0.82rem;
  font-weight: 750;
}

.section-heading-icon,
.fact-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: #fff0f2;
  color: #d6001a;
  font-size: 0.76rem;
}

.product-information-panel {
  overflow: hidden;
  border: 1px solid #e5e7ea;
  border-radius: 14px;
  background: #fff;
}

.product-fact-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  min-height: 62px;
  padding: 14px 16px;
  border-bottom: 1px solid #eceef0;
}

.product-fact-row:last-child {
  border-bottom: none;
}

.product-fact-label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  color: #343a40;
  font-size: 0.8rem;
  font-weight: 700;
}

.product-requirements-row {
  align-items: flex-start;
}

.product-requirements-row .detail-pill-list,
.product-requirements-row > .detail-pill {
  justify-content: flex-end;
  max-width: 65%;
}

.availability-value {
  display: flex;
  align-items: baseline;
  gap: 7px;
}

.availability-value strong {
  color: #d6001a;
  font-size: 1.45rem;
  font-weight: 800;
  line-height: 1;
}

.availability-value span {
  color: #687078;
  font-size: 0.82rem;
  font-weight: 600;
}

.detail-pill-list {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  align-items: flex-start;
  gap: 7px;
}

.detail-pill {
  display: inline-flex;
  align-items: center;
  width: fit-content;
  min-width: 0;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: #f4f5f6;
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.25;
}

.detail-pill-neutral {
  color: #687078;
}

.detail-pill.met {
  color: #247539;
  background: #eaf7ed;
  border-color: #cdebd4;
}

.detail-pill.notmet {
  color: #b52031;
  background: #fff0f2;
  border-color: #f5ccd1;
}

.product-description-section {
  padding: 15px 16px 17px;
}

.product-description-section .product-fact-label {
  margin-bottom: 10px;
}

.product-description-section .detail-text {
  padding: 0 0 0 38px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: #5f666d;
  font-size: 0.9rem;
  line-height: 1.65;
  white-space: pre-line;
}

.field-label {
  font-weight: 600;
  font-size: 0.85rem;
  margin-bottom: 0;
  white-space: nowrap;
}

.product-options-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px;
  width: 100%;
}

.product-option-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.product-option-field .form-control {
  width: min(150px, 52%);
}

@media (max-width: 575px) {
  .product-options-grid {
    grid-template-columns: 1fr;
  }

  .product-option-field .form-control {
    width: min(180px, 55%);
  }
}

/* ---------- ingame status panel ---------- */
.ingame-status-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ingame-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 14px;
  padding: 14px 18px;
  font-size: 1.05rem;
  font-weight: 700;
  box-shadow: 0 8px 18px rgba(46, 125, 50, 0.18);
}

.ingame-status-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.ingame-status-value {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 1rem;
  font-weight: 700;
  color: #20262c;
  min-width: 0;
  word-break: break-word;
}

.ingame-status-value small,
.ingame-summary-small {
  font-size: 0.8rem;
  font-weight: 600;
  color: #666;
}

.ingame-summary-small {
  display: inline-block;
  margin-left: 4px;
}

.ingame-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: fit-content;
  padding: 6px 10px;
  border-radius: 999px;
  font-size: 0.9rem;
  font-weight: 700;
  margin-inline: auto;
  cursor: pointer;
}

.status-active {
  background: #eaf8ee;
  color: #1f8f43;
}

.status-inactive {
  background: #fdecef;
  color: #c62828;
}

.ingame-friend-input {
  margin-top: 2px;
  border-radius: 10px;
}

.count-summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.count-summary-item {
  background: linear-gradient(180deg, rgba(255, 244, 246, 1) 0%, rgba(255, 255, 255, 1) 100%);
  border: 1px solid rgba(255, 17, 45, 0.12);
  border-radius: 14px;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 76px;
  text-align: center;
  gap: 2px;
}

.count-summary-label {
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #7f7f7f;
  font-weight: 700;
}

.count-summary-value {
  display: flex;
  align-items: baseline;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 1.1rem;
  font-weight: 700;
  color: #d6001a;
}

@media (max-width: 340px) {
  .ingame-status-grid,
  .count-summary-grid {
    grid-template-columns: 1fr;
  }
}

/* ---------- buy panel / actions ---------- */
.buy-panel {
  border-radius: 8px;
  padding: 12px;
  margin-top: 8px;
}

.buy-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.buy-actions {
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-top: 8px;
  flex-wrap: wrap;
}

.boost-wait-note {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff4d6;
  color: #6b4700;
  font-size: 0.88rem;
}

html.dark-mode .boost-wait-note {
  background: #3a2f14;
  color: #ffdf94;
}

.boost-state.is-waiting {
  color: #8a5a00;
}

.boost-state.is-boosting {
  color: #1d7a3a;
}

html.dark-mode .boost-state.is-waiting {
  color: #ffcf66;
}

html.dark-mode .boost-state.is-boosting {
  color: #7fdc9b;
}

.boost-condition {
  display: block;
  font-size: 0.85em;
  opacity: 0.85;
}
.buy-btn {
  flex: 1 1 auto;
  min-width: 100px;
}

.buy-actions-block {
  width: 100%;
  display: flex;
  justify-content: center;
}

.buy-actions-block .buy-cta {
  width: min(100%, 440px);
}

.buy-actions-block .buy-cta .buy-cta-price {
  justify-content: center;
}

.action-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  max-width: 680px;
  margin-right: auto;
  margin-left: auto;
}

.action-grid-secondary {
  margin-top: 8px;
}

.buy-cta {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border-radius: 10px;
  padding: 7px 10px;
  min-height: 56px;
  line-height: 1.2;
}

.buy-cta-label {
  font-weight: 700;
  font-size: 0.76rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.buy-cta-price {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 0;
  font-size: clamp(0.9rem, 1.4vw, 1.05rem);
  font-weight: 800;
  line-height: 1.1;
  white-space: nowrap;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
}

.buy-cta-price .token-logo-sm,
.buy-cta-price .token-logo-xs {
  width: 18px;
  height: 18px;
  margin-left: 2px;
}

.token-logo-xs {
  width: 14px;
  height: 14px;
  vertical-align: middle;
}

.mini-action {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  border-radius: 10px;
  padding: 8px 10px;
  min-height: 44px;
  font-size: 0.82rem;
  font-weight: 700;
  line-height: 1.2;
}

.mini-action > span {
  width: 100%;
  text-align: center;
}

.pending-order-block {
  text-align: left;
}

.pending-order-text {
  color: #28a745;
  font-weight: 600;
}

.pending-order-entry {
  color: #28a745;
  font-size: 0.9rem;
}

.status-footer {
  text-align: center;
  padding-top: 0.75rem;
}

.count-footer {
  text-align: center;
  padding-top: 2px;
}

.product-card-footer {
  background-color: #ffffff;
  border-radius: 10px;
}

.card-footer {
  border-top: none;
  background-color: #ffffff;
}

.status-row {
  padding: 4px 0;
}

.status-value {
  cursor: pointer;
}

.attempt-panel {
  padding-top: 10px;
}

.auth-prompt {
  display: flex;
  gap: 10px;
  justify-content: center;
  padding-top: 8px;
}

.auth-btn {
  flex: 1 1 auto;
  max-width: 160px;
}

/* ---------- checkout form ---------- */
.checkout-form {
  text-align: left;
  padding-top: 10px;
}

.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 8px;
}

.form-grid-full {
  grid-column: 1 / -1;
}

.shipping-notice {
  color: #28a745;
  font-size: 0.88rem;
  margin-bottom: 8px;
}

/* =========================================================
   Dark mode
   ========================================================= */
html.dark-mode .product-card {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.09);
  color: #edf2f7;
  box-shadow: 0 22px 52px rgba(0, 0, 0, 0.46);
}

html.dark-mode .product-card:hover {
  box-shadow: 0 28px 64px rgba(0, 0, 0, 0.54);
}

html.dark-mode .product-card-header {
  border-bottom-color: rgba(255, 255, 255, 0.11);
}

html.dark-mode .product-card .pro-name {
  color: #f8fafc;
}

html.dark-mode .product-type-badge {
  background: rgba(255, 255, 255, 0.08);
  color: #d8dde4;
}

html.dark-mode .product-card .level-badge {
	border-color: rgba(255, 255, 255, 0.14);
	background: rgba(255, 255, 255, 0.08);
	color: #d8dde4;
}

html.dark-mode .product-card .level-badge.gadget-level-2 {
  border-color: #f0a23b;
  background: rgba(240, 162, 59, 0.16);
  color: #ffd08a;
}

html.dark-mode .product-card .level-badge.gadget-level-3 {
  border-color: #ff6074;
  background: rgba(255, 17, 45, 0.16);
  color: #ff9aa7;
}

@media (max-width: 575px) {
  .buy-cta-price {
    font-size: 0.9rem;
  }
}

html.dark-mode .provider-prefix {
  color: #9ca6b2;
}

html.dark-mode .save-product-btn {
  border-color: rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: #d8dde4;
}

html.dark-mode .save-product-btn:hover,
html.dark-mode .save-product-btn.saved {
  border-color: #ff9aa7;
  background: rgba(255, 17, 45, 0.16);
  color: #ff9aa7;
}

html.dark-mode .purchase-currency-badge {
  border-color: rgba(255, 154, 167, 0.2);
  background: rgba(255, 17, 45, 0.14);
  color: #ff9aa7;
}

html.dark-mode .product-card .provider-link,
html.dark-mode .product-card .provider-link a {
  color: #ffffff;
}

html.dark-mode .product-card .provider-link a:hover {
  color: #f4f4f4;
}

html.dark-mode .product-card .card-footer,
html.dark-mode .product-card-footer {
  background: transparent;
}

html.dark-mode .card-section,
html.dark-mode .product-summary-section,
html.dark-mode .detail-text,
html.dark-mode .count-summary-item,
html.dark-mode .buy-panel,
html.dark-mode .checkout-form,
html.dark-mode .product-information-panel {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.065) 0%, rgba(255, 255, 255, 0.028) 100%);
  border-color: rgba(255, 255, 255, 0.095);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.055), 0 14px 30px rgba(0, 0, 0, 0.28);
}

html.dark-mode .card-section-title,
html.dark-mode .info-tile-label,
html.dark-mode .count-summary-label,
html.dark-mode .field-label {
  color: #ff112d;
}

html.dark-mode .detail-text,
html.dark-mode .product-notes li,
html.dark-mode .boost-item,
html.dark-mode .requirement-item,
html.dark-mode .detail-pill,
html.dark-mode .pending-order-entry,
html.dark-mode .count-summary-value,
html.dark-mode .ingame-status-value {
  color: #edf2f7;
}

html.dark-mode .info-tile,
html.dark-mode .boost-item,
html.dark-mode .requirement-item,
html.dark-mode .detail-pill {
  background: rgba(255, 255, 255, 0.055);
  border-color: rgba(255, 255, 255, 0.09);
  box-shadow: none;
}

html.dark-mode .info-tile-value,
html.dark-mode .detail-pill-neutral {
  color: #ffffff;
}

html.dark-mode .detail-pill.met {
  background: rgba(40, 167, 69, 0.16);
  color: #8be3a9;
  border-color: transparent;
}

html.dark-mode .detail-pill.notmet {
  background: rgba(198, 40, 40, 0.18);
  color: #ffffff;
  border-color: transparent;
}

html.dark-mode .count-summary-item {
  border-color: rgba(255, 255, 255, 0.08);
}

html.dark-mode .ingame-status-badge.status-active {
  background: rgba(40, 167, 69, 0.18);
  color: #8be3a9;
  box-shadow: 0 0 0 1px rgba(139, 227, 169, 0.14);
}

html.dark-mode .ingame-status-badge.status-inactive {
  background: rgba(198, 40, 40, 0.18);
  color: #ffffff;
  box-shadow: 0 0 0 1px rgba(255, 154, 167, 0.14);
}

html.dark-mode .product-card .form-control {
  background-color: #10151e;
  border-color: rgba(255, 255, 255, 0.14);
  color: #edf2f7;
  box-shadow: none;
}

html.dark-mode .product-card .form-control::placeholder {
  color: #8793a1;
}

html.dark-mode .product-card .form-control:focus {
  border-color: #4e0009;
  box-shadow: 0 0 0 0.2rem rgba(255, 17, 45, 0.22);
  outline: 0;
}

html.dark-mode .product-card .text-muted,
html.dark-mode .ingame-status-value small,
html.dark-mode .ingame-summary-small {
  color: #aeb9c7 !important;
}

html.dark-mode .pending-order-text,
html.dark-mode .shipping-notice {
  color: #8be3a9;
}

html.dark-mode .product-information-panel {
  border-color: rgba(255, 255, 255, 0.1);
}

html.dark-mode .product-fact-row {
  border-bottom-color: rgba(255, 255, 255, 0.09);
}

html.dark-mode .section-heading,
html.dark-mode .product-fact-label {
  color: #f2f4f7;
}

html.dark-mode .section-heading-icon,
html.dark-mode .fact-icon {
  background: rgba(255, 17, 45, 0.14);
  color: #ff9aa7;
}

html.dark-mode .availability-value strong {
  color: #ff9aa7;
}

html.dark-mode .availability-value span,
html.dark-mode .product-description-section .detail-text {
  color: rgba(255, 255, 255, 0.78);
}

html.dark-mode .pro-card-av {
  border-color: rgba(255, 255, 255, 0.12);
  background-color: rgba(255, 255, 255, 0.05);
}

@media (max-width: 768px) {
  .product-fact-row {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }

  .product-requirements-row .detail-pill-list,
  .product-requirements-row > .detail-pill {
    justify-content: flex-start;
    max-width: 100%;
  }

  .product-description-section .detail-text {
    padding-left: 0;
  }
}
</style>
<script>
import LoginModal from '~/components/LoginModal'
import { mapGetters } from 'vuex'

import steem from 'steem'

import hive from '@hiveio/hive-js'

import BuyOptionsModal from '~/components/BuyOptionsModal'
import { getProductPurchaseCurrencies } from '~/utils/marketPricing'
import { getGadgetLevelClass, eventLastDay, eventSaleState } from '~/utils/marketCatalog'
import gadgetImageUrl from '~/utils/gadgetImage'
import { ownEntry } from '~/utils/arenaCatalog'
import { capLabel, boostStates, wouldWaitFor, waitsForFree } from '~/utils/gadgetBoostLimits'
import { requestReissueDownloadToken, reissueErrorText, ebookDownloadHref, EBOOK_PURCHASE_AVAILABLE, REAL_PRODUCT_PURCHASE_AVAILABLE } from '~/utils/sessionActions'
import { gadgetBuyErrorText, gadgetCheckText, fetchBuyCheck, gadgetActivateErrorText, giftFriendNeed, cleanFriendName } from '~/utils/gadgetErrors'
import escapeHtml from '~/utils/escapeHtml'


//import VueLazyLoad from 'vue-lazyload'
//import LightBox from 'vue-image-lightbox'

import '@morioh/v-lightbox/dist/lightbox.css';

//import Lightbox from '@morioh/v-lightbox'

export default {
  props: ['product', 'pros', 'userrank', 'gadgetStats', 'afitPrice', 'realProducts', 'isSaved', 'boostCaps', 'activeGadgets', 'products'],
  components: {
    BuyOptionsModal,


    //LightBox,
    //VueLazyLoad
  },
  computed: {
    // grants_badge holds a badge id; a blank one shows no badge note
    hasBadgeNote () {
      return String(this.product.grants_badge || '').trim() !== ''
    },
    // given as a reward (Sleigh Bell, Spotlight Star), never sold: no buy buttons
    isRewardOnly () {
      return this.product.reward_only === true
    },
    // the icon address, with the site version so a release fetches fresh art (utils/gadgetImage)
    // "Christmas · until 5 Jan" for an event gadget
    eventUntilText () {
      const lastDay = eventSaleState(this.product) === 'on_sale' ? eventLastDay(this.product.sale_end) : ''
      const event = this.product.event || ''
      return lastDay ? (event ? event + ' · ' : '') + this.$t('event_until', { date: lastDay }) : event
    },
    gadgetIcon () {
      return gadgetImageUrl(this.product.image, (this.$config || {}).appVersion)
    },
    ...mapGetters('steemconnect', ['user']),
    ...mapGetters('steemconnect', ['stdLogin']),
    ...mapGetters(['userTokens']),
    ...mapGetters(['cartEntries']),
    isKeychainActive() {
      return (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain)
    },
    isHiveauthActive() {
      return (localStorage.getItem('acti_login_method') == 'hiveauth')
    },
    renderProdType() {
      if (this.product.type == 'real') {
        return this.$t('real_prod_name');
      }
      return this.product.type;
    },
    providerName() {
      return typeof this.product.provider_name === 'string' ? this.product.provider_name.trim() : '';
    },
    hasProviderName() {
      return this.providerName.length > 0;
    },
    purchaseCurrencies() {
      return getProductPurchaseCurrencies(this.product);
    },
    productTypeBorder() {
      if (this.product.type == 'ingame') {
        return 'card-border-real';
      }
      return 'card-border';
    },
    productBuyColor() {
      if (!this.allReqtsFilled) {
        return 'bg-secondary';
      }
      if (this.product.type == 'ingame' && this.product.count < 1) { return 'bg-warning'; } return '';
    },
    hasQuantityOptions() {
      return Number(this.product.allowedQuantity) > 0;
    },
    hasColorOptions() {
      return Array.isArray(this.product.colorOptions) && this.product.colorOptions.length > 0;
    },
    realRequirementsMet() {
      if (!this.product || !Array.isArray(this.product.requirements)) {
        return false;
      }

      const meaningfulReqs = this.product.requirements.filter(req => req && req.item);
      if (meaningfulReqs.length === 0) {
        return true;
      }

      return meaningfulReqs.every(req => req.met);
    },
    galleryImages() {
      if (this.product && Array.isArray(this.product.prodImages) && this.product.prodImages.length > 0) {
        return this.product.prodImages;
      }
      // a real product with no gallery shows its main image, from the gadget folder like its icon
      return [gadgetImageUrl(this.product.image, (this.$config || {}).appVersion)];
    },
    galleryCurrentImage() {
      if (!this.galleryImages.length) {
        return this.product.image || '';
      }
      if (this.galleryIndex >= this.galleryImages.length) {
        return this.galleryImages[0];
      }
      return this.galleryImages[this.galleryIndex];
    },
    boughtCount() {
      if (this.user && this.product.type == 'ingame' && Array.isArray(this.gadgetStats) && this.gadgetStats.length > 0) {
        return this.consumedCount + this.inactiveCount + this.activeCount;
      }
      return 0;
    },
    consumedCount() {
      if (this.user && this.product.type == 'ingame' && Array.isArray(this.gadgetStats) && this.gadgetStats.length > 0) {
        let entry = this.gadgetStats.find(entry => (entry._id.gadget === this.product._id && entry._id.status ==
          'consumed'));
        if (entry) {
          return entry.count;
        }
      }
      return 0;
    },
    inactiveCount() {
      if (this.user && this.product.type == 'ingame' && Array.isArray(this.gadgetStats) && this.gadgetStats.length > 0) {
        return this.gadgetStats.reduce((count, entry) => {
          if (!entry || !entry._id || entry._id.gadget !== this.product._id) {
            return count;
          }
          const status = String(entry._id.status || '').trim().toLowerCase();
          if (status !== 'bought' && status !== 'inactive' && status !== 'deactivated') {
            return count;
          }
          const entryCount = Number(entry.count);
          return Number.isFinite(entryCount) && entryCount > 0 ? count + entryCount : count;
        }, 0);
      }
      return 0;
    },
    activeCount() {
      if (this.user && this.product.type == 'ingame' && Array.isArray(this.gadgetStats) && this.gadgetStats.length > 0) {
        let entry = this.gadgetStats.find(entry => (entry._id.gadget === this.product._id && entry._id.status ==
          'active'));
        if (entry) {
          return entry.count;
        }
      }
      return 0;
    },
    // { <gadget row id>: 'boosting' | 'waiting' }, {} while the limits are unknown
    boostStateByRow() {
      return boostStates(this.activeGadgets, this.products, this.boostCaps);
    },
    // Shown before buying or activating: why this gadget would wait, or waits already.
    waitWarning() {
      if (!this.user || this.product.reward_only === true) return '';
      const copy = this.grabConsumableItem();
      let text = '';
      if (this.boostState() === 'waiting') {
        text = this.$t('boost_waiting_note');
      } else if (copy ? copy.status !== 'active' : !this.activeCount) {
        const boost = wouldWaitFor(this.product, copy, this.activeGadgets, this.products, this.boostCaps);
        if (boost) text = this.$t('boost_would_wait', { limit: capLabel(boost, this.boostCaps) });
      }
      return text && waitsForFree(this.product) ? text + ' ' + this.$t('boost_wait_free') : text;
    },
    /* only allows user to buy more if they do not have pending orders */
    realProdBuyStatus() {
      /*
      actifit market order statuses:
      placed
      confirmed
      inroute
      delivered
      cancelled
      refunded
      */
      //if we have a pending order user cannot buy more
      if (Array.isArray(this.pendingOrders) && this.pendingOrders.length > 0) {
        return false;
      }
      return true;
    }
  },
  data: function () {
    return {
      showModal: false,
      detailsOpen: false,
      item_price: 0,
      item_currency: 'AFIT',
      orig_item_price: 0,
      orig_item_currency: 'AFIT',
      consumed_count: 0,
      item_price_extra: 0,
      item_extra_currency: '',
      allReqtsFilled: false,
      pendingOrders: [],
      hive_currency: 'HIVE',
      product_prov_pic: '',
      buyAttempt: false,
      buyHiveExpand: false,
      checkingBuy: false,
      errorProceed: '',
      buyInProgress: false,
      // A HIVE payment is being signed or confirmed. Blocks a second click from
      // broadcasting a second real transfer.
      paymentInFlight: false,
      productBought: false,
      downloadAgainRunning: false,
      errorDownloadAgain: '',
      downloadAgainReady: false,
      downloadHref: '',
      firstDownloadHref: '',
      boughtItems: [],
      profImgUrl: process.env.steemImgUrl,
      minAfitBuyTicket: process.env.minAfitBuyEarnTicket,
      userActvKey: '',
      userRlActvKey: '',
      prodRef: this,
      checkout_product: false,
      //disabled server side since the 2026-10-21 incident (gadgets are unaffected)
      ebookPurchaseAvailable: EBOOK_PURCHASE_AVAILABLE,
      realProductPurchaseAvailable: REAL_PRODUCT_PURCHASE_AVAILABLE,
      buyer_country: '',
      order_quantity: 1,
      color_choice: (this.product.colorOptions ? this.product.colorOptions[0] : ''),
      transConfirmed: false,
      checkingBought: false,
      galleryIndex: 0,

    }
  },
  watch: {
    product(newProduct) {
      this.galleryIndex = 0;
      this.getPrice();
    },
    pros: 'updateProPic',
    user: 'allReqtsMet',
    userrank: 'allReqtsMet',
    order_quantity: 'getPrice',
    afitPrice: 'getPrice',
    realProducts: 'updateProdStat',
  },
  methods: {
    // "+100 AFIT", or '' while the limits are unknown
    boostLimit (boost) {
      return capLabel(boost, this.boostCaps)
    },
    // 'boosting' | 'waiting' for the copy the status panel shows, '' when not known
    boostState () {
      const item = this.grabConsumableItem()
      if (!item || item.status !== 'active') return ''
      return ownEntry(this.boostStateByRow, String(item._id)) || ''
    },
    // the words for a boost's condition (Ember Streak); an unknown one gets a generic line, never
    // its raw value, and no condition gets nothing
    boostConditionText (boost) {
      const c = boost && boost.boost_condition
      if (c === undefined || c === null || c === '') return ''
      if (c === 'arena_checkin_day') return this.$t('boost_condition_arena_checkin_day')
      return this.$t('boost_condition_other')
    },
    // The server's purchase rules (sale window, stock, per-person limit, requirements), checked
    // before anything is signed or paid; for HIVE the transfer happens before the buy call, so
    // a refusal there would need a manual refund. strict (HIVE buys): a check that cannot run
    // refuses too. An AFIT buy then goes on: nothing is paid before the server's own rules.
    async serverBuyCheck (strict) {
      if (this.product.type !== 'ingame' || !this.user) return true
      try {
        const verdict = await fetchBuyCheck(process.env.actiAppUrl, this.user.account.name, this.product._id)
        if (verdict.ok === false) {
          // named like the cart's refusals (errorProceed is v-html: the name is escaped)
          this.errorProceed = escapeHtml(this.product.name) + ': ' + gadgetCheckText(verdict, (key) => this.$t(key))
          return false
        }
      } catch (err) {
        console.log('productBuyCheck failed', err)
        if (strict) {
          this.errorProceed = escapeHtml(this.product.name) + ': ' + this.$t('gadget_buy_check_failed')
          return false
        }
      }
      return true
    },
    /**
    * Formats numbers with commas and dots.
    *
    * @param number
    * @param precision
    * @returns {string}
    */
    numberFormat(number, precision) {
      return new Intl.NumberFormat('en-EN', { maximumFractionDigits: precision }).format(number)
    },
    gadgetLevelClass(level) {
      return getGadgetLevelClass(level);
    },
    showModalFunc() {
      this.$nextTick(() => {
        this.showModal = true;
        if ($ && typeof $.fn.modal === 'function') {
          $('#loginModal').modal('show');
        }
      });
    },
    updateProdStat() {
      if (this.user && this.product.type == 'real' && Array.isArray(this.realProducts) && this.realProducts.length > 0) {
        console.log('realProducts');
        //console.log(this.realProducts);
        this.pendingOrders = this.realProducts.filter(entry => (entry.gadget === this.product._id && entry.status != 'delivered' && entry.status != 'cancelled' && entry.status != 'refunded'));
        console.log('pending orders');
        //console.log(this.pendingOrders );

      }
    },
    showDate(dt) {
      let date = new Date(dt)
      //let minutes = date.getMinutes()
      return date.getDate() + '/' + (date.getMonth() + 1) + '/' + date.getFullYear();// + ' ' + date.getHours() + ':' + (minutes < 10 ? '0' + minutes : minutes)
    },
    prevGalleryImage() {
      if (this.galleryImages.length <= 1) {
        return;
      }
      this.galleryIndex = (this.galleryIndex + this.galleryImages.length - 1) % this.galleryImages.length;
    },
    nextGalleryImage() {
      if (this.galleryImages.length <= 1) {
        return;
      }
      this.galleryIndex = (this.galleryIndex + 1) % this.galleryImages.length;
    },
    async addCart() {
      let res = await this.$store.commit('addCartEntry', this.product)
      if (res) {
        this.$notify({
          group: 'success',
          text: this.$t('success_add_cart').replace('_PROD_', this.product.name + '-L' + this.product.level),//this.$t('session_expired_login_again'),
          position: 'top center'
        })
      }
    },
    async removeCart() {
      let res = await this.$store.commit('removeCartEntry', this.product)
    },
    //handles checking all requirements for the product
    async allReqtsMet() {
      //console.log('>>>>>>>allReqtsMet');
      if (Array.isArray(this.product.requirements) && this.product.requirements.length > 0) {
        for (let i = 0; i < this.product.requirements.length; i++) {
          if (this.product.requirements[i].item) {
            let outc = await this.reqtMet(this.product.requirements[i]);
            this.product.requirements[i].met = outc;
            if (!outc) {
              this.allReqtsFilled = false;
              this.product.reqtsFilled = false;
              this.$emit('update-prod', this.product);
              return false;
            }
          }
        }
      }
      this.checkProductBought();
      /*console.log(this.product);
      console.log('final data');
      console.log(this.product.requirements);*/
      this.allReqtsFilled = true;
      this.product.reqtsFilled = true;
      this.$emit('update-prod', this.product);
      return true;
    },
    // An 'Arena Challenge' requirement (finishing the round in product.arena_requirement) is
    // decided by the bot's finisher rule, which only the bot can apply, so ask its buy check.
    // Only ok:true counts as met. The bot reports the first refusal only (sale window, stock,
    // per-person limit, then requirements), so any refusal, or a check that cannot run, counts
    // as not met.
    async arenaReqtMet() {
      if (!this.user || !this.user.account || !this.product || !this.product._id) return false;
      try {
        const verdict = await fetchBuyCheck(process.env.actiAppUrl, this.user.account.name, this.product._id);
        return verdict.ok === true;
      } catch (err) {
        console.log('productBuyCheck failed', err);
        return false;
      }
    },
    //checks whether the requirement for this product is met
    async reqtMet(reqt) {
      if (reqt.item.toLowerCase() == 'User Rank'.toLowerCase()) {
        //console.log('>User Rank');
        //console.log(this.userrank);
        //console.log(reqt.level);
        //user rank case
        if (parseFloat(this.userrank) >= parseFloat(reqt.level)) {
          return true;
        }
      } else if (reqt.item.toLowerCase() == 'AFIT'.toLowerCase()) {
        if (parseFloat(this.userTokens) >= parseFloat(reqt.count)) {
          return true;
        }
      } else if (reqt.item.trim().toLowerCase() == 'arena challenge') {
        return this.arenaReqtMet();
      } else {
        //console.log('>>else');
        //check if user meets current reqt conditions
        let query = await fetch(process.env.actiAppUrl
          + 'gadgetBoughtName/'
          + '?user=' + this.user.account.name
          + '&gadget_name=' + reqt.item
          + '&gadget_level=' + parseInt(reqt.level));
        let res = await query.json();
        //console.log(res);
        let consumed_cnt = 0;
        for (let i = 0; i < res.length; i++) {
          //console.log(res[i].status);
          if (res[i].status == 'consumed') {
            consumed_cnt += 1;
          }
        }
        //matches requirement
        if (parseFloat(consumed_cnt) >= parseFloat(reqt.count)) {
          return true;
        }
      }
      return false;
    },
    handleDownloadClick() {
      if (this.downloadHref) {
        window.location.href = this.downloadHref;
        setTimeout(() => {
          this.resetDownState();
        }, 200);
      } else {
        console.warn('cannot initiate download.');
      }
    },
    resetDownState() {
      this.downloadAgainReady = false
    },
    handleFirstDownloadClick() {
      if (this.firstDownloadHref) {
        window.location.href = this.firstDownloadHref;
        setTimeout(() => {
          this.confirmBought();
        }, 200);
      } else {
        console.warn('cannot initiate download.');
      }
    },
    confirmBought() {
      this.productBought = true;
      this.errorProceed = false;
      this.buyInProgress = false;
    },
    switchDetails() {
      this.detailsOpen = !this.detailsOpen;
    },
    setProductBought(json) {
      if (Array.isArray(json) && json.length > 0
        || (json.user && json.product_id)) {
        this.productBought = true;
      }
      if (Array.isArray(json) && json.length > 0) {
        let consumed_cnt = 0;
        for (let i = 0; i < json.length; i++) {
          if (json[i].status == 'consumed') {
            consumed_cnt += 1;
          }
        }
        this.product.bought = true;
        this.$emit('update-prod', this.product);
        this.consumed_count = consumed_cnt;
        this.boughtItems = json;
      } else {
        /*this.product.bought = false;
        this.$emit('update-prod', this.product);*/
      }
      this.$forceUpdate();
    },
    grabConsumableItem() {
      if (Array.isArray(this.boughtItems) && this.boughtItems.length > 0) {
        //console.log(this.boughtItems);
        let i = 0;
        let count = this.boughtItems.length;
        for (let i = 0; i < count; i++) {
          let entry = this.boughtItems[i];
          if (entry.status != " consumed" && parseInt(entry.consumed) < parseInt(entry.span)) { return entry; }
        }
      }
      return null;
    }, getPrice() {
      if (this.product && this.afitPrice) {
        let price_options = this.product.price; let
          price_options_count = price_options.length; for (let i = 0; i < price_options_count; i++) {
            let
              entry = price_options[i]; this.item_price = entry.price * this.order_quantity; this.item_currency = entry.currency; if
              (this.item_currency == 'USD') {
              console.log('>>>USD Product');
              //console.log(entry.percent_afit);
              //keep track of original price
              this.orig_item_currency = this.item_currency;
              this.orig_item_price = this.item_price;
              this.item_currency = 'AFIT';
              //this being a USD product, convert to matching AFIT/HIVE amounts
              /*if (parseInt(entry.percent_afit) == 100){
              //convert price to matching AFIT val
              console.log(this.afitPrice.afitHiveLastUsdPrice);
              this.item_price = this.orig_item_price / this.afitPrice.afitHiveLastUsdPrice * entry.percent_afit / 100;
              }else{*/
              this.item_price = this.orig_item_price * entry.percent_afit / 100 / this.afitPrice.afitHiveLastUsdPrice;
              this.item_price = Number(this.item_price.toFixed(2));
              let calcHiveUsdPrice = this.afitPrice.afitHiveLastUsdPrice / this.afitPrice.afitHiveLastPrice;
              //console.log('HIVE price:'+calcHiveUsdPrice);
              this.item_price_extra = this.orig_item_price * entry.percent_hive / 100 / calcHiveUsdPrice;
              this.item_price_extra = Number(this.item_price_extra.toFixed(2));
              //console.log('HIVE extra cost:'+this.item_price_extra);
              this.item_extra_currency = 'HIVE';
              //}
            }
          }
        this.checkProductBought();
      }
      if (this.user) {
        this.allReqtsMet();
      }
    },
    reject(e) {
      console.log(e);
    },
    checkProductBought() {
      //if this is a product, try to grab if sold before
      if (this.product && this.user) {
        if (this.product.type == 'ingame') {
          fetch(process.env.actiAppUrl
            + 'gadgetBought/'
            + '?user=' + this.user.account.name
            + '&gadget_id=' + this.product._id).then(
              res => {
                res.json().then(json => this.setProductBought(json)).catch(e => this.reject(e))
              }).catch(e => this.reject(e))
        } else {
          fetch(process.env.actiAppUrl
            + 'productBought/'
            + '?user=' + this.user.account.name
            + '&product_id=' + this.product._id).then(
              res => {
                res.json().then(json => this.setProductBought(json)).catch(e => this.reject(e))
              }).catch(e => this.reject(e))
        }
      }
    },
    async downloadAgain() {
      if (this.downloadAgainRunning) return;
      this.downloadAgainRunning = true;
      this.errorDownloadAgain = '';
      try {
        //the server re-enables the download for the SESSION user (x-acti-token)
        const { status, outcome } = await requestReissueDownloadToken({
          apiUrl: process.env.actiAppUrl,
          productId: this.product._id,
          sessionToken: localStorage.getItem('access_token')
        });
        if (outcome.access_token && !outcome.error) {
          this.downloadAgainReady = true;
          this.downloadHref = ebookDownloadHref(process.env.actiAppUrl, this.user.account.name,
            this.product._id, outcome.access_token);
        } else {
          this.errorDownloadAgain = reissueErrorText(status, outcome, (k) => this.$t(k), (o) => this.$gateMessage(o));
        }
      } catch (err) {
        console.error(err);
        this.errorDownloadAgain = this.$t('error_performing_operation');
      }
      this.downloadAgainRunning = false;
    },
    async verifyTrx(result, operation) {

      //if success, find, verify and store trx

      let accToken = localStorage.getItem('access_token')

      let op_json = JSON.stringify(operation)

      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
      //let cur_bchain = 'STEEM';

      let url = new URL(process.env.actiAppUrl + 'findVerifyTrx/?user=' + this.user.account.name + '&txid=' +
        result.id + '&operation=' + op_json + '&bchain=' + cur_bchain);

      /*
      let reqHeads = new Headers({
      'Content-Type': 'application/json',
      'x-acti-token': 'Bearer ' + accToken,
      });*/
      let reslt = await fetch(url); /*, {
        headers: reqHeads
        });*/
      let outcome = await reslt.json();
      console.log(outcome);

    },

    async processTrxFunc(op_name, cstm_params, forceActive) {
      if (!localStorage.getItem('std_login')) {
        let res = await this.$steemconnect.broadcast([[op_name, cstm_params]]);
        //console.log(res);
        if (res.result.ref_block_num) {
          //console.log('success');
          return { success: true, trx: res.result };
        } else {
          //console.log(err);
          return { success: false, trx: null };
        }
      } else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) {
        return new Promise((resolve) => {
          window.hive_keychain.requestBroadcast(
            this.user.account.name,
            [[op_name, cstm_params]],
            forceActive ? 'Active' : 'Posting', async (response) => {
              //console.log(response);
              //resolve(response);

              if (response.success) {
                //await this.verifyTrx(response.result, operation);
                resolve({ success: response.success, trx: { id: response.result.id } })
              } else {
                // `reject` is not in scope here: resolve, or the caller waits forever.
                resolve({ success: false, trx: null, error: response.message || response.error });
              }

            }
          );
        });
      } else if (localStorage.getItem('acti_login_method') == 'hiveauth') {
        return new Promise((resolve) => {
          const auth = {
            username: this.user.account.name,
            token: localStorage.getItem('hiveauth_has_token'),//should be changed in V1 (current V0.8)
            expire: localStorage.getItem('expires'),
            key: localStorage.getItem('key')
          }
          let operation = [
            [op_name, cstm_params]
          ];

          this.$HAS.broadcast(auth, forceActive ? 'active' : 'posting', operation, (evt) => {
            console.log(evt) // process sign_wait message
            let msg = this.$t('verify_hiveauth_app');
            this.$notify({
              group: 'warn',
              text: msg,
              duration: -1, //keep alive till clicked
              position: 'top center'
            })
          })
            .then(response => {
              console.log(response);
              this.$notify({
                group: 'warn',
                clean: true
              })
              if (response.cmd && response.cmd === 'sign_ack') {
                resolve({ success: true, trx: { id: response.data } })
              } else if (response.cmd && response.cmd === 'sign_nack') {
                resolve({ success: false })
              }
            }) // transaction approved and successfully broadcasted
            .catch(err => {
              this.$notify({
                group: 'warn',
                clean: true
              })
              console.log(err);
              resolve({ success: false })
            })
        });
      } else {
        let operation = [
          [op_name, cstm_params]
        ];
        //console.log('broadcasting');
        //console.log(operation);

        //console.log(this.$steemconnect.accessToken);
        //console.log(this.$store.state.accessToken);
        //grab token
        let accToken = localStorage.getItem('access_token')

        let op_json = JSON.stringify(operation)

        let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
        //let cur_bchain = 'STEEM';

        // Signed IN THE BROWSER with the user's own key - /performTrx is gone.
        // Same response shape as before, so the handling below is unchanged.
        let outcome = await this.$broadcastWithKey(operation, { active: !!forceActive, bchain: cur_bchain });
        //console.log(outcome);
        if (outcome.error) {
          console.log(outcome.error);

          //if this is authority error, means needs to be logged out
          //example "missing required posting authority:Missing Posting Authority"
          let err_msg = outcome.trx.tx.error;
          if (err_msg.includes('missing') && err_msg.includes('authority')) {
            //clear entry
            localStorage.removeItem('access_token');
            //this.$store.commit('setStdLoginUser', false);
            this.error_msg = this.$t('session_expired_login_again');
            this.$store.dispatch('steemconnect/logout');
          }

          this.$notify({
            group: 'error',
            text: err_msg,//this.$t('session_expired_login_again'),
            position: 'top center'
          })
          return { success: false, trx: null };
          //this.$router.push('/login');
        } else {
          return { success: true, trx: outcome.trx.tx };
        }
      }
    },
    async buyNowHive() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      //check if this is a game gadget and if reqts have been met
      this.buyAttempt = true;
      //this.buyInProgress = true;
      this.errorProceed = '';

      if (this.product.type == 'ingame') {
        if (!this.allReqtsFilled) {
          this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
          return;
        }

        if (this.product.count < 1) { this.errorProceed = this.$t('cannot_buy_none_available'); return; }
        // an early answer when opening the panel; proceedBuyNowHive checks again before paying
        if (!this.buyHiveExpand) {
          if (this.checkingBuy) return;
          this.checkingBuy = true;
          let allowed;
          try { allowed = await this.serverBuyCheck(true); } finally { this.checkingBuy = false; }
          if (!allowed) return;
        }
      }
      this.buyHiveExpand = !this.buyHiveExpand;
    }, async proceedBuyNowHive() {
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      // Before the try: an early return inside it would still run `finally`, releasing
      // the lock the in-flight payment holds. checkingBuy covers the server check below,
      // which runs before the payment lock is taken.
      if (this.paymentInFlight || this.checkingBuy) return;
      try { //console.log(this.product.name);
        this.buyAttempt = true; this.buyInProgress = true; this.errorProceed = ''; console.log('proceedBuyNowHive');
        //making sure user is logged in
        if (!this.user) {
          this.errorProceed = this.$t('need_login_signup_notice_vote');
          return;
        }

        //check if this is a game gadget and if reqts have been met
        if (this.product.type == 'ingame') {
          if (!this.allReqtsFilled) {
            this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
            return;
          }
          if (this.product.count < 1) {
            this.errorProceed = this.$t('cannot_buy_none_available');
            return;
          }
          // right before the HIVE is sent: a refused order would need a manual refund
          let allowed;
          this.checkingBuy = true;
          try { allowed = await this.serverBuyCheck(true); } finally { this.checkingBuy = false; }
          if (!allowed) {
            this.buyInProgress = false;
            return;
          }
        }
        //active key was provided
        //console.log(this.$refs);
        if (localStorage.getItem('acti_login_method') != 'keychain'
          && localStorage.getItem('acti_login_method') != 'hiveauth'
          && this.userActvKey == '') {
          this.errorProceed = this.$t('all_fields_required');
          return;
        }

        //proceed with payment
        this.setProperNode();
        let attempt = 1;
        let payAmount = parseFloat(this.item_price * this.afitPrice.afitHiveLastPrice).toFixed(3);
        let memo = 'buy-gadget:' + this.product._id;
        console.log('prior to call');
        let accToken = localStorage.getItem('access_token');
        let cstm_params = {
          "from": this.user.account.name,
          "to": process.env.actifitMarketBuy,
          "amount": payAmount + ' ' + 'HIVE',
          "memo": memo
        };
        let op_name = 'transfer';
        let operation = [[op_name, cstm_params]];
        // The exact operation, for actifit-bot to match against the transaction on chain.
        let op_json = JSON.stringify(operation);

        this.paymentInFlight = true;
        if ((localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain) ||
          localStorage.getItem('acti_login_method') == 'hiveauth') {

          let bcastRes;
          let res = await this.processTrxFunc(op_name, cstm_params, true);//last param to use Active key instead of Posting
          console.log(res);
          if (res.success) {
            bcastRes = res.trx;
            await this.confirmCompletion('transfer', payAmount, bcastRes, attempt, 0, op_json);

          } else {
            this.errorCompletion(res);
          }
          /*let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
          let url_string = process.env.actiAppUrl + 'activateMultiGadget/'
          + this.user.account.name + '/'
          + this.product._id + '/'
          + bcastRes.ref_block_num + '/'
          + bcastRes.id + '/'
          + cur_bchain;
          //console.log('prodHasFriendBenefic');
          */


        } else {


          // Signed IN THE BROWSER with the user's own key - /performTrx is gone.
          // Same response shape as before, so the handling below is unchanged.
          // The payment is in HIVE, so it is signed on Hive whatever chain is selected.
          let outcome = await this.$broadcastWithKey(operation, { active: true, bchain: 'HIVE', wif: this.userActvKey });

          console.log(outcome);
          if (outcome.success && outcome.trx) {
            // op_json routes confirmation to the ON-CHAIN verified route. Without it this
            // went to buyGadgetHive, which cannot verify a browser-signed transaction:
            // the HIVE was sent and the purchase was refused.
            await this.confirmCompletion('transfer', payAmount, outcome.trx.tx, attempt, 0, op_json);
          } else {
            this.errorCompletion(outcome);
          }

        }

      } catch (excp) {
        console.log(excp);
        this.buyInProgress = false;
      } finally {
        // Only once a payment was attempted: a failed validation keeps what was typed.
        if (this.paymentInFlight) {
          this.paymentInFlight = false;
          // The typed active key was for this one payment only.
          this.userActvKey = '';
        }
      }
    },
    async errorCompletion(res, type) {
      this.errorProceed = this.$signingErrorText(res);
      //this.buyAttempt = false;
      this.buyInProgress = false;
    },
    async confirmCompletion(type, amount, res, attempt, afitAmnt, op_json) {
      console.log(res)
      if (res.ref_block_num || res.id) {
        //console.log (res);


        //only support HIVE
        let cur_bchain = 'HIVE';//(localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
        let url = '';//new URL(process.env.actiAppUrl +
        //'processBuyOrderHive/?user=' + this.user.account.name + '&product_id=' + this.product._id);

        let tgtNode = process.env.actiAppUrl;
        //if (this.product.type == 'ingame'){
        if (attempt != 1) {
          tgtNode = process.env.actiAppBackUrl;
        }

        //if (this.product.type == 'ingame'){
        url = new URL(process.env.actiAppUrl + 'buyGadgetHive/'
          + this.user.account.name + '/'
          + this.product._id + '/'
          + res.ref_block_num + '/'
          + res.id + '/'
          + cur_bchain);


        // Every browser-signed payment (Keychain, HiveAuth, typed key) passes op_json and
        // is confirmed by the route that verifies it ON CHAIN.
        if (op_json) {
          url = new URL(process.env.actiAppUrl + 'buyGadgetHiveKeychain/'
            + this.user.account.name + '/'
            + this.product._id + '/'
            //+ res.ref_block_num + '/'
            + res.id + '/'
            + cur_bchain + '?operation=' + op_json);
        }
        //}
        //console.log(url);
        //connect with our service to process buy order
        try {
          let reslt = await fetch(url);
          let outcome = await reslt.json();
          // {status:'error'} is what the route answers when on-chain verification fails;
          // checking only outcome.error showed that as a successful purchase.
          if (this.$confirmFailed(outcome)) {
            if (attempt == 1) {
              //try again with another API node
              console.log('>>>>try again');
              return await this.confirmCompletion(type, amount, res, attempt + 1, afitAmnt, op_json);
            } else {
              console.error(outcome);
              this.errorProceed = this.$notifyPaymentNotConfirmed(res.id);
              // the payment left: a second Proceed would pay again
              this.buyHiveExpand = false;
            }
          } else {
            console.log('result IN');
            console.log(outcome);
            //update product status
            this.checkProductBought();
            // a second Proceed would pay again for the same item
            this.buyHiveExpand = false;

            this.$store.dispatch('fetchProducts')

            if (this.product.type == 'service') {
              //display proper success message
              this.errorProceed = this.$t('purchase_success_service_part1') + this.product.name + ' '
                + this.$t('With') + ' ' + this.product.provider_name + '.\n'
                + this.$t('purchase_success_service_part2') + '.\n'
            } else if (this.product.type == 'ebook') {
              //display proper success message
              this.errorProceed = this.$t('purchase_success_ebook_part1') + ' ' + this.product.name + ' '
                + this.$t('By') + ' ' + this.product.provider_name + '.<br />';
              this.firstDownloadHref = process.env.actiAppUrl
                + 'downEbook/'
                + '?user=' + this.user.account.name
                + '&product_id=' + this.product._id
                + '&access_token=' + outcome.access_token;
            } else if (this.product.type == 'ingame') {
              //display proper success message
              this.errorProceed = this.$t('purchase_success_ingame_part1') + ' ' + this.product.name + ' '
                + this.$t('Level') + ' ' + this.product.level + '. ' + this.$t('purchase_success_ingame_part2') + '.<br />';

              this.$emit('refresh-tickets');
            }
          }
          //this.checkingFunds = false;
          //this.resultReturned = true;

        } catch (err) {
          console.error(err);
          if (attempt == 1) {
            //try again with another API node
            console.log('>>>>try again');
            return await this.confirmCompletion(type, amount, res, attempt + 1, afitAmnt, op_json);
          } else {
            this.errorProceed = this.$notifyPaymentNotConfirmed(res.id);
            // the payment left: a second Proceed would pay again
            this.buyHiveExpand = false;
          }
          //this.checkingFunds = false;
        }



        //also start validation and gadget lock process
        /*let url = new URL(process.env.actiAppUrl + 'confirmPaymentGadget/'+'?bchain=' + this.cur_bchain);
        //compile all needed data and send it along the request for processing
        let params = {
        from: this.user.account.name,

        }
        Object.keys(params).forEach(key => url.searchParams.append(key, params[key]))
        try{
        let res = await fetch(url);
        let outcome = await res.json();
        //update user data according to result
        this.fetchUserData();
        }catch(err){
        console.error(err);
        }*/

      } else {
        this.errorProceed = this.$signingErrorText(res);
      }
      this.buyAttempt = false;
      this.buyInProgress = false;
    },
    refreshTicketsMulti() {
      //update product status
      this.checkProductBought();

      this.$store.dispatch('fetchUserTokens')

      this.$store.dispatch('fetchProducts')

      this.$emit('refresh-tickets');
    },
    setProperNode(selectChain) {
      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
      if (selectChain) {
        cur_bchain = selectChain;
      }
      let properNode = hive;
      if (cur_bchain == 'STEEM') {
        properNode = steem;
      }
      console.log(cur_bchain);
      return properNode;
    },
    async prepareCheckout() {
      if (!this.realProductPurchaseAvailable) return;
      this.buyAttempt = true;
      this.errorProceed = '';
      if (!this.user) {
        this.errorProceed = this.$t('need_login_signup_notice_vote');
        return;
      }
      //make sure requirements are met
      if (!this.allReqtsFilled) {
        this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
        return;
      }
      //verify and display checkout details
      if (this.product.count < 1) { this.errorProceed = this.$t('cannot_buy_none_available'); return; } if
        (this.userTokens < this.item_price) {
        this.errorProceed = this.$t('Not_enough_balance_to_buy') +
          this.$t('Buy_afit_here'); //console.log(this.errorProceed ); return; } if (this.user.account.balance.split(" ")[0] < this.item_price_extra) {
        this.errorProceed = this.$t('Not_enough_hive_balance_to_buy');
        this.buyInProgress = false;
        //console.log(this.errorProceed );
        return;
      }
      this.checkout_product = true;
    },
    async proceedBuyReal() {
      //never sign the payment for an order /purchaseRealProduct cannot take
      if (!this.realProductPurchaseAvailable) return;
      // Keychain session with no Keychain: say so, rather than ask for a typed active key
      if (this.$keychainMissing && this.$keychainMissing()) return;
      this.buyAttempt = true;
      this.errorProceed = '';
      this.buyInProgress = true;
      if (!this.user) {
        this.errorProceed = this.$t('need_login_signup_notice_vote');
        this.buyInProgress = false;
        return;
      }
      if (this.product.count < 1) {
        this.errorProceed = this.$t('cannot_buy_none_available');
        this.buyInProgress = false;
        return;
      }
      //make sure requirements are met
      if (!this.allReqtsFilled) {
        this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
        this.buyInProgress = false;
        return;
      }


      if (this.userTokens < this.item_price) {
        this.errorProceed = this.$t('Not_enough_balance_to_buy') + this.$t('Buy_afit_here');
        this.buyInProgress = false;
        //console.log(this.errorProceed );
        return;
      }

      if (this.user.account.balance.split(" ")[0] < this.item_price_extra) {
        this.errorProceed = this.$t('Not_enough_hive_balance_to_buy');
        this.buyInProgress = false;
        //console.log(this.errorProceed );
        return;
      }

      //check all required fields

      if (this.$refs['buyer_name'].value == '' ||
        this.$refs['buyer_phone'].value == '' ||
        this.$refs['buyer_address'].value == '' ||
        this.buyer_country == '' ||
        this.$refs['buyer_state'].value == '' ||
        this.$refs['buyer_city'].value == '' ||
        this.$refs['buyer_zip'].value == '') {

        this.errorProceed = this.$t('all_fields_required');
        this.buyInProgress = false;
        //console.log(this.errorProceed );
        return;
      }
      let transfer_trx = '';
      //if this includes a HIVE payment as well, process it
      if (this.item_price_extra > 0) {
        //check if active key was provided
        if (this.userRlActvKey == '') {
          this.errorProceed = this.$t('all_fields_required');
          this.buyInProgress = false;
          return;
        }
        /*let attempt = 1;
        let payAmount = parseFloat(1000).toFixed(3);//this.item_price_extra
        let memo = 'buy-real:'+this.product._id;
        console.log('send HIVE');
        let res = await hive.broadcast.transferAsync(this.userRlActvKey, this.user.account.name, process.env.actifitEscrow, payAmount + ' ' + 'HIVE', memo).then(;

        console.log(res);
        //res.ref_block_num
        //res.id - trx id
        return;*/

      }

      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');

      let accToken = localStorage.getItem('access_token');

      let url = new URL(process.env.actiAppUrl + 'purchaseRealProduct/?user=' + this.user.account.name + '&bchain=' + cur_bchain);
      //let url = new URL('http://localhost:3120/' + 'purchaseRealProduct/?user='+this.user.account.name+'&bchain='+cur_bchain);

      let params = {
        'product_id': this.product._id,
        'buyer_name': this.$refs['buyer_name'].value,
        'buyer_phone': this.$refs['buyer_phone'].value,
        'buyer_address': this.$refs['buyer_address'].value,
        'buyer_address2': this.$refs['buyer_address2'].value,
        'buyer_country': this.buyer_country,
        'buyer_state': this.$refs['buyer_state'].value,
        'buyer_city': this.$refs['buyer_city'].value,
        'buyer_zip': this.$refs['buyer_zip'].value,
        'afit_amount': this.item_price,
        'hive_amount': this.item_price_extra,
        // No 'active_key': private keys never leave the browser. (/purchaseRealProduct
        // is disabled server-side; it used to receive the user's active key here.)
        'order_quantity': this.order_quantity,
        'color_choice': this.color_choice,
      }

      let reqHeads = new Headers({
        'Content-Type': 'application/json',
        'x-acti-token': 'Bearer ' + accToken,
      });

      let resSer = await fetch(url, {
        method: 'POST',
        headers: reqHeads,
        body: JSON.stringify(params)
      });
      let outcome = await resSer.json();
      //console.log(outcome);
      if (outcome.error) {
        console.log(outcome.error);

        //if this is authority error, means needs to be logged out
        //example " missing required posting authority:Missing Posting Authority"
        let err_msg = outcome.error;
        this.$notify({ group: 'error', text: err_msg, position: 'top center' });
        this.errorProceed = err_msg;
        this.buyInProgress = false;
        return { success: false, trx: null };
        //this.$router.push('/login');
      } else {
        this.$store.dispatch('fetchUserTokens');
        this.$notify({
          group: 'success',
          text: this.$t('product_bought').replace('_PRODUCT_', this.product.name),
          position: 'top center'
        });
        this.errorProceed = this.$t('product_bought').replace('_PRODUCT_', this.product.name);
        this.buyInProgress = false;
        this.buyAttempt = false;
        this.checkout_product = false;
        let accToken = localStorage.getItem('access_token');
        this.$store.dispatch('fetchUserBoughtRealProducts', accToken);
        return { success: true, trx: outcome.trx };
      }
    },
    async buyNow() {
      //ebook / service orders are disabled server side: return before any signing.
      //Gadgets (ingame) are unaffected.
      if (this.product.type != 'ingame' && !this.ebookPurchaseAvailable) return;
      this.buyAttempt = true;
      this.buyInProgress = true;
      this.errorProceed = '';

      //making sure user is logged in
      if (!this.user) {
        this.errorProceed = this.$t('need_login_signup_notice_vote');
        return;
      }
      //check if this is a game gadget and
      //if reqts have been met
      if (this.product.type == 'ingame') {
        if (!this.allReqtsFilled) {
          this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
          return;
        }
        if (this.product.count < 1) {
          this.errorProceed = this.$t('cannot_buy_none_available');
          return;
        }
        if (!(await this.serverBuyCheck())) {
          this.buyInProgress = false;
          return;
        }
      } else if (this.product.type == 'real') {
        if (this.product.count < 1) {
          this.errorProceed = this.$t('cannot_buy_none_available'); return;

        }
      } //first
      //first check if user has enough AFIT
      if (this.user) {
        if (this.userTokens < this.item_price) {
          this.errorProceed = this.$t('Not_enough_balance_to_buy') + this.$t('Buy_afit_here');
          //console.log(this.errorProceed );
          return;
        }
      }
      //show user confirm for purchasing product/service let
      let user_prmpt = this.$t('purchase_confirm_part1') + this.product.name + ' ' + this.product.type + '.\n' +
        this.$t('purchase_confirm_part2') + this.numberFormat(this.item_price, 2) + ' ' + this.item_currency + '.\n'
        + this.$t('Proceed') + '?'; if (this.product.type == 'ingame') {
          user_prmpt = this.$t('purchase_confirm_part1') + this.product.name + ' Level ' + this.product.level + ' ' +
            this.product.type + ' virtual gadget' + '.\n' + this.$t('purchase_confirm_part2') +
            this.numberFormat(this.item_price, 2) + ' ' + this.item_currency + '.\n' + this.$t('Proceed') + '?';
        }
      let decis = confirm(user_prmpt);
      if (!decis) { this.buyInProgress = false; return; } //broadcast trx to blockchain
      let cstm_params = {
        required_auths: [],
        required_posting_auths: [this.user.account.name],
        id: 'actifit',
        json: "{\"buy_product\": \"" + this.product._id + "\"}"
      };
      if (this.product.type == 'ingame') {
        //different tx
        cstm_params = {
          required_auths: [],
          required_posting_auths: [this.user.account.name],
          id: 'actifit',
          json: "{\"transaction\": \"buy-gadget\", \"gadget\": \"" + this.product._id + "\"}"
        };
      }
      let bcastRes;
      let op_name = 'custom_json';
      let operation = [[op_name, cstm_params]];
      let res = await this.processTrxFunc(op_name, cstm_params); console.log('custom complete'); console.log(res);

      if (res.success) { bcastRes = res.trx; } else { this.buyInProgress = false; this.errorProceed = this.$signingErrorText(res); return; }
      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
      let url = new URL(process.env.actiAppUrl + 'processBuyOrder/?user=' + this.user.account.name + '&product_id=' +
        this.product._id);
      if (this.product.type == 'ingame') {
        url = new URL(process.env.actiAppUrl + 'buyGadget/' +
          this.user.account.name + '/' + this.product._id + '/' + bcastRes.ref_block_num + '/' + bcastRes.id + '/' +
          cur_bchain);
        if (this.$signsInBrowser()) {
          let op_json = JSON.stringify(operation);
          url = new URL(process.env.actiAppUrl + 'buyGadgetKeychain/' +
            this.user.account.name + '/' + this.product._id + '/'
            + bcastRes.id + '/' +
            cur_bchain + '?operation=' + op_json);
        }
      }
      //console.log(url);
      //connect with our service to process buy order
      try {
        let res = await fetch(url);
        let outcome = await res.json();
        if (this.$confirmFailed(outcome)) {
          this.errorProceed = gadgetBuyErrorText(outcome, (k) => this.$t(k), (o) => this.$gateMessage(o), [this.product]);
          console.error(outcome);
        } else { //update user token count
          this.$store.dispatch('fetchUserTokens') //update product status
          this.checkProductBought();
          this.$store.dispatch('fetchProducts')
          if (this.product.type == 'service') {
            //display proper success message
            this.errorProceed = this.$t('purchase_success_service_part1') + this.product.name + ' '
              + this.$t('With') + ' ' + this.product.provider_name + '.\n'
              + this.$t('purchase_success_service_part2') + '.\n'
          } else if (this.product.type == 'ebook') {
            //display proper success message
            this.errorProceed = this.$t('purchase_success_ebook_part1') + ' ' + this.product.name + ' ' + this.$t('By')
              + ' ' + this.product.provider_name + '.<br/>'; this.firstDownloadHref = process.env.actiAppUrl + 'downEbook/'
                + '?user=' + this.user.account.name + '&product_id=' + this.product._id + '&access_token=' +
                outcome.access_token;
          } else if (this.product.type == 'ingame') {
            //display proper success message
            this.errorProceed = this.$t('purchase_success_ingame_part1') + ' ' + this.product.name + ' ' +
              this.$t('Level') + ' ' + this.product.level + '. ' + this.$t('purchase_success_ingame_part2') + '.<br/>';
          }
        } //this.checkingFunds=false; //this.resultReturned=true;
      } catch (err) {
        console.error(err);
        // e.g. a reply that is not JSON: say something rather than nothing
        this.errorProceed = this.$t('error_performing_operation');
      }
      //this.checkingFunds=false; }
    },
    // a gift_pair gadget (Frosty Friend): a bought copy is shared with a friend, a received one is not
    giftNeed() {
      return giftFriendNeed(this.product, this.boughtItems)
    },
    prodHasFriendBenefic() { //console.log('prodHasFriendBenefic');
      //console.log(this.product.benefits.boosts);
      if (Array.isArray(this.product.benefits.boosts) &&
        this.product.benefits.boosts.length > 0) {
        let maxCount = this.product.benefits.boosts.length;
        for (let i = 0; i < maxCount; i++) {
          if (this.product.benefits.boosts[i].boost_beneficiary == 'friend') {
            return true;
          }
        }
      }
      return false;
    },
    async confirmReceipt() {
      if (this.pendingOrders.length > 0) {
        let accToken = localStorage.getItem('access_token')

        let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
        //let cur_bchain = 'STEEM';

        let url_string = process.env.actiAppUrl + 'confirmProdReceipt/?user=' + this.user.account.name
          + '&trx_id=' + this.pendingOrders[0]._id
          + '&note=' + this.$sanitize(this.$refs['prodFeedback'].value)
          + '&bchain=' + cur_bchain;
        let url = new URL(url_string);

        let reqHeads = new Headers({
          'Content-Type': 'application/json',
          'x-acti-token': 'Bearer ' + accToken,
        });

        //connect with our service to confirm item receipt
        try {
          let res = await fetch(url, {
            headers: reqHeads
          });
          let outcome = await res.json();
          if (outcome.error) {
            this.errorProceed = this.$t('error_performing_operation');
            console.error(outcome);
          } else {
            //update product status
            this.checkProductBought();
            //notify success confirming receipt
            this.$notify({
              group: 'success',
              text: this.$t('success_receipt_set').replace('_PROD_',
                this.product.name),//this.$t('session_expired_login_again'),
              position: 'top center'
            })

            //notify parent to refresh products
            //this.$emit('refresh-prods');
            this.$store.dispatch('fetchProducts')

            //update status
            this.$store.dispatch('fetchUserBoughtRealProducts', accToken);

            //display proper success message
            this.errorProceed = this.$t('success_receipt_set').replace('_PROD_', this.product.name + '-L' +
              this.product.level) + '.<br />';
          }
          //this.checkingFunds = false;
          //this.resultReturned = true;

        } catch (err) {
          console.error(err);
          //this.checkingFunds = false;
        }
      }
    },
    async activateGadget() {

      //clear error
      this.errorProceed = '';

      this.buyAttempt = true;
      this.buyInProgress = true;
      let appendFriend = null;
      //need to make sure we have a target friend set in special boost types, and for a
      //bought copy of a gift_pair gadget (the friend gets their own copy)
      const gift = this.giftNeed();
      const friendRequired = this.prodHasFriendBenefic() || gift.required;
      const raw = this.$refs["friend"] ? String(this.$refs["friend"].value).trim() : '';
      const typed = cleanFriendName(raw);
      if (friendRequired || (gift.show && raw)) {
        if (raw == '') {
          this.errorProceed = this.$t(gift.required ? 'gift_friend_required' : 'Provide_friend_name_receive_boost');
          this.buyInProgress = false;
          return;
        }
        if (typed == this.user.account.name) {
          this.errorProceed = this.$t('Cannot_use_same_account');
          this.buyInProgress = false;
          return;
        }
        if (!typed) {
          this.errorProceed = this.$t('gift_friend_invalid');
          this.buyInProgress = false;
          return;
        }
        appendFriend = typed;
      }

      let cstm_params = {
        required_auths: [],
        required_posting_auths: [this.user.account.name],
        id: 'actifit',
        json: "{\"transaction\": \"activate-gadget\" , \"gadget\": \"" + this.product._id + "\"}"
      };
      if (appendFriend) {
        cstm_params['json'] = "{\"transaction\": \"activate-gadget\" , \"gadget\": \"" + this.product._id + "\", \"benefic\": \"" + appendFriend + "\"}";
      }
      let bcastRes;
      let op_name = 'custom_json';
      let operation = [
        [op_name, cstm_params]
      ];

      let res = await this.processTrxFunc(op_name, cstm_params);
      //console.log(res);
      if (res.success) {
        bcastRes = res.trx;
      } else {
        this.buyInProgress = false;
        this.errorProceed = this.$signingErrorText(res);
        return;
      }
      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
      let url_string = process.env.actiAppUrl + 'activateMultiGadget/'
        + this.user.account.name + '/'
        + this.product._id + '/'
        + bcastRes.ref_block_num + '/'
        + bcastRes.id + '/'
        + cur_bchain;
      //console.log('prodHasFriendBenefic');

      if (appendFriend) {
        //console.log(this.$refs["friend"].value);
        url_string += '/' + appendFriend;
      }

      if (this.$signsInBrowser()) {

        let op_json = JSON.stringify(operation)
        url_string = new URL(process.env.actiAppUrl + 'activateMultiGadgetKeychain/'
          + this.user.account.name + '/'
          + this.product._id + '/'
          //+ bcastRes.ref_block_num + '/'
          + bcastRes.id + '/'
          + cur_bchain + '/'
          + (appendFriend ? (appendFriend) : '')
          + '?operation=' + op_json);
      }

      console.log(url_string)
      let url = new URL(url_string);

      //console.log(url);
      //connect with our service to process buy order
      try {
        let res = await fetch(url);
        let outcome = await res.json();

        if (this.$confirmFailed(outcome)) {
          this.errorProceed = gadgetActivateErrorText(outcome, (k) => this.$t(k));
          console.error(outcome);
        } else {
          //update product status
          this.checkProductBought();
          //notify parent to refresh products
          //this.$emit('refresh-prods');
          this.$store.dispatch('fetchProducts')

          //display proper success message
          this.errorProceed = this.$t('gadget_activated').replace('_GADGET_', this.product.name + ' '
            + this.$t('Level') + ' ' + this.product.level) + '.<br />';
          // appendFriend passed the Hive-name check above, so it is safe for v-html
          if (appendFriend && this.product.gift_pair === true) this.errorProceed += this.$t('gift_shared').replace('_FRIEND_', '@' + appendFriend);
        }
        //this.checkingFunds = false;
        //this.resultReturned = true;

      } catch (err) {
        // no answer (timeout, gateway page): say so instead of a spinner that just stops
        console.error(err);
        this.errorProceed = this.$t('error_performing_operation');
      }
      // keep the result panel (v-if buyAttempt) open: resetting buyAttempt here hid every
      // activation answer, success or refusal, the moment it arrived
      this.buyInProgress = false;
    },
    async deactivateGadget() {

      //clear error
      this.errorProceed = '';

      this.buyAttempt = true;
      this.buyInProgress = true;

      let cstm_params = {
        required_auths: [],
        required_posting_auths: [this.user.account.name],
        id: 'actifit',
        json: "{\"transaction\": \"deactivate-gadget\" , \"gadget\": \"" + this.product._id + "\"}"
      };
      let bcastRes;
      let op_name = 'custom_json';
      let operation = [
        [op_name, cstm_params]
      ];


      let res = await this.processTrxFunc(op_name, cstm_params);
      //console.log(res);
      if (res.success) {
        bcastRes = res.trx;
      } else {
        this.buyInProgress = false;
        this.errorProceed = this.$signingErrorText(res);
        return;
      }
      let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
      let url = new URL(process.env.actiAppUrl + 'deactivateGadget/'
        + this.user.account.name + '/'
        + this.product._id + '/'
        + bcastRes.ref_block_num + '/'
        + bcastRes.id + '/'
        + cur_bchain
      );

      if (this.$signsInBrowser()) {

        let op_json = JSON.stringify(operation)
        url = new URL(process.env.actiAppUrl + 'deactivateGadgetKeychain/'
          + this.user.account.name + '/'
          + this.product._id + '/'
          //+ bcastRes.ref_block_num + '/'
          + bcastRes.id + '/'
          + cur_bchain + '?operation=' + op_json);
      }


      //console.log(url);
      //connect with our service to process buy order
      try {
        let res = await fetch(url);
        let outcome = await res.json();
        if (this.$confirmFailed(outcome)) {
          this.errorProceed = this.$t('error_performing_operation');
          console.error(outcome);
        } else {
          //update product status
          this.checkProductBought();
          //notify parent to refresh products
          //this.$emit('refresh-prods');
          this.$store.dispatch('fetchProducts')

          //display proper success message
          this.errorProceed = this.$t('gadget_deactivated').replace('_GADGET_', this.product.name + ' '
            + this.$t('Level') + ' ' + this.product.level) + '.<br />';
        }
        //this.checkingFunds = false;
        //this.resultReturned = true;

      } catch (err) {
        console.error(err);
        this.errorProceed = this.$t('error_performing_operation');
      }
      // keep the result panel open (see activateGadget)
      this.buyInProgress = false;
    },
    updateProPic() {
      let pros_length = this.pros.length;
      for (let i = 0; i < pros_length; i++) {
        if (this.product.provider == this.pros[i].username) {
          this.product_prov_pic = this.pros[i].pic;
          break;
        }
      }
        if (this.product_prov_pic == '') {
          //still no pic, grab steemit default one
          this.profImgUrl = process.env.hiveImgUrl;
          let cur_bchain = (localStorage.getItem('cur_bchain') ? localStorage.getItem('cur_bchain') : 'HIVE');
          if (cur_bchain == 'STEEM') {
            this.profImgUrl = process.env.steemImgUrl;
          }
          this.product_prov_pic = this.profImgUrl + '/u/' + this.product.provider + '/avatar';
        }
      },
    },
    async mounted() {
      this.getPrice();
      this.updateProPic(); //fix sorting of countries and color options
      if (Array.isArray(this.product.colorOptions) && this.product.colorOptions.length > 0) {
        this.product.colorOptions.sort();
      }

      if (Array.isArray(this.product.countries) && this.product.countries.length > 0) {
        this.product.countries.sort();
      }

      //hive.config.set('rebranded_api', true)
      //hive.broadcast.updateOperations()
      hive.config.set('alternative_api_endpoints', process.env.altHiveNodes);
      hive.api.setOptions({ url: process.env.hiveApiNode });
    },

  }
</script>
<style>
.card-border {
  border: 1px solid #e3e6e9;
}

.card-border-real {
  border: 1px solid #e3e6e9;
}

.pro-img-cls {
  width: 100%;
}

.book-button {
  color: white !important;
}

.product-type {
  text-transform: capitalize;
  font-size: 1.1rem;
}

.pro-card-av {
  width: 76px;
  height: 76px;
  margin: 0;
  border: 1px solid #e2e5e8;
  border-radius: 14px !important;
  background-color: #f5f6f7;
  background-position: center;
  background-size: cover;
  box-shadow: 0 3px 10px rgba(20, 25, 30, 0.08);
}

.gaming-label {
  width: 45px;
  height: 45px;
  border: none;
}

.token-logo-sm {
  width: 20px;
  height: 20px;
}

.token-logo-md {
  width: 40px;
  height: 40px;
}

.color-box-afit {
  float: left;
  background-color: #d6001a;
  width: 16px;
  height: 16px;
  margin: 1px;
  border-radius: 4px;
}

.color-box-sports {
  float: left;
  background-color: #00f;
  width: 16px;
  height: 16px;
  margin: 1px;
  border-radius: 4px;
}

.color-box-steem {
  float: left;
  background-color: #029;
  width: 16px;
  height: 16px;
  margin: 1px;
  border-radius: 4px;
}

.color-box-rank {
  float: left;
  background-color: #092;
  width: 16px;
  height: 16px;
  margin: 1px;
  border-radius: 4px;
}

.avatar-2 {
  border-color: orange;
}

.avatar-3 {
  border-color: red;
}

.info-box {
  border: 1px white solid;
  color: white;
}

.info-box-red {
  background: red;
}

.info-box-orangered {
  background: orangered;
}

.info-box-green {
  background: #28a700;
}

.lb-item {
  height: 75px !important;
}

.lbox-container {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
  gap: 10px;
  height: auto !important;
  align-items: stretch;
}

.lbox-container .lb-item {
  width: 100% !important;
  height: 132px !important;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 4px 12px rgba(255, 17, 45, 0.08);
}

@media (max-width: 575px) {
  .lbox-container {
    grid-template-columns: 1fr;
  }
}

.product-lightbox {
  width: 100%;
}

/* ---------- product image gallery (real products) ---------- */
.product-gallery-section {
  width: min(100%, 460px);
  align-self: center;
}

.product-gallery-section .gallery-frame {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: 16px;
  overflow: hidden;
  background: #f7f7f7;
}

.product-gallery-section .gallery-main-image {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 16px;
}

.product-gallery-section .slider-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  border: none;
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 2;
}

.product-gallery-section .slider-btn:hover {
  background: rgba(0, 0, 0, 0.55);
}

.product-gallery-section .slider-btn.prev {
  left: 12px;
}

.product-gallery-section .slider-btn.next {
  right: 12px;
}

.product-gallery-section .image-indicators {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding: 10px 0 0;
}

.product-gallery-section .image-indicator {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #d8d8d8;
  cursor: pointer;
}

.product-gallery-section .image-indicator.active {
  background: #ff112d;
}

html.dark-mode .product-gallery-section .image-indicator {
  background: rgba(255, 255, 255, 0.22);
}

html.dark-mode .product-gallery-section .image-indicator.active {
  background: #ff324a;
  box-shadow: 0 0 12px rgba(255, 154, 167, 0.32);
}

.left-bar:after,
.right-bar:after {
  animation: blink 3s infinite;
  /*20 alternate;*/
}

@keyframes blink {
  0%,
  50%,
  100% {
    background-color: pink;
  }

  25%,
  75% {
    background-color: red;
  }
}
</style>
<style lang="scss">
$background: lightcoral;
$easing: cubic-bezier(.25, 1.7, .35, .8);
$duration: 0.5s;

.arrow-icon {
  height: 2.8em;
  width: 2.8em;
  display: block;
  padding: 0.5em;
  margin: 1em auto;
  position: relative;
  cursor: pointer;
  border-radius: 4px;
}

.left-bar {
  position: absolute;
  background-color: transparent;
  top: 0;
  left: 0;
  width: 40px;
  height: 10px;
  display: block;
  transform: rotate(35deg);
  float: right;
  border-radius: 2px;

  &:after {
    content: "";
    background-color: $background;
    width: 40px;
    height: 10px;
    display: block;
    float: right;
    border-radius: 6px 10px 10px 6px;
    transition: all $duration $easing;
    z-index: -1;
  }
}

.right-bar {
  position: absolute;
  background-color: transparent;
  top: 0px;
  left: 26px;
  width: 40px;
  height: 10px;
  display: block;
  transform: rotate(-35deg);
  float: right;
  border-radius: 2px;

  &:after {
    content: "";
    background-color: $background;
    width: 40px;
    height: 10px;
    display: block;
    float: right;
    border-radius: 10px 6px 6px 10px;
    transition: all $duration $easing;
    z-index: -1;
  }
}

.open {
  .left-bar:after {
    transform-origin: center center;
    transform: rotate(-70deg);
  }

  .right-bar:after {
    transform-origin: center center;
    transform: rotate(70deg);
  }

}

</style>
