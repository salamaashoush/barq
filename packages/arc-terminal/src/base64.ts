const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const B64_DECODE = new Uint8Array(128).fill(255);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_DECODE[B64_ALPHABET.charCodeAt(i)] = i;
}

/** Encodes raw bytes to standard RFC 4648 base64 without call-stack limits or Node `Buffer`. */
export function bytesToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return "";
  const chunks: string[] = [];
  let i = 0;
  while (i < len) {
    const b0 = bytes[i++]!;
    const hasB1 = i < len;
    const b1 = hasB1 ? bytes[i++]! : 0;
    const hasB2 = i < len;
    const b2 = hasB2 ? bytes[i++]! : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    chunks.push(
      B64_ALPHABET[(triple >>> 18) & 0x3f]! +
        B64_ALPHABET[(triple >>> 12) & 0x3f]! +
        (hasB1 ? B64_ALPHABET[(triple >>> 6) & 0x3f]! : "=") +
        (hasB2 ? B64_ALPHABET[triple & 0x3f]! : "="),
    );
  }
  return chunks.join("");
}

/** Decodes standard RFC 4648 base64 (ignoring ASCII whitespace) into raw bytes. */
export function base64ToBytes(input: string): Uint8Array {
  const cleaned = input.replace(/\s+/g, "");
  if (cleaned.length === 0) return new Uint8Array(0);

  let pad = 0;
  if (cleaned.endsWith("==")) pad = 2;
  else if (cleaned.endsWith("=")) pad = 1;

  const outLen = Math.max(0, Math.floor((cleaned.length * 3) / 4) - pad);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < cleaned.length; i += 4) {
    const c0 = cleaned.charCodeAt(i);
    const c1 = cleaned.charCodeAt(i + 1);
    const c2 = cleaned.charCodeAt(i + 2);
    const c3 = cleaned.charCodeAt(i + 3);

    const v0 = c0 < 128 ? B64_DECODE[c0]! : 255;
    const v1 = c1 < 128 ? B64_DECODE[c1]! : 255;
    const v2 = c2 === 61 || Number.isNaN(c2) ? 0 : c2 < 128 ? B64_DECODE[c2]! : 255;
    const v3 = c3 === 61 || Number.isNaN(c3) ? 0 : c3 < 128 ? B64_DECODE[c3]! : 255;

    if (v0 === 255 || v1 === 255 || v2 === 255 || v3 === 255) {
      throw new Error("Invalid base64 payload");
    }

    const triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outIdx < outLen) out[outIdx++] = (triple >>> 16) & 0xff;
    if (outIdx < outLen) out[outIdx++] = (triple >>> 8) & 0xff;
    if (outIdx < outLen) out[outIdx++] = triple & 0xff;
  }

  return out;
}

/** Wraps a base64 string into fixed-width lines for POSIX heredoc compatibility. */
export function wrapBase64(b64: string, width = 76): string {
  if (b64.length <= width) return b64;
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join("\n");
}
