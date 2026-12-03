/** An icon inside a control, which the control sizes and colours. */

import { layer } from "@barqjs/css";

const ui = layer("barq.ui");

export const icon = ui.create({
  /** Not a press target, and not squeezed. */
  plain: {
    "& svg": { pointerEvents: "none", flexShrink: "0" },
  },

  /**
   * `size-4` on an icon that has not been given a size of its own.
   *
   * shadcn's `[&_svg:not([class*='size-'])]:size-4`, which is how a caller
   * overrides it: any `size-*` class on the icon takes the rule out.
   */
  sized: {
    '& svg:not([class*="size-"])': {
      width: "calc(var(--spacing) * 4)",
      height: "calc(var(--spacing) * 4)",
    },
  },

  /**
   * An icon that points (a chevron, an arrow, a "next"), turned to face the
   * reading direction. Worn by the icon itself; one that shows a thing rather
   * than a direction (a clock, a check) is the same either way.
   */
  directional: {
    ":dir(rtl)": { rotate: "180deg" },
  },

  /**
   * An icon with asymmetric left-to-right chrome (a sidebar panel, a reply
   * glyph) that mirrors horizontally in RTL without turning upside down.
   */
  mirrored: {
    ":dir(rtl)": { scale: "-1 1" },
  },

  /** And the colour, on the same terms. */
  muted: {
    '& svg:not([class*="text-"])': { color: "var(--muted-foreground)" },
  },
});
