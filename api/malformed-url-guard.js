// Answers 400 to a request whose URL Node cannot parse, before anything else reads it.
//
// connect (the server under `nuxt start`) parses every request URL with parseurl, which
// uses Node's url.parse(); that throws on some malformed request targets, before any
// middleware runs. A serverMiddleware is too late (connect parses the URL first), so this
// wraps connect's own handle(), through the `render:setupMiddleware` hook in
// nuxt.config.js, which runs before the server starts listening.
const parseurl = require('parseurl')

function isReadableUrl (req) {
  try {
    // the same call connect makes; it caches the result on req, so it is not parsed twice
    parseurl(req)
    return true
  } catch (e) {
    return false
  }
}

function guardConnectApp (app) {
  const handle = app.handle
  app.handle = function (req, res, out) {
    if (!isReadableUrl(req)) {
      res.statusCode = 400
      res.setHeader('Content-Type', 'text/plain; charset=utf-8')
      res.end('Bad Request')
      return
    }
    return handle.call(this, req, res, out)
  }
}

module.exports = { guardConnectApp, isReadableUrl }
