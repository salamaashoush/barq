import type * as lsp from "vscode-languageserver-protocol";

/** Minimal Monaco-compatible shapes so conversion helpers stay pure and testable without DOM. */
export interface MonacoPositionLike {
  lineNumber: number;
  column: number;
}

export interface MonacoRangeLike {
  startLineNumber: number;
  startColumn: number;
  endLineNumber: number;
  endColumn: number;
}

export function lspToMonacoPosition(pos: lsp.Position): MonacoPositionLike {
  return {
    lineNumber: pos.line + 1,
    column: pos.character + 1,
  };
}

export function monacoToLspPosition(pos: MonacoPositionLike): lsp.Position {
  return {
    line: Math.max(0, pos.lineNumber - 1),
    character: Math.max(0, pos.column - 1),
  };
}

export function lspToMonacoRange(range: lsp.Range): MonacoRangeLike {
  return {
    startLineNumber: range.start.line + 1,
    startColumn: range.start.character + 1,
    endLineNumber: range.end.line + 1,
    endColumn: range.end.character + 1,
  };
}

export function monacoToLspRange(range: MonacoRangeLike): lsp.Range {
  return {
    start: {
      line: Math.max(0, range.startLineNumber - 1),
      character: Math.max(0, range.startColumn - 1),
    },
    end: {
      line: Math.max(0, range.endLineNumber - 1),
      character: Math.max(0, range.endColumn - 1),
    },
  };
}

/** Maps LSP DiagnosticSeverity (1..4) to Monaco MarkerSeverity (8, 4, 2, 1). */
export function lspToMonacoSeverity(severity?: lsp.DiagnosticSeverity): number {
  switch (severity) {
    case 1:
      return 8; // MarkerSeverity.Error
    case 2:
      return 4; // MarkerSeverity.Warning
    case 3:
      return 2; // MarkerSeverity.Info
    case 4:
      return 1; // MarkerSeverity.Hint
    default:
      return 8;
  }
}

/** Maps LSP CompletionItemKind (1..25) to Monaco CompletionItemKind enum values. */
export function lspToMonacoCompletionKind(kind?: lsp.CompletionItemKind): number {
  switch (kind) {
    case 1:
      return 18; // Text
    case 2:
      return 0; // Method
    case 3:
      return 1; // Function
    case 4:
      return 2; // Constructor
    case 5:
      return 3; // Field
    case 6:
      return 4; // Variable
    case 7:
      return 5; // Class
    case 8:
      return 7; // Interface
    case 9:
      return 8; // Module
    case 10:
      return 9; // Property
    case 11:
      return 12; // Unit
    case 12:
      return 13; // Value
    case 13:
      return 15; // Enum
    case 14:
      return 17; // Keyword
    case 15:
      return 27; // Snippet
    case 16:
      return 19; // Color
    case 17:
      return 20; // File
    case 18:
      return 21; // Reference
    case 19:
      return 23; // Folder
    case 20:
      return 16; // EnumMember
    case 21:
      return 14; // Constant
    case 22:
      return 6; // Struct
    case 23:
      return 10; // Event
    case 24:
      return 11; // Operator
    case 25:
      return 24; // TypeParameter
    default:
      return 18;
  }
}

/** Maps LSP SymbolKind (1..26) to Monaco SymbolKind (0..25). */
export function lspToMonacoSymbolKind(kind: lsp.SymbolKind): number {
  return Math.max(0, kind - 1);
}

/** Maps LSP DocumentHighlightKind (1..3) to Monaco DocumentHighlightKind (0..2). */
export function lspToMonacoHighlightKind(kind?: lsp.DocumentHighlightKind): number {
  switch (kind) {
    case 2:
      return 1; // Read
    case 3:
      return 2; // Write
    default:
      return 0; // Text
  }
}

export interface MonacoMarkdownString {
  value: string;
  isTrusted?: boolean;
}

export interface FlattenedFileEdits {
  uri: string;
  edits: lsp.TextEdit[];
}

export function lspMarkupToMarkdown(
  contents: lsp.MarkupContent | lsp.MarkedString | lsp.MarkedString[] | string | undefined,
): MonacoMarkdownString[] {
  if (contents === undefined) return [];
  if (typeof contents === "string") return [{ value: contents }];
  if (Array.isArray(contents)) {
    return contents.map((item) =>
      typeof item === "string"
        ? { value: item }
        : { value: `\`\`\`${item.language}\n${item.value}\n\`\`\`` },
    );
  }
  if ("kind" in contents) {
    return [{ value: contents.value, isTrusted: true }];
  }
  return [{ value: `\`\`\`${contents.language}\n${contents.value}\n\`\`\`` }];
}

/**
 * Applies LSP `SemanticTokensEdit[]` onto a previous flat `Uint32Array` of
 * semantic token integers (`deltaLine, deltaStart, length, tokenType, mods`).
 */
export function applySemanticTokensDelta(
  previous: Uint32Array,
  edits: readonly lsp.SemanticTokensEdit[],
): Uint32Array {
  const arr = Array.from(previous);
  const sorted = edits.toSorted((a, b) => b.start - a.start);
  for (const edit of sorted) {
    const insert = edit.data ? Array.from(edit.data) : [];
    arr.splice(edit.start, edit.deleteCount, ...insert);
  }
  return new Uint32Array(arr);
}

/**
 * Normalizes a `WorkspaceEdit` (`changes` or `documentChanges`) into a flat
 * list of `{ uri, edits }` entries ready to apply to Monaco models or VFS.
 */
export function flattenWorkspaceEdit(edit: lsp.WorkspaceEdit): FlattenedFileEdits[] {
  const byUri = new Map<string, lsp.TextEdit[]>();
  function push(
    uri: string,
    edits: readonly (lsp.TextEdit | lsp.AnnotatedTextEdit | lsp.SnippetTextEdit)[],
  ): void {
    const list = byUri.get(uri) ?? [];
    for (const e of edits) {
      list.push({ range: e.range, newText: "newText" in e ? e.newText : e.snippet.value });
    }
    byUri.set(uri, list);
  }
  if (edit.documentChanges) {
    for (const change of edit.documentChanges) {
      if ("textDocument" in change && "edits" in change) {
        push(change.textDocument.uri, change.edits);
      }
    }
  } else if (edit.changes) {
    for (const [uri, edits] of Object.entries(edit.changes)) {
      push(uri, edits);
    }
  }
  return [...byUri.entries()].map(([uri, edits]) => ({ uri, edits }));
}

/** Applies a set of non-overlapping LSP `TextEdit[]` onto a plain text string. */
export function applyTextEditsToString(text: string, edits: readonly lsp.TextEdit[]): string {
  const lines = text.split("\n");
  const lineStarts: number[] = [0];
  for (let i = 0; i < lines.length - 1; i++) {
    lineStarts.push(lineStarts[i]! + lines[i]!.length + 1);
  }
  function offsetOf(pos: lsp.Position): number {
    const lineIdx = Math.max(0, Math.min(pos.line, lineStarts.length - 1));
    const lineStart = lineStarts[lineIdx] ?? text.length;
    return Math.max(0, Math.min(lineStart + Math.max(0, pos.character), text.length));
  }
  const resolved = edits
    .map((e) => ({
      start: offsetOf(e.range.start),
      end: offsetOf(e.range.end),
      newText: e.newText,
    }))
    .toSorted((a, b) => b.start - a.start || b.end - a.end);
  let out = text;
  for (const e of resolved) {
    out = out.slice(0, e.start) + e.newText + out.slice(e.end);
  }
  return out;
}
