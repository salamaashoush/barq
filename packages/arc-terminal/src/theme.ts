import type { TerminalTheme } from "./types.ts";

const DARK_DEFAULTS: Required<TerminalTheme> = {
  background: "#000000",
  foreground: "#ededed",
  cursor: "#ededed",
  cursorAccent: "#000000",
  selectionBackground: "rgba(255, 255, 255, 0.22)",
  selectionForeground: "#ededed",
  black: "#333333",
  red: "#ff6166",
  green: "#45d483",
  yellow: "#f5a524",
  blue: "#52a8ff",
  magenta: "#c472fb",
  cyan: "#0ac7b4",
  white: "#d4d4d4",
  brightBlack: "#737373",
  brightRed: "#ff8589",
  brightGreen: "#7ee2a8",
  brightYellow: "#ffc96b",
  brightBlue: "#8ec5ff",
  brightMagenta: "#d9a6fd",
  brightCyan: "#5fe0d0",
  brightWhite: "#ffffff",
};

const LIGHT_DEFAULTS: Required<TerminalTheme> = {
  background: "#ffffff",
  foreground: "#24292f",
  cursor: "#24292f",
  cursorAccent: "#ffffff",
  selectionBackground: "rgba(9, 105, 218, 0.20)",
  selectionForeground: "#24292f",
  black: "#000000",
  red: "#de333f",
  green: "#1f883d",
  yellow: "#a06c00",
  blue: "#0a72ec",
  magenta: "#8a5be1",
  cyan: "#1a8189",
  white: "#6e7781",
  brightBlack: "#57606a",
  brightRed: "#a40e26",
  brightGreen: "#1a7f37",
  brightYellow: "#633c01",
  brightBlue: "#218bff",
  brightMagenta: "#a475f9",
  brightCyan: "#3192aa",
  brightWhite: "#8c959f",
};

function readCssVar(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim();
}

function isDarkMode(): boolean {
  if (typeof document === "undefined") return true;
  const root = document.documentElement;
  const attr = root.getAttribute("data-theme") ?? root.dataset.colorScheme;
  if (attr === "dark") return true;
  if (attr === "light") return false;
  if (root.classList.contains("dark")) return true;
  if (root.classList.contains("light")) return false;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  return true;
}

/**
 * Resolves the active Arc design-system tokens into a `TerminalTheme`
 * compatible with `@wterm/dom` CSS variables.
 */
export function readArcTerminalTheme(overrides?: Partial<TerminalTheme>): TerminalTheme {
  const dark = isDarkMode();
  const base = dark ? DARK_DEFAULTS : LIGHT_DEFAULTS;

  if (typeof document === "undefined" || typeof getComputedStyle !== "function") {
    return { ...base, ...overrides };
  }

  const cs = getComputedStyle(document.documentElement);
  const bg = readCssVar(cs, "--sunken") || readCssVar(cs, "--background") || base.background;
  const fg = readCssVar(cs, "--foreground") || base.foreground;
  const cursor = readCssVar(cs, "--primary") || fg;
  const muted = readCssVar(cs, "--muted-foreground") || base.brightBlack;
  const red = readCssVar(cs, "--danger-foreground") || base.red;
  const green = readCssVar(cs, "--success-foreground") || base.green;
  const yellow = readCssVar(cs, "--warning-foreground") || base.yellow;
  const blue = readCssVar(cs, "--info-foreground") || base.blue;

  return {
    ...base,
    background: bg,
    foreground: fg,
    cursor,
    cursorAccent: bg,
    brightBlack: muted,
    red,
    green,
    yellow,
    blue,
    ...overrides,
  };
}

/**
 * Applies a `TerminalTheme` directly onto a `@wterm/dom` host element via its
 * CSS custom properties (`--term-bg`, `--term-fg`, `--term-cursor`, `--term-color-0..15`).
 */
export function applyWtermTheme(el: HTMLElement, theme: TerminalTheme): void {
  const dark = isDarkMode();
  const base = dark ? DARK_DEFAULTS : LIGHT_DEFAULTS;
  const t = { ...base, ...theme };

  el.style.setProperty("color-scheme", dark ? "dark" : "light");
  el.style.setProperty("--term-bg", t.background);
  el.style.setProperty("--term-fg", t.foreground);
  el.style.setProperty("--term-cursor", t.cursor);
  el.style.setProperty("--term-selection-bg", t.selectionBackground);
  el.style.setProperty("--term-color-0", t.black);
  el.style.setProperty("--term-color-1", t.red);
  el.style.setProperty("--term-color-2", t.green);
  el.style.setProperty("--term-color-3", t.yellow);
  el.style.setProperty("--term-color-4", t.blue);
  el.style.setProperty("--term-color-5", t.magenta);
  el.style.setProperty("--term-color-6", t.cyan);
  el.style.setProperty("--term-color-7", t.white);
  el.style.setProperty("--term-color-8", t.brightBlack);
  el.style.setProperty("--term-color-9", t.brightRed);
  el.style.setProperty("--term-color-10", t.brightGreen);
  el.style.setProperty("--term-color-11", t.brightYellow);
  el.style.setProperty("--term-color-12", t.brightBlue);
  el.style.setProperty("--term-color-13", t.brightMagenta);
  el.style.setProperty("--term-color-14", t.brightCyan);
  el.style.setProperty("--term-color-15", t.brightWhite);
}

/**
 * Watches document theme changes (`data-theme`, `class`, and system
 * `prefers-color-scheme`) and invokes `onChange` with the refreshed theme.
 */
export function observeArcTerminalTheme(onChange: (theme: TerminalTheme) => void): () => void {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return () => {};
  }

  function notify(): void {
    onChange(readArcTerminalTheme());
  }

  const observer =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
          notify();
        })
      : null;

  observer?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-color-scheme", "class", "style"],
  });

  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;
  media?.addEventListener?.("change", notify);

  return () => {
    observer?.disconnect();
    media?.removeEventListener?.("change", notify);
  };
}
