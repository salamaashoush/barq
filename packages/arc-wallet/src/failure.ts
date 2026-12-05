import type { ConnectFailureKind } from "./connect-dialog.tsx";

/** An error's own words, without the `Error:` its text form starts with. */
export function errorText(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/^(?:[A-Za-z]*Error:\s*)+/, "").trim();
}

/**
 * What kind of failure a wallet's refusal is, read from its words: wallets
 * name these three in prose and agree on no codes for them. Anything else is
 * a plain failure.
 */
export function connectFailureKind(error: unknown): ConnectFailureKind {
  const text = errorText(error);
  if (/reject|declin|cancel|denied/i.test(text)) return "rejected";
  if (/network/i.test(text)) return "network";
  if (/lock|password/i.test(text)) return "locked";
  return "failed";
}

/** A link's address when it is one a page may open: `http` or `https`, nothing a script could ride in on. */
export function webLink(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}
