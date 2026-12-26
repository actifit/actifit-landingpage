<template>
  <div class="modal fade" id="cartModal" tabindex="-1" ref="cartModal">
    <div class="modal-dialog" role="document">
      <div class="modal-content border border-danger" >
        <div class="modal-header">
          <h5 class="modal-title">{{ $t('Checkout_title') }}</h5>
          <button type="button" class="close" id="closeCartMod" ref="closeCartMod" data-dismiss="modal" aria-label="Close">
            <span aria-hidden="true">&times;</span>
          </button>
        </div>
        <div class="modal-body text-center m-3" v-if="cartEntries.length > 0">
		  <div v-for="(product, index) in cartEntries" :key="index" style="text-align: left;">
			<div class="row m-0 pb-1">
				<div :class="'avatar-'+product.level" class="avatar pro-card-small avatar-small " :style="'background-image: url(' + gadgetIcon(product) + ');'"></div>
				<h5 class="col ml-3">{{product.name}} - Level {{product.level}}</h5>
				<div class="ml-2"><button type="button" class="close text-brand" aria-label="Remove" @click.prevent="removeProduct(product)">
					<i class="fas fa-minus-square"></i>
				</button></div>
			</div>
		  </div>
			
			<div v-if="!purchaseSuccess">
				<a class="btn btn-success btn-lg w-50 book-button" @click.prevent="buyNow()" style="float:left; border: 1px white solid;">{{ $t('Buy_now') }} <br/> {{numberFormat(this.product_price_afit, 2)}} {{this.item_currency}}<img class="token-logo-sm " src="/img/actifit_logo.png" alt=""></a>
				<a class="btn btn-success btn-lg w-50 book-button" @click.prevent="buyNowHive()" style="border: 1px white solid;">{{ $t('Buy_now') }} <br/> {{numberFormat(this.product_price_afit * this.afitPrice.afitHiveLastPrice, 3)}} {{this.hive_currency}}<img class="token-logo-sm " src="/img/HIVE.png" alt=""></a>
			  
				<div class="row m-0" v-if="buyHiveExpand && !isKeychainActive && !isHiveauthActive" >
				  <label for="active-key" class="p-2 col-sm-3">{{ $t('Active_Key') }} *</label>
				  <input type="password" id="active-key" name="active-key" ref="active-key" class="form-control-lg col-sm-8 p-2" v-model="userActvKey">
				</div>
				<div class="text-center" v-if="buyHiveExpand">
				  <button v-on:click="proceedBuyNowHive()" v-if="this.userTokens >= this.minAfitBuyTicket" :disabled="paymentInFlight" class="btn btn-brand btn-lg border">{{ $t('Proceed') }}</button>
				  <button data-toggle="modal" v-else :data-target="'#buyOptionsModalCart'" class="btn btn-brand btn-lg border">{{ $t('Proceed') }}</button>
				</div>
			</div>
			<div v-else>
				<div v-if="prodHasFriendBenefic() || cartHasGiftPair()" class="row m-0 p-1">
					<span class="m-2"><b>{{ cartHasGiftPair() ? $t('Gift_friend') : $t('Benef_friend') }}: </b></span>
					<input type="text" name="friend" id="friend" ref="friend" class="form-control p-2 w-50" >
				</div>
				<a class="btn btn-danger btn-lg book-button p-1" @click.prevent="activateGadget()">
					<span>{{ $t('activate_all_gadgets') }}</span>&nbsp;
					<i class="fas fa-check text-success"></i>
				</a>
			</div>
			
			<div class="pb-md-2 text-center" v-if="buyAttempt">			  
              <div v-if="buyInProgress && errorProceed==''">
				<i class="fas fa-spin fa-spinner"></i>
			  </div>
			  <div v-if="errorProceed!=''">
                <span class="text-brand" v-html="this.errorProceed"></span>
              </div>
			  <div v-if="blockedItems.length > 0" class="pt-2">
				<button type="button" class="btn btn-brand border" @click.prevent="removeBlocked()">{{ $t('cart_remove_blocked') }}</button>
			  </div>
			  <div v-if="!user">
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

        </div>

		<div class="modal-body text-center m-3" v-else>
			{{ $t('Cart_empty') }}
		</div>
      </div>
	  
	  
    </div>
	
	
	  <BuyOptionsModal id="buyOptionsModalCart" ref="buyOptionsModalCart" containerID="#buyOptionsModalCart" :modalTitle="$t('Buy_product')" :modalText="$t('buy_now_modal_desc').replace('_AMNT_', minAfitBuyTicket)" @proceed-purchase="proceedBuyNowHive"/>
	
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

