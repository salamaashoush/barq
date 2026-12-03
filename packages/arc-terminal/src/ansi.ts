/** Compact ANSI SGR helpers for consistent terminal output across backends. */
export const ansi = {
  reset: "\x1b[0m",
  bold: (text: string) => `\x1b[1m${text}\x1b[0m`,
  dim: (text: string) => `\x1b[2m${text}\x1b[0m`,
  italic: (text: string) => `\x1b[3m${text}\x1b[0m`,
  underline: (text: string) => `\x1b[4m${text}\x1b[0m`,
  red: (text: string) => `\x1b[31m${text}\x1b[0m`,
  green: (text: string) => `\x1b[32m${text}\x1b[0m`,
  yellow: (text: string) => `\x1b[33m${text}\x1b[0m`,
  blue: (text: string) => `\x1b[34m${text}\x1b[0m`,
  magenta: (text: string) => `\x1b[35m${text}\x1b[0m`,
  cyan: (text: string) => `\x1b[36m${text}\x1b[0m`,
  gray: (text: string) => `\x1b[90m${text}\x1b[0m`,
  brightRed: (text: string) => `\x1b[91m${text}\x1b[0m`,
  brightGreen: (text: string) => `\x1b[92m${text}\x1b[0m`,
  brightYellow: (text: string) => `\x1b[93m${text}\x1b[0m`,
  brightBlue: (text: string) => `\x1b[94m${text}\x1b[0m`,
  brightCyan: (text: string) => `\x1b[96m${text}\x1b[0m`,
} as const;

/** Normalizes bare `\n` to `\r\n` for VT100/xterm terminals. */
export function toCrlf(text: string): string {
  return text.replace(/\r?\n/g, "\r\n");
}

const ANSI_CSI_RE = new RegExp(`${String.fromCharCode(0x1b)}\\[[0-9;?]*[ -/]*[@-~]`, "g");

/** Strips ANSI SGR/CSI escape sequences to measure visible display width. */
export function stripAnsi(text: string): string {
  return text.replace(ANSI_CSI_RE, "");
}
