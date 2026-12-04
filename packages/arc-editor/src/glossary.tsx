import { type Child, For, Show, createSignal, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import {
  type Decoration,
  useLexicalEditable,
  useLexicalEditor,
  useLexicalNodeSelection,
} from "@barqjs/lexical";
import { BookA } from "@barqjs/lucide/icons/book-a";
import { BookOpen } from "@barqjs/lucide/icons/book-open";
import { Volume2 } from "@barqjs/lucide/icons/volume-2";
import { Button } from "@barqjs/ui/button";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@barqjs/ui/popover";
import { Textarea } from "@barqjs/ui/textarea";
import type { TriggerRender } from "@barqjs/ui/trigger";
import { $isListItemNode } from "@lexical/list";
import type { ElementTransformer } from "@lexical/markdown";
import { $isHeadingNode, $isQuoteNode } from "@lexical/rich-text";
import { $dfs } from "@lexical/utils";
import {
  $getNodeByKey,
  $getSelection,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_NORMAL,
  DecoratorNode,
  ElementNode,
  type LexicalCommand,
  type LexicalEditor,
  type LexicalNode,
  type LexicalUpdateJSON,
  type NodeKey,
  SKIP_DOM_SELECTION_TAG,
  type SerializedElementNode,
  type SerializedLexicalNode,
  type Spread,
  type TextNode,
  createCommand,
  mergeRegister,
} from "lexical";

import { ENGLISH, IconButton, Image, ResponsiveOverlay, useArcMessages } from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  fg,
  focus,
  gap,
  glyph,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { $insertBlock } from "./commands.ts";
import { buildDrawn } from "./containers.tsx";
import { type EditorExtension, type StoredNode, defineEditorExtension } from "./extension.ts";
import { useRegistration } from "./hooks.ts";
import { useEditorMedia } from "./media.tsx";
import { blockGap, documentStyles } from "./theme.ts";

/** A defined term in a document, with optional translation gloss and image. */
export interface GlossaryEntry {
  words: string;
  definition: string;
  gloss?: string;
  fileId?: string;
  alt?: string;
}

export type TermFacts = Omit<GlossaryEntry, "words">;

export type TermSerializedFields = {
  definition: string;
  gloss?: string;
  fileId?: string;
  alt?: string;
};

export type SerializedTermNode = Spread<TermSerializedFields, SerializedElementNode>;

/** Normalises term words for deduplication (folding case, whitespace, and Arabic diacritics/alef forms). */
export function termKey(words: string): string {
  return words
    .normalize("NFKC")
    .replaceAll(/[\u064b-\u065f\u0670\u0640]/gu, "")
    .replaceAll(/[أإآ]/gu, "ا")
    .replaceAll("ة", "ه")
    .replaceAll("ى", "ي")
    .trim()
    .replaceAll(/\s+/gu, " ")
    .toLocaleLowerCase();
}

/** Deduplicates defined terms and sorts them for `locale`. Terms without a definition are omitted. */
export function glossaryOf<T extends GlossaryEntry>(entries: readonly T[], locale: string): T[] {
  const kept = new Map<string, T>();
  for (const entry of entries) {
    const key = termKey(entry.words);
    if (key !== "" && entry.definition.trim() !== "" && !kept.has(key)) {
      kept.set(key, entry);
    }
  }
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return [...kept.values()].toSorted((a, b) => collator.compare(a.words, b.words));
}

function readNodeText(node: StoredNode): string {
  if (typeof node.text === "string") return node.text;
  return (node.children ?? []).map(readNodeText).join("");
}

/** Extracts a `GlossaryEntry` from a serialized `term` node. */
export function termEntryFromStored(node: StoredNode): GlossaryEntry {
  const definition = typeof node.definition === "string" ? node.definition : "";
  const gloss = typeof node.gloss === "string" && node.gloss !== "" ? node.gloss : undefined;
  const fileId = typeof node.fileId === "string" && node.fileId !== "" ? node.fileId : undefined;
  const alt = typeof node.alt === "string" && node.alt !== "" ? node.alt : undefined;
  return {
    words: readNodeText(node).trim(),
    definition,
    ...(gloss !== undefined ? { gloss } : {}),
    ...(fileId !== undefined ? { fileId, alt } : {}),
  };
}

export const glossaryStyles = variants({
  slots: {
    termInline: arc({
      textDecorationLine: "underline",
      textDecorationStyle: "dotted",
      textUnderlineOffset: "3px",
      cursor: "help",
    }),
    termTrigger: arc(focus.visible, rounded.xs, {
      display: "inline",
      padding: space.x0,
      margin: space.x0,
      background: "transparent",
      border: "none",
      font: "inherit",
      color: "inherit",
      textDecorationLine: "underline",
      textDecorationStyle: "dotted",
      textUnderlineOffset: "3px",
      cursor: "help",
    }),
    popoverBody: arc(layout.column, gap[2], { maxWidth: "20rem" }),
    popoverHead: arc(layout.row, layout.between, gap[2]),
    popoverWord: arc(type.label),
    popoverGloss: arc(type.meta, { fontStyle: "italic" }),
    popoverDef: arc(type.body),
    popoverPic: arc(rounded.md, layout.clip, { maxWidth: "14rem" }),
    glossaryCard: arc(surface.card, layout.column, gap[3], place.padded, blockGap),
    glossaryHeader: arc(layout.row, gap[2], type.label, glyph.sm),
    dl: arc(layout.column, gap[3], { margin: space.x0 }),
    entry: arc(layout.column, gap[1], edge.top, { paddingBlockStart: space.x2_5 }),
    dt: arc(layout.row, layout.wrap, gap[2], type.label),
    dd: arc(type.body, fg.muted, { margin: space.x0 }),
    empty: arc(type.meta),
    form: arc(layout.column, gap[3]),
  },
});

/**
 * Inline element node wrapping words defined in the document's glossary.
 * Stored as `{ type: "term", definition, gloss?, fileId?, alt?, children }`.
 */
export class TermNode extends ElementNode {
  __definition: string;
  __gloss: string;
  __fileId: string;
  __alt: string;

  constructor(facts: TermFacts = { definition: "" }, key?: NodeKey) {
    super(key);
    this.__definition = facts.definition;
    this.__gloss = facts.gloss ?? "";
    this.__fileId = facts.fileId ?? "";
    this.__alt = facts.alt ?? "";
  }

  $config() {
    return this.config("term", { extends: ElementNode });
  }

  static clone(node: TermNode): TermNode {
    return new TermNode(node.getFacts(), node.__key);
  }

  static importJSON(json: SerializedTermNode): TermNode {
    return new TermNode().updateFromJSON(json);
  }

  updateFromJSON(json: LexicalUpdateJSON<SerializedTermNode>): this {
    const node = super.updateFromJSON(json).getWritable();
    node.__definition = json.definition;
    node.__gloss = json.gloss ?? "";
    node.__fileId = json.fileId ?? "";
    node.__alt = json.alt ?? "";
    return node;
  }

  exportJSON(): SerializedTermNode {
    const node = this.getLatest();
    return {
      ...super.exportJSON(),
      definition: node.__definition,
      ...(node.__gloss !== "" ? { gloss: node.__gloss } : {}),
      ...(node.__fileId !== "" ? { fileId: node.__fileId, alt: node.__alt } : {}),
    };
  }

  createDOM(): HTMLElement {
    return buildDrawn({
      tag: "span",
      attributes: {
        class: glossaryStyles().termInline,
        "data-slot": "term",
        ...(this.__definition !== "" ? { title: this.__definition } : {}),
      },
    });
  }

  updateDOM(previous: this, dom: HTMLElement): boolean {
    if (previous.__definition !== this.__definition) {
      dom.title = this.__definition;
    }
    return false;
  }

  isInline(): true {
    return true;
  }

  canBeEmpty(): false {
    return false;
  }

  canInsertTextBefore(): false {
    return false;
  }

  canInsertTextAfter(): false {
    return false;
  }

  getFacts(): TermFacts {
    const node = this.getLatest();
    return {
      definition: node.__definition,
      ...(node.__gloss !== "" ? { gloss: node.__gloss } : {}),
      ...(node.__fileId !== "" ? { fileId: node.__fileId, alt: node.__alt } : {}),
    };
  }

  setFacts(facts: Partial<TermFacts>): this {
    const writable = this.getWritable();
    if (facts.definition !== undefined) writable.__definition = facts.definition;
    if (facts.gloss !== undefined) writable.__gloss = facts.gloss;
    if (facts.fileId !== undefined) writable.__fileId = facts.fileId;
    if (facts.alt !== undefined) writable.__alt = facts.alt;
    return writable;
  }

  /** Unwraps the term, leaving its text as plain text in the line. */
  unwrap(): void {
    for (const child of this.getChildren()) this.insertBefore(child);
    this.remove();
  }
}

export function $isTermNode(node: LexicalNode | null | undefined): node is TermNode {
  return node instanceof TermNode;
}

/** Finds the enclosing `TermNode` of `node`, if any. */
export function $termOf(node: LexicalNode | null | undefined): TermNode | null {
  for (let current = node ?? null; current !== null; current = current.getParent()) {
    if ($isTermNode(current)) return current;
  }
  return null;
}

/** Collects every `TermNode` in the active editor document in reading order. */
export function $documentTerms(): GlossaryEntry[] {
  const found: GlossaryEntry[] = [];
  for (const { node } of $dfs()) {
    if ($isTermNode(node)) {
      found.push({ words: node.getTextContent().trim(), ...node.getFacts() });
    }
  }
  return found;
}

function $holdsTerms(node: LexicalNode | null): node is ElementNode {
  return (
    $isParagraphNode(node) || $isHeadingNode(node) || $isQuoteNode(node) || $isListItemNode(node)
  );
}

function $definedBefore(words: string): TermFacts | null {
  const key = termKey(words);
  for (const { node } of $dfs()) {
    if (
      $isTermNode(node) &&
      node.getFacts().definition !== "" &&
      termKey(node.getTextContent()) === key
    ) {
      return node.getFacts();
    }
  }
  return null;
}

/**
 * Wraps the current text selection in a `TermNode` (or returns the enclosing
 * term if the selection is already inside one). Reuses an existing definition
 * if the same term was already defined earlier in the document.
 */
export function $defineSelection(): TermNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const within = $termOf(selection.anchor.getNode()) ?? $termOf(selection.focus.getNode());
  if (within !== null) return within;
  if (selection.isCollapsed()) return null;
  const parent = selection.anchor.getNode().getParent();
  if (!$holdsTerms(parent)) return null;
  let run: TextNode[] = [];
  for (const node of selection.extract()) {
    if (!$isTextNode(node) || !parent.is(node.getParent())) continue;
    const previous = run.at(-1);
    if (previous !== undefined && !previous.getNextSibling()?.is(node)) break;
    run.push(node);
  }
  const first = run[0];
  if (first !== undefined) {
    const lead = first.getTextContent().length;
    const kept = first.getTextContent().trimStart().length;
    if (kept === 0) run = run.slice(1);
    else if (kept < lead) run[0] = first.splitText(lead - kept)[1] ?? first;
  }
  const last = run.at(-1);
  if (last !== undefined) {
    const text = last.getTextContent();
    const kept = text.trimEnd().length;
    if (kept === 0) run = run.slice(0, -1);
    else if (kept < text.length) run[run.length - 1] = last.splitText(kept)[0] ?? last;
  }
  const start = run[0];
  if (start === undefined) return null;
  const words = run.map((n) => n.getTextContent()).join("");
  const term = new TermNode($definedBefore(words) ?? { definition: "" });
  start.insertBefore(term);
  term.append(...run);
  term.select(0, term.getChildrenSize());
  return term;
}

