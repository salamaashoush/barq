import { For, Show, createEffect, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { commandScore } from "@barqjs/aria/command";
import { caretRect } from "@barqjs/aria/dom";
import { overlayPosition, portalContainer, usePortalTarget } from "@barqjs/aria/overlays";
import type { TriggerTypeahead } from "@barqjs/aria/trigger-typeahead";
import { Box } from "@barqjs/lucide/icons/box";
import { Braces } from "@barqjs/lucide/icons/braces";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { File } from "@barqjs/lucide/icons/file";
import { Hash } from "@barqjs/lucide/icons/hash";
import { Package } from "@barqjs/lucide/icons/package";
import { Pi } from "@barqjs/lucide/icons/pi";
import { SquareCode } from "@barqjs/lucide/icons/square-code";
import { SquareFunction } from "@barqjs/lucide/icons/square-function";
import { Type } from "@barqjs/lucide/icons/type";
import { Variable } from "@barqjs/lucide/icons/variable";
import { TextCursorInput } from "@barqjs/lucide/icons/text-cursor-input";
import { ref as makeRef } from "@barqjs/primitives/refs";
import { Portal } from "@barqjs/web";

import { HighlightMatches } from "@barqjs/arc";
import {
  arcLayer as arc,
  fg,
  gap,
  glyph,
  layout,
  plainList,
  rounded,
  space,
  surface,
  truncate,
  type,
} from "@barqjs/arc/style";

import type { ReplReply } from "./repl.tsx";

export type ReplSuggestionKind =
  | "command"
  | "keyword"
  | "function"
  | "module"
  | "variable"
  | "constant"
  | "field"
  | "type"
  | "file"
  | "value"
  | "snippet"
  | "text";

/** One thing the input could become at the caret. */
export interface ReplSuggestion {
  label: string;
  /** What replaces the word being typed. @default `label` */
  insert?: string;
  kind: ReplSuggestionKind;
  /** Beside the label, quietly: a signature, a type, a category. */
  detail?: string;
  /** Shown beside the list while it is highlighted, loaded only then when a function. */
  doc?: string | (() => string | undefined | Promise<string | undefined>);
}

/** The call the caret is inside, as an editor's parameter hints show it. */
export interface ReplSignature {
  label: string;
  /** Where the parameter being typed sits in `label`, start and end. */
  active?: readonly [number, number];
  doc?: string;
}

/** What `complete` answers: what to offer, and where the text it replaces starts. */
export interface ReplCompletion {
  from: number;
  items: readonly ReplSuggestion[];
  signature?: ReplSignature;
}

/**
 * Suggestions for the input at the caret. `explicit` is true when the reader
 * asked (Tab, Ctrl+Space) rather than typed; typing a word offers what
 * matches it, so a provider can answer the same either way.
 */
export type ReplComplete = (
  text: string,
  caret: number,
  explicit: boolean,
) => ReplCompletion | undefined | Promise<ReplCompletion | undefined>;

/** Which of a command's arguments the caret is in. */
export interface ReplArgument {
  /** From 0: in `:codegen rust co`, `co` is argument 1. */
  index: number;
  /** The arguments written before it: `["rust"]`. */
  previous: readonly string[];
}

/** A `:command` the REPL runs itself rather than handing to `onSubmit`. */
export interface ReplCommand {
  /** With its colon: `":describe"`. */
  name: string;
  /** How it is written with its arguments: `":describe <module>"`. */
  usage?: string;
  /** One line, in `:help` and beside it in the suggestions. */
  summary: string;
  /** What `:help <name>` adds after the usage. */
  doc?: string;
  /** Suggestions for the argument being typed, from what is typed of it. */
  args?: (
    prefix: string,
    argument: ReplArgument,
  ) => readonly ReplSuggestion[] | Promise<readonly ReplSuggestion[]>;
  /** Runs it with what was written after its name, trimmed. */
  run: (args: string, signal: AbortSignal) => ReplReply;
}

const MAX_SHOWN = 60;

/**
 * `items` that match `query`, best first: letters in a row and at the start
 * of words count most (aria's `commandScore`), and an empty query keeps the
 * provider's order.
 */
export function rankSuggestions(items: readonly ReplSuggestion[], query: string): ReplSuggestion[] {
  if (query === "") return items.slice(0, MAX_SHOWN);
  return items
    .map((item, at) => ({ item, at, score: commandScore(item.label, query) }))
    .filter((one) => one.score > 0)
    .toSorted((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, MAX_SHOWN)
    .map((one) => one.item);
}

const KIND_ICONS: Readonly<Record<ReplSuggestionKind, typeof Box>> = {
  command: ChevronRight,
  keyword: Hash,
  function: SquareFunction,
  module: Package,
  variable: Variable,
  constant: Pi,
  field: Box,
  type: Type,
  file: File,
  value: Braces,
  snippet: SquareCode,
  text: TextCursorInput,
};

export const replSuggestStyles = variants({
  slots: {
    root: arc(layout.row, type.xs, {
      alignItems: "flex-start",
      gap: "2px",
      maxInlineSize: "min(44rem, calc(100vw - 1.5rem))",
    }),
    list: arc(plainList, surface.elevated, rounded.md, layout.column, layout.scrollBlock, {
      inlineSize: "22rem",
      maxBlockSize: "min(16.5rem, var(--available-height, 16.5rem))",
      padding: "2px",
    }),
    option: arc(layout.row, gap[1.5], rounded.sm, type.mono, {
      alignItems: "center",
      blockSize: "1.375rem",
      paddingInline: space.x1_5,
      cursor: "pointer",
      "&[aria-selected=true]": {
        backgroundColor: "color-mix(in oklab, var(--primary) 16%, transparent)",
        boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--primary) 40%, transparent)",
      },
      "& mark": { color: "var(--primary)", backgroundColor: "transparent" },
    }),
    kind: arc(layout.inlineCentre, layout.noShrink, glyph.sm, {
      color: "var(--code-function, var(--foreground))",
      "&[data-kind=keyword], &[data-kind=command]": { color: "var(--code-keyword)" },
      "&[data-kind=module], &[data-kind=type]": { color: "var(--code-type)" },
      "&[data-kind=variable], &[data-kind=field]": { color: "var(--code-variable, var(--info))" },
      "&[data-kind=constant], &[data-kind=value]": { color: "var(--code-number)" },
      "&[data-kind=file], &[data-kind=text], &[data-kind=snippet]": {
        color: "var(--muted-foreground)",
      },
    }),
    label: arc(layout.minZero, truncate),
    detail: arc(fg.muted, type.sans, truncate, layout.pushEnd, {
      maxInlineSize: "12rem",
      paddingInlineStart: space.x2,
    }),
    docs: arc(surface.elevated, rounded.md, fg.muted, layout.scrollBlock, type.written, {
      inlineSize: "20rem",
      maxBlockSize: "16.5rem",
      padding: `${space.x1_5} ${space.x2_5}`,
      lineHeight: "1.5",
    }),
    docsTitle: arc(type.mono, fg.default, type.strong, { display: "block" }),
    docsDetail: arc(type.mono, { display: "block", marginBlockEnd: space.x1 }),
    signature: arc(surface.elevated, rounded.md, layout.column, gap[1], type.xs, {
      maxInlineSize: "min(40rem, calc(100vw - 1.5rem))",
      padding: `${space.x1} ${space.x2}`,
      pointerEvents: "none",
      boxShadow: "0 4px 14px var(--shadow-color, rgb(0 0 0 / 0.12))",
    }),
    signatureLabel: arc(type.mono, type.written),
    signatureActive: arc(type.strong, {
      color: "var(--primary)",
      textDecorationLine: "underline",
      textUnderlineOffset: "2px",
    }),
    signatureDoc: arc(fg.muted, type.written),
  },
});

