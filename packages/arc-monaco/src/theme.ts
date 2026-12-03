import type * as monaco from "monaco-editor";

/** Internal Monaco theme ID used for the live Arc-synced theme. */
export const ARC_MONACO_THEME = "arc-theme";

export type MonacoThemeAppearance = "dark" | "light" | "auto";

export type BuiltinMonacoThemeId =
  | "arc"
  | "arc-dark"
  | "arc-light"
  | "tokyo-night"
  | "tokyo-day"
  | "catppuccin-mocha"
  | "catppuccin-latte"
  | "github-dark"
  | "github-light"
  | "one-dark"
  | "one-light"
  | "vesper"
  | "rose-pine"
  | "rose-pine-dawn"
  | "nord"
  | "kanagawa";

/** Accepts any built-in theme ID or a custom registered Monaco theme name. */
export type MonacoThemeName = BuiltinMonacoThemeId | (string & {});

export interface MonacoThemePreview {
  readonly bg: string;
  readonly surface: string;
  readonly fg: string;
  readonly accent: string;
  readonly keyword: string;
  readonly string: string;
}

export interface MonacoThemeMeta {
  readonly id: BuiltinMonacoThemeId;
  readonly label: string;
  readonly appearance: MonacoThemeAppearance;
  readonly preview: MonacoThemePreview;
}

export interface MonacoThemePalette {
  readonly base: "vs" | "vs-dark";
  readonly bg: string;
  readonly surface: string;
  readonly fg: string;
  readonly muted: string;
  readonly faint: string;
  readonly border: string;
  readonly accent: string;
  readonly danger: string;
  readonly warning: string;
  readonly info: string;
  readonly success: string;
  readonly keyword: string;
  readonly string: string;
  readonly number: string;
  readonly function: string;
  readonly property: string;
  readonly type: string;
  readonly tag: string;
  readonly operator?: string;
  readonly constant?: string;
  readonly brackets?: readonly [string, string, string, string, string, string];
}

interface PresetEntry {
  readonly meta: MonacoThemeMeta;
  readonly palette: MonacoThemePalette;
}

let canvasCtx: CanvasRenderingContext2D | null | undefined;
let themeObserver: MutationObserver | undefined;
let themeMedia: MediaQueryList | undefined;
let themeMediaHandler: (() => void) | undefined;
let observerRefs = 0;
const registeredThemes = new WeakMap<typeof monaco, Set<string>>();

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
}

function withAlpha(hex: string, alphaHex: string): string {
  const base = hex.startsWith("#") ? hex.slice(0, 7) : `#${hex.slice(0, 6)}`;
  return `${base}${alphaHex}`;
}

function stripHash(hex: string): string {
  return hex.startsWith("#") ? hex.slice(1) : hex;
}

/**
 * Resolves any CSS color (including `oklch(...)`, `oklab(...)`, `color-mix(...)`,
 * `hsl(...)`, `rgb(...)`) into a `#RRGGBB` or `#RRGGBBAA` hex string that
 * Monaco's `defineTheme` accepts.
 */
export function cssColorToHex(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) {
    if (trimmed.length === 4) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
    }
    if (trimmed.length === 5) {
      return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}${trimmed[4]}${trimmed[4]}`;
    }
    return trimmed;
  }
  if (typeof document !== "undefined") {
    if (canvasCtx === undefined) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 1;
        canvas.height = 1;
        canvasCtx = canvas.getContext("2d", { willReadFrequently: true });
      } catch {
        canvasCtx = null;
      }
    }
    if (canvasCtx) {
      try {
        canvasCtx.clearRect(0, 0, 1, 1);
        canvasCtx.fillStyle = "rgba(0,0,0,0)";
        canvasCtx.fillStyle = trimmed;
        canvasCtx.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0, a = 255] = canvasCtx.getImageData(0, 0, 1, 1).data;
        const hex = `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
        return a < 255 ? `${hex}${toHexByte(a)}` : hex;
      } catch {
        // Fall through to regex parsing.
      }
    }
  }
  const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(
    trimmed,
  );
  if (rgb) {
    const hex = `#${toHexByte(Number(rgb[1]))}${toHexByte(Number(rgb[2]))}${toHexByte(Number(rgb[3]))}`;
    if (rgb[4] !== undefined) {
      const alpha = Number(rgb[4]) <= 1 ? Number(rgb[4]) * 255 : Number(rgb[4]);
      return `${hex}${toHexByte(alpha)}`;
    }
    return hex;
  }
  return fallback;
}

