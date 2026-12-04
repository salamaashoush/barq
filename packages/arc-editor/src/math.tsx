import { type Child, For, Show, createSignal, createUniqueId, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import {
  type Decoration,
  useLexicalEditable,
  useLexicalEditor,
  useLexicalNodeSelection,
} from "@barqjs/lexical";
import { Sigma } from "@barqjs/lucide/icons/sigma";
import { Button } from "@barqjs/ui/button";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Textarea } from "@barqjs/ui/textarea";
import type { TextMatchTransformer } from "@lexical/markdown";
import {
  $createNodeSelection,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  $setSelection,
  type DOMConversionMap,
  type DOMExportOutput,
  DecoratorNode,
  type LexicalEditor,
  type LexicalNode,
  type LexicalUpdateJSON,
  type NodeKey,
  SKIP_DOM_SELECTION_TAG,
  type SerializedLexicalNode,
  type Spread,
} from "lexical";

import { ENGLISH, ResponsiveOverlay, SegmentedControl, useArcMessages } from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  edge,
  fg,
  focus,
  gap,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { blockOptions } from "./block-options.ts";
import { buildDrawn } from "./containers.tsx";
import { defineEditorExtension } from "./extension.ts";
import { documentStyles } from "./theme.ts";

export interface MathRenderOptions {
  display: boolean;
  rtl: boolean;
}

/**
 * Custom math renderer (e.g. a lazy `temml` MathML or KaTeX wrapper). When
 * omitted, `@barqjs/arc-editor` formats LaTeX with its built-in Unicode math
 * formatter so formulas always read cleanly with zero third-party deps.
 */
export type MathRenderer = (latex: string, options: MathRenderOptions) => Child;

export interface MathExtensionOptions {
  /** Custom math renderer (e.g. lazy `temml` MathML renderer). */
  renderMath?: MathRenderer;
  /** Custom math editor input (e.g. lazy `MathLive` virtual keyboard field). */
  renderInput?: (props: MathInputProps) => Child;
}

export interface MathInputProps {
  value: string;
  onChange: (latex: string) => void;
  display: boolean;
  rtl: boolean;
  id: string;
}

const mathOptions = blockOptions<MathExtensionOptions>();

export const mathStyles = variants({
  slots: {
    chip: arc(focus.visible, rounded.sm, {
      display: "inline-flex",
      alignItems: "center",
      verticalAlign: "baseline",
      paddingInline: "0px",
      cursor: "pointer",
      fontFamily: "var(--font-serif, Georgia, Cambria, serif)",
      ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 75%, transparent)" },
    }),
    chipBlock: arc(surface.sunken, rounded.md, {
      display: "flex",
      justifyContent: "center",
      width: "100%",
      paddingBlock: space.x3,
      paddingInline: space.x4,
      marginBlock: space.x2,
      fontSize: "1.125em",
    }),
    empty: arc(fg.muted, type.xs, { fontStyle: "italic" }),
    displayWrap: arc(layout.row, layout.centre, {
      width: "100%",
      paddingBlock: space.x2,
      fontSize: "1.125em",
      fontFamily: "var(--font-serif, Georgia, Cambria, serif)",
    }),
    inlineWrap: arc({
      fontFamily: "var(--font-serif, Georgia, Cambria, serif)",
    }),
    form: arc(layout.column, gap[3]),
    controls: arc(layout.row, layout.wrap, layout.between, gap[2]),
    preview: arc(surface.sunken, edge.all, rounded.md, place.padded, layout.row, layout.centre, {
      minHeight: "2.75rem",
    }),
    latexInput: arc(type.mono, type.sm),
    rendered: arc(bg.transparent, { whiteSpace: "pre-wrap" }),
    fraction: arc({
      display: "inline-flex",
      flexDirection: "column",
      alignItems: "center",
      verticalAlign: "middle",
      marginInline: "0.15em",
      fontSize: "0.85em",
      lineHeight: "1.15",
    }),
    numerator: arc({
      paddingInline: "0.15em",
      paddingBlockEnd: "0.1em",
      textAlign: "center",
    }),
    denominator: arc({
      borderBlockStartWidth: "1px",
      borderBlockStartStyle: "solid",
      borderBlockStartColor: "currentColor",
      paddingInline: "0.15em",
      paddingBlockStart: "0.1em",
      textAlign: "center",
    }),
  },
});

