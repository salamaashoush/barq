import {
  type Accessor,
  type Child,
  For,
  type JSXElement,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onSettled,
  untrack,
} from "@barqjs/core";
import { keyframes, variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import { TreeItemDescription } from "@barqjs/aria/tree";
import { controllable } from "@barqjs/aria/utils";
import { ChevronsDownUp } from "@barqjs/lucide/icons/chevrons-down-up";
import { CircleCheck } from "@barqjs/lucide/icons/circle-check";
import { CircleDashed } from "@barqjs/lucide/icons/circle-dashed";
import { CircleMinus } from "@barqjs/lucide/icons/circle-minus";
import { CircleX } from "@barqjs/lucide/icons/circle-x";
import { CornerDownRight } from "@barqjs/lucide/icons/corner-down-right";
import { Hourglass } from "@barqjs/lucide/icons/hourglass";
import { Info } from "@barqjs/lucide/icons/info";
import { Lightbulb } from "@barqjs/lucide/icons/lightbulb";
import { ListFilter } from "@barqjs/lucide/icons/list-filter";
import { ListTree } from "@barqjs/lucide/icons/list-tree";
import { ShieldCheck } from "@barqjs/lucide/icons/shield-check";
import { ShieldQuestion } from "@barqjs/lucide/icons/shield-question";
import { ShieldX } from "@barqjs/lucide/icons/shield-x";
import { TriangleAlert } from "@barqjs/lucide/icons/triangle-alert";
import { clipboard } from "@barqjs/primitives/clipboard";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@barqjs/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@barqjs/ui/dropdown-menu";
import { icon } from "@barqjs/ui/shared-icon";
import { Skeleton } from "@barqjs/ui/skeleton";
import { Spinner } from "@barqjs/ui/spinner";
import { srOnly } from "@barqjs/ui/sr-only";
import { isServer } from "@barqjs/web";

import {
  type ArcMessages,
  type Customisable,
  EmptyState,
  IconButton,
  Meter,
  type NavIcon,
  type SourceLocation,
  type TreeNode,
  TreeView,
  documentName,
  parts,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
  control,
  edge,
  fg,
  gap,
  glyph,
  layout,
  rounded,
  space,
  surface,
  tone as tones,
  truncate,
  type,
} from "@barqjs/arc/style";
import type { Tone } from "@barqjs/arc/theme";
import * as english from "@barqjs/arc/english";

import type { CheckVerdict } from "./check-results.tsx";
import { centeredEmptyState } from "./panel-empty.ts";
import type { ProblemSeverity } from "./problems-panel.tsx";
import type { TestStatus } from "./test-results.tsx";

const WORDS = {
  resultsFilter: english.resultsFilter,
  resultsStatuses: english.resultsStatuses,
  resultsGroupBy: english.resultsGroupBy,
  resultsGroupNone: english.resultsGroupNone,
  resultsLoading: english.resultsLoading,
  resultsEmpty: english.resultsEmpty,
  resultsNoMatches: english.resultsNoMatches,
  resultsMatch: english.resultsMatch,
  resultsChoose: english.resultsChoose,
  resultPlace: english.resultPlace,
  cursorPosition: english.cursorPosition,
  collapseAll: english.collapseAll,
  actions: english.actions,
  copy: english.copy,
  severityError: english.severityError,
  severityWarning: english.severityWarning,
  severityInfo: english.severityInfo,
  severityHint: english.severityHint,
  testPassed: english.testPassed,
  testFailed: english.testFailed,
  testSkipped: english.testSkipped,
  testRunning: english.testRunning,
  testQueued: english.testQueued,
  verdictProved: english.verdictProved,
  verdictFalsified: english.verdictFalsified,
  verdictUnknown: english.verdictUnknown,
  verdictTimeout: english.verdictTimeout,
};

type Words = Pick<ArcMessages, keyof typeof WORDS>;

/** A row's outcome: a severity, a test's status, a verdict, or one the caller describes in `statuses`. */
export type ResultStatus =
  | ProblemSeverity
  | TestStatus
  | CheckVerdict
  | (string & Record<never, never>);

/** How a status is drawn: its word, its tone and its glyph. */
export interface ResultStatusLook {
  label: string;
  tone: Tone;
  /** A lucide icon, or any component that draws one. */
  icon?: NavIcon;
}

/** Another place a row involves: where a name was declared, the source of a flow. */
export interface ResultRelated {
  message: string;
  location: SourceLocation;
}

/** A checker's own name for a finding, and where its rule is documented. */
export interface ResultCode {
  value: string;
  href?: string;
}

/** A small bar at a row's end: a circuit's rows against its capacity. */
export interface ResultMeter {
  value: number;
  max: number;
  label: string;
  tone?: Tone;
}

/** The glyph and tone a status is drawn with. */
export interface StatusGlyph {
  tone: Tone;
  icon: NavIcon;
}

/** Whether opening a place keeps focus where it is, as a preview does. */
export interface OpenFocus {
  preserveFocus: boolean;
}

/** One row of a result tree: a problem, a test, a check, a finding, or what groups them. */
export interface ResultItem {
  id: string;
  /** What it says. Text in backticks is drawn as code. */
  label: string;
  /** Muted after the label, and the first thing to truncate: a folder, a circuit's size. */
  description?: string;
  /** Before the label of a row with no status: a file, a circuit. */
  icon?: NavIcon;
  status?: ResultStatus;
  /** The checker's own name for it, muted after the label: `MP001`, `ts(2322)`. */
  code?: ResultCode;
  /** Where it is, shown at the row's end and opened by `onOpen`. */
  location?: SourceLocation;
  /** Rows under it, each opening its own place. */
  related?: readonly ResultRelated[];
  meter?: ResultMeter;
  /** A neutral count at the row's end. A group's is how many rows it holds. */
  count?: number;
  /** At the row's end, before its place: a duration, a cost. */
  end?: string;
  /** Drawn quieter and hidden unless `mutedLabel` is ticked: an allowed finding. */
  muted?: boolean;
  /** What a grouping reads to place it: `{ circuit: "incrementBy", rule: "MP001" }`. */
  keys?: Readonly<Record<string, string>>;
  children?: readonly ResultItem[];
}

/** A way to arrange the rows, offered in the Group by menu. */
export interface ResultGrouping {
  id: string;
  label: string;
  /**
   * The group rows an item sits under, outermost first; an empty list
   * leaves it at the top. Each group row is a `ResultItem` itself, so it can
   * be chosen, have a detail and a meter. Left out, the items are drawn as
   * given, for a caller that arranges them itself.
   */
  group?: (item: ResultItem) => readonly ResultItem[];
  /** Its groups are documents, so the rows under them leave the document's name out of their place. */
  documents?: boolean;
}

/** Something to do with a row, from its context menu, and from the row itself when it has an icon. */
export interface ResultAction {
  id: string;
  label: string;
  /** Drawn on the row under the pointer or holding focus; without one it is in the menu only. */
  icon?: NavIcon;
  isDisabled?: boolean;
  onAction: () => void;
}

/** How a row was opened: a press shows it and keeps focus here; Enter or a double press moves there. */
export interface ResultOpen extends OpenFocus {
  /** The place opened: the row's own, or a related one's. */
  location: SourceLocation | undefined;
}

interface StatusEntry {
  status: string;
  look: ResultStatusLook;
  count: number;
}

/** What a tree tells the controls drawn outside it. */
interface Attached {
  statuses: Accessor<readonly StatusEntry[]>;
  muted: Accessor<number>;
  mutedLabel: Accessor<string | undefined>;
  groupings: Accessor<readonly ResultGrouping[]>;
  canCollapse: Accessor<boolean>;
  collapseAll: () => void;
  filterLabel: Accessor<string>;
  statusesLabel: Accessor<string>;
  actions: Accessor<Child>;
}

interface TreeState {
  query: Accessor<string>;
  setQuery: (next: string) => void;
  /** `null` is every status. */
  shown: Accessor<readonly string[] | null>;
  setShown: (next: readonly string[] | null) => void;
  showMuted: Accessor<boolean>;
  setShowMuted: (next: boolean) => void;
  /** `null` is no grouping; `undefined` the tree's default. */
  groupBy: Accessor<string | null | undefined>;
  setGroupBy: (next: string | null) => void;
}

/**
 * The filter, the status menu, the Group by menu and Collapse all of a
 * `ResultTree`, drawn where the caller puts `Controls`: a panel's title bar.
 */
export interface ResultTreeControls {
  readonly query: Accessor<string>;
  setQuery(next: string): void;
  /** The statuses shown; `null` is every one. */
  readonly shownStatuses: Accessor<readonly string[] | null>;
  setShownStatuses(next: readonly string[] | null): void;
  readonly showMuted: Accessor<boolean>;
  setShowMuted(next: boolean): void;
  /** The grouping's id, `null` for none, `undefined` for the tree's default. */
  readonly groupBy: Accessor<string | null | undefined>;
  setGroupBy(next: string | null): void;
  /** Draws the controls of the tree given these controls. */
  Controls: () => JSXElement;
}

export interface ResultTreeControlsOptions {
  defaultQuery?: string;
  defaultShownStatuses?: readonly string[] | null;
  defaultShowMuted?: boolean;
  defaultGroupBy?: string | null;
}

const attachments = new WeakMap<ResultTreeControls, (attached: Attached | undefined) => void>();
const states = new WeakMap<ResultTreeControls, TreeState>();

/**
 * Controls for a `ResultTree` drawn outside it, where an editor draws them:
 * in the title bar of the panel that holds the tree.
 *
 * ```tsx
 * const controls = resultTreeControls();
 * const panel = {
 *   id: "analysis",
 *   label: "Analysis",
 *   actions: () => <controls.Controls />,
 *   content: () => <ResultTree controls={controls} items={findings()} />,
 * };
 * ```
 *
 * The tree keeps no filter row of its own while it has controls; the state
 * lives here, so it outlasts the tree's panel being hidden.
 */
export function resultTreeControls(options: ResultTreeControlsOptions = {}): ResultTreeControls {
  const [query, setQuery] = createSignal(options.defaultQuery ?? "");
  const [shown, setShown] = createSignal<readonly string[] | null>(
    options.defaultShownStatuses ?? null,
  );
  const [showMuted, setShowMuted] = createSignal(options.defaultShowMuted ?? false);
  const [groupBy, setGroupBy] = createSignal<string | null | undefined>(options.defaultGroupBy);
  const [attached, setAttached] = createSignal<Attached | undefined>(undefined, {
    ownedWrite: true,
  });
  const state: TreeState = {
    query,
    setQuery,
    shown,
    setShown,
    showMuted,
    setShowMuted,
    groupBy,
    setGroupBy,
  };
  const controls: ResultTreeControls = {
    query,
    setQuery,
    shownStatuses: shown,
    setShownStatuses: setShown,
    showMuted,
    setShowMuted,
    groupBy,
    setGroupBy,
    Controls: () => (
      <Show when={attached()} keyed>
        {(info: Attached) => <Toolbar state={state} info={info} external />}
      </Show>
    ),
  };
  attachments.set(controls, setAttached);
  states.set(controls, state);
  return controls;
}

const DEFAULT_ORDER: readonly string[] = [
  "error",
  "failed",
  "falsified",
  "warning",
  "timeout",
  "unknown",
  "info",
  "hint",
  "running",
  "queued",
  "skipped",
  "passed",
  "proved",
];

/** The glyph and tone of each status arc knows, shared by every view that draws one. */
export const STATUS_GLYPHS: Readonly<
  Record<ProblemSeverity | TestStatus | CheckVerdict, StatusGlyph>
> = {
  error: { tone: "danger", icon: CircleX },
  warning: { tone: "warning", icon: TriangleAlert },
  info: { tone: "info", icon: Info },
  hint: { tone: "neutral", icon: Lightbulb },
  passed: { tone: "success", icon: CircleCheck },
  failed: { tone: "danger", icon: CircleX },
  skipped: { tone: "neutral", icon: CircleMinus },
  running: { tone: "info", icon: Spinner },
  queued: { tone: "neutral", icon: CircleDashed },
  proved: { tone: "success", icon: ShieldCheck },
  falsified: { tone: "danger", icon: ShieldX },
  unknown: { tone: "warning", icon: ShieldQuestion },
  timeout: { tone: "warning", icon: Hourglass },
};

function defaultLooks(words: Words): Record<string, ResultStatusLook> {
  const labels: Record<ProblemSeverity | TestStatus | CheckVerdict, string> = {
    error: words.severityError,
    warning: words.severityWarning,
    info: words.severityInfo,
    hint: words.severityHint,
    passed: words.testPassed,
    failed: words.testFailed,
    skipped: words.testSkipped,
    running: words.testRunning,
    queued: words.testQueued,
    proved: words.verdictProved,
    falsified: words.verdictFalsified,
    unknown: words.verdictUnknown,
    timeout: words.verdictTimeout,
  };
  return Object.fromEntries(
    Object.entries(labels).map(([status, label]) => [
      status,
      { label, ...STATUS_GLYPHS[status as ProblemSeverity | TestStatus | CheckVerdict] },
    ]),
  ) as Record<string, ResultStatusLook>;
}

/** Text with its backtick spans drawn as code: "Witness `localCount` reaches the return". */
export interface CodeTextProps {
  text: string;
  class?: string;
}

interface CodePiece {
  code: boolean;
  text: string;
}

export function CodeText(props: CodeTextProps) {
  function pieces(): CodePiece[] {
    return props.text
      .split("`")
      .map((text, index) => ({ code: index % 2 === 1, text }))
      .filter((piece) => piece.text !== "");
  }
  return (
    <For each={pieces()}>
      {(piece: CodePiece) =>
        piece.code ? <code class={arc(codeSpan, props.class)}>{piece.text}</code> : piece.text
      }
    </For>
  );
}

const codeSpan = arc(type.mono, { fontSize: "0.923em" });

const appear = keyframes`
  to {
    opacity: 1;
  }
`;

export const resultTreeStyles = variants({
  slots: {
    // The container the body's split asks about: a query never reads the element it styles.
    // Fills a flex column it sits in, as a panel's body, and sizes to its rows elsewhere.
    root: arc(layout.container, layout.column, layout.minZero, layout.clip, surface.bordered, {
      flexGrow: "1",
      minBlockSize: "0px",
    }),
    toolbar: arc(layout.row, gap[1], layout.noShrink, edge.bottom, {
      boxSizing: "border-box",
      minBlockSize: space.x8,
      paddingInline: space.x2,
      paddingBlock: space.x1,
    }),
    controls: arc(layout.inlineRow, gap[0.5], layout.minZero),
    filter: arc(control.filter, {
      "[data-slot=result-tree-controls] > &": { flex: "0 1 12.5rem" },
    }),
    filtering: arc({ color: "var(--primary)" }),
    menuGlyph: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.toneBase),
    menuCount: arc(type.meta, type.numeric, layout.pushEnd, { paddingInlineStart: space.x4 }),
    body: arc(layout.grow, layout.minZero, layout.minZeroBlock, {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateRows: "minmax(0, 1fr)",
      "&[data-detail]": {
        gridTemplateRows: "minmax(0, 1fr) auto",
        "@container (width >= 45rem)": {
          gridTemplateColumns: "minmax(0, var(--result-tree-split, 55%)) auto minmax(0, 1fr)",
          gridTemplateRows: "minmax(0, 1fr)",
        },
      },
    }),
    tree: arc(layout.minZero, layout.minZeroBlock, layout.scrollBlock, {
      maxBlockSize: "var(--result-tree-height, none)",
      paddingBlock: space.x0_5,
    }),
    sash: arc(layout.noShrink, {
      backgroundColor: "var(--border)",
      display: "none",
      position: "relative",
      inlineSize: "1px",
      cursor: "col-resize",
      touchAction: "none",
      outlineStyle: "none",
      "::after": { content: '""', position: "absolute", insetBlock: "0px", insetInline: "-3px" },
      ":is(:hover, :focus-visible, [data-dragging])": { backgroundColor: "var(--ring)" },
      "@container (width >= 45rem)": { display: "block" },
    }),
    detail: arc(layout.column, gap[3], layout.minZero, layout.scrollBlock, edge.top, {
      padding: space.x3,
      maxBlockSize: "50cqb",
      "@container (width >= 45rem)": { borderBlockStartWidth: "0px", maxBlockSize: "none" },
    }),
    hint: arc(type.meta),
    glyph: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.toneBase),
    icon: arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.muted),
    label: arc(truncate, { flex: "0 1 auto", minInlineSize: "2rem" }),
    code: arc(type.meta, layout.noShrink, layout.nowrap),
    link: arc(fg.muted, { textDecorationLine: "underline", textUnderlineOffset: "2px" }),
    description: arc(type.meta, truncate, { flex: "1 1 0", minInlineSize: "0px" }),
    end: arc(layout.row, gap[2], layout.noShrink, layout.pushEnd, type.meta, type.numeric),
    meter: arc({}),
    count: arc(layout.inlineCentre, layout.noShrink, type.numeric, fg.muted, bg.sunken, {
      minInlineSize: space.x4,
      blockSize: space.x4,
      paddingInline: space.x1,
      borderRadius: "9999px",
      fontSize: "0.6875rem",
      lineHeight: "1",
    }),
    place: arc(layout.nowrap),
    // Out of the row until it is hovered, focused or chosen, so a narrow
    // side bar gives the label the room the buttons would hold.
    actions: arc(gap[0.5], layout.noShrink, {
      display: "none",
      alignItems: "center",
      "[role=row]:is(:hover, :focus-within, :focus-visible, [data-selected]) &": { display: "flex" },
    }),
    muted: arc(fg.muted, { opacity: "0.72" }),
    empty: arc(layout.grow, layout.centre, gap[2], type.sm, fg.muted, {
      padding: space.x4,
      textAlign: "center",
    }),
    // Shows only once loading has gone on long enough to be worth showing.
    loading: arc(layout.column, gap[2], {
      padding: space.x3,
      opacity: "0",
      animationName: appear,
      animationDuration: "0s",
      animationDelay: "300ms",
      animationFillMode: "forwards",
    }),
    skeleton: arc(rounded.sm, { blockSize: space.x3 }),
  },
  variants: {
    flush: { true: { root: arc(edge.none, rounded.none) }, false: {} },
  },
});