function isDarkRoot(): boolean {
  if (typeof document === "undefined") return true;
  const root = document.documentElement;
  const scheme = root.getAttribute("data-theme") ?? root.style.colorScheme;
  if (scheme === "dark") return true;
  if (scheme === "light") return false;
  if (root.classList.contains("dark")) return true;
  if (root.classList.contains("light")) return false;
  if (typeof getComputedStyle !== "undefined") {
    const cs = getComputedStyle(root).colorScheme;
    if (cs.includes("dark") && !cs.includes("light")) return true;
  }
  return false;
}

/**
 * Compiles a concise `MonacoThemePalette` into a complete Monaco
 * `IStandaloneThemeData` covering syntax rules, semantic tokens, harmonious
 * bracket pair colors, subtle inlay hints, diff gutters, and widgets.
 */
export function buildMonacoThemeData(
  palette: MonacoThemePalette,
): monaco.editor.IStandaloneThemeData {
  const dark = palette.base === "vs-dark";
  const operator = palette.operator ?? palette.muted;
  const constant = palette.constant ?? palette.number;
  const [b1, b2, b3, b4, b5, b6] = palette.brackets ?? [
    palette.function,
    palette.keyword,
    palette.string,
    palette.type,
    palette.number,
    palette.property,
  ];

  const selection = withAlpha(palette.accent, dark ? "36" : "26");
  const inactiveSelection = withAlpha(palette.accent, dark ? "1f" : "16");
  const wordHighlight = withAlpha(palette.accent, dark ? "24" : "1a");
  const activeLine = withAlpha(palette.muted, dark ? "12" : "10");
  const inlayBg = withAlpha(palette.muted, dark ? "16" : "14");
  const inlayFg = withAlpha(palette.muted, dark ? "c8" : "d8");
  const guideIdle = dark ? "26" : "22";
  const guideActive = dark ? "70" : "66";

  return {
    base: palette.base,
    inherit: true,
    rules: [
      { token: "comment", foreground: stripHash(palette.faint), fontStyle: "italic" },
      { token: "comment.doc", foreground: stripHash(palette.muted), fontStyle: "italic" },
      { token: "string", foreground: stripHash(palette.string) },
      { token: "string.escape", foreground: stripHash(constant) },
      { token: "string.regexp", foreground: stripHash(palette.tag) },
      { token: "string.documentation", foreground: stripHash(palette.faint), fontStyle: "italic" },
      { token: "string.keyset", foreground: stripHash(palette.tag) },
      { token: "regexp", foreground: stripHash(palette.tag) },
      { token: "number", foreground: stripHash(palette.number) },
      { token: "number.hex", foreground: stripHash(palette.number) },
      { token: "number.float", foreground: stripHash(palette.number) },
      { token: "constant", foreground: stripHash(constant) },
      { token: "constant.language", foreground: stripHash(constant) },
      { token: "keyword", foreground: stripHash(palette.keyword) },
      { token: "keyword.control", foreground: stripHash(palette.keyword) },
      { token: "keyword.operator", foreground: stripHash(operator) },
      { token: "storage", foreground: stripHash(palette.keyword) },
      { token: "modifier", foreground: stripHash(palette.keyword) },
      { token: "operator", foreground: stripHash(operator) },
      { token: "delimiter", foreground: stripHash(palette.muted) },
      { token: "delimiter.bracket", foreground: stripHash(palette.muted) },
      { token: "punctuation", foreground: stripHash(palette.muted) },
      { token: "type", foreground: stripHash(palette.type) },
      { token: "type.identifier", foreground: stripHash(palette.type) },
      { token: "type.defaultLibrary", foreground: stripHash(palette.type) },
      { token: "typeParameter", foreground: stripHash(palette.type), fontStyle: "italic" },
      { token: "class", foreground: stripHash(palette.type) },
      { token: "interface", foreground: stripHash(palette.type) },
      { token: "struct", foreground: stripHash(palette.type) },
      { token: "enum", foreground: stripHash(palette.type) },
      { token: "namespace", foreground: stripHash(palette.type) },
      { token: "module", foreground: stripHash(palette.type) },
      { token: "function", foreground: stripHash(palette.function) },
      { token: "function.declaration", foreground: stripHash(palette.function) },
      { token: "function.defaultLibrary", foreground: stripHash(palette.function) },
      { token: "method", foreground: stripHash(palette.function) },
      { token: "macro", foreground: stripHash(palette.tag) },
      { token: "function.capability", foreground: stripHash(palette.tag) },
      {
        token: "function.capability.event",
        foreground: stripHash(palette.tag),
        fontStyle: "italic",
      },
      {
        token: "function.capability.managed",
        foreground: stripHash(palette.tag),
        fontStyle: "bold",
      },
      { token: "variable", foreground: stripHash(palette.fg) },
      { token: "variable.readonly", foreground: stripHash(constant) },
      { token: "variable.defaultLibrary", foreground: stripHash(palette.type) },
      { token: "variable.table", foreground: stripHash(palette.property) },
      { token: "parameter", foreground: stripHash(palette.property) },
      { token: "property", foreground: stripHash(palette.property) },
      { token: "property.readonly", foreground: stripHash(constant) },
      { token: "field", foreground: stripHash(palette.property) },
      { token: "tag", foreground: stripHash(palette.tag) },
      { token: "metatag", foreground: stripHash(palette.tag) },
      { token: "attribute.name", foreground: stripHash(palette.property) },
      { token: "attribute.value", foreground: stripHash(palette.string) },
      { token: "decorator", foreground: stripHash(palette.tag) },
      { token: "annotation", foreground: stripHash(palette.tag) },
      { token: "enumMember", foreground: stripHash(constant) },
      { token: "strong", fontStyle: "bold" },
      { token: "emphasis", fontStyle: "italic" },
      { token: "markup.heading", foreground: stripHash(palette.function), fontStyle: "bold" },
      { token: "markup.inserted", foreground: stripHash(palette.success) },
      { token: "markup.deleted", foreground: stripHash(palette.danger) },
      { token: "markup.changed", foreground: stripHash(palette.warning) },
      { token: "invalid", foreground: stripHash(palette.danger) },
    ],
    colors: {
      "editor.background": palette.bg,
      "editor.foreground": palette.fg,
      "editorLineNumber.foreground": palette.faint,
      "editorLineNumber.activeForeground": palette.fg,
      "editorCursor.foreground": palette.accent,
      "editorCursor.background": palette.bg,
      "editor.lineHighlightBackground": activeLine,
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": selection,
      "editor.inactiveSelectionBackground": inactiveSelection,
      "editor.selectionHighlightBackground": wordHighlight,
      "editor.selectionHighlightBorder": "#00000000",
      "editor.wordHighlightBackground": wordHighlight,
      "editor.wordHighlightStrongBackground": selection,
      "editor.findMatchBackground": withAlpha(palette.warning, dark ? "40" : "38"),
      "editor.findMatchBorder": withAlpha(palette.warning, "aa"),
      "editor.findMatchHighlightBackground": withAlpha(palette.warning, dark ? "22" : "1e"),
      "editorBracketMatch.background": wordHighlight,
      "editorBracketMatch.border": withAlpha(palette.accent, "99"),
      "editorBracketHighlight.foreground1": b1,
      "editorBracketHighlight.foreground2": b2,
      "editorBracketHighlight.foreground3": b3,
      "editorBracketHighlight.foreground4": b4,
      "editorBracketHighlight.foreground5": b5,
      "editorBracketHighlight.foreground6": b6,
      "editorBracketHighlight.unexpectedBracket.foreground": palette.danger,
      "editorBracketPairGuide.background1": withAlpha(b1, guideIdle),
      "editorBracketPairGuide.background2": withAlpha(b2, guideIdle),
      "editorBracketPairGuide.background3": withAlpha(b3, guideIdle),
      "editorBracketPairGuide.background4": withAlpha(b4, guideIdle),
      "editorBracketPairGuide.background5": withAlpha(b5, guideIdle),
      "editorBracketPairGuide.background6": withAlpha(b6, guideIdle),
      "editorBracketPairGuide.activeBackground1": withAlpha(b1, guideActive),
      "editorBracketPairGuide.activeBackground2": withAlpha(b2, guideActive),
      "editorBracketPairGuide.activeBackground3": withAlpha(b3, guideActive),
      "editorBracketPairGuide.activeBackground4": withAlpha(b4, guideActive),
      "editorBracketPairGuide.activeBackground5": withAlpha(b5, guideActive),
      "editorBracketPairGuide.activeBackground6": withAlpha(b6, guideActive),
      "editorIndentGuide.background1": withAlpha(palette.border, dark ? "88" : "99"),
      "editorIndentGuide.activeBackground1": withAlpha(palette.muted, dark ? "66" : "77"),
      "editorRuler.foreground": withAlpha(palette.border, "80"),
      "editorWhitespace.foreground": withAlpha(palette.faint, "45"),
      "editorGutter.background": palette.bg,
      "editorGutter.addedBackground": palette.success,
      "editorGutter.modifiedBackground": palette.info,
      "editorGutter.deletedBackground": palette.danger,
      "editorStickyScroll.background": palette.bg,
      "editorStickyScrollHover.background": activeLine,
      "editorStickyScroll.border": palette.border,
      "editorWidget.background": palette.surface,
      "editorWidget.foreground": palette.fg,
      "editorWidget.border": palette.border,
      "editorSuggestWidget.background": palette.surface,
      "editorSuggestWidget.foreground": palette.fg,
      "editorSuggestWidget.border": palette.border,
      "editorSuggestWidget.selectedBackground": selection,
      "editorSuggestWidget.selectedForeground": palette.fg,
      "editorSuggestWidget.highlightForeground": palette.accent,
      "editorSuggestWidget.focusHighlightForeground": palette.accent,
      "editorHoverWidget.background": palette.surface,
      "editorHoverWidget.foreground": palette.fg,
      "editorHoverWidget.border": palette.border,
      "editorCodeLens.foreground": palette.muted,
      "editorGhostText.foreground": withAlpha(palette.faint, "cc"),
      "editorLink.activeForeground": palette.accent,
      "editorInlayHint.foreground": inlayFg,
      "editorInlayHint.background": inlayBg,
      "editorInlayHint.parameterForeground": inlayFg,
      "editorInlayHint.parameterBackground": inlayBg,
      "editorInlayHint.typeForeground": withAlpha(palette.type, dark ? "b8" : "cc"),
      "editorInlayHint.typeBackground": inlayBg,
      "editorError.foreground": palette.danger,
      "editorWarning.foreground": palette.warning,
      "editorInfo.foreground": palette.info,
      "editorHint.foreground": palette.muted,
      "diffEditor.insertedTextBackground": withAlpha(palette.success, dark ? "24" : "20"),
      "diffEditor.removedTextBackground": withAlpha(palette.danger, dark ? "24" : "20"),
      "diffEditor.insertedLineBackground": withAlpha(palette.success, dark ? "14" : "12"),
      "diffEditor.removedLineBackground": withAlpha(palette.danger, dark ? "14" : "12"),
      "diffEditor.diagonalFill": withAlpha(palette.border, "66"),
      "peekView.border": palette.accent,
      "peekViewEditor.background": palette.surface,
      "peekViewEditor.matchHighlightBackground": withAlpha(palette.accent, "33"),
      "peekViewResult.background": palette.bg,
      "peekViewResult.selectionBackground": selection,
      "peekViewTitle.background": palette.surface,
      "peekViewTitleLabel.foreground": palette.fg,
      "peekViewTitleDescription.foreground": palette.muted,
      "input.background": palette.bg,
      "input.foreground": palette.fg,
      "input.border": palette.border,
      "dropdown.background": palette.surface,
      "dropdown.foreground": palette.fg,
      "dropdown.border": palette.border,
      "list.hoverBackground": activeLine,
      "list.activeSelectionBackground": selection,
      "list.activeSelectionForeground": palette.fg,
      "minimap.background": palette.bg,
      "minimapSlider.background": withAlpha(palette.muted, "22"),
      "minimapSlider.hoverBackground": withAlpha(palette.muted, "38"),
      "minimapSlider.activeBackground": withAlpha(palette.muted, "48"),
      "editorOverviewRuler.border": "#00000000",
      "scrollbarSlider.background": withAlpha(palette.muted, "2c"),
      "scrollbarSlider.hoverBackground": withAlpha(palette.muted, "4c"),
      "scrollbarSlider.activeBackground": withAlpha(palette.muted, "66"),
      focusBorder: palette.accent,
    },
  };
}