type Slots = ReturnType<typeof replSuggestStyles>;

interface Anchored {
  field: () => HTMLTextAreaElement | null;
  /** Where in the field's text to anchor: the start of the word, or the caret. */
  at: () => number | undefined;
  isOpen: () => boolean;
}

function anchoredPosition(props: Anchored, overlay: () => HTMLElement | null) {
  return overlayPosition({
    targetRef: props.field,
    targetRect: () => {
      const field = props.field();
      const at = props.at();
      return field === null || at === undefined || !props.isOpen() ? null : caretRect(field, at);
    },
    overlayRef: overlay,
    placement: "top start",
    offset: 4,
    containerPadding: 8,
    isOpen: props.isOpen,
  });
}

export interface ReplSuggestListProps {
  typeahead: TriggerTypeahead<ReplSuggestion>;
  field: () => HTMLTextAreaElement | null;
  label: string;
  classes: Slots;
}

/** The suggestions under the caret, the highlighted one's docs beside them. */
export function ReplSuggestList(props: ReplSuggestListProps) {
  const target = usePortalTarget();
  const popup = makeRef<HTMLDivElement>();
  const typeahead = props.typeahead;
  const position = anchoredPosition(
    { field: props.field, at: () => typeahead.match()?.from, isOpen: typeahead.isOpen },
    popup,
  );
  const loaded = new WeakMap<ReplSuggestion, string | undefined>();
  const [loads, refresh] = createSignal(0, { equals: false, ownedWrite: true });
  createEffect(
    () => (typeahead.isOpen() ? typeahead.optionId(typeahead.active()) : undefined),
    (id) => {
      if (id !== undefined) document.getElementById(id)?.scrollIntoView({ block: "nearest" });
    },
  );

  function active(): ReplSuggestion | undefined {
    return typeahead.options()[typeahead.active()];
  }
  function docs(): string | undefined {
    loads();
    const item = active();
    if (item === undefined || item.doc === undefined) return undefined;
    if (typeof item.doc === "string") return item.doc;
    if (loaded.has(item)) return loaded.get(item);
    loaded.set(item, undefined);
    void Promise.resolve(item.doc()).then(
      (text) => {
        loaded.set(item, text);
        refresh(0);
      },
      () => undefined,
    );
    return undefined;
  }
  function query(): string {
    return typeahead.match()?.query ?? "";
  }

  return (
    <Show when={typeahead.isOpen()}>
      <Portal mount={portalContainer(target)}>
        <div
          ref={popup.set}
          {...position.overlayProps}
          class={props.classes.root}
          data-slot="repl-suggestions"
        >
          <ul
            {...typeahead.listProps}
            aria-label={props.label}
            class={props.classes.list}
            data-slot="repl-suggestion-list"
          >
            <For each={typeahead.options()}>
              {(item: ReplSuggestion, index: () => number) => {
                const Icon = KIND_ICONS[item.kind];
                return (
                  <li
                    {...typeahead.optionProps(index())}
                    class={props.classes.option}
                    data-slot="repl-suggestion"
                  >
                    <span class={props.classes.kind} data-kind={item.kind} title={item.kind}>
                      <Icon aria-hidden="true" />
                    </span>
                    <span class={props.classes.label} data-slot="repl-suggestion-label">
                      <HighlightMatches text={item.label} query={query()} />
                    </span>
                    <Show when={item.detail !== undefined}>
                      <span class={props.classes.detail}>{item.detail}</span>
                    </Show>
                  </li>
                );
              }}
            </For>
          </ul>
          <Show when={docs()}>
            {(text: () => string) => (
              <div class={props.classes.docs} data-slot="repl-suggestion-docs">
                <span class={props.classes.docsTitle}>{active()?.label}</span>
                <Show when={active()?.detail}>
                  {(detail: () => string) => (
                    <span class={props.classes.docsDetail}>{detail()}</span>
                  )}
                </Show>
                {text()}
              </div>
            )}
          </Show>
        </div>
      </Portal>
    </Show>
  );
}