export type ResultTreeSlots = ReturnType<typeof resultTreeStyles>;

export interface ResultTreeProps extends Customisable<ResultTreeSlots> {
  items: readonly ResultItem[];
  /** How each status is drawn, over arc's own for severities, test statuses and verdicts. Its order is the menu's. */
  statuses?: Readonly<Record<string, ResultStatusLook>>;
  /** The ways to arrange the rows, in the Group by menu with None. */
  groupings?: readonly ResultGrouping[];
  /** The grouping's id, `null` for none. @default the first grouping */
  groupBy?: string | null;
  defaultGroupBy?: string | null;
  onGroupByChange?: (id: string | null) => void;
  /** The statuses shown; `null` is every one. @default null */
  shownStatuses?: readonly string[] | null;
  defaultShownStatuses?: readonly string[] | null;
  onShownStatusesChange?: (statuses: readonly string[] | null) => void;
  /** Only rows whose words, code or document hold this text, case aside, with their groups. */
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  /** The status menu's item for muted rows ("Allowed"); without it muted rows are always shown. */
  mutedLabel?: string;
  /** The rows folded, by id: a group's or an item's. @default none */
  collapsed?: readonly string[];
  defaultCollapsed?: readonly string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  /** The chosen row, whose `detail` is drawn. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelectedChange?: (id: string | null) => void;
  /** A row, or a place related to one, was pressed (`preserveFocus`) or entered. A group's Enter folds it. */
  onOpen?: (item: ResultItem, how: ResultOpen) => void;
  /** A row's actions: its context menu, and the ones with an icon on the row itself. */
  actions?: (item: ResultItem) => readonly ResultAction[];
  /** What the chosen row shows beside the tree, or under it when the tree is narrow. */
  detail?: (item: ResultItem) => Child;
  /** The detail with nothing chosen. @default "Choose a row to see it here." */
  detailEmpty?: Child;
  /** Controls drawn elsewhere; the tree then draws no filter row of its own. */
  controls?: ResultTreeControls;
  /** The filter row, when there are no `controls`. @default true */
  toolbar?: boolean;
  /** More buttons with the controls: Run all, Analyse again. */
  toolbarActions?: Child;
  /** The filter's words. @default "Filter" */
  filterLabel?: string;
  /** The status menu's name. @default "Show" */
  statusesLabel?: string;
  /** Said to a screen reader as the filter changes what is shown. */
  matchText?: (count: number) => string;
  /** No edge or corner of its own, for a tree that fills a pane drawn by what holds it. */
  flush?: boolean;
  /** The tree's tallest, a CSS length, when the detail sits under it. */
  height?: string;
  /** Where the split between the tree and the detail is kept. */
  storageKey?: string;
  isLoading?: boolean;
  /** Work under way that leaves the rows shown: a run. */
  busy?: boolean;
  /** What loading is said as. @default "Loading..." */
  loadingText?: string;
  /** Why there are no results. */
  errorMessage?: string;
  /** What no items at all says. @default "No results" */
  empty?: Child;
  /** What items that the filters all hide says. @default "No results match" */
  noMatches?: string;
  /** Names the tree. @default "Results" */
  "aria-label"?: string;
  id?: string;
  /** The root's `data-slot`, for a component drawn as this tree. @default "result-tree" */
  slot?: string;
}

