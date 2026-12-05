import { on } from "@barqjs/ui/conditions";

import { arcLayer as arc } from "../layer.ts";
import { rhythm, space, zIndex } from "./tokens.ts";

/** The single declarations the layout treatments are made of. */
const flow = arc.create({
  flex: { display: "flex" },
  inlineFlex: { display: "inline-flex" },
  grid: { display: "grid" },
  alignCentre: { alignItems: "center" },
  alignStart: { alignItems: "flex-start" },
  alignGridStart: { alignItems: "start" },
  alignStretch: { alignItems: "stretch" },
  justifyCentre: { justifyContent: "center" },
  row: { flexDirection: "row" },
  column: { flexDirection: "column" },
  lineClamp: { display: "-webkit-box", overflow: "hidden", "-webkit-box-orient": "vertical" },
});

/** Flow: rows, columns and what a child does inside one. */
export const layout = {
  /** Children side by side, centred on the cross axis. */
  row: arc(flow.flex, flow.row, flow.alignCentre),
  /** Children side by side, aligned at the start of the cross axis. */
  rowStart: arc(flow.flex, flow.row, flow.alignStart),
  /** Children side by side, each as tall as the row. */
  rowStretch: arc(flow.flex, flow.row, flow.alignStretch),
  /** The same, inside a line of text. */
  inlineRow: arc(flow.inlineFlex, flow.row, flow.alignCentre),
  column: arc(flow.flex, flow.column),
  /** Stacked vertically, centred on the cross axis. */
  columnCentre: arc(flow.flex, flow.column, flow.alignCentre),
  /** Stacked vertically, stretched across the cross axis. */
  columnStretch: arc(flow.flex, flow.column, flow.alignStretch),
  /** Centred both ways. */
  centre: arc(flow.flex, flow.alignCentre, flow.justifyCentre),
  inlineCentre: arc(flow.inlineFlex, flow.alignCentre, flow.justifyCentre),
  between: arc({ justifyContent: "space-between" }),
  end: arc({ justifyContent: "flex-end" }),
  wrap: arc({ flexWrap: "wrap" }),
  /** Takes the room left in its row or column. */
  grow: arc({ flex: "1" }),
  /** Grows into the room left, from its own content size. */
  growAuto: arc({ flex: "1 1 auto" }),
  noShrink: arc({ flexShrink: "0" }),
  /** Pushed to the end of its row, whatever the reading direction. */
  pushEnd: arc({ marginInlineStart: "auto" }),
  /** Pushed to the start of its row and vertically centred: a status beside footer buttons. */
  selfCentreEnd: arc({ marginInlineEnd: "auto", alignSelf: "center" }),
  /** Keeps an action button sized to its content at the start of a stack. */
  selfStart: arc({ alignSelf: "flex-start", width: "auto" }),
  /** Pushed to the bottom of a card or tile column with breathing room above it. */
  pushFooter: arc({ marginBlockStart: "auto", paddingBlockStart: space.x2 }),
  /** Lets a flex or grid child shrink below its content, so text inside can truncate. */
  minZero: arc({ minWidth: "0px" }),
  minZeroBlock: arc({ minHeight: "0px" }),
  fill: arc({ width: "100%" }),
  /** Sized to its content without overflowing its parent. */
  fitWidth: arc({ width: "fit-content", maxWidth: "100%" }),
  /** At least as wide as its container, expanding for wide tables or strips. */
  minFullWidth: arc({ minWidth: "100%", width: "max-content" }),
  /** Reading-direction start alignment. */
  startAlign: arc({ textAlign: "start" }),
  /** Centred text alignment. */
  centreAlign: arc({ textAlign: "center" }),
  /** Full-width control aligned to the reading start. */
  fillStart: arc({ width: "100%", textAlign: "start" }),
  /** Cut at the box with an ellipsis, where text that does not wrap runs out. */
  clip: arc({ overflow: "hidden", textOverflow: "ellipsis" }),
  // `text-wrap` sets the same wrapping `white-space` does, so a `pretty` or
  // `balance` composed before it would undo `nowrap`: this says both.
  nowrap: arc({ whiteSpace: "nowrap", textWrap: "nowrap" }),
  clamp2: arc(flow.lineClamp, { "-webkit-line-clamp": "2" }),
  clamp3: arc(flow.lineClamp, { "-webkit-line-clamp": "3" }),
  /** An element's own margin gone: a heading or a paragraph placed by its parent's gap. */
  flush: arc({ margin: "0" }),
  /** A grid whose cells line up on their first line of text: terms beside values, labels beside controls. */
  baselineGrid: arc(flow.grid, { alignItems: "baseline" }),
  /** A grid whose cells sit centred on their block axis: table rows, key-value rows, checklist rows. */
  gridRow: arc(flow.grid, flow.alignCentre),
  /** A grid whose columns align at the top of each track: docs and settings layouts. */
  gridStart: arc(flow.grid, flow.alignGridStart),
  /** A grid with 1px hairline dividers painted by the container background. */
  gridDivided: arc(flow.grid, { gap: "1px", backgroundColor: "var(--border)" }),
  /** Seven equal columns for a week strip or month calendar grid. */
  weekGrid: arc(flow.grid, { gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }),
  /** One grid track as wide as its parent and no wider, so a long line inside wraps or scrolls in place. */
  track: arc(flow.grid, { gridTemplateColumns: "minmax(0, 1fr)" }),
  /** Lifted one stacking step above siblings (stretched link actions, active badges). */
  raised: arc({ zIndex: "1" }),
  /** A query container, for what is laid out by `on.cq*`. */
  container: arc({ containerType: "inline-size" }),
  /** Left out until its query container reaches the `sm` step: a row's secondary detail. */
  fromCqSm: arc({ display: "none", [on.cqSm]: { display: "block" } }),
  /** Scrolls by itself along the block axis, the page not scrolled past it. */
  scrollBlock: arc({ overflowY: "auto", overscrollBehavior: "contain" }),
  /** Scrolls sideways by itself with no bar drawn: a strip of tabs or stages wider than its box. */
  scrollInline: arc({ overflowX: "auto", scrollbarWidth: "none" }),
  relative: arc({ position: "relative" }),
  /** Held at the top of its scroller, over what scrolls under it. */
  sticky: arc({ position: "sticky", zIndex: zIndex.sticky }),
  /** Centred in its parent's width, no wider than the parent. */
  centred: arc({ marginInline: "auto", width: "100%" }),
};

