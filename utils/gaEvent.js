// Sends a GA4 event through the queue plugins/ga.js sets up. gtag.js only reads
// Arguments objects from dataLayer (not plain arrays), hence the inner function.
export function gaEvent (name, params) {
  if (typeof window === 'undefined' || !Array.isArray(window.dataLayer)) return
  (function () { window.dataLayer.push(arguments) })('event', name, params || {})
}
