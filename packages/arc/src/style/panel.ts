import { arcLayer as arc } from "../layer.ts";
import { gap } from "./gap.ts";
import { layout } from "./layout.ts";
import { place } from "./place.ts";
import { edge, rounded } from "./surface.ts";
import { rhythm, space } from "./tokens.ts";
import { type } from "./type.ts";

/** The inside of a pane, a sheet or a dialog. */
export const panel = {
  /**
   * The bar heading a part: a pane's title, a tab strip, a dialog's title
   * row. A bar tall with its rule inside the box, so what it holds centres on
   * whole pixels and two bars side by side share one line.
   */
  bar: arc(layout.row, layout.noShrink, edge.barRule, {
    boxSizing: "border-box",
    blockSize: rhythm.bar,
  }),
  /** A bar of tabs as tall as the bar is: the scrolling row of them stretched to it. */
  tabStrip: arc({
    "& > [data-slot=responsive-tabs-viewport]": { alignSelf: "stretch", display: "flex" },
  }),
  /** The tabs of such a bar: side by side with nothing between, each as tall as the bar. */
  tabList: arc(place.unpadded, layout.rowStretch, gap[0], {
    height: "100%",
    borderBottomWidth: "0px",
  }),
  /** One of them: square, as tall as the bar, its words the inset from each edge. */
  tab: arc(rounded.none, {
    blockSize: "100%",
    minBlockSize: "0px",
    paddingInline: rhythm.inset,
  }),
  /**
   * The row under a part's bar that filters or acts on what it lists: a bar
   * tall, a filter from the inset, icon buttons out to the edge, ruled off
   * from the rows that scroll under it.
   */
  toolbar: arc(layout.row, layout.noShrink, layout.minZero, edge.barRule, {
    boxSizing: "border-box",
    columnGap: rhythm.gap,
    minBlockSize: rhythm.bar,
    paddingInlineStart: rhythm.inset,
    paddingInlineEnd: rhythm.inset,
    "&:has(> :is(button, [data-slot$=actions], [data-slot$=controls]):last-child)": {
      paddingInlineEnd: rhythm.edge,
    },
    "&:has(> button:first-child)": { paddingInlineStart: rhythm.edge },
  }),
  /**
   * The room a block keeps inside a part: the inset each side and two steps
   * above and below. A form, a paragraph, an account's card, and what a part
   * says while it holds nothing, which starts where its first row would
   * rather than centred on no line at all.
   */
  padded: arc({ paddingInline: rhythm.inset, paddingBlock: space.x2 }),
  /** A line of quiet words on the inset: what a list says while it holds nothing, a count, a hint. */
  note: arc(type.meta, { paddingInline: rhythm.inset, paddingBlock: space.x1_5 }),
  /** Its body: the room left, scrolling by itself, the page not scrolled past it. */
  body: arc(layout.column, layout.minZeroBlock, layout.grow, gap[4], layout.scrollBlock),
  /** Its foot of actions: in a row from the end, clear of a phone's home indicator. */
  footer: arc(layout.row, layout.wrap, layout.end, edge.top, {
    paddingBlockStart: space.x4,
    paddingBlockEnd: "max(calc(var(--spacing) * 4), env(safe-area-inset-bottom))",
  }),
};
