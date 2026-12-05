import { createMemo, createSignal } from "@barqjs/core";
import { SegmentedControl, Stack, Text } from "@barqjs/arc";
import { type CoverageMark, type EditorCoverage, MonacoEditor } from "@barqjs/arc-monaco";

const SOURCE = `export function grade(score: number): string {
  if (score < 0 || score > 100) {
    throw new RangeError("A score is 0 to 100");
  }
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  return score >= 50 ? "C" : "F";
}
`;

const RUN: ReadonlyArray<readonly [number, CoverageMark]> = [
  [1, "covered"],
  [2, "partial"],
  [3, "uncovered"],
  [5, "covered"],
  [6, "covered"],
  [7, "partial"],
];

export default function MonacoCoverage() {
  const [shown, setShown] = createSignal("on");
  const coverage = createMemo((): EditorCoverage | undefined =>
    shown() === "on" ? { lines: new Map(RUN) } : undefined,
  );
  return (
    <Stack gap={3}>
      <SegmentedControl
        aria-label="Coverage"
        size="sm"
        items={[
          { value: "on", label: "Show coverage" },
          { value: "off", label: "Hide coverage" },
        ]}
        value={shown()}
        onChange={setShown}
      />
      <MonacoEditor
        uri="file:///gallery/grade.ts"
        value={SOURCE}
        minHeight={200}
        label="grade.ts"
        readOnly
        coverage={coverage()}
      />
      <Text size="xs" color="muted">
        The last test run's lines in the gutter: covered, partly covered (a branch not taken) and
        never reached.
      </Text>
    </Stack>
  );
}
