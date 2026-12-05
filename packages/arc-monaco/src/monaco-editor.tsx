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
import { isServer } from "@barqjs/web";
import type * as monaco from "monaco-editor";

import { type CodeLineMark, type Customisable, parts } from "@barqjs/arc";
import {
  arcLayer as arc,
  codeFlush,
  codeFrame,
  codeSurface,
  codeVars,
  layout,
} from "@barqjs/arc/style";
import { type EditorCoverage, coverageDecorations } from "./coverage.ts";
import { loadMonaco } from "./load-monaco.ts";
import type { MonacoLanguageClient } from "./lsp-client.ts";
import { type MonacoThemeName, applyMonacoTheme, syncMonacoTheme } from "./theme.ts";
import { ensureMonacoWorkers } from "./workers.ts";

const markDanger = arc({
  "& .arc-monaco-mark-danger": {
    backgroundColor: "var(--danger-subtle)",
    borderInlineStart: "2px solid var(--danger)",
  },
});
const markWarning = arc({
  "& .arc-monaco-mark-warning": {
    backgroundColor: "var(--warning-subtle)",
    borderInlineStart: "2px solid var(--warning)",
  },
});
const markInfo = arc({
  "& .arc-monaco-mark-info": {
    backgroundColor: "var(--info-subtle)",
    borderInlineStart: "2px solid var(--info)",
  },
});
const markSuccess = arc({
  "& .arc-monaco-mark-success": {
    backgroundColor: "var(--success-subtle)",
    borderInlineStart: "2px solid var(--success)",
  },
});
const coverageBars = arc({
  "& .arc-monaco-coverage": {
    marginInlineStart: "3px",
    borderInlineStartWidth: "3px",
    borderInlineStartStyle: "solid",
  },
  "& .arc-monaco-coverage-covered": { borderInlineStartColor: "var(--success)" },
  "& .arc-monaco-coverage-uncovered": { borderInlineStartColor: "var(--danger)" },
  "& .arc-monaco-coverage-partial": { borderInlineStartColor: "var(--warning)" },
});
const markNeutral = arc({
  "& .arc-monaco-mark-neutral": {
    backgroundColor: "color-mix(in oklab, var(--primary) 10%, transparent)",
    borderInlineStart: "2px solid var(--primary)",
  },
});

export const monacoEditorStyles = variants({
  slots: {
    root: arc(markDanger, markWarning, markInfo, markSuccess, markNeutral, coverageBars, {
      "& .arc-monaco-inline-annotation": {
        color: "var(--muted-foreground)",
        fontStyle: "italic",
        marginInlineStart: "1.25rem",
        opacity: "0.85",
      },
    }),
    host: arc(layout.column, layout.growAuto, layout.minZeroBlock, {
      width: "100%",
      height: "100%",
      minHeight: "var(--code-min-height, 12rem)",
    }),
  },
});

type Slots = ReturnType<typeof monacoEditorStyles>;

export interface MonacoInlineAnnotation {
  /** One-based line number. */
  line: number;
  /** Short muted text shown at the end of the line (e.g. `42 gas`). */
  text: string;
  /** Optional markdown tooltip shown on hover. */
  hover?: string;
}

/** A span of the document, lines and columns from 1. */
export interface MonacoSpan {
  line: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
}

/** Where to put the caret, and whether to take focus. */
export interface MonacoReveal {
  at?: MonacoSpan;
  focus?: boolean;
}

export interface MonacoCursor {
  line: number;
  column: number;
  selected: number;
}

