import {
  type Child,
  For,
  type Signal,
  Show,
  children,
  createEffect,
  createSignal,
  createUniqueId,
  onCleanup,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Eraser } from "@barqjs/lucide/icons/eraser";
import { Play } from "@barqjs/lucide/icons/play";
import { RotateCw } from "@barqjs/lucide/icons/rotate-cw";
import { Square } from "@barqjs/lucide/icons/square";
import { ref as makeRef } from "@barqjs/primitives/refs";
import { persisted } from "@barqjs/primitives/storage";
import { Spinner } from "@barqjs/ui/spinner";
import { srOnly } from "@barqjs/ui/sr-only";
import { isServer } from "@barqjs/web";

import { type TriggerSuggestions, triggerTypeahead } from "@barqjs/aria/trigger-typeahead";
import { lightHighlightLines } from "@barqjs/arc";
import { codeSurface } from "@barqjs/arc/style";
import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, Given, parts } from "@barqjs/arc";
import {
  control,
  edge,
  fg,
  focus,
  gap,
  layout,
  place,
  rounded,
  surface,
  truncate,
  type,
} from "@barqjs/arc/style";
import { AnsiText, ansiColours, ansiStyle, stripAnsi } from "./console-log.tsx";
import {
  type ReplCommand,
  type ReplComplete,
  type ReplCompletion,
  type ReplSignature,
  ReplSignatureHint,
  type ReplSuggestion,
  ReplSuggestList,
  rankSuggestions,
  replSuggestStyles,
} from "./repl-completion.tsx";
import { CopyButton } from "@barqjs/arc";
import { IconButton } from "@barqjs/arc";
import { type ArcMessages, useArcMessages } from "@barqjs/arc";
import * as english from "@barqjs/arc/english";

const WORDS = {
  repl: english.repl,
  replInput: english.replInput,
  replRun: english.replRun,
  replStop: english.replStop,
  replClear: english.replClear,
  replCopy: english.replCopy,
  replEmpty: english.replEmpty,
  replEcho: english.replEcho,
  replRunning: english.replRunning,
  replStopped: english.replStopped,
  replError: english.replError,
  replInfo: english.replInfo,
  replResult: english.replResult,
  replStderr: english.replStderr,
  replStdout: english.replStdout,
  replSuggestions: english.replSuggestions,
  replCommands: english.replCommands,
  replHelpSummary: english.replHelpSummary,
  replClearSummary: english.replClearSummary,
  replUnknownCommand: english.replUnknownCommand,
  replUsage: english.replUsage,
  replStarters: english.replStarters,
};

export type ReplOutputKind = "result" | "stdout" | "stderr" | "error" | "info";

/** One piece of what a run printed or returned. ANSI style codes in `text` are drawn. */
export interface ReplOutput {
  kind: ReplOutputKind;
  text: string;
}

/**
 * What `onSubmit` answers with: outputs streamed as they come, all of them at
 * once, or nothing, now or later.
 */
export type ReplReply =
  | AsyncIterable<ReplOutput>
  | Iterable<ReplOutput>
  | ReplOutput
  | void
  | Promise<Iterable<ReplOutput> | ReplOutput | void>;

export type ReplEntryStatus = "running" | "done" | "failed" | "stopped";

/** One input and what it produced. */
export interface ReplEntry {
  id: string;
  input: string;
  outputs: readonly ReplOutput[];
  status: ReplEntryStatus;
}

/** What the input hands a custom field (`input`) so it behaves as the built-in one. */
export interface ReplInputField {
  value: () => string;
  setValue: (text: string) => void;
  /** Runs the text, when it is complete and nothing is running. */
  submit: () => void;
  /**
   * The REPL's keys for a field that is not a textarea: Enter runs or adds a
   * line, Up and Down walk the history at the first and last line. `true`
   * when it handled the key.
   */
  keyDown: (event: KeyboardEvent, caret: ReplCaret) => boolean;
  /** Names the field. */
  label: string;
  /** The field's id, which the prompt labels. */
  id: string;
  running: () => boolean;
}

/** Where the caret is, for `keyDown`. */
export interface ReplCaret {
  onFirstLine: boolean;
  onLastLine: boolean;
}

/** What a caller holding the REPL can do to it. */
export interface ReplHandle {
  /** Runs `text` as though it was typed and Enter pressed. */
  run(text: string): void;
  /** Sets the current input text and focuses the field without submitting. */
  setInput(text: string): void;
  /** Adds outputs to the transcript that no input produced: a start-up banner, a reload. */
  print(...outputs: ReplOutput[]): void;
  /** Returns the full transcript formatted as plain text. */
  plainText(): string;
  clear(): void;
  /** Stops the run in progress. */
  stop(): void;
  focus(): void;
}

const codePad = arc({ paddingBlock: "var(--code-pad-y)", paddingInline: "var(--code-pad-x)" });

