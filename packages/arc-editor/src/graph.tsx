import { type Child, For, Show, createSignal, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { Plus } from "@barqjs/lucide/icons/plus";
import { TrendingUp } from "@barqjs/lucide/icons/trending-up";
import { X } from "@barqjs/lucide/icons/x";
import { Button } from "@barqjs/ui/button";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { srOnly } from "@barqjs/ui/sr-only";
import { tokens } from "@barqjs/ui/theme/tokens";
import type { ElementFormatType, LexicalNode } from "lexical";

import { IconButton } from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  fg,
  gap,
  layout,
  place,
  plainList,
  rounded,
  space,
  surface,
  tone,
  type,
} from "@barqjs/arc/style";
import { BlockEditActions, BlockEditDialog } from "./block-edit.tsx";
import { type BlockProps, defineBlock, storedBlockData } from "./blocks.tsx";
import { type EditorExtension, defineEditorExtension } from "./extension.ts";
import { MathText } from "./math.tsx";
import { type ImageSize, sizeAndAlignment } from "./picture.tsx";
import { blockGap, documentStyles } from "./theme.ts";

export const MAX_GRAPH_FUNCTIONS = 4;
export const MAX_GRAPH_POINTS = 12;

export interface GraphFunction {
  latex: string;
  label: string;
}

export interface GraphPoint {
  x: number;
  y: number;
  label: string;
}

export interface GraphRange {
  min: number;
  max: number;
}

/** Functions of `x` and plotted points over an x/y coordinate plane. */
export interface GraphData {
  title: string;
  functions: GraphFunction[];
  points: GraphPoint[];
  x: GraphRange;
  y: GraphRange;
}

export interface GraphBlockData {
  graph: GraphData;
  size?: ImageSize;
}

/** Default new graph: `y = x` on `[-10, 10] × [-10, 10]`. */
export const NEW_GRAPH: GraphData = {
  title: "",
  functions: [{ latex: "x", label: "" }],
  points: [],
  x: { min: -10, max: 10 },
  y: { min: -10, max: 10 },
};

const GRAPH_COLOURS = [
  "var(--info)",
  "var(--primary)",
  "var(--success)",
  "var(--warning)",
] as const;

function curveColour(index: number): string {
  return GRAPH_COLOURS[index % GRAPH_COLOURS.length] ?? "var(--primary)";
}

// ---------------------------------------------------------------------------
// Safe recursive-descent math expression parser for f(x) (no eval / Function)
// ---------------------------------------------------------------------------

type Token =
  | { kind: "num"; value: number }
  | { kind: "ident"; name: string }
  | { kind: "op"; op: string }
  | { kind: "lparen" }
  | { kind: "rparen" }
  | { kind: "eof" };

const FUNCTIONS: Readonly<Record<string, (v: number) => number>> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
};

function normaliseLatex(raw: string): string {
  let s = raw.trim();
  // Strip optional "y =", "f(x) =", "g(x) =" prefix
  s = s.replace(/^(?:[a-zA-Z](?:\s*\(\s*x\s*\))?)\s*=\s*/u, "");
  // Normalise LaTeX operators & grouping
  s = s
    .replaceAll(/\\left\s*/g, "")
    .replaceAll(/\\right\s*/g, "")
    .replaceAll("\\cdot", "*")
    .replaceAll("\\times", "*")
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-")
    .replaceAll("π", "pi")
    .replaceAll("\\pi", "pi")
    .replaceAll(/\|([^|]+)\|/g, "abs($1)");
  // Expand nested \frac{a}{b} iteratively
  for (let guard = 0; guard < 8 && s.includes("\\frac"); guard++) {
    const next = s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "(($1)/($2))");
    if (next === s) break;
    s = next;
  }
  s = s.replaceAll(/\\([a-zA-Z]+)/g, "$1");
  s = s.replaceAll("{", "(").replaceAll("}", ")");
  return s;
}

