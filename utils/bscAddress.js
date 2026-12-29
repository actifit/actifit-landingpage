import Web3 from 'web3'

/**
 * Whether the text is a BSC wallet address: 0x and 40 hex characters, with a valid checksum
 * when it is mixed-case (web3 throws on a wrong one).
 */
export function isBscAddress (text) {
  return typeof text === 'string' && /^0x[0-9a-fA-F]{40}$/.test(text) && Web3.utils.isAddress(text)
}
