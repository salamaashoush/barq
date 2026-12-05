import {
  type Child,
  For,
  type JSXElement,
  Show,
  createEffect,
  children,
  createMemo,
  createSignal,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import { useLocale } from "@barqjs/aria/i18n";
import {
  Tree,
  TreeItem,
  TreeItemContent,
  TreeItemExpandButton,
  type TreeItemRenderState,
} from "@barqjs/aria/tree";
import { controllable } from "@barqjs/aria/utils";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Play } from "@barqjs/lucide/icons/play";
import { RotateCcw } from "@barqjs/lucide/icons/rotate-ccw";
import { Square } from "@barqjs/lucide/icons/square";
import { on } from "@barqjs/ui/conditions";
import { Button } from "@barqjs/ui/button";
import { icon } from "@barqjs/ui/shared-icon";
import { Spinner } from "@barqjs/ui/spinner";
import { srOnly } from "@barqjs/ui/sr-only";
import { ToggleGroup, ToggleGroupItem } from "@barqjs/ui/toggle-group";
import { isServer } from "@barqjs/web";

import { codeSurface } from "@barqjs/arc/style";
import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import { type SourceLocation, documentName, positionText } from "@barqjs/arc";
import {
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
import { EmptyState } from "@barqjs/arc";
import { StatusIcon, type StatusIconKind } from "@barqjs/arc";
import { IconButton } from "@barqjs/arc";
import { type ArcMessages, useArcMessages } from "@barqjs/arc";
import { treeViewStyles } from "@barqjs/arc";
import { cachedNumberFormat } from "./number-format.ts";
import { centeredEmptyState } from "./panel-empty.ts";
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

const tree = treeViewStyles();

export const testResultsStyles = variants({
  slots: {
    // The container the body's columns ask about: a query never reads the element it styles.
    root: arc(layout.container, layout.column, layout.minZero, layout.clip, surface.bordered),
    toolbar: arc(layout.row, layout.wrap, gap[2], edge.bottom, {
      boxSizing: "border-box",
      minBlockSize: "calc(var(--spacing) * 11 + 1px)",
      padding: space.x2,
    }),
    actions: arc(layout.row, gap[1]),
    statuses: arc(layout.minZero, layout.scrollInline),
    status: arc(gap[1]),
    count: arc(type.numeric, fg.muted),
    total: arc(type.meta, type.numeric, layout.pushEnd),
    body: arc(layout.container, layout.minZero, layout.grow, layout.minZeroBlock, {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      [on.cqLg]: { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" },
    }),
    tree: arc(layout.scrollBlock, {
      padding: space.x1,
      maxHeight: "var(--tests-height, 28rem)",
    }),
    row: arc({}),
    content: arc({}),
    expand: arc({}),
    spacer: arc({}),
    icon: arc(layout.inlineCentre, layout.noShrink, glyph.sm),
    name: arc(truncate, layout.minZero),
    duration: arc(type.meta, type.numeric, layout.noShrink, layout.pushEnd),
    run: arc(layout.noShrink),
    detail: arc(layout.column, gap[3], layout.minZero, layout.scrollBlock, edge.top, {
      padding: space.x3,
      [on.cqLg]: { borderBlockStartWidth: "0px", borderInlineStartWidth: "1px" },
    }),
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
    hint: arc(type.meta),
    empty: arc(layout.grow, layout.centre, gap[2], type.sm, fg.muted, {
      padding: space.x4,
      textAlign: "center",
    }),
  },
  variants: {
    flush: { true: { root: arc(edge.none, rounded.none) }, false: {} },
  },
});

type Slots = ReturnType<typeof testResultsStyles>;

export interface TestResultsProps extends Customisable<Slots> {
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
  /** Enter on a test, or its Go to source: where it, or its failure, is written. */
  onSelect?: (location: SourceLocation, test: TestNode) => void;
  /** The statuses shown. @default every status */
  statuses?: readonly TestStatus[];
  defaultStatuses?: readonly TestStatus[];
  onStatusesChange?: (statuses: TestStatus[]) => void;
  /** The test whose result is shown beside the tree. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelectedChange?: (id: string | null) => void;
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

interface Shown {
  node: TestNode;
  children?: Shown[];
}

function filtered(nodes: readonly TestNode[], wanted: ReadonlySet<TestStatus>): Shown[] {
  return nodes.flatMap((node): Shown[] => {
    if (node.children === undefined) return wanted.has(node.status ?? "queued") ? [{ node }] : [];
    const kept = filtered(node.children, wanted);
    return kept.length === 0 ? [] : [{ node, children: kept }];
  });
}

function suiteKeys(nodes: readonly TestNode[]): string[] {
  return nodes.flatMap((node) =>
    node.children === undefined ? [] : [node.id, ...suiteKeys(node.children)],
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
 * with what was expected against what came back.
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
 * On `@barqjs/aria`'s tree: Up and Down choose a test and show its result,
 * Left and Right fold a suite, Enter goes to the test's source through
 * `onSelect`, and each row's run button is reached with Right. The counts
 * filter by status. The diff is `CodeDiff`, loaded the first time a
 * failure has both sides; until then, and on a server, the two sides are
 * shown as text.
 */
export function TestResults(props: TestResultsProps) {
  const messages = useArcMessages(WORDS);
  const empty = children(() => props.empty);
  const locale = useLocale();
  function cls(): Slots {
    return parts(testResultsStyles({ flush: props.flush === true }), props.classes);
  }
  const [statuses, setStatuses] = controllable<readonly TestStatus[]>(
    () => props.statuses,
    () => props.defaultStatuses ?? TEST_STATUSES,
    (next) => props.onStatusesChange?.([...next]),
  );
  const [selected, setSelected] = controllable<string | null>(
    () => props.selected,
    () => props.defaultSelected ?? null,
    (next) => props.onSelectedChange?.(next),
  );
  const counts = createMemo(() => testCounts(props.tests));
  function present(): TestStatus[] {
    return TEST_STATUSES.filter((status) => counts()[status] > 0);
  }
  const shown = createMemo(() => filtered(props.tests, new Set(statuses())));
  // Every suite is open, the ones that arrive with a later run included,
  // except those the reader closed.
  const [closed, setClosed] = createSignal<ReadonlySet<string>>(new Set());
  const expanded = createMemo(() => suiteKeys(props.tests).filter((key) => !closed().has(key)));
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
  function chosen(): TestNode | undefined {
    return findTest(props.tests, selected());
  }
  function go(node: TestNode): void {
    const location = node.failure?.location ?? node.location;
    if (location !== undefined) props.onSelect?.(location, node);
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
    <section
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="test-results"
      aria-label={props["aria-label"] ?? messages().testResults}
      aria-busy={props.isLoading === true || props.running === true ? "true" : undefined}
      style={props.height === undefined ? {} : { "--tests-height": props.height }}
    >
      <div class={cls().toolbar} data-slot="test-results-toolbar">
        <Show when={props.onRunAll !== undefined || props.onRerunFailed !== undefined}>
          <div class={cls().actions}>
            <Show when={props.onRunAll !== undefined}>
              <Button
                size="sm"
                variant="outline"
                data-slot="test-results-run-all"
                isDisabled={props.running === true}
                onPress={() => props.onRunAll?.()}
              >
                <Play aria-hidden="true" />
                {messages().runAllTests}
              </Button>
            </Show>
            <Show when={props.onRerunFailed !== undefined}>
              <Button
                size="sm"
                variant="outline"
                data-slot="test-results-rerun-failed"
                isDisabled={props.running === true || counts().failed === 0}
                onPress={() => props.onRerunFailed?.(failedIds())}
              >
                <RotateCcw aria-hidden="true" />
                {messages().rerunFailedTests}
              </Button>
            </Show>
            <Show when={props.running === true && props.onStop !== undefined}>
              <Button
                size="sm"
                variant="outline"
                data-slot="test-results-stop"
                onPress={() => props.onStop?.()}
              >
                <Square aria-hidden="true" />
                {messages().stopTests}
              </Button>
            </Show>
          </div>
        </Show>
        <Show when={present().length > 0}>
          <ToggleGroup
            type="multiple"
            variant="outline"
            size="sm"
            class={cls().statuses}
            aria-label={messages().testStatuses}
            value={[...statuses()]}
            onValueChange={(value: string | string[]) => {
              setStatuses((Array.isArray(value) ? value : [value]) as TestStatus[]);
            }}
          >
            <For each={present()}>
              {(status: TestStatus) => (
                <ToggleGroupItem
                  value={status}
                  class={cls().status}
                  data-slot="test-results-filter"
                >
                  <TestStatusIcon status={status} class={cls().icon} />
                  {statusName(status, messages())}
                  <span class={cls().count}>{counts()[status]}</span>
                </ToggleGroupItem>
              )}
            </For>
          </ToggleGroup>
        </Show>
        <Show when={total() !== undefined}>
          <span class={cls().total} data-slot="test-results-total">
            {messages().testsTook(testDurationText(total() ?? 0, locale().locale))}
          </span>
        </Show>
      </div>
      <Show
        when={props.errorMessage === undefined}
        fallback={
          <div class={arc(cls().empty, fg.danger)} role="alert" data-slot="test-results-error">
            {props.errorMessage}
          </div>
        }
      >
        <Show
          when={props.isLoading !== true || props.tests.length > 0}
          fallback={
            <div class={cls().empty} data-slot="test-results-loading">
              <Spinner />
              {messages().testsLoading}
            </div>
          }
        >
          <Show
            when={shown().length > 0}
            fallback={
              <div class={cls().empty} data-slot="test-results-empty">
                <EmptyState
                  placement="section"
                  classes={centeredEmptyState}
                  kind={props.tests.length === 0 ? "empty" : "filtered"}
                  heading={
                    props.tests.length === 0
                      ? empty.isEmpty()
                        ? messages().testsEmpty
                        : props.empty
                      : messages().testsNoMatches
                  }
                  onClearFilters={() => setStatuses(TEST_STATUSES)}
                />
              </div>
            }
          >
            <div class={cls().body} data-slot="test-results-body">
              <Tree<Shown>
                class={arc(tree.root, cls().tree)}
                data-slot="test-results-tree"
                aria-label={props["aria-label"] ?? messages().testResults}
                items={shown()}
                getKey={(row: Shown) => row.node.id}
                getTextValue={(row: Shown) => row.node.name}
                getChildren={(row: Shown) => row.children}
                expandedKeys={expanded()}
                onExpandedChange={(keys: Set<Key>) => {
                  setClosed(new Set(suiteKeys(props.tests).filter((key) => !keys.has(key))));
                }}
                selectionMode="single"
                selectionBehavior="replace"
                selectedKeys={selected() === null ? [] : [selected() as string]}
                onSelectionChange={(keys: "all" | Set<Key>) => {
                  if (keys === "all") return;
                  const [first] = keys;
                  setSelected(first === undefined ? null : String(first));
                }}
                onAction={(key: Key) => {
                  const node = findTest(props.tests, String(key));
                  if (node !== undefined) go(node);
                }}
              >
                {(row: Shown) => (
                  <TreeItem
                    class={arc(tree.row, cls().row)}
                    data-slot={
                      row.children === undefined ? "test-results-test" : "test-results-suite"
                    }
                    hasChildItems={row.children !== undefined}
                  >
                    <TreeItemContent>
                      {(state: TreeItemRenderState) => (
                        <TestLine
                          row={row}
                          state={state}
                          classes={cls()}
                          messages={messages()}
                          locale={locale().locale}
                          running={props.running === true}
                          onRun={props.onRun}
                        />
                      )}
                    </TreeItemContent>
                  </TreeItem>
                )}
              </Tree>
              <div
                class={cls().detail}
                data-slot="test-results-detail"
                role="region"
                aria-label={chosen()?.name ?? messages().testResult}
                aria-live="polite"
              >
                <Show
                  when={chosen()}
                  keyed
                  fallback={<p class={cls().hint}>{messages().testChoose}</p>}
                >
                  {(node: TestNode) => (
                    <TestDetail
                      node={node}
                      classes={cls()}
                      messages={messages()}
                      locale={locale().locale}
                      onSelect={props.onSelect === undefined ? undefined : () => go(node)}
                      renderDiff={props.renderDiff}
                    />
                  )}
                </Show>
              </div>
            </div>
          </Show>
        </Show>
      </Show>
    </section>
  );
}

interface TestLineProps {
  row: Shown;
  state: TreeItemRenderState;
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
  >;
  locale: string;
  running: boolean;
  onRun: ((id: string) => void) | undefined;
}

function TestLine(props: TestLineProps) {
  const node = props.row.node;
  function status(): TestStatus {
    return testStatus(node);
  }
  return (
    <div class={arc(tree.content, props.classes.content)} data-slot="test-results-content">
      <Show
        when={props.state.hasChildItems()}
        fallback={<span class={arc(tree.spacer, props.classes.spacer)} />}
      >
        <TreeItemExpandButton
          class={arc(tree.expand, props.classes.expand)}
          data-slot="test-results-expand"
        >
          <ChevronRight class={icon.directional} aria-hidden="true" />
        </TreeItemExpandButton>
      </Show>
      <TestStatusIcon status={status()} class={props.classes.icon} />
      <span class={srOnly}>{statusName(status(), props.messages)}</span>
      <span class={props.classes.name} data-slot="test-results-name" dir="auto">
        {node.name}
      </span>
      <Show when={node.duration !== undefined}>
        <span class={props.classes.duration} data-slot="test-results-duration">
          {testDurationText(node.duration ?? 0, props.locale)}
        </span>
      </Show>
      <Show when={props.onRun !== undefined}>
        <IconButton
          size="xs"
          tooltip={false}
          class={arc(props.classes.run, node.duration === undefined ? layout.pushEnd : undefined)}
          slot="test-results-run"
          label={
            status() === "failed" || status() === "passed"
              ? props.messages.rerunTest(node.name)
              : props.messages.runTest(node.name)
          }
          isDisabled={props.running}
          onPress={() => props.onRun?.(node.id)}
        >
          <Play />
        </IconButton>
      </Show>
    </div>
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
          {` · ${documentName(location?.uri ?? "")}:${positionText(location ?? { line: 1 })}`}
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