function tokenize(expr: string): Token[] | null {
  const toks: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i] ?? "";
    if (/\s/u.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/u.test(ch)) {
      let end = i;
      let dots = 0;
      while (end < expr.length && /[0-9.]/u.test(expr[end] ?? "")) {
        if (expr[end] === ".") dots++;
        end++;
      }
      if (dots > 1) return null;
      const value = Number(expr.slice(i, end));
      if (!Number.isFinite(value)) return null;
      toks.push({ kind: "num", value });
      i = end;
      continue;
    }
    if (/[a-zA-Z]/u.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-zA-Z]/u.test(expr[end] ?? "")) end++;
      const word = expr.slice(i, end).toLowerCase();
      if (word in FUNCTIONS || word === "pi" || word === "x" || word === "e") {
        toks.push({ kind: "ident", name: word });
      } else {
        for (const letter of word) {
          if (letter !== "x" && letter !== "e") return null;
          toks.push({ kind: "ident", name: letter });
        }
      }
      i = end;
      continue;
    }
    if (ch === "(") {
      toks.push({ kind: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      toks.push({ kind: "rparen" });
      i++;
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      toks.push({ kind: "op", op: ch });
      i++;
      continue;
    }
    return null;
  }
  toks.push({ kind: "eof" });
  return toks;
}

type AstNode =
  | { type: "num"; value: number }
  | { type: "var" }
  | { type: "neg"; inner: AstNode }
  | { type: "bin"; op: "+" | "-" | "*" | "/" | "^"; left: AstNode; right: AstNode }
  | { type: "call"; fn: (v: number) => number; arg: AstNode };

function parseAst(toks: readonly Token[]): AstNode | null {
  let pos = 0;
  function peek(): Token {
    return toks[pos] ?? { kind: "eof" };
  }
  function next(): Token {
    const t = peek();
    pos++;
    return t;
  }
  function canStartFactor(t: Token): boolean {
    return t.kind === "num" || t.kind === "ident" || t.kind === "lparen";
  }

  function parseAdd(): AstNode | null {
    let left = parseMul();
    if (left === null) return null;
    while (true) {
      const t = peek();
      if (t.kind !== "op" || (t.op !== "+" && t.op !== "-")) break;
      next();
      const op: "+" | "-" = t.op;
      const right = parseMul();
      if (right === null) return null;
      left = { type: "bin", op, left, right };
    }
    return left;
  }

  function parseMul(): AstNode | null {
    let left = parseUnary();
    if (left === null) return null;
    while (true) {
      const t = peek();
      if (t.kind === "op" && (t.op === "*" || t.op === "/")) {
        next();
        const right = parseUnary();
        if (right === null) return null;
        left = { type: "bin", op: t.op, left, right };
      } else if (canStartFactor(t)) {
        // Implicit multiplication (e.g. 2x, 3(x+1), x sin(x))
        const right = parsePow();
        if (right === null) return null;
        left = { type: "bin", op: "*", left, right };
      } else {
        break;
      }
    }
    return left;
  }

  function parseUnary(): AstNode | null {
    const t = peek();
    if (t.kind === "op" && (t.op === "+" || t.op === "-")) {
      next();
      const inner = parseUnary();
      if (inner === null) return null;
      return t.op === "-" ? { type: "neg", inner } : inner;
    }
    return parsePow();
  }

  function parsePow(): AstNode | null {
    const base = parsePrimary();
    if (base === null) return null;
    const t = peek();
    if (t.kind === "op" && t.op === "^") {
      next();
      const exp = parseUnary();
      if (exp === null) return null;
      return { type: "bin", op: "^", left: base, right: exp };
    }
    return base;
  }

  function parsePrimary(): AstNode | null {
    const t = peek();
    if (t.kind === "num") {
      next();
      return { type: "num", value: t.value };
    }
    if (t.kind === "ident") {
      next();
      if (t.name === "x") return { type: "var" };
      if (t.name === "pi") return { type: "num", value: Math.PI };
      if (t.name === "e") return { type: "num", value: Math.E };
      const fn = FUNCTIONS[t.name];
      if (fn === undefined) return null;
      const arg = peek().kind === "lparen" ? parseGrouped() : parsePow();
      if (arg === null) return null;
      return { type: "call", fn, arg };
    }
    if (t.kind === "lparen") return parseGrouped();
    return null;
  }

  function parseGrouped(): AstNode | null {
    if (next().kind !== "lparen") return null;
    const inner = parseAdd();
    if (inner === null || next().kind !== "rparen") return null;
    return inner;
  }

  const root = parseAdd();
  if (root === null || peek().kind !== "eof") return null;
  return root;
}

