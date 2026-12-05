import {
  type Child,
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { controllable } from "@barqjs/aria/utils";
import { useLocale } from "@barqjs/aria/i18n";
import { ChevronLeft } from "@barqjs/lucide/icons/chevron-left";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { ArrowDownToLine } from "@barqjs/lucide/icons/arrow-down-to-line";
import { Ban } from "@barqjs/lucide/icons/ban";
import { Clock } from "@barqjs/lucide/icons/clock";
import { History } from "@barqjs/lucide/icons/history";
import { ref as makeRef } from "@barqjs/primitives/refs";
import { virtual } from "@barqjs/primitives/virtual";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { srOnly } from "@barqjs/ui/sr-only";
import { Spinner } from "@barqjs/ui/spinner";
import { Toggle } from "@barqjs/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@barqjs/ui/toggle-group";
import { isServer } from "@barqjs/web";

import { lightHighlightLines } from "@barqjs/arc";
import { codeSurface } from "@barqjs/arc/style";
import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import {
  control,
  edge,
  fg,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { CopyButton, IconButton } from "@barqjs/arc";
import { type SourceLocation, documentName, positionText } from "@barqjs/arc";
import { type InspectedValue, ValueInspector } from "@barqjs/arc";
import { EmptyState } from "@barqjs/arc";
import { expandChevron } from "@barqjs/arc/style";
import { FormattedDate } from "@barqjs/arc";
import { type ArcMessages, useArcMessages } from "@barqjs/arc";
import { RedactedText } from "@barqjs/arc";
import { cachedNumberFormat } from "./number-format.ts";
import { centeredEmptyState } from "./panel-empty.ts";
import { ConsolePrompt } from "./console-prompt.tsx";
import { type LogTable, LogTableView, isOpenable, logValueText } from "./console-value.tsx";
import type { StackFrame } from "./stack-trace.tsx";
import * as english from "@barqjs/arc/english";

const WORDS = {
  log: english.log,
  logLevels: english.logLevels,
  logSearch: english.logSearch,
  logFollow: english.logFollow,
  copyLog: english.copyLog,
  logLoading: english.logLoading,
  logEmpty: english.logEmpty,
  logNoMatches: english.logNoMatches,
  logJumpToLatest: english.logJumpToLatest,
  logMatches: english.logMatches,
  logCollapse: english.logCollapse,
  logDebug: english.logDebug,
  logError: english.logError,
  logExpand: english.logExpand,
  logInfo: english.logInfo,
  logLog: english.logLog,
  logWarning: english.logWarning,
  logClear: english.logClear,
  logPreserve: english.logPreserve,
  logTimestamps: english.logTimestamps,
  logContext: english.logContext,
  logAllContexts: english.logAllContexts,
  logPrompt: english.logPrompt,
  logInput: english.logInput,
  logResult: english.logResult,
  logRepeated: english.logRepeated,
  logOpenLocation: english.logOpenLocation,
  logShowStack: english.logShowStack,
  logHideStack: english.logHideStack,
  logLibraryFrames: english.logLibraryFrames,
  logOpenValue: english.logOpenValue,
  logCloseValue: english.logCloseValue,
  logIndex: english.logIndex,
};

export type LogLevel = "error" | "warn" | "info" | "log" | "debug";

export const LOG_LEVELS: readonly LogLevel[] = ["error", "warn", "info", "log", "debug"];

export type { LogTable, LogTableRow } from "./console-value.tsx";

/**
 * The group a line sits in, `depth` deep. A line with `collapsed` set starts
 * a group, folded when `true`, and the lines after it one level deeper are
 * its own.
 */
export interface LogGroup {
  depth: number;
  collapsed?: boolean;
}

/** Where lines come from: a page, one of its workers, a build. */
export interface LogContext {
  id: string;
  label: string;
}

export interface LogEntry {
  /** Keeps the line's row as lines arrive. @default its index */
  id?: string;
  /** @default "log" */
  level?: LogLevel;
  /** A clock time (a `Date`, an ISO string), or milliseconds since the run began. */
  time?: Date | string | number;
  /** Where it came from: `page`, `script`, a worker's name. */
  source?: string;
  /** The line as plain text: what is drawn without `args`, and what search and copy read. */
  text: string;
  /**
   * The values logged, drawn in place of `text`: strings as they are, others
   * on one line and opened under it. A `remote` value is read as it opens.
   */
  args?: readonly InspectedValue[];
  /** The line that logged it, linked. */
  location?: SourceLocation;
  /** The frames that led to it: an error's, a trace's. Shown open, library frames folded. */
  stack?: readonly StackFrame[];
  group?: LogGroup;
  /** How many times the line was logged in a row. */
  repeat?: number;
  context?: LogContext;
  /** An expression run at the prompt, or what it returned. */
  kind?: "input" | "result";
  /** `console.table`'s grid, under the line. */
  table?: LogTable;
}

/** A run of text in one ANSI style. */
export interface AnsiSegment {
  text: string;
  /** `red`, `green`, ..., `bright-red`, ... */
  colour?: string;
  bold?: boolean;
  dim?: boolean;
  italic?: boolean;
  underline?: boolean;
}

const COLOURS = ["black", "red", "green", "yellow", "blue", "magenta", "cyan", "white"];

const ESC = String.fromCharCode(27);
const SEQUENCE = new RegExp(`${ESC}\\[([0-9;]*)([A-Za-z])`, "g");

/**
 * `text` cut into runs by its ANSI SGR codes (colour, bold, dim, italic,
 * underline), every other escape sequence dropped.
 */
export function ansiSegments(text: string): AnsiSegment[] {
  const out: AnsiSegment[] = [];
  let style: Omit<AnsiSegment, "text"> = {};
  let last = 0;
  function push(piece: string): void {
    if (piece !== "") out.push({ text: piece, ...style });
  }
  for (const match of text.matchAll(SEQUENCE)) {
    push(text.slice(last, match.index));
    last = (match.index ?? 0) + match[0].length;
    if (match[2] !== "m") continue;
    const codes = (match[1] ?? "").split(";").map((one) => (one === "" ? 0 : Number(one)));
    for (const code of codes) {
      if (code === 0) style = {};
      else if (code === 1) style = { ...style, bold: true };
      else if (code === 2) style = { ...style, dim: true };
      else if (code === 3) style = { ...style, italic: true };
      else if (code === 4) style = { ...style, underline: true };
      else if (code === 22) style = { ...style, bold: false, dim: false };
      else if (code === 23) style = { ...style, italic: false };
      else if (code === 24) style = { ...style, underline: false };
      else if (code === 39) style = { ...style, colour: undefined };
      else if (code >= 30 && code <= 37) style = { ...style, colour: COLOURS[code - 30] };
      else if (code >= 90 && code <= 97)
        style = { ...style, colour: `bright-${COLOURS[code - 90] ?? ""}` };
    }
  }
  push(text.slice(last));
  return out;
}

function sgr(open: number, close: number): (text: string) => string {
  return (text) => `${ESC}[${String(open)}m${text}${ESC}[${String(close)}m`;
}

/**
 * Text styled for `AnsiText` and a `Repl`, so no caller writes escape codes:
 * `ansiStyle.bold(ansiStyle.cyan("MODULES"))`. Styles nest.
 */
export const ansiStyle = {
  bold: sgr(1, 22),
  dim: sgr(2, 22),
  italic: sgr(3, 23),
  underline: sgr(4, 24),
  red: sgr(31, 39),
  green: sgr(32, 39),
  yellow: sgr(33, 39),
  blue: sgr(34, 39),
  magenta: sgr(35, 39),
  cyan: sgr(36, 39),
};

/** `text` with its ANSI escape sequences taken out. */
export function stripAnsi(text: string): string {
  return text.replace(SEQUENCE, "");
}

/** The parsed value of a line that is a JSON object or array, or `undefined`. */
function jsonOf(text: string): unknown {
  const trimmed = text.trim();
  const first = trimmed[0];
  if (first !== "{" && first !== "[") return undefined;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return undefined;
  }
}

function lineCount(text: string): number {
  let count = 1;
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) count++;
  return count;
}