function makePreset(
  id: Exclude<BuiltinMonacoThemeId, "arc">,
  label: string,
  palette: MonacoThemePalette,
): PresetEntry {
  return {
    meta: {
      id,
      label,
      appearance: palette.base === "vs-dark" ? "dark" : "light",
      preview: {
        bg: palette.bg,
        surface: palette.surface,
        fg: palette.fg,
        accent: palette.accent,
        keyword: palette.keyword,
        string: palette.string,
      },
    },
    palette,
  };
}

const PRESET_ENTRIES: readonly PresetEntry[] = [
  makePreset("arc-dark", "Arc Dark", {
    base: "vs-dark",
    bg: "#0e1015",
    surface: "#151821",
    fg: "#e6e9f0",
    muted: "#9aa0b2",
    faint: "#636a7d",
    border: "#252a36",
    accent: "#6ea8fe",
    danger: "#f87171",
    warning: "#fbbf24",
    info: "#60a5fa",
    success: "#4ade80",
    keyword: "#c49bff",
    string: "#5eead4",
    number: "#93c5fd",
    function: "#7db2ff",
    property: "#b8d4ea",
    type: "#f098c0",
    tag: "#c49bff",
    constant: "#f5b87c",
    brackets: ["#7db2ff", "#c49bff", "#5eead4", "#f098c0", "#f5b87c", "#93c5fd"],
  }),
  makePreset("arc-light", "Arc Light", {
    base: "vs",
    bg: "#ffffff",
    surface: "#f6f7f9",
    fg: "#181a20",
    muted: "#5c6474",
    faint: "#8b92a2",
    border: "#e2e5ec",
    accent: "#2563eb",
    danger: "#dc2626",
    warning: "#d97706",
    info: "#2563eb",
    success: "#16a34a",
    keyword: "#7c3aed",
    string: "#0f766e",
    number: "#1d4ed8",
    function: "#2563eb",
    property: "#0369a1",
    type: "#be185d",
    tag: "#7c3aed",
    constant: "#c2410c",
    brackets: ["#2563eb", "#7c3aed", "#0f766e", "#be185d", "#c2410c", "#0369a1"],
  }),
  makePreset("tokyo-night", "Tokyo Night", {
    base: "vs-dark",
    bg: "#1a1b26",
    surface: "#16161e",
    fg: "#c0caf5",
    muted: "#787c99",
    faint: "#565f89",
    border: "#292e42",
    accent: "#7aa2f7",
    danger: "#f7768e",
    warning: "#e0af68",
    info: "#7aa2f7",
    success: "#9ece6a",
    keyword: "#bb9af7",
    string: "#9ece6a",
    number: "#ff9e64",
    function: "#7aa2f7",
    property: "#73daca",
    type: "#2ac3de",
    tag: "#f7768e",
    operator: "#89ddff",
    constant: "#ff9e64",
    brackets: ["#7aa2f7", "#bb9af7", "#7dcfff", "#e0af68", "#9ece6a", "#f7768e"],
  }),
  makePreset("tokyo-day", "Tokyo Day", {
    base: "vs",
    bg: "#e6e7ed",
    surface: "#dcdee6",
    fg: "#343b58",
    muted: "#6172b0",
    faint: "#848cb5",
    border: "#c4c8da",
    accent: "#2e7de9",
    danger: "#f52a65",
    warning: "#8c6c3e",
    info: "#2e7de9",
    success: "#587539",
    keyword: "#9854f1",
    string: "#587539",
    number: "#b15c00",
    function: "#2e7de9",
    property: "#387068",
    type: "#007197",
    tag: "#f52a65",
    operator: "#006a83",
    constant: "#b15c00",
    brackets: ["#2e7de9", "#9854f1", "#007197", "#b15c00", "#587539", "#f52a65"],
  }),
  makePreset("catppuccin-mocha", "Catppuccin Mocha", {
    base: "vs-dark",
    bg: "#1e1e2e",
    surface: "#181825",
    fg: "#cdd6f4",
    muted: "#9399b2",
    faint: "#6c7086",
    border: "#313244",
    accent: "#89b4fa",
    danger: "#f38ba8",
    warning: "#f9e2af",
    info: "#89b4fa",
    success: "#a6e3a1",
    keyword: "#cba6f7",
    string: "#a6e3a1",
    number: "#fab387",
    function: "#89b4fa",
    property: "#89dceb",
    type: "#f9e2af",
    tag: "#f38ba8",
    operator: "#94e2d5",
    constant: "#fab387",
    brackets: ["#89b4fa", "#cba6f7", "#94e2d5", "#f9e2af", "#fab387", "#f38ba8"],
  }),
  makePreset("catppuccin-latte", "Catppuccin Latte", {
    base: "vs",
    bg: "#eff1f5",
    surface: "#e6e9ef",
    fg: "#4c4f69",
    muted: "#6c6f85",
    faint: "#8c8fa1",
    border: "#ccd0da",
    accent: "#1e66f5",
    danger: "#d20f39",
    warning: "#df8e1d",
    info: "#1e66f5",
    success: "#40a02b",
    keyword: "#8839ef",
    string: "#40a02b",
    number: "#fe640b",
    function: "#1e66f5",
    property: "#04a5e5",
    type: "#df8e1d",
    tag: "#d20f39",
    operator: "#179299",
    constant: "#fe640b",
    brackets: ["#1e66f5", "#8839ef", "#179299", "#df8e1d", "#fe640b", "#d20f39"],
  }),
  makePreset("github-dark", "GitHub Dark", {
    base: "vs-dark",
    bg: "#0d1117",
    surface: "#161b22",
    fg: "#e6edf3",
    muted: "#8b949e",
    faint: "#6e7681",
    border: "#30363d",
    accent: "#58a6ff",
    danger: "#f85149",
    warning: "#d29922",
    info: "#58a6ff",
    success: "#3fb950",
    keyword: "#ff7b72",
    string: "#a5d6ff",
    number: "#79c0ff",
    function: "#d2a8ff",
    property: "#79c0ff",
    type: "#ffa657",
    tag: "#7ee787",
    operator: "#ff7b72",
    constant: "#79c0ff",
    brackets: ["#79c0ff", "#d2a8ff", "#7ee787", "#ffa657", "#ff7b72", "#a5d6ff"],
  }),
  makePreset("github-light", "GitHub Light", {
    base: "vs",
    bg: "#ffffff",
    surface: "#f6f8fa",
    fg: "#1f2328",
    muted: "#656d76",
    faint: "#8c959f",
    border: "#d0d7de",
    accent: "#0969da",
    danger: "#cf222e",
    warning: "#9a6700",
    info: "#0969da",
    success: "#1a7f37",
    keyword: "#cf222e",
    string: "#0a3069",
    number: "#0550ae",
    function: "#8250df",
    property: "#0550ae",
    type: "#953800",
    tag: "#116329",
    operator: "#cf222e",
    constant: "#0550ae",
    brackets: ["#0550ae", "#8250df", "#116329", "#953800", "#cf222e", "#0969da"],
  }),
  makePreset("one-dark", "One Dark Pro", {
    base: "vs-dark",
    bg: "#282c34",
    surface: "#21252b",
    fg: "#abb2bf",
    muted: "#7f848e",
    faint: "#5c6370",
    border: "#3e4451",
    accent: "#61afef",
    danger: "#e06c75",
    warning: "#e5c07b",
    info: "#61afef",
    success: "#98c379",
    keyword: "#c678dd",
    string: "#98c379",
    number: "#d19a66",
    function: "#61afef",
    property: "#e06c75",
    type: "#e5c07b",
    tag: "#e06c75",
    operator: "#56b6c2",
    constant: "#d19a66",
    brackets: ["#61afef", "#c678dd", "#56b6c2", "#e5c07b", "#98c379", "#e06c75"],
  }),
  makePreset("one-light", "One Light", {
    base: "vs",
    bg: "#fafafa",
    surface: "#f0f0f1",
    fg: "#383a42",
    muted: "#696c77",
    faint: "#a0a1a7",
    border: "#dbdbdc",
    accent: "#4078f2",
    danger: "#e45649",
    warning: "#c18401",
    info: "#4078f2",
    success: "#50a14f",
    keyword: "#a626a4",
    string: "#50a14f",
    number: "#986801",
    function: "#4078f2",
    property: "#e45649",
    type: "#c18401",
    tag: "#e45649",
    operator: "#0184bc",
    constant: "#986801",
    brackets: ["#4078f2", "#a626a4", "#0184bc", "#c18401", "#50a14f", "#e45649"],
  }),
  makePreset("vesper", "Vesper", {
    base: "vs-dark",
    bg: "#101010",
    surface: "#161616",
    fg: "#ffffff",
    muted: "#a0a0a0",
    faint: "#6b6b6b",
    border: "#262626",
    accent: "#ffc799",
    danger: "#ff8080",
    warning: "#ffc799",
    info: "#99ffe4",
    success: "#99ffe4",
    keyword: "#a0a0a0",
    string: "#99ffe4",
    number: "#ffc799",
    function: "#ffc799",
    property: "#d4d4d4",
    type: "#ffc799",
    tag: "#99ffe4",
    operator: "#8b8b8b",
    constant: "#ffc799",
    brackets: ["#ffc799", "#99ffe4", "#b8b8b8", "#e5a97a", "#78d9c0", "#8a8a8a"],
  }),
  makePreset("rose-pine", "Rosé Pine", {
    base: "vs-dark",
    bg: "#191724",
    surface: "#1f1d2e",
    fg: "#e0def4",
    muted: "#908caa",
    faint: "#6e6a86",
    border: "#26233a",
    accent: "#c4a7e7",
    danger: "#eb6f92",
    warning: "#f6c177",
    info: "#9ccfd8",
    success: "#31748f",
    keyword: "#31748f",
    string: "#f6c177",
    number: "#ebbcba",
    function: "#ebbcba",
    property: "#9ccfd8",
    type: "#9ccfd8",
    tag: "#eb6f92",
    operator: "#908caa",
    constant: "#c4a7e7",
    brackets: ["#9ccfd8", "#c4a7e7", "#ebbcba", "#f6c177", "#31748f", "#eb6f92"],
  }),
  makePreset("rose-pine-dawn", "Rosé Pine Dawn", {
    base: "vs",
    bg: "#faf4ed",
    surface: "#fffaf3",
    fg: "#575279",
    muted: "#797593",
    faint: "#9893a5",
    border: "#dfdad9",
    accent: "#907aa9",
    danger: "#b4637a",
    warning: "#ea9d34",
    info: "#56949f",
    success: "#286983",
    keyword: "#286983",
    string: "#ea9d34",
    number: "#d7827e",
    function: "#d7827e",
    property: "#56949f",
    type: "#56949f",
    tag: "#b4637a",
    operator: "#797593",
    constant: "#907aa9",
    brackets: ["#56949f", "#907aa9", "#d7827e", "#ea9d34", "#286983", "#b4637a"],
  }),
  makePreset("nord", "Nord", {
    base: "vs-dark",
    bg: "#2e3440",
    surface: "#272c36",
    fg: "#d8dee9",
    muted: "#9aa5b8",
    faint: "#616e88",
    border: "#3b4252",
    accent: "#88c0d0",
    danger: "#bf616a",
    warning: "#ebcb8b",
    info: "#88c0d0",
    success: "#a3be8c",
    keyword: "#81a1c1",
    string: "#a3be8c",
    number: "#b48ead",
    function: "#88c0d0",
    property: "#8fbcbb",
    type: "#ebcb8b",
    tag: "#81a1c1",
    operator: "#81a1c1",
    constant: "#d08770",
    brackets: ["#88c0d0", "#b48ead", "#a3be8c", "#ebcb8b", "#81a1c1", "#d08770"],
  }),
  makePreset("kanagawa", "Kanagawa", {
    base: "vs-dark",
    bg: "#1f1f28",
    surface: "#16161d",
    fg: "#dcd7ba",
    muted: "#938aa9",
    faint: "#727169",
    border: "#2a2a37",
    accent: "#7e9cd8",
    danger: "#e82424",
    warning: "#ff9e3b",
    info: "#7e9cd8",
    success: "#98bb6c",
    keyword: "#957fb8",
    string: "#98bb6c",
    number: "#d27e99",
    function: "#7e9cd8",
    property: "#e6c384",
    type: "#7aa89f",
    tag: "#e46876",
    operator: "#c0a36e",
    constant: "#ffa066",
    brackets: ["#7e9cd8", "#957fb8", "#7aa89f", "#e6c384", "#98bb6c", "#d27e99"],
  }),
];