export const replStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, layout.clip, surface.bordered, surface.sunken, {
      "&[data-fill]": { height: "100%" },
    }),
    toolbar: arc(layout.row, gap[1], edge.bottom, place.paddedStrip),
    title: arc(type.label, fg.muted, layout.grow, truncate),
    context: arc(layout.row, layout.noShrink, gap[2], edge.bottom, type.meta, truncate, {
      alignItems: "center",
      minBlockSize: "1.625rem",
      paddingInline: "calc(var(--spacing) * 3)",
      backgroundColor: "var(--sunken, var(--muted))",
    }),
    starters: arc(layout.row, gap[1.5], {
      flexWrap: "wrap",
      paddingInline: "calc(var(--spacing) * 3)",
      paddingBlockEnd: "calc(var(--spacing) * 2)",
    }),
    starter: arc(control.bare, layout.inlineRow, gap[1.5], rounded.sm, type.mono, {
      blockSize: "1.5rem",
      paddingInline: "calc(var(--spacing) * 2)",
      fontSize: "var(--text-xs)",
      border: "1px solid var(--border)",
      backgroundColor: "var(--background)",
      color: "var(--foreground)",
      cursor: "pointer",
      "&:hover": { backgroundColor: "var(--accent)" },
      "&:focus-visible": { outline: "2px solid var(--ring)", outlineOffset: "1px" },
      "&::before": { content: '"\\203A"', color: "var(--muted-foreground)" },
    }),
    transcript: arc(codeSurface, ansiColours, focus.outline, layout.column, layout.scrollBlock, {
      padding: 0,
      height: "var(--repl-height, 18rem)",
      maxHeight: "var(--repl-max-height, none)",
      "[data-fill] > &": { flex: "1 1 0", height: "auto", minHeight: "0px" },
    }),
    entry: arc(layout.column, {
      gap: "calc(var(--spacing) * 1)",
      paddingBlock: "calc(var(--spacing) * 2)",
      paddingInline: "calc(var(--spacing) * 3)",
      transition: "background-color 100ms ease",
      "&:not(:last-child)": {
        borderBlockEnd: "1px solid color-mix(in oklab, var(--border) 55%, transparent)",
      },
      "&:hover": {
        backgroundColor: "color-mix(in oklab, var(--foreground) 2.5%, transparent)",
      },
      "&:hover [data-slot='repl-entry-actions']": {
        opacity: 1,
      },
    }),
    echo: arc(layout.row, gap[2], { alignItems: "flex-start" }),
    entryMeta: arc(layout.row, layout.noShrink, {
      alignItems: "center",
      gap: "calc(var(--spacing) * 1)",
      marginInlineStart: "auto",
    }),
    entryDuration: arc({
      fontSize: "0.6875rem",
      fontFamily: "var(--font-mono)",
      fontVariantNumeric: "tabular-nums",
      color: "var(--muted-foreground)",
      whiteSpace: "nowrap",
    }),
    entryActions: arc(layout.row, {
      alignItems: "center",
      gap: "2px",
      opacity: 0,
      transition: "opacity 120ms ease",
      "&:focus-within": {
        opacity: 1,
      },
    }),
    prompt: arc(layout.noShrink, {
      userSelect: "none",
      color: "var(--primary)",
      fontWeight: 600,
    }),
    code: arc(type.written, layout.grow, { minWidth: "0px" }),
    output: arc(type.written, {
      minWidth: "0px",
      "&[data-kind=result]": {
        color: "var(--code-function)",
        paddingInlineStart: "calc(var(--spacing) * 4.5)",
        position: "relative",
        "&::before": {
          content: '"←"',
          position: "absolute",
          insetInlineStart: 0,
          color: "var(--muted-foreground)",
          opacity: 0.7,
        },
      },
      "&[data-kind=stdout]": {
        paddingInlineStart: "calc(var(--spacing) * 4.5)",
      },
      "&[data-kind=stderr]": {
        color: "var(--warning-foreground)",
        backgroundColor: "color-mix(in oklab, var(--warning-foreground) 7%, transparent)",
        borderInlineStart: "2px solid var(--warning-foreground)",
        borderStartEndRadius: "var(--radius-sm)",
        borderEndEndRadius: "var(--radius-sm)",
        padding: "calc(var(--spacing) * 1) calc(var(--spacing) * 2.5)",
      },
      "&[data-kind=error]": {
        color: "var(--danger-foreground)",
        backgroundColor: "color-mix(in oklab, var(--danger-foreground) 8%, transparent)",
        borderInlineStart: "2px solid var(--danger-foreground)",
        borderStartEndRadius: "var(--radius-sm)",
        borderEndEndRadius: "var(--radius-sm)",
        padding: "calc(var(--spacing) * 1.25) calc(var(--spacing) * 2.5)",
      },
    }),
    info: arc(fg.muted),
    status: arc(layout.row, gap[2], fg.muted, type.meta, {
      paddingInlineStart: "calc(var(--spacing) * 3)",
    }),
    empty: arc(layout.row, gap[2], fg.muted, type.meta, codePad),
    form: arc(codeSurface, layout.row, gap[2], edge.top, {
      alignItems: "center",
      backgroundColor: "var(--background)",
      paddingBlock: "calc(var(--spacing) * 2)",
      paddingInline: "calc(var(--spacing) * 3)",
      transition: "border-color 120ms ease, box-shadow 120ms ease",
      "&:focus-within": {
        borderBlockStartColor: "color-mix(in oklab, var(--primary) 55%, var(--border))",
      },
      "&[data-disabled]": {
        backgroundColor: "var(--sunken, var(--muted))",
        cursor: "not-allowed",
      },
      "&[data-disabled] [data-slot=repl-prompt]": {
        color: "var(--muted-foreground)",
      },
      '&[data-disabled] [data-slot="repl-prompt"], &[data-disabled] [data-slot="repl-input"]': {
        opacity: "0.6",
      },
      "& [data-slot=code-editor]": {
        "--code-pad-y": "0px",
        "--code-pad-x": "0px",
        "--code-min-height": "0px",
        backgroundColor: "transparent",
      },
    }),
    input: arc(control.bareInput, layout.clip, {
      paddingInline: "0px",
      resize: "none",
      minBlockSize: "1.25rem",
      "&:disabled": {
        cursor: "not-allowed",
      },
      "&::placeholder": {
        color: "var(--faint-foreground)",
        opacity: "1",
      },
    }),
    formEnd: arc(layout.row, layout.noShrink, {
      alignItems: "center",
      gap: "calc(var(--spacing) * 1.5)",
    }),
    formHint: arc({
      fontSize: "0.6875rem",
      fontFamily: "var(--font-sans)",
      color: "var(--muted-foreground)",
      whiteSpace: "nowrap",
      userSelect: "none",
      opacity: 0.75,
    }),
  },
  variants: {
    flush: { true: { root: arc(edge.none, rounded.none) }, false: {} },
  },
});

