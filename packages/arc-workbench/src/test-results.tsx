import {
  type Child,
  For,
  type JSXElement,
  Show,
  createEffect,
  createMemo,
  createSignal,
} from "@barqjs/core";
import { useLocale } from "@barqjs/aria/i18n";
import { controllable } from "@barqjs/aria/utils";
import { Play } from "@barqjs/lucide/icons/play";
import { RotateCcw } from "@barqjs/lucide/icons/rotate-ccw";
import { Square } from "@barqjs/lucide/icons/square";
import { Button } from "@barqjs/ui/button";
import { isServer } from "@barqjs/web";

import {
  type ArcMessages,
  type Customisable,
  IconButton,
  type SourceLocation,
  StatusIcon,
  type StatusIconKind,
  documentName,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  codeSurface,
  edge,
  fg,
  gap,
  glyph,
  layout,
  rounded,
  space,
  surface,
  truncate,
  type,
} from "@barqjs/arc/style";
import { cachedNumberFormat } from "./number-format.ts";
import { PaneSection } from "./pane.tsx";
import {
  type OpenFocus,
  type ResultItem,
  ResultTree,
  type ResultTreeControls,
  type ResultTreeSlots,
} from "./result-tree.tsx";
import * as english from "@barqjs/arc/english";

const WORDS = {
  testResults: english.testResults,
  testResult: english.testResult,
  runAllTests: english.runAllTests,
  rerunFailedTests: english.rerunFailedTests,
  stopTests: english.stopTests,
  testStatuses: english.testStatuses,
  testsTook: english.testsTook,
  testsLoading: english.testsLoading,
  testsEmpty: english.testsEmpty,
  testsNoMatches: english.testsNoMatches,
  testChoose: english.testChoose,
  goToSource: english.goToSource,
  rerunTest: english.rerunTest,
  runTest: english.runTest,
  testActual: english.testActual,
  testExpected: english.testExpected,
  testFailed: english.testFailed,
  testPassed: english.testPassed,
  testQueued: english.testQueued,
  testRunning: english.testRunning,
  testSkipped: english.testSkipped,
  resultPlace: english.resultPlace,
  cursorPosition: english.cursorPosition,
  coverage: english.coverage,
  coverageNone: english.coverageNone,
  coverageOf: english.coverageOf,
};

export type TestStatus = "passed" | "failed" | "skipped" | "running" | "queued";

export const TEST_STATUSES: readonly TestStatus[] = [
  "failed",
  "passed",
  "skipped",
  "running",
  "queued",
];

/** Why a test failed. */
export interface TestFailure {
  message: string;
  /** What the assertion wanted, as text: compared with `actual` in a diff. */
  expected?: string;
  /** What it got. */
  actual?: string;
  /** The language `expected` and `actual` are written in, for their colours. */
  language?: string;
  /** Where it failed: the assertion's line. */
  location?: SourceLocation;
  /** The stack or trace, as the runner printed it. */
  trace?: string;
}

/** A test, or a suite of them when it has `children`. */
export interface TestNode {
  id: string;
  name: string;
  /** A test's result. A suite's is its tests' unless it is given. */
  status?: TestStatus;
  /** How long it took, in milliseconds. */
  duration?: number;
  failure?: TestFailure;
  /** Where it is written. */
  location?: SourceLocation;
  children?: readonly TestNode[];
}

export type TestCounts = Record<TestStatus, number>;

function leaves(nodes: readonly TestNode[]): TestNode[] {
  return nodes.flatMap((node) => (node.children === undefined ? [node] : leaves(node.children)));
}

/** How many tests, not suites, are in each status. A test with none is queued. */
export function testCounts(nodes: readonly TestNode[]): TestCounts {
  const counts: TestCounts = { passed: 0, failed: 0, skipped: 0, running: 0, queued: 0 };
  for (const test of leaves(nodes)) counts[test.status ?? "queued"]++;
  return counts;
}