// ---------------------------------------------------------------------------
// Term editor plugin & reader popover
// ---------------------------------------------------------------------------

const OPEN_TERM_EDITOR_COMMAND: LexicalCommand<NodeKey | undefined> =
  createCommand("OPEN_TERM_EDITOR");

function TermPanelPlugin() {
  const editor = useLexicalEditor();
  const editable = useLexicalEditable();
  const messages = useArcMessages(ENGLISH);
  const cls = glossaryStyles();
  const defId = createUniqueId();
  const glossId = createUniqueId();
  const [activeKey, setActiveKey] = createSignal<NodeKey | null>(null, { ownedWrite: true });
  const [words, setWords] = createSignal("", { ownedWrite: true });
  const [definition, setDefinition] = createSignal("", { ownedWrite: true });
  const [gloss, setGloss] = createSignal("", { ownedWrite: true });
  // Remembers a term the reader just closed so returning focus to the editor
  // does not immediately reopen the dialog while the caret still touches it.
  let dismissedKey: NodeKey | null = null;

  function loadTerm(term: TermNode): void {
    const facts = term.getFacts();
    setActiveKey(term.getKey());
    setWords(term.getTextContent().trim());
    setDefinition(facts.definition);
    setGloss(facts.gloss ?? "");
  }

  useRegistration(() =>
    mergeRegister(
      editor.registerCommand(
        OPEN_TERM_EDITOR_COMMAND,
        (key) => {
          if (!editable()) return false;
          dismissedKey = null;
          editor.getEditorState().read(() => {
            const node = key === undefined ? null : $getNodeByKey(key);
            if ($isTermNode(node)) {
              loadTerm(node);
              return;
            }
            const sel = $getSelection();
            if (!$isRangeSelection(sel)) return;
            const term = $termOf(sel.anchor.getNode()) ?? $termOf(sel.focus.getNode());
            if (term !== null) loadTerm(term);
          });
          return true;
        },
        COMMAND_PRIORITY_NORMAL,
      ),
      editor.registerUpdateListener(({ editorState }) => {
        if (!editable()) {
          dismissedKey = null;
          setActiveKey(null);
          return;
        }
        editorState.read(() => {
          const sel = $getSelection();
          if (!$isRangeSelection(sel)) {
            dismissedKey = null;
            setActiveKey(null);
            return;
          }
          const term = $termOf(sel.anchor.getNode());
          if (term === null) {
            dismissedKey = null;
            setActiveKey(null);
            return;
          }
          if (term.getKey() === dismissedKey) return;
          dismissedKey = null;
          loadTerm(term);
        });
      }),
    ),
  );

  function updateFacts(patch: Partial<TermFacts>): void {
    const key = activeKey();
    if (key === null) return;
    if (patch.definition !== undefined) setDefinition(patch.definition);
    if (patch.gloss !== undefined) setGloss(patch.gloss);
    editor.update(
      () => {
        const node = $getNodeByKey(key);
        if ($isTermNode(node)) node.setFacts(patch);
      },
      { tag: SKIP_DOM_SELECTION_TAG },
    );
  }

  function close(): void {
    const key = activeKey();
    if (key === null) return;
    dismissedKey = key;
    setActiveKey(null);
    editor.update(() => {
      const node = $getNodeByKey(key);
      if (!$isTermNode(node)) return;
      if (node.getFacts().definition.trim() === "") {
        node.unwrap();
      } else {
        node.selectNext(0, 0);
      }
    });
    editor.focus();
  }

  function unwrapActive(): void {
    const key = activeKey();
    if (key === null) return;
    dismissedKey = null;
    setActiveKey(null);
    editor.update(() => {
      const node = $getNodeByKey(key);
      if ($isTermNode(node)) node.unwrap();
    });
    editor.focus();
  }

  return (
    <ResponsiveOverlay
      heading={words() === "" ? "Define term" : `Term: ${words()}`}
      open={activeKey() !== null}
      onOpenChange={(next: boolean) => {
        if (!next) close();
      }}
      footer={
        <>
          <Button variant="ghost" size="sm" onPress={unwrapActive}>
            Remove term
          </Button>
          <Button size="sm" onPress={close}>
            {messages().done}
          </Button>
        </>
      }
    >
      <div class={cls.form} data-slot="term-editor">
        <Field>
          <FieldLabel for={defId}>Definition</FieldLabel>
          <Textarea
            id={defId}
            rows={3}
            dir="auto"
            autoFocus
            value={definition()}
            placeholder="What this term means in this document"
            onInput={(e: Event) =>
              updateFacts({ definition: (e.currentTarget as HTMLTextAreaElement).value })
            }
          />
        </Field>
        <Field>
          <FieldLabel for={glossId}>Translation or gloss (optional)</FieldLabel>
          <Input
            id={glossId}
            dir="auto"
            value={gloss()}
            placeholder="Term in another language"
            onInput={(e: Event) =>
              updateFacts({ gloss: (e.currentTarget as HTMLInputElement).value })
            }
          />
        </Field>
      </div>
    </ResponsiveOverlay>
  );
}