const LATEX_SYMBOLS: Readonly<Record<string, string>> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  pi: "π",
  rho: "ρ",
  sigma: "σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  varphi: "φ",
  chi: "χ",
  psi: "ψ",
  omega: "ω",
  Gamma: "Γ",
  Delta: "Δ",
  Theta: "Θ",
  Lambda: "Λ",
  Xi: "Ξ",
  Pi: "Π",
  Sigma: "Σ",
  Phi: "Φ",
  Psi: "Ψ",
  Omega: "Ω",
  infty: "∞",
  pm: "±",
  mp: "∓",
  times: "×",
  cdot: "·",
  div: "÷",
  neq: "≠",
  ne: "≠",
  leq: "≤",
  le: "≤",
  geq: "≥",
  ge: "≥",
  approx: "≈",
  equiv: "≡",
  to: "→",
  rightarrow: "→",
  leftarrow: "←",
  Rightarrow: "⇒",
  Leftarrow: "⇐",
  leftrightarrow: "↔",
  sum: "∑",
  prod: "∏",
  int: "∫",
  partial: "∂",
  nabla: "∇",
  forall: "∀",
  exists: "∃",
  in: "∈",
  notin: "∉",
  subset: "⊂",
  subseteq: "⊆",
  cup: "∪",
  cap: "∩",
  emptyset: "∅",
  degree: "°",
  angle: "∠",
  perp: "⊥",
  parallel: "∥",
  ldots: "…",
  cdots: "⋯",
  quad: " ",
  qquad: "  ",
};

const SUPERSCRIPTS: Readonly<Record<string, string>> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "+": "⁺",
  "-": "⁻",
  "=": "⁼",
  "(": "⁽",
  ")": "⁾",
  n: "ⁿ",
  i: "ⁱ",
  x: "ˣ",
};

const SUBSCRIPTS: Readonly<Record<string, string>> = {
  "0": "₀",
  "1": "₁",
  "2": "₂",
  "3": "₃",
  "4": "₄",
  "5": "₅",
  "6": "₆",
  "7": "₇",
  "8": "₈",
  "9": "₉",
  "+": "₊",
  "-": "₋",
  "=": "₌",
  "(": "₍",
  ")": "₎",
  a: "ₐ",
  e: "ₑ",
  i: "ᵢ",
  j: "ⱼ",
  k: "ₖ",
  m: "ₘ",
  n: "ₙ",
  o: "ₒ",
  p: "ₚ",
  r: "ᵣ",
  s: "ₛ",
  t: "ₜ",
  u: "ᵤ",
  v: "ᵥ",
  x: "ₓ",
};

const EASTERN_DIGITS = "٠١٢٣٤٥٦٧٨٩";

function mapScript(text: string, table: Readonly<Record<string, string>>): string | null {
  let out = "";
  for (const ch of text) {
    const mapped = table[ch];
    if (mapped === undefined) return null;
    out += mapped;
  }
  return out;
}