type RowKind = "item" | "group" | "related";

interface RowLineProps {
  row: Row;
}

interface Row {
  key: string;
  kind: RowKind;
  item: ResultItem;
  related?: ResultRelated;
  children: Row[];
  /** How many counted rows are under it. */
  counted: number;
  /** Whether its place names its document. */
  named: boolean;
}

function walk(items: readonly ResultItem[], visit: (item: ResultItem) => void): void {
  for (const item of items) {
    visit(item);
    walk(item.children ?? [], visit);
  }
}

function placeText(location: SourceLocation, named: boolean, words: Words): string {
  const position = words.cursorPosition(location.line, location.column ?? 1);
  return named ? words.resultPlace(documentName(location.uri), position) : position;
}

/**
 * Results read as a tree: problems under their documents, tests under
 * their suites, findings under their circuits. Each row has its status's
 * glyph, its words with code drawn as code, its checker's code, its place
 * at the end, and its actions under the pointer and in its context menu;
 * the chosen row's `detail` sits beside it.
 *
 * ```tsx
 * <ResultTree
 *   aria-label="Analysis"
 *   items={findings}
 *   groupings={[{ id: "rule", label: "Rule", group: (item) => [ruleRow(item)] }]}
 *   onOpen={(item, how) => how.location && open(how.location, how.preserveFocus)}
 *   detail={(item) => <FindingDetail finding={byId(item.id)} />}
 * />
 * ```
 *
 * On arc's `TreeView`, as the explorer: one Tab stop, the arrows walk and
 * fold, type-ahead finds a row, a press chooses a row and shows its place
 * keeping focus here, and Enter or a double press opens it. The filter
 * keeps the rows that match with what holds them; the status menu counts
 * the rows that report one, not the groups. A row whose status is described
 * nowhere is drawn by its own name in a neutral tone.
 */
