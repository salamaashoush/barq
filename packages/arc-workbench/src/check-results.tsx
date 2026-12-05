import { type Child, Show, createMemo } from "@barqjs/core";
import { useLocale } from "@barqjs/aria/i18n";
import { CircleAlert } from "@barqjs/lucide/icons/circle-alert";
import { FileCode } from "@barqjs/lucide/icons/file-code";
import { Button } from "@barqjs/ui/button";

import {
  type Customisable,
  DescriptionList,
  type SourceLocation,
  documentFolder,
  documentName,
  lightHighlightLines,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  codeSurface,
  fg,
  gap,
  layout,
  rounded,
  space,
  surface,
  tone as tones,
  truncate,
  type,
} from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";

import {
  type OpenFocus,
  type ResultGrouping,
  type ResultItem,
  type ResultStatusLook,
  ResultTree,
  type ResultTreeControls,
  type ResultTreeSlots,
  STATUS_GLYPHS,
} from "./result-tree.tsx";
import { testDurationText } from "./test-results.tsx";

const WORDS = {
  checks: english.checks,
  checkVerdicts: english.checkVerdicts,
  checksSearch: english.checksSearch,
  checksLoading: english.checksLoading,
  checksEmpty: english.checksEmpty,
  checksNoMatches: english.checksNoMatches,
  checksMatch: english.checksMatch,
  counterexample: english.counterexample,
  counterexampleOf: english.counterexampleOf,
  verdictError: english.verdictError,
  verdictFalsified: english.verdictFalsified,
  verdictProved: english.verdictProved,
  verdictTimeout: english.verdictTimeout,
  verdictUnknown: english.verdictUnknown,
  goToSource: english.goToSource,
  resultPlace: english.resultPlace,
  cursorPosition: english.cursorPosition,
  resultsGroupFile: english.resultsGroupFile,
};

export type CheckVerdict = "proved" | "falsified" | "unknown" | "error" | "timeout";

export const CHECK_VERDICTS: readonly CheckVerdict[] = [
  "falsified",
  "error",
  "timeout",
  "unknown",
  "proved",
];

/** One property a checker tried to prove, and what it concluded. */
export interface CheckResult {
  id: string;
  name: string;
  /** One of `CHECK_VERDICTS`, or one of the caller's own that `verdicts` describes. */
  verdict: CheckVerdict | (string & Record<never, never>);
  /** Where the property is written. */
  location?: SourceLocation;
  /** Why: an error's message, what left it unknown. */
  message?: string;
  /** The values that break it, by name. */
  counterexample?: Readonly<Record<string, unknown>>;
  /** How long it took, in milliseconds. */
  duration?: number;
}

/** A counterexample's value as a reader reads it: strings quoted, the rest as JSON. */
export function counterexampleText(value: unknown): string {
  if (value === undefined) return "undefined";
  if (typeof value === "bigint") return `${value.toString()}n`;
  if (typeof value === "number" && !Number.isFinite(value)) return String(value);
  if (typeof value === "symbol" || typeof value === "function") return value.toString();
  return JSON.stringify(value, null, 2);
}

const detail = {
  heading: arc(layout.row, gap[2], type.label, layout.minZero),
  glyph: arc(layout.inlineCentre, layout.noShrink, fg.toneBase),
  meta: arc(type.meta, type.numeric),
  message: arc(type.sm, fg.muted, type.written),
  counterexample: arc(layout.column, gap[1], rounded.md, surface.sunken, {
    padding: space.x2,
    "& [data-slot=description-list]": {
      gridTemplateColumns: "minmax(6rem, max-content) minmax(0, 1fr)",
      columnGap: space.x4,
      rowGap: space.x2,
      paddingBlock: space.x1,
      alignItems: "baseline",
    },
    "& [data-slot=description-list-row]": { display: "contents" },
    "& [data-slot=description-list-term]": { gridColumn: "1" },
    "& [data-slot=description-list-details]": { gridColumn: "2" },
  }),
  caption: arc(type.caption, fg.muted),
  term: arc(type.mono),
  value: arc(codeSurface, {
    margin: "0px",
    background: "transparent",
    whiteSpace: "pre",
    overflowX: "auto",
  }),
  source: arc({ alignSelf: "flex-start" }),
};