const PRESET_MAP = new Map<string, PresetEntry>(
  PRESET_ENTRIES.map((entry) => [entry.meta.id, entry]),
);

/**
 * Curated list of built-in Monaco themes (adaptive `"arc"` plus dark and light
 * presets) with display labels and preview swatches for theme pickers.
 */
export const MONACO_THEMES: readonly MonacoThemeMeta[] = [
  {
    id: "arc",
    label: "Arc (Auto)",
    appearance: "auto",
    preview: {
      bg: "#0e1015",
      surface: "#151821",
      fg: "#e6e9f0",
      accent: "#6ea8fe",
      keyword: "#c49bff",
      string: "#5eead4",
    },
  },
  ...PRESET_ENTRIES.map((entry) => entry.meta),
];

/** Returns the compiled Monaco theme definition for a built-in static preset. */
export function getMonacoThemeData(
  id: Exclude<BuiltinMonacoThemeId, "arc">,
): monaco.editor.IStandaloneThemeData {
  const entry = PRESET_MAP.get(id);
  if (!entry) {
    throw new Error(`Unknown built-in Monaco theme "${id}"`);
  }
  return buildMonacoThemeData(entry.palette);
}

function isPalette(
  value: MonacoThemePalette | monaco.editor.IStandaloneThemeData,
): value is MonacoThemePalette {
  return "bg" in value && "fg" in value && !("rules" in value);
}