function evalAst(node: AstNode, x: number): number {
  switch (node.type) {
    case "num":
      return node.value;
    case "var":
      return x;
    case "neg":
      return -evalAst(node.inner, x);
    case "call":
      return node.fn(evalAst(node.arg, x));
    case "bin": {
      const l = evalAst(node.left, x);
      const r = evalAst(node.right, x);
      if (node.op === "+") return l + r;
      if (node.op === "-") return l - r;
      if (node.op === "*") return l * r;
      if (node.op === "/") return l / r;
      return l ** r;
    }
    default:
      return Number.NaN;
  }
}

/** Compiles a LaTeX expression of `x` into a safe evaluator, or `null` if invalid. */
export function functionOf(latex: string): ((x: number) => number | null) | null {
  const cleaned = normaliseLatex(latex);
  if (cleaned === "") return null;
  const toks = tokenize(cleaned);
  if (toks === null) return null;
  const ast = parseAst(toks);
  if (ast === null) return null;
  return (x: number) => {
    const value = evalAst(ast, x);
    return Number.isFinite(value) ? value : null;
  };
}

// ---------------------------------------------------------------------------
// Coordinate plane geometry
// ---------------------------------------------------------------------------

export interface GraphGridLine {
  at: number;
  value: number;
}

export interface GraphCurve {
  index: number;
  d: string;
}

export interface GraphPlottedPoint extends GraphPoint {
  labelX: number;
  labelY: number;
  anchor: "start" | "middle" | "end";
}

export interface GraphPicture {
  width: number;
  height: number;
  columns: GraphGridLine[];
  rows: GraphGridLine[];
  xAxis: number | null;
  yAxis: number | null;
  curves: GraphCurve[];
  points: GraphPlottedPoint[];
}

/** Chooses a clean 1, 2, or 5 × 10^n step for approximately `count` grid lines. */
export function niceStep(span: number, count = 10): number {
  if (span <= 0) return 1;
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const scaled = rough / power;
  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * power;
}

