import Web3 from 'web3'

/**
 * The BSC wallet address in the text, as 0x and 40 hex characters (0x is added when it is missing
 * or written 0X), or null. A mixed-case address must carry a valid checksum (web3 throws on a
 * wrong one).
 */
export function bscAddress (text) {
  if (typeof text !== 'string') return null
  const address = text.trim().replace(/^(0x)?(?=[0-9a-f]{40}$)/i, '0x')
  return /^0x[0-9a-fA-F]{40}$/.test(address) && Web3.utils.isAddress(address) ? address : null
}
