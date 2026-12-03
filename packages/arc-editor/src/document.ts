import { buildEditorFromExtensions } from "@lexical/extension";
import { HistoryExtension } from "@lexical/history";
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  type Transformer,
  registerMarkdownShortcuts,
} from "@lexical/markdown";
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isParagraphNode,
  $isRangeSelection,
  type AnyLexicalExtensionArgument,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_LOW,
  type EditorThemeClasses,
  KEY_DOWN_COMMAND,
  type LexicalEditor,
  PASTE_COMMAND,
  type SerializedEditorState,
  $parseSerializedNode,
  $setSelection,
  configExtension,
  defineExtension,
  mergeRegister,
} from "lexical";

import type { AnyBlock } from "./blocks.tsx";
import {
  type EditorExtension,
  keysMatch,
  provideEditorExtensions,
  resolveExtensions,
  transformersOf,
} from "./extension.ts";
import { $insertHtml } from "./html-import.ts";
import { documentPreset } from "./presets.ts";
import { QUIET_REPLACE_TAG } from "./state.ts";
import { editorTheme } from "./theme.ts";

export { isSafeUrl } from "./core.tsx";

const DEFAULT_HISTORY_LIMIT = 200;

export interface DocumentOptions {
  /** The extensions it starts from. @default `documentPreset` */
  preset?: readonly EditorExtension[];
  /** Extensions added to the preset; one named as a preset's own takes its place. */
  extensions?: readonly EditorExtension[];
  /** Typed markdown becomes formatting: `# `, `- `, `**bold**`. @default true */
  markdownShortcuts?: boolean;
  /** Undo and redo. Off for a shared document, whose own history takes over. @default true */
  history?: boolean;
  /**
   * How many steps undo goes back. Each step holds a copy of the document's
   * nodes, so a long session's history is kept from growing without end.
   * @default 200
   */
  historyLimit?: number;
  theme?: EditorThemeClasses;
}

/** The extensions a document holds, resolved: the preset's and the ones added. */
export function documentEditorExtensions(options: DocumentOptions = {}): EditorExtension[] {
  return resolveExtensions([...(options.preset ?? documentPreset), ...(options.extensions ?? [])]);
}

/** The blocks a document knows, from every extension it holds. */
export function documentBlocks(options: DocumentOptions = {}): AnyBlock[] {
  return documentEditorExtensions(options).flatMap((extension) => extension.blocks ?? []);
}

/**
 * Every markdown rule a document reads and writes, from each extension it
 * holds, the most particular first.
 */
export function markdownTransformers(options: DocumentOptions = {}): Transformer[] {
  return transformersOf(documentEditorExtensions(options));
}

/** The document's theme with each extension's laid over it; two classes for one key are both kept. */
function mergeThemes(base: EditorThemeClasses, extensions: readonly EditorExtension[]) {
  const theme: EditorThemeClasses = { ...base };
  for (const extension of extensions) {
    for (const [key, value] of Object.entries(extension.theme ?? {})) {
      const before: unknown = theme[key];
      theme[key] =
        typeof before === "string" && typeof value === "string" && before !== ""
          ? `${before} ${value}`
          : value;
    }
  }
  return theme;
}

/** Each extension's keys, the first that answers taking the key. */
function registerKeys(editor: LexicalEditor, extensions: readonly EditorExtension[]): () => void {
  const bindings = extensions.flatMap((extension) => extension.keys ?? []);
  if (bindings.length === 0) return () => undefined;
  return editor.registerCommand(
    KEY_DOWN_COMMAND,
    (event) => {
      for (const binding of bindings) {
        if (!keysMatch(event, binding.keys)) continue;
        if (binding.run(editor, event) === false) continue;
        event.preventDefault();
        return true;
      }
      return false;
    },
    COMMAND_PRIORITY_LOW,
  );
}