export interface MonacoEditorProps extends Customisable<Slots> {
  /** Document text (controlled). */
  value?: string;
  /** Initial document text when uncontrolled. */
  defaultValue?: string;
  /** Fired whenever the user edits the document. */
  onChange?: (value: string) => void;
  /**
   * Monaco language ID (e.g. `"pact"`, `"toml"`, `"typescript"`).
   * @default the language Monaco knows `uri`'s ending by, else plain text
   */
  language?: string;
  /** Model URI (`file:///workspace/foo.pact`). Shared models enable cross-file LSP navigation. */
  uri?: string;
  /** Optional Arc Monaco LSP client to attach markers, navigation, and actions. */
  lsp?: MonacoLanguageClient;
  /**
   * Editor color theme. Defaults to `"arc"` (live-synced to Arc's CSS tokens).
   * Accepts any built-in preset (e.g. `"tokyo-night"`, `"catppuccin-mocha"`,
   * `"github-dark"`, `"vesper"`, `"github-light"`) or a custom theme registered
   * via `registerMonacoTheme`.
   */
  theme?: MonacoThemeName;
  readOnly?: boolean;
  flush?: boolean;
  /** @default true */
  lineNumbers?: boolean;
  /** @default false */
  wrap?: boolean;
  /** @default true */
  folding?: boolean;
  /** @default false */
  minimap?: boolean;
  /** @default 2 */
  tabSize?: number;
  marks?: readonly CodeLineMark[];
  /** Optional per-line trailing inline annotations (e.g. gas profiling). */
  inlineAnnotations?: readonly MonacoInlineAnnotation[];
  /** Lines a run covered, missed or partly covered, as bars in the gutter. */
  coverage?: EditorCoverage;
  minHeight?: string | number;
  maxHeight?: string | number;
  label?: string;
  description?: string;
  id?: string;
  invalid?: boolean;
  /** Extra Monaco standalone editor options merged in. */
  options?: monaco.editor.IStandaloneEditorConstructionOptions;
  /**
   * Selects `at` and scrolls it into view, and takes focus with `focus`, each
   * time a new object is given: what `DocumentArea`'s `reveal` passes on.
   */
  reveal?: MonacoReveal;
  /** Called on Mod+Enter with the current document text. */
  onSubmit?: (value: string) => void;
  /** Called whenever the cursor position or selection changes. */
  onCursorChange?: (cursor: MonacoCursor) => void;
  /** Exposes the live Monaco editor instance once mounted; optional cleanup return. */
  onEditor?: (editor: monaco.editor.IStandaloneCodeEditor) => void | (() => void);
}

const modelRefs = new Map<string, number>();

/**
 * A full Monaco Editor component integrated with `@barqjs/arc`'s design tokens,
 * theme toggling, and LSP client bridge.
 */
