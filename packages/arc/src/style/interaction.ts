import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";

/** How a part answers a pointer and a selection. */
export const interaction = arc.create({
  /** A tint under a resting pointer, where one can rest. */
  hover: {
    "@media (hover: hover)": {
      "[data-hovered]": { backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)" },
    },
  },
  /** A ghost control over a muted strip: visible hover and pressed contrast in light and dark mode. */
  onMuted: {
    "@media (hover: hover)": {
      ":hover": { backgroundColor: "color-mix(in oklab, var(--foreground) 8%, transparent)" },
    },
    '&[aria-pressed="true"], &[aria-expanded="true"]': {
      backgroundColor: "color-mix(in oklab, var(--foreground) 14%, transparent)",
      color: tokens.foreground,
    },
  },
  /** The same tint while focus is somewhere inside it. */
  focusWithin: {
    "[data-focus-visible-within]": {
      backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)",
    },
  },
  selected: { "[data-selected]": { backgroundColor: tokens.muted } },
  /** A segmented toggle option: muted until hovered or pressed, lifted in dark mode over elevated surfaces. */
  segment: {
    color: tokens.mutedForeground,
    ":hover": { color: tokens.foreground },
    '&[aria-pressed="true"], &[data-selected]': {
      color: tokens.foreground,
      backgroundColor: tokens.accent,
      borderColor: "var(--border-strong, var(--input))",
      zIndex: "1",
    },
    ':is(.dark *)&[aria-pressed="true"], :is(.dark *)&[data-selected]': {
      backgroundColor: "color-mix(in oklab, var(--foreground) 18%, var(--card))",
      borderColor: "var(--border-strong, var(--input))",
    },
    ':has(+ :is([aria-pressed="true"], [data-selected]))': {
      borderInlineEndColor: "var(--border-strong, var(--input))",
    },
    ':is(.dark *)&:has(+ :is([aria-pressed="true"], [data-selected]))': {
      borderInlineEndColor: "var(--border-strong, var(--input))",
    },
  },
  /** Text that brightens under a resting pointer. */
  hoverText: {
    "@media (hover: hover)": { ":hover": { color: tokens.foreground } },
  },
  pressable: { cursor: "pointer" },
  /** Pointer cursor while enabled, not-allowed when disabled: swatches, sliders, rating stars. */
  pointerDisabled: { cursor: "pointer", "&[data-disabled]": { cursor: "not-allowed" } },
  /** Grabbing cursor while an interactive surface is being dragged. */
  grabbing: { "&[data-dragging]": { cursor: "grabbing" } },
  /** Hover and selected states for toned interactive chips. */
  chipTone: {
    "@media (hover: hover)": {
      ":hover": {
        backgroundColor: "var(--arc-tone-subtle)",
        borderColor: "color-mix(in oklab, var(--arc-tone) 45%, transparent)",
      },
    },
    '&[data-selected], &[aria-selected="true"], &[aria-pressed="true"]': {
      borderColor: "var(--arc-tone)",
      backgroundColor: "color-mix(in oklab, var(--arc-tone) 22%, transparent)",
    },
  },
  /** Subtle muted hover tint for list rows. */
  hoverMuted: {
    "@media (hover: hover)": {
      ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 65%, transparent)" },
    },
  },
  /** Neutral surface lift and border for unread feed items. */
  unreadItem: {
    backgroundColor: "color-mix(in oklab, var(--muted) 45%, transparent)",
    borderColor: "color-mix(in oklab, var(--border) 65%, transparent)",
    "@media (hover: hover)": {
      ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 75%, transparent)" },
    },
  },
  /** Muted disabled fill for drop zones. */
  disabledWell: {
    "&[data-disabled]": {
      cursor: "not-allowed",
      backgroundColor: "color-mix(in oklab, var(--muted) 40%, transparent)",
    },
  },
  /** Selected primary check badge with a card cutout halo over media. */
  selectedCheck: {
    "&[data-selected]": {
      borderColor: tokens.primary,
      backgroundColor: tokens.primary,
      color: tokens.primaryForeground,
      boxShadow: "0 0 0 2px var(--card)",
    },
  },
  /** Muted counter text inside a selected segmented control item. */
  selectedSubtleText: {
    ':is([aria-pressed="true"], [data-selected]) &': {
      color: "color-mix(in oklab, var(--foreground) 80%, transparent)",
    },
  },
  /** Inline editable field hover tint and focus ring. */
  inlineField: {
    "@media (hover: hover)": {
      ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)" },
    },
    ":focus-within": { borderColor: tokens.ring, backgroundColor: "transparent" },
  },
  /** Destructive range slider fill and thumb ring when invalid. */
  invalidRangeTrack: {
    backgroundImage:
      "linear-gradient( to right, transparent var(--barq-slider-start), var(--destructive) var(--barq-slider-start), var(--destructive) var(--barq-slider-end), transparent var(--barq-slider-end) )",
  },
  invalidRangeThumb: {
    borderColor: tokens.destructive,
    boxShadow: "0 0 0 3px color-mix(in oklab, var(--destructive) 20%, transparent)",
  },
  /** Corner triangle marking a modified spreadsheet cell. */
  dirtyCorner: {
    backgroundImage:
      "linear-gradient(135deg, var(--arc-tone) 0 calc(var(--spacing) * 1.5), transparent 0)",
  },
  /** Selected card state when an inner choice carries `[data-selected]`. */
  hasSelectedCard: {
    ":has(:is([data-selected]))": {
      borderColor: tokens.primary,
      boxShadow: "0 0 0 1px var(--primary)",
      backgroundColor: "color-mix(in oklab, var(--primary) 4%, var(--card))",
    },
    ":is(.dark *):has(:is([data-selected]))": {
      backgroundColor: "color-mix(in oklab, var(--primary) 10%, var(--card))",
    },
  },
  /** The line a drop would land on in a list, drawn while it is the target. */
  dropLine: { height: "2px", "[data-drop-target]": { backgroundColor: tokens.ring } },
  /** A stronger edge under a resting pointer, for a card the whole of which opens something. */
  hoverEdge: {
    "@media (hover: hover)": {
      ":hover": { borderColor: "var(--border-strong, var(--ring))" },
    },
  },
  /** A part a pointer or a finger drags: the grab cursor, and no scrolling or zooming under the finger. */
  draggable: { cursor: "grab", touchAction: "none" },
  /** A column's edge a pointer or a finger drags to resize it, and no scrolling under the finger. */
  resize: { cursor: "col-resize", touchAction: "none" },
  invalid: {
    "[data-invalid]": {
      borderColor: tokens.destructive,
      boxShadow: "0 0 0 3px color-mix(in oklab, var(--destructive) 20%, transparent)",
    },
  },
  /**
   * Shown while the part it sits in is under the pointer or holds focus, or
   * while it is open itself: an item's own actions, a tile's menu.
   */
  reveal: {
    opacity: "0",
    ":is(:hover, :focus-within) > &, &[data-open]": { opacity: "1" },
  },
  /** Faded while it takes no input. */
  disabled: { "[data-disabled]": { opacity: "0.5" } },
  /** Faded where it was picked up, while a drag carries it. */
  dragging: { "[data-dragging]": { opacity: "0.5" } },
});
