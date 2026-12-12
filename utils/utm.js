/**
 * UTM tags on actifit.io links that people share, so GA4 can tell which shares
 * bring visitors. The convention (also for the apps, the bot, ads and Panoply)
 * is in docs/utm-convention.md:
 *
 *   utm_source   where the link was posted: copy, share, x, whatsapp, telegram,
 *                facebook, native, hive, android, ios, ...
 *   utm_medium   social (shares and our own posts: GA4 Organic Social),
 *                paid_social (ads), email. Other values land in GA4's Unassigned.
 *   utm_campaign what was shared: post_share, referral, free_signup, arena_invite, ...
 *   utm_content  optional: the item (post permlink, challenge id, ad name)
 *
 * Only actifit.io links are tagged; anything else comes back unchanged. Tags the
 * link already carries are replaced, never doubled.
 */

const UTM_KEYS = ['source', 'medium', 'campaign', 'content']
const TOKEN_RE = /^[A-Za-z0-9._@-]{1,100}$/
const OWN_HOST_RE = /^(www\.)?actifit\.io$/i

export function withUtm (link, tags) {
  if (typeof link !== 'string' || !link) return link
  let url
  try { url = new URL(link) } catch (e) { return link }
  if (url.protocol !== 'https:' || !OWN_HOST_RE.test(url.hostname)) return link
  const t = tags || {}
  for (const k of UTM_KEYS) {
    const v = t[k]
    if (v === undefined || v === null || v === '') continue
    if (!TOKEN_RE.test(String(v))) continue
    url.searchParams.set('utm_' + k, String(v))
  }
  return url.toString()
}

/** A Hive post or report on actifit.io, as shared from its share buttons or copy link. */
export function postShareUrl (author, permlink, source) {
  return withUtm('https://actifit.io/@' + author + '/' + permlink, { source, medium: 'social', campaign: 'post_share' })
}