type Slots = ReturnType<typeof replStyles>;

export interface ReplProps extends Customisable<Slots> {
  /**
   * Runs one input. Return outputs as they arrive (an async iterable), all
   * at once, or a promise of them; throw to report an error. `signal`
   * aborts when the reader stops the run.
   */
  onSubmit: (text: string, signal: AbortSignal) => ReplReply;
  /**
   * Whether `text` is a whole input: Enter runs it, or adds a line while it
   * is not. @default brackets and quotes balanced, `bracketsBalanced`
   */
  isComplete?: (text: string) => boolean;
  /**
   * Its name in its toolbar. `false` leaves the toolbar to the actions, for a
   * REPL in a tab that already says what it is; the name still labels it.
   * @default true
   */
  title?: boolean;
  /**
   * Show the built-in top toolbar (`Run`, `Clear`, `Copy`). Pass `false` when
   * hosted inside a tabbed panel whose own header carries the actions.
   * @default true
   */
  toolbar?: boolean;
  /** Names the REPL. @default "Console" */
  "aria-label"?: string;
  /** Before each input. @default ">" */
  prompt?: string;
  /** Before each further line of an input. @default "." repeated to the prompt's width */
  continuationPrompt?: string;
  /** Highlights each input in the transcript, by a light highlighter's language name. */
  language?: string;
  /** Inputs to start the history with, oldest first. */
  history?: readonly string[];
  /** Keeps the history across visits under this name. */
  storageKey?: string;
  /** @default 200 */
  historyLimit?: number;
  /** At the top of the transcript: what the REPL runs, a version. */
  banner?: Child;
  /** Rich empty state rendered when the transcript has no entries. */
  empty?: Child;
  /** Shown while the transcript is empty (when `empty` is omitted). @default "Type code and press Enter to run it." */
  placeholder?: string;
  /** Placeholder text inside the input textarea. */
  inputPlaceholder?: string;
  /** Subtle keyboard hint shown beside the inline run button when `toolbar` is false. */
  inputHint?: string;
  /** Show elapsed duration beside each completed entry. @default true */
  showDuration?: boolean;
  /** Nothing runs: the toolchain is still loading. */
  isDisabled?: boolean;
  /** The toolchain is still starting: shows a spinner and disables input and running. */
  loading?: boolean;
  /** Alias for `loading`, matching sibling workbench panels. */
  isLoading?: boolean;
  /** The field the input is typed in, for an editor in place of the textarea. */
  input?: (field: ReplInputField) => Child;
  /** The transcript's height, a CSS length or pixels. @default 18rem */
  height?: string | number;
  /** Fill the height of what holds it, a split pane or a docked panel, the transcript taking what is left. */
  fill?: boolean;
  /** No edge or corner of its own, for a REPL that fills a pane already drawn by what holds it. */
  flush?: boolean;
  /** More buttons in the toolbar, before Run: run the open file, restart. */
  actions?: Child;
  /**
   * `:commands` the REPL runs itself rather than handing to `onSubmit`. With
   * any (an empty list too), `:help` and `:clear` are built in, `:help`
   * lists every command with its usage, and an input starting with `:` is a
   * command, complete on Enter.
   */
  commands?: readonly ReplCommand[];
  /**
   * Suggestions for the word at the caret, offered as it is typed and on Tab
   * or Ctrl+Space, with the call the caret is in shown over the input.
   * `languageCompletion` makes one from a language server. Commands and their
   * arguments are completed from `commands` without it.
   */
  complete?: ReplComplete;
  /** Inputs offered while the transcript is empty; pressing one runs it. */
  starters?: readonly string[];
  /** A strip over the transcript: what the REPL runs against, what it holds. */
  context?: Child;
  /**
   * Closers typed for their openers, `{ "(": ")", '"': '"' }`: typing a
   * closer before the same one steps over it, and Backspace between a pair
   * takes both.
   */
  closePairs?: Readonly<Record<string, string>>;
  /** Hears every entry as it changes. */
  onEntriesChange?: (entries: ReplEntry[]) => void;
  /** Hands over the `ReplHandle` once the REPL is built. */
  handle?: (handle: ReplHandle) => void;
  id?: string;
}

const OPENERS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const CLOSERS = new Set([")", "]", "}"]);
const QUOTES = new Set(['"', "'", "`"]);

/**
 * Whether every bracket in `text` is closed and no string is left open, so
 * Enter runs it rather than starting another line. Quotes escape with a
 * backslash; a closing bracket with nothing open counts as complete, for the
 * language to report.
 */
export function bracketsBalanced(text: string): boolean {
  const open: string[] = [];
  let quote: string | undefined;
  for (let at = 0; at < text.length; at++) {
    const char = text[at] as string;
    if (quote !== undefined) {
      if (char === "\\") at++;
      else if (char === quote) quote = undefined;
      else if (char === "\n" && quote !== "`") quote = undefined;
      continue;
    }
    if (QUOTES.has(char)) quote = char;
    else if (char in OPENERS) open.push(OPENERS[char] as string);
    else if (CLOSERS.has(char)) {
      if (open.at(-1) === char) open.pop();
      else return true;
    }
  }
  return open.length === 0 && quote === undefined;
}

function isAsyncIterable(value: unknown): value is AsyncIterable<ReplOutput> {
  return typeof value === "object" && value !== null && Symbol.asyncIterator in value;
}

