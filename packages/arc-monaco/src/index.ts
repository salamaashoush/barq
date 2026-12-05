export type * as monaco from "monaco-editor";
export { loadMonaco } from "./load-monaco.ts";
export { type CoverageMark, type EditorCoverage } from "./coverage.ts";
export {
  type MonacoCursor,
  MonacoEditor,
  type MonacoEditorProps,
  type MonacoInlineAnnotation,
  type MonacoReveal,
  type MonacoSpan,
  monacoEditorStyles,
} from "./monaco-editor.tsx";
export { defineMonacoLanguage } from "./define-language.ts";
export { editorCommands } from "./editor-commands.ts";
export { MonacoDiff, type MonacoDiffProps, monacoDiffStyles } from "./monaco-diff.tsx";
export {
  type LspCommandInvocation,
  type MonacoLanguageClient,
  type MonacoLanguageClientOptions,
  monacoLanguageClient,
} from "./lsp-client.ts";
export {
  type FlattenedFileEdits,
  type MonacoMarkdownString,
  type MonacoPositionLike,
  type MonacoRangeLike,
  applySemanticTokensDelta,
  applyTextEditsToString,
  flattenWorkspaceEdit,
  lspMarkupToMarkdown,
  lspToMonacoCompletionKind,
  lspToMonacoHighlightKind,
  lspToMonacoPosition,
  lspToMonacoRange,
  lspToMonacoSeverity,
  lspToMonacoSymbolKind,
  monacoToLspPosition,
  monacoToLspRange,
} from "./lsp-converters.ts";
export {
  ARC_MONACO_THEME,
  type BuiltinMonacoThemeId,
  MONACO_THEMES,
  type MonacoThemeAppearance,
  type MonacoThemeMeta,
  type MonacoThemeName,
  type MonacoThemePalette,
  type MonacoThemePreview,
  applyArcMonacoTheme,
  applyMonacoTheme,
  buildMonacoThemeData,
  cssColorToHex,
  getMonacoThemeData,
  registerMonacoTheme,
  syncArcMonacoTheme,
  syncMonacoTheme,
} from "./theme.ts";
export { ensureMonacoWorkers } from "./workers.ts";
