import { variants } from "@barqjs/css";
import {
  Show,
  createEffect,
  createSignal,
  createUniqueId,
  getOwner,
  onCleanup,
  onSettled,
  runWithOwner,
  untrack,
} from "@barqjs/core";
import { srOnly } from "@barqjs/ui/sr-only";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
} from "@codemirror/language";
import { highlightSelectionMatches, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension, Prec } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers as lineNumberGutter,
  placeholder as placeholderText,
  rectangularSelection,
} from "@codemirror/view";

import { useArcMessages } from "@barqjs/arc";
import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import { layout } from "@barqjs/arc/style";
import { lineMarks } from "./editor-marks.ts";
import { codeTheme } from "./editor-theme.ts";
import { type CodeLanguage, loadLanguage, loadedLanguage } from "./languages.ts";
import type { CodeLineMark } from "./lines.ts";
import { editorOwner } from "./editor-owner.ts";
import {
  type ExtensionSource,
  changeReport,
  codeVars,
  extensionOf,
  fromCaller,
} from "./options.ts";
import { StaticCode } from "./static-code.tsx";
import { codeFlush, codeFrame, codeSurface } from "./style.ts";
import * as english from "@barqjs/arc/english";

const WORDS = {
  codePhrases: english.codePhrases,
};

export const codeEditorStyles = variants({
  slots: {
    root: arc({}),
    host: arc(layout.column, layout.growAuto, layout.minZero, layout.minZeroBlock),
  },
});

type Slots = ReturnType<typeof codeEditorStyles>;

export interface CodeEditorProps extends Customisable<Slots> {
  /** The document, controlled: a new value replaces what the editor holds. */
  value?: string;
  /** The first document of an editor that keeps its own. */
  defaultValue?: string;
  /**
   * The document after a change the user made. Every change in one tick is
   * reported once, after it, with the latest document.
   */
  onChange?: (value: string) => void;
  /** A registered name (`"typescript"`, `"json"`, ...) or a `LanguageSupport`. Plain text when left out. */
  language?: CodeLanguage;
  readOnly?: boolean;
  /**
   * No edge, corner or focus ring of its own, for an editor that fills a pane
   * already drawn by what holds it: a workbench split, an editor tab's panel.
   */
  flush?: boolean;
  /** Shown while the document is empty. */
  placeholder?: string;
  /** @default true */
  lineNumbers?: boolean;
  /** Wrap long lines instead of scrolling sideways. @default false */
  wrap?: boolean;
  /** A gutter that folds blocks, beside the line numbers. Ctrl+Shift+[ and ] fold from the keyboard. @default false */
  folding?: boolean;
  /** Lines to mark, counted from 1, as `CodeBlock` marks them: an error, the line a run stopped on. */
  marks?: readonly CodeLineMark[];
  /** A CSS length, or pixels. */
  minHeight?: string | number;
  /** A CSS length, or pixels. Past it the editor scrolls. */
  maxHeight?: string | number;
  /** Columns per tab and per indent. @default 2 */
  tabSize?: number;
  /**
   * More of CodeMirror: completion sources, linting, hover, keymaps. An
   * accessor is followed, and the editor reconfigures when what it returns
   * changes.
   */
  extensions?: ExtensionSource;
  /** Names the editor when nothing on the page labels it. */
  label?: string;
  /** The id of the element that labels the editor. */
  labelledBy?: string;
  /** A sentence about the editor, read after its name. */
  description?: string;
  /** Ids of more elements that describe the editor. */
  describedBy?: string;
  /** The editable element's id. */
  id?: string;
  invalid?: boolean;
  /** Called with the document on Mod-Enter. */
  onSubmit?: (value: string) => void;
  /**
   * The live `EditorView`, once the editor has taken over; what it returns
   * runs when the editor goes. It runs under the component's owner, so
   * effects made in it follow the component.
   */
  onView?: (view: EditorView) => void | (() => void);
}

interface Applied<T> {
  value: T;
}

