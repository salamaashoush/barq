import { describe, expect, test } from "bun:test";
import type * as monaco from "monaco-editor";

import { type EditorCoverage, coverageDecorations } from "./coverage.ts";

function range(line: number): monaco.IRange {
  return { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 };
}

describe("coverageDecorations", () => {
  test("a gutter bar per line in its mark's class, whole line", () => {
    const coverage: EditorCoverage = {
      lines: new Map([
        [1, "covered"],
        [3, "uncovered"],
        [4, "partial"],
      ]),
    };
    const decorations = coverageDecorations(coverage, 10, range);
    expect(
      decorations.map((one) => [one.range.startLineNumber, one.options.linesDecorationsClassName]),
    ).toEqual([
      [1, "arc-monaco-coverage arc-monaco-coverage-covered"],
      [3, "arc-monaco-coverage arc-monaco-coverage-uncovered"],
      [4, "arc-monaco-coverage arc-monaco-coverage-partial"],
    ]);
    expect(decorations.every((one) => one.options.isWholeLine === true)).toBe(true);
  });

  test("lines the model does not have are left out, and no coverage draws nothing", () => {
    const coverage: EditorCoverage = {
      lines: new Map([
        [0, "covered"],
        [2, "covered"],
        [6, "uncovered"],
        [1.5, "partial"],
      ]),
    };
    expect(coverageDecorations(coverage, 5, range).map((one) => one.range.startLineNumber)).toEqual(
      [2],
    );
    expect(coverageDecorations(undefined, 5, range)).toEqual([]);
  });
});
