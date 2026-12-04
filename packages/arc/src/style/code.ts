import { arcLayer as arc } from "../layer.ts";
import { fg } from "./colour.ts";
import { focus } from "./focus.ts";
import { interaction } from "./interaction.ts";
import { layout } from "./layout.ts";
import { motion } from "./motion.ts";
import { edge, rounded } from "./surface.ts";
import { type } from "./type.ts";

/** Syntax token colours; each token class is its own group so the stylesheet order never warns under BARQ033. */
const codeTokens = arc.create({
  keyword: { "& .tok-keyword": { color: "var(--code-keyword)" } },
  string: { "& .tok-string": { color: "var(--code-string)" } },
  number: { "& .tok-number": { color: "var(--code-number)" } },
  fn: { "& .tok-function": { color: "var(--code-function)" } },
  property: { "& .tok-property": { color: "var(--code-property)" } },
  type: { "& .tok-type": { color: "var(--code-type)" } },
  tag: { "& .tok-tag": { color: "var(--code-tag)" } },
  comment: { "& .tok-comment": { color: "var(--faint-foreground)", fontStyle: "italic" } },
  punctuation: { "& .tok-punctuation": { color: "var(--muted-foreground)" } },
  heading: {
    "& .tok-heading": { color: "var(--code-function)", fontWeight: "var(--font-weight-semibold)" },
  },
  strong: { "& .tok-strong": { fontWeight: "var(--font-weight-semibold)" } },
  emphasis: { "& .tok-emphasis": { fontStyle: "italic" } },
  link: { "& .tok-link": { color: "var(--link)", textDecorationLine: "underline" } },
  inserted: { "& .tok-inserted": { color: "var(--success-foreground)" } },
  deleted: { "& .tok-deleted": { color: "var(--danger-foreground)" } },
  invalid: { "& .tok-invalid": { color: "var(--danger-foreground)" } },
});

/**
 * The metrics and colours every code surface shares, as custom properties.
 *
 * The editor's theme and the static renderer both read these, so the markup a
 * server writes has the editor's line height, padding and gutter, and the
 * editor that takes it over moves nothing. The colours are arc's tokens, so
 * light, dark and an app's own values follow the theme with no reconfigure.
 */
export const codeSurface = arc(
  type.mono,
  fg.default,
  codeTokens.keyword,
  codeTokens.string,
  codeTokens.number,
  codeTokens.fn,
  codeTokens.property,
  codeTokens.type,
  codeTokens.tag,
  codeTokens.comment,
  codeTokens.punctuation,
  codeTokens.heading,
  codeTokens.strong,
  codeTokens.emphasis,
  codeTokens.link,
  codeTokens.inserted,
  codeTokens.deleted,
  codeTokens.invalid,
  {
    "--code-font-size": "0.8125rem",
    "--code-line-height": "1.25rem",
    "--code-pad-y": "0.5rem",
    "--code-pad-x": "0.75rem",
    "--code-gutter-min": "2rem",
    "--code-gutter-pad-start": "0.75rem",
    "--code-gutter-pad-end": "0.25rem",
    "--code-gutter-width":
      "max(var(--code-gutter-min), calc(var(--code-digits, 2) * 1ch + var(--code-gutter-pad-start) + var(--code-gutter-pad-end)))",
    "--code-fold-width": "1rem",
    fontSize: "var(--code-font-size)",
    lineHeight: "var(--code-line-height)",
    "& [data-mark]": {
      position: "relative",
      backgroundColor: "var(--code-mark-fill)",
    },
    "& [data-mark]::after": {
      content: '"" / attr(data-mark-label)',
      position: "absolute",
      insetBlock: "0",
      insetInlineStart: "0",
      width: "2px",
      backgroundColor: "var(--code-mark-rule)",
    },
    "& [data-mark=neutral]": {
      "--code-mark-fill": "color-mix(in oklab, var(--primary) 10%, transparent)",
      "--code-mark-rule": "var(--primary)",
    },
    "& [data-mark=danger]": {
      "--code-mark-fill": "var(--danger-subtle)",
      "--code-mark-rule": "var(--danger)",
    },
    "& [data-mark=warning]": {
      "--code-mark-fill": "var(--warning-subtle)",
      "--code-mark-rule": "var(--warning)",
    },
    "& [data-mark=info]": {
      "--code-mark-fill": "var(--info-subtle)",
      "--code-mark-rule": "var(--info)",
    },
    "& [data-mark=success]": {
      "--code-mark-fill": "var(--success-subtle)",
      "--code-mark-rule": "var(--success)",
    },
  },
);

/** Between the sizes the caller set, scrolling past the larger. */
const scroller = arc({
  minHeight: "var(--code-min-height, auto)",
  maxHeight: "var(--code-max-height, none)",
  overflow: "auto",
});

