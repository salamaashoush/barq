import { type Child, For, createMemo } from "@barqjs/core";
import { FileCode } from "@barqjs/lucide/icons/file-code";

import {
  type ArcMessages,
  type Customisable,
  type SourceLocation,
  documentFolder,
  documentName,
  useArcMessages,
} from "@barqjs/arc";
import { arcLayer as arc, fg, tone as tones } from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";

import {
  type OpenFocus,
  type ResultGrouping,
  type ResultItem,
  type ResultRelated,
  ResultTree,
  type ResultTreeControls,
  type ResultTreeSlots,
  STATUS_GLYPHS,
} from "./result-tree.tsx";

const WORDS = {
  problems: english.problems,
  problemSeverities: english.problemSeverities,
  problemsSearch: english.problemsSearch,
  problemsEmpty: english.problemsEmpty,
  problemsLoading: english.problemsLoading,
  problemsNoMatches: english.problemsNoMatches,
  problemsMatch: english.problemsMatch,
  resultsGroupFile: english.resultsGroupFile,
};

export type ProblemSeverity = "error" | "warning" | "info" | "hint";

export const PROBLEM_SEVERITIES: readonly ProblemSeverity[] = ["error", "warning", "info", "hint"];

/** One thing a checker found wrong, or worth a look, in a document. */
export interface Problem {
  /** Keeps its row as problems change. @default its index */
  id?: string;
  severity: ProblemSeverity;
  message: string;
  location: SourceLocation;
  /** What found it: a compiler, a linter. */
  source?: string;
  /** The checker's own name for it: `E0425`, `no-unused`. */
  code?: string;
  /** Other places it involves: where a name was first declared, the other half of a clash. */
  related?: readonly ResultRelated[];
}

export type ProblemCounts = Record<ProblemSeverity, number>;

/** How many problems there are of each severity. */
export function problemCounts(problems: readonly Problem[]): ProblemCounts {
  const counts: ProblemCounts = { error: 0, warning: 0, info: 0, hint: 0 };
  for (const problem of problems) counts[problem.severity]++;
  return counts;
}

/** A severity in arc's words. */
export function severityName(
  severity: ProblemSeverity,
  messages: Pick<
    ArcMessages,
    "severityError" | "severityHint" | "severityInfo" | "severityWarning"
  >,
): string {
  switch (severity) {
    case "error":
      return messages.severityError;
    case "warning":
      return messages.severityWarning;
    case "info":
      return messages.severityInfo;
    default:
      return messages.severityHint;
  }
}

interface SeverityIconProps {
  severity: ProblemSeverity;
  class?: string;
}

/** The glyph of a severity, in its tone, hidden from assistive tech: the one a result tree draws. */
export function SeverityIcon(props: SeverityIconProps) {
  return (
    <span
      class={arc(tones[STATUS_GLYPHS[props.severity].tone], fg.toneBase, props.class)}
      data-slot="severity-icon"
      data-severity={props.severity}
      aria-hidden="true"
    >
      <For each={[props.severity]}>
        {(severity: ProblemSeverity) => {
          const Glyph = STATUS_GLYPHS[severity].icon;
          return <Glyph />;
        }}
      </For>
    </span>
  );
}

export interface ProblemsPanelProps extends Customisable<ResultTreeSlots> {
  /** No edge or corner of its own, for a panel that fills a pane already drawn by what holds it. */
  flush?: boolean;
  problems: readonly Problem[];
  /**
   * A problem, or a place related to one, was pressed (`preserveFocus`: show
   * it and keep focus here) or entered (go there).
   */
  onSelect?: (location: SourceLocation, problem: Problem, how: OpenFocus) => void;
  /** Names the panel. @default "Problems" */
  "aria-label"?: string;
  /** The severities shown. @default every severity */
  severities?: readonly ProblemSeverity[];
  defaultSeverities?: readonly ProblemSeverity[];
  onSeveritiesChange?: (severities: ProblemSeverity[]) => void;
  /** Only problems whose message, source, code or document holds this text, case aside. */
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  /** The documents whose problems are folded away, by `uri`. @default none */
  collapsed?: readonly string[];
  defaultCollapsed?: readonly string[];
  onCollapsedChange?: (collapsed: string[]) => void;
  /** The filter row, when there are no `controls`. @default true */
  toolbar?: boolean;
  /** The filter and the menus drawn elsewhere: in the panel's title bar. */
  controls?: ResultTreeControls;
  /** The checker is still running and has reported nothing yet. */
  isLoading?: boolean;
  /** Why the problems could not be read. */
  errorMessage?: string;
  /** What no problems at all says. @default "No problems" */
  empty?: Child;
  id?: string;
}