/** Each extension's paste rules, the highest first; what none takes is Lexical's own paste. */
function registerPaste(editor: LexicalEditor, extensions: readonly EditorExtension[]): () => void {
  const rules = extensions
    .flatMap((extension) => extension.paste ?? [])
    .toSorted((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  if (rules.length === 0) return () => undefined;
  return editor.registerCommand(
    PASTE_COMMAND,
    (event) => {
      const data = "clipboardData" in event ? event.clipboardData : null;
      const selection = $getSelection();
      if (data === null || !$isRangeSelection(selection)) return false;
      for (const rule of rules) {
        if (!rule.$paste(data, selection, editor)) continue;
        event.preventDefault();
        return true;
      }
      return false;
    },
    COMMAND_PRIORITY_HIGH,
  );
}

/**
 * The Lexical extensions a document is built from, in the editor, the
 * renderer and on a server alike, so all three read the same JSON.
 */
export function documentExtensions(options: DocumentOptions = {}): AnyLexicalExtensionArgument[] {
  const resolved = documentEditorExtensions(options);
  const extensions: AnyLexicalExtensionArgument[] = resolved.flatMap(
    (extension) => extension.lexical ?? [],
  );
  extensions.push(
    defineExtension({
      name: "@barqjs/arc/document",
      nodes: () => [
        ...resolved.flatMap((extension) => extension.nodes ?? []),
        ...resolved.flatMap((extension) => (extension.blocks ?? []).map((block) => block.node)),
      ],
      theme: mergeThemes(options.theme ?? editorTheme(), resolved),
      register: (editor) =>
        mergeRegister(
          provideEditorExtensions(editor, resolved),
          ...resolved.map((extension) => extension.register?.(editor) ?? (() => undefined)),
          registerKeys(editor, resolved),
          registerPaste(editor, resolved),
        ),
    }),
  );
  if (options.history !== false) {
    extensions.push(
      configExtension(HistoryExtension, {
        maxDepth: options.historyLimit ?? DEFAULT_HISTORY_LIMIT,
      }),
    );
  }
  if (options.markdownShortcuts !== false) {
    const transformers = markdownTransformers(options);
    extensions.push(
      defineExtension({
        name: "@barqjs/arc/markdown-shortcuts",
        register: (editor) => registerMarkdownShortcuts(editor, transformers),
      }),
    );
  }
  return extensions;
}

export interface Disposable {
  dispose: () => void;
}

/**
 * An editor with no screen, for a server or a conversion: the same nodes as
 * `RichTextEditor`, so it reads and writes the same documents. Dispose it
 * when done.
 */
export function createDocumentEditor(options: DocumentOptions = {}): LexicalEditor & Disposable {
  return buildEditorFromExtensions(
    ...documentExtensions({ ...options, history: false, markdownShortcuts: false }),
    defineExtension({
      name: "@barqjs/arc/headless",
      $initialEditorState: null,
      onError: (error: Error) => {
        throw error;
      },
    }),
  );
}

/** A stored document: its JSON, as a string or parsed. */
export type DocumentValue = string | SerializedEditorState;

/** Markdown read into a document, with the same rules the editor types and exports with. */
export function markdownToDocument(
  markdown: string,
  options: DocumentOptions = {},
): SerializedEditorState {
  const editor = createDocumentEditor(options);
  try {
    const transformers = markdownTransformers(options);
    editor.update(() => $convertFromMarkdownString(markdown, transformers), { discrete: true });
    return editor.getEditorState().toJSON();
  } finally {
    editor.dispose();
  }
}

/** A document written as markdown. */
export function documentToMarkdown(value: DocumentValue, options: DocumentOptions = {}): string {
  const editor = createDocumentEditor(options);
  try {
    editor.setEditorState(editor.parseEditorState(value));
    const transformers = markdownTransformers(options);
    return editor.read(() => $convertToMarkdownString(transformers));
  } finally {
    editor.dispose();
  }
}

const CALLOUT_BLOCK_HEADER = /^(?:>[ \t]*)?\[![A-Za-z]+\][ \t]*\n/gm;
const CALLOUT_INLINE_MARKER = /^(?:>[ \t]*)?\[![A-Za-z]+\][ \t]*/gm;

function stripCalloutMarkers(text: string): string {
  return text.replace(CALLOUT_BLOCK_HEADER, "").replace(CALLOUT_INLINE_MARKER, "");
}

/** A document's text alone, as a search index or a notification wants it. */
export function documentToText(value: DocumentValue, options: DocumentOptions = {}): string {
  const editor = createDocumentEditor(options);
  try {
    editor.setEditorState(editor.parseEditorState(value));
    return stripCalloutMarkers(editor.read(() => $getRoot().getTextContent()));
  } finally {
    editor.dispose();
  }
}

/**
 * HTML from another system as a document, read as a paste is: headings,
 * lists, tables, links, pictures and embeds, and what each extension reads
 * from it, a callout's `data-callout`, a `<details>`, a footnote's `<sup>`.
 */
export function htmlToDocument(html: string, options: DocumentOptions = {}): SerializedEditorState {
  const editor = createDocumentEditor(options);
  try {
    const page = new DOMParser().parseFromString(html, "text/html");
    editor.update(
      () => {
        const root = $getRoot();
        root.clear();
        root.selectEnd();
        $insertHtml(editor, page);
        // What is left of an empty start is not part of what was read.
        const first = root.getFirstChild();
        if (
          $isParagraphNode(first) &&
          first.getTextContentSize() === 0 &&
          root.getChildrenSize() > 1
        ) {
          first.remove();
        }
      },
      { discrete: true },
    );
    return editor.getEditorState().toJSON();
  } finally {
    editor.dispose();
  }
}

export interface ReplaceOptions {
  /**
   * Not told back through `onChange` or saved by autosave, for a caller that
   * already holds the document and keeps its own history.
   */
  quiet?: boolean;
}

/**
 * Puts `value` in place of what the editor holds, as one edit: one step to
 * undo, and passed on to everyone in a shared document.
 */
export function replaceDocument(
  editor: LexicalEditor,
  value: DocumentValue,
  options: ReplaceOptions = {},
): void {
  const state: SerializedEditorState = typeof value === "string" ? JSON.parse(value) : value;
  editor.update(
    () => {
      const root = $getRoot();
      root.clear();
      for (const child of state.root.children) root.append($parseSerializedNode(child));
      if (root.getChildrenSize() === 0) root.append($createParagraphNode());
      // The caret pointed into the text just thrown away; left unset, the
      // commit does not move focus into the editor.
      $setSelection(null);
    },
    options.quiet === true ? { tag: QUIET_REPLACE_TAG } : undefined,
  );
}