const staticCodeLines = arc.create({
  numbered: {
    "&[data-numbered] [data-line]": {
      counterIncrement: "code-line",
      paddingInlineStart: "calc(var(--code-gutter-width) + var(--code-pad-x))",
    },
  },
  folding: {
    "&[data-folding] [data-line]": {
      paddingInlineStart: "calc(var(--code-fold-width) + var(--code-pad-x))",
    },
  },
  numberedFolding: {
    "&[data-numbered][data-folding] [data-line]": {
      paddingInlineStart:
        "calc(var(--code-gutter-width) + var(--code-fold-width) + var(--code-pad-x))",
    },
  },
  prompt: {
    "& [data-line][data-prompt]": {
      paddingInlineStart: "calc(var(--code-pad-x) + 2ch)",
    },
  },
  continued: {
    "& [data-line][data-continued], & [data-line][data-output]": {
      paddingInlineStart: "calc(var(--code-pad-x) + 2ch)",
    },
  },
});

/**
 * The static rendering: a `<pre>` of `highlightHtml` lines that sits where
 * the editor will, line for line. Each line is an inline block so a copy of
 * the text keeps its newlines, and a line number is generated content, which
 * a copy leaves out and a screen reader skips.
 */
export const staticCode = arc(
  layout.flush,
  scroller,
  staticCodeLines.numbered,
  staticCodeLines.folding,
  staticCodeLines.numberedFolding,
  staticCodeLines.prompt,
  staticCodeLines.continued,
  {
    boxSizing: "border-box",
    paddingBlock: "var(--code-pad-y)",
    fontFamily: "inherit",
    whiteSpace: "pre",
    tabSize: "var(--code-tab-size, 4)",
    counterReset: "code-line var(--code-line-start, 0)",
    "&[data-wrap]": {
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
    "& [data-line]": {
      display: "inline-block",
      position: "relative",
      boxSizing: "border-box",
      width: "100%",
      minHeight: "var(--code-line-height)",
      verticalAlign: "top",
      paddingInline: "var(--code-pad-x)",
    },
    "&[data-numbered] [data-mark]::before": {
      color: "var(--code-mark-rule)",
      fontWeight: "var(--font-weight-semibold)",
    },
    "& [data-prompt]::before": {
      content: 'attr(data-prompt) / ""',
      position: "absolute",
      insetInlineStart: "var(--code-pad-x)",
      color: "var(--faint-foreground)",
      userSelect: "none",
    },
    "& [data-output]": {
      color: "var(--muted-foreground)",
    },
    "&[data-numbered] [data-line]::before": {
      content: 'counter(code-line) / ""',
      position: "absolute",
      insetInlineStart: "0",
      boxSizing: "border-box",
      width: "var(--code-gutter-width)",
      paddingInlineStart: "var(--code-gutter-pad-start)",
      paddingInlineEnd: "var(--code-gutter-pad-end)",
      textAlign: "end",
      color: "var(--faint-foreground)",
      fontStyle: "normal",
      userSelect: "none",
    },
    "& [data-placeholder]": {
      color: "var(--faint-foreground)",
    },
  },
);

/** The box an editor sits in with no edge of its own: a pane that already has one. */
export const codeFlush = arc(layout.relative, layout.column, layout.minZero, {
  // The editor's sticky gutter paints this too, so code scrolled sideways
  // passes under the line numbers instead of showing through them.
  "--code-surface": "var(--background)",
  backgroundColor: "var(--code-surface)",
  overflow: "hidden",
  "&[data-readonly]": {
    "--code-surface": "var(--sunken)",
  },
  "& > .cm-editor, & > [data-slot=code-editor-host] > .cm-editor": {
    flex: "1 1 auto",
    minHeight: "0px",
  },
});

/** The box an editor or a diff sits in: an input's border, focus ring and invalid state. */
export const codeFrame = arc(
  codeFlush,
  edge.input,
  rounded.md,
  focus.within,
  interaction.invalid,
  motion.colours,
  {
    "&[data-invalid]:focus-within": {
      boxShadow: "0 0 0 3px color-mix(in oklab, var(--destructive) 20%, transparent)",
    },
  },
);

function cssLength(value: string | number): string {
  return typeof value === "number" ? `${String(value)}px` : value;
}

export interface CodeSizes {
  minHeight?: string | number | undefined;
  maxHeight?: string | number | undefined;
  tabSize?: number | undefined;
}

/** The custom properties a code surface sizes itself by, for its `style`. */
export function codeVars(sizes: CodeSizes): Record<string, string> {
  const vars: Record<string, string> = {};
  if (sizes.minHeight !== undefined) vars["--code-min-height"] = cssLength(sizes.minHeight);
  if (sizes.maxHeight !== undefined) vars["--code-max-height"] = cssLength(sizes.maxHeight);
  if (sizes.tabSize !== undefined) vars["--code-tab-size"] = String(sizes.tabSize);
  return vars;
}
