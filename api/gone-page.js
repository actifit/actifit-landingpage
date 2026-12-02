/**
 * A post that does not exist on Hive answers 410 Gone with a page of a few hundred bytes.
 *
 * Search engines keep re-crawling URLs that are dead, mostly years-old permlinks: in one
 * week Applebot fetched 1.58M of them and Googlebot 312k, each getting the full ~275 KB app
 * shell as a 404. A 410 tells them the page is gone for good, so they drop it sooner, and
 * the short body stops wasting transfer on every retry.
 *
 * Only the post page raises 410 (pages/_username/_permlink), and only on a definite "does
 * not exist" from the node, never on a failed lookup.
 */
const GONE_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8">'
  + '<meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<meta name="robots" content="noindex">'
  + '<title>Post not found - Actifit.io</title>'
  + '<style>body{font-family:system-ui,sans-serif;text-align:center;padding:4rem 1rem;color:#333}'
  + 'a{color:#ff112d}</style></head><body>'
  + '<h1>Post not found</h1><p>This post does not exist or is no longer available.</p>'
  + '<p><a href="/">Go to Actifit.io</a></p></body></html>'

function slimGonePage (url, result, context) {
  const err = context && context.nuxt && context.nuxt.error
  if (!result || !err || err.statusCode !== 410) return
  result.html = GONE_HTML
  // never cached: hivemind can briefly miss a post that was just published
  const res = context.res
  if (res && !res.headersSent) res.setHeader('Cache-Control', 'no-store')
}

module.exports = { GONE_HTML, slimGonePage }