export interface ReplSignatureHintProps {
  signature: () => ReplSignature | undefined;
  field: () => HTMLTextAreaElement | null;
  caret: () => number;
  classes: Slots;
}

/** The call the caret is in, its parameter being typed marked, over the input. */
export function ReplSignatureHint(props: ReplSignatureHintProps) {
  const target = usePortalTarget();
  const hint = makeRef<HTMLDivElement>();
  function isOpen(): boolean {
    return props.signature() !== undefined;
  }
  const position = anchoredPosition({ field: props.field, at: props.caret, isOpen }, hint);
  function parts(signature: ReplSignature): readonly [string, string, string] {
    const [start, end] = signature.active ?? [0, 0];
    return [
      signature.label.slice(0, start),
      signature.label.slice(start, end),
      signature.label.slice(end),
    ];
  }
  return (
    <Show when={props.signature()}>
      {(signature: () => ReplSignature) => (
        <Portal mount={portalContainer(target)}>
          <div
            ref={hint.set}
            {...position.overlayProps}
            class={props.classes.signature}
            data-slot="repl-signature"
            role="status"
          >
            <span class={props.classes.signatureLabel}>
              {parts(signature())[0]}
              <span class={props.classes.signatureActive}>{parts(signature())[1]}</span>
              {parts(signature())[2]}
            </span>
            <Show when={signature().doc}>
              {(doc: () => string) => <span class={props.classes.signatureDoc}>{doc()}</span>}
            </Show>
          </div>
        </Portal>
      )}
    </Show>
  );
}
