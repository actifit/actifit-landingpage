/**
 * Whether a text from the address bar is a page of this site. Browsers read "\" as "/" and drop
 * tabs and line breaks, so those are refused rather than judged.
 */
export function isLocalPath (path) {
  return typeof path === 'string' && /^\/(?!\/)[^\\\u0000-\u001f\u007f]*$/.test(path)
}