export interface CheckResultsProps extends Customisable<ResultTreeSlots> {
  checks: readonly CheckResult[];
  /**
   * How each verdict is drawn, over arc's own for `proved`, `falsified`,
   * `unknown`, `error` and `timeout`: another word, or a verdict of the
   * checker's own (`vacuous`, `partial`).
   */
  verdicts?: Readonly<Record<string, ResultStatusLook>>;
  /** A check was pressed (`preserveFocus`: show it, keep focus here) or entered, or its Go to source. */
  onSelect?: (location: SourceLocation, check: CheckResult, how: OpenFocus) => void;
  /** Names the list. @default "Checks" */
  "aria-label"?: string;
  /** The verdicts shown. @default every verdict */
  shownVerdicts?: readonly string[];
  defaultShownVerdicts?: readonly string[];
  onShownVerdictsChange?: (verdicts: string[]) => void;
  /** Only checks whose name, message or document holds this text, case aside. */
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  /** `"document"` puts the checks under the document each is written in. @default none */
  groupBy?: "document" | null;
  defaultGroupBy?: "document" | null;
  onGroupByChange?: (id: "document" | null) => void;
  /** The check whose verdict, message and counterexample are shown beside the list. */
  selected?: string | null;
  defaultSelected?: string | null;
  onSelectedChange?: (id: string | null) => void;
  /** The filter row, when there are no `controls`. @default true */
  toolbar?: boolean;
  /** The filter and its menus drawn elsewhere: a panel's title bar. */
  controls?: ResultTreeControls;
  /** Still checking, with nothing concluded yet. */
  isLoading?: boolean;
  /** Why the checker could not run. */
  errorMessage?: string;
  /** What no checks at all says. @default "No checks yet" */
  empty?: Child;
  flush?: boolean;
  id?: string;
}

/**
 * What a prover or a property checker concluded, a check at a time: proved,
 * falsified with the counterexample that breaks it, unknown, failed or out
 * of time, each linked to where it is written.
 *
 * ```tsx
 * <CheckResults
 *   checks={[
 *     { id: "1", name: "sort keeps length", verdict: "proved", location: { uri: "sort.toy", line: 4 } },
 *     { id: "2", name: "sort is stable", verdict: "falsified", counterexample: { xs: [2, 1, 2] } },
 *   ]}
 *   onSelect={(location) => openAt(location)}
 * />
 * ```
 *
 * A `ResultTree` with verdicts as its statuses, flat or grouped by
 * document: each row the check's name, its message muted after it, its time
 * and its place, and the chosen check's message and counterexample beside
 * the list, the values a `DescriptionList` written as JSON. `verdicts`
 * renames a verdict or adds the checker's own; one it does not describe is
 * shown by its own name in a neutral tone.
 */