/**
 * A CodeMirror editor owned by a component.
 *
 * ```tsx
 * const [query, setQuery] = createSignal("select * from users");
 *
 * <CodeEditor label="Query" language="sql" value={query()} onChange={setQuery} />
 * ```
 *
 * Until it is mounted, and on a server, the code is a highlighted `<pre>` of
 * the editor's own metrics, which the editor replaces once its language has
 * loaded: a hydrated page shows the code from its first paint, and nothing
 * moves when it turns editable. Every option is a compartment, so changing
 * one reconfigures the live editor in place, and the colours are custom
 * properties, so a theme switch needs no reconfigure at all.
 */
export function CodeEditor(props: CodeEditorProps) {
  function cls(): Slots {
    return parts(codeEditorStyles(), props.classes);
  }
  const owner = getOwner();
  const messages = useArcMessages(WORDS);
  const descriptionId = createUniqueId();
  const [mounted, setMounted] = createSignal(false, { ownedWrite: true });
  let element: HTMLDivElement | undefined;
  let view: EditorView | undefined;
  let disposed = false;
  let release: (() => void) | undefined;

  const changes = changeReport(
    untrack(() => props.value ?? props.defaultValue ?? ""),
    () => view?.state.doc.toString(),
    (doc) => props.onChange?.(doc),
  );

  function attributes(): Record<string, string> {
    const values: Record<string, string> = {};
    if (props.id !== undefined) values.id = props.id;
    if (props.label !== undefined) values["aria-label"] = props.label;
    if (props.labelledBy !== undefined) values["aria-labelledby"] = props.labelledBy;
    const described = [
      props.description === undefined ? undefined : descriptionId,
      props.describedBy,
    ].filter((one) => one !== undefined && one !== "");
    if (described.length > 0) values["aria-describedby"] = described.join(" ");
    if (props.invalid === true) values["aria-invalid"] = "true";
    return values;
  }

  const initials: (() => Extension)[] = [];

  /**
   * One option in a compartment of its own. `read` answers a value compared
   * by identity, so an effect that runs with what the editor was built from
   * dispatches nothing.
   */
  function option<T>(read: () => T, build: (value: T) => Extension): void {
    const compartment = new Compartment();
    let applied: Applied<T> | undefined;
    initials.push(() => {
      const value = untrack(read);
      applied = { value };
      return compartment.of(build(value));
    });
    createEffect(read, (value) => {
      if (view === undefined || (applied !== undefined && Object.is(applied.value, value))) return;
      applied = { value };
      view.dispatch({ effects: compartment.reconfigure(build(value)) });
    });
  }

  option(
    () => props.lineNumbers ?? true,
    (on) => (on ? [lineNumberGutter(), highlightActiveLineGutter()] : []),
  );
  option(
    () => props.folding === true,
    (on) => (on ? foldGutter() : []),
  );
  option(
    () => props.marks,
    (marks) => (marks === undefined || marks.length === 0 ? [] : lineMarks(marks)),
  );
  option(
    () => props.readOnly === true,
    (readOnly) => EditorState.readOnly.of(readOnly),
  );
  option(
    () => props.wrap === true,
    (wrap) => (wrap ? EditorView.lineWrapping : []),
  );
  option(
    () => props.tabSize ?? 2,
    (size) => [EditorState.tabSize.of(size), indentUnit.of(" ".repeat(size))],
  );
  option(
    () => props.placeholder,
    (text) => (text === undefined || text === "" ? [] : placeholderText(text)),
  );
  option(
    () => JSON.stringify(attributes()),
    (json) => EditorView.contentAttributes.of(JSON.parse(json) as Record<string, string>),
  );
  option(
    () => messages().codePhrases,
    (phrases) => EditorState.phrases.of(phrases),
  );
  option(
    () => extensionOf(props.extensions),
    (extension) => extension,
  );

  const languages = new Compartment();
  // The language the editor holds or is loading, so a load that lands after
  // the prop moved on is dropped.
  let language: CodeLanguage | undefined;

  function applyLanguage(next: CodeLanguage | undefined): void {
    if (view === undefined || next === language) return;
    language = next;
    if (next === undefined) {
      view.dispatch({ effects: languages.reconfigure([]) });
      return;
    }
    const ready = loadedLanguage(next);
    if (ready !== undefined) {
      view.dispatch({ effects: languages.reconfigure(ready) });
      return;
    }
    void loadLanguage(next).then((support) => {
      if (view !== undefined && language === next) {
        view.dispatch({ effects: languages.reconfigure(support ?? []) });
      }
    });
  }

  createEffect(
    () => props.language,
    (next) => applyLanguage(next),
  );

  createEffect(
    () => props.value,
    (value) => {
      if (value === undefined || view === undefined || value === changes.known) return;
      changes.known = value;
      if (value === view.state.doc.toString()) return;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: value },
        annotations: fromCaller.of(true),
      });
    },
  );

  function create(parent: HTMLDivElement, loaded: CodeLanguage | undefined, support: Extension) {
    changes.known = untrack(() => props.value) ?? changes.known;
    language = loaded;
    view = new EditorView({
      parent,
      state: EditorState.create({
        doc: changes.known,
        extensions: [
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          rectangularSelection(),
          highlightActiveLine(),
          highlightSelectionMatches(),
          autocompletion(),
          Prec.highest(
            keymap.of([
              {
                key: "Mod-Enter",
                run: (target) => {
                  const submit = props.onSubmit;
                  if (submit === undefined) return false;
                  submit(target.state.doc.toString());
                  return true;
                },
              },
            ]),
          ),
          keymap.of([
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...searchKeymap,
            ...historyKeymap,
            ...foldKeymap,
            ...completionKeymap,
            indentWithTab,
          ]),
          codeTheme,
          editorOwner.of(owner),
          languages.of(support),
          ...initials.map((initial) => initial()),
          changes.listener,
        ],
      }),
    });
    setMounted(true);
    applyLanguage(untrack(() => props.language));
    const created = view;
    const cleanup = runWithOwner(owner, () => props.onView?.(created));
    if (typeof cleanup === "function") release = cleanup;
  }

  onSettled(() => {
    const parent = element;
    if (parent === undefined) return;
    const wanted = untrack(() => props.language);
    const ready = wanted === undefined ? undefined : loadedLanguage(wanted);
    if (wanted === undefined || ready !== undefined) {
      create(parent, wanted, ready ?? []);
      return;
    }
    void loadLanguage(wanted).then((support) => {
      if (!disposed) create(parent, wanted, support ?? []);
    });
  });

  onCleanup(() => {
    disposed = true;
    // A change still waiting for its report is the caller's, even now.
    changes.flush();
    release?.();
    view?.destroy();
    view = undefined;
  });

  return (
    <div
      class={arc(
        codeSurface,
        props.flush === true ? codeFlush : codeFrame,
        cls().root,
        props.class,
        props.className,
      )}
      data-slot="code-editor"
      dir="ltr"
      data-readonly={props.readOnly === true ? "" : undefined}
      data-invalid={props.invalid === true ? "" : undefined}
      data-mounted={mounted() ? "" : undefined}
      style={codeVars({
        minHeight: props.minHeight,
        maxHeight: props.maxHeight,
        tabSize: props.tabSize ?? 2,
      })}
    >
      <Show when={!mounted()}>
        <StaticCode
          code={props.value ?? changes.known}
          language={props.language}
          lineNumbers={props.lineNumbers ?? true}
          wrap={props.wrap === true}
          folding={props.folding === true}
          marks={props.marks}
          placeholder={props.placeholder}
        />
      </Show>
      <div
        ref={(node: HTMLDivElement) => {
          element = node;
        }}
        class={cls().host}
        data-slot="code-editor-host"
      />
      <Show when={props.description !== undefined}>
        <span id={descriptionId} class={srOnly}>
          {props.description}
        </span>
      </Show>
    </div>
  );
}
