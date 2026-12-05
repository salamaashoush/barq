/**
 * What the wallet parts share: one row, one grouped card, one tag, and the
 * sizes they are cut to. Each size is a multiple of `--spacing`, so a dense
 * region (an editor's title bar) and a roomy one (a page a customer reads)
 * draw the same parts at their own scale.
 */

import {
  arcLayer as arc,
  fg,
  focus,
  gap,
  grouped,
  layout,
  motion,
  rounded,
  space,
  truncate,
  type,
} from "@barqjs/arc/style";
import { on } from "@barqjs/ui/conditions";
import { tokens } from "@barqjs/ui/theme/tokens";

/** A filled tint that reads on a card, a popover and a sheet, light or dark. */
const TINT = "color-mix(in oklab, var(--foreground) 5%, transparent)";
const TINT_HOVER = "color-mix(in oklab, var(--foreground) 9%, transparent)";

export const size = {
  /** A wallet's icon in a row, and an account's mark beside two lines. */
  mark: space.x10,
  /** The same beside one line: a menu's account rows. */
  markSmall: space.x7,
  /** The one icon a view is about: the wallet being opened. */
  stage: space.x16,
  /** A row someone chooses: a wallet, an account. */
  row: space.x14,
} as const;

export const kit = {
  /**
   * A row that is a choice: filled at rest so it reads as pressable before a
   * pointer reaches it, a shade deeper under one, and a hair smaller while
   * pressed.
   */
  choice: arc(layout.row, gap[3], layout.fill, layout.minZero, rounded.lg, motion.colours, {
    minBlockSize: size.row,
    paddingInline: space.x3,
    paddingBlock: space.x2,
    backgroundColor: TINT,
    textAlign: "start",
    cursor: "pointer",
    [on.hover]: { "[data-hovered]": { backgroundColor: TINT_HOVER } },
    "[data-pressed]": { backgroundColor: TINT_HOVER },
    "[data-disabled]": { cursor: "default", opacity: "0.5" },
  }),
  /** The same row with no fill at rest: a choice that is not the one to make first. */
  choiceQuiet: arc({ backgroundColor: "transparent" }),
  /** A row's two lines, cut where they run out. */
  lines: arc(layout.column, layout.grow, layout.minZero, { gap: "1px" }),
  title: arc(type.label, truncate),
  detail: arc(type.meta, truncate),
  /** A word at a row's end: Recent, Installed. */
  tag: arc(type.caption, type.medium, fg.muted, rounded.full, layout.noShrink, layout.nowrap, {
    paddingInline: space.x2,
    paddingBlock: "1px",
    backgroundColor: TINT,
  }),
  tagAccent: arc({
    color: tokens.primary,
    backgroundColor: "color-mix(in oklab, var(--primary) 12%, transparent)",
  }),
  /** Rows that belong together, in one card ruled between them. */
  group: grouped.card,
  /** One row of such a card: what it is at the start, its value at the end. */
  fact: grouped.row,
  factTerm: grouped.term,
  factValue: grouped.value,
  /** A group's name over it. */
  section: arc(type.section),
  /** A bare button the size of its content, ringed on keyboard focus. */
  plain: arc(focus.slot, motion.colours, {
    appearance: "none",
    borderWidth: "0px",
    backgroundColor: "transparent",
    padding: "0px",
    margin: "0px",
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
    color: "inherit",
    cursor: "pointer",
  }),
};