export function CheckResults(props: CheckResultsProps) {
  const messages = useArcMessages(WORDS);
  const locale = useLocale();
  function looks(): Record<string, ResultStatusLook> {
    const words = messages();
    const labels: Record<CheckVerdict, string> = {
      falsified: words.verdictFalsified,
      error: words.verdictError,
      timeout: words.verdictTimeout,
      unknown: words.verdictUnknown,
      proved: words.verdictProved,
    };
    const own: Record<string, ResultStatusLook> = {};
    for (const verdict of CHECK_VERDICTS) {
      own[verdict] =
        verdict === "error"
          ? { label: labels.error, tone: "danger", icon: CircleAlert }
          : { label: labels[verdict], ...STATUS_GLYPHS[verdict] };
    }
    return { ...own, ...props.verdicts };
  }
  const indexed = createMemo(() => {
    const byId = new Map<string, CheckResult>();
    const items = props.checks.map((check): ResultItem => {
      byId.set(check.id, check);
      return {
        id: check.id,
        label: check.name,
        status: check.verdict,
        ...(check.message === undefined ? {} : { description: check.message }),
        ...(check.location === undefined ? {} : { location: check.location }),
        ...(check.duration === undefined
          ? {}
          : { end: testDurationText(check.duration, locale().locale) }),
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
          const uri = item.location?.uri;
          if (uri === undefined) return [];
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
  function go(check: CheckResult, preserveFocus: boolean): void {
    if (check.location !== undefined) props.onSelect?.(check.location, check, { preserveFocus });
  }
  return (
    <ResultTree
      slot="check-results"
      class={props.class}
      className={props.className}
      classes={props.classes}
      id={props.id}
      flush={props.flush}
      aria-label={props["aria-label"] ?? messages().checks}
      items={indexed().items}
      statuses={looks()}
      groupings={groupings()}
      groupBy={props.groupBy}
      defaultGroupBy={props.defaultGroupBy ?? null}
      onGroupByChange={(next) => props.onGroupByChange?.(next === "document" ? next : null)}
      shownStatuses={props.shownVerdicts}
      defaultShownStatuses={props.defaultShownVerdicts ?? null}
      onShownStatusesChange={(next) =>
        props.onShownVerdictsChange?.([
          ...(next ?? [...new Set(props.checks.map((check) => check.verdict))]),
        ])
      }
      query={props.query}
      defaultQuery={props.defaultQuery}
      onQueryChange={props.onQueryChange}
      selected={props.selected}
      defaultSelected={props.defaultSelected}
      onSelectedChange={props.onSelectedChange}
      toolbar={props.toolbar}
      controls={props.controls}
      filterLabel={messages().checksSearch}
      statusesLabel={messages().checkVerdicts}
      matchText={messages().checksMatch}
      isLoading={props.isLoading}
      loadingText={messages().checksLoading}
      errorMessage={props.errorMessage}
      empty={props.empty ?? messages().checksEmpty}
      noMatches={messages().checksNoMatches}
      onOpen={(item, how) => {
        const check = indexed().byId.get(item.id);
        if (check !== undefined) go(check, how.preserveFocus);
      }}
      detail={(item) => {
        const check = indexed().byId.get(item.id);
        return check === undefined ? null : (
          <CheckDetail
            check={check}
            look={looks()[check.verdict] ?? { label: check.verdict, tone: "neutral" }}
            locale={locale().locale}
            onGo={props.onSelect === undefined ? undefined : () => go(check, false)}
          />
        );
      }}
    />
  );
}

interface CheckDetailProps {
  check: CheckResult;
  look: ResultStatusLook;
  locale: string;
  onGo: (() => void) | undefined;
}

function CheckDetail(props: CheckDetailProps) {
  const messages = useArcMessages(WORDS);
  const check = props.check;
  const Glyph = props.look.icon;
  function entries(): [string, unknown][] {
    return Object.entries(check.counterexample ?? {});
  }
  function facts(): string {
    const location = check.location;
    return [
      props.look.label,
      check.duration === undefined ? undefined : testDurationText(check.duration, props.locale),
      location === undefined
        ? undefined
        : messages().resultPlace(
            documentName(location.uri),
            messages().cursorPosition(location.line, location.column ?? 1),
          ),
    ]
      .filter((part) => part !== undefined)
      .join(" · ");
  }
  return (
    <>
      <div class={detail.heading} data-slot="check-results-heading" data-verdict={check.verdict}>
        <span class={arc(detail.glyph, tones[props.look.tone])} aria-hidden="true">
          {Glyph === undefined ? null : <Glyph />}
        </span>
        <span class={truncate} dir="auto">
          {check.name}
        </span>
      </div>
      <p class={detail.meta} data-slot="check-results-summary">
        {facts()}
      </p>
      <Show when={check.message !== undefined}>
        <p class={detail.message} data-slot="check-results-message" dir="auto">
          {check.message}
        </p>
      </Show>
      <Show when={entries().length > 0}>
        <div class={detail.counterexample} data-slot="check-results-counterexample">
          <span class={detail.caption}>{messages().counterexample}</span>
          <DescriptionList
            divided={false}
            density="compact"
            aria-label={messages().counterexampleOf(check.name)}
            items={entries().map(([name, value]) => ({
              id: name,
              term: <code class={detail.term}>{name}</code>,
              details: (
                <pre
                  class={detail.value}
                  dir="ltr"
                  innerHTML={lightHighlightLines(counterexampleText(value), "json").join("\n")}
                />
              ),
            }))}
          />
        </div>
      </Show>
      <Show when={props.onGo !== undefined && check.location !== undefined}>
        <Button
          size="sm"
          variant="outline"
          class={detail.source}
          data-slot="check-results-source"
          onPress={() => props.onGo?.()}
        >
          {messages().goToSource}
        </Button>
      </Show>
    </>
  );
}