/** A suite's status from its tests': failed beats running beats queued; all skipped is skipped. */
export function testStatus(node: TestNode): TestStatus {
  if (node.status !== undefined || node.children === undefined) return node.status ?? "queued";
  const counts = testCounts(node.children);
  if (counts.failed > 0) return "failed";
  if (counts.running > 0) return "running";
  if (counts.queued > 0) return "queued";
  if (counts.passed > 0) return "passed";
  return "skipped";
}

/** A test's or a run's length as a runner writes it: `12 ms`, `1.24 s`. */
export function testDurationText(milliseconds: number, locale: string): string {
  const seconds = milliseconds >= 1000;
  return cachedNumberFormat(locale, seconds ? "duration-s" : "duration-ms", {
    style: "unit",
    unit: seconds ? "second" : "millisecond",
    unitDisplay: "narrow",
    maximumFractionDigits: seconds ? 2 : 0,
  }).format(seconds ? milliseconds / 1000 : milliseconds);
}

function statusName(
  status: TestStatus,
  messages: Pick<
    ArcMessages,
    | "goToSource"
    | "rerunFailedTests"
    | "rerunTest"
    | "runAllTests"
    | "runTest"
    | "stopTests"
    | "testActual"
    | "testChoose"
    | "testExpected"
    | "testFailed"
    | "testPassed"
    | "testQueued"
    | "testResult"
    | "testResults"
    | "testRunning"
    | "testSkipped"
    | "testStatuses"
    | "testsEmpty"
    | "testsLoading"
    | "testsNoMatches"
    | "testsTook"
    | "resultPlace"
    | "cursorPosition"
  >,
): string {
  switch (status) {
    case "passed":
      return messages.testPassed;
    case "failed":
      return messages.testFailed;
    case "skipped":
      return messages.testSkipped;
    case "running":
      return messages.testRunning;
    default:
      return messages.testQueued;
  }
}

const STATUS_KINDS: Record<TestStatus, StatusIconKind> = {
  passed: "success",
  failed: "failure",
  skipped: "skipped",
  running: "running",
  queued: "pending",
};

interface TestStatusIconProps {
  status: TestStatus;
  class?: string;
}

function TestStatusIcon(props: TestStatusIconProps) {
  return (
    <StatusIcon
      kind={STATUS_KINDS[props.status]}
      status={props.status}
      slot="test-results-status"
      class={props.class}
    />
  );
}

const detailStyles = {
  icon: arc(layout.inlineCentre, layout.noShrink, glyph.sm),
  heading: arc(layout.row, gap[2], type.label, layout.minZero),
  meta: arc(type.meta, type.numeric),
  message: arc(codeSurface, type.written, fg.danger, rounded.md, {
    padding: space.x3,
    overflowX: "auto",
    backgroundColor: "var(--danger-subtle)",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "color-mix(in oklab, var(--danger) 20%, transparent)",
  }),
  sides: arc(layout.column, gap[1.5]),
  side: arc(layout.column, gap[1]),
  sideLabel: arc(type.caption, fg.muted),
  sideText: arc(codeSurface, type.written, surface.sunken, edge.all, rounded.md, {
    padding: space.x2,
    overflowX: "auto",
  }),
  diffLegend: arc(layout.row, gap[3], type.caption),
  diffLegendExpected: arc(fg.danger),
  diffLegendActual: arc({ color: "var(--success-foreground)" }),
  diffBlock: arc(codeSurface, type.written, surface.sunken, edge.all, rounded.md, {
    paddingBlock: space.x1,
    overflowX: "auto",
  }),
  diffLine: arc(layout.row, {
    paddingInline: space.x2,
    minWidth: "max-content",
    "&[data-kind=remove]": {
      backgroundColor: "var(--danger-subtle)",
      color: "var(--danger-foreground)",
    },
    "&[data-kind=add]": {
      backgroundColor: "var(--success-subtle)",
      color: "var(--success-foreground)",
    },
  }),
  diffSign: arc(layout.noShrink, {
    width: "2ch",
    userSelect: "none",
    opacity: "0.8",
  }),
  trace: arc(codeSurface, type.written, fg.muted, surface.sunken, edge.all, rounded.md, {
    padding: space.x2,
    overflowX: "auto",
  }),
  source: arc({ alignSelf: "flex-start" }),
  area: arc(layout.column, layout.minZero, { blockSize: "100%", minBlockSize: "0px" }),
  total: arc(type.meta, type.numeric, layout.noShrink, { paddingInline: space.x1 }),
};

