/**
 * Suggestions a text field offers as it is typed in: the names after `{{`,
 * the people after `@`, a language's words at the caret.
 *
 * The field is a combo box whose text is free. `suggest` says, for the text
 * and the caret, where the text a choice replaces starts and what to offer,
 * now or once it has asked something slower; a choice replaces that text.
 * Focus stays in the field: the highlighted option is named with
 * `aria-activedescendant`, Up and Down move it, Enter and Tab choose it,
 * Escape closes the list until the next keystroke, and Ctrl+Space asks
 * again where typing offered nothing. A pointer press on an option keeps
 * focus where it is.
 */

import { type Accessor, createSignal, untrack } from "@barqjs/core";

import { type DOMProps, id } from "./utils.ts";

/** Where the query typed after a trigger sits in the text. */
export interface TriggerMatch {
  /** What was typed after the trigger. */
  query: string;
  /** Where the query starts, right after the trigger. */
  from: number;
  /** The caret. */
  to: number;
}

/** What a choice writes: the new text and where the caret goes. */
export interface TriggerInsert {
  value: string;
  caret: number;
}

/** What `suggest` offers: the options, and where the text they replace starts. */
export interface TriggerSuggestions<T> {
  from: number;
  options: readonly T[];
}

export type TriggerSuggest<T> = (
  text: string,
  caret: number,
  explicit: boolean,
) => TriggerSuggestions<T> | null | Promise<TriggerSuggestions<T> | null>;

export interface TriggerTypeaheadOptions<T> {
  /**
   * What to offer for the text and the caret, or `null` for nothing.
   * `explicit` is true when Ctrl+Space or `open()` asked rather than typing.
   * A promise is answered only if the text and caret have not moved since.
   * `triggerPattern` builds one from a pattern before the caret.
   */
  suggest: TriggerSuggest<T>;
  /** The text a chosen option puts in place of the query, given what follows the caret. */
  insert: (option: T, match: TriggerMatch, after: string) => string;
  /** The field's text after a choice changed it, as typing reports it. */
  onChange: (value: string) => void;
  isDisabled?: Accessor<boolean>;
}

export interface TriggerTypeahead<T> {
  isOpen: Accessor<boolean>;
  /** What is offered now. */
  options: Accessor<readonly T[]>;
  /** The highlighted option's index. */
  active: Accessor<number>;
  match: Accessor<TriggerMatch | null>;
  listId: Accessor<string>;
  optionId: (index: number) => string;
  /** For the `<input>` or `<textarea>`. */
  inputProps: DOMProps;
  /** For the element that holds the options. */
  listProps: DOMProps;
  /** For each option. */
  optionProps: (index: number) => DOMProps;
  choose: (index: number) => void;
  close: () => void;
  /** Asks `suggest` for the field's text and caret as Ctrl+Space does. */
  open: () => void;
}

type TextField = HTMLInputElement | HTMLTextAreaElement;

/** Where `pattern` matches the text of `field` before its caret, if it does. */
export function triggerMatch(text: string, caret: number, pattern: RegExp): TriggerMatch | null {
  const found = pattern.exec(text.slice(0, caret));
  if (found === null) return null;
  const query = found[1] ?? "";
  return { query, from: found.index + found[0].length - query.length, to: caret };
}

/** `written` in place of the query, and the caret after it. */
export function applyTrigger(text: string, match: TriggerMatch, written: string): TriggerInsert {
  return {
    value: text.slice(0, match.from) + written + text.slice(match.to),
    caret: match.from + written.length,
  };
}

/**
 * A `suggest` for a trigger typed before the caret: `pattern` must match the
 * text up to the caret, its first group is the query, and `options` says
 * what to offer for it.
 *
 * ```ts
 * triggerPattern(/\{\{(\w*)$/, (query) => names.filter((name) => name.startsWith(query)))
 * ```
 */
