/**
 * The address of a gadget's icon from its product `image` field.
 *
 * Icons keep their filenames when their art changes, and Cloudflare and browsers cache them
 * for a day, so the site's version is added as `?v=`: each release asks for a fresh copy.
 * The path starts at the site root: a relative `img/gadgets/...` broke on nested pages.
 * A full URL is used as it is (a few products host their image elsewhere). The name is
 * percent-encoded, brackets included: the address goes into an unquoted CSS url(), where a
 * space or a bracket would end it.
 */
export default function gadgetImageUrl (image, version) {
  if (!image) return ''
  if (/^https?:\/\//.test(image)) return image
  const path = encodeURI(image).replace(/\(/g, '%28').replace(/\)/g, '%29')
  return '/img/gadgets/' + path + (version ? '?v=' + encodeURIComponent(version) : '')
}