<script>
  import LoginModal from '~/components/LoginModal'
  import { mapGetters } from 'vuex'
  import steem from 'steem'
  
  import hive from '@hiveio/hive-js'
  
  import BuyOptionsModal from '~/components/BuyOptionsModal'
  import { gadgetBuyErrorText, refusedProductId, cartAfterPartialDelivery, gadgetCheckText, fetchBuyCheck, gadgetActivateErrorText, cleanFriendName } from '~/utils/gadgetErrors'
  import escapeHtml from '~/utils/escapeHtml'
  import gadgetImageUrl from '~/utils/gadgetImage'

  // The order as clicked, so what is checked is what is signed and confirmed; null when
  // there is nothing to buy. Plain functions (vm = the component), testable on a plain object.
  const cartOrder = (vm) => {
    if (!vm.user || vm.cartEntries.length === 0) return null
    return {
      entries: vm.cartEntries.slice(),
      ids: vm.cartEntries.map((e) => e._id).join('-'),
      total: vm.product_price_afit,
      account: vm.user.account.name
    }
  }
  // after the check: false (with the reason shown) when the user, the cart or its total changed
  const orderUnchanged = (vm, order) => {
    if (!vm.user) {
      vm.errorProceed = vm.$t('need_login_signup_notice_vote')
      return false
    }
    if (vm.user.account.name !== order.account || vm.product_price_afit !== order.total ||
      vm.cartEntries.map((e) => e._id).join('-') !== order.ids) {
      vm.errorProceed = vm.$t('cart_changed_try_again')
      return false
    }
    return true
  }

  export default {
     props: ['afitPrice'],
	data () {
      return {
		showModal: false,
        loading: false,
		sbd_price: 1,
		steem_price: 1,
		hbd_price: 1,
		hive_price: 1,
		cur_bchain: 'HIVE',
		target_bchain: 'HIVE',
		item_currency: 'AFIT',
		hive_currency: 'HIVE',
		buyHiveExpand: false,
		errorProceed: '',
		buyInProgress: false,
		// A HIVE payment is being signed or confirmed: blocks a second transfer.
		paymentInFlight: false,
		// one lock from a Buy click to its final answer, shared by the AFIT and HIVE buys
		checkingBuy: false,
		// the last purchase-rule check's refused items: [{id, text, removable}]
		refusals: [],
		buyAttempt: false,
		userActvKey: '',
		minAfitBuyTicket: process.env.minAfitBuyEarnTicket,
		//purchaseSuccess: false,
      }
    },
	watch: {
	  bchain: function(newBchain) {
		console.log('change in chain - voter modal');
		this.cur_bchain = newBchain;
		this.target_bchain = newBchain;
		this.$store.dispatch('steemconnect/refreshUser');
		//this.reload += 1;
	  },
	},
	components: {
		BuyOptionsModal,
		LoginModal,
	},
    computed: {
	  ...mapGetters('steemconnect', ['user']),
	  ...mapGetters('steemconnect', ['stdLogin']),
      ...mapGetters(['cartEntries']),
	  ...mapGetters(['userTokens']),
	  ...mapGetters(['bchain']),
	  ...mapGetters(['purchaseSuccess']),
	  // refused items that are still in the cart and can be taken out of it
	  blockedItems () {
		const inCart = new Set(this.cartEntries.map((e) => String(e._id)))
		return this.refusals.filter((r) => r.removable && inCart.has(r.id)).map((r) => r.id)
	  },
	  product_price_afit() {
		//update total cart price
		let total_price = 0;
		for (let i=0;i<this.cartEntries.length;i++){
			total_price += this.getProductPrice(this.cartEntries[i]);
		}
		return total_price;
	  },
	  isKeychainActive (){
		return (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain)
	  },
	  isHiveauthActive (){
		return (localStorage.getItem('acti_login_method') == 'hiveauth')
	  },
	  adjustHiveClass () {
		if (this.target_bchain != 'HIVE'){
			return 'option-opaque';
		}
		return '';
	  },
	  adjustSteemClass () {
		if (this.target_bchain != 'STEEM'){
			return 'option-opaque';
		}
		return '';
	  },
	  adjustBothClass () {
		if (this.target_bchain != 'BOTH'){
			return 'option-opaque';
		}
		return '';
	  },
    },
	beforeUpdate() {
	  //VP data needing constant refresh upon open/close of new upvote modal
	  
	},
    methods: {
      // Each gadget of the order against /productBuyCheck (sale window, stock, requirements, the
      // per-person limit), and the copies of one gadget against its max_per_user, before anything
      // is signed or paid: the buy routes refuse the whole order for one refused item. Lists every
      // refused item, in cart order, with our own text (errorProceed is v-html, so names are
      // escaped) and keeps them in refusals, so the cart can take them out. strict (HIVE: the
      // transfer is sent before the buy call, so a refused order needs a refund): a check that
      // cannot run refuses too. An AFIT buy then goes on: the server checks again before taking AFIT.
      async cartBuyCheck (strict, entries = this.cartEntries) {
        const account = this.user.account.name
        const lines = new Map()
        for (const entry of entries) {
          const id = String(entry._id)
          const line = lines.get(id) || { product: entry, qty: 0 }
          line.qty += 1
          lines.set(id, line)
        }
        const list = Array.from(lines.values()).filter((line) => line.product.type === 'ingame')
        // the verdict for one gadget, or null when the check could not run
        const verdictOf = async ({ product, qty }) => {
          if (Number(product.max_per_user) > 0 && qty > Number(product.max_per_user)) return { ok: false, reason: 'max_per_user' }
          try {
            return await fetchBuyCheck(process.env.actiAppUrl, account, product._id)
          } catch (err) {
            console.log('productBuyCheck failed', err)
            return null
          }
        }
        // at most 4 lookups at a time (each gives up after 8s)
        const verdicts = []
        let next = 0
        const worker = async () => {
          while (next < list.length) {
            const i = next++
            verdicts[i] = await verdictOf(list[i])
          }
        }
        await Promise.all(Array.from({ length: Math.min(4, list.length) }, worker))
        const refusals = []
        list.forEach(({ product }, i) => {
          const id = String(product._id)
          const name = escapeHtml(product.name) + ': '
          const verdict = verdicts[i]
          if (verdict === null) {
            if (strict) refusals.push({ id, text: name + this.$t('gadget_buy_check_failed'), removable: false })
          } else if (verdict.ok === false) {
            const removable = refusedProductId(Object.assign({}, verdict, { product_id: id })) !== null
            refusals.push({ id, text: name + gadgetCheckText(verdict, (key) => this.$t(key)), removable })
          }
        })
        this.refusals = refusals
        if (refusals.length > 0) this.errorProceed = refusals.map((r) => r.text).join('<br/>')
        return refusals.length === 0
      },
      // take every refused item out of the cart, so the rest can be bought
      removeBlocked () {
        for (const id of this.blockedItems) this.$store.commit('removeCartEntry', { _id: id })
        this.refusals = []
        this.errorProceed = ''
      },
      gadgetIcon (product) {
        return gadgetImageUrl(product.image, (this.$config || {}).appVersion)
      },
	  	  /**
       * Formats numbers with commas and dots.
       *
       * @param number
	   * @param precision
       * @returns {string}
       */
      numberFormat (number, precision) {
        return new Intl.NumberFormat('en-EN', { maximumFractionDigits : precision}).format(number)
      },
	  showModalFunc() {
        this.$nextTick(() => {
          this.showModal = true;
          if ($ && typeof $.fn.modal === 'function') {
            $('#loginModal').modal('show');
          }
        });
      },
	  getProductPrice (product){
		if (product && product.price) {
			let price_options = product.price;
			let price_options_count = price_options.length;
			let item_price = 0;
			for (let i=0; i < price_options_count; i++){
				let entry = price_options[i];
				item_price = parseFloat(entry.price);
			}
			return item_price;
		}
		return 0;
	  },
	  removeProduct (product){
		this.$store.commit('removeCartEntry', product)
		// a refused item taken out by hand: its line leaves the message too
		const id = String(product._id)
		if (this.refusals.some((r) => r.id === id)) {
			this.refusals = this.refusals.filter((r) => r.id !== id)
			this.errorProceed = this.refusals.map((r) => r.text).join('<br/>')
		}
	  },
	  //store SBD price
	  setSBDPrice (_sbdPrice){
		this.sbd_price = parseFloat(_sbdPrice).toFixed(3);
	  },
	  //store Steem price
	  setSteemPrice (_steemPrice){
		this.steem_price = parseFloat(_steemPrice).toFixed(3);
	  },
	  
	  //store HBD price
	  setHBDPrice (_hbdPrice){
		this.hbd_price = parseFloat(_hbdPrice).toFixed(3);
	  },
	  //store Hive price
	  setHivePrice (_hivePrice){
		this.hive_price = parseFloat(_hivePrice).toFixed(3);
	  },
	  
	  async processTrxFunc(op_name, cstm_params, forceActive){
		if (!localStorage.getItem('std_login')){
			let res = await this.$steemconnect.broadcast([[op_name, cstm_params]]);
			//console.log(res);
			if (res.result.ref_block_num) {
				//console.log('success');
				return {success: true, trx: res.result};
			}else{
				//console.log(err);
				return {success: false, trx: null};
			}
		}else if (localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain){	
			return new Promise((resolve) => {
				window.hive_keychain.requestBroadcast(
					this.user.account.name, 
					[[op_name, cstm_params]], 
					forceActive?'Active':'Posting', async (response) => {

						if (response.success){
							//await this.verifyTrx(response.result, operation);
							resolve({success: response.success, trx:{id: response.result.id}})
						}else{
							// `reject` is not in scope here: resolve, or the caller waits forever.
							resolve({success: false, trx: null, error: response.message || response.error});
						}
						
					}
				);
			});
		}else if (localStorage.getItem('acti_login_method') == 'hiveauth'){	
			return new Promise((resolve) => {
				const auth = {
				  username: this.user.account.name,
				  token: localStorage.getItem('hiveauth_has_token'),//should be changed in V1 (current V0.8)
				  expire: localStorage.getItem('expires'),
				  key: localStorage.getItem('key')
				}
				this.$HAS.broadcast(auth, forceActive?'active':'posting', [[op_name, cstm_params]], (evt)=> {
					console.log(evt)    // process sign_wait message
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
					if (response.cmd && response.cmd === 'sign_ack'){
						resolve({success: true, trx:{id: response.data}})
					}else if (response.cmd && response.cmd === 'sign_nack'){
						resolve({success: false})
					}
				} ) // transaction approved and successfully broadcasted
				.catch(err => {
					this.$notify({
					  group: 'warn',
					  clean: true
					})
					console.log(err);
					resolve({success: false})
				} )
			});
			
		}else{
			let operation = [ 
			   [op_name, cstm_params]
			];
			console.log(operation);

			//grab token
			let accToken = localStorage.getItem('access_token')
			
			let op_json = JSON.stringify(operation)
			
			
			let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
			//let cur_bchain = 'STEEM';
			
			// Signed IN THE BROWSER with the user's own key - /performTrx is gone.
			// Same response shape as before, so the handling below is unchanged.
			let outcome = await this.$broadcastWithKey(operation, { active: !!forceActive, bchain: cur_bchain });
			//console.log(outcome);
			if (outcome.error){
				console.log(outcome.error);
				
				//if this is authority error, means needs to be logged out
				//example "missing required posting authority:Missing Posting Authority"
				let err_msg = outcome.trx.tx.error;
				if (err_msg.includes('missing') && err_msg.includes('authority')){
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
				return {success: false, trx: null};
				//this.$router.push('/login');
			}else{
				return {success: true, trx: outcome.trx.tx};
			}
		}
	  },
	  // only gift_pair gadgets (Frosty Friend) in the cart: a bought copy is shared with the friend
	  // named here. Mixed with other gadgets, the server would make the friend their beneficiary too.
	  cartHasGiftPair(){
		return this.cartEntries.length > 0 && this.cartEntries.every((p) => p && p.gift_pair === true);
	  },
	  prodHasFriendBenefic(){
		for (let i=0;i<this.cartEntries.length;i++){
			let product = this.cartEntries[i];
			//if at least one product supports beneficiary, return true
			if (Array.isArray(product.benefits.boosts) && product.benefits.boosts.length>0){
				let maxCount = product.benefits.boosts.length;
				for (let i=0;i<maxCount;i++){
					if (product.benefits.boosts[i].boost_beneficiary == 'friend'){
						return true;
					}
				}
			}
		}
		return false;
	  },
	  async activateGadget() {
		
		//clear error
		this.errorProceed = '';
		
		this.buyAttempt = true;
		this.buyInProgress = true;
		let appendFriend = null;
		//need to make sure we have a target friend set in special boost types; for a gift_pair
		//gadget it is optional here (a received copy switches on alone; the server says if one is needed)
		const raw = this.$refs["friend"] ? String(this.$refs["friend"].value).trim() : '';
		const typed = cleanFriendName(raw);
		if (this.prodHasFriendBenefic() || raw){
			if (raw == ''){
			  this.errorProceed = this.$t('Provide_friend_name_receive_boost');
			  this.buyInProgress = false;
			  return;
			}
			if (typed == this.user.account.name){
			  this.errorProceed = this.$t('Cannot_use_same_account');
			  this.buyInProgress = false;
			  return;
			}
			if (!typed){
			  this.errorProceed = this.$t('gift_friend_invalid');
			  this.buyInProgress = false;
			  return;
			}
			appendFriend = typed;
		}
		
		//construct product list param
		let prod_list_str = '';
		for (let i=0;i<this.cartEntries.length;i++){
			prod_list_str+=this.cartEntries[i]._id;
			if (i<this.cartEntries.length-1){
				prod_list_str+='-';
			}
		}
		
		let cstm_params = {
			required_auths: [],
			required_posting_auths: [this.user.account.name],
			id: 'actifit',
			json: "{\"transaction\": \"activate-gadget\" , \"gadget\": \""+prod_list_str+"\"}"
		};
		if (appendFriend){
			cstm_params['json'] = "{\"transaction\": \"activate-gadget\" , \"gadget\": \""+prod_list_str+"\", \"benefic\": \""+appendFriend+"\"}";
		}
		let bcastRes;
		let op_name = 'custom_json';
		let operation = [ 
		   [op_name, cstm_params]
		];
		
		let res = await this.processTrxFunc(op_name, cstm_params);
		//console.log(res);
		if (res.success){
			bcastRes = res.trx;
		}else{
			this.buyInProgress = false;
			this.errorProceed = this.$signingErrorText(res);
			return;
		}
		let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
		let url_string = process.env.actiAppUrl + 'activateMultiGadget/'
							+ this.user.account.name + '/'
							+ prod_list_str + '/'
							+ bcastRes.ref_block_num + '/'
							+ bcastRes.id + '/'
							+ cur_bchain;
		//console.log('prodHasFriendBenefic');
		if (appendFriend){
			//console.log(this.$refs["friend"].value);
			url_string += '/' + appendFriend;
		}
		
		// Every browser-signed transaction (Keychain, HiveAuth, typed key) is confirmed
		// by the route that verifies it ON CHAIN.
		if (this.$signsInBrowser()){
			
			let op_json = JSON.stringify(operation)
			url_string = new URL( process.env.actiAppUrl + 'activateMultiGadgetKeychain/'
							+ this.user.account.name + '/'
							+ prod_list_str + '/'
							//+ bcastRes.ref_block_num + '/'
							+ bcastRes.id + '/'
							+ cur_bchain + '/'
							+ (appendFriend? (appendFriend):'')
							+ '?operation='+op_json);
		}

		
		let	url = new URL( url_string );
		
		//console.log(url);
		//connect with our service to process buy order
		try{
			let res = await fetch(url);
			let outcome = await res.json();
			if (this.$confirmFailed(outcome)){
				this.errorProceed = gadgetActivateErrorText(outcome, (k) => this.$t(k));
				console.error(outcome);
			}else{
				//update product status
				//this.checkProductBought();
				//notify parent to refresh products

				//this.$store.dispatch('fetchProducts')

				this.$store.dispatch('fetchProducts');

				this.$emit('refresh-tickets-multi');
				
				//display proper success message
				this.errorProceed = this.$t('all_gadgets_activated');
				
				this.$notify({
				  group: 'success',
				  text: this.$t('all_gadgets_activated'),
				  position: 'top center'
				})
				
				//clear cart
				this.$store.commit('clearCart');
				
				//reset purchase status
				//this.purchaseSuccess = false;
				
				this.$store.commit('setPurchaseSuccess', false);
				
				//close modal
				this.$refs['closeCartMod'].click();
			}
			//this.checkingFunds = false;
			//this.resultReturned = true;
		
		}catch(err){
			// no answer (timeout, gateway page): say so instead of a spinner that just stops
			console.error(err);
			this.errorProceed = this.$t('error_performing_operation');
		}
		// keep the result panel (v-if buyAttempt) open, or the answer is hidden as it arrives
		this.buyInProgress = false;
	  },
	  
	  async buyNow() {
		if (this.checkingBuy) return;
		this.checkingBuy = true;
		try { await this.afitBuy(); } finally { this.checkingBuy = false; this.buyInProgress = false; }
	  },
	  async afitBuy() {
		this.buyAttempt = true;
		this.buyInProgress = true;
		this.errorProceed = '';
		this.refusals = [];
		
		//making sure user is logged in 
		if (!this.user){
		  this.errorProceed = this.$t('need_login_signup_notice_vote');
		  return;
		}
		const order = cartOrder(this);
		if (!order) return;
		// the server's purchase rules, before anything is signed (one refused item refuses the
		// order), and before the balance: a refused item is not a reason to buy AFIT
		if (!(await this.cartBuyCheck(false, order.entries)) || !orderUnchanged(this, order)) return;
		
		//check if this is a game gadget and if reqts have been met
		/*if (this.product.type == 'ingame'){
			if (!this.allReqtsFilled){
			  this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
			  return;
			}
			
			if (this.product.count < 1){
			  this.errorProceed = this.$t('cannot_buy_none_available');
			  return;
			}
		}*/
		//first check if user has enough AFIT
		if (this.userTokens < order.total){
			this.errorProceed = this.$t('Not_enough_balance_to_buy') + this.$t('Buy_afit_here') ;
			//console.log(this.errorProceed );
			return;
		}
		//show user confirm for purchasing product/service
		
		/*let user_prmpt =  this.$t('purchase_confirm_part1') + this.product.name + ' ' + this.product.type + '.\n' 
					+ this.$t('purchase_confirm_part2') + this.numberFormat(this.item_price, 2) + ' ' + this.item_currency + '.\n' 
					+ this.$t('Proceed') + '?';
		if (this.product.type == 'ingame'){
			user_prmpt =  this.$t('purchase_confirm_part1') + this.product.name + ' Level ' + this.product.level + ' ' + this.product.type + ' virtual gadget' + '.\n' 
					+ this.$t('purchase_confirm_part2') + this.numberFormat(this.item_price, 2) + ' ' + this.item_currency + '.\n' 
					+ this.$t('Proceed') + '?';
		}
		let decis = confirm(user_prmpt);
		if (!decis){
			this.buyInProgress = false;
			return;
		}*/
		
		//construct product list param
		let prod_list_str = order.ids;
		
		//broadcast trx to blockchain
		/*let cstm_params = {
			required_auths: [],
			required_posting_auths: [this.user.account.name],
			id: 'actifit',
			json: "{ \"buy_product\": \""+prod_list_str+"\"}"
		  };*/
		
		//if (this.product.type == 'ingame'){
			//different tx
		let cstm_params = {
				required_auths: [],
				required_posting_auths: [order.account],
				id: 'actifit',
				json: "{\"transaction\": \"buy-gadget\" , \"gadget\": \""+prod_list_str+"\"}"
			  };
		//}
		let bcastRes;
		let op_name = 'custom_json';
		let operation = [ 
		   [op_name, cstm_params]
		];
		
		let res = await this.processTrxFunc(op_name, cstm_params);
		//console.log(res);
		if (res.success){
			bcastRes = res.trx;
		}else{
			this.buyInProgress = false;
			this.errorProceed = this.$signingErrorText(res);
			return;
		}
		
		let cur_bchain = (localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
		
		
		let url = new URL( process.env.actiAppUrl + 'buyMultiGadget/'
						+ order.account + '/'
						+ prod_list_str + '/'
						+ bcastRes.ref_block_num + '/'
						+ bcastRes.id + '/'
						+ cur_bchain);
						
		// Every browser-signed transaction (Keychain, HiveAuth, typed key) is confirmed
		// by the route that verifies it ON CHAIN.
		if (this.$signsInBrowser()){
			
			let op_json = JSON.stringify(operation)
			url = new URL( process.env.actiAppUrl + 'buyMultiGadgetKeychain/'
							+ order.account + '/'
							+ prod_list_str + '/'
							//+ bcastRes.ref_block_num + '/'
							+ bcastRes.id + '/'
							+ cur_bchain + '?operation='+op_json);
		}				
	
		//console.log(url);
		//connect with our service to process buy order
		try{
			let res = await fetch(url);
			let outcome = await res.json();
			if (this.$confirmFailed(outcome)){
				this.errorProceed = gadgetBuyErrorText(outcome, (k) => this.$t(k), (o) => this.$gateMessage(o), order.entries);
				console.error(outcome);
				const refused = refusedProductId(outcome);
				if (refused) this.refusals = [{ id: refused, text: this.errorProceed, removable: true }];
				if (Array.isArray(outcome && outcome.delivered) && outcome.delivered.length > 0){
					//the delivered items are paid for: take them out of the cart, or a retry would
					//buy (and charge) them again
					this.$store.commit('setCartEntries', cartAfterPartialDelivery(this.cartEntries, outcome.delivered));
					this.$store.dispatch('fetchUserTokens').catch(() => {});
					this.$store.dispatch('fetchProducts').catch(() => {});
					this.$store.dispatch('fetchUserGadgetStats').catch(() => {});
					this.$emit('refresh-tickets-multi');
				}
			}else{
				//update user token count
				this.$store.dispatch('fetchUserTokens')
				
				this.$store.dispatch('fetchProducts');
				
				//display proper success message
				this.errorProceed = this.$t('purchase_success_ingame_multi');
				
				this.$emit('refresh-tickets-multi');
					
				this.$notify({
				  group: 'success',
				  text: this.$t('purchase_success_ingame_multi'),
				  position: 'top center'
				})
				console.log('purchaseSuccess');
				//this.purchaseSuccess = true;
				this.$store.commit('setPurchaseSuccess', true);
				//console.log(this.purchaseSuccess);
				//}
			}
			//this.checkingFunds = false;
			//this.resultReturned = true;
		
		}catch(err){
			console.error(err);
			//e.g. a reply that is not JSON: say something rather than nothing
			this.errorProceed = this.$t('error_performing_operation');
			//this.checkingFunds = false;
		}
		this.buyInProgress = false;
	  },
	  async buyNowHive () {
		// Keychain session with no Keychain: say so, rather than ask for a typed active key
		if (this.$keychainMissing && this.$keychainMissing()) return;
		//check if this is a game gadget and if reqts have been met
		this.buyAttempt = true;
		//this.buyInProgress = true;
		this.errorProceed = '';
		this.refusals = [];
		
		/*if (this.product.type == 'ingame'){
			if (!this.allReqtsFilled){
			  this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
			  return;
			}
			
			if (this.product.count < 1){
			  this.errorProceed = this.$t('cannot_buy_none_available');
			  return;
			}
		}*/
		this.buyHiveExpand = !this.buyHiveExpand;
	  },
	  async proceedBuyNowHive (){
		// Keychain session with no Keychain: say so, rather than ask for a typed active key
		if (this.$keychainMissing && this.$keychainMissing()) return;
		// one lock with the AFIT buy, from here to the final answer
		if (this.paymentInFlight || this.checkingBuy) return;
		this.checkingBuy = true;
		try{
			this.buyAttempt = true;
			this.buyInProgress = true;
			this.errorProceed = '';
			this.refusals = [];
			console.log('proceedBuyNowHive');
			//making sure user is logged in 
			if (!this.user){
			  this.errorProceed = this.$t('need_login_signup_notice_vote');
			  return;
			}
			
			//check if this is a game gadget and if reqts have been met
			/*if (this.product.type == 'ingame'){
				if (!this.allReqtsFilled){
				  this.errorProceed = this.$t('cannot_buy_reqts_not_filled');
				  return;
				}
				
				if (this.product.count < 1){
				  this.errorProceed = this.$t('cannot_buy_none_available');
				  return;
				}
			}*/
			//check if active key was provided 
			//console.log(this.$refs);
			if (!this.isKeychainActive && !this.isHiveauthActive && this.userActvKey == ''){
			  this.errorProceed = this.$t('all_fields_required');
			  return;
			}
			const order = cartOrder(this);
			if (!order) { this.buyInProgress = false; return; }
			// the server's purchase rules, before any HIVE is sent (a refused order needs a refund)
			if (!(await this.cartBuyCheck(true, order.entries)) || !orderUnchanged(this, order)) { this.buyInProgress = false; return; }
			
			//proceed with payment
			//let chainLnk = await this.setProperNode ();
			//transferToVesting(wif, from, to, amount)
			let payAmount = parseFloat(order.total * this.afitPrice.afitHiveLastPrice).toFixed(3);
			let memo = 'buy-gadget:' + order.ids;
			console.log(memo);
			let attempt = 1;
			/*let res = await hive.broadcast.transferAsync(this.userActvKey, this.user.account.name, process.env.actifitMarketBuy, payAmount + ' ' + 'HIVE', memo).then(
				res => this.confirmCompletion('transfer', payAmount, res, attempt)).catch(err=> this.errorCompletion(err));
			*/
			//proceed with payment
			//let chainLnk = await this.setProperNode ();
			//transferToVesting(wif, from, to, amount)
			//console.log('prior to call');
			
			let accToken = localStorage.getItem('access_token')
			
			let cstm_params = {
			  "from": order.account,
			  "to": process.env.actifitMarketBuy,
			  "amount": payAmount + ' ' + 'HIVE',
			  "memo": memo
			};
			
			//let res = await this.processTrxFunc('transfer', cstm_params, this.cur_bchain);
			let op_name = 'transfer';
			let operation = [ 
			   ['transfer', cstm_params]
			];
			// The exact operation, for actifit-bot to match against the transaction on chain.
			let op_json = JSON.stringify(operation);
			this.paymentInFlight = true;
			
			
			if ((localStorage.getItem('acti_login_method') == 'keychain' && window.hive_keychain)||
				(localStorage.getItem('acti_login_method') == 'hiveauth')){
				
				let bcastRes;
				let res = await this.processTrxFunc(op_name, cstm_params, true);//last param to use Active key instead of Posting
				console.log(res);
				if (res.success){
					bcastRes = res.trx;
					await this.confirmCompletion('transfer', payAmount, bcastRes, attempt, op_json, order);
				}else{
					this.errorCompletion(res);
				}
			}else{
				
				// Signed IN THE BROWSER with the user's own key - /performTrx is gone.
				// Same response shape as before, so the handling below is unchanged.
				// The payment is in HIVE, so it is signed on Hive whatever chain is selected.
				let outcome = await this.$broadcastWithKey(operation, { active: true, bchain: 'HIVE', wif: this.userActvKey });
				
				console.log(outcome);
				if (outcome.success && outcome.trx){
					// op_json routes confirmation to the ON-CHAIN verified route. Without it this
					// went to buyMultiGadgetHive, which cannot verify a browser-signed transaction:
					// the HIVE was sent, the purchase refused - and the reply was shown as success.
					await this.confirmCompletion('transfer', payAmount, outcome.trx.tx, attempt, op_json, order);
				}else{
					this.errorCompletion(outcome);
				}
			}
		}catch(excp){
			console.log(excp);
			this.buyInProgress = false;
		}finally{
			this.checkingBuy = false;
			// Only once a payment was attempted: a failed validation keeps what was typed.
			if (this.paymentInFlight){
				this.paymentInFlight = false;
				// The typed active key was for this one payment only.
				this.userActvKey = '';
			}
		}
	  },
	  async errorCompletion(res){
		this.errorProceed = this.$signingErrorText(res);
		//this.buyAttempt = false;
		this.buyInProgress = false;
	  },
	  // order: the cartOrder() that was paid for (the live cart may have changed since)
	  async confirmCompletion (type, amount, res, attempt, op_json, order){
		if (res.ref_block_num || res.id){
			//console.log (res);
			
			
			//only support HIVE
			let cur_bchain = 'HIVE';//(localStorage.getItem('cur_bchain')?localStorage.getItem('cur_bchain'):'HIVE');
			let url = '';//new URL(process.env.actiAppUrl + 'processBuyOrderHive/?user='+this.user.account.name+'&product_id='+this.product._id);
			let memo = order.ids;
			
			let tgtNode = process.env.actiAppUrl;
			//if (this.product.type == 'ingame'){
			if (attempt != 1){
				tgtNode = process.env.actiAppBackUrl;
			}
			
			url = new URL( tgtNode + 'buyMultiGadgetHive/'
							+ order.account + '/'
							+ memo + '/'
							+ res.ref_block_num + '/'
							+ res.id + '/'
							+ cur_bchain);
							
			// Every browser-signed payment passes op_json and is verified ON CHAIN.
			if (op_json){
				url = new URL( tgtNode + 'buyMultiGadgetHiveKeychain/'
							+ order.account + '/'
							+ memo + '/'
							//+ res.ref_block_num + '/'
							+ res.id + '/'
							+ cur_bchain + '?operation='+op_json);
			}

			//}
			//console.log(url);
			//connect with our service to process buy order
			try{
				let reslt = await fetch(url);
				let outcome = await reslt.json();
				// {status:'error'} is the answer when on-chain verification fails; checking only
				// outcome.error showed it as a successful purchase.
				if (this.$confirmFailed(outcome)){
					if (attempt == 1){
						//try again with another API node
						console.log('>>>>try again');
						return await this.confirmCompletion(type, amount, res, attempt + 1, op_json, order);
					}else{
						console.error(outcome);
						this.errorProceed = this.$notifyPaymentNotConfirmed(res.id);
						// the payment left: a second Proceed would pay again
						this.buyHiveExpand = false;
					}
				}else{
										
					//display proper success message
					this.errorProceed = this.$t('purchase_success_ingame_multi');
										
					this.$store.dispatch('fetchProducts');

					this.$emit('refresh-tickets-multi');
					
					this.$notify({
					  group: 'success',
					  text: this.$t('purchase_success_ingame_multi'),
					  position: 'top center'
					})
					
					console.log('purchaseSuccess');
					//this.purchaseSuccess = true;
					this.$store.commit('setPurchaseSuccess', true);
					//console.log(this.purchaseSuccess);
				
				}
				//this.checkingFunds = false;
				//this.resultReturned = true;
			
			}catch(err){
				console.error(err);
				if (attempt == 1){
					//try again with another API node
					console.log('>>>>try again');
					return await this.confirmCompletion(type, amount, res, attempt + 1, op_json, order);
				}else{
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
			
		}else{
			this.errorProceed = this.$signingErrorText(res);
		}
		this.buyAttempt = false;
		this.buyInProgress = false;
	  },
	  
	  
    },
	async mounted () {	  
		  
	  //hive.config.set('rebranded_api', true)
	  //hive.broadcast.updateOperations()
	  hive.config.set('alternative_api_endpoints', process.env.altHiveNodes);
	  
	  hive.api.setOptions({ url: process.env.hiveApiNode });
	}
  }
</script>
<style>
.avatar-small{
	border-width: 3px!important;
}
.pro-card-small{
	width: 45px;
    height: 45px;
}
</style>