function markRegistered(m: typeof monaco, id: string): void {
  let set = registeredThemes.get(m);
  if (!set) {
    set = new Set();
    registeredThemes.set(m, set);
  }
  set.add(id);
}

/**
 * Registers a custom theme with Monaco from either a concise `MonacoThemePalette`
 * or a raw Monaco `IStandaloneThemeData`.
 */
export function registerMonacoTheme(
  m: typeof monaco,
  id: string,
  theme: MonacoThemePalette | monaco.editor.IStandaloneThemeData,
): void {
  const data = isPalette(theme) ? buildMonacoThemeData(theme) : theme;
  m.editor.defineTheme(id, data);
  markRegistered(m, id);
}

function isArcAutoTheme(theme: MonacoThemeName | undefined): boolean {
  return theme === undefined || theme === "arc" || theme === ARC_MONACO_THEME;
}

/** Reads Arc CSS custom properties from the live document and applies them to Monaco. */
export function applyArcMonacoTheme(m: typeof monaco): void {
  const dark = isDarkRoot();
  const cs =
    typeof document !== "undefined" && typeof getComputedStyle !== "undefined"
      ? getComputedStyle(document.documentElement)
      : undefined;
  function read(name: string, darkFallback: string, lightFallback: string): string {
    const raw = cs?.getPropertyValue(name) ?? "";
    return cssColorToHex(raw, dark ? darkFallback : lightFallback);
  }

  const bg = read("--background", "#0e1015", "#ffffff");
  const surface = read("--sunken", "#151821", "#f6f7f9");
  const fg = read("--foreground", "#e6e9f0", "#181a20");
  const muted = read("--muted-foreground", "#9aa0b2", "#5c6474");
  const faint = read("--faint-foreground", "#636a7d", "#8b92a2");
  const border = read("--border", "#252a36", "#e2e5ec");
  const accent = read("--primary", "#6ea8fe", "#2563eb");
  const danger = read("--danger-foreground", "#f87171", "#dc2626");
  const warning = read("--warning-foreground", "#fbbf24", "#d97706");
  const info = read("--info-foreground", "#60a5fa", "#2563eb");
  const success = read("--success-foreground", "#4ade80", "#16a34a");

  const keyword = read("--code-keyword", "#c49bff", "#7c3aed");
  const string = read("--code-string", "#5eead4", "#0f766e");
  const number = read("--code-number", "#93c5fd", "#1d4ed8");
  const fn = read("--code-function", "#7db2ff", "#2563eb");
  const property = read("--code-property", "#b8d4ea", "#0369a1");
  const type = read("--code-type", "#f098c0", "#be185d");
  const tag = read("--code-tag", "#c49bff", "#7c3aed");

  const data = buildMonacoThemeData({
    base: dark ? "vs-dark" : "vs",
    bg,
    surface,
    fg,
    muted,
    faint,
    border,
    accent,
    danger,
    warning,
    info,
    success,
    keyword,
    string,
    number,
    function: fn,
    property,
    type,
    tag,
    brackets: [fn, keyword, string, type, number, property],
  });

  m.editor.defineTheme(ARC_MONACO_THEME, data);
  m.editor.setTheme(ARC_MONACO_THEME);
}