function byPlace(left: Problem, right: Problem): number {
  const uri = left.location.uri.localeCompare(right.location.uri);
  if (uri !== 0) return left.location.uri < right.location.uri ? -1 : 1;
  return (
    left.location.line - right.location.line ||
    (left.location.column ?? 1) - (right.location.column ?? 1) ||
    PROBLEM_SEVERITIES.indexOf(left.severity) - PROBLEM_SEVERITIES.indexOf(right.severity)
  );
}

function shownOf(severities: readonly ProblemSeverity[] | undefined): readonly string[] | null {
  if (severities === undefined) return null;
  return PROBLEM_SEVERITIES.every((one) => severities.includes(one)) ? null : severities;
}

/**
 * What a checker found across a workspace: problems grouped under the
 * document they are in, filtered by severity and by text, as an editor's
 * Problems panel.
 *
 * ```tsx
 * <ProblemsPanel
 *   problems={[
 *     { severity: "error", message: "Unknown name `totl`", location: { uri: "src/main.toy", line: 3, column: 7 } },
 *   ]}
 *   onSelect={(location, _, how) => openAt(location, how.preserveFocus)}
 * />
 * ```
 *
 * A `ResultTree` grouped by document, with severities as its statuses:
 * one Tab stop, the arrows walk and fold, a press on a problem or on a place
 * related to one shows it, and Enter goes there. Documents are in the order
 * of their `uri`, and a document's problems in the order they appear in it.
 * With `controls`, the filter and its menus are drawn where the caller puts
 * them, as the editor puts them in the panel's title bar.
 */
export function ProblemsPanel(props: ProblemsPanelProps) {
  const messages = useArcMessages(WORDS);
  const sorted = createMemo(() => {
    const ids = new Map<Problem, string>();
    props.problems.forEach((problem, index) => ids.set(problem, problem.id ?? String(index)));
    const byId = new Map<string, Problem>();
    const items = props.problems.toSorted(byPlace).map((problem): ResultItem => {
      const id = ids.get(problem) ?? "";
      byId.set(id, problem);
      const code =
        problem.source !== undefined && problem.code !== undefined
          ? `${problem.source}(${problem.code})`
          : (problem.source ?? problem.code);
      return {
        id,
        label: problem.message,
        status: problem.severity,
        location: problem.location,
        ...(code === undefined ? {} : { code: { value: code } }),
        ...(problem.related === undefined ? {} : { related: problem.related }),
      };
    });
    return { items, byId };
  });
  function groupings(): ResultGrouping[] {
    return [
      {
        id: "document",
        label: messages().resultsGroupFile,
        documents: true,
        group: (item) => {
          const uri = item.location?.uri ?? "";
          const folder = documentFolder(uri);
          return [
            {
              id: uri,
              label: documentName(uri),
              icon: FileCode,
              ...(folder === "" ? {} : { description: folder }),
            },
          ];
        },
      },
    ];
  }
  return (
    <ResultTree
      slot="problems-panel"
      class={props.class}
      className={props.className}
      classes={props.classes}
      id={props.id}
      flush={props.flush}
      aria-label={props["aria-label"] ?? messages().problems}
      items={sorted().items}
      groupings={groupings()}
      shownStatuses={props.severities === undefined ? undefined : shownOf(props.severities)}
      defaultShownStatuses={shownOf(props.defaultSeverities)}
      onShownStatusesChange={(next) =>
        props.onSeveritiesChange?.(
          next === null
            ? [...PROBLEM_SEVERITIES]
            : PROBLEM_SEVERITIES.filter((one) => next.includes(one)),
        )
      }
      query={props.query}
      defaultQuery={props.defaultQuery}
      onQueryChange={props.onQueryChange}
      collapsed={props.collapsed}
      defaultCollapsed={props.defaultCollapsed}
      onCollapsedChange={props.onCollapsedChange}
      toolbar={props.toolbar}
      controls={props.controls}
      filterLabel={messages().problemsSearch}
      statusesLabel={messages().problemSeverities}
      matchText={messages().problemsMatch}
      isLoading={props.isLoading}
      loadingText={messages().problemsLoading}
      errorMessage={props.errorMessage}
      empty={props.empty ?? messages().problemsEmpty}
      noMatches={messages().problemsNoMatches}
      onOpen={(item, how) => {
        const problem = sorted().byId.get(item.id);
        if (problem === undefined || how.location === undefined) return;
        props.onSelect?.(how.location, problem, { preserveFocus: how.preserveFocus });
      }}
    />
  );
}