type Slots = typeof detailStyles;

/** One thing a coverage report counts: lines, branches, ledger operations. */
export interface CoverageMeasure {
  id: string;
  label: string;
  hit: number;
  total: number;
}

/** A file, a contract or a function, with how much of each measure its tests reached. */
export interface CoverageNode {
  id: string;
  label: string;
  location?: SourceLocation;
  /** Lines, branches, ledger operations: what was hit of what there is. */
  measures: readonly CoverageMeasure[];
  children?: readonly CoverageNode[];
}

export interface TestResultsProps extends Customisable<ResultTreeSlots> {
  /** No edge or corner of its own, for a panel that fills a pane already drawn by what holds it. */
  flush?: boolean;
  tests: readonly TestNode[];
  /** Names the results. @default "Test results" */
  "aria-label"?: string;
  /** Run one test, or a suite's tests. Each row gets a run button. */
  onRun?: (id: string) => void;
  /** The toolbar's Run all. */
  onRunAll?: () => void;
  /** The toolbar's Rerun failed, with the failed tests' ids. */
  onRerunFailed?: (ids: string[]) => void;
  /** A run is going: the run buttons wait, and Stop calls this. */
  onStop?: () => void;
  running?: boolean;
  /** A test was pressed (`preserveFocus`) or entered, or its Go to source: where it, or its failure, is written. */
  onSelect?: (location: SourceLocation, test: TestNode, how: OpenFocus) => void;
  /** The statuses shown. @default every status */
  statuses?: readonly TestStatus[];
  defaultStatuses?: readonly TestStatus[];
  onStatusesChange?: (statuses: TestStatus[]) => void;
  /** The test whose result is shown beside the tree. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelectedChange?: (id: string | null) => void;
  /** The filter, the menus and the run buttons drawn elsewhere: a view's title bar. */
  controls?: ResultTreeControls;
  /** Finding the tests. */
  isLoading?: boolean;
  /** Why the tests could not be found or run. */
  errorMessage?: string;
  /** What no tests at all says. @default "No tests yet" */
  empty?: Child;
  /** Custom expected/actual diff renderer, used instead of the lazy `@barqjs/arc-code` diff or built-in fallback. */
  renderDiff?: (props: TestFailureDiffProps) => Child;
  /** The tree's tallest, a CSS length. @default 28rem */
  height?: string;
  /** What the last run reached, as a Coverage section under the tests. */
  coverage?: readonly CoverageNode[];
  /** A coverage row was opened: draw its document's coverage, go to it. */
  onShowCoverage?: (node: CoverageNode) => void;
  id?: string;
}

export interface TestFailureDiffProps {
  original: string;
  modified: string;
  language?: string;
  originalLabel: string;
  modifiedLabel: string;
}

interface DiffLine {
  kind: "same" | "remove" | "add";
  text: string;
}

