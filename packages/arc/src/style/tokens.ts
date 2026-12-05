/**
 * arc's own scales, as values: what a style object reads where no treatment
 * says it already. A colour or a corner ui has a token for is ui's token,
 * `@barqjs/ui/theme/tokens`, rather than a second spelling of it here.
 */

import { tokens } from "@barqjs/ui/theme/tokens";

/**
 * The spacing scale, as multiples of ui's `--spacing`: `space.x4` is
 * `calc(var(--spacing) * 4)`. Density is that one token, so every value here
 * follows a `data-density` region.
 */
export const space = {
  x0: "0px",
  x0_5: "calc(var(--spacing) * 0.5)",
  x1: "calc(var(--spacing) * 1)",
  x1_5: "calc(var(--spacing) * 1.5)",
  x2: "calc(var(--spacing) * 2)",
  x2_5: "calc(var(--spacing) * 2.5)",
  x3: "calc(var(--spacing) * 3)",
  x3_5: "calc(var(--spacing) * 3.5)",
  x4: "calc(var(--spacing) * 4)",
  x5: "calc(var(--spacing) * 5)",
  x6: "calc(var(--spacing) * 6)",
  x7: "calc(var(--spacing) * 7)",
  x8: "calc(var(--spacing) * 8)",
  x9: "calc(var(--spacing) * 9)",
  x10: "calc(var(--spacing) * 10)",
  x11: "calc(var(--spacing) * 11)",
  x12: "calc(var(--spacing) * 12)",
  x14: "calc(var(--spacing) * 14)",
  x16: "calc(var(--spacing) * 16)",
} as const;

/**
 * The sizes that repeat down a screen: one height for a bar, one for a row,
 * one inset from a part's edge to its text. Every pane, section label, list,
 * row, dialog, popover and sheet reads these, so their edges and their lines
 * agree wherever two of them meet.
 *
 * Each is a multiple of the step rounded to a whole pixel. A compact step is
 * 3.6px, and a bar of 32.4px puts everything under it on a different part of
 * a pixel. A row and a control never go under 24px, a pointer's least target,
 * so compact tightens the room around them and leaves them pressable.
 */
export const rhythm = {
  /** A row of a list, a tree, a table or a menu: 24px compact and comfortable, 27px spacious. */
  row: "max(1.5rem, round(calc(var(--spacing) * 6), 1px))",
  /** The bar heading a part: a pane's title, a tab strip, a dialog's title row. 32px compact, 36px comfortable. */
  bar: "round(calc(var(--spacing) * 9), 1px)",
  /** The bar across the top of an app, and the activity bar's width: 36px compact, 40px comfortable. */
  header: "round(calc(var(--spacing) * 10), 1px)",
  /** A control in a bar or a row: an icon button, a filter, a picker's trigger. A row's height. */
  control: "max(1.5rem, round(calc(var(--spacing) * 6), 1px))",
  /** From a part's edge to its text, and from a row's edge to its content: 11px compact, 12px comfortable. */
  inset: "round(calc(var(--spacing) * 3), 1px)",
  /** From a part's edge to an icon button, which puts the button's glyph on the inset: 6px compact, 8px comfortable. */
  edge: "calc(round(calc(var(--spacing) * 3), 1px) - (max(1.5rem, round(calc(var(--spacing) * 6), 1px)) - round(calc(var(--spacing) * 4), 1px)) / 2)",
  /** Between a row's glyph and its text, and between a bar's controls: 4px. */
  gap: "round(calc(var(--spacing) * 1), 1px)",
  /** A glyph beside 13px text: 14px compact, 16px comfortable. */
  icon: "round(calc(var(--spacing) * 4), 1px)",
  /**
   * A row of a floating list, a picker's or a palette's, which the scale
   * sets: a row tall in an editor, a third taller on a page, where the one
   * choosing is not the one who wrote the code beside it.
   */
  listRow: "max(1.5rem, round(calc(var(--spacing) * var(--list-row-steps, 8)), 1px))",
} as const;

/**
 * Corners, as ui's corner tokens, so a scale that sets those (the IDE's one
 * corner for controls and one for overlays) sets arc's with them.
 */
export const radius = {
  xs: "var(--radius-xs)",
  sm: "var(--radius-sm)",
  md: tokens.radius,
  lg: "var(--radius-xl)",
  lgInner: "calc(var(--radius-xl) - 1px)",
  xl: "var(--radius-2xl)",
  full: "9999px",
} as const;

/** Durations and the two curves, as arc's theme tokens. */
export const motionTokens = {
  fast: "var(--duration-fast, 150ms)",
  base: "var(--duration-base, 200ms)",
  slow: "var(--duration-slow, 300ms)",
  standard: "var(--ease-standard, ease)",
  emphasized: "var(--ease-emphasized, ease-out)",
} as const;

/** Stacking, as arc's theme tokens with the values they default to. */
export const zIndex = {
  sticky: "var(--z-sticky, 10)",
  header: "var(--z-header, 20)",
  popover: "var(--z-popover, 40)",
  overlay: "var(--z-overlay, 50)",
  toast: "var(--z-toast, 60)",
} as const;