function isIterable(value: unknown): value is Iterable<ReplOutput> {
  return typeof value === "object" && value !== null && Symbol.iterator in value;
}

function isOutput(value: unknown): value is ReplOutput {
  return typeof value === "object" && value !== null && "kind" in value && "text" in value;
}

function cssLength(value: string | number): string {
  return typeof value === "number" ? `${String(value)}px` : value;
}

type Words = Pick<ArcMessages, keyof typeof WORDS>;

function kindName(kind: ReplOutputKind, messages: Words): string {
  switch (kind) {
    case "result":
      return messages.replResult;
    case "stderr":
      return messages.replStderr;
    case "error":
      return messages.replError;
    case "info":
      return messages.replInfo;
    default:
      return messages.replStdout;
  }
}

function formatDuration(ms: number): string {
  if (ms < 1) return "<1 ms";
  if (ms < 1000) return `${String(Math.round(ms))} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

interface LiveEntry {
  id: string;
  input: string | undefined;
  outputs: Signal<readonly ReplOutput[]>;
  /**
   * What `outputs` holds once written. A write is not read back until the
   * next flush, so several outputs appended in one go build on this.
   */
  written: readonly ReplOutput[];
  status: Signal<ReplEntryStatus>;
  durationMs: Signal<number | undefined>;
}

/**
 * Read, run, print: an input with a prompt over a transcript of what each
 * input printed and returned, for a language's toolchain in the page or in a
 * worker.
 *
 * ```tsx
 * <Repl
 *   storageKey="toy-repl"
 *   onSubmit={async function* (code, signal) {
 *     for await (const line of worker.run(code, { signal })) yield { kind: "stdout", text: line };
 *     yield { kind: "result", text: await worker.result() };
 *   }}
 * />
 * ```
 *
 * Enter runs the input once `isComplete` says it is whole and adds a line
 * while it is not (an open bracket, an open string); Shift+Enter always adds
 * a line. Up and Down walk the history from the first and last line, and the
 * history can be kept under `storageKey`. Output streams in as it arrives,
 * in its kind's colour, with ANSI colour codes drawn; Stop or Ctrl+C aborts
 * the run through its `AbortSignal`, Ctrl+L clears, and the whole transcript
 * copies as text. The transcript is a log, so a screen reader hears new
 * output politely. `input` swaps the textarea for an editor, `handle` gives
 * the app `run`, `print`, `clear`, `stop` and `focus`.
 */
export function Repl(props: ReplProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(replStyles({ flush: props.flush === true }), props.classes);
  }
  function label(): string {
    return props["aria-label"] ?? messages().repl;
  }
  function prompt(): string {
    return props.prompt ?? ">";
  }
  function continuation(): string {
    return props.continuationPrompt ?? ".".repeat(Math.max(prompt().length, 1));
  }
  const banner = children(() => props.banner);
  const empty = children(() => props.empty);
  const fieldId = createUniqueId();
  const transcript = makeRef<HTMLDivElement>();
  const field = makeRef<HTMLTextAreaElement>();

  const start = untrack(() => [...(props.history ?? [])]);
  const key = untrack(() => props.storageKey);
  const [history, setHistory] =
    key === undefined
      ? createSignal<readonly string[]>(start, { ownedWrite: true })
      : persisted<readonly string[]>(`arc-repl:${key}`, start);

  const [value, setShownValue] = createSignal("", { ownedWrite: true });
  // Read by the keys at once, before the write above is flushed.
  let current = "";
  function setValue(text: string, typed = false): void {
    current = text;
    setShownValue(text);
    const element = typed ? null : field();
    if (element !== null && element.value !== text) {
      element.value = text;
      element.setSelectionRange(text.length, text.length);
    }
  }
  const [entries, setEntries] = createSignal<readonly LiveEntry[]>([], { ownedWrite: true });
  const [running, setRunning] = createSignal(false, { ownedWrite: true });
  let controller: AbortController | undefined;
  let recall = -1;
  let draft = "";
  let made = 0;

  function snapshot(): ReplEntry[] {
    return untrack(entries)
      .filter((one) => one.input !== undefined)
      .map((one) => ({
        id: one.id,
        input: one.input as string,
        outputs: one.outputs[0](),
        status: one.status[0](),
      }));
  }
  function told(): void {
    props.onEntriesChange?.(snapshot());
  }

  function newEntry(input: string | undefined, status: ReplEntryStatus): LiveEntry {
    made += 1;
    return {
      id: `entry-${String(made)}`,
      input,
      outputs: createSignal<readonly ReplOutput[]>([], { ownedWrite: true }),
      written: [],
      status: createSignal<ReplEntryStatus>(status, { ownedWrite: true }),
      durationMs: createSignal<number | undefined>(undefined, { ownedWrite: true }),
    };
  }

  function append(entry: LiveEntry, output: ReplOutput): void {
    const now = entry.written;
    const last = now.at(-1);
    const streamed = output.kind === "stdout" || output.kind === "stderr";
    entry.written =
      streamed && last !== undefined && last.kind === output.kind
        ? [...now.slice(0, -1), { kind: last.kind, text: last.text + output.text }]
        : [...now, output];
    entry.outputs[1](entry.written);
  }

  function remember(text: string): void {
    const limit = untrack(() => props.historyLimit) ?? 200;
    const past = untrack(history).filter((one) => one !== text);
    setHistory([...past, text].slice(-limit));
  }

  async function settleReply(
    entry: LiveEntry,
    reply: ReplReply,
    signal: AbortSignal,
  ): Promise<void> {
    const resolved = await reply;
    if (isAsyncIterable(resolved)) {
      for await (const output of resolved) {
        if (signal.aborted) break;
        append(entry, output);
        told();
      }
    } else if (isOutput(resolved)) append(entry, resolved);
    else if (isIterable(resolved)) for (const output of resolved) append(entry, output);
  }

  async function execute(text: string): Promise<void> {
    const entry = newEntry(text, "running");
    setEntries([...untrack(entries), entry]);
    remember(text);
    recall = -1;
    draft = "";
    const own = new AbortController();
    controller = own;
    setRunning(true);
    const startedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
    told();
    try {
      await settleReply(entry, dispatch(text, own.signal), own.signal);
      entry.status[1](own.signal.aborted ? "stopped" : "done");
    } catch (error) {
      if (own.signal.aborted) entry.status[1]("stopped");
      else {
        append(entry, {
          kind: "error",
          text: error instanceof Error ? error.message : String(error),
        });
        entry.status[1]("failed");
      }
    } finally {
      const endedAt = typeof performance !== "undefined" ? performance.now() : Date.now();
      entry.durationMs[1](Math.max(0, endedAt - startedAt));
      if (controller === own) controller = undefined;
      setRunning(false);
      told();
    }
  }

  const help: ReplCommand = {
    name: ":help",
    usage: ":help [command]",
    get summary() {
      return messages().replHelpSummary;
    },
    args: (prefix) => commandSuggestions(prefix.startsWith(":") ? prefix : `:${prefix}`),
    run: (args) => ({ kind: "info", text: helpText(args) }),
  };
  const clearAll: ReplCommand = {
    name: ":clear",
    get summary() {
      return messages().replClearSummary;
    },
    run: () => {
      queueMicrotask(clear);
    },
  };

  function commands(): readonly ReplCommand[] | undefined {
    const own = props.commands;
    return own === undefined ? undefined : [help, clearAll, ...own];
  }
  function commandNamed(name: string): ReplCommand | undefined {
    const wanted = name.startsWith(":") ? name : `:${name}`;
    return untrack(commands)?.find((one) => one.name === wanted);
  }
  function takesArgs(command: ReplCommand): boolean {
    return command.args !== undefined || (command.usage ?? command.name).trim() !== command.name;
  }
  function commandSuggestions(prefix: string): ReplSuggestion[] {
    return (untrack(commands) ?? [])
      .filter((one) => one.name.startsWith(prefix.startsWith(":") ? ":" : ""))
      .map((one) => ({
        label: one.name,
        insert: takesArgs(one) ? `${one.name} ` : one.name,
        kind: "command" as const,
        detail: one.summary,
        doc: [one.usage ?? one.name, one.summary, one.doc].filter(Boolean).join("\n\n"),
      }));
  }
  function helpText(args: string): string {
    const words = untrack(messages);
    const named = args.trim();
    if (named !== "") {
      const command = commandNamed(named);
      if (command === undefined) return words.replUnknownCommand(named);
      return [
        ansiStyle.bold(command.usage ?? command.name),
        command.summary,
        ...(command.doc === undefined ? [] : ["", command.doc]),
      ].join("\n");
    }
    const all = untrack(commands) ?? [];
    const width = Math.max(...all.map((one) => (one.usage ?? one.name).length));
    return [
      ansiStyle.bold(words.replCommands),
      ...all.map(
        (one) => `  ${ansiStyle.cyan((one.usage ?? one.name).padEnd(width))}  ${one.summary}`,
      ),
    ].join("\n");
  }
  function dispatch(text: string, signal: AbortSignal): ReplReply {
    if (!isCommand(text)) return props.onSubmit(text, signal);
    const trimmed = text.trim();
    const name = trimmed.split(/\s+/, 1)[0] ?? "";
    const command = commandNamed(name);
    if (command === undefined) {
      return { kind: "error", text: untrack(messages).replUnknownCommand(name) };
    }
    return command.run(trimmed.slice(name.length).trim(), signal);
  }

  function commandCompletion(
    text: string,
    caret: number,
  ): ReplCompletion | Promise<ReplCompletion> | undefined {
    if (untrack(commands) === undefined) return undefined;
    const before = text.slice(0, caret);
    if (before.includes("\n")) return undefined;
    const typing = /^(\s*)(:[\w-]*)$/.exec(before);
    if (typing !== null) {
      return { from: (typing[1] ?? "").length, items: commandSuggestions(":") };
    }
    const argument = /^\s*(:[\w-]+)\s+(.*)$/.exec(before);
    if (argument === null) return undefined;
    const command = commandNamed(argument[1] ?? "");
    const words = (argument[2] ?? "").split(/\s+/);
    const prefix = words.pop() ?? "";
    const previous = words.filter((word) => word !== "");
    const from = caret - prefix.length;
    if (command?.args === undefined) return { from, items: [] };
    const items = command.args(prefix, { index: previous.length, previous });
    return items instanceof Promise
      ? items.then((found) => ({ from, items: found }))
      : { from, items };
  }

  const completing = untrack(() => props.complete !== undefined || props.commands !== undefined);
  const [signature, setSignature] = createSignal<ReplSignature | undefined>(undefined, {
    ownedWrite: true,
  });
  const [caretAt, setCaretAt] = createSignal(0, { ownedWrite: true });
  const [focused, setFocused] = createSignal(false, { ownedWrite: true });

  function completionAt(
    text: string,
    caret: number,
    explicit: boolean,
  ): ReplCompletion | undefined | Promise<ReplCompletion | undefined> {
    return commandCompletion(text, caret) ?? untrack(() => props.complete)?.(text, caret, explicit);
  }

  const typeahead = triggerTypeahead<ReplSuggestion>({
    suggest: (text, caret, explicit) => {
      setCaretAt(caret);
      function shape(
        answer: ReplCompletion | undefined,
      ): TriggerSuggestions<ReplSuggestion> | null {
        setSignature(answer?.signature);
        if (answer === undefined) return null;
        const query = text.slice(answer.from, caret);
        // A name after `.` or `:` is a member or a command's: offer them as
        // the separator is typed, as an editor's trigger characters do.
        const member = /[.:]$/.test(text.slice(0, answer.from));
        if (!explicit && !member && query.trim() === "") return { from: answer.from, options: [] };
        return { from: answer.from, options: rankSuggestions(answer.items, query) };
      }
      const answer = completionAt(text, caret, explicit);
      return answer instanceof Promise ? answer.then(shape) : shape(answer);
    },
    insert: (item) => item.insert ?? item.label,
    onChange: (next) => {
      recall = -1;
      setValue(next, true);
      const element = field();
      const caret = element?.selectionStart ?? next.length;
      if (/[\s.:/]$/.test(next.slice(0, caret))) queueMicrotask(() => typeahead.open());
    },
    isDisabled: () => isDisabled() || running(),
  });

  /**
   * The highlighted suggestion is what is already typed: Enter runs rather than
   * inserts it, as a terminal's suggestions do. The space a command's insert
   * adds for its arguments does not count, so `:ledger` runs as typed.
   */
  function typedAlready(): boolean {
    const match = typeahead.match();
    const item = typeahead.options()[typeahead.active()];
    return (
      match !== null && item !== undefined && (item.insert ?? item.label).trimEnd() === match.query
    );
  }
  function wordBefore(element: HTMLTextAreaElement): boolean {
    const caret = element.selectionStart;
    return caret === element.selectionEnd && /\S$/.test(element.value.slice(0, caret));
  }
  function retype(element: HTMLTextAreaElement, written: string, caret: number): void {
    element.value = written;
    element.setSelectionRange(caret, caret);
    element.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
  function closePair(event: KeyboardEvent, element: HTMLTextAreaElement): boolean {
    const pairs = untrack(() => props.closePairs);
    if (pairs === undefined || event.ctrlKey || event.metaKey || event.altKey) return false;
    const at = element.selectionStart;
    if (at !== element.selectionEnd) return false;
    const text = element.value;
    const next = text[at] ?? "";
    if (next !== "" && next === event.key && Object.values(pairs).includes(next)) {
      event.preventDefault();
      element.setSelectionRange(at + 1, at + 1);
      return true;
    }
    const closer = pairs[event.key];
    if (closer !== undefined && (next === "" || /[\s)\]}]/.test(next))) {
      event.preventDefault();
      retype(element, text.slice(0, at) + event.key + closer + text.slice(at), at + 1);
      return true;
    }
    if (event.key === "Backspace" && at > 0 && next !== "" && pairs[text[at - 1] ?? ""] === next) {
      event.preventDefault();
      retype(element, text.slice(0, at - 1) + text.slice(at + 1), at - 1);
      return true;
    }
    return false;
  }
  function onFieldKeyDown(event: KeyboardEvent): void {
    const element = event.currentTarget as HTMLTextAreaElement;
    if (closePair(event, element)) return;
    if (completing) {
      const bare = !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey;
      if (typeahead.isOpen() && event.key === "Enter" && bare && typedAlready()) {
        typeahead.close();
      } else if (!typeahead.isOpen() && event.key === "Tab" && bare && wordBefore(element)) {
        event.preventDefault();
        typeahead.open();
        return;
      } else {
        typeaheadHandler("onKeyDown")(event);
        if (event.defaultPrevented) return;
      }
    }
    keyDown(event, caretOf(element));
  }
  function ariaOf(given: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(given).filter(([name]) => name === "role" || name.startsWith("aria-")),
    );
  }
  function typeaheadHandler(
    name: "onInput" | "onKeyDown" | "onKeyUp" | "onClick",
  ): (event: Event) => void {
    return (event) => {
      if (completing) (typeahead.inputProps[name] as (event: Event) => void)(event);
    };
  }
  const suggestStyles = replSuggestStyles();

  function isLoading(): boolean {
    return props.loading === true || props.isLoading === true;
  }
  function isDisabled(): boolean {
    return props.isDisabled === true || isLoading();
  }
  function canRun(): boolean {
    return !untrack(running) && !untrack(isDisabled);
  }
  function isCommand(text: string): boolean {
    return untrack(() => props.commands) !== undefined && text.trimStart().startsWith(":");
  }
  function complete(text: string): boolean {
    if (isCommand(text) && !text.trim().includes("\n")) return true;
    return (untrack(() => props.isComplete) ?? bracketsBalanced)(text);
  }
  function submit(): void {
    const text = current;
    if (text.trim() === "" || !canRun() || !complete(text)) return;
    typeahead.close();
    setSignature(undefined);
    setValue("");
    void execute(text);
  }
  function stop(): void {
    controller?.abort();
  }
  function clear(): void {
    setEntries([]);
    told();
  }
  function walk(older: boolean): boolean {
    const past = untrack(history);
    if (past.length === 0) return false;
    if (recall === -1) {
      if (!older) return false;
      draft = current;
      recall = past.length - 1;
    } else if (older) {
      if (recall === 0) return true;
      recall -= 1;
    } else if (recall === past.length - 1) {
      recall = -1;
      setValue(draft);
      return true;
    } else recall += 1;
    setValue(past[recall] ?? "");
    return true;
  }

  function keyDown(event: KeyboardEvent, caret: ReplCaret): boolean {
    if (event.key === "Enter" && !event.shiftKey && !event.altKey) {
      const text = current;
      if (!complete(text) && !event.ctrlKey && !event.metaKey) return false;
      event.preventDefault();
      submit();
      return true;
    }
    if (event.ctrlKey && !event.metaKey && (event.key === "c" || event.key === "C")) {
      if (!untrack(running)) return false;
      event.preventDefault();
      stop();
      return true;
    }
    if (event.ctrlKey && (event.key === "l" || event.key === "L")) {
      event.preventDefault();
      clear();
      return true;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return false;
    if (event.key === "ArrowUp" && caret.onFirstLine) {
      if (!walk(true)) return false;
      event.preventDefault();
      return true;
    }
    if (event.key === "ArrowDown" && caret.onLastLine) {
      if (!walk(false)) return false;
      event.preventDefault();
      return true;
    }
    return false;
  }

  function caretOf(element: HTMLTextAreaElement): ReplCaret {
    const text = element.value;
    const startAt = element.selectionStart;
    const endAt = element.selectionEnd;
    return {
      onFirstLine: startAt === endAt && !text.slice(0, startAt).includes("\n"),
      onLastLine: startAt === endAt && !text.slice(endAt).includes("\n"),
    };
  }

  const fieldApi: ReplInputField = {
    value,
    setValue: (text) => setValue(text),
    submit,
    keyDown,
    get label() {
      return messages().replInput;
    },
    id: fieldId,
    running,
  };

  props.handle?.({
    run(text) {
      if (canRun()) void execute(text);
    },
    setInput(text) {
      recall = -1;
      setValue(text);
      (field() ?? document.getElementById(fieldId))?.focus();
    },
    print(...outputs) {
      const entry = newEntry(undefined, "done");
      for (const output of outputs) append(entry, output);
      setEntries([...untrack(entries), entry]);
    },
    plainText: plain,
    clear,
    stop,
    focus() {
      (field() ?? document.getElementById(fieldId))?.focus();
    },
  });

  onCleanup(() => controller?.abort());

  if (!isServer) {
    createEffect(
      () => {
        entries()
          .flatMap((one) => one.outputs[0]().map((output) => output.text.length))
          .join();
        running();
        return transcript();
      },
      (element) => {
        if (element !== null) element.scrollTop = element.scrollHeight;
      },
    );
  }

  function lines(text: string): string[] {
    return props.language === undefined
      ? text.split("\n")
      : lightHighlightLines(text, props.language);
  }
  function rows(): number {
    return Math.min(Math.max(value().split("\n").length, 1), 12);
  }
  function plain(): string {
    const out: string[] = [];
    for (const entry of entries()) {
      if (entry.input !== undefined) {
        entry.input.split("\n").forEach((line, index) => {
          out.push(`${index === 0 ? prompt() : continuation()} ${line}`);
        });
      }
      for (const output of entry.outputs[0]()) out.push(stripAnsi(output.text).replace(/\n$/, ""));
    }
    return out.join("\n");
  }

  return (
    <div
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="repl"
      data-fill={props.fill === true ? "" : undefined}
      data-loading={isLoading() ? "" : undefined}
      aria-busy={isLoading() ? "true" : undefined}
      style={props.height === undefined ? undefined : { "--repl-height": cssLength(props.height) }}
    >
      <Show when={props.toolbar !== false}>
        <div class={cls().toolbar} data-slot="repl-toolbar">
          <span class={cls().title} data-slot="repl-title" aria-hidden="true">
            {props.title === false ? "" : label()}
          </span>
          {props.actions}
          <Show
            when={running()}
            fallback={
              <IconButton
                label={messages().replRun}
                size="xs"
                isDisabled={isDisabled() || value().trim() === ""}
                onPress={submit}
              >
                <Play />
              </IconButton>
            }
          >
            <IconButton label={messages().replStop} size="xs" onPress={stop}>
              <Square />
            </IconButton>
          </Show>
          <IconButton
            label={messages().replClear}
            size="xs"
            isDisabled={entries().length === 0}
            onPress={clear}
          >
            <Eraser />
          </IconButton>
          <CopyButton
            value={plain()}
            label={messages().replCopy}
            size="icon-xs"
            variant="ghost"
            disabled={entries().length === 0}
          />
        </div>
      </Show>
      <Given part={props.context}>
        {(context) => (
          <div class={cls().context} data-slot="repl-context">
            {context()}
          </div>
        )}
      </Given>
      <div
        ref={transcript.set}
        class={cls().transcript}
        data-slot="repl-transcript"
        role="log"
        aria-label={label()}
        tabIndex={0}
        onClick={(event: MouseEvent) => {
          if (event.target === event.currentTarget && window.getSelection()?.toString() === "") {
            (field() ?? document.getElementById(fieldId))?.focus();
          }
        }}
      >
        <Show when={!banner.isEmpty()}>
          <div
            class={arc(cls().output, cls().info, codePad)}
            data-slot="repl-banner"
            data-kind="info"
          >
            {banner()}
          </div>
        </Show>
        <Show when={entries().length === 0 && banner.isEmpty()}>
          <Show
            when={!empty.isEmpty()}
            fallback={
              <div class={cls().empty} data-slot="repl-empty">
                <Show when={isLoading()}>
                  <Spinner />
                </Show>
                <span>{props.placeholder ?? messages().replEmpty}</span>
              </div>
            }
          >
            {empty()}
          </Show>
        </Show>
        <Show when={entries().length === 0 && (props.starters?.length ?? 0) > 0}>
          <div
            class={cls().starters}
            role="group"
            aria-label={messages().replStarters}
            data-slot="repl-starters"
          >
            <For each={props.starters ?? []}>
              {(starter: string) => (
                <button
                  type="button"
                  class={cls().starter}
                  data-slot="repl-starter"
                  disabled={isDisabled()}
                  onClick={() => {
                    if (canRun()) void execute(starter);
                  }}
                >
                  {starter}
                </button>
              )}
            </For>
          </div>
        </Show>
        <For each={entries()}>
          {(entry: LiveEntry) => (
            <div
              class={cls().entry}
              data-slot="repl-entry"
              dir="ltr"
              data-status={entry.status[0]()}
              aria-busy={entry.status[0]() === "running" ? "true" : undefined}
            >
              <Show when={entry.input !== undefined}>
                <div class={cls().echo} data-slot="repl-echo">
                  <span class={cls().prompt} aria-hidden="true">
                    {prompt()}
                  </span>
                  <span class={srOnly}>{messages().replEcho}</span>
                  <code class={cls().code} data-slot="repl-code">
                    <For each={lines(entry.input ?? "")}>
                      {(line: string, index: () => number) => (
                        <>
                          <Show when={index() > 0}>{"\n"}</Show>
                          <Show when={props.language !== undefined} fallback={line}>
                            <span innerHTML={line} />
                          </Show>
                        </>
                      )}
                    </For>
                  </code>
                  <div class={cls().entryMeta}>
                    <Show
                      when={props.showDuration !== false && entry.durationMs[0]() !== undefined}
                    >
                      <span class={cls().entryDuration}>
                        {formatDuration(entry.durationMs[0]() ?? 0)}
                      </span>
                    </Show>
                    <div class={cls().entryActions} data-slot="repl-entry-actions">
                      <IconButton
                        label="Re-run expression"
                        size="xs"
                        variant="ghost"
                        isDisabled={running() || isDisabled()}
                        onPress={() => {
                          if (entry.input !== undefined && canRun()) void execute(entry.input);
                        }}
                      >
                        <RotateCw />
                      </IconButton>
                    </div>
                  </div>
                </div>
              </Show>
              <For each={entry.outputs[0]()}>
                {(output: ReplOutput) => (
                  <div
                    class={arc(cls().output, output.kind === "info" ? cls().info : undefined)}
                    data-slot="repl-output"
                    data-kind={output.kind}
                  >
                    <Show when={output.kind !== "stdout" && output.kind !== "result"}>
                      <span class={srOnly}>{`${kindName(output.kind, messages())}: `}</span>
                    </Show>
                    <AnsiText text={output.text.replace(/\n$/, "")} />
                  </div>
                )}
              </For>
              <Show when={entry.status[0]() === "running"}>
                <div class={cls().status} data-slot="repl-running">
                  <Spinner />
                  {messages().replRunning}
                </div>
              </Show>
              <Show when={entry.status[0]() === "stopped"}>
                <div class={cls().status} data-slot="repl-stopped">
                  {messages().replStopped}
                </div>
              </Show>
            </div>
          )}
        </For>
      </div>
      <div
        class={cls().form}
        data-slot="repl-form"
        data-disabled={isDisabled() ? "" : undefined}
        dir="ltr"
      >
        <label class={cls().prompt} for={fieldId} data-slot="repl-prompt">
          <span aria-hidden="true">{prompt()}</span>
          <span class={srOnly}>{messages().replInput}</span>
        </label>
        <Show
          when={props.input === undefined}
          fallback={<div class={arc(layout.grow, layout.minZero)}>{props.input?.(fieldApi)}</div>}
        >
          <textarea
            ref={field.set}
            id={fieldId}
            class={cls().input}
            data-slot="repl-input"
            rows={rows()}
            dir="ltr"
            spellcheck={false}
            autocomplete="off"
            autocapitalize="off"
            placeholder={
              props.inputPlaceholder ?? (isDisabled() ? "" : "Type an expression and press Enter")
            }
            aria-keyshortcuts={
              completing
                ? "Enter Shift+Enter ArrowUp ArrowDown Tab Control+Space Control+C Control+L"
                : "Enter Shift+Enter ArrowUp ArrowDown Control+C Control+L"
            }
            {...(completing ? ariaOf(typeahead.inputProps) : {})}
            disabled={isDisabled()}
            value={untrack(value)}
            onInput={(event: InputEvent) => {
              recall = -1;
              setValue((event.currentTarget as HTMLTextAreaElement).value, true);
              typeaheadHandler("onInput")(event);
            }}
            onKeyDown={onFieldKeyDown}
            onKeyUp={typeaheadHandler("onKeyUp")}
            onClick={typeaheadHandler("onClick")}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              setFocused(false);
              typeahead.close();
            }}
          />
          <Show when={completing}>
            <ReplSuggestList
              typeahead={typeahead}
              field={field}
              label={messages().replSuggestions}
              classes={suggestStyles}
            />
            <ReplSignatureHint
              signature={() =>
                focused() && !typeahead.isOpen() && !running() ? signature() : undefined
              }
              field={field}
              caret={caretAt}
              classes={suggestStyles}
            />
          </Show>
        </Show>
        <Show when={isLoading() && (entries().length > 0 || !banner.isEmpty() || !empty.isEmpty())}>
          <Spinner class={fg.muted} />
        </Show>
        <Show when={props.toolbar === false}>
          <div class={cls().formEnd}>
            <Show when={props.inputHint !== undefined && value().trim() === "" && !isDisabled()}>
              <span class={cls().formHint} aria-hidden="true">
                {props.inputHint}
              </span>
            </Show>
            <Show
              when={running()}
              fallback={
                <IconButton
                  label={messages().replRun}
                  size="xs"
                  variant="ghost"
                  isDisabled={isDisabled() || value().trim() === ""}
                  onPress={submit}
                >
                  <Play />
                </IconButton>
              }
            >
              <IconButton label={messages().replStop} size="xs" variant="ghost" onPress={stop}>
                <Square />
              </IconButton>
            </Show>
          </div>
        </Show>
      </div>
    </div>
  );
}