function formatLatexFragment(fragment: string, rtl = false): string {
  if (fragment === "") return "";
  let out = fragment;
  out = out.replaceAll(/\\left\s*([([{|.])|\\right\s*([\])}|.])/g, (_, l: string, r: string) => {
    const tok = l || r;
    return tok === "." ? "" : tok;
  });
  out = out.replaceAll(/\\(?:text|mathrm|mathbf|mathit)\{([^{}]*)\}/g, "$1");
  out = out.replaceAll(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
  out = out.replaceAll(/\\sqrt\[([^{}]+)\]\{([^{}]+)\}/g, "$1√($2)");
  out = out.replaceAll(/\\sqrt\{([^{}]+)\}/g, "√($1)");
  out = out.replaceAll(/\^\{([^{}]+)\}/g, (_, body: string) => {
    return mapScript(body, SUPERSCRIPTS) ?? `^(${body})`;
  });
  out = out.replaceAll(/\^([0-9n+-])/g, (_, ch: string) => SUPERSCRIPTS[ch] ?? `^${ch}`);
  out = out.replaceAll(/_\{([^{}]+)\}/g, (_, body: string) => {
    return mapScript(body, SUBSCRIPTS) ?? `_(${body})`;
  });
  out = out.replaceAll(/_([0-9a-z+-])/g, (_, ch: string) => SUBSCRIPTS[ch] ?? `_${ch}`);
  out = out.replaceAll(/\\([A-Za-z]+)/g, (_, name: string) => LATEX_SYMBOLS[name] ?? name);
  out = out.replaceAll(/\\[,;:! ]/g, " ");
  out = out.replaceAll(/[{}]/g, "");
  if (rtl) {
    out = out.replaceAll(/[0-9]/g, (d) => EASTERN_DIGITS[Number(d)] ?? d);
  }
  return out;
}

/**
 * Converts a LaTeX math string into clean readable Unicode mathematics
 * (fractions, square roots, Greek symbols, operators, sub/superscripts)
 * with zero third-party dependencies.
 */
export function formatLatexPreview(latex: string, rtl = false): string {
  return formatLatexFragment(latex.trim(), rtl);
}

interface MathTextSegment {
  kind: "text";
  value: string;
}

interface MathFracSegment {
  kind: "frac";
  num: readonly MathSegment[];
  den: readonly MathSegment[];
}

type MathSegment = MathTextSegment | MathFracSegment;

interface BracedSlice {
  content: string;
  end: number;
}

function readBraced(source: string, start: number): BracedSlice | null {
  let at = start;
  while (at < source.length && /\s/.test(source[at] ?? "")) at += 1;
  if (source[at] !== "{") return null;
  let depth = 0;
  const innerStart = at + 1;
  for (let i = at; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "\\" && i + 1 < source.length) {
      i += 1;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return { content: source.slice(innerStart, i), end: i + 1 };
    }
  }
  return null;
}

function parseMathSegments(latex: string): MathSegment[] {
  const out: MathSegment[] = [];
  let cursor = 0;
  let plainStart = 0;
  while (cursor < latex.length) {
    if (latex.startsWith("\\frac", cursor)) {
      const after = latex[cursor + 5];
      if (after === undefined || !/[A-Za-z]/.test(after)) {
        const num = readBraced(latex, cursor + 5);
        const den = num === null ? null : readBraced(latex, num.end);
        if (num !== null && den !== null) {
          if (cursor > plainStart) {
            out.push({ kind: "text", value: latex.slice(plainStart, cursor) });
          }
          out.push({
            kind: "frac",
            num: parseMathSegments(num.content.trim()),
            den: parseMathSegments(den.content.trim()),
          });
          cursor = den.end;
          plainStart = cursor;
          continue;
        }
      }
    }
    cursor += 1;
  }
  if (plainStart < latex.length) {
    out.push({ kind: "text", value: latex.slice(plainStart) });
  }
  return out;
}

type MathSlots = ReturnType<typeof mathStyles>;

interface MathSegmentsProps {
  segments: readonly MathSegment[];
  rtl: boolean;
  cls: MathSlots;
}

function MathSegments(props: MathSegmentsProps) {
  return (
    <For each={props.segments}>
      {(segment: MathSegment) =>
        segment.kind === "text" ? (
          formatLatexFragment(segment.value, props.rtl)
        ) : (
          <span class={props.cls.fraction} data-slot="math-fraction">
            <span class={props.cls.numerator} data-slot="math-numerator">
              <MathSegments segments={segment.num} rtl={props.rtl} cls={props.cls} />
            </span>
            <span class={props.cls.denominator} data-slot="math-denominator">
              <MathSegments segments={segment.den} rtl={props.rtl} cls={props.cls} />
            </span>
          </span>
        )
      }
    </For>
  );
}

export interface MathTextProps {
  latex: string;
  display?: boolean;
  rtl?: boolean;
  renderMath?: MathRenderer;
}

/** Renders a LaTeX formula using the configured custom renderer or the built-in formatter. */
export function MathText(props: MathTextProps) {
  const cls = mathStyles();
  function custom(): Child | undefined {
    const fn = props.renderMath;
    if (fn === undefined) return undefined;
    return fn(props.latex, { display: props.display === true, rtl: props.rtl === true });
  }
  return (
    <span
      class={props.display === true ? cls.displayWrap : cls.inlineWrap}
      dir={props.rtl === true ? "rtl" : "ltr"}
      data-slot="math-text"
      data-display={props.display === true ? "" : undefined}
    >
      <Show
        when={custom() !== undefined}
        fallback={
          <span class={cls.rendered}>
            <MathSegments
              segments={parseMathSegments(props.latex.trim())}
              rtl={props.rtl === true}
              cls={cls}
            />
          </span>
        }
      >
        {custom()}
      </Show>
    </span>
  );
}