/** ANSI colours in arc's tones, for text drawn by `AnsiText` anywhere inside. */
export const ansiColours = arc({
  "& [data-ansi=red], & [data-ansi=bright-red]": { color: "var(--danger-foreground)" },
  "& [data-ansi=green], & [data-ansi=bright-green]": { color: "var(--success-foreground)" },
  "& [data-ansi=yellow], & [data-ansi=bright-yellow]": { color: "var(--warning-foreground)" },
  "& [data-ansi=blue], & [data-ansi=bright-blue]": { color: "var(--info-foreground)" },
  "& [data-ansi=magenta], & [data-ansi=bright-magenta]": { color: "var(--code-keyword)" },
  "& [data-ansi=cyan], & [data-ansi=bright-cyan]": { color: "var(--code-type)" },
  "& [data-ansi=black], & [data-ansi=bright-black]": { color: "var(--neutral-foreground)" },
  "& [data-dim]": { opacity: "0.7" },
  "& [data-italic]": { fontStyle: "italic" },
  "& [data-underline]": { textDecorationLine: "underline" },
});

const ansiBold = arc({ fontWeight: "var(--font-weight-semibold)" });

const LINE = 20;
const ROW_PAD = 4;
/** Below this many lines every line is drawn, so the browser's find reaches them all. */
const WHOLE = 300;
/** What an opened value is guessed to take before it is measured, in lines. */
const OPEN_VALUE_LINES = 8;

