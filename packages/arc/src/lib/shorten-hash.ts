export type HashTruncateMode = "middle" | "prefix" | "none";

/**
 * Formats a long cryptographic hash, transaction ID, DID, address, or commit
 * SHA into a compact readable token without losing start/end identifiability.
 */
export function shortenHash(value: string, chars = 6, mode: HashTruncateMode = "middle"): string {
  if (mode === "none" || chars <= 0) return value;
  if (mode === "prefix") {
    return value.length > chars ? value.slice(0, chars) : value;
  }
  if (value.length <= chars * 2 + 1) return value;
  return `${value.slice(0, chars)}…${value.slice(-chars)}`;
}