export interface MathPatch {
  latex?: string;
  block?: boolean;
  rtl?: boolean;
}

export type MathFields = {
  latex: string;
  block?: boolean;
  direction?: "rtl" | null;
};

export type SerializedMathNode = Spread<MathFields, SerializedLexicalNode>;

const TEX_ANNOTATION = 'annotation[encoding="application/x-tex"]';

/**
 * Mathematics in a document: inline (`$...$`) or display (`$$...$$`) LaTeX,
 * stored with `{ type: "math", latex, block?, direction? }` so documents from
 * other Lexical editors open unchanged.
 */
export class MathNode extends DecoratorNode<Decoration> {
  __latex: string;
  __block: boolean;
  __rtl: boolean;

  constructor(latex = "", block = false, rtl = false, key?: NodeKey) {
    super(key);
    this.__latex = latex;
    this.__block = block;
    this.__rtl = rtl;
  }

  $config() {
    return this.config("math", { extends: DecoratorNode });
  }

  static clone(node: MathNode): MathNode {
    return new MathNode(node.__latex, node.__block, node.__rtl, node.__key);
  }

  static importJSON(json: SerializedMathNode): MathNode {
    return new MathNode().updateFromJSON(json);
  }

  static importDOM(): DOMConversionMap | null {
    return {
      span: (element: HTMLElement) =>
        element.dataset.latex === undefined
          ? null
          : {
              conversion: () => ({
                node: new MathNode(
                  element.dataset.latex ?? "",
                  element.dataset.block !== undefined,
                  element.dir === "rtl",
                ),
              }),
              priority: 2,
            },
      math: (element: HTMLElement) => {
        const tex = element.querySelector(TEX_ANNOTATION)?.textContent?.trim();
        return tex
          ? {
              conversion: () => ({
                node: new MathNode(tex, element.getAttribute("display") === "block"),
              }),
              priority: 2,
            }
          : null;
      },
    };
  }

  updateFromJSON(json: LexicalUpdateJSON<SerializedMathNode>): this {
    const node = super.updateFromJSON(json).getWritable();
    node.__latex = json.latex;
    node.__block = json.block === true;
    node.__rtl = json.direction === "rtl";
    return node;
  }

  exportJSON(): SerializedMathNode {
    const node = this.getLatest();
    return {
      ...super.exportJSON(),
      latex: node.__latex,
      ...(node.__block ? { block: true } : {}),
      ...(node.__rtl ? { direction: "rtl" as const } : {}),
    };
  }

  exportDOM(): DOMExportOutput {
    const node = this.getLatest();
    const element = document.createElement("span");
    element.dataset.latex = node.__latex;
    if (node.__block) element.dataset.block = "";
    if (node.__rtl) element.dir = "rtl";
    element.textContent = node.__block ? `$$${node.__latex}$$` : `$${node.__latex}$`;
    return { element };
  }

  createDOM(): HTMLElement {
    return buildDrawn({
      tag: "span",
      attributes: this.__block ? { "data-math-block": "" } : {},
    });
  }

  updateDOM(previous: this): boolean {
    return previous.__block !== this.__block;
  }

  isInline(): boolean {
    return !this.getLatest().__block;
  }

  getLatex(): string {
    return this.getLatest().__latex;
  }

  isBlock(): boolean {
    return this.getLatest().__block;
  }

  isRtl(): boolean {
    return this.getLatest().__rtl;
  }

  setMath(next: MathPatch): this {
    const writable = this.getWritable();
    if (next.latex !== undefined) writable.__latex = next.latex;
    if (next.block !== undefined) writable.__block = next.block;
    if (next.rtl !== undefined) writable.__rtl = next.rtl;
    return writable;
  }

  getTextContent(): string {
    const node = this.getLatest();
    return node.__block ? `$$${node.__latex}$$` : `$${node.__latex}$`;
  }

  decorate(): Decoration {
    return (node) => {
      const current = node() as MathNode;
      return (
        <MathChip
          nodeKey={current.getKey()}
          latex={current.__latex}
          block={current.__block}
          rtl={current.__rtl}
        />
      );
    };
  }
}

export function $createMathNode(latex = "", block = false, rtl = false): MathNode {
  return new MathNode(latex, block, rtl);
}

