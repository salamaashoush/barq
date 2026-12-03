import { describe, expect, test } from "bun:test";

import {
  applySemanticTokensDelta,
  applyTextEditsToString,
  flattenWorkspaceEdit,
  lspMarkupToMarkdown,
  lspToMonacoCompletionKind,
  lspToMonacoPosition,
  lspToMonacoRange,
  lspToMonacoSeverity,
  monacoToLspPosition,
  monacoToLspRange,
} from "./lsp-converters.ts";
import { cssColorToHex } from "./theme.ts";

describe("monaco lsp converters", () => {
  test("converts positions and ranges bidirectionally between 0-based LSP and 1-based Monaco", () => {
    const pos = { line: 4, character: 9 };
    const mPos = lspToMonacoPosition(pos);
    expect(mPos).toEqual({ lineNumber: 5, column: 10 });
    expect(monacoToLspPosition(mPos)).toEqual(pos);

    const range = { start: { line: 1, character: 2 }, end: { line: 3, character: 7 } };
    const mRange = lspToMonacoRange(range);
    expect(mRange).toEqual({ startLineNumber: 2, startColumn: 3, endLineNumber: 4, endColumn: 8 });
    expect(monacoToLspRange(mRange)).toEqual(range);
  });

  test("maps severities, completion kinds, and hover markup", () => {
    expect(lspToMonacoSeverity(1)).toBe(8);
    expect(lspToMonacoSeverity(2)).toBe(4);
    expect(lspToMonacoSeverity(3)).toBe(2);
    expect(lspToMonacoSeverity(4)).toBe(1);
    expect(lspToMonacoCompletionKind(3)).toBe(1);
    expect(lspToMonacoCompletionKind(15)).toBe(27);

    expect(lspMarkupToMarkdown({ kind: "markdown", value: "**hi**" })).toEqual([
      { value: "**hi**", isTrusted: true },
    ]);
    expect(lspMarkupToMarkdown({ language: "pact", value: "(defun f ())" })).toEqual([
      { value: "```pact\n(defun f ())\n```" },
    ]);
  });

  test("applies semantic token deltas accurately", () => {
    const base = new Uint32Array([0, 1, 6, 0, 0, 1, 2, 4, 2, 1, 1, 0, 3, 5, 0]);
    const next = applySemanticTokensDelta(base, [
      { start: 5, deleteCount: 5, data: [1, 2, 8, 2, 1] },
    ]);
    expect(Array.from(next)).toEqual([0, 1, 6, 0, 0, 1, 2, 8, 2, 1, 1, 0, 3, 5, 0]);
  });

  test("flattens workspace edits and applies text edits to plain strings", () => {
    const flat = flattenWorkspaceEdit({
      documentChanges: [
        {
          textDocument: { uri: "file:///a.pact", version: 1 },
          edits: [
            {
              range: { start: { line: 0, character: 7 }, end: { line: 0, character: 10 } },
              newText: "bar",
            },
            {
              range: { start: { line: 1, character: 2 }, end: { line: 1, character: 5 } },
              newText: "bar",
            },
          ],
        },
      ],
    });
    expect(flat.length).toBe(1);
    const updated = applyTextEditsToString("(defun foo ()\n  foo)\n", flat[0]!.edits);
    expect(updated).toBe("(defun bar ()\n  bar)\n");
  });

  test("cssColorToHex normalizes hex and rgb strings cleanly", () => {
    expect(cssColorToHex("#abc", "#000000")).toBe("#aabbcc");
    expect(cssColorToHex("#112233", "#000000")).toBe("#112233");
    expect(cssColorToHex("rgb(16, 32, 48)", "#000000")).toBe("#102030");
    expect(cssColorToHex("", "#123456")).toBe("#123456");
  });
});
