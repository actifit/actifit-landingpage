import Vue from 'vue'
import steem from 'steem'

import hive from '@hiveio/hive-js'

import blurt from '@blurtfoundation/blurtjs'
import { fetchJsonShared } from '~/utils/sharedFetch'
import { isOfficialChallenge } from '~/utils/arenaCatalog'
import { blogPostsList } from '~/utils/chainErrors'

//hive.config.set('rebranded_api', true)
//hive.broadcast.updateOperations()
hive.config.set('alternative_api_endpoints', process.env.altHiveNodes);

steem.api.setOptions({ url: process.env.steemApiNode });

hive.api.setOptions({ url: process.env.hiveApiNode });

blurt.api.setOptions({ url: process.env.blurtApiNode });

// returning promises to be able to wait for data

// The logged-in account (lowercase), or '' when logged out. A reply about "my" tokens, rank or
// referrals is committed only while it is still the account it was asked for: after an account
// switch a late reply for the previous one would otherwise show its values to the new one.
const currentAccount = (state) => {
  const u = state.steemconnect && state.steemconnect.user
  return u && u.account && u.account.name ? u.account.name.toLowerCase() : ''
}

export default {
  initializeDarkMode({ state, commit }) {
    if (process.client) {
      const storedDarkMode = localStorage.getItem('darkMode');
      if (storedDarkMode) {
        state.darkMode = JSON.parse(storedDarkMode);
        commit('setDarkMode', state.darkMode);
      }
    }
  },
  toggleDarkMode({ state, commit }) {
    //console.log(state.darkMode);
    state.darkMode = !state.darkMode;
    commit('setDarkMode', state.darkMode);
    localStorage.setItem('darkMode', state.darkMode);
  },
  fetchUserTokens({ state, commit }, tgtUser) {
    return new Promise((resolve, reject) => {
      const own = !(tgtUser && tgtUser != '')
      let user = own ? state.steemconnect.user.account.name.toLowerCase() : tgtUser;
      fetch(process.env.actiAppUrl + 'user/' + user).then(res => {
        res.json().then(json => { if (!own || currentAccount(state) === user) commit('setUserTokens', json.tokens) }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchUserTokensReturn({ state, commit }, tgtUser) {
    return new Promise((resolve, reject) => {
      let user = (tgtUser && tgtUser != '') ? tgtUser : state.steemconnect.user.account.name.toLowerCase();
      fetch(process.env.actiAppUrl + 'user/' + user).then(res => {
        res.json().then(json => resolve(json.tokens)).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchUserSettings({ state, commit }) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'userSettings/' + state.steemconnect.user.account.name.toLowerCase()).then(res => {
        res.json().then(json => commit('setUserSettings', json.settings)).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchUserReportCount({ state, commit }) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'userRewardedPostCount/' + state.steemconnect.user.account.name.toLowerCase()).then(res => {
        res.json().then(json => commit('setUserReportCount', json.rewarded_post_count)).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchTransactions({ state, commit }, tgtUser) {
    let user = (tgtUser && tgtUser != '') ? tgtUser : state.steemconnect.user.account.name.toLowerCase();
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'transactions/' + user).then(res => {
        res.json().then(json => commit('setTransactions', json || [])).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchReferrals({ state, commit }) {
    return new Promise((resolve, reject) => {
      const user = state.steemconnect.user.account.name.toLowerCase()
      fetch(process.env.actiAppUrl + 'signups/' + user).then(res => {
        res.json().then(json => { if (currentAccount(state) === user) commit('setReferrals', json || []) }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  // Earned free-signup links: both calls need the session token, and the server decides
  // everything (eligibility, cooldown, the claim). A refusal comes back as a body with
  // `reason` (HTTP 400/403), which the page shows, so only a network/parse failure throws.
  // Without a session token nothing is sent ("Bearer null" would only be refused): the
  // page asks to log in again instead.
  async fetchClaimableSignupLinks ({ state }) {
    const token = localStorage.getItem('access_token')
    if (!token) return { status: false, reason: 'no_session' }
    const user = state.steemconnect.user.account.name.toLowerCase()
    const res = await fetch(process.env.actiAppUrl + 'claimableFreeAccounts/' + encodeURIComponent(user), {
      headers: { 'x-acti-token': 'Bearer ' + token }
    })
    return res.json()
  },
  async claimSignupLinks ({ state }) {
    const token = localStorage.getItem('access_token')
    if (!token) return { status: false, reason: 'no_session' }
    const user = state.steemconnect.user.account.name.toLowerCase()
    const res = await fetch(process.env.actiAppUrl + 'claimFreeSignupAccounts/' + encodeURIComponent(user), {
      method: 'POST',
      headers: { 'x-acti-token': 'Bearer ' + token }
    })
    return res.json()
  },

  fetchUserRank({ state, commit }) {
    return new Promise((resolve, reject) => {
      const user = state.steemconnect.user.account.name.toLowerCase()
      fetch(process.env.actiAppUrl + 'getRank/' + user).then(res => {
        res.json().then(json => { if (currentAccount(state) === user) commit('setUserRank', json) }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchTopDelegators({ state, commit }, maxCount) {
    return new Promise((resolve, reject) => {
      var targetUrl = process.env.actiAppUrl + 'topDelegators';
      if (Number.isInteger(maxCount)) {
        targetUrl += '?count=' + maxCount;
      }
      fetch(targetUrl).then(res => {
        res.json().then(json => commit('setTopDelegators', json || [])).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  // Dispatched by every post card and comment, so the request is shared (utils/sharedFetch).
  // Each dispatch still commits into its own store.
  fetchModerators({ commit }) {
    return fetchJsonShared(process.env.actiAppUrl + 'moderators')
      .then(json => commit('setModerators', json || []))
  },
  fetchAmbassadors({ commit }) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'ambassadors').then(res => {
        res.json().then(json => commit('setAmbassadors', json || [])).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchPros({ commit }) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'professionals').then(res => {
        res.json().then(json => commit('setProfessionals', json || [])).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchProducts({ commit }) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'products').then(res => {
        res.json().then(json => commit('setProducts', json || [])).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchUserGadgetStats({ state, commit }) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'boughtGadgetCountByUser/' + state.steemconnect.user.account.name.toLowerCase()).then(res => {
        res.json().then(json => commit('setGadgetStats', json || [])).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  async fetchUserBoughtRealProducts({ state, commit }, accToken) {
    //return new Promise((resolve, reject) => {

    let url = new URL(process.env.actiAppUrl + 'realProductsBought/?user=' + state.steemconnect.user.account.name.toLowerCase() + '&buyer=' + state.steemconnect.user.account.name.toLowerCase());

    let reqHeads = new Headers({
      'Content-Type': 'application/json',
      'x-acti-token': 'Bearer ' + accToken,
    });
    let res = await fetch(url, {
      method: 'GET',
      headers: reqHeads,
    });

    let outcome = await res.json();
    commit('setRealProducts', outcome || []);

    //}).catch(e => reject(e))
    //})
  },
  fetchTokenInfo({ commit }) {
    commit('setUserCount', 0) // reset to trigger animation again
    commit('setTokensDistributed', 0) // reset to trigger animation again
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'user-tokens-info').then(res => {
        res.json().then(json => {
          commit('setUserCount', json[0].user_count)
          commit('setTokensDistributed', json[0].tokens_distributed)
        }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchRewardedActivityCount({ commit }) {
    commit('setRewardedActivityCount', 0) // reset to trigger animation again
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'rewarded-activity-count').then(res => {
        res.json().then(json => {
          commit('setRewardedActivityCount', json[0].reward_count)
        }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchLeaderboard({ commit }) {
    return new Promise((resolve, reject) => {
      fetch('https://actifit-pst-cr3at0r.herokuapp.com/api/top5p0sts', { method: 'POST' }).then(res => {
        res.text().then(text => {
          // parse weird response (#1 @ardee867 10,593;#2 @dinglehopper...)
          let leaderboard = []
          let items = text.split(';').filter(Boolean)
          items.forEach(item => {
            let data = item.split(' ')
            if (data) {
              leaderboard.push({ username: data[1], activity_count: data[2] })
            }
          })
          commit('setLeaderboard', leaderboard)
        }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  fetchExtendedLeaderboard({ commit }) {
    return new Promise((resolve, reject) => {
      fetch('https://actifit-pst-cr3at0r.herokuapp.com/api/topP0stsV2', { method: 'POST' }).then(res => {
        res.json().then(json => {
          commit('setExtendedLeaderboard', json)
        }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  // Actifitter of the Month spotlight (Trello #110). Commits the editorial doc,
  // or null when unset/on error, so the home section simply hides itself.
  fetchFeaturedActifitter({ commit }) {
    return new Promise((resolve) => {
      fetch(process.env.actiAppUrl + 'featuredActifitter').then(res => {
        res.json().then(json => {
          commit('setFeaturedActifitter', json)
          resolve(json)
        }).catch(() => { commit('setFeaturedActifitter', null); resolve(null) })
      }).catch(() => { commit('setFeaturedActifitter', null); resolve(null) })
    })
  },
  // Challenge Engine (The Arena) — discover open/active challenges from the
  // backend read API (actifit-bot GET /arena/challenges). Public, read-only.
  fetchArenaChallenges({ commit }, params = {}) {
    return new Promise((resolve, reject) => {
      const qs = Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')
      fetch(process.env.actiAppUrl + 'arena/challenges' + (qs ? '?' + qs : '')).then(res => {
        res.json().then(json => {
          commit('setArenaChallenges', json)
          resolve(json)
        }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  // Every public round of one recurring series (the series record itself plus the
  // '<series>@<date>' rounds whose parent_id is the series). Used to send a series
  // link to its current round. Never commits; resolves [] on any failure so the
  // page simply shows the record it was asked for.
  // Anyone can set parent_id, so a round counts only when it has the series
  // record's owner and tier (official for def_* series); with no series record
  // to compare against, a non-def_ series resolves [].
  fetchArenaSeriesRounds(_, seriesId) {
    return fetch(process.env.actiAppUrl + 'arena/challenges')
      .then(res => (res.ok ? res.json() : []))
      .then(rows => {
        const list = (Array.isArray(rows) ? rows : []).filter(c => c && (c.id === seriesId || c.parent_id === seriesId))
        const record = list.find(c => c.id === seriesId)
        const official = String(seriesId).startsWith('def_')
        if (!official && !record) return []
        return list.filter(c => official
          ? isOfficialChallenge(c)
          : c.created_by === record.created_by && c.origin_tier === record.origin_tier)
      })
      .catch(() => [])
  },
  // Single challenge (with participants) for the Arena detail page. Rejects on
  // 404 / non-ok so the page can render its "not found" state.
  fetchArenaChallenge({ commit }, id) {
    return new Promise((resolve, reject) => {
      fetch(process.env.actiAppUrl + 'arena/challenges/' + encodeURIComponent(id)).then(res => {
        if (!res.ok) { reject(Object.assign(new Error('HTTP Error: ' + res.status), { status: res.status })); return }
        res.json().then(json => {
          commit('setArenaChallenge', json)
          resolve(json)
        }).catch(e => reject(e))
      }).catch(e => reject(e))
    })
  },
  // Materialized standings for one challenge (null when none computed yet). The
  // backend sends `null` (empty body) before the first aggregation run, so treat
  // an empty/invalid body as a normal empty board rather than an error.
  fetchArenaStandings({ commit }, id) {
    return new Promise((resolve) => {
      fetch(process.env.actiAppUrl + 'arena/standings?id=' + encodeURIComponent(id)).then(res => {
        if (!res.ok) { commit('setArenaStandings', null); resolve(null); return }
        res.json().then(json => {
          commit('setArenaStandings', json)
          resolve(json)
        }).catch(() => { commit('setArenaStandings', null); resolve(null) }) // empty body (no board yet) → empty state, not an error
      }).catch(() => { commit('setArenaStandings', null); resolve(null) })
    })
  },
  // Logged-in user's Merit balance + recent ledger (actifit-bot GET
  // /arena/merits/:user). Public read; commit null on any failure.
  fetchArenaMerits({ commit }, user) {
    return new Promise((resolve) => {
      if (!user) { commit('setArenaMerits', null); resolve(null); return }
      fetch(process.env.actiAppUrl + 'arena/merits/' + encodeURIComponent(user)).then(res => {
        if (!res.ok) { commit('setArenaMerits', null); resolve(null); return }
        res.json().then(json => {
          commit('setArenaMerits', json)
          resolve(json)
        }).catch(() => { commit('setArenaMerits', null); resolve(null) })
      }).catch(() => { commit('setArenaMerits', null); resolve(null) })
    })
  },
  fetchUserCommunitySubs({ state, commit }) {
    return new Promise((resolve, reject) => {
      let outc = hive.api.call('bridge.list_all_subscriptions', { account: state.steemconnect.user.account.name.toLowerCase() }, (err, result) => {
        console.log(err, result);
        if (err) reject(err)
        else {
          resolve(result);
        }
      });
    })
  },
  fetchCommunities({ state, commit }, params) {
    return new Promise((resolve, reject) => {
      //console.log(params);
      let sOrder = params.sortOrder ? params.sortOrder : 'subs';//default sort by subscribers count unless specified otherwise
      let finalQuery = { limit: 100, sort: sOrder };
      if (params.query && params.query != '') {
        finalQuery['query'] = params.query;
      }
      if (params.last && params.last != '') {
        finalQuery['last'] = params.last;
      }
      //console.log('final query')
      //console.log(finalQuery);
      let outc = hive.api.call('bridge.list_communities', finalQuery, (err, result) => {
        //console.log(err, result);
        if (err) reject(err)
        else {
          if (params.last) {
            commit('appendCommunitiesList', result)
          } else {
            commit('setCommunitiesList', result)
          }
          resolve(result);
        }
      });
    })
  },
  fetchSpecificCommunity({ state, commit }, name) {
    return new Promise((resolve, reject) => {
      let outc = hive.api.call('bridge.get_community', { name: name }, (err, result) => {
        console.log(err, result);
        if (err) reject(err)
        else {
          resolve(result);
        }
      });
    })
  },
  /*fetchPopCommunities ({state, commit}){
  return new Promise((resolve, reject) => {
    let outc = hive.api.call('bridge.list_pop_communities', {limit: 10}, (err, result) => {
    console.log(err, result);
    if (err) reject(err)
    else {
      resolve(result);
    }
    });
  })
  },*/
  fetchReports({ state, commit, dispatch }) {
    // fetches initial posts or more posts if invoked again

    // The banned list comes from the Actifit API, the posts from the chain. If the API is
    // down, slow (5 s) or answers something odd, still show the posts rather than nothing.
    let bannedListTimer
    const bannedListTimeout = new Promise(resolve => { bannedListTimer = setTimeout(() => resolve([]), 5000) })
    const bannedList = fetch(process.env.actiAppUrl + 'banned_users')
      .then(res => (res.ok ? res.json() : []))
      .catch(() => [])
    return Promise.race([bannedList, bannedListTimeout])
      .then(json => {
        clearTimeout(bannedListTimer)
        const bannedUsers = Array.isArray(json) ? json.filter(entry => entry && entry.user) : []

        return new Promise((resolve, reject) => {
          //console.log('let\'s get discussions');
          // if there are posts already, take the last one as starting point
          let lastReport = state.reports.length ? state.reports[state.reports.length - 1] : null
          let start_author = lastReport ? lastReport.author : null
          let start_permlink = lastReport ? lastReport.permlink : null

          //set proper blockchain selection
          let chainLnk = hive;
          if (state.bchain == 'STEEM') {
            chainLnk = steem;
          } else if (state.bchain == 'BLURT') {
            chainLnk = blurt;
          }

          // get (next) 20 posts with actifit tag
          chainLnk.api.getDiscussionsByCreated({ tag: 'actifit', limit: process.env.maxPostCount, start_author, start_permlink }, (err, posts) => {
            if (err) return reject(err)
            if (!Array.isArray(posts)) return reject(new Error('fetchReports: unexpected chain result'))
            // the page awaits this promise: an exception here must reject it, not leave it pending
            try {
              posts.shift() // remove the first posts because its the last post from before
              posts = posts.filter(postsFilter) // get only actual activity reports
              //posts = posts.filter(bannedUsersFilter([{user:'inlakech'},{user:'tecire'},{user:'sssssss'}])) //get rid of banned users posts
              //new function to filter out banned users and their posts
              posts = posts.filter(function (post) {
                let user_banned = false;
                for (let n = 0; n < bannedUsers.length; n++) {
                  if (post.author == bannedUsers[n].user) {
                    user_banned = true;
                    break;
                  }
                }
                return !user_banned
              });
              commit('setReports', [...state.reports, ...posts]) // append them to current reports
              dispatch('checkIfMoreReportsAvailable') // check if there's more to load (to show load more button or not)
              resolve()
            } catch (e) {
              reject(e)
            }
          })
        })
      })
  },
  checkIfMoreReportsAvailable({ state, commit }) {
    return new Promise((resolve, reject) => {
      // if there are posts already, take the last one as starting point
      let lastReport = state.reports.length ? state.reports[state.reports.length - 1] : null
      let start_author = lastReport ? lastReport.author : null
      let start_permlink = lastReport ? lastReport.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      // get (next) 20 posts with actifit tag
      chainLnk.api.getDiscussionsByCreated({ tag: 'actifit', limit: process.env.maxPostCount, start_author, start_permlink }, (err, posts) => {
        if (err) reject(err)
        else {
          posts.shift() // remove the first posts because its the last post from before
          posts = posts.filter(postsFilter) // get only actual activity reports
          commit('setMoreReportsAvailable', !!posts.length) // if posts were found, show load more button
          resolve()
        }
      })
    })
  },

  fetchPosts({ state, commit, dispatch }) {
    // fetches initial posts or more posts if invoked again

    //grab list of banned users first
    let bannedUsers = [];
    fetch(process.env.actiAppUrl + 'banned_users').then(res => {
      res.json().then(json => {
        bannedUsers = json;

        //proceed with grabbing posts
        return new Promise((resolve, reject) => {
          //console.log('let\'s get discussions');
          // if there are posts already, take the last one as starting point
          let lastPost = state.posts.length ? state.posts[state.posts.length - 1] : null
          let start_author = lastPost ? lastPost.author : null
          let start_permlink = lastPost ? lastPost.permlink : null

          //set proper blockchain selection
          let chainLnk = hive;
          if (state.bchain == 'STEEM') {
            chainLnk = steem;
          } else if (state.bchain == 'BLURT') {
            chainLnk = blurt;
          }

          // get (next) 20 posts with actifit tag
          chainLnk.api.getDiscussionsByCreated({ tag: '', limit: process.env.maxPostCount, start_author, start_permlink }, (err, posts) => {
            if (err) reject(err)
            else {
              posts.shift() // remove the first posts because its the last post from before
              //posts = posts.filter(postsFilter) // get only actual activity posts
              //posts = posts.filter(bannedUsersFilter([{user:'inlakech'},{user:'tecire'},{user:'sssssss'}])) //get rid of banned users posts
              //new function to filter out banned users and their posts
              posts = posts.filter(function (post) {
                let user_banned = false;
                for (let n = 0; n < bannedUsers.length; n++) {
                  if (post.author == bannedUsers[n].user) {
                    user_banned = true;
                    break;
                  }
                }
                return !user_banned
              });
              commit('setPosts', [...state.posts, ...posts]) // append them to current posts
              dispatch('checkIfMorePostsAvailable') // check if there's more to load (to show load more button or not)
              resolve()
            }
          })
        })
      }).catch(e => (console.log(e), reject(e)))
    }).catch(e => reject(e))
  },


  checkIfMorePostsAvailable({ state, commit }) {
    return new Promise((resolve, reject) => {
      // if there are posts already, take the last one as starting point
      let lastPost = state.posts.length ? state.posts[state.posts.length - 1] : null
      let start_author = lastPost ? lastPost.author : null
      let start_permlink = lastPost ? lastPost.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      // get (next) 20 posts with actifit tag
      chainLnk.api.getDiscussionsByCreated({ tag: '', limit: process.env.maxPostCount, start_author, start_permlink }, (err, posts) => {
        if (err) reject(err)
        else {
          posts.shift() // remove the first posts because its the last post from before
          //posts = posts.filter(postsFilter) // get only actual activity posts
          commit('setMorePostsAvailable', !!posts.length) // if posts were found, show load more button
          resolve()
        }
      })
    })
  },

  fetchUserComments({ state, commit, dispatch }, username) {
    // fetches initial posts or more posts if invoked again
    return new Promise((resolve, reject) => {
      // if there are comments already, take the last one as starting point
      let lastComment = state.userComments.length ? state.userComments[state.userComments.length - 1] : null
      let start_author = lastComment ? lastComment.author : null
      let start_permlink = lastComment ? lastComment.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }
      let outc = chainLnk.api.call('bridge.get_account_posts', { sort: 'comments', account: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, comments) => {
        if (err) reject(err)
        else {
          //console.log(comments)
          commit('setUserComments', [...state.userComments, ...comments])
          //console.log(comments);
          dispatch('checkIfMoreUserCommentsAvailable', username)
          resolve()
        }
      })
    })
  },

  fetchUserReports({ state, commit, dispatch }, username) {
    // fetches initial posts or more posts if invoked again
    return new Promise((resolve, reject) => {
      // if there are posts already, take the last one as starting point
      let lastReport = state.userReports.length ? state.userReports[state.userReports.length - 1] : null
      let start_author = lastReport ? lastReport.author : null
      let start_permlink = lastReport ? lastReport.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      // get (next) 20 posts from the user
      chainLnk.api.getDiscussionsByBlog({ tag: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, posts) => {
        if (err) reject(err)
        else {
          if (start_author && start_permlink) posts.shift() // remove the first posts because its the last post from before
          posts = posts.filter(userPostsFilter(username)) // get only actual activity reports
          commit('setUserReports', [...state.userReports, ...posts])
          dispatch('checkIfMoreUserReportsAvailable', username)
          resolve()
        }
      })
    })
  },

  fetchUserPosts({ state, commit, dispatch }, username) {
    // fetches initial posts or more posts if invoked again
    return new Promise((resolve, reject) => {
      // if there are posts already, take the last one as starting point
      let lastPost = state.userPosts.length ? state.userPosts[state.userPosts.length - 1] : null
      let start_author = lastPost ? lastPost.author : null
      let start_permlink = lastPost ? lastPost.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }
      //console.log('get blog posts');
      // get (next) 20 posts from the user
      const chain = state.bchain
      chainLnk.api.getDiscussionsByBlog({ tag: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, posts) => {
        //console.log(err,posts);
        if (err) reject(err)
        // the chain changed meanwhile: these posts belong to the previous one
        else if (state.bchain !== chain) resolve()
        else {
          posts = blogPostsList(posts)
          if (start_author && start_permlink) posts.shift() // remove the first posts because its the last post from before
          //posts = posts.filter(userPostsFilter(username)) // get only actual activity posts
          commit('setUserPosts', [...state.userPosts, ...posts])
          dispatch('checkIfMoreUserPostsAvailable', username).catch((e) => {
            console.error('Checking for more posts failed:', e)
            commit('setMoreUserPostsAvailable', false)
          })
          resolve()
        }
      })
    })
  },

  //fetch popular communities: top 20
  fetchPopCommunities({ state, commit }) {
    return new Promise((resolve, reject) => {
      let chainLnk = hive;

      let callQuery = { limit: 25 };
      let outc = chainLnk.api.call('bridge.list_pop_communities', callQuery, (err, comms) => {
        if (err) reject(err)
        else {
          console.log('fetchpop');
          console.log(comms)
          resolve(comms);
        }
      });
    });
  },

  fetchCommunityPosts({ state, commit, dispatch }, params) {
    // fetches initial posts or more posts if invoked again
    return new Promise((resolve, reject) => {
      //console.log('get community posts:'+params.community+' - '+params.type);
      // if there are posts already, take the last one as starting point
      let lastPost = state.communityPosts.length ? state.communityPosts[state.communityPosts.length - 1] : null
      let start_author = lastPost ? lastPost.author : null
      let start_permlink = lastPost ? lastPost.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }
      let callQuery = { sort: params.type, tag: params.community };
      let appendMode = false;
      if (params.lastAuth && params.lastPerm) {
        callQuery['start_author'] = params.lastAuth;
        callQuery['start_permlink'] = params.lastPerm;
        appendMode = true;
      }
      // get ranked posts from the user
      let outc = chainLnk.api.call('bridge.get_ranked_posts', callQuery, (err, posts) => {
        if (err) reject(err)
        else {
          //console.log(comments)
          // Preemptive check: if fewer posts returned than limit, no more exist
          // When paginating, first post is duplicate, so effective count is posts.length - 1
          const limit = process.env.maxPostCount || 20;
          const effectiveCount = appendMode ? posts.length - 1 : posts.length;
          const hasMore = effectiveCount >= limit;

          if (params.returnData) {
            //console.log(posts);
            resolve({ posts: posts, morePostsAvailable: hasMore });
          } else {
            if (appendMode) {
              commit('appendCommunityPosts', posts)
            } else {
              commit('setCommunityPosts', [...state.communityPosts, ...posts])
            }
            //console.log(posts);
            commit('setMoreCommunityPostsAvailable', hasMore)
            resolve()
          }
        }
      })
    })
  },

  //fetch proposals
  fetchProposals({ state, commit }, params) {
    return new Promise(async (resolve, reject) => {

      let sOrder = params && params.sortOrder ? params.sortOrder : 'by_creator';//default sort by vote count unless specified otherwise
      let soDir = params && params.sortDir ? params.sortDir : 'ascending';
      let stats = params && params.stat ? params.stat : 'active';
      let limit = params && params.limit ? params.limit : 1000;
      let cstmParam = params && params.cstmparam ? params.cstmparam : '';
      let chainLnk = hive;

      //https://developers.hive.io/apidefinitions/#condenser_api.list_proposals

      //by_creator
      let outc = await chainLnk.api.callAsync('condenser_api.list_proposals', [[cstmParam], limit, sOrder, soDir, stats]);
      //let outc = chainLnk.api.call('bridge.list_pop_communities', callQuery, (err, comms) => {
      if (outc) {
        console.log('fetch proposals');
        console.log(outc)
        commit('setProposals', outc)
        resolve(outc);
      } else {
        reject('error');
      }
      //});
    });
  },

  // Has `username` voted for proposal `proposalId`? Reads only that user's vote: the
  // by_proposal_voter index is sorted by (proposal, voter), so the first entry at or
  // after [proposalId, username] is their vote if they cast one.
  async hasVotedProposal (_, { proposalId, username }) {
    const id = Number(proposalId)
    const votes = await hive.api.callAsync('condenser_api.list_proposal_votes',
      [[id, username], 1, 'by_proposal_voter', 'ascending', 'all'])
    const first = votes && votes[0]
    return !!first && first.voter === username && Number(first.proposal.id) === id
  },

  fetchUserVideos({ state, commit, dispatch }, username) {
    // fetches initial videos or more videos if invoked again
    return new Promise((resolve, reject) => {
      // if there are videos already, take the last one as starting point
      let lastVideo = state.userVideos.length ? state.userVideos[state.userVideos.length - 1] : null
      let start_author = lastVideo ? lastVideo.author : null
      let start_permlink = lastVideo ? lastVideo.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      // get 20 videos from the user
      chainLnk.api.getDiscussionsByBlog({ tag: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, videos) => {
        if (err) reject(err)
        else {
          if (start_author && start_permlink) videos.shift() // remove the first videos because its the last video from before
          videos = videos.filter(userVideosFilter(username)) // get only actual activity videos
          commit('setUserVideos', [...state.userVideos, ...videos])
          //console.log('found videos:');
          //console.log(videos);
          dispatch('checkIfMoreUserVideosAvailable', username)
          resolve()
        }
      })
    })
  },


  fetchReportComments({ state, commit, dispatch }, report) {
    // Return a new promise to fit the Vuex action pattern
    return new Promise(async (resolve, reject) => {
      const reportAuthor = report.author;
      const reportPermlink = report.permlink;

      // 1. Set up the blockchain client
      let chainLnk = hive;
      // Use a standard API node; a specific state node is not required for this call
      hive.api.setOptions({ url: process.env.hiveApiNode });
      if (state.bchain === 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain === 'BLURT') {
        chainLnk = blurt;
      }

      /**
       * A recursive async function to fetch all nested replies for a given piece of content.
       * @param {string} author - The author of the parent content.
       * @param {string} permlink - The permlink of the parent content.
       * @returns {Promise<Array>} - A promise that resolves to an array of comment objects,
       *                            each with its own 'reply_entries' property populated.
       */
      const fetchAllReplies = async (author, permlink) => {
        // Use the promise-based 'Async' version of the API call for clean async/await syntax
        const replies = await chainLnk.api.getContentRepliesAsync(author, permlink);

        // Base case: If there are no more replies, we stop the recursion for this branch.
        if (!replies || replies.length === 0) {
          return [];
        }

        // Process each reply to find its own children.
        // Using a for...of loop with await is clear and effective for sequential async operations.
        for (const comment of replies) {
          // If the comment itself has replies, recursively fetch them.
          if (comment.children > 0) {
            comment.reply_entries = await fetchAllReplies(comment.author, comment.permlink);
          } else {
            // CRITICAL: Ensure the 'reply_entries' array exists, even if empty.
            // This prevents rendering errors in UI components that expect the array.
            comment.reply_entries = [];
          }
        }

        return replies;
      };

      try {
        console.log(`Starting comment fetch for report: ${reportAuthor}/${reportPermlink}`);

        // 2. Begin the recursive fetch starting with the main report.
        const commentTree = await fetchAllReplies(reportAuthor, reportPermlink);

        console.log('Successfully fetched comment tree for report:', commentTree);

        // 3. Combine the original report object with its fully populated comment tree.
        const reportWithFullCommentTree = {
          ...report,
          reply_entries: commentTree, // Use 'reply_entries' to match the expected data structure.
        };

        // 4. Commit the final, complete object to the Vuex store.
        commit('setCommentEntries', reportWithFullCommentTree);
        resolve(reportWithFullCommentTree); // Resolve the promise with the final data.

      } catch (err) {
        console.error('An error occurred during the recursive fetch of report comments:', err);
        // On failure, commit the original report with an empty comments array to avoid crashing the UI.
        commit('setCommentEntries', { ...report, reply_entries: [] });
        reject(err); // Reject the promise to signal that the action failed.
      }
    });
  },

  fetchPostComments({ state, commit, dispatch }, post) {
    // Use a new promise to handle the async logic within the action
    return new Promise(async (resolve, reject) => {
      const postAuthor = post.author;
      const postPermlink = post.permlink;

      // 1. Set up the blockchain client
      let chainLnk = hive;
      // It's good practice to re-set the options for each call if the node can change
      hive.api.setOptions({ url: process.env.hiveApiNode });
      if (state.bchain === 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain === 'BLURT') {
        chainLnk = blurt;
      }

      /**
       * A recursive async function to fetch all nested replies for a given piece of content.
       * @param {string} author - The author of the parent content.
       * @param {string} permlink - The permlink of the parent content.
       * @returns {Promise<Array>} - A promise that resolves to an array of comment objects,
       *                            each with its own 'reply_entries' property populated.
       */
      const fetchAllReplies = async (author, permlink) => {
        // Use the promise-based 'Async' version of the API call
        const replies = await chainLnk.api.getContentRepliesAsync(author, permlink);

        if (!replies || replies.length === 0) {
          // Base case: No more replies, return an empty array.
          return [];
        }

        // Use Promise.all to fetch nested replies for all comments on the current level in parallel
        for (const comment of replies) {
          // If the comment has children, recursively fetch them.
          if (comment.children > 0) {
            comment.reply_entries = await fetchAllReplies(comment.author, comment.permlink);
          } else {
            // IMPORTANT: Always ensure the 'reply_entries' array exists, even if empty.
            // This prevents rendering errors in the frontend component.
            comment.reply_entries = [];
          }
        }

        return replies;
      };

      try {
        console.log(`Starting comment fetch for: ${postAuthor}/${postPermlink}`);

        // 2. Start the recursive fetch from the top-level post
        const commentTree = await fetchAllReplies(postAuthor, postPermlink);

        console.log('Successfully fetched comment tree:', commentTree);

        // 3. Create the final object to be committed to the Vuex store
        // We are creating a new object from the original 'post' and adding the fetched comments to it.
        const postWithFullCommentTree = {
          ...post,
          reply_entries: commentTree, // Use 'reply_entries' to match your original data structure
        };

        // 4. Commit the final, complete object to the state
        commit('setCommentEntries', postWithFullCommentTree);
        resolve(postWithFullCommentTree); // Resolve the promise with the final data

      } catch (err) {
        console.error('An error occurred during the recursive fetch of comments:', err);
        // In case of an error, you might want to commit an empty state or handle it gracefully
        commit('setCommentEntries', { ...post, reply_entries: [] });
        reject(err); // Reject the promise
      }
    });
  },

  updateReport({ state, commit }, options) {

    //set proper blockchain selection
    let chainLnk = hive;
    if (state.bchain == 'STEEM') {
      chainLnk = steem;
    } else if (state.bchain == 'BLURT') {
      chainLnk = blurt;
    }


    chainLnk.api.getContent(options.author, options.permlink, (err, updatedReport) => {
      if (err) console.log(err)
      else {
        // update reports
        let index = state.reports.findIndex(report => report.author === updatedReport.author && report.permlink === updatedReport.permlink)
        if (index !== -1) {
          // use Vue.set because of: https://vuejs.org/v2/guide/list.html#Caveats
          Vue.set(state.reports, index, updatedReport)
        }

        // update user reports
        index = state.userReports.findIndex(report => report.author === updatedReport.author && report.permlink === updatedReport.permlink)
        if (index !== -1) {
          // use Vue.set because of: https://vuejs.org/v2/guide/list.html#Caveats
          Vue.set(state.userReports, index, updatedReport)
        }
      }
    })
  },
  async refetchPostData({ state, commit }, { author, permlink, voter }) {
    const maxRetries = 5;
    const retryDelay = 3000; // 3 seconds

    let chainLnk = hive;
    if (state.bchain === 'STEEM') {
      chainLnk = steem;
    } else if (state.bchain === 'BLURT') {
      chainLnk = blurt;
    }

    for (let i = 0; i < maxRetries; i++) {
      try {
        const updatedPost = await chainLnk.api.getContentAsync(author, permlink);

        if (updatedPost && updatedPost.author) {
          // If a voter is provided, check if their vote is present.
          if (voter) {
            const vote = updatedPost.active_votes.find(v => v.voter === voter);
            if (vote) {
              // Vote found, commit and exit loop.
              commit('updatePost', updatedPost);
              return;
            }
          } else {
            // No voter provided, just commit the update.
            commit('updatePost', updatedPost);
            return;
          }
        }

        // If vote not found, wait before retrying.
        if (i < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        } else {
          // Last attempt, commit whatever was fetched.
          if (updatedPost && updatedPost.author) {
            commit('updatePost', updatedPost);
          }
        }

      } catch (error) {
        console.error(`Error refetching post data (attempt ${i + 1}/${maxRetries}):`, error);
        // If an error occurs, wait before the next retry.
        if (i < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        }
      }
    }
  },
  checkIfMoreUserReportsAvailable({ state, commit }, username) {
    return new Promise((resolve, reject) => {
      let lastReport = state.userReports.length ? state.userReports[state.userReports.length - 1] : null
      let start_author = lastReport ? lastReport.author : null
      let start_permlink = lastReport ? lastReport.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      chainLnk.api.getDiscussionsByBlog({ tag: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, posts) => {
        if (err) reject(err)
        else {
          posts.shift() // remove the first posts because its the last post from before
          posts = posts.filter(userPostsFilter(username)) // get only actual activity reports
          commit('setMoreUserReportsAvailable', !!posts.length) // if posts were found, show load more button
          resolve()
        }
      })
    })
  },

  checkIfMoreUserCommentsAvailable({ state, commit }, username) {
    return new Promise((resolve, reject) => {
      let lastComment = state.userComments.length ? state.userComments[state.userComments.length - 1] : null
      let start_author = lastComment ? lastComment.author : null
      let start_permlink = lastComment ? lastComment.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      let outc = chainLnk.api.call('bridge.get_account_posts', { sort: 'comments', account: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, comments) => {
        if (err) reject(err)
        else {
          //console.log(comments)
          commit('setUserComments', [...state.userComments, ...comments])
          //console.log(comments);
          //dispatch('checkIfMoreUserCommentsAvailable', username)
          commit('setMoreUserCommentsAvailable', !!comments.length) // if posts were found, show load more button
          resolve()
        }
      })
    })
  },



  updatePost({ state, commit }, options) {

    //set proper blockchain selection
    let chainLnk = hive;
    if (state.bchain == 'STEEM') {
      chainLnk = steem;
    } else if (state.bchain == 'BLURT') {
      chainLnk = blurt;
    }


    chainLnk.api.getContent(options.author, options.permlink, (err, updatedPost) => {
      if (err) console.log(err)
      else {
        // update posts
        let index = state.posts.findIndex(post => post.author === updatedPost.author && post.permlink === updatedPost.permlink)
        if (index !== -1) {
          // use Vue.set because of: https://vuejs.org/v2/guide/list.html#Caveats
          Vue.set(state.posts, index, updatedPost)
        }

        // update user posts
        index = state.userPosts.findIndex(post => post.author === updatedPost.author && post.permlink === updatedPost.permlink)
        if (index !== -1) {
          // use Vue.set because of: https://vuejs.org/v2/guide/list.html#Caveats
          Vue.set(state.userPosts, index, updatedPost)
        }
      }
    })
  },
  checkIfMoreUserPostsAvailable({ state, commit }, username) {
    return new Promise((resolve, reject) => {
      let lastPost = state.userPosts.length ? state.userPosts[state.userPosts.length - 1] : null
      let start_author = lastPost ? lastPost.author : null
      let start_permlink = lastPost ? lastPost.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      const chain = state.bchain
      chainLnk.api.getDiscussionsByBlog({ tag: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, posts) => {
        if (err) reject(err)
        else if (state.bchain !== chain) resolve() // a previous chain's answer
        else {
          posts = blogPostsList(posts)
          posts.shift() // remove the first posts because its the last post from before
          //posts = posts.filter(userPostsFilter(username)) // get only actual activity posts
          commit('setMoreUserPostsAvailable', !!posts.length) // if posts were found, show load more button
          resolve()
        }
      })
    })
  },

  checkIfMoreUserVideosAvailable({ state, commit }, username) {
    return new Promise((resolve, reject) => {
      let lastVideo = state.userVideos.length ? state.userVideos[state.userVideos.length - 1] : null
      let start_author = lastVideo ? lastVideo.author : null
      let start_permlink = lastVideo ? lastVideo.permlink : null

      //set proper blockchain selection
      let chainLnk = hive;
      if (state.bchain == 'STEEM') {
        chainLnk = steem;
      } else if (state.bchain == 'BLURT') {
        chainLnk = blurt;
      }

      chainLnk.api.getDiscussionsByBlog({ tag: username, limit: process.env.maxPostCount, start_author: start_author, start_permlink: start_permlink }, (err, videos) => {
        if (err) reject(err)
        else {
          videos.shift() // remove the first videos because its the last video from before
          videos = videos.filter(userVideosFilter(username)) // get only actual activity videos
          commit('setMoreUserVideosAvailable', !!videos.length) // if videos were found, show load more button
          resolve()
        }
      })
    })
  },

  fetchNews({ state, commit }) {
    return new Promise((resolve, reject) => {

      // On HIVE, fetch @actifit's OWN posts via the bridge API (sort:'posts'),
      // which excludes reblogs. The account's blog feed is now mostly reblogged
      // community activity (~18 of the top 20), so the old getDiscussionsByBlog +
      // author filter surfaced only the 1-2 genuine announcements that happened to
      // fall inside the fetch window. bridge.get_account_posts returns the real
      // announcements directly (no reblogs), so the news carousel fills again.
      if (state.bchain != 'STEEM' && state.bchain != 'BLURT') {
        hive.api.call('bridge.get_account_posts', { sort: 'posts', account: 'actifit', limit: process.env.maxPostCount }, (err, posts) => {
          if (err) reject(err)
          else {
            commit('setNews', Array.isArray(posts) ? posts : [])
            resolve()
          }
        })
        return
      }

      // Legacy STEEM/BLURT: those nodes have no bridge API, so keep the blog feed
      // filtered to actifit-authored posts.
      let chainLnk = (state.bchain == 'STEEM') ? steem : blurt;
      chainLnk.api.getDiscussionsByBlog({ tag: 'actifit', limit: process.env.maxPostCount }, (err, posts) => {
        if (err) reject(err)
        else {
          posts = posts.filter(newsFilter) // get only actual news updates
          commit('setNews', posts)
          resolve()
        }
      })
    })
  },
}

const postsFilter = (post) => {
  try {
    let meta = JSON.parse(post.json_metadata)
    // actual activity posts must have those two properties in metadata
    return meta.hasOwnProperty('step_count') && meta.hasOwnProperty('activity_type')
  } catch (exc) {
    return false;
  }
}

const userPostsFilter = username => (post) => {
  try {
    let meta = JSON.parse(post.json_metadata)
    // actual activity posts must have those two properties in metadata
    // since, in this case, posts are fetched by users blog, we also need to check for the actifit tag
    // add to that, we need to skip resteems, so we need to ensure this is the same author
    return meta.hasOwnProperty('step_count') && meta.hasOwnProperty('activity_type') && post.author === username && ((meta.hasOwnProperty('tags') && (meta.tags.indexOf('actifit') !== -1 || meta.tags.indexOf('hive-193552') !== -1)) || post.category == 'actifit' || post.category == 'hive-193552' || (meta.hasOwnProperty('community') && (meta.community.indexOf('actifit') !== -1) || meta.community.indexOf('hive-193552') !== -1))
  } catch (exc) {
    return false;
  }
}

const userVideosFilter = username => (post) => {
  try {
    let meta = JSON.parse(post.json_metadata)
    // videos posts are the ones belonging to 3speak community
    return post.author === username && meta.hasOwnProperty('video');// && post.category == 'hive-181335';// || ( meta.hasOwnProperty('community') && meta.community.indexOf('hive-181335') !== -1 )
    //removing 3speak app requirement as vids can be submitted via other dapps such as actifit
    //meta.hasOwnProperty('type') && ( meta.type.indexOf('3speak/video') !== -1) &&
  } catch (exc) {
    return false;
  }
}
const newsFilter = (post) => {
  return post.author === 'actifit'
}
