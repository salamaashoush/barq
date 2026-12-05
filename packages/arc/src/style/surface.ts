import { box } from "@barqjs/ui/shared-box";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { bg, fg } from "./colour.ts";
import { radius } from "./tokens.ts";

/** Edges, each in the theme's border colour. */
export const edge = {
  /** All four, on ui's `box.border`. */
  all: arc(box.border, { borderColor: tokens.border }),
  /** The width and the colour, keeping whatever style the element has: a dashed frame stays dashed. */
  frame: arc({ borderWidth: "1px", borderColor: tokens.border }),
  /** An input's edge, which is a different token. */
  input: arc(box.border, { borderColor: tokens.input }),
  top: arc({
    borderBlockStartWidth: "1px",
    borderBlockStartStyle: "solid",
    borderBlockStartColor: tokens.border,
  }),
  bottom: arc({
    borderBlockEndWidth: "1px",
    borderBlockEndStyle: "solid",
    borderBlockEndColor: tokens.border,
  }),
  start: arc({
    borderInlineStartWidth: "1px",
    borderInlineStartStyle: "solid",
    borderInlineStartColor: tokens.border,
  }),
  end: arc({
    borderInlineEndWidth: "1px",
    borderInlineEndStyle: "solid",
    borderInlineEndColor: tokens.border,
  }),
  none: arc({ borderWidth: "0px" }),
  /** In the tone an ancestor chose with `tone.*`, for a box drawn in it. */
  tone: arc({ borderColor: "color-mix(in oklab, var(--arc-tone) 32%, transparent)" }),
  /** Bottom border tinted with the active tone: full-width banners. */
  toneBottom: arc({ borderBlockEndColor: "color-mix(in oklab, var(--arc-tone) 32%, transparent)" }),
  /** Solid tone border: active markers and selected chips. */
  toneSolid: arc({ borderColor: "var(--arc-tone)" }),
  /** Destructive border colour for invalid containers. */
  destructive: arc({ borderColor: tokens.destructive }),
  /** Subtle destructive border for invalid card groups. */
  destructiveSubtle: arc({
    borderColor: "color-mix(in oklab, var(--destructive) 55%, transparent)",
  }),
  /** Stronger border colour for elevated badges over photography. */
  strong: arc({ borderColor: "var(--border-strong, var(--border))" }),
  /** Inset bottom hairline that stays visible under sticky table/grid headers. */
  stickyRule: arc({ boxShadow: "inset 0 -1px 0 var(--border)" }),
  /**
   * A bar's rule drawn inside its box, so the bar is exactly its height and
   * what it holds centres on whole pixels: a border takes a pixel from the
   * content and leaves a 24px control half a pixel off centre.
   */
  barRule: arc({ boxShadow: "inset 0 -1px 0 var(--border)" }),
  /**
   * A hairline inside the box, in the text colour faintly: what keeps a
   * white logo's shape on a white card, a tile's on any fill.
   */
  inner: arc({
    boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--foreground) 10%, transparent)",
  }),
  /** Highlighted with the brand's primary colour: a selected card or featured plan. */
  primaryRing: arc({ borderColor: tokens.primary, boxShadow: "0 0 0 1px var(--primary)" }),
  /** Inset brand outline for a cell inside a divided grid: an awarded rubric level. */
  primaryInset: arc({ boxShadow: "inset 0 0 0 2px var(--primary)" }),
  /** Top brand bar inside a divided grid cell: an awarded rubric level. */
  primaryAward: arc({ boxShadow: "inset 0 3px 0 0 var(--primary)" }),
};

/** Corners. */
export const rounded = arc.create({
  xs: { borderRadius: radius.xs },
  sm: { borderRadius: radius.sm },
  md: { borderRadius: radius.md },
  lg: { borderRadius: radius.lg },
  xl: { borderRadius: radius.xl },
  full: { borderRadius: radius.full },
  none: { borderRadius: "0px" },
  /** Square start corners for items flush against a start-edge indicator rail. */
  flushStart: { borderStartStartRadius: "0px", borderEndStartRadius: "0px" },
  inherit: { borderRadius: "inherit" },
});

/** Lift off the page. */
export const elevation = arc.create({
  raised: { boxShadow: "0 10px 15px -3px var(--shadow-color, rgb(0 0 0 / 0.1))" },
});

/** Surfaces: a box with a fill, an edge and a corner that belong together. */
export const surface = {
  /** A card's: its fill and text, an edge, the large corner. */
  card: arc(edge.all, rounded.lg, bg.card, fg.card, { "--arc-surface": tokens.card }),
  /** A selected card across pickers: crisp primary ring plus subtle brand tint, light and dark. */
  selectedCard: arc(edge.primaryRing, {
    backgroundColor: "color-mix(in oklab, var(--primary) 4%, var(--card))",
    ":is(.dark *)": {
      backgroundColor: "color-mix(in oklab, var(--primary) 10%, var(--card))",
    },
  }),
  /** Below the page: a well, a code block, a table's header. */
  sunken: arc({ backgroundColor: "var(--sunken, var(--muted))" }),
  /** The edge alone, in the large corner. */
  bordered: arc(edge.all, rounded.lg),
  /** Over the page: a popover's fill, an edge and a shadow. */
  elevated: arc(edge.all, rounded.lg, bg.popover, fg.popover, elevation.raised),
  /** Over a picture or a video: a dark scrim with white text, a caption or a control on a call's tile. */
  onMedia: arc({ backgroundColor: "color-mix(in oklab, black 55%, transparent)", color: "white" }),
  /** The scrim behind a modal. */
  overlay: arc({ backgroundColor: "var(--overlay)" }),
  /** High-contrast paper backing for scannable optical codes (QR) in any theme. */
  optical: arc({ backgroundColor: "#ffffff", color: "#111111" }),
  /** Translucent brand mark over photography, such as a focal-point pin. */
  primaryPin: arc({ backgroundColor: "color-mix(in oklab, var(--primary) 45%, transparent)" }),
};