function gridLines(min: number, max: number): number[] {
  const step = niceStep(max - min);
  const found: number[] = [];
  for (let value = Math.ceil(min / step) * step; value <= max + step / 1e6; value += step) {
    found.push(Number(value.toPrecision(12)));
  }
  return found;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

interface SamplePoint {
  x: number;
  y: number;
}

interface LabelCandidate {
  dx: number;
  dy: number;
  anchor: "start" | "middle" | "end";
}

const LABEL_CANDIDATES: readonly LabelCandidate[] = [
  { dx: 12, dy: 16, anchor: "start" },
  { dx: -12, dy: -10, anchor: "end" },
  { dx: 12, dy: -10, anchor: "start" },
  { dx: -12, dy: 16, anchor: "end" },
  { dx: 0, dy: -14, anchor: "middle" },
  { dx: 0, dy: 20, anchor: "middle" },
  { dx: 15, dy: 4, anchor: "start" },
  { dx: -15, dy: 4, anchor: "end" },
];

function placePointLabel(
  px: number,
  py: number,
  width: number,
  height: number,
  curveSamples: readonly SamplePoint[],
): Pick<GraphPlottedPoint, "labelX" | "labelY" | "anchor"> {
  let best = LABEL_CANDIDATES[0]!;
  let bestScore = -Infinity;
  for (const candidate of LABEL_CANDIDATES) {
    const tx = px + candidate.dx;
    const ty = py + candidate.dy;
    const cx = candidate.anchor === "start" ? tx + 5 : candidate.anchor === "end" ? tx - 5 : tx;
    const cy = ty - 4;
    const inBounds = cx >= 10 && cx <= width - 10 && cy >= 14 && cy <= height - 10;
    let minDist = Infinity;
    for (const sample of curveSamples) {
      const dist = Math.hypot(cx - sample.x, cy - sample.y);
      if (dist < minDist) minDist = dist;
    }
    const score = (inBounds ? 0 : -1000) + (Number.isFinite(minDist) ? minDist : 50);
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return {
    labelX: round2(px + best.dx),
    labelY: round2(py + best.dy),
    anchor: best.anchor,
  };
}

/** Computes SVG coordinates for a graph's grid, axes, sampled curves, and points. */
export function graphPicture(
  graph: GraphData,
  width = 480,
  height = 360,
  samples = 600,
): GraphPicture {
  const { x, y } = graph;
  const xSpan = Math.max(1e-6, x.max - x.min);
  const ySpan = Math.max(1e-6, y.max - y.min);
  function across(v: number): number {
    return ((v - x.min) / xSpan) * width;
  }
  function down(v: number): number {
    return height - ((v - y.min) / ySpan) * height;
  }

  const curves: GraphCurve[] = [];
  const curveSamples: SamplePoint[] = [];
  for (let index = 0; index < graph.functions.length; index++) {
    const fn = graph.functions[index];
    if (fn === undefined) continue;
    const at = functionOf(fn.latex);
    if (at === null) continue;
    let d = "";
    let drawing = false;
    let before: number | null = null;
    for (let step = 0; step <= samples; step++) {
      const value = x.min + (xSpan * step) / samples;
      const result = at(value);
      const far =
        result === null ||
        result < y.min - ySpan * 2 ||
        result > y.max + ySpan * 2 ||
        (before !== null && Math.abs(result - before) > ySpan * 1.5);
      if (far) {
        drawing = false;
        before = result;
        continue;
      }
      const sx = round2(across(value));
      const sy = round2(down(result));
      d += `${drawing ? "L" : "M"}${String(sx)} ${String(sy)}`;
      if (step % 3 === 0 && sy >= -20 && sy <= height + 20) {
        curveSamples.push({ x: sx, y: sy });
      }
      drawing = true;
      before = result;
    }
    if (d !== "") curves.push({ index, d });
  }

  return {
    width,
    height,
    columns: gridLines(x.min, x.max).map((value) => ({ at: round2(across(value)), value })),
    rows: gridLines(y.min, y.max).map((value) => ({ at: round2(down(value)), value })),
    xAxis: y.min <= 0 && y.max >= 0 ? round2(down(0)) : null,
    yAxis: x.min <= 0 && x.max >= 0 ? round2(across(0)) : null,
    curves,
    points: graph.points
      .filter((p) => p.x >= x.min && p.x <= x.max && p.y >= y.min && p.y <= y.max)
      .map((p) => {
        const px = round2(across(p.x));
        const py = round2(down(p.y));
        return {
          x: px,
          y: py,
          label: p.label,
          ...placePointLabel(px, py, width, height, curveSamples),
        };
      }),
  };
}

// ---------------------------------------------------------------------------
// Styles & components
// ---------------------------------------------------------------------------

export const graphStyles = variants({
  slots: {
    figure: arc(surface.card, layout.column, gap[3], place.padded, blockGap, {
      marginInline: space.x0,
    }),
    title: arc(type.label),
    svg: arc({ width: "100%", height: "auto", display: "block" }),
    hiddenSummary: arc(srOnly),
    legend: arc(plainList, layout.row, layout.wrap, gap[3], type.sm),
    legendItem: arc(layout.inlineRow, gap[1.5]),
    swatch: arc(rounded.full, { width: "1rem", height: "0.25rem", display: "inline-block" }),
    pointsList: arc(plainList, layout.row, layout.wrap, gap[3], type.xs, fg.muted),
    actions: arc(layout.row, layout.end, gap[1]),
    editorStack: arc(layout.column, gap[3]),
    fieldset: arc(layout.column, gap[2], edge.none, { margin: space.x0, padding: space.x0 }),
    legendTitle: arc(type.meta, type.strong, { marginBlockEnd: space.x1 }),
    fnRow: arc(layout.row, gap[1.5]),
    fnInput: arc(type.mono, layout.grow, layout.minZero),
    labelInput: arc({ maxWidth: "9rem" }),
    errorLine: arc(type.xs, tone.danger, fg.tone),
    rangeGrid: arc({
      display: "grid",
      gap: space.x2,
      gridTemplateColumns: "repeat(auto-fit, minmax(min(7rem, 100%), 1fr))",
    }),
  },
  variants: {
    size: {
      small: { figure: arc({ maxWidth: "24rem" }) },
      medium: { figure: arc({ maxWidth: "34rem" }) },
      large: { figure: arc({ maxWidth: "42rem" }) },
      full: { figure: arc({ maxWidth: "100%" }) },
    },
    align: {
      start: {},
      center: { figure: arc({ marginInline: "auto" }) },
      end: { figure: arc({ marginInlineStart: "auto" }) },
    },
  },
  defaults: { size: "medium", align: "center" },
});

function alignOf(format: ElementFormatType): "start" | "center" | "end" {
  if (format === "left" || format === "start") return "start";
  if (format === "right" || format === "end") return "end";
  return "center";
}

export interface GraphViewProps {
  graph: GraphData;
  size?: ImageSize;
  format?: ElementFormatType;
  selected?: boolean;
  actions?: Child;
}

const WIDTH = 480;
const HEIGHT = 360;
const MARGIN = 36;

/** Accessible SVG coordinate-plane plotter for functions of `x` and marked points. */
export function GraphView(props: GraphViewProps) {
  const locale = useLocale();
  const clipId = createUniqueId();

  function cls() {
    return graphStyles({
      size: props.size ?? "medium",
      align: alignOf(props.format ?? ""),
    });
  }

  function picture(): GraphPicture {
    return graphPicture(props.graph, WIDTH, HEIGHT);
  }

  function fmt(n: number): string {
    return new Intl.NumberFormat(locale().locale, { maximumFractionDigits: 3 }).format(n);
  }

  return (
    <figure
      class={arc(
        cls().figure,
        props.selected === true ? documentStyles().blockSelected : undefined,
      )}
      dir="ltr"
      data-slot="editor-graph"
    >
      <Show when={props.graph.title.trim() !== ""}>
        <figcaption class={cls().title} dir="auto">
          {props.graph.title}
        </figcaption>
      </Show>

      <svg
        viewBox={`${String(-MARGIN)} ${String(-MARGIN / 2)} ${String(WIDTH + MARGIN * 1.5)} ${String(HEIGHT + MARGIN * 1.5)}`}
        class={cls().svg}
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <rect width={WIDTH} height={HEIGHT} />
          </clipPath>
        </defs>

        <g stroke={tokens.border} stroke-width="1">
          <For each={picture().columns}>
            {(line) => <line x1={line.at} x2={line.at} y1={0} y2={HEIGHT} />}
          </For>
          <For each={picture().rows}>
            {(line) => <line x1={0} x2={WIDTH} y1={line.at} y2={line.at} />}
          </For>
          <rect x={0} y={0} width={WIDTH} height={HEIGHT} fill="none" />
        </g>

        <g stroke={tokens.mutedForeground} stroke-width="1.5">
          <Show when={picture().xAxis !== null}>
            <line x1={0} x2={WIDTH} y1={picture().xAxis ?? 0} y2={picture().xAxis ?? 0} />
          </Show>
          <Show when={picture().yAxis !== null}>
            <line x1={picture().yAxis ?? 0} x2={picture().yAxis ?? 0} y1={0} y2={HEIGHT} />
          </Show>
        </g>

        <g fill={tokens.mutedForeground} font-size="13">
          <For each={picture().columns}>
            {(line) => (
              <text x={line.at} y={HEIGHT + 16} text-anchor="middle">
                {fmt(line.value)}
              </text>
            )}
          </For>
          <For each={picture().rows}>
            {(line) => (
              <text x={-8} y={line.at + 4} text-anchor="end">
                {fmt(line.value)}
              </text>
            )}
          </For>
        </g>

        <g clip-path={`url(#${clipId})`} fill="none" stroke-width="2.5">
          <For each={picture().curves}>
            {(curve) => (
              <path d={curve.d} stroke={curveColour(curve.index)} stroke-linejoin="round" />
            )}
          </For>
        </g>

        <For each={picture().points}>
          {(point) => (
            <g>
              <circle
                cx={point.x}
                cy={point.y}
                r="4.5"
                fill={tokens.foreground}
                stroke="var(--card)"
                stroke-width="2"
              />
              <Show when={point.label !== ""}>
                <text
                  x={point.labelX}
                  y={point.labelY}
                  text-anchor={point.anchor}
                  font-size="13"
                  font-weight="600"
                  fill={tokens.foreground}
                  paint-order="stroke"
                  stroke="var(--card)"
                  stroke-width="5"
                  stroke-linejoin="round"
                >
                  {point.label}
                </text>
              </Show>
            </g>
          )}
        </For>
      </svg>

      <p class={cls().hiddenSummary}>
        {`Coordinate plane with x from ${fmt(props.graph.x.min)} to ${fmt(props.graph.x.max)} and y from ${fmt(props.graph.y.min)} to ${fmt(props.graph.y.max)}`}
      </p>

      <Show when={props.graph.functions.length > 0}>
        <ul class={cls().legend} data-slot="graph-legend">
          <For each={props.graph.functions}>
            {(each, idx) => (
              <li class={cls().legendItem}>
                <span
                  class={cls().swatch}
                  style={{ backgroundColor: curveColour(idx()) }}
                  aria-hidden="true"
                />
                <Show when={each.label.trim() !== ""}>
                  <span dir="auto">{`${each.label}:`}</span>
                </Show>
                <MathText latex={each.latex} />
              </li>
            )}
          </For>
        </ul>
      </Show>

      <Show when={props.graph.points.length > 0}>
        <ul class={cls().pointsList} data-slot="graph-points">
          <For each={props.graph.points}>
            {(p) => (
              <li dir="ltr">
                <Show when={p.label !== ""}>
                  <bdi>{`${p.label} `}</bdi>
                </Show>
                {`(${fmt(p.x)}, ${fmt(p.y)})`}
              </li>
            )}
          </For>
        </ul>
      </Show>

      {props.actions}
    </figure>
  );
}

export interface GraphEditorProps {
  graph: GraphData;
  onChange: (next: GraphData) => void;
}

function parseNum(raw: string): number | null {
  const n = Number(raw.replace(",", "."));
  return raw.trim() === "" || !Number.isFinite(n) ? null : n;
}

/** Structured editor for a graph's title, functions, points, and axis bounds. */
export function GraphEditor(props: GraphEditorProps) {
  const cls = graphStyles();
  const titleId = createUniqueId();

  function setFn(index: number, patch: Partial<GraphFunction>): void {
    props.onChange({
      ...props.graph,
      functions: props.graph.functions.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    });
  }

  function setPoint(index: number, patch: Partial<GraphPoint>): void {
    props.onChange({
      ...props.graph,
      points: props.graph.points.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    });
  }

  function setRange(axis: "x" | "y", end: "min" | "max", raw: string): void {
    const val = parseNum(raw);
    if (val === null) return;
    const next = { ...props.graph[axis], [end]: val };
    if (next.min < next.max) props.onChange({ ...props.graph, [axis]: next });
  }

  return (
    <div class={cls.editorStack} data-slot="graph-editor">
      <Field>
        <FieldLabel for={titleId}>Title</FieldLabel>
        <Input
          id={titleId}
          value={props.graph.title}
          maxLength={200}
          dir="auto"
          placeholder="Quadratic and tangent line"
          onInput={(e: Event) =>
            props.onChange({ ...props.graph, title: (e.currentTarget as HTMLInputElement).value })
          }
        />
      </Field>

      <fieldset class={cls.fieldset}>
        <legend class={cls.legendTitle}>Functions of x</legend>
        <For each={props.graph.functions}>
          {(each, idx) => {
            function unreadable(): boolean {
              return each.latex.trim() !== "" && functionOf(each.latex) === null;
            }
            return (
              <div>
                <div class={cls.fnRow}>
                  <Input
                    class={cls.fnInput}
                    aria-label={`Function ${String(idx() + 1)}`}
                    aria-invalid={unreadable() ? "true" : undefined}
                    placeholder="y = 2x + 1"
                    dir="ltr"
                    spellCheck={false}
                    value={each.latex}
                    maxLength={300}
                    onInput={(e: Event) =>
                      setFn(idx(), { latex: (e.currentTarget as HTMLInputElement).value })
                    }
                  />
                  <Input
                    class={cls.labelInput}
                    aria-label={`Function ${String(idx() + 1)} label`}
                    placeholder="Label"
                    dir="auto"
                    value={each.label}
                    maxLength={60}
                    onInput={(e: Event) =>
                      setFn(idx(), { label: (e.currentTarget as HTMLInputElement).value })
                    }
                  />
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label={`Remove function ${String(idx() + 1)}`}
                    onPress={() =>
                      props.onChange({
                        ...props.graph,
                        functions: props.graph.functions.filter((_, i) => i !== idx()),
                      })
                    }
                  >
                    <X />
                  </IconButton>
                </div>
                <Show when={unreadable()}>
                  <p class={cls.errorLine}>
                    Write an expression in x (for example x^2 - 3 or sin(x)).
                  </p>
                </Show>
              </div>
            );
          }}
        </For>
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={props.graph.functions.length >= MAX_GRAPH_FUNCTIONS}
            onPress={() =>
              props.onChange({
                ...props.graph,
                functions: [...props.graph.functions, { latex: "", label: "" }],
              })
            }
          >
            <Plus aria-hidden="true" />
            Add function
          </Button>
        </div>
      </fieldset>

      <fieldset class={cls.fieldset}>
        <legend class={cls.legendTitle}>Marked points</legend>
        <For each={props.graph.points}>
          {(point, idx) => (
            <div class={cls.fnRow}>
              <Input
                aria-label={`Point ${String(idx() + 1)} x`}
                inputMode="decimal"
                dir="ltr"
                value={String(point.x)}
                onInput={(e: Event) => {
                  const n = parseNum((e.currentTarget as HTMLInputElement).value);
                  if (n !== null) setPoint(idx(), { x: n });
                }}
              />
              <Input
                aria-label={`Point ${String(idx() + 1)} y`}
                inputMode="decimal"
                dir="ltr"
                value={String(point.y)}
                onInput={(e: Event) => {
                  const n = parseNum((e.currentTarget as HTMLInputElement).value);
                  if (n !== null) setPoint(idx(), { y: n });
                }}
              />
              <Input
                class={cls.labelInput}
                aria-label={`Point ${String(idx() + 1)} label`}
                placeholder="P"
                value={point.label}
                maxLength={40}
                onInput={(e: Event) =>
                  setPoint(idx(), { label: (e.currentTarget as HTMLInputElement).value })
                }
              />
              <IconButton
                size="sm"
                variant="ghost"
                label={`Remove point ${String(idx() + 1)}`}
                onPress={() =>
                  props.onChange({
                    ...props.graph,
                    points: props.graph.points.filter((_, i) => i !== idx()),
                  })
                }
              >
                <X />
              </IconButton>
            </div>
          )}
        </For>
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={props.graph.points.length >= MAX_GRAPH_POINTS}
            onPress={() =>
              props.onChange({
                ...props.graph,
                points: [...props.graph.points, { x: 0, y: 0, label: "" }],
              })
            }
          >
            <Plus aria-hidden="true" />
            Add point
          </Button>
        </div>
      </fieldset>

      <fieldset class={cls.fieldset}>
        <legend class={cls.legendTitle}>Axis bounds</legend>
        <div class={cls.rangeGrid}>
          <Input
            aria-label="x min"
            inputMode="decimal"
            dir="ltr"
            value={String(props.graph.x.min)}
            onInput={(e: Event) =>
              setRange("x", "min", (e.currentTarget as HTMLInputElement).value)
            }
          />
          <Input
            aria-label="x max"
            inputMode="decimal"
            dir="ltr"
            value={String(props.graph.x.max)}
            onInput={(e: Event) =>
              setRange("x", "max", (e.currentTarget as HTMLInputElement).value)
            }
          />
          <Input
            aria-label="y min"
            inputMode="decimal"
            dir="ltr"
            value={String(props.graph.y.min)}
            onInput={(e: Event) =>
              setRange("y", "min", (e.currentTarget as HTMLInputElement).value)
            }
          />
          <Input
            aria-label="y max"
            inputMode="decimal"
            dir="ltr"
            value={String(props.graph.y.max)}
            onInput={(e: Event) =>
              setRange("y", "max", (e.currentTarget as HTMLInputElement).value)
            }
          />
        </div>
      </fieldset>
    </div>
  );
}

function GraphBlockComponent(props: BlockProps<GraphBlockData>) {
  const [editing, setEditing] = createSignal(false, { ownedWrite: true });
  const [draft, setDraft] = createSignal<GraphData>(props.data.graph, { ownedWrite: true });
  const cls = graphStyles();

  function openDialog(): void {
    setDraft(structuredClone(props.data.graph));
    setEditing(true);
  }

  return (
    <>
      <GraphView
        graph={props.data.graph}
        size={props.data.size}
        format={props.format}
        selected={props.selected}
        actions={
          <Show when={props.editable}>
            <BlockEditActions class={cls.actions} onEdit={openDialog} />
          </Show>
        }
      />
      <Show when={props.editable}>
        <BlockEditDialog
          open={editing()}
          onOpenChange={setEditing}
          heading="Edit graph"
          form={<GraphEditor graph={draft()} onChange={setDraft} />}
          preview={<GraphView graph={draft()} size="full" />}
          onSave={() => props.setData({ graph: draft() })}
        />
      </Show>
    </>
  );
}

/** Function plotter block stored as `{ type: "graph", graph, size? }`. */
export const GraphBlock = defineBlock<GraphBlockData>({
  type: "graph",
  label: "Graph",
  group: (messages) => messages.mediaBlocks,
  icon: () => <TrendingUp />,
  keywords: ["plot", "function", "axes", "math", "graph"],
  defaultData: () => ({ graph: structuredClone(NEW_GRAPH), size: "medium" }),
  component: GraphBlockComponent,
  toMarkdown: (data) => {
    const fns = data.graph.functions.map((f) =>
      f.label ? `${f.label}: \`${f.latex}\`` : `\`${f.latex}\``,
    );
    const head = data.graph.title.trim() ? `**${data.graph.title}** — ` : "";
    return `${head}${fns.join(", ")}`;
  },
});

export function $isGraphNode(node: LexicalNode | null | undefined): boolean {
  return node?.getType() === "graph";
}

/** Function graph extension: plots mathematical expressions of `x` and points on a grid. */
export function graphExtension(): EditorExtension {
  return defineEditorExtension({
    name: "arc/graph",
    dependencies: [GraphBlock],
    blockMenu: sizeAndAlignment($isGraphNode),
    render: {
      graph: (node, scope) => {
        const data = storedBlockData<GraphBlockData>(GraphBlock, node);
        return (
          <GraphView
            graph={data.graph}
            size={data.size}
            format={(typeof node.format === "string" ? node.format : "") as ElementFormatType}
            actions={
              <Show when={scope.editing}>
                <BlockEditActions class={graphStyles().actions} label={scope.messages.edit} />
              </Show>
            }
          />
        );
      },
    },
  });
}