export const consoleLogStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, layout.clip, surface.bordered, surface.sunken),
    toolbar: arc(layout.row, layout.wrap, gap[2], edge.bottom, {
      boxSizing: "border-box",
      minBlockSize: "calc(var(--spacing) * 8 + 1px)",
      paddingBlock: space.x1,
      paddingInline: space.x2,
    }),
    levels: arc(layout.minZero, layout.scrollInline),
    level: arc({}),
    count: arc(type.numeric, fg.muted, { marginInlineStart: space.x1 }),
    search: control.filter,
    context: arc(layout.noShrink),
    follow: arc(glyph.sm, gap[1]),
    copy: arc(layout.pushEnd),
    viewport: arc(codeSurface, focus.outline, ansiColours, {
      overflow: "auto",
      maxHeight: "var(--log-max-height, none)",
      overscrollBehavior: "contain",
      lineHeight: "20px",
      scrollPaddingBlockEnd: space.x2,
    }),
    lines: arc({ paddingBlock: space.x2 }),
    line: arc(layout.row, gap[3], {
      paddingBlock: "2px",
      paddingInline: space.x3,
      alignItems: "flex-start",
      "&[data-kind=input]": { color: "var(--muted-foreground)" },
      "&[data-level=error]": {
        backgroundColor: "var(--danger-subtle)",
        color: "var(--danger-foreground)",
      },
      "&[data-level=warn]": {
        backgroundColor: "var(--warning-subtle)",
        color: "var(--warning-foreground)",
      },
      "&[data-level=debug]": { color: "var(--muted-foreground)" },
    }),
    time: arc(type.numeric, layout.noShrink, fg.faint, { minWidth: "6ch" }),
    levelName: arc(layout.noShrink, { width: "5ch", textTransform: "lowercase", opacity: "0.8" }),
    kindGlyph: arc(layout.noShrink, layout.inlineRow, glyph.sm, fg.muted, {
      width: "5ch",
      height: "20px",
    }),
    source: arc(layout.noShrink, fg.faint, { minWidth: "var(--log-source-width, 7ch)" }),
    repeat: arc(type.numeric, layout.noShrink, rounded.full, {
      minWidth: "2.5ch",
      height: "16px",
      marginBlockStart: "2px",
      paddingInline: "4px",
      lineHeight: "16px",
      textAlign: "center",
      fontSize: "var(--text-2xs, 0.6875rem)",
      backgroundColor: "color-mix(in oklab, currentColor 18%, transparent)",
    }),
    message: arc(layout.column, layout.grow, {
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
      minWidth: "0px",
      paddingInlineStart: "calc(var(--log-depth, 0) * 1.25rem)",
    }),
    head: arc(layout.row, gap[1], layout.minZero, { alignItems: "flex-start" }),
    tree: arc({ whiteSpace: "normal", minWidth: "min(20rem, 100%)", alignSelf: "flex-start" }),
    expand: arc(
      control.bare,
      layout.inlineRow,
      glyph.sm,
      rounded.sm,
      focus.visible,
      interaction.hoverText,
      {
        alignSelf: "flex-start",
        height: "20px",
      },
    ),
    groupLabel: arc({ fontWeight: "var(--font-weight-semibold)" }),
    location: arc(layout.noShrink, fg.muted, {
      marginInlineStart: "auto",
      paddingInlineStart: space.x3,
      textDecorationLine: "underline",
      textDecorationColor: "color-mix(in oklab, currentColor 40%, transparent)",
    }),
    locationLink: arc(control.bare, rounded.xs, focus.visible, interaction.hoverText, {
      cursor: "pointer",
    }),
    stack: arc(layout.column, { paddingInlineStart: "2ch" }),
    stackFrame: arc(fg.muted),
    library: arc(control.bare, rounded.xs, focus.visible, fg.faint, interaction.hoverText, {
      textAlign: "start",
      fontStyle: "italic",
    }),
    libraryFrame: arc(fg.faint),
    json: arc(type.written, { paddingBlock: space.x1 }),
    empty: arc(layout.grow, layout.centre, gap[2], type.sm, fg.muted, {
      padding: space.x4,
      textAlign: "center",
    }),
    jump: arc(
      layout.inlineRow,
      gap[1],
      glyph.sm,
      surface.elevated,
      focus.visible,
      interaction.pressable,
      type.meta,
      place.endCorner,
      place.paddedStrip,
      { position: "absolute" },
    ),
    frame: arc(layout.relative, layout.column, layout.minZero, layout.grow, layout.minZeroBlock, {
      paddingBlockEnd: space.x1_5,
    }),
    ansiBold,
  },
  variants: {
    sized: {
      true: {
        root: arc({ height: "var(--log-height)" }),
        viewport: arc(layout.grow, layout.minZeroBlock, { flexBasis: "0px" }),
      },
      false: { viewport: arc({ height: "24rem" }) },
    },
    flush: { true: { root: arc(edge.none, rounded.none) }, false: {} },
  },
  defaults: { sized: false, flush: false },
});

type Slots = ReturnType<typeof consoleLogStyles>;

export interface ConsoleLogViewProps extends Customisable<Slots> {
  entries: readonly LogEntry[];
  /** Names the log. @default "Log" */
  "aria-label"?: string;
  /** The levels shown. @default every level */
  levels?: readonly LogLevel[];
  defaultLevels?: readonly LogLevel[];
  onLevelsChange?: (levels: LogLevel[]) => void;
  /**
   * Only lines matching every word, case aside: `-word` leaves lines holding
   * it out, and `/pattern/flags` is a regular expression.
   */
  query?: string;
  defaultQuery?: string;
  onQueryChange?: (query: string) => void;
  /**
   * The contexts lines come from, a page and its workers, for a picker that
   * shows one of them. The picker shows once there are two.
   */
  contexts?: readonly LogContext[];
  /** The context shown, by id; `""` for every one. */
  context?: string;
  defaultContext?: string;
  onContextChange?: (context: string) => void;
  /** Keep the newest line in view as lines arrive. Scrolling up turns it off. @default on while `live`, from when it turns on */
  follow?: boolean;
  defaultFollow?: boolean;
  onFollowChange?: (follow: boolean) => void;
  /** Lines are still arriving: new ones are announced politely, and following is on to start. */
  live?: boolean;
  /** `none` leaves the time column out and its toggle with it. @default "auto", a clock time or an offset by what `time` holds */
  timestamps?: "auto" | "none";
  /** Whether the time column shows, which the toolbar toggles. @default true */
  showTime?: boolean;
  defaultShowTime?: boolean;
  onShowTimeChange?: (show: boolean) => void;
  /** Lines are kept when the page they come from reloads. With `onPreserveLogChange`, the toolbar toggles it. */
  preserveLog?: boolean;
  onPreserveLogChange?: (preserve: boolean) => void;
  /** Empties the log: a toolbar button, and Ctrl+L inside it. */
  onClear?: () => void;
  /** A line's source link, or a frame of its stack, was chosen. Without it they are text. */
  onOpenLocation?: (location: SourceLocation) => void;
  /**
   * Runs an expression typed at the prompt under the lines, in the context
   * shown (`undefined` for every one, which is the page). Without it there is
   * no prompt.
   */
  onEvaluate?: (expression: string, context: string | undefined) => void;
  /** Whether Enter runs the prompt's text or adds a line to it, as `Repl`'s. @default it runs */
  isComplete?: (text: string) => boolean;
  /** @default true */
  toolbar?: boolean;
  /** What a redaction looks like in a line, its first group the secret's name. @default `RedactedText`'s, `[redacted: NAME]` */
  redaction?: RegExp;
  /**
   * The whole log's height, its toolbar included, the lines taking what is
   * left: a CSS length, pixels, or `100%` to fill a container that has a
   * height, a resizable panel's. @default the lines are 24rem tall
   */
  height?: string | number;
  /** Still fetching the log. */
  isLoading?: boolean;
  /** Why the log could not be read. */
  errorMessage?: string;
  /** No edge or corner of its own, for a panel that fills a pane already drawn by what holds it. */
  flush?: boolean;
}