function buildDiffLines(expected: string, actual: string): DiffLine[] {
  const left = expected.split("\n");
  const right = actual.split("\n");
  const rows = left.length;
  const cols = right.length;
  if (rows * cols > 40000) {
    return [
      ...left.map((text): DiffLine => ({ kind: "remove", text })),
      ...right.map((text): DiffLine => ({ kind: "add", text })),
    ];
  }
  const table: number[][] = Array.from({ length: rows + 1 }, () =>
    Array.from({ length: cols + 1 }, () => 0),
  );
  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = cols - 1; j >= 0; j -= 1) {
      const row = table[i] as number[];
      const next = table[i + 1] as number[];
      row[j] =
        left[i] === right[j] ? (next[j + 1] ?? 0) + 1 : Math.max(next[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < rows && j < cols) {
    if (left[i] === right[j]) {
      out.push({ kind: "same", text: left[i] ?? "" });
      i += 1;
      j += 1;
    } else if ((table[i + 1]?.[j] ?? 0) >= (table[i]?.[j + 1] ?? 0)) {
      out.push({ kind: "remove", text: left[i] ?? "" });
      i += 1;
    } else {
      out.push({ kind: "add", text: right[j] ?? "" });
      j += 1;
    }
  }
  while (i < rows) {
    out.push({ kind: "remove", text: left[i] ?? "" });
    i += 1;
  }
  while (j < cols) {
    out.push({ kind: "add", text: right[j] ?? "" });
    j += 1;
  }
  return out;
}

interface DiffViewProps {
  original: string;
  modified: string;
  language?: string;
  layout?: "split" | "unified";
  collapseUnchanged?: boolean;
  originalLabel?: string;
  modifiedLabel?: string;
}

type DiffView = (props: DiffViewProps) => JSXElement;

interface CodeDiffModule {
  CodeDiff?: DiffView;
}

const CODE_PACKAGE = "@barqjs/arc-code";

// The diff is CodeMirror's, which workbench never loads up front: it arrives
// with the first failure that has an expected and an actual value.
const [diffView, setDiffView] = createSignal<DiffView | undefined>(undefined, {
  ownedWrite: true,
});
let diffRequested = false;

function loadDiff(): void {
  if (diffRequested) return;
  diffRequested = true;
  void (import(CODE_PACKAGE) as Promise<CodeDiffModule>).then(
    (module) => {
      if (module.CodeDiff !== undefined) setDiffView(() => module.CodeDiff);
    },
    () => {
      // A chunk that did not load leaves the plain expected/actual view.
    },
  );
}

function findTest(nodes: readonly TestNode[], id: string | null): TestNode | undefined {
  if (id === null) return undefined;
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findTest(node.children ?? [], id);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * A test run read as a tree of suites and tests: each one's status and
 * time, the run's counts, and the chosen test's failure beside the tree
 * with what was expected against what came back; under it, what the run
 * covered.
 *
 * ```tsx
 * <TestResults
 *   tests={[{ id: "math", name: "math", children: [
 *     { id: "add", name: "adds", status: "passed", duration: 3 },
 *     { id: "div", name: "divides", status: "failed", failure: { message: "4 is not 5", expected: "5", actual: "4" } },
 *   ] }]}
 *   onRun={(id) => runner.run(id)}
 *   onRunAll={() => runner.run()}
 *   onRerunFailed={(ids) => runner.run(...ids)}
 * />
 * ```
 *
 * A `ResultTree` grouped by suite, with test statuses as its statuses: the
 * arrows choose a test and show its result, Left and Right fold a suite,
 * Enter goes to the test's source through `onSelect`, and each row's run
 * button shows under the pointer and with focus. The status menu counts
 * tests, not suites. The diff is `CodeDiff`, loaded the first time a
 * failure has both sides; until then, and on a server, the two sides are
 * shown as text. `coverage` adds a Coverage section: each node's measures
 * as percentages, a measure with nothing to cover as "none".
 */
export function TestResults(props: TestResultsProps) {
  const messages = useArcMessages(WORDS);
  const locale = useLocale();
  const counts = createMemo(() => testCounts(props.tests));
  const index = createMemo(() => {
    const byId = new Map<string, TestNode>();
    function itemOf(node: TestNode): ResultItem {
      byId.set(node.id, node);
      return {
        id: node.id,
        label: node.name,
        status: testStatus(node),
        ...(node.duration === undefined
          ? {}
          : { end: testDurationText(node.duration, locale().locale) }),
        ...(node.children === undefined ? {} : { children: node.children.map(itemOf) }),
      };
    }
    return { items: props.tests.map(itemOf), byId };
  });
  function failedIds(): string[] {
    return leaves(props.tests)
      .filter((test) => test.status === "failed")
      .map((test) => test.id);
  }
  function total(): number | undefined {
    const timed = props.tests.filter((node) => node.duration !== undefined);
    if (timed.length === props.tests.length && timed.length > 0) {
      return timed.reduce((sum, node) => sum + (node.duration ?? 0), 0);
    }
    const tests = leaves(props.tests).filter((test) => test.duration !== undefined);
    return tests.length === 0
      ? undefined
      : tests.reduce((sum, test) => sum + (test.duration ?? 0), 0);
  }
  function go(node: TestNode, preserveFocus: boolean): void {
    const location = node.failure?.location ?? node.location;
    if (location !== undefined) props.onSelect?.(location, node, { preserveFocus });
  }
  const [selected, setSelected] = controllable<string | null>(
    () => props.selected,
    () => props.defaultSelected ?? null,
    (next) => props.onSelectedChange?.(next),
  );
  function chosen(): TestNode | undefined {
    return findTest(props.tests, selected());
  }

  if (!isServer) {
    createEffect(
      () => {
        const failure = chosen()?.failure;
        return (
          props.renderDiff === undefined &&
          failure?.expected !== undefined &&
          failure.actual !== undefined
        );
      },
      (wanted) => {
        if (wanted) loadDiff();
      },
    );
  }

  return (
    <div class={detailStyles.area} data-slot="test-results-area">
      <ResultTree
        slot="test-results"
        class={props.class}
        className={props.className}
        classes={props.classes}
        id={props.id}
        flush={props.flush}
        height={props.height ?? "28rem"}
        aria-label={props["aria-label"] ?? messages().testResults}
        busy={props.running === true}
        items={index().items}
        shownStatuses={
          props.statuses === undefined
            ? undefined
            : TEST_STATUSES.every((one) => props.statuses?.includes(one))
              ? null
              : props.statuses
        }
        defaultShownStatuses={props.defaultStatuses ?? null}
        onShownStatusesChange={(next) =>
          props.onStatusesChange?.(
            next === null ? [...TEST_STATUSES] : TEST_STATUSES.filter((one) => next.includes(one)),
          )
        }
        selected={selected()}
        onSelectedChange={setSelected}
        controls={props.controls}
        statusesLabel={messages().testStatuses}
        isLoading={props.isLoading}
        loadingText={messages().testsLoading}
        errorMessage={props.errorMessage}
        empty={props.empty ?? messages().testsEmpty}
        noMatches={messages().testsNoMatches}
        detailEmpty={messages().testChoose}
        onOpen={(item, how) => {
          const node = index().byId.get(item.id);
          if (node !== undefined) go(node, how.preserveFocus);
        }}
        actions={
          props.onRun === undefined
            ? undefined
            : (item) => {
                const node = index().byId.get(item.id);
                if (node === undefined) return [];
                const status = testStatus(node);
                return [
                  {
                    id: "run",
                    icon: Play,
                    label:
                      status === "failed" || status === "passed"
                        ? messages().rerunTest(node.name)
                        : messages().runTest(node.name),
                    isDisabled: props.running === true,
                    onAction: () => props.onRun?.(node.id),
                  },
                ];
              }
        }
        toolbarActions={
          <>
            <Show when={props.onRunAll !== undefined}>
              <IconButton
                size="sm"
                tooltipSide="bottom"
                slot="test-results-run-all"
                label={messages().runAllTests}
                isDisabled={props.running === true}
                onPress={() => props.onRunAll?.()}
              >
                <Play />
              </IconButton>
            </Show>
            <Show when={props.onRerunFailed !== undefined}>
              <IconButton
                size="sm"
                tooltipSide="bottom"
                slot="test-results-rerun-failed"
                label={messages().rerunFailedTests}
                isDisabled={props.running === true || counts().failed === 0}
                onPress={() => props.onRerunFailed?.(failedIds())}
              >
                <RotateCcw />
              </IconButton>
            </Show>
            <Show when={props.running === true && props.onStop !== undefined}>
              <IconButton
                size="sm"
                tooltipSide="bottom"
                slot="test-results-stop"
                label={messages().stopTests}
                onPress={() => props.onStop?.()}
              >
                <Square />
              </IconButton>
            </Show>
            <Show when={total() !== undefined}>
              <span class={detailStyles.total} data-slot="test-results-total">
                {messages().testsTook(testDurationText(total() ?? 0, locale().locale))}
              </span>
            </Show>
          </>
        }
        detail={(item) => {
          const node = index().byId.get(item.id);
          return node === undefined ? null : (
            <TestDetail
              node={node}
              classes={detailStyles}
              messages={messages()}
              locale={locale().locale}
              onSelect={props.onSelect === undefined ? undefined : () => go(node, false)}
              renderDiff={props.renderDiff}
            />
          );
        }}
      />
      <Show when={(props.coverage?.length ?? 0) > 0}>
        <CoverageSection
          coverage={props.coverage ?? []}
          onShow={props.onShowCoverage}
          locale={locale().locale}
        />
      </Show>
    </div>
  );
}

interface CoverageSectionProps {
  coverage: readonly CoverageNode[];
  onShow: ((node: CoverageNode) => void) | undefined;
  locale: string;
}

function CoverageSection(props: CoverageSectionProps) {
  const messages = useArcMessages(WORDS);
  function percent(hit: number, total: number): string {
    return cachedNumberFormat(props.locale, "percent", {
      style: "percent",
      maximumFractionDigits: 0,
    }).format(hit / total);
  }
  const index = createMemo(() => {
    const byId = new Map<string, CoverageNode>();
    function itemOf(node: CoverageNode): ResultItem {
      byId.set(node.id, node);
      const counted = node.measures.filter((measure) => measure.total > 0);
      const hit = counted.reduce((sum, measure) => sum + measure.hit, 0);
      const total = counted.reduce((sum, measure) => sum + measure.total, 0);
      return {
        id: node.id,
        label: node.label,
        description: node.measures
          .map(
            (measure) =>
              `${measure.label} ${measure.total === 0 ? messages().coverageNone : percent(measure.hit, measure.total)}`,
          )
          .join(", "),
        end: total === 0 ? messages().coverageNone : percent(hit, total),
        ...(total === 0
          ? {}
          : {
              meter: {
                value: hit,
                max: total,
                label: messages().coverageOf(node.label, hit, total),
                tone: hit === total ? ("success" as const) : ("warning" as const),
              },
            }),
        ...(node.children === undefined ? {} : { children: node.children.map(itemOf) }),
      };
    }
    return { items: props.coverage.map(itemOf), byId };
  });
  return (
    <PaneSection title={messages().coverage} bodyPadding="list" data-slot="test-results-coverage">
      <ResultTree
        slot="test-results-coverage"
        flush
        toolbar={false}
        aria-label={messages().coverage}
        items={index().items}
        onOpen={(item) => {
          const node = index().byId.get(item.id);
          if (node !== undefined) props.onShow?.(node);
        }}
      />
    </PaneSection>
  );
}

interface TestDetailProps {
  node: TestNode;
  classes: Slots;
  messages: Pick<
    ArcMessages,
    | "goToSource"
    | "rerunFailedTests"
    | "rerunTest"
    | "runAllTests"
    | "runTest"
    | "stopTests"
    | "testActual"
    | "testChoose"
    | "testExpected"
    | "testFailed"
    | "testPassed"
    | "testQueued"
    | "testResult"
    | "testResults"
    | "testRunning"
    | "testSkipped"
    | "testStatuses"
    | "testsEmpty"
    | "testsLoading"
    | "testsNoMatches"
    | "testsTook"
    | "resultPlace"
    | "cursorPosition"
  >;
  locale: string;
  onSelect: (() => void) | undefined;
  renderDiff: ((props: TestFailureDiffProps) => Child) | undefined;
}

function TestDetail(props: TestDetailProps) {
  const node = props.node;
  const failure = node.failure;
  const location = failure?.location ?? node.location;
  function status(): TestStatus {
    return testStatus(node);
  }
  function fallbackLines(): DiffLine[] {
    if (failure?.expected === undefined || failure.actual === undefined) return [];
    return buildDiffLines(failure.expected, failure.actual);
  }
  return (
    <>
      <div class={props.classes.heading} data-slot="test-results-heading">
        <TestStatusIcon status={status()} class={props.classes.icon} />
        <span class={truncate} dir="auto">
          {node.name}
        </span>
      </div>
      <p class={props.classes.meta} data-slot="test-results-summary">
        {statusName(status(), props.messages)}
        <Show when={node.duration !== undefined}>
          {` · ${testDurationText(node.duration ?? 0, props.locale)}`}
        </Show>
        <Show when={location !== undefined}>
          {` · ${props.messages.resultPlace(
            documentName(location?.uri ?? ""),
            props.messages.cursorPosition(location?.line ?? 1, location?.column ?? 1),
          )}`}
        </Show>
      </p>
      <Show when={failure !== undefined}>
        <pre class={props.classes.message} data-slot="test-results-message" dir="ltr">
          {failure?.message}
        </pre>
      </Show>
      <Show when={failure?.expected !== undefined && failure.actual !== undefined}>
        <Show
          when={props.renderDiff !== undefined}
          fallback={
            <Show
              when={diffView() !== undefined}
              fallback={
                <div class={props.classes.sides} data-slot="test-results-sides">
                  <div class={props.classes.diffLegend}>
                    <span class={props.classes.diffLegendExpected}>
                      {`- ${props.messages.testExpected}`}
                    </span>
                    <span class={props.classes.diffLegendActual}>
                      {`+ ${props.messages.testActual}`}
                    </span>
                  </div>
                  <div class={props.classes.diffBlock} dir="ltr">
                    <For each={fallbackLines()}>
                      {(line: DiffLine) => (
                        <div class={props.classes.diffLine} data-kind={line.kind}>
                          <span class={props.classes.diffSign} aria-hidden="true">
                            {line.kind === "remove" ? "-" : line.kind === "add" ? "+" : " "}
                          </span>
                          <span>{line.text || " "}</span>
                        </div>
                      )}
                    </For>
                  </div>
                </div>
              }
            >
              <FailureDiff failure={failure as TestFailure} messages={props.messages} />
            </Show>
          }
        >
          <div data-slot="test-results-diff">
            {props.renderDiff?.({
              original: failure?.expected ?? "",
              modified: failure?.actual ?? "",
              language: failure?.language,
              originalLabel: props.messages.testExpected,
              modifiedLabel: props.messages.testActual,
            })}
          </div>
        </Show>
      </Show>
      <Show when={failure?.trace !== undefined}>
        <pre class={props.classes.trace} data-slot="test-results-trace" dir="ltr">
          {failure?.trace}
        </pre>
      </Show>
      <Show when={props.onSelect !== undefined && location !== undefined}>
        <Button
          size="xs"
          variant="outline"
          class={props.classes.source}
          data-slot="test-results-source"
          onPress={() => props.onSelect?.()}
        >
          {props.messages.goToSource}
        </Button>
      </Show>
    </>
  );
}

interface FailureDiffProps {
  failure: TestFailure;
  messages: Pick<
    ArcMessages,
    | "goToSource"
    | "rerunFailedTests"
    | "rerunTest"
    | "runAllTests"
    | "runTest"
    | "stopTests"
    | "testActual"
    | "testChoose"
    | "testExpected"
    | "testFailed"
    | "testPassed"
    | "testQueued"
    | "testResult"
    | "testResults"
    | "testRunning"
    | "testSkipped"
    | "testStatuses"
    | "testsEmpty"
    | "testsLoading"
    | "testsNoMatches"
    | "testsTook"
    | "resultPlace"
    | "cursorPosition"
  >;
}

function FailureDiff(props: FailureDiffProps) {
  const Diff = diffView() as DiffView;
  return (
    <div data-slot="test-results-diff">
      <Diff
        original={props.failure.expected ?? ""}
        modified={props.failure.actual ?? ""}
        language={props.failure.language}
        layout="unified"
        collapseUnchanged={false}
        originalLabel={props.messages.testExpected}
        modifiedLabel={props.messages.testActual}
      />
    </div>
  );
}
