import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { fg } from "./colour.ts";
import { gap } from "./gap.ts";
import { layout } from "./layout.ts";
import { place } from "./place.ts";
import { edge, rounded } from "./surface.ts";
import { space } from "./tokens.ts";
import { type } from "./type.ts";

/**
 * Rows that belong together, as a settings screen or a payment sheet draws
 * them: one card with a rule between its rows, each row naming a thing at
 * its start and giving its value at its end.
 */
export const grouped = {
  card: arc(layout.column, edge.all, rounded.lg, {
    overflow: "hidden",
    "& > * + *": { borderBlockStart: `1px solid ${tokens.border}` },
  }),
  row: arc(layout.row, layout.between, gap[3], layout.minZero, place.paddedStrip, {
    minBlockSize: space.x10,
  }),
  term: arc(type.sm, fg.muted, layout.noShrink),
  value: arc(type.sm, layout.minZero, layout.inlineRow, gap[1.5], { textAlign: "end" }),
};