interface Row {
  key: string;
  entry: LogEntry;
  level: LogLevel;
  json: unknown;
}

type Messages = Pick<ArcMessages, keyof typeof WORDS>;

interface LineProps {
  row: Row;
  expanded: boolean;
  onToggle: () => void;
  showTime: boolean;
  showSource: boolean;
  redaction: RegExp | undefined;
  classes: Slots;
  messages: Messages;
  isOpen: (part: string) => boolean;
  onTogglePart: (part: string) => void;
  groupCollapsed: boolean;
  onToggleGroup: () => void;
  onOpenLocation: ((location: SourceLocation) => void) | undefined;
  measure: (element: HTMLElement, key: string) => void;
}

function cssLength(value: string | number): string {
  return typeof value === "number" ? `${String(value)}px` : value;
}

function levelName(level: LogLevel, messages: Messages): string {
  switch (level) {
    case "error":
      return messages.logError;
    case "warn":
      return messages.logWarning;
    case "info":
      return messages.logInfo;
    case "debug":
      return messages.logDebug;
    default:
      return messages.logLog;
  }
}

interface TimeProps {
  time: Date | string | number;
  classes: Slots;
}

function Time(props: TimeProps) {
  const locale = useLocale();
  function offset(): string {
    const seconds = (props.time as number) / 1000;
    return cachedNumberFormat(locale().locale, "offset-second", {
      style: "unit",
      unit: "second",
      unitDisplay: "narrow",
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(seconds);
  }
  return (
    <span class={props.classes.time} data-slot="console-log-time">
      <Show
        when={typeof props.time === "number"}
        fallback={
          <FormattedDate
            value={props.time}
            options={{
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              fractionalSecondDigits: 3,
              hourCycle: "h23",
            }}
          />
        }
      >
        {offset()}
      </Show>
    </span>
  );
}

export interface AnsiTextProps {
  text: string;
  /** What a redaction looks like in the text, as `ConsoleLogView` takes it. */
  redaction?: RegExp;
  /** On a bold run. @default arc's semibold */
  boldClass?: string;
}

/**
 * Text with ANSI style codes drawn as spans, each run marked with its colour
 * and style; `ansiColours` on an ancestor colours them in arc's tones.
 */
export function AnsiText(props: AnsiTextProps) {
  return (
    <For each={ansiSegments(props.text)}>
      {(segment: AnsiSegment) => (
        <span
          class={segment.bold === true ? (props.boldClass ?? ansiBold) : undefined}
          data-ansi={segment.colour}
          data-dim={segment.dim === true ? "" : undefined}
          data-italic={segment.italic === true ? "" : undefined}
          data-underline={segment.underline === true ? "" : undefined}
        >
          <RedactedText text={segment.text} pattern={props.redaction} />
        </span>
      )}
    </For>
  );
}

function locationText(location: SourceLocation): string {
  return `${documentName(location.uri)}:${String(location.line)}`;
}

function frameLocation(frame: StackFrame): SourceLocation | undefined {
  if (frame.filename === undefined || frame.lineno === undefined) return undefined;
  return {
    uri: frame.filename,
    line: frame.lineno,
    ...(frame.colno === undefined ? {} : { column: frame.colno }),
  };
}

function frameText(frame: StackFrame): string {
  const location = frameLocation(frame);
  const where =
    location === undefined
      ? (frame.filename ?? "<anonymous>")
      : `${location.uri}:${positionText(location)}`;
  return frame.fn === undefined ? where : `${frame.fn} (${where})`;
}

/** A stack's frames, each run of library frames as one fold. */
function stackRuns(frames: readonly StackFrame[]): (StackFrame | StackFrame[])[] {
  const runs: (StackFrame | StackFrame[])[] = [];
  for (const frame of frames) {
    if (frame.inApp === false) {
      const last = runs.at(-1);
      if (Array.isArray(last)) last.push(frame);
      else runs.push([frame]);
    } else runs.push(frame);
  }
  return runs;
}

interface LocationLinkProps {
  location: SourceLocation;
  text: string;
  classes: Slots;
  messages: Messages;
  onOpenLocation: ((location: SourceLocation) => void) | undefined;
}

function LocationLink(props: LocationLinkProps) {
  return (
    <Show when={props.onOpenLocation !== undefined} fallback={<span>{props.text}</span>}>
      <button
        type="button"
        class={props.classes.locationLink}
        data-slot="console-log-link"
        title={props.messages.logOpenLocation(
          `${props.location.uri}:${positionText(props.location)}`,
        )}
        onClick={() => props.onOpenLocation?.(props.location)}
      >
        {props.text}
      </button>
    </Show>
  );
}

interface ChevronProps {
  open: boolean;
  label: string;
  onPress: () => void;
  slot: string;
}

function Line(props: LineProps) {
  function entry(): LogEntry {
    return props.row.entry;
  }
  function header(): boolean {
    return entry().group?.collapsed !== undefined;
  }
  function stackOpen(): boolean {
    return !props.isOpen("stack");
  }
  function Chevron(chevron: ChevronProps) {
    return (
      <button
        type="button"
        class={props.classes.expand}
        data-slot={chevron.slot}
        aria-expanded={chevron.open ? "true" : "false"}
        aria-label={chevron.label}
        onClick={() => chevron.onPress()}
      >
        <ChevronRight class={expandChevron} aria-hidden="true" />
      </button>
    );
  }
  function args(): Child {
    const values = entry().args ?? [];
    return (
      <For each={values}>
        {(value: InspectedValue, index: () => number) => (
          <>
            {index() === 0 ? "" : " "}
            <Show
              when={value.kind !== "string"}
              fallback={
                <AnsiText
                  text={value.kind === "string" ? value.value : ""}
                  redaction={props.redaction}
                  boldClass={header() ? undefined : props.classes.ansiBold}
                />
              }
            >
              <Show when={isOpenable(value) && !header()}>
                <Chevron
                  open={props.isOpen(`arg-${String(index())}`)}
                  label={
                    props.isOpen(`arg-${String(index())}`)
                      ? props.messages.logCloseValue
                      : props.messages.logOpenValue
                  }
                  onPress={() => props.onTogglePart(`arg-${String(index())}`)}
                  slot="console-log-open-value"
                />
              </Show>
              <ValueInspector inline value={value} />
            </Show>
          </>
        )}
      </For>
    );
  }
  function body(): Child {
    if (entry().args !== undefined) return <span>{args()}</span>;
    if (props.row.json === undefined) {
      return (
        <span>
          <AnsiText
            text={entry().text}
            redaction={props.redaction}
            boldClass={props.classes.ansiBold}
          />
        </span>
      );
    }
    return (
      <span class={arc(layout.inlineRow, gap[1])}>
        <button
          type="button"
          class={props.classes.expand}
          data-slot="console-log-expand"
          aria-expanded={props.expanded ? "true" : "false"}
          aria-label={props.expanded ? props.messages.logCollapse : props.messages.logExpand}
          onClick={() => props.onToggle()}
        >
          <ChevronRight class={expandChevron} aria-hidden="true" />
        </button>
        <span>{entry().text}</span>
      </span>
    );
  }
  return (
    <div
      ref={(element: HTMLDivElement) => props.measure(element, props.row.key)}
      class={props.classes.line}
      data-slot="console-log-line"
      data-level={props.row.level}
      data-kind={entry().kind}
      data-context={entry().context?.id}
      role="listitem"
      style={
        entry().group === undefined ? undefined : { "--log-depth": String(entry().group?.depth) }
      }
    >
      <Show when={props.showTime}>
        <Show when={entry().time !== undefined} fallback={<span class={props.classes.time} />}>
          <Time time={entry().time as Date | string | number} classes={props.classes} />
        </Show>
      </Show>
      <Show
        when={entry().kind === undefined}
        fallback={
          <span class={props.classes.kindGlyph} data-slot="console-log-kind">
            <Show when={entry().kind === "input"} fallback={<ChevronLeft aria-hidden="true" />}>
              <ChevronRight aria-hidden="true" />
            </Show>
            <span class={srOnly}>
              {entry().kind === "input" ? props.messages.logInput : props.messages.logResult}
            </span>
          </span>
        }
      >
        <span class={props.classes.levelName} data-slot="console-log-level">
          {levelName(props.row.level, props.messages)}
        </span>
      </Show>
      <Show when={props.showSource}>
        <span class={props.classes.source} data-slot="console-log-source">
          {entry().source ?? ""}
        </span>
      </Show>
      <Show when={(entry().repeat ?? 1) > 1}>
        <span
          class={props.classes.repeat}
          data-slot="console-log-repeat"
          title={props.messages.logRepeated(entry().repeat ?? 1)}
        >
          {String(entry().repeat)}
        </span>
      </Show>
      <div class={props.classes.message} data-slot="console-log-message" dir="ltr">
        <span class={props.classes.head}>
          <Show when={header()}>
            <Chevron
              open={!props.groupCollapsed}
              label={
                props.groupCollapsed ? props.messages.logOpenValue : props.messages.logCloseValue
              }
              onPress={() => props.onToggleGroup()}
              slot="console-log-group"
            />
          </Show>
          <Show when={(entry().stack?.length ?? 0) > 0 && !header()}>
            <Chevron
              open={stackOpen()}
              label={stackOpen() ? props.messages.logHideStack : props.messages.logShowStack}
              onPress={() => props.onTogglePart("stack")}
              slot="console-log-stack-toggle"
            />
          </Show>
          <span class={header() ? props.classes.groupLabel : undefined}>{body()}</span>
        </span>
        <For each={entry().args ?? []}>
          {(value: InspectedValue, index: () => number) => (
            <Show when={props.isOpen(`arg-${String(index())}`)}>
              <ValueInspector
                class={props.classes.tree}
                value={value}
                aria-label={logValueText(value)}
                rootRow={false}
              />
            </Show>
          )}
        </For>
        <Show when={entry().table}>
          {(table) => <LogTableView table={table()} indexLabel={props.messages.logIndex} />}
        </Show>
        <Show when={props.row.json !== undefined && props.expanded}>
          <div
            class={props.classes.json}
            data-slot="console-log-json"
            innerHTML={lightHighlightLines(JSON.stringify(props.row.json, null, 2), "json").join(
              "\n",
            )}
          />
        </Show>
        <Show when={stackOpen() && (entry().stack?.length ?? 0) > 0 && !header()}>
          <div class={props.classes.stack} data-slot="console-log-stack">
            <For each={stackRuns(entry().stack ?? [])}>
              {(run: StackFrame | StackFrame[], index: () => number) => (
                <Show
                  when={Array.isArray(run)}
                  fallback={
                    <span class={props.classes.stackFrame} data-slot="console-log-frame">
                      {"at "}
                      <Show
                        when={frameLocation(run as StackFrame)}
                        fallback={frameText(run as StackFrame)}
                      >
                        {(location) => (
                          <>
                            {(run as StackFrame).fn === undefined
                              ? ""
                              : `${String((run as StackFrame).fn)} (`}
                            <LocationLink
                              location={location()}
                              text={`${location().uri}:${positionText(location())}`}
                              classes={props.classes}
                              messages={props.messages}
                              onOpenLocation={props.onOpenLocation}
                            />
                            {(run as StackFrame).fn === undefined ? "" : ")"}
                          </>
                        )}
                      </Show>
                    </span>
                  }
                >
                  <button
                    type="button"
                    class={props.classes.library}
                    data-slot="console-log-library"
                    aria-expanded={props.isOpen(`library-${String(index())}`) ? "true" : "false"}
                    onClick={() => props.onTogglePart(`library-${String(index())}`)}
                  >
                    {props.messages.logLibraryFrames((run as StackFrame[]).length)}
                  </button>
                  <Show when={props.isOpen(`library-${String(index())}`)}>
                    <For each={run as StackFrame[]}>
                      {(frame: StackFrame) => (
                        <span class={props.classes.libraryFrame}>{`at ${frameText(frame)}`}</span>
                      )}
                    </For>
                  </Show>
                </Show>
              )}
            </For>
          </div>
        </Show>
      </div>
      <Show when={entry().location}>
        {(location) => (
          <span class={props.classes.location} data-slot="console-log-location">
            <LocationLink
              location={location()}
              text={locationText(location())}
              classes={props.classes}
              messages={props.messages}
              onOpenLocation={props.onOpenLocation}
            />
          </span>
        )}
      </Show>
    </div>
  );
}

const REGEX_TERM = /^(-?)\/(.+)\/([a-z]*)$/;

/**
 * A query as a test of a line's text: every word must hold, `-word` must
 * not, and `/pattern/flags` is a regular expression. A pattern that does not
 * compile is matched as text.
 */
export function logQuery(query: string): (text: string) => boolean {
  const trimmed = query.trim();
  if (trimmed === "") return () => true;
  const terms = REGEX_TERM.test(trimmed) ? [trimmed] : trimmed.split(/\s+/);
  const tests = terms.map((term) => {
    const pattern = REGEX_TERM.exec(term);
    if (pattern !== null) {
      try {
        const regex = new RegExp(pattern[2] ?? "", (pattern[3] ?? "").replace("g", ""));
        const negate = pattern[1] === "-";
        return (text: string) => regex.test(text) !== negate;
      } catch {
        // Matched as the text it is, below.
      }
    }
    const negate = term.length > 1 && term.startsWith("-");
    const needle = (negate ? term.slice(1) : term).toLocaleLowerCase();
    return (text: string) => text.toLocaleLowerCase().includes(needle) !== negate;
  });
  return (text) => tests.every((test) => test(text));
}

/**
 * A console's or a server's output to read: levelled lines with their time
 * and source, filtered by level, context and text, following the newest line
 * as it arrives, copied whole.
 *
 * ```tsx
 * <ConsoleLogView
 *   entries={[
 *     { level: "error", time: 1250, source: "page", text: "TypeError: x is undefined" },
 *     { level: "log", time: 1310, source: "script", text: "{\"status\":200}" },
 *   ]}
 * />
 * ```
 *
 * Colour and style codes in a line are drawn, a line that is a JSON object
 * or array opens to its formatted value, and a long log draws only the lines
 * in view. Each line names its level in words. The log is a Tab stop, so a
 * keyboard scrolls it, and with `live` new lines are announced politely.
 * The copy holds the lines shown, with their level and source.
 *
 * A browser console's lines go further: `args` are values drawn inline and
 * opened into a tree (a handle read when opened), `group` indents and folds,
 * `repeat` counts a line logged again, `location` links to the line that
 * logged it and `stack` lists its frames with library frames folded. With
 * `onEvaluate` a prompt runs expressions under the lines.
 */
export function ConsoleLogView(props: ConsoleLogViewProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(
      consoleLogStyles({ sized: props.height !== undefined, flush: props.flush === true }),
      props.classes,
    );
  }
  const [levels, setLevels] = controllable<readonly LogLevel[]>(
    () => props.levels,
    () => props.defaultLevels ?? LOG_LEVELS,
    (next) => props.onLevelsChange?.([...next]),
  );
  const [query, setQuery] = controllable<string>(
    () => props.query,
    () => props.defaultQuery ?? "",
    (next) => props.onQueryChange?.(next),
  );
  const [context, setContext] = controllable<string>(
    () => props.context,
    () => props.defaultContext ?? "",
    (next) => props.onContextChange?.(next),
  );
  const [follow, setFollow] = controllable<boolean>(
    () => props.follow,
    () => props.defaultFollow ?? props.live === true,
    (next) => props.onFollowChange?.(next),
  );
  const [timeShown, setTimeShown] = controllable<boolean>(
    () => props.showTime,
    () => props.defaultShowTime ?? true,
    (next) => props.onShowTimeChange?.(next),
  );
  const [expanded, setExpanded] = createSignal<ReadonlySet<string>>(new Set());
  const [toggled, setToggled] = createSignal<ReadonlySet<string>>(new Set());
  const [sizes, setSizes] = createSignal<ReadonlyMap<string, number>>(new Map());
  const [atEnd, setAtEnd] = createSignal(true);

  const rows = createMemo((): Row[] =>
    props.entries.map((entry, index) => ({
      key: entry.id ?? String(index),
      entry,
      level: entry.level ?? "log",
      json: entry.args === undefined ? jsonOf(entry.text) : undefined,
    })),
  );
  function partKey(row: Row, part: string): string {
    return `${row.key}\0${part}`;
  }
  function groupCollapsed(row: Row): boolean {
    return (row.entry.group?.collapsed === true) !== toggled().has(partKey(row, "group"));
  }
  const unfolded = createMemo((): Row[] => {
    const out: Row[] = [];
    let hideBelow: number | undefined;
    for (const row of rows()) {
      const depth = row.entry.group?.depth ?? 0;
      if (hideBelow !== undefined) {
        if (depth > hideBelow) continue;
        hideBelow = undefined;
      }
      out.push(row);
      if (row.entry.group?.collapsed !== undefined && groupCollapsed(row)) hideBelow = depth;
    }
    return out;
  });
  const shown = createMemo((): Row[] => {
    const wanted = new Set(levels());
    const matches = logQuery(query());
    const only = context();
    return unfolded().filter((row) => {
      if (!wanted.has(row.level)) return false;
      if (only !== "" && row.entry.context !== undefined && row.entry.context.id !== only) {
        return false;
      }
      return matches(
        `${row.entry.source ?? ""} ${stripAnsi(row.entry.text)} ${row.entry.location?.uri ?? ""}`,
      );
    });
  });
  function counts(): Record<LogLevel, number> {
    const out: Record<LogLevel, number> = { error: 0, warn: 0, info: 0, log: 0, debug: 0 };
    for (const row of rows()) out[row.level] += row.entry.repeat ?? 1;
    return out;
  }
  function present(): LogLevel[] {
    const found = counts();
    return LOG_LEVELS.filter((level) => found[level] > 0);
  }
  function hasTime(): boolean {
    return props.timestamps !== "none" && props.entries.some((entry) => entry.time !== undefined);
  }
  function showTime(): boolean {
    return hasTime() && timeShown();
  }
  const sourceWidth = createMemo((): string | undefined => {
    let max = 0;
    for (const entry of props.entries) {
      if (entry.source !== undefined && entry.source.length > max) max = entry.source.length;
    }
    if (max === 0) return undefined;
    return `${String(Math.min(14, Math.max(4, max)))}ch`;
  });
  function rootStyle(): Record<string, string> {
    const out: Record<string, string> = {};
    if (props.height !== undefined) out["--log-height"] = cssLength(props.height);
    const width = sourceWidth();
    if (width !== undefined) out["--log-source-width"] = width;
    return out;
  }

  function isOpen(row: Row, part: string): boolean {
    return toggled().has(partKey(row, part));
  }
  function togglePart(row: Row, part: string): void {
    const key = partKey(row, part);
    const next = new Set(untrack(toggled));
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setToggled(next);
  }

  function heightOf(row: Row): number {
    const measured = sizes().get(row.key);
    if (measured !== undefined) return measured;
    const entry = row.entry;
    let lines = entry.args === undefined ? lineCount(entry.text) : 1;
    if (row.json !== undefined && expanded().has(row.key)) {
      lines += lineCount(JSON.stringify(row.json, null, 2));
    }
    if (entry.table !== undefined) lines += entry.table.rows.length + 1;
    if (entry.stack !== undefined && !isOpen(row, "stack")) lines += stackRuns(entry.stack).length;
    (entry.args ?? []).forEach((_, index) => {
      if (isOpen(row, `arg-${String(index)}`)) lines += OPEN_VALUE_LINES;
    });
    return lines * LINE + ROW_PAD;
  }

  const observer =
    isServer || typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver((records) => {
          const next = new Map(untrack(sizes));
          let changed = false;
          for (const record of records) {
            const key = (record.target as HTMLElement).dataset["key"];
            const height = record.borderBoxSize[0]?.blockSize ?? record.contentRect.height;
            if (key === undefined || height === 0 || next.get(key) === height) continue;
            next.set(key, height);
            changed = true;
          }
          if (changed) setSizes(next);
        });
  onCleanup(() => observer?.disconnect());
  function measure(element: HTMLElement, key: string): void {
    if (observer === undefined) return;
    element.dataset["key"] = key;
    observer.observe(element);
    onCleanup(() => observer.unobserve(element));
  }

  const viewport = makeRef<HTMLDivElement>();
  const span = virtual(() => viewport(), {
    count: () => shown().length,
    size: (index: number) => {
      const row = untrack(shown)[index];
      return row === undefined ? LINE + ROW_PAD : heightOf(row);
    },
    overscan: () => (shown().length <= WHOLE ? shown().length : 10),
  });
  function before(): number {
    return span.items()[0]?.start ?? 0;
  }
  function after(): number {
    const last = span.items().at(-1);
    return last === undefined ? 0 : Math.max(0, span.total() - last.start - last.size);
  }
  function visible(): Row[] {
    return span.items().flatMap((item) => {
      const row = shown()[item.index];
      return row === undefined ? [] : [row];
    });
  }

  function toBottom(): void {
    const element = viewport();
    if (element !== null) element.scrollTop = element.scrollHeight;
  }
  if (!isServer) {
    createEffect(
      () => props.live === true,
      (live, was) => {
        if (live && was === false && props.defaultFollow === undefined) setFollow(true);
      },
    );
    createEffect(
      () => [shown().length, follow(), viewport()] as const,
      ([, on, element]) => {
        if (on && element !== null) queueMicrotask(toBottom);
      },
    );
  }
  function onScroll(event: Event): void {
    const element = event.currentTarget as HTMLDivElement;
    const end = element.scrollHeight - element.scrollTop - element.clientHeight < LINE;
    setAtEnd(end);
    if (!end && untrack(follow)) setFollow(false);
  }
  function toggle(key: string): void {
    const next = new Set(untrack(expanded));
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setExpanded(next);
  }
  function copied(): string {
    return shown()
      .map((row) =>
        [
          typeof row.entry.time === "number" ? String(row.entry.time) : (row.entry.time ?? ""),
          row.level,
          row.entry.source ?? "",
          stripAnsi(row.entry.text),
        ]
          .filter((part) => part !== "")
          .join(" "),
      )
      .join("\n");
  }
  function onKeyDown(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();
    const clear = (event.ctrlKey && key === "l") || (event.metaKey && key === "k");
    if (!clear || props.onClear === undefined) return;
    event.preventDefault();
    props.onClear();
  }

  return (
    <section
      class={arc(cls().root, props.class, props.className)}
      data-slot="console-log"
      aria-label={props["aria-label"] ?? messages().log}
      aria-busy={props.isLoading === true ? "true" : undefined}
      aria-keyshortcuts={props.onClear === undefined ? undefined : "Control+L"}
      style={rootStyle()}
      onKeyDown={onKeyDown}
    >
      <Show when={props.toolbar !== false}>
        <div class={cls().toolbar} data-slot="console-log-toolbar">
          <Show when={props.onClear !== undefined}>
            <IconButton
              label={messages().logClear}
              size="xs"
              data-slot="console-log-clear"
              onPress={() => props.onClear?.()}
            >
              <Ban />
            </IconButton>
          </Show>
          <Show when={(props.contexts?.length ?? 0) > 1}>
            <NativeSelect
              size="xs"
              class={cls().context}
              data-slot="console-log-context"
              aria-label={messages().logContext}
              value={context()}
              onChange={(event: Event) =>
                setContext((event.currentTarget as HTMLSelectElement).value)
              }
            >
              <NativeSelectOption value="">{messages().logAllContexts}</NativeSelectOption>
              <For each={props.contexts ?? []}>
                {(one: LogContext) => (
                  <NativeSelectOption value={one.id}>{one.label}</NativeSelectOption>
                )}
              </For>
            </NativeSelect>
          </Show>
          <Show when={present().length > 1}>
            <ToggleGroup
              type="multiple"
              variant="outline"
              size="xs"
              class={cls().levels}
              aria-label={messages().logLevels}
              value={[...levels()]}
              onValueChange={(value: string | string[]) => {
                setLevels((Array.isArray(value) ? value : [value]) as LogLevel[]);
              }}
            >
              <For each={present()}>
                {(level: LogLevel) => (
                  <ToggleGroupItem value={level} class={cls().level}>
                    {levelName(level, messages())}
                    <span class={cls().count}>{counts()[level]}</span>
                  </ToggleGroupItem>
                )}
              </For>
            </ToggleGroup>
          </Show>
          <input
            type="search"
            class={cls().search}
            data-slot="console-log-search"
            aria-label={messages().logSearch}
            placeholder={messages().logSearch}
            value={query()}
            onInput={(event: Event) => setQuery((event.currentTarget as HTMLInputElement).value)}
          />
          <Show when={hasTime()}>
            <Toggle
              variant="outline"
              size="xs"
              class={cls().follow}
              data-slot="console-log-timestamps"
              pressed={timeShown()}
              onPressedChange={(on: boolean) => setTimeShown(on)}
            >
              <Clock aria-hidden="true" />
              {messages().logTimestamps}
            </Toggle>
          </Show>
          <Show when={props.onPreserveLogChange !== undefined}>
            <Toggle
              variant="outline"
              size="xs"
              class={cls().follow}
              data-slot="console-log-preserve"
              pressed={props.preserveLog === true}
              onPressedChange={(on: boolean) => props.onPreserveLogChange?.(on)}
            >
              <History aria-hidden="true" />
              {messages().logPreserve}
            </Toggle>
          </Show>
          <Toggle
            variant="outline"
            size="xs"
            class={cls().follow}
            pressed={follow()}
            onPressedChange={(on: boolean) => setFollow(on)}
          >
            <ArrowDownToLine aria-hidden="true" />
            {messages().logFollow}
          </Toggle>
          <CopyButton
            value={copied()}
            size="icon-xs"
            label={messages().copyLog}
            class={cls().copy}
            disabled={shown().length === 0}
          />
        </div>
      </Show>
      <Show
        when={props.errorMessage === undefined}
        fallback={
          <div class={arc(cls().empty, fg.danger)} role="alert" data-slot="console-log-error">
            {props.errorMessage}
          </div>
        }
      >
        <Show
          when={props.isLoading !== true || props.entries.length > 0}
          fallback={
            <div class={cls().empty} data-slot="console-log-loading">
              <Spinner />
              {messages().logLoading}
            </div>
          }
        >
          <Show
            when={shown().length > 0}
            fallback={
              <div class={cls().empty}>
                <EmptyState
                  placement="section"
                  classes={centeredEmptyState}
                  kind={rows().length === 0 ? "empty" : "filtered"}
                  heading={rows().length === 0 ? messages().logEmpty : messages().logNoMatches}
                  onClearFilters={() => {
                    setQuery("");
                    setLevels(LOG_LEVELS);
                    setContext("");
                  }}
                />
              </div>
            }
          >
            <div class={cls().frame}>
              <div
                ref={viewport.set}
                class={cls().viewport}
                data-slot="console-log-viewport"
                dir="ltr"
                role="log"
                aria-live={props.live === true ? "polite" : "off"}
                aria-label={props["aria-label"] ?? messages().log}
                tabIndex={0}
                onScroll={onScroll}
              >
                <div class={cls().lines} role="list">
                  <div style={{ height: `${String(before())}px` }} aria-hidden="true" />
                  <For each={visible()} keyed={(row: Row) => row.key}>
                    {(row: () => Row) => (
                      <Line
                        row={row()}
                        expanded={expanded().has(row().key)}
                        onToggle={() => toggle(row().key)}
                        showTime={showTime()}
                        showSource={sourceWidth() !== undefined}
                        redaction={props.redaction}
                        classes={cls()}
                        messages={messages()}
                        isOpen={(part) => isOpen(row(), part)}
                        onTogglePart={(part) => togglePart(row(), part)}
                        groupCollapsed={groupCollapsed(row())}
                        onToggleGroup={() => togglePart(row(), "group")}
                        onOpenLocation={props.onOpenLocation}
                        measure={measure}
                      />
                    )}
                  </For>
                  <div style={{ height: `${String(after())}px` }} aria-hidden="true" />
                </div>
              </div>
              <Show when={!atEnd() && !follow()}>
                <button
                  type="button"
                  class={cls().jump}
                  data-slot="console-log-jump"
                  onClick={() => {
                    setFollow(true);
                    toBottom();
                  }}
                >
                  <ArrowDownToLine aria-hidden="true" />
                  {messages().logJumpToLatest}
                </button>
              </Show>
            </div>
          </Show>
        </Show>
      </Show>
      <Show when={props.onEvaluate !== undefined}>
        <ConsolePrompt
          label={messages().logPrompt}
          isComplete={props.isComplete}
          onSubmit={(expression) => {
            setFollow(true);
            props.onEvaluate?.(expression, context() === "" ? undefined : context());
          }}
        />
      </Show>
      <span class={srOnly} role="status" data-slot="console-log-status">
        {query().trim() === "" ? "" : messages().logMatches(shown().length)}
      </span>
    </section>
  );
}
