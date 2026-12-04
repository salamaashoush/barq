import { createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { arcLayer as arc, edge, fg, focus, glyph, layout, space, type } from "@barqjs/arc/style";

export const consolePromptStyles = variants({
  slots: {
    root: arc(layout.row, edge.top, glyph.sm, {
      alignItems: "flex-start",
      gap: space.x1,
      paddingInline: space.x2,
      paddingBlock: space.x1,
    }),
    glyph: arc(fg.link, layout.noShrink, { marginBlockStart: "3px" }),
    input: arc(type.mono, focus.inset, layout.grow, {
      border: "none",
      background: "transparent",
      color: "inherit",
      resize: "none",
      padding: 0,
      fontSize: "var(--text-xs)",
      lineHeight: "20px",
      minHeight: "20px",
      fieldSizing: "content",
      maxHeight: "12rem",
    }),
  },
});

export interface ConsolePromptProps {
  label: string;
  onSubmit: (expression: string) => void;
  /** Whether Enter runs the text or adds a line to it. @default it runs */
  isComplete?: (text: string) => boolean;
}

const HISTORY = 100;

/**
 * The console's prompt: Enter runs an expression once `isComplete` says it
 * is, Shift+Enter adds a line, and Up and Down walk what ran before from the
 * first and last line.
 */
export function ConsolePrompt(props: ConsolePromptProps) {
  const c = consolePromptStyles();
  const [text, setText] = createSignal("");
  const history: string[] = [];
  let place = 0;
  let draft = "";

  function submit(field: HTMLTextAreaElement): void {
    const expression = field.value.trim();
    if (expression === "") return;
    if (history.at(-1) !== expression) history.push(expression);
    if (history.length > HISTORY) history.shift();
    place = history.length;
    draft = "";
    setText("");
    field.value = "";
    props.onSubmit(expression);
  }

  function walk(step: -1 | 1, field: HTMLTextAreaElement): boolean {
    const next = place + step;
    if (next < 0 || next > history.length) return false;
    if (place === history.length) draft = field.value;
    place = next;
    const value = place === history.length ? draft : (history[place] ?? "");
    setText(value);
    field.value = value;
    field.setSelectionRange(value.length, value.length);
    return true;
  }

  function onKeyDown(event: KeyboardEvent): void {
    const field = event.currentTarget as HTMLTextAreaElement;
    const before = field.value.slice(0, field.selectionStart);
    const after = field.value.slice(field.selectionEnd);
    if (event.key === "Enter" && !event.shiftKey) {
      if (props.isComplete !== undefined && !props.isComplete(field.value)) return;
      event.preventDefault();
      submit(field);
    } else if (event.key === "ArrowUp" && !before.includes("\n")) {
      if (walk(-1, field)) event.preventDefault();
    } else if (event.key === "ArrowDown" && !after.includes("\n")) {
      if (walk(1, field)) event.preventDefault();
    }
  }

  return (
    <div class={c.root} data-slot="console-prompt">
      <ChevronRight class={c.glyph} aria-hidden="true" />
      <textarea
        class={c.input}
        data-slot="console-prompt-input"
        aria-label={props.label}
        rows={1}
        spellcheck={false}
        autocomplete="off"
        value={text()}
        onInput={(event: Event) => setText((event.currentTarget as HTMLTextAreaElement).value)}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