export function MonacoEditor(props: MonacoEditorProps) {
  function cls(): Slots {
    return parts(monacoEditorStyles(), props.classes);
  }
  const owner = getOwner();
  const descriptionId = createUniqueId();
  const [mounted, setMounted] = createSignal(false, { ownedWrite: true });

  let container: HTMLDivElement | undefined;
  let monacoApi: typeof monaco | undefined;
  let editor: monaco.editor.IStandaloneCodeEditor | undefined;
  let ownedAnonModel = false;
  let trackedUriKey: string | undefined;
  let contentSub: monaco.IDisposable | undefined;
  let decorations: monaco.editor.IEditorDecorationsCollection | undefined;
  let suppressing = false;
  let disposed = false;
  let releaseTheme: (() => void) | undefined;
  let releaseLsp: (() => void) | undefined;
  let releaseCaller: (() => void) | undefined;
  const disposables: monaco.IDisposable[] = [];

  function releaseCurrentModel(model: monaco.editor.ITextModel | null | undefined): void {
    contentSub?.dispose();
    contentSub = undefined;
    if (trackedUriKey !== undefined) {
      const remaining = (modelRefs.get(trackedUriKey) ?? 1) - 1;
      if (remaining <= 0) {
        modelRefs.delete(trackedUriKey);
        if (model && !model.isDisposed()) model.dispose();
      } else {
        modelRefs.set(trackedUriKey, remaining);
      }
      trackedUriKey = undefined;
    } else if (ownedAnonModel && model && !model.isDisposed()) {
      model.dispose();
    }
    ownedAnonModel = false;
  }

  function acquireModel(
    m: typeof monaco,
    uriStr: string | undefined,
    initialValue: string,
    lang: string | undefined,
    tabSize: number,
  ): monaco.editor.ITextModel {
    let model: monaco.editor.ITextModel;
    if (uriStr) {
      const parsedUri = m.Uri.parse(uriStr);
      const key = parsedUri.toString();
      const existing = m.editor.getModel(parsedUri);
      if (existing) {
        model = existing;
        if (existing.getValue() !== initialValue) {
          suppressing = true;
          try {
            existing.setValue(initialValue);
          } finally {
            suppressing = false;
          }
        }
        if (lang !== undefined && existing.getLanguageId() !== lang) {
          m.editor.setModelLanguage(existing, lang);
        }
      } else {
        model = m.editor.createModel(initialValue, lang, parsedUri);
      }
      trackedUriKey = key;
      modelRefs.set(key, (modelRefs.get(key) ?? 0) + 1);
      ownedAnonModel = false;
    } else {
      model = m.editor.createModel(initialValue, lang ?? "plaintext");
      ownedAnonModel = true;
    }
    model.updateOptions({ tabSize, insertSpaces: true });
    contentSub = model.onDidChangeContent(() => {
      if (suppressing) return;
      props.onChange?.(model.getValue());
    });
    return model;
  }

  function syncDecorations(
    marks = untrack(() => props.marks),
    annotations = untrack(() => props.inlineAnnotations),
    coverage = untrack(() => props.coverage),
  ): void {
    if (!monacoApi || !editor || !decorations) return;
    const model = editor.getModel();
    if (!model) return;
    const maxLine = model.getLineCount();
    const next: monaco.editor.IModelDeltaDecoration[] = [];
    for (const mark of marks ?? []) {
      const line = Math.max(1, Math.min(mark.line, maxLine));
      const tone = mark.tone ?? "neutral";
      next.push({
        range: new monacoApi.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: `arc-monaco-mark-${tone}`,
          hoverMessage: mark.label ? { value: mark.label } : undefined,
        },
      });
    }
    for (const ann of annotations ?? []) {
      const line = Math.max(1, Math.min(ann.line, maxLine));
      const endCol = model.getLineMaxColumn(line);
      next.push({
        range: new monacoApi.Range(line, endCol, line, endCol),
        options: {
          showIfCollapsed: true,
          after: {
            content: `  ${ann.text}`,
            inlineClassName: "arc-monaco-inline-annotation",
          },
          hoverMessage: ann.hover ? { value: ann.hover } : undefined,
        },
      });
    }
    const api = monacoApi;
    next.push(...coverageDecorations(coverage, maxLine, (line) => new api.Range(line, 1, line, 1)));
    decorations.set(next);
  }

  // Controlled value updates.
  createEffect(
    () => props.value,
    (value) => {
      if (value === undefined || !editor) return;
      const model = editor.getModel();
      if (!model || model.getValue() === value) return;
      suppressing = true;
      try {
        const selection = editor.getSelection();
        model.setValue(value);
        if (selection) editor.setSelection(selection);
      } finally {
        suppressing = false;
      }
      syncDecorations();
    },
  );

  // Live URI / model switching (e.g., tab switches in a multi-file workbench).
  createEffect(
    () => props.uri,
    (nextUri) => {
      if (!monacoApi || !editor) return;
      const nextKey = nextUri ? monacoApi.Uri.parse(nextUri).toString() : undefined;
      if (nextKey === trackedUriKey && (nextKey !== undefined || ownedAnonModel)) return;
      const prevModel = editor.getModel();
      const nextModel = acquireModel(
        monacoApi,
        nextUri,
        untrack(() => props.value ?? props.defaultValue ?? ""),
        untrack(() => props.language),
        untrack(() => props.tabSize ?? 2),
      );
      editor.setModel(nextModel);
      releaseCurrentModel(prevModel);
      decorations = editor.createDecorationsCollection();
      syncDecorations();
    },
  );

  // Live LSP client attachment when `lsp`, `uri`, or mounted state changes.
  createEffect(
    () => [mounted(), props.lsp, props.uri] as const,
    ([isMounted, lspClient, uriStr]) => {
      releaseLsp?.();
      releaseLsp = undefined;
      if (isMounted && editor && lspClient && uriStr) {
        releaseLsp = lspClient.attachEditor(uriStr, editor);
      }
    },
  );

  // Live theme switching (syncs with Arc CSS tokens when using `"arc"` / default).
  createEffect(
    () => [mounted(), props.theme ?? props.options?.theme] as const,
    ([isMounted, theme]) => {
      releaseTheme?.();
      releaseTheme = undefined;
      if (isMounted && monacoApi) {
        releaseTheme = syncMonacoTheme(monacoApi, theme);
      }
    },
  );

  // Live option updates.
  createEffect(
    () =>
      [
        props.readOnly === true,
        props.lineNumbers ?? true,
        props.wrap === true,
        props.folding ?? true,
        props.minimap === true,
        props.tabSize ?? 2,
        props.label,
      ] as const,
    ([readOnly, lineNumbers, wrap, folding, minimap, tabSize, label]) => {
      if (!editor) return;
      editor.updateOptions({
        readOnly,
        lineNumbers: lineNumbers ? "on" : "off",
        wordWrap: wrap ? "on" : "off",
        folding,
        minimap: { enabled: minimap },
        ariaLabel: label,
      });
      editor.getModel()?.updateOptions({ tabSize, insertSpaces: true });
    },
  );

  // Live language updates.
  createEffect(
    () => props.language,
    (lang) => {
      const model = editor?.getModel();
      if (lang !== undefined && monacoApi && model && model.getLanguageId() !== lang) {
        monacoApi.editor.setModelLanguage(model, lang);
      }
    },
  );

  createEffect(
    () => [mounted(), props.reveal] as const,
    ([isMounted, reveal]) => {
      if (!isMounted || reveal === undefined || !editor || !monacoApi) return;
      const { at } = reveal;
      if (at !== undefined) {
        const column = at.column ?? 1;
        const range = new monacoApi.Range(
          at.line,
          column,
          at.endLine ?? at.line,
          at.endColumn ?? column,
        );
        editor.setSelection(range);
        editor.revealRangeInCenterIfOutsideViewport(range);
      }
      if (reveal.focus === true) editor.focus();
    },
  );

  // Live mark, inline annotation and coverage updates.
  createEffect(
    () => [props.marks, props.inlineAnnotations, props.coverage] as const,
    ([marks, annotations, coverage]) => syncDecorations(marks, annotations, coverage),
  );

  onSettled(() => {
    if (isServer) return;
    const host = container;
    if (!host) return;
    void loadMonaco().then((m) => {
      if (disposed || container !== host) return;
      monacoApi = m;
      ensureMonacoWorkers();

      const extraOptions = untrack(() => props.options);
      const resolvedTheme = applyMonacoTheme(
        m,
        untrack(() => props.theme ?? extraOptions?.theme),
      );
      const initialValue = untrack(() => props.value ?? props.defaultValue ?? "");
      const lang = untrack(() => props.language);
      const uriStr = untrack(() => props.uri);
      const tabSize = untrack(() => props.tabSize ?? 2);
      const model = acquireModel(m, uriStr, initialValue, lang, tabSize);

      editor = m.editor.create(host, {
        model,
        automaticLayout: true,
        readOnly: untrack(() => props.readOnly === true),
        lineNumbers: untrack(() => ((props.lineNumbers ?? true) ? "on" : "off")),
        wordWrap: untrack(() => (props.wrap === true ? "on" : "off")),
        folding: untrack(() => props.folding ?? true),
        minimap: { enabled: untrack(() => props.minimap === true) },
        fontSize: 13,
        lineHeight: 20,
        fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
        fontLigatures: true,
        tabSize,
        insertSpaces: true,
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        renderLineHighlight: "line",
        bracketPairColorization: { enabled: true },
        "semanticHighlighting.enabled": true,
        codeLens: true,
        linkedEditing: true,
        lightbulb: { enabled: m.editor.ShowLightbulbIconMode.On },
        quickSuggestions: { other: true, comments: false, strings: true },
        suggestOnTriggerCharacters: true,
        parameterHints: { enabled: true },
        padding: { top: 8, bottom: 8 },
        ariaLabel: untrack(() => props.label),
        ...extraOptions,
        theme: resolvedTheme,
        guides: {
          bracketPairs: "active",
          bracketPairsHorizontal: false,
          highlightActiveBracketPair: true,
          indentation: true,
          highlightActiveIndentation: "always",
          ...extraOptions?.guides,
        },
        inlayHints: {
          enabled: "on",
          padding: true,
          ...extraOptions?.inlayHints,
        },
      });

      decorations = editor.createDecorationsCollection();
      syncDecorations();

      const created = editor;
      disposables.push(
        created.onDidChangeCursorSelection((event) => {
          const activeModel = created.getModel();
          if (!activeModel) return;
          const pos = event.selection.getPosition();
          const sel = activeModel.getValueLengthInRange(event.selection);
          props.onCursorChange?.({
            line: pos.lineNumber,
            column: pos.column,
            selected: sel,
          });
        }),
      );

      disposables.push(
        created.addAction({
          id: "arc.monaco.submit",
          label: "Submit",
          keybindings: [m.KeyMod.CtrlCmd | m.KeyCode.Enter],
          run: (ed) => {
            const activeModel = ed.getModel();
            if (activeModel) props.onSubmit?.(activeModel.getValue());
          },
        }),
      );

      setMounted(true);
      const cleanup = runWithOwner(owner, () => props.onEditor?.(created));
      if (typeof cleanup === "function") releaseCaller = cleanup;
    });
  });

  onCleanup(() => {
    disposed = true;
    releaseCaller?.();
    releaseCaller = undefined;
    releaseLsp?.();
    releaseLsp = undefined;
    releaseTheme?.();
    releaseTheme = undefined;
    for (const d of disposables) d.dispose();
    disposables.length = 0;
    const model = editor?.getModel();
    editor?.dispose();
    editor = undefined;
    releaseCurrentModel(model);
    monacoApi = undefined;
  });

  return (
    <div
      id={props.id}
      class={arc(
        codeSurface,
        props.flush === true ? codeFlush : codeFrame,
        cls().root,
        props.class,
        props.className,
      )}
      data-slot="monaco-editor"
      dir="ltr"
      aria-describedby={props.description !== undefined ? descriptionId : undefined}
      data-readonly={props.readOnly === true ? "" : undefined}
      data-invalid={props.invalid === true ? "" : undefined}
      data-mounted={mounted() ? "" : undefined}
      style={codeVars({
        minHeight: props.minHeight,
        maxHeight: props.maxHeight,
        tabSize: props.tabSize ?? 2,
      })}
    >
      <div
        ref={(node: HTMLDivElement) => {
          container = node;
        }}
        class={cls().host}
        data-slot="monaco-editor-host"
      />
      <Show when={props.description !== undefined}>
        <span id={descriptionId} class={srOnly}>
          {props.description}
        </span>
      </Show>
    </div>
  );
}
