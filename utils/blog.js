/**
 * The Actifit blog (/blog): the long-form articles of @actifit.social, newest first.
 * Each card links to the article's own page (/@actifit.social/<permlink>), which is
 * already rendered on the server with its own canonical URL, so the blog adds a way
 * in for readers and crawlers without a second copy of any article.
 *
 * Pure helpers, unit-tested without a DOM or network; the page does the fetching.
 */

export const BLOG_ACCOUNT = 'actifit.social'
export const BLOG_PAGE_SIZE = 20 // bridge.get_account_posts maximum
export const BLOG_NODES = ['https://hiveapi.actifit.io', 'https://api.hive.blog']

const PERMLINK_RE = /^[a-z0-9-]{1,255}$/
const WORDS_PER_MINUTE = 220

function meta (post) {
  const m = post && post.json_metadata
  if (m && typeof m === 'object') return m
  try { return JSON.parse(m || '{}') || {} } catch (e) { return {} }
}

/** Plain text of a Markdown/HTML body: no images, links reduced to their text, no tags. */
export function plainText (body) {
  return String(body || '')
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ') // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // links -> text
    .replace(/<[^>]*>/g, ' ') // html tags
    .replace(/https?:\/\/\S+/g, ' ') // bare urls
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '') // headings, quotes, list markers
    .replace(/[*_~`|]+/g, '') // emphasis, code, table pipes
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1') // a removed tag leaves no gap before punctuation
    .trim()
}

/** The first `max` characters of the article's text, cut at a word, with an ellipsis. */
export function excerpt (body, max = 180, title = '') {
  let text = plainText(body)
  // articles often open with their own title as a heading: don't repeat it on the card
  if (title && text.toLowerCase().startsWith(title.toLowerCase())) text = text.slice(title.length).trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:—–-]+$/, '') + '…'
}

export function readMinutes (body) {
  const words = plainText(body).split(' ').filter(Boolean).length
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}

/** The cover: the first https image in the post's metadata, else ''. */
export function coverImage (post) {
  const images = meta(post).image
  const first = Array.isArray(images) ? images.find(u => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u)) : ''
  return first || ''
}

/**
 * A blog card for one bridge post, or null for anything that is not a visible root
 * article by the blog account (reblogs, replies, hidden or greyed-out posts).
 */
export function blogCard (post) {
  if (!post || typeof post !== 'object') return null
  if (post.author !== BLOG_ACCOUNT || post.parent_author || !PERMLINK_RE.test(post.permlink || '')) return null
  const stats = post.stats || {}
  if (stats.hide || stats.gray) return null
  const created = Date.parse(String(post.created || '') + (/Z$/.test(post.created || '') ? '' : 'Z'))
  if (!Number.isFinite(created)) return null
  const title = String(post.title || '').trim()
  if (!title) return null
  return {
    permlink: post.permlink,
    title,
    url: '/@' + BLOG_ACCOUNT + '/' + post.permlink,
    image: coverImage(post),
    created,
    excerpt: excerpt(post.body, 180, title),
    minutes: readMinutes(post.body)
  }
}

export function blogCards (posts) {
  return (Array.isArray(posts) ? posts : []).map(blogCard).filter(Boolean)
}

/** bridge.get_account_posts params for the page after `last` (the last post shown). */
export function blogPageParams (last) {
  const params = { sort: 'posts', account: BLOG_ACCOUNT, limit: BLOG_PAGE_SIZE }
  if (last && last.permlink) {
    params.start_author = BLOG_ACCOUNT
    params.start_permlink = last.permlink
  }
  return params
}

/** Drops the start post a continued page repeats, and anything already listed. */
export function mergeCards (shown, page) {
  const seen = new Set(shown.map(c => c.permlink))
  return shown.concat(page.filter(c => !seen.has(c.permlink) && seen.add(c.permlink)))
}
