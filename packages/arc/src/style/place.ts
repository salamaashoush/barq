import { arcLayer as arc } from "../layer.ts";
import { space, zIndex } from "./tokens.ts";

const pos = arc.create({
  absolute: { position: "absolute" },
  unselectable: { userSelect: "none" },
});

/**
 * Where a part sits and how big it is, for the arrangements several parts
 * share: a layer over its positioned parent, a control centred on its edge,
 * a box that takes the whole of its parent or the whole screen.
 */
export const place = {
  /** Over the whole of its positioned parent: a placeholder, a fallback, a centred figure. */
  cover: arc(pos.absolute, { inset: "0" }),
  /** Held halfway down its positioned parent: a control at one edge of a field or a stage. */
  middle: arc(pos.absolute, { top: "50%", translate: "0 -50%" }),
  /** A picture or a video filling its frame, cropped to it: a card's cover, a thumbnail. */
  media: arc({
    '& > :is(img, video, picture, [data-slot="image"])': {
      display: "block",
      width: "100%",
      height: "100%",
      objectFit: "cover",
    },
  }),
  /** The whole of its parent's box, both ways: an image in its frame. */
  fill: arc({ width: "100%", height: "100%" }),
  /** A block across its parent: an SVG or an image laid out as a line. */
  block: arc({ display: "block", width: "100%" }),
  /** The whole screen, whatever its toolbars: a full-screen dialog. */
  screen: arc({ width: "100vw", maxWidth: "100vw", height: "100dvh", maxHeight: "100dvh" }),
  /** Across its positioned parent, at a height the caller sets: a row a list places itself. */
  across: arc(pos.absolute, { insetInline: "0" }),
  /** The room a cell or a line of text keeps from its edges: a table's cell, an editor's text. */
  padded: arc({ paddingInline: space.x3, paddingBlock: space.x2 }),
  /** The same across a thin strip: a status line, a header above an editor. */
  paddedStrip: arc({ paddingInline: space.x3, paddingBlock: space.x1_5 }),
  /** The room one line of a list keeps: a message, the line where the unread ones start. */
  paddedLine: arc({ paddingInline: space.x3, paddingBlock: space.x1 }),
  /** The room a compact list row keeps: notifications, option group triggers. */
  paddedItem: arc({ paddingInline: space.x3, paddingBlock: space.x2_5 }),
  /** The room a pill or tooltip keeps: presence pills, uptime tooltips. */
  paddedPill: arc({ paddingInline: space.x2_5, paddingBlock: space.x1_5 }),
  /** The room an inline chip or editable value keeps. */
  paddedChip: arc({ paddingInline: space.x1_5, paddingBlock: space.x0_5 }),
  /** The room the bar heading a pane keeps: a docked panel's title row, a conversation's header. */
  paddedBar: arc({ paddingInline: space.x4, paddingBlock: space.x2 }),
  /** The wide inset of a card or a sheet read on its own: its sides, five steps in. */
  insetWide: arc({ paddingInline: space.x5 }),
  /** Generous room for a rubric cell, summary bar, or lightbox caption. */
  paddedSection: arc({ paddingInline: space.x4, paddingBlock: space.x3 }),
  /** Block-axis padding for compact rows and headers. */
  paddedBlock: arc({ paddingBlock: space.x2 }),
  /** Block-axis padding for roomy rows and headers. */
  paddedBlockLg: arc({ paddingBlock: space.x3 }),
  /** Generous centred well padding: file drop zones, QR verification cards. */
  paddedWell: arc({ padding: space.x6, textAlign: "center" }),
  /** Stacked list row separated from its previous sibling by a 1px hairline rule. */
  dividedItem: arc({
    paddingBlock: space.x3,
    "& + &": { borderBlockStart: "1px solid var(--border)" },
  }),
  /** No padding: a part whose content sets its size. */
  unpadded: arc({ padding: "0px" }),
  /** No block-axis padding: inline controls inside a bordered frame. */
  unpaddedBlock: arc({ paddingBlock: "0px" }),
  /** Over its positioned parent and out of the way: the pointer passes through it and it is never selected. */
  passive: arc(pos.absolute, pos.unselectable, { pointerEvents: "none" }),
  /** Interactive drag/pan canvas: suppresses touch scrolling and text selection. */
  stage: arc(pos.unselectable, { touchAction: "none" }),
  /** Pinned near the top corner inside a relative frame: badges, checkboxes. */
  topInset: arc(pos.absolute, { insetBlockStart: space.x2 }),
  /** Pinned above media content inside a relative frame. */
  pinnedOverlay: arc(pos.absolute, { zIndex: "1" }),
  /** Kept a step in from the bottom corner at the end of the line: a jump button, a floating window. */
  endCorner: arc({ insetBlockEnd: space.x4, insetInlineEnd: space.x4 }),
  /** Over its positioned parent at the top corner at the end of the line: a copy button, a card's remove. */
  topEnd: arc(pos.absolute, { insetBlockStart: space.x1, insetInlineEnd: space.x1 }),
  /** Fixed over the whole page, on the overlay's layer: a spotlight, a floating window. */
  floating: arc({ position: "fixed", zIndex: zIndex.overlay }),
  /** An `::after` drawn over its positioned parent, for a part that adds a mark or a hit area of its own. */
  afterLayer: arc({ "::after": { content: '""', position: "absolute" } }),
};
