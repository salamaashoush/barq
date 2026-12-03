import { arcLayer as arc, layout } from "@barqjs/arc/style";

export { codeFlush, codeFrame, codeSurface, staticCode } from "@barqjs/arc/style";

/** Between the sizes the caller set, scrolling past the larger. */
const scroller = arc({
  minHeight: "var(--code-min-height, auto)",
  maxHeight: "var(--code-max-height, none)",
  overflow: "auto",
});

/** Where a diff's editors sit: one column, a rule between the two sides. */
export const diffHost = arc(layout.column, layout.growAuto, scroller, {
  "& .cm-mergeView": { flex: "1 1 auto" },
  "& .cm-mergeViewEditor + .cm-mergeViewEditor, & .cm-merge-revert + .cm-mergeViewEditor": {
    borderInlineStart: "1px solid var(--border)",
  },
});
