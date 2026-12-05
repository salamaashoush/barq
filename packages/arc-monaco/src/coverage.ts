import type * as monaco from "monaco-editor";

export type CoverageMark = "covered" | "uncovered" | "partial";

/** Which lines a run reached, by one-based line number. */
export interface EditorCoverage {
  lines: ReadonlyMap<number, CoverageMark>;
}

/** The gutter bar of each covered, uncovered or partly covered line that the model has. */
export function coverageDecorations(
  coverage: EditorCoverage | undefined,
  lineCount: number,
  range: (line: number) => monaco.IRange,
): monaco.editor.IModelDeltaDecoration[] {
  if (coverage === undefined) return [];
  const out: monaco.editor.IModelDeltaDecoration[] = [];
  for (const [line, mark] of coverage.lines) {
    if (!Number.isInteger(line) || line < 1 || line > lineCount) continue;
    out.push({
      range: range(line),
      options: {
        isWholeLine: true,
        linesDecorationsClassName: `arc-monaco-coverage arc-monaco-coverage-${mark}`,
      },
    });
  }
  return out;
}