export function ResultTree(props: ResultTreeProps) {
  const messages = useArcMessages(WORDS);
  function cls(): ResultTreeSlots {
    return parts(resultTreeStyles({ flush: props.flush === true }), props.classes);
  }
  const external = untrack(() => props.controls);
  const state: TreeState =
    (external === undefined ? undefined : states.get(external)) ?? ownState(props);

  const looks = createMemo(() => defaultLooks(messages()));
  function look(status: string): ResultStatusLook {
    return props.statuses?.[status] ?? looks()[status] ?? { label: status, tone: "neutral" };
  }

  // Rows that report a status of their own, not one summed from below.
  const index = createMemo(() => {
    const bearing = new Set<ResultItem>();
    function bears(item: ResultItem): boolean {
      let any = false;
      for (const child of item.children ?? []) if (bears(child)) any = true;
      if (any) bearing.add(item);
      return any || item.status !== undefined;
    }
    for (const item of props.items) bears(item);
    const counts = new Map<string, number>();
    let muted = 0;
    walk(props.items, (item) => {
      if (item.status === undefined || bearing.has(item)) return;
      if (item.muted === true) muted += 1;
      else counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
    });
    return { bearing, counts, muted };
  });
  function counted(item: ResultItem): boolean {
    return item.status !== undefined && !index().bearing.has(item);
  }
  const statusEntries = createMemo((): StatusEntry[] => {
    const counts = index().counts;
    const order = [...Object.keys(props.statuses ?? {}), ...DEFAULT_ORDER];
    const known = order.filter((status, at) => order.indexOf(status) === at && counts.has(status));
    const own = [...counts.keys()].filter((status) => !known.includes(status));
    return [...known, ...own].map((status) => ({
      status,
      look: look(status),
      count: counts.get(status) ?? 0,
    }));
  });

  function grouping(): ResultGrouping | undefined {
    const by = state.groupBy();
    if (by === null) return undefined;
    const all = props.groupings ?? [];
    return all.find((one) => one.id === by) ?? all[0];
  }

  const visible = createMemo((): ResultItem[] => {
    const needle = state.query().trim().toLocaleLowerCase();
    const shown = state.shown();
    const wanted = shown === null ? undefined : new Set(shown);
    const showMuted = props.mutedLabel === undefined || state.showMuted();
    function matches(item: ResultItem): boolean {
      return [
        item.label,
        item.description,
        item.code?.value,
        item.location?.uri,
        item.status === undefined ? undefined : look(item.status).label,
      ]
        .filter((part) => part !== undefined)
        .join(" ")
        .toLocaleLowerCase()
        .includes(needle);
    }
    function keep(item: ResultItem, above: boolean): ResultItem | undefined {
      if (item.muted === true && !showMuted) return undefined;
      const matched = above || needle === "" || matches(item);
      const kids = (item.children ?? [])
        .map((child) => keep(child, matched))
        .filter((child) => child !== undefined);
      if (kids.length > 0) return { ...item, children: kids };
      if (counted(item)) {
        const allowed = wanted === undefined || wanted.has(item.status ?? "");
        return allowed && matched ? item : undefined;
      }
      if (index().bearing.has(item)) return undefined;
      return wanted === undefined && matched ? item : undefined;
    }
    return props.items.map((item) => keep(item, false)).filter((item) => item !== undefined);
  });

  const rows = createMemo((): Row[] => {
    const by = grouping();
    const documents = by?.documents === true;
    function itemRow(item: ResultItem, uris: readonly string[]): Row {
      const uri = item.location?.uri;
      const inner = uri === undefined ? uris : [...uris, uri];
      const children = (item.children ?? []).map((child) => itemRow(child, inner));
      const related = (item.related ?? []).map((one, at): Row => ({
        key: `related:${item.id}:${String(at)}`,
        kind: "related",
        item,
        related: one,
        children: [],
        counted: 0,
        named: one.location.uri !== uri,
      }));
      return {
        key: `item:${item.id}`,
        kind: "item",
        item,
        children: [...children, ...related],
        counted: (counted(item) ? 1 : 0) + children.reduce((sum, row) => sum + row.counted, 0),
        named: !documents && (uri === undefined || !uris.includes(uri)),
      };
    }
    const top = visible();
    if (by?.group === undefined) return top.map((item) => itemRow(item, []));
    interface Node {
      row: Row;
      index: Map<string, Node>;
    }
    const root: Node = {
      row: {
        key: "",
        kind: "group",
        item: { id: "", label: "" },
        children: [],
        counted: 0,
        named: false,
      },
      index: new Map(),
    };
    for (const item of top) {
      let at = root;
      const chain: Node[] = [];
      for (const header of by.group(item)) {
        let next = at.index.get(header.id);
        if (next === undefined) {
          next = {
            row: {
              key: `group:${header.id}`,
              kind: "group",
              item: header,
              children: [],
              counted: 0,
              named: false,
            },
            index: new Map(),
          };
          at.index.set(header.id, next);
          at.row.children.push(next.row);
        }
        chain.push(next);
        at = next;
      }
      const row = itemRow(item, []);
      at.row.children.push(row);
      for (const node of chain) node.row.counted += row.counted;
    }
    return root.row.children;
  });

  const byKey = createMemo(() => {
    const out = new Map<string, Row>();
    function add(list: readonly Row[]): void {
      for (const row of list) {
        out.set(row.key, row);
        add(row.children);
      }
    }
    add(rows());
    return out;
  });
  function idOf(row: Row): string {
    return row.item.id;
  }
  function expandable(): Row[] {
    return [...byKey().values()].filter((row) => row.kind !== "related" && row.children.length > 0);
  }

  const [collapsed, setCollapsed] = controllable<readonly string[]>(
    () => props.collapsed,
    () => props.defaultCollapsed ?? [],
    (next) => props.onCollapsedChange?.([...next]),
  );
  function expandedKeys(): string[] {
    const folded = new Set(collapsed());
    return expandable()
      .filter((row) => !folded.has(idOf(row)))
      .map((row) => row.key);
  }
  function onExpandedChange(keys: Set<Key>): void {
    const shownIds = new Set(expandable().map(idOf));
    const kept = untrack(collapsed).filter((id) => !shownIds.has(id));
    const folded = expandable()
      .filter((row) => !keys.has(row.key))
      .map(idOf);
    setCollapsed([...kept, ...folded]);
  }
  function toggle(row: Row): void {
    const now = untrack(collapsed);
    const id = idOf(row);
    setCollapsed(now.includes(id) ? now.filter((one) => one !== id) : [...now, id]);
  }
  function collapseAll(): void {
    const shownIds = new Set(expandable().map(idOf));
    const kept = untrack(collapsed).filter((id) => !shownIds.has(id));
    setCollapsed([...kept, ...shownIds]);
  }

  const [selected, setSelected] = controllable<string | null>(
    () => props.selected,
    () => props.defaultSelected ?? null,
    (next) => props.onSelectedChange?.(next),
  );
  // A related row is chosen as its item, but keeps the highlight on itself.
  const [focusKey, setFocusKey] = createSignal<string | null>(null);
  function selectedKey(): string | undefined {
    const id = selected();
    if (id === null) return undefined;
    const own = focusKey();
    if (own !== null && byKey().get(own)?.item.id === id) return own;
    for (const row of byKey().values())
      if (row.kind !== "related" && row.item.id === id) return row.key;
    return undefined;
  }
  function chosen(): ResultItem | undefined {
    const key = selectedKey();
    return key === undefined ? undefined : byKey().get(key)?.item;
  }

  function placeOf(row: Row): SourceLocation | undefined {
    return row.related?.location ?? row.item.location;
  }
  function open(key: Key, preserveFocus: boolean): void {
    const row = byKey().get(String(key));
    if (row === undefined) return;
    const location = placeOf(row);
    if (row.kind === "group") {
      if (!preserveFocus) toggle(row);
      return;
    }
    props.onOpen?.(row.item, { preserveFocus, location });
  }

  const [subject, setSubject] = createSignal<Row | undefined>(undefined, { ownedWrite: true });
  function aim(event: Event): void {
    const element = (event.target as Element | null)?.closest?.<HTMLElement>(
      '[role="row"][data-key]',
    );
    const key = element?.dataset["key"];
    setSubject(key === undefined ? undefined : byKey().get(key));
  }
  function aimFromKeys(event: KeyboardEvent): void {
    if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) aim(event);
  }
  const copier = clipboard();
  function rowText(row: Row): string {
    const words = messages();
    const location = placeOf(row);
    if (row.related !== undefined) {
      return `${row.related.message} ${placeText(row.related.location, true, words)}`;
    }
    return [
      row.item.status === undefined ? undefined : look(row.item.status).label,
      row.item.label,
      row.item.code?.value,
      location === undefined ? undefined : placeText(location, true, words),
    ]
      .filter((part) => part !== undefined)
      .join(" ");
  }
  function menu(): ResultAction[] {
    const row = subject();
    if (row === undefined) return [];
    const own = row.kind === "related" ? [] : (props.actions?.(row.item) ?? []);
    return [
      ...own,
      {
        id: "result-tree:copy",
        label: messages().copy,
        onAction: () => void copier.copy(rowText(row)),
      },
    ];
  }

  function clearFilters(): void {
    state.setQuery("");
    state.setShown(null);
    if (props.mutedLabel !== undefined) state.setShowMuted(true);
  }

  const info: Attached = {
    statuses: statusEntries,
    muted: () => (props.mutedLabel === undefined ? 0 : index().muted),
    mutedLabel: () => props.mutedLabel,
    groupings: () => props.groupings ?? [],
    canCollapse: () => expandedKeys().length > 0,
    collapseAll,
    filterLabel: () => props.filterLabel ?? messages().resultsFilter,
    statusesLabel: () => props.statusesLabel ?? messages().resultsStatuses,
    actions: () => props.toolbarActions,
  };
  if (external !== undefined) {
    attachments.get(external)?.(info);
    onCleanup(() => attachments.get(external)?.(undefined));
  }

  function shownCount(): number {
    let out = 0;
    walk(visible(), (item) => {
      if (counted(item)) out += 1;
    });
    return out;
  }

  const [split, setSplit] = createSignal(55);
  const splitKey = untrack(() => props.storageKey);
  if (!isServer && splitKey !== undefined) {
    onSettled(() => {
      const stored = Number(globalThis.localStorage?.getItem(`arc-result-tree:${splitKey}`));
      if (stored >= 20 && stored <= 80) setSplit(stored);
    });
  }
  function moveSplit(next: number): void {
    const clamped = Math.min(80, Math.max(20, Math.round(next)));
    setSplit(clamped);
    if (splitKey !== undefined) {
      globalThis.localStorage?.setItem(`arc-result-tree:${splitKey}`, String(clamped));
    }
  }
  function dragSplit(event: PointerEvent): void {
    const sash = event.currentTarget as HTMLElement;
    const body = sash.parentElement;
    if (body === null) return;
    event.preventDefault();
    sash.setPointerCapture(event.pointerId);
    sash.dataset["dragging"] = "";
    const box = body.getBoundingClientRect();
    const rtl = getComputedStyle(body).direction === "rtl";
    function move(next: PointerEvent): void {
      const from = rtl ? box.right - next.clientX : next.clientX - box.left;
      moveSplit((from / box.width) * 100);
    }
    function end(): void {
      delete sash.dataset["dragging"];
      sash.removeEventListener("pointermove", move);
      sash.removeEventListener("pointerup", end);
      sash.removeEventListener("pointercancel", end);
    }
    sash.addEventListener("pointermove", move);
    sash.addEventListener("pointerup", end);
    sash.addEventListener("pointercancel", end);
  }
  function keySplit(event: KeyboardEvent): void {
    const step = event.shiftKey ? 10 : 2;
    const rtl = getComputedStyle(event.currentTarget as Element).direction === "rtl";
    const grow = rtl ? "ArrowLeft" : "ArrowRight";
    const shrink = rtl ? "ArrowRight" : "ArrowLeft";
    if (event.key === grow) moveSplit(untrack(split) + step);
    else if (event.key === shrink) moveSplit(untrack(split) - step);
    else if (event.key === "Home") moveSplit(20);
    else if (event.key === "End") moveSplit(80);
    else return;
    event.preventDefault();
  }

  const nodes = createMemo((): TreeNode[] => {
    function nodeOf(row: Row): TreeNode {
      return {
        id: row.key,
        label: row.related?.message ?? row.item.label,
        render: () => <RowLine row={row} />,
        ...(row.children.length === 0 ? {} : { children: row.children.map(nodeOf) }),
      };
    }
    return rows().map(nodeOf);
  });

  function RowLine(line: RowLineProps): JSXElement {
    const c = cls();
    const row = line.row;
    const item = row.item;
    if (row.related !== undefined) {
      const related = row.related;
      return (
        <>
          <span class={c.icon} aria-hidden="true">
            <CornerDownRight class={icon.directional} />
          </span>
          <span class={c.label} data-slot="result-tree-label" dir="auto" title={related.message}>
            <CodeText text={related.message} />
          </span>
          <span class={c.end} data-slot="result-tree-end">
            <span class={c.place} data-slot="result-tree-place" dir="ltr">
              {placeText(related.location, row.named, messages())}
            </span>
          </span>
        </>
      );
    }
    const status = item.status;
    const shownLook = status === undefined ? undefined : look(status);
    const Glyph = shownLook?.icon ?? item.icon;
    function actions(): ResultAction[] {
      return (props.actions?.(item) ?? []).filter((action) => action.icon !== undefined);
    }
    const groupCount = row.kind === "group" ? (item.count ?? row.counted) : item.count;
    return (
      <>
        <Show when={Glyph !== undefined}>
          <span
            class={arc(
              shownLook === undefined ? c.icon : arc(c.glyph, tones[shownLook.tone]),
              item.muted === true ? c.muted : undefined,
            )}
            data-slot="result-tree-glyph"
            data-status={status}
            aria-hidden="true"
          >
            {Glyph === undefined ? null : <Glyph />}
          </span>
        </Show>
        <Show when={shownLook !== undefined}>
          <span class={srOnly}>{shownLook?.label}</span>
        </Show>
        <span
          class={arc(c.label, item.muted === true ? c.muted : undefined)}
          data-slot="result-tree-label"
          dir="auto"
          title={item.label.replaceAll("`", "")}
        >
          <CodeText text={item.label} />
        </span>
        <Show when={item.code !== undefined}>
          <span class={c.code} data-slot="result-tree-code" dir="ltr">
            <Show when={item.code?.href !== undefined} fallback={item.code?.value}>
              <a class={c.link} href={item.code?.href} target="_blank" rel="noreferrer">
                {item.code?.value}
              </a>
            </Show>
          </span>
        </Show>
        <Show when={item.description !== undefined}>
          <TreeItemDescription class={c.description} data-slot="result-tree-description" dir="auto">
            {item.description}
          </TreeItemDescription>
        </Show>
        <span class={c.end} data-slot="result-tree-end">
          <Show when={item.meter !== undefined}>
            <Meter
              class={c.meter}
              size="xs"
              label={item.meter?.label ?? ""}
              value={item.meter?.value ?? 0}
              maxValue={item.meter?.max ?? 100}
              tone={item.meter?.tone ?? "info"}
              readingHidden
            />
          </Show>
          <Show when={item.end !== undefined}>
            <span data-slot="result-tree-end-text">{item.end}</span>
          </Show>
          <Show when={item.location !== undefined}>
            <span class={c.place} data-slot="result-tree-place" dir="ltr">
              {placeText(item.location as SourceLocation, row.named, messages())}
            </span>
          </Show>
          <Show when={groupCount !== undefined}>
            <span class={c.count} data-slot="result-tree-count">
              {groupCount}
            </span>
          </Show>
        </span>
        <Show when={actions().length > 0}>
          <span class={c.actions} data-slot="result-tree-actions">
            <For each={actions()}>
              {(action: ResultAction) => {
                const ActionIcon = action.icon as NavIcon;
                return (
                  <IconButton
                    size="xs"
                    tooltip={false}
                    slot="result-tree-action"
                    label={action.label}
                    isDisabled={action.isDisabled}
                    onPress={() => action.onAction()}
                  >
                    <ActionIcon />
                  </IconButton>
                );
              }}
            </For>
          </span>
        </Show>
      </>
    );
  }

  function tree(): JSXElement {
    return (
      <TreeView<TreeNode>
        class={cls().tree}
        aria-label={props["aria-label"] ?? "Results"}
        items={nodes()}
        openOn="enter"
        selectedKeys={selectedKey() === undefined ? [] : [selectedKey() as string]}
        onSelectionChange={(keys: "all" | Set<Key>) => {
          const key = keys === "all" ? undefined : [...keys][0];
          const row = key === undefined ? undefined : byKey().get(String(key));
          if (row === undefined) return;
          setFocusKey(row.key);
          setSelected(row.item.id);
        }}
        expandedKeys={expandedKeys()}
        onExpandedChange={onExpandedChange}
        onPreview={(key: Key) => open(key, true)}
        onAction={(key: Key) => open(key, false)}
      />
    );
  }

  return (
    <section
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot={props.slot ?? "result-tree"}
      aria-label={props["aria-label"]}
      aria-busy={props.isLoading === true || props.busy === true ? "true" : undefined}
      style={props.height === undefined ? {} : { "--result-tree-height": props.height }}
    >
      <Show when={external === undefined && props.toolbar !== false}>
        <Toolbar state={state} info={info} external={false} classes={cls()} />
      </Show>
      <Show
        when={props.errorMessage === undefined}
        fallback={
          <div class={arc(cls().empty, fg.danger)} role="alert" data-slot="result-tree-error">
            {props.errorMessage}
          </div>
        }
      >
        <Show
          when={props.isLoading !== true || props.items.length > 0}
          fallback={
            <div class={cls().loading} data-slot="result-tree-loading">
              <span class={srOnly}>{props.loadingText ?? messages().resultsLoading}</span>
              <Skeleton class={arc(cls().skeleton, { inlineSize: "60%" })} />
              <Skeleton class={arc(cls().skeleton, { inlineSize: "80%" })} />
              <Skeleton class={arc(cls().skeleton, { inlineSize: "45%" })} />
            </div>
          }
        >
          <Show
            when={rows().length > 0}
            fallback={
              <div class={cls().empty} data-slot="result-tree-empty">
                <EmptyState
                  placement="section"
                  classes={centeredEmptyState}
                  kind={props.items.length === 0 ? "empty" : "filtered"}
                  heading={
                    props.items.length === 0
                      ? props.empty === undefined
                        ? messages().resultsEmpty
                        : props.empty
                      : (props.noMatches ?? messages().resultsNoMatches)
                  }
                  onClearFilters={clearFilters}
                />
              </div>
            }
          >
            <div
              class={cls().body}
              data-slot="result-tree-body"
              data-detail={props.detail === undefined ? undefined : ""}
              style={{ "--result-tree-split": `${String(split())}%` }}
            >
              <ContextMenu>
                <ContextMenuTrigger class={layout.minZero} data-slot="result-tree-menu-area">
                  <div
                    class={layout.minZeroBlock}
                    onContextMenuCapture={aim}
                    onPointerDownCapture={aim}
                    onKeyDownCapture={aimFromKeys}
                  >
                    {tree()}
                  </div>
                </ContextMenuTrigger>
                <ContextMenuContent aria-label={messages().actions}>
                  <For each={() => menu()}>
                    {(action: ResultAction) => (
                      <ContextMenuItem
                        isDisabled={action.isDisabled}
                        onSelect={() => action.onAction()}
                      >
                        {action.label}
                      </ContextMenuItem>
                    )}
                  </For>
                </ContextMenuContent>
              </ContextMenu>
              <Show when={props.detail !== undefined}>
                <div
                  class={cls().sash}
                  data-slot="result-tree-sash"
                  role="separator"
                  aria-orientation="vertical"
                  aria-valuenow={split()}
                  aria-valuemin={20}
                  aria-valuemax={80}
                  tabIndex={0}
                  onPointerDown={dragSplit}
                  onKeyDown={keySplit}
                />
                <div
                  class={cls().detail}
                  data-slot="result-tree-detail"
                  role="region"
                  aria-label={chosen()?.label.replaceAll("`", "") ?? messages().resultsChoose}
                  aria-live="polite"
                >
                  <Show
                    when={chosen()}
                    keyed
                    fallback={
                      <p class={cls().hint} data-slot="result-tree-hint">
                        {props.detailEmpty ?? messages().resultsChoose}
                      </p>
                    }
                  >
                    {(item: ResultItem) => props.detail?.(item)}
                  </Show>
                </div>
              </Show>
            </div>
          </Show>
        </Show>
      </Show>
      <span class={srOnly} role="status" data-slot="result-tree-status">
        {state.query().trim() === ""
          ? ""
          : (props.matchText ?? messages().resultsMatch)(shownCount())}
      </span>
    </section>
  );
}

