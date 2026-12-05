const PRINCIPAL = /^[a-z]:/;
const BECH32 = /^[a-z][a-z_-]*[a-z]1/;

/** What names an address's kind, kept whole when the address is cut: `k:`, `mn_addr_preprod1`. */
function prefixOf(address: string): string {
  return PRINCIPAL.exec(address)?.[0] ?? BECH32.exec(address)?.[0] ?? "";
}

/**
 * An address in the characters that tell it from another: its prefix whole,
 * then `head` of its own characters, an ellipsis, and its last `tail`. One
 * cut for every address a wallet shows, so the same account reads the same
 * in a button, a menu and a request to sign. Six characters after a short
 * prefix and three after a long one, which already says most of what the eye
 * checks, unless `head` says how many.
 *
 * ```ts
 * shortAddress("k:3f9a1c0e8b7d…b2a1f0"); // "k:3f9a1c…a1f0"
 * shortAddress("mn_addr_preprod1qx9…30c1de65"); // "mn_addr_preprod1qx9…de65"
 * ```
 */
export function shortAddress(address: string, head?: number, tail = 4): string {
  const prefix = prefixOf(address);
  const kept = head ?? (prefix.length > 8 ? 3 : 6);
  if (address.length <= prefix.length + kept + tail + 1) return address;
  return `${address.slice(0, prefix.length + kept)}…${address.slice(-tail)}`;
}