export function $isMathNode(node: LexicalNode | null | undefined): node is MathNode {
  return node instanceof MathNode;
}

/** Inserts a formula at the caret (wrapping selected text as initial LaTeX) and selects it for editing. */
export function $insertMath(latex = "", block = false, rtl = false): MathNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const initial = latex !== "" ? latex : selection.getTextContent().trim();
  const node = $createMathNode(initial, block, rtl);
  selection.insertNodes([node]);
  const chosen = $createNodeSelection();
  chosen.add(node.getKey());
  $setSelection(chosen);
  return node;
}

function $settleMath(key: NodeKey): void {
  const node = $getNodeByKey(key);
  if (!$isMathNode(node)) return;
  if (node.getLatex().trim() === "") {
    const previous = node.getPreviousSibling();
    node.remove();
    previous?.selectEnd();
    return;
  }
  node.selectNext(0, 0);
}

interface MathChipProps {
  nodeKey: NodeKey;
  latex: string;
  block: boolean;
  rtl: boolean;
}

function MathChip(props: MathChipProps) {
  const editor = useLexicalEditor();
  const editable = useLexicalEditable();
  const messages = useArcMessages(ENGLISH);
  const cls = mathStyles();
  const fieldId = createUniqueId();
  const [selected, setSelected] = useLexicalNodeSelection(props.nodeKey);
  const [draft, setDraft] = createSignal(props.latex, { ownedWrite: true });
  const [dismissed, setDismissed] = createSignal(false, { ownedWrite: true });

  function opts(): MathExtensionOptions | undefined {
    return mathOptions.read(editor);
  }

  function open(): boolean {
    return editable() && selected() && !dismissed();
  }

  function write(next: MathPatch): void {
    if (next.latex !== undefined) setDraft(next.latex);
    editor.update(
      () => {
        const node = $getNodeByKey(props.nodeKey);
        if ($isMathNode(node)) node.setMath(next);
      },
      { tag: SKIP_DOM_SELECTION_TAG },
    );
  }

  function close(): void {
    setDismissed(true);
    editor.update(() => $settleMath(props.nodeKey));
    editor.focus();
  }

  function remove(): void {
    editor.update(() => {
      const node = $getNodeByKey(props.nodeKey);
      const previous = node?.getPreviousSibling() ?? null;
      node?.remove();
      previous?.selectEnd();
    });
    editor.focus();
  }

  function renderInput(): Child {
    const custom = opts()?.renderInput;
    if (custom !== undefined) {
      return custom({
        value: draft(),
        onChange: (value) => write({ latex: value }),
        display: props.block,
        rtl: props.rtl,
        id: fieldId,
      });
    }
    return (
      <Textarea
        id={fieldId}
        class={cls.latexInput}
        dir="ltr"
        rows={2}
        autoFocus
        value={draft()}
        placeholder="\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"
        onInput={(event: Event) =>
          write({ latex: (event.currentTarget as HTMLTextAreaElement).value })
        }
      />
    );
  }

  return (
    <ResponsiveOverlay
      heading="Formula"
      desktop="popover"
      open={open()}
      onOpenChange={(next: boolean) => {
        if (next) {
          setDraft(untrack(() => props.latex));
          setDismissed(false);
          setSelected(true);
        } else if (untrack(open)) {
          close();
        }
      }}
      trigger={
        <button
          type="button"
          class={arc(
            cls.chip,
            props.block ? cls.chipBlock : undefined,
            selected() ? documentStyles().blockSelected : undefined,
          )}
          data-slot="math-node"
          data-block={props.block ? "" : undefined}
          data-selected={selected() ? "" : undefined}
          aria-label={props.latex.trim() === "" ? "Formula" : `Formula: ${props.latex}`}
          onPointerDown={(event: PointerEvent) => event.preventDefault()}
        >
          <Show
            when={props.latex.trim() !== ""}
            fallback={<span class={cls.empty}>Write a formula…</span>}
          >
            <MathText
              latex={props.latex}
              display={props.block}
              rtl={props.rtl}
              renderMath={opts()?.renderMath}
            />
          </Show>
        </button>
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onPress={remove}>
            Remove
          </Button>
          <Button size="sm" onPress={close}>
            {messages().done}
          </Button>
        </>
      }
    >
      <div class={cls.form} data-slot="math-editor-popover">
        <Field>
          <FieldLabel for={fieldId}>LaTeX</FieldLabel>
          {renderInput()}
        </Field>
        <div class={cls.controls}>
          <SegmentedControl
            size="sm"
            aria-label="Formula layout"
            value={props.block ? "block" : "inline"}
            onChange={(value: string) => write({ block: value === "block" })}
            items={[
              { value: "inline", label: "Inline" },
              { value: "block", label: "Display" },
            ]}
          />
          <SegmentedControl
            size="sm"
            aria-label="Math notation"
            value={props.rtl ? "rtl" : "ltr"}
            onChange={(value: string) => write({ rtl: value === "rtl" })}
            items={[
              { value: "ltr", label: "Latin" },
              { value: "rtl", label: "Arabic" },
            ]}
          />
        </div>
        <Show when={draft().trim() !== ""}>
          <div class={cls.preview} data-slot="math-preview">
            <MathText
              latex={draft()}
              display={props.block}
              rtl={props.rtl}
              renderMath={opts()?.renderMath}
            />
          </div>
        </Show>
      </div>
    </ResponsiveOverlay>
  );
}

