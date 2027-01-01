// A link to hivesigner.com where the user signs one operation; nothing is signed on our side.
export const hiveSignerLink = (operation, params, returnUrl) =>
  `https://hivesigner.com/sign/${operation}?` +
  Object.keys(params).map((key) => key + '=' + encodeURIComponent(params[key])).join('&') +
  (returnUrl ? '&redirect_uri=' + encodeURIComponent(returnUrl) : '')