export function triggerPattern<T>(
  pattern: RegExp,
  options: (query: string) => readonly T[],
): TriggerSuggest<T> {
  return (text, caret) => {
    const found = triggerMatch(text, caret, pattern);
    return found === null ? null : { from: found.from, options: options(found.query) };
  };
}

export function triggerTypeahead<T>(options: TriggerTypeaheadOptions<T>): TriggerTypeahead<T> {
  const listId = id();
  const [match, setMatch] = createSignal<TriggerMatch | null>(null);
  const [offered, setOffered] = createSignal<readonly T[]>([]);
  const [active, setActive] = createSignal(0);
  let field: TextField | null = null;
  let asked = 0;

  function isOpen(): boolean {
    return match() !== null && offered().length > 0;
  }

  function optionId(index: number): string {
    return `${listId()}-option-${String(index)}`;
  }

  function show(answer: TriggerSuggestions<T> | null, caret: number, text: string): void {
    if (answer === null || answer.from > caret) {
      close();
      return;
    }
    setMatch({ query: text.slice(answer.from, caret), from: answer.from, to: caret });
    setOffered(answer.options);
    setActive(0);
  }

  function look(target: TextField, explicit: boolean): void {
    field = target;
    asked += 1;
    if (options.isDisabled?.() === true) {
      close();
      return;
    }
    const text = target.value;
    const caret = target.selectionStart ?? 0;
    const answer = options.suggest(text, caret, explicit);
    if (!(answer instanceof Promise)) {
      show(answer, caret, text);
      return;
    }
    const mine = asked;
    void answer.then(
      (given) => {
        if (mine !== asked || field === null) return;
        if (field.value !== text || (field.selectionStart ?? 0) !== caret) return;
        show(given, caret, text);
      },
      () => {
        if (mine === asked) close();
      },
    );
  }

  function close(): void {
    asked += 1;
    setMatch(null);
    setOffered([]);
  }

  function open(): void {
    if (field !== null) look(field, true);
  }

  function choose(index: number): void {
    const at = untrack(match);
    const option = untrack(offered)[index];
    if (at === null || option === undefined || field === null) return;
    const written = options.insert(option, at, field.value.slice(at.to));
    const next = applyTrigger(field.value, at, written);
    field.value = next.value;
    field.setSelectionRange(next.caret, next.caret);
    close();
    options.onChange(next.value);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === " " && event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      look(event.currentTarget as TextField, true);
      return;
    }
    if (!untrack(isOpen)) return;
    const count = untrack(offered).length;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((untrack(active) + 1) % count);
        return;
      case "ArrowUp":
        event.preventDefault();
        setActive((untrack(active) - 1 + count) % count);
        return;
      case "Enter":
      case "Tab":
        event.preventDefault();
        choose(untrack(active));
        return;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        close();
        return;
    }
  }

  function fromEvent(event: Event): void {
    const target = event.currentTarget as TextField | null;
    if (target !== null) look(target, false);
  }

  const inputProps: DOMProps = {
    role: "combobox",
    "aria-autocomplete": "list",
    "aria-expanded": () => (isOpen() ? "true" : "false"),
    "aria-controls": () => (isOpen() ? listId() : undefined),
    "aria-activedescendant": () => (isOpen() ? optionId(active()) : undefined),
    onInput: fromEvent,
    onKeyDown,
    onKeyUp: (event: KeyboardEvent) => {
      if (
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        fromEvent(event);
      }
    },
    onClick: fromEvent,
    onBlur: close,
  };

  const listProps: DOMProps = {
    id: listId,
    role: "listbox",
  };

  function optionProps(index: number): DOMProps {
    return {
      id: optionId(index),
      role: "option",
      "aria-selected": () => (active() === index ? "true" : "false"),
      onPointerDown: (event: PointerEvent) => event.preventDefault(),
      onClick: () => choose(index),
      onPointerMove: () => setActive(index),
    };
  }

  return {
    isOpen,
    options: offered,
    active,
    match,
    listId,
    optionId,
    inputProps,
    listProps,
    optionProps,
    choose,
    close,
    open,
  };
}