function ownState(props: ResultTreeProps): TreeState {
  const [query, setQuery] = controllable<string>(
    () => props.query,
    () => props.defaultQuery ?? "",
    (next) => props.onQueryChange?.(next),
  );
  const [shown, setShown] = controllable<readonly string[] | null>(
    () => props.shownStatuses,
    () => props.defaultShownStatuses ?? null,
    (next) => props.onShownStatusesChange?.(next),
  );
  const [showMuted, setShowMuted] = createSignal(false);
  const [groupBy, setGroupBy] = controllable<string | null | undefined>(
    () => props.groupBy,
    () => props.defaultGroupBy,
    (next) => props.onGroupByChange?.(next ?? null),
  );
  return { query, setQuery, shown, setShown, showMuted, setShowMuted, groupBy, setGroupBy };
}

interface ToolbarProps {
  state: TreeState;
  info: Attached;
  external: boolean;
  classes?: ResultTreeSlots;
}

function Toolbar(props: ToolbarProps) {
  const messages = useArcMessages(WORDS);
  const c = props.classes ?? resultTreeStyles();
  function filtering(): boolean {
    const shown = props.state.shown();
    const hidesMuted = props.info.mutedLabel() !== undefined && !props.state.showMuted();
    return shown !== null || (hidesMuted && props.info.muted() > 0);
  }
  function isShown(status: string): boolean {
    const shown = props.state.shown();
    return shown === null || shown.includes(status);
  }
  function setShown(status: string, on: boolean): void {
    const all = props.info.statuses().map((entry) => entry.status);
    const now = untrack(props.state.shown) ?? all;
    const next = on ? [...new Set([...now, status])] : now.filter((one) => one !== status);
    props.state.setShown(all.every((one) => next.includes(one)) ? null : next);
  }
  function groupValue(): string {
    const chosen = props.state.groupBy();
    if (chosen === null) return "";
    const all = props.info.groupings();
    return (all.find((one) => one.id === chosen) ?? all[0])?.id ?? "";
  }
  return (
    <div
      class={props.external ? c.controls : c.toolbar}
      data-slot={props.external ? "result-tree-controls" : "result-tree-toolbar"}
    >
      <input
        type="search"
        class={c.filter}
        data-slot="result-tree-filter"
        aria-label={props.info.filterLabel()}
        placeholder={props.info.filterLabel()}
        value={props.state.query()}
        onInput={(event: Event) =>
          props.state.setQuery((event.currentTarget as HTMLInputElement).value)
        }
      />
      <Show when={props.info.statuses().length > 0 || props.info.muted() > 0}>
        <DropdownMenu>
          <DropdownMenuTrigger>
            <IconButton
              size="sm"
              tooltipSide="bottom"
              label={props.info.statusesLabel()}
              slot="result-tree-statuses"
              class={filtering() ? c.filtering : undefined}
            >
              <ListFilter />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label={props.info.statusesLabel()} align="end">
            <For each={props.info.statuses()}>
              {(entry: StatusEntry) => {
                const Glyph = entry.look.icon;
                return (
                  <DropdownMenuCheckboxItem
                    data-slot="result-tree-status-item"
                    checked={isShown(entry.status)}
                    onCheckedChange={(on: boolean) => setShown(entry.status, on)}
                  >
                    <span class={arc(c.menuGlyph, tones[entry.look.tone])} aria-hidden="true">
                      {Glyph === undefined ? null : <Glyph />}
                    </span>
                    {entry.look.label}
                    <span class={c.menuCount}>{entry.count}</span>
                  </DropdownMenuCheckboxItem>
                );
              }}
            </For>
            <Show when={props.info.mutedLabel() !== undefined && props.info.muted() > 0}>
              <Show when={props.info.statuses().length > 0}>
                <DropdownMenuSeparator />
              </Show>
              <DropdownMenuCheckboxItem
                data-slot="result-tree-status-item"
                checked={props.state.showMuted()}
                onCheckedChange={(on: boolean) => props.state.setShowMuted(on)}
              >
                {props.info.mutedLabel()}
                <span class={c.menuCount}>{props.info.muted()}</span>
              </DropdownMenuCheckboxItem>
            </Show>
          </DropdownMenuContent>
        </DropdownMenu>
      </Show>
      <Show when={props.info.groupings().length > 0}>
        <DropdownMenu>
          <DropdownMenuTrigger>
            <IconButton
              size="sm"
              tooltipSide="bottom"
              label={messages().resultsGroupBy}
              slot="result-tree-group-by"
            >
              <ListTree />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label={messages().resultsGroupBy} align="end">
            <DropdownMenuRadioGroup
              aria-label={messages().resultsGroupBy}
              value={groupValue()}
              onValueChange={(value: string) => props.state.setGroupBy(value === "" ? null : value)}
            >
              <For each={props.info.groupings()}>
                {(one: ResultGrouping) => (
                  <DropdownMenuRadioItem value={one.id}>{one.label}</DropdownMenuRadioItem>
                )}
              </For>
              <DropdownMenuRadioItem value="">{messages().resultsGroupNone}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </Show>
      <IconButton
        size="sm"
        tooltipSide="bottom"
        label={messages().collapseAll}
        slot="result-tree-collapse"
        isDisabled={!props.info.canCollapse()}
        onPress={() => props.info.collapseAll()}
      >
        <ChevronsDownUp />
      </IconButton>
      {props.info.actions()}
    </div>
  );
}
