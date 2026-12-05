import { arcLayer as arc } from "../layer.ts";
import { rhythm, space } from "./tokens.ts";

/** From a floating list's edge to its rows, as ui's menus keep. */
const PAD = "4px";
/** A row's own inline padding there, which puts its words on the inset. */
const ROW_INSET = `calc(${rhythm.inset} - ${PAD})`;

/** A palette's list at its tallest: fourteen rows and the list's own padding, so the last row shown is whole. */
export const menuListHeight = `min(calc(${rhythm.listRow} * 14 + ${PAD} * 2), calc(100dvh - 12rem))`;

/**
 * ui's Command on the rhythm, for the palette and every picker: a filter a
 * bar tall, groups named as a pane names its sections, rows a row tall with
 * their words on the inset.
 */
export const menu = {
  command: arc({
    "&[data-slot=command], & [data-slot=command]": { padding: "0px" },
    "& [data-slot=command-input-wrapper]": {
      boxSizing: "border-box",
      height: rhythm.bar,
      padding: "0px",
      paddingInline: rhythm.inset,
      gap: space.x1_5,
      borderBottomWidth: "0px",
      boxShadow: "inset 0 -1px 0 var(--border)",
    },
    "& [data-slot=command-input-icon]": { width: rhythm.icon, height: rhythm.icon },
    "& [data-slot=command-input]": { height: "100%", paddingBlock: "0px" },
    "& [data-slot=command-list]": { padding: PAD, scrollPaddingBlock: PAD },
    "& [data-slot=command-group]": { padding: "0px" },
    "& [data-slot=command-group-label]": {
      display: "flex",
      alignItems: "center",
      minBlockSize: rhythm.row,
      paddingBlock: "0px",
      paddingInline: ROW_INSET,
      fontSize: "0.6875rem",
      lineHeight: "1rem",
      fontWeight: "var(--font-weight-semibold)",
      letterSpacing: "0.06em",
      textTransform: "uppercase",
    },
    "& [data-slot=command-list] [role=option]": {
      minBlockSize: rhythm.listRow,
      paddingBlock: "2px",
      paddingInline: ROW_INSET,
      gap: space.x1_5,
    },
    "& [data-slot=command-empty]": {
      paddingBlock: space.x1_5,
      paddingInline: ROW_INSET,
      textAlign: "start",
    },
  }),
  /** The strip of actions under a floating list: the list's own padding, ruled off from it. */
  footer: arc({
    display: "flex",
    flexWrap: "wrap",
    gap: "2px",
    padding: PAD,
    borderBlockStart: "1px solid var(--border)",
    "& > :is(button, a)": {
      justifyContent: "flex-start",
      blockSize: rhythm.listRow,
      paddingInline: ROW_INSET,
    },
  }),
};