export interface TermPopoverProps {
  entry: GlossaryEntry;
  children: Child;
  onSpeak?: (words: string) => void;
}

/** Reader-facing inline term with an accessible definition popover and optional speak button. */
export function TermPopover(props: TermPopoverProps) {
  const media = useEditorMedia();
  const cls = glossaryStyles();
  function imageSrc(): string | undefined {
    return props.entry.fileId ? media().fileUrl?.(props.entry.fileId) : undefined;
  }
  return (
    <Popover>
      <PopoverTrigger
        render={(trigger: TriggerRender) => (
          <button
            {...trigger.props}
            ref={trigger.ref}
            type="button"
            class={cls.termTrigger}
            data-slot="term-trigger"
          >
            {props.children}
          </button>
        )}
      />
      <PopoverContent data-slot="term-popover">
        <div class={cls.popoverBody} dir="auto">
          <div class={cls.popoverHead}>
            <div>
              <div class={cls.popoverWord}>{props.entry.words}</div>
              <Show when={(props.entry.gloss ?? "") !== ""}>
                <div class={cls.popoverGloss}>{props.entry.gloss}</div>
              </Show>
            </div>
            <Show when={props.onSpeak !== undefined}>
              <IconButton
                size="sm"
                variant="ghost"
                label={`Pronounce ${props.entry.words}`}
                onPress={() => props.onSpeak?.(props.entry.words)}
              >
                <Volume2 />
              </IconButton>
            </Show>
          </div>
          <p class={cls.popoverDef}>{props.entry.definition}</p>
          <Show when={imageSrc() !== undefined}>
            <div class={cls.popoverPic}>
              <Image src={imageSrc() ?? ""} alt={props.entry.alt ?? ""} aspectRatio={4 / 3} />
            </div>
          </Show>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ---------------------------------------------------------------------------
// Glossary block
// ---------------------------------------------------------------------------

export interface GlossaryListProps {
  entries: readonly GlossaryEntry[];
  title?: string;
  emptyText?: string;
  onSpeak?: (words: string) => void;
}

/** Displays a document's deduplicated, locale-sorted glossary entries. */
export function GlossaryList(props: GlossaryListProps) {
  const media = useEditorMedia();
  const cls = glossaryStyles();
  return (
    <section
      class={cls.glossaryCard}
      aria-label={props.title ?? "Glossary"}
      data-slot="editor-glossary"
    >
      <div class={cls.glossaryHeader}>
        <BookA aria-hidden="true" />
        <span>{props.title ?? "Glossary"}</span>
      </div>
      <Show
        when={props.entries.length > 0}
        fallback={
          <p class={cls.empty}>
            {props.emptyText ?? "Define words in the document to populate this glossary."}
          </p>
        }
      >
        <dl class={cls.dl}>
          <For each={props.entries}>
            {(entry) => {
              function src(): string | undefined {
                return entry.fileId ? media().fileUrl?.(entry.fileId) : undefined;
              }
              return (
                <div class={cls.entry} dir="auto" data-slot="glossary-entry">
                  <dt class={cls.dt}>
                    <bdi>{entry.words}</bdi>
                    <Show when={(entry.gloss ?? "") !== ""}>
                      <span class={cls.popoverGloss}>
                        <bdi>{entry.gloss}</bdi>
                      </span>
                    </Show>
                    <Show when={props.onSpeak !== undefined}>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={`Pronounce ${entry.words}`}
                        onPress={() => props.onSpeak?.(entry.words)}
                      >
                        <Volume2 />
                      </IconButton>
                    </Show>
                  </dt>
                  <dd class={cls.dd} data-slot="glossary-def">
                    {entry.definition}
                  </dd>
                  <Show when={src() !== undefined}>
                    <dd class={cls.popoverPic}>
                      <Image src={src() ?? ""} alt={entry.alt ?? ""} aspectRatio={4 / 3} />
                    </dd>
                  </Show>
                </div>
              );
            }}
          </For>
        </dl>
      </Show>
    </section>
  );
}

interface GlossaryBlockViewProps {
  nodeKey: NodeKey;
}

function GlossaryBlockView(props: GlossaryBlockViewProps) {
  const editor = useLexicalEditor();
  const locale = useLocale();
  const [selected] = useLexicalNodeSelection(props.nodeKey);
  const [terms, setTerms] = createSignal<GlossaryEntry[]>(
    editor.getEditorState().read(() => $documentTerms()),
    { ownedWrite: true },
  );

  useRegistration(() =>
    editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
      const next = editorState.read(() => $documentTerms());
      setTerms((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }),
  );

  return (
    <div class={selected() ? documentStyles().blockSelected : undefined}>
      <GlossaryList entries={glossaryOf(terms(), locale().locale)} />
    </div>
  );
}

/** Glossary block stored as `{ type: "glossary" }`, auto-populated from document `TermNode`s. */
export class GlossaryNode extends DecoratorNode<Decoration> {
  $config() {
    return this.config("glossary", { extends: DecoratorNode });
  }

  static clone(node: GlossaryNode): GlossaryNode {
    return new GlossaryNode(node.__key);
  }

  static importJSON(json: SerializedLexicalNode): GlossaryNode {
    return new GlossaryNode().updateFromJSON(json);
  }

  createDOM(): HTMLElement {
    return buildDrawn({ tag: "div" });
  }

  updateDOM(): boolean {
    return false;
  }

  isInline(): false {
    return false;
  }

  decorate(): Decoration {
    return (node) => <GlossaryBlockView nodeKey={node().getKey()} />;
  }
}

export function $createGlossaryNode(): GlossaryNode {
  return new GlossaryNode();
}

export function $isGlossaryNode(node: LexicalNode | null | undefined): node is GlossaryNode {
  return node instanceof GlossaryNode;
}

export interface GlossaryExtensionOptions {
  /** Optional pronunciation callback shown beside terms in the reader popover & glossary. */
  onSpeak?: (words: string) => void;
}

const GLOSSARY_MARKDOWN: ElementTransformer = {
  type: "element",
  dependencies: [GlossaryNode],
  export: (node) => ($isGlossaryNode(node) ? "<div data-glossary></div>" : null),
  regExp: /^<div\s+data-glossary\s*><\/div>$/,
  replace: (parent) => {
    parent.replace($createGlossaryNode());
  },
};

/**
 * Glossary & inline terms extension: wraps selected text with definitions,
 * optional translations/images, reader popovers, and a live locale-sorted
 * glossary block.
 */
export function glossaryExtension(options: GlossaryExtensionOptions = {}): EditorExtension {
  return defineEditorExtension({
    name: "arc/glossary",
    nodes: [TermNode, GlossaryNode],
    markdown: [GLOSSARY_MARKDOWN],
    commands: [
      {
        id: "glossary",
        label: "Glossary",
        group: (messages) => messages.layoutBlocks,
        icon: () => <BookA />,
        keywords: ["glossary", "terms", "vocabulary", "definitions"],
        places: ["slash", "insert", "picker"],
        run: (editor: LexicalEditor) => {
          editor.update(() => {
            $insertBlock($createGlossaryNode());
          });
        },
      },
    ],
    floating: [
      {
        id: "term",
        label: "Define term",
        icon: () => <BookOpen />,
        run: (editor: LexicalEditor) => {
          let key: NodeKey | undefined;
          editor.update(
            () => {
              key = $defineSelection()?.getKey();
            },
            {
              onUpdate: () => {
                if (key !== undefined) editor.dispatchCommand(OPEN_TERM_EDITOR_COMMAND, key);
              },
            },
          );
        },
      },
    ],
    plugins: [TermPanelPlugin],
    render: {
      term: (node, scope) => {
        const entry = termEntryFromStored(node);
        if (scope.editing || entry.definition.trim() === "") {
          return (
            <span class={glossaryStyles().termInline} data-slot="term">
              {scope.children(node)}
            </span>
          );
        }
        return (
          <TermPopover entry={entry} onSpeak={options.onSpeak}>
            {scope.children(node)}
          </TermPopover>
        );
      },
      glossary: (_node, scope) => {
        const raw = scope.nodesOf("term").map(termEntryFromStored);
        return <GlossaryList entries={glossaryOf(raw, scope.locale)} onSpeak={options.onSpeak} />;
      },
    },
  });
}