/**
 * Applies any built-in preset (e.g. `"tokyo-night"`, `"catppuccin-mocha"`,
 * `"github-light"`), the adaptive `"arc"` theme, or a custom registered theme ID
 * to Monaco. Returns the resolved Monaco theme name.
 */
export function applyMonacoTheme(m: typeof monaco, theme?: MonacoThemeName): string {
  if (isArcAutoTheme(theme)) {
    applyArcMonacoTheme(m);
    return ARC_MONACO_THEME;
  }
  const id = theme ?? ARC_MONACO_THEME;
  const preset = PRESET_MAP.get(id);
  if (preset && !registeredThemes.get(m)?.has(id)) {
    m.editor.defineTheme(id, buildMonacoThemeData(preset.palette));
    markRegistered(m, id);
  }
  m.editor.setTheme(id);
  return id;
}

/**
 * Syncs Monaco's theme with Arc's CSS custom properties and observes root
 * theme toggles (`data-theme`, `class`, `style`). Returns a cleanup callback.
 */
export function syncArcMonacoTheme(m: typeof monaco): () => void {
  applyArcMonacoTheme(m);
  observerRefs += 1;
  if (
    typeof MutationObserver !== "undefined" &&
    typeof document !== "undefined" &&
    themeObserver === undefined
  ) {
    themeObserver = new MutationObserver(() => {
      // Defer one microtask/frame so stylesheets for the new theme settle.
      queueMicrotask(() => applyArcMonacoTheme(m));
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
  }
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    themeMedia === undefined
  ) {
    themeMedia = window.matchMedia("(prefers-color-scheme: dark)");
    themeMediaHandler = () => queueMicrotask(() => applyArcMonacoTheme(m));
    themeMedia.addEventListener("change", themeMediaHandler);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    observerRefs = Math.max(0, observerRefs - 1);
    if (observerRefs === 0) {
      themeObserver?.disconnect();
      themeObserver = undefined;
      if (themeMedia !== undefined && themeMediaHandler !== undefined) {
        themeMedia.removeEventListener("change", themeMediaHandler);
      }
      themeMedia = undefined;
      themeMediaHandler = undefined;
    }
  };
}

/**
 * Applies `theme` to Monaco and, when using the adaptive `"arc"` theme, keeps
 * it synced with live Arc dark/light changes. Returns a cleanup callback.
 */
export function syncMonacoTheme(m: typeof monaco, theme?: MonacoThemeName): () => void {
  if (isArcAutoTheme(theme)) {
    return syncArcMonacoTheme(m);
  }
  applyMonacoTheme(m, theme);
  return () => {};
}