const DISPLAY_MATH_MARKDOWN: TextMatchTransformer = {
  type: "text-match",
  dependencies: [MathNode],
  export: (node) => ($isMathNode(node) && node.isBlock() ? `$$${node.getLatex()}$$` : null),
  importRegExp: /\$\$([^$]+)\$\$/,
  regExp: /\$\$([^$]+)\$\$$/,
  replace: (node, match) => {
    node.replace($createMathNode((match[1] ?? "").trim(), true));
  },
  trigger: "$",
};

const INLINE_MATH_MARKDOWN: TextMatchTransformer = {
  type: "text-match",
  dependencies: [MathNode],
  export: (node) => ($isMathNode(node) && !node.isBlock() ? `$${node.getLatex()}$` : null),
  importRegExp: /(?<!\$)\$([^$\n]+)\$(?!\$)/,
  regExp: /(?<!\$)\$([^$\n]+)\$(?!\$)$/,
  replace: (node, match) => {
    node.replace($createMathNode((match[1] ?? "").trim(), false));
  },
  trigger: "$",
};

function insertFormula(editor: LexicalEditor, block: boolean): void {
  editor.update(() => void $insertMath("", block));
}

function escapeAttr(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * Inline and display mathematics (`$...$`, `$$...$$`, `Alt+=`, Word OMML
 * equations via `docx.formula`, and Arabic RTL notation), with pluggable
 * `renderMath` (e.g. `temml`) and `renderInput` (e.g. `MathLive`) hooks.
 */
export function mathExtension(options: MathExtensionOptions = {}) {
  return defineEditorExtension({
    name: "arc/math",
    nodes: [MathNode],
    register: (editor) => mathOptions.provide(editor, options),
    keys: [{ keys: "Alt+=", run: () => $insertMath("", false) !== null }],
    commands: [
      {
        id: "math-inline",
        label: "Inline formula",
        group: (messages) => messages.basicBlocks,
        icon: () => <Sigma />,
        keywords: ["math", "latex", "equation", "formula"],
        shortcut: "Alt+=",
        places: ["slash", "insert", "picker"],
        run: (editor) => insertFormula(editor, false),
      },
      {
        id: "math-block",
        label: "Display equation",
        group: (messages) => messages.basicBlocks,
        icon: () => <Sigma />,
        keywords: ["math", "latex", "equation", "display", "block"],
        places: ["slash", "insert", "picker"],
        run: (editor) => insertFormula(editor, true),
      },
    ],
    floating: [
      {
        id: "math",
        label: "Formula",
        icon: () => <Sigma />,
        shortcut: "Alt+=",
        run: (editor) => insertFormula(editor, false),
      },
    ],
    markdown: [DISPLAY_MATH_MARKDOWN, INLINE_MATH_MARKDOWN],
    docx: {
      formula: (latex, block) =>
        `<span data-latex="${escapeAttr(latex)}"${block ? " data-block" : ""}></span>`,
    },
    render: {
      math: (node) => {
        const latex = typeof node.latex === "string" ? node.latex : "";
        const block = node.block === true;
        const rtl = node.direction === "rtl";
        return <MathText latex={latex} display={block} rtl={rtl} renderMath={options.renderMath} />;
      },
    },
  });
}