/** One line, cut with an ellipsis. */
export const truncate = arc(layout.clip, layout.nowrap);

/**
 * An icon a part draws beside its text, sized and kept from shrinking. Each
 * is a whole pixel at every density, so a glyph is never drawn across two.
 */
export const glyph = arc.create({
  sm: {
    "& > svg": {
      width: "round(calc(var(--spacing) * 3.5), 1px)",
      height: "round(calc(var(--spacing) * 3.5), 1px)",
      flexShrink: "0",
    },
  },
  md: { "& > svg": { width: rhythm.icon, height: rhythm.icon, flexShrink: "0" } },
  lg: {
    "& > svg": {
      width: "round(calc(var(--spacing) * 6), 1px)",
      height: "round(calc(var(--spacing) * 6), 1px)",
      flexShrink: "0",
    },
  },
});

/**
 * A square on the spacing scale, for a part drawn at a fixed size: a swatch,
 * a star, a thumb, an icon button that is not one of ui's.
 */
export const square = arc.create({
  x2: { width: space.x2, height: space.x2 },
  x3_5: { inlineSize: space.x3_5, blockSize: space.x3_5 },
  x4: { width: space.x4, height: space.x4 },
  x5: { width: space.x5, height: space.x5 },
  x6: { width: space.x6, height: space.x6 },
  x7: { width: space.x7, height: space.x7 },
  x8: { width: space.x8, height: space.x8 },
  x10: { inlineSize: space.x10, blockSize: space.x10 },
  x12: { inlineSize: space.x12, blockSize: space.x12 },
  /** A glyph's box: what leads or ends a row, whether or not anything is drawn in it. */
  icon: { inlineSize: rhythm.icon, blockSize: rhythm.icon },
});

/** A `<ul>` or `<ol>` laid out by its parent: no bullets, no indent, no margin. */
export const plainList = arc(layout.flush, { padding: "0px", listStyle: "none" });

/** Compact 18px pill/keycap sizing, shared by small indicators, anchored counts, and small shortcuts. */
export const compactPill = arc({
  minWidth: "1.125rem",
  height: "1.125rem",
  fontSize: "0.6875rem",
});
