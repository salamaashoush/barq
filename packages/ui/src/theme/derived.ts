import type { ThemeTokens } from "./themes.ts";

/**
 * The scale's tokens that are written in terms of another token, as
 * `base.ts` declares them at the root.
 *
 * A custom property takes its value where it is declared: `--radius-xl`
 * declared at the root is the ROOT's radius times 1.4 for everything under
 * it, whatever radius a scope further down sets. A scoped theme therefore
 * declares these again at its own scope, where they read its own values.
 */
export const DERIVED_TOKENS: ThemeTokens = {
  "radius-xs": "min(calc(var(--radius) * 0.3), 4px)",
  "radius-sm": "calc(var(--radius) * 0.6)",
  "radius-md": "calc(var(--radius) * 0.8)",
  "radius-xl": "calc(var(--radius) * 1.4)",
  "radius-2xl": "calc(var(--radius) * 1.8)",
  "radius-4xl": "calc(var(--radius) * 2.6)",
  "default-font-family": "var(--font-sans)",
  "default-mono-font-family": "var(--font-mono)",
  "color-border": "var(--border)",
  "card-spacing": "calc(var(--spacing) * 4)",
};
