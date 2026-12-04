import { For, Show, createSignal, createUniqueId, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import {
  type Decoration,
  useLexicalEditable,
  useLexicalEditor,
  useLexicalNodeSelection,
} from "@barqjs/lexical";
import { useLocale } from "@barqjs/aria/i18n";
import { Asterisk } from "@barqjs/lucide/icons/asterisk";
import { CornerDownLeft } from "@barqjs/lucide/icons/corner-down-left";
import { Button } from "@barqjs/ui/button";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { Textarea } from "@barqjs/ui/textarea";
import type { TextMatchTransformer } from "@lexical/markdown";
import {
  $createNodeSelection,
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  $setSelection,
  type DOMConversionMap,
  type DOMExportOutput,
  DecoratorNode,
  type EditorConfig,
  type LexicalEditor,
  type LexicalNode,
  type LexicalUpdateJSON,
  type NodeKey,
  SKIP_DOM_SELECTION_TAG,
  type SerializedLexicalNode,
  type Spread,
} from "lexical";

import { ENGLISH, ResponsiveOverlay, SegmentedControl, useArcMessages } from "@barqjs/arc";
import { arcLayer as arc } from "@barqjs/arc/style";
import {
  edge,
  fg,
  focus,
  gap,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import {
  CITATION_STYLES,
  type CitationStyle,
  EMPTY_SOURCE,
  type FootnoteSource,
  SOURCE_KINDS,
  type SourceKind,
  formatSource,
  normaliseSource,
} from "./citations.ts";
import { buildDrawn } from "./containers.tsx";
import { defineEditorExtension } from "./extension.ts";
import { documentStyles } from "./theme.ts";

/** A number set above the line, as a footnote's is. */
const raised = arc({ verticalAlign: "super", fontSize: "0.75em", lineHeight: "1" });

export const footnoteStyles = variants({
  slots: {
    // The number is the footnote's place among the document's, drawn by a
    // counter so it follows every footnote added, moved or taken out.
    mark: arc(raised, fg.link, type.medium, focus.visible, rounded.xs, {
      counterIncrement: "arc-footnote",
      paddingInline: "0.1em",
      cursor: "pointer",
      "&::after": { content: "counter(arc-footnote)" },
    }),
    reference: arc(raised, fg.link),
    form: arc(layout.column, gap[3]),
    citeGrid: arc(layout.column, gap[2], edge.top, { paddingBlockStart: space.x2_5 }),
    citeRow: arc({
      display: "grid",
      gap: space.x2,
      gridTemplateColumns: "repeat(auto-fit, minmax(min(8rem, 100%), 1fr))",
    }),
    citePreview: arc(surface.sunken, edge.all, rounded.sm, place.paddedStrip, type.xs),
    actions: arc(layout.row, layout.end, gap[2]),
    notes: arc(type.caption, fg.muted, edge.top, {
      marginBlockStart: space.x8,
      paddingBlockStart: space.x3,
    }),
    back: arc(fg.link, layout.inlineCentre, {
      marginInlineStart: space.x1,
      textDecorationLine: "none",
      verticalAlign: "middle",
      "& > svg": { width: "0.875em", height: "0.875em", flexShrink: "0" },
    }),
  },
});

export type FootnoteFields = {
  note: string;
  source?: unknown;
};

export type SerializedFootnoteNode = Spread<FootnoteFields, SerializedLexicalNode>;

/**
 * A footnote: a number in the line and the words it stands for, listed under
 * the document. One piece in the line, so the caret steps over it as over a
 * word, and its words are written in a popover from the number.
 */
export class FootnoteNode extends DecoratorNode<Decoration> {
  __note: string;
  /** A source the note cites, kept as it was written; the bibliography reads it. */
  __source: unknown;

  constructor(note = "", source: unknown = null, key?: NodeKey) {
    super(key);
    this.__note = note;
    this.__source = source;
  }

  $config() {
    return this.config("footnote", { extends: DecoratorNode });
  }

  static clone(node: FootnoteNode): FootnoteNode {
    return new FootnoteNode(node.__note, node.__source, node.__key);
  }

  static importJSON(json: SerializedFootnoteNode): FootnoteNode {
    return new FootnoteNode().updateFromJSON(json);
  }

  /** A note brought in from another document, as a Word file's are, marked with its words. */
  static importDOM(): DOMConversionMap {
    return {
      sup: (element: HTMLElement) =>
        element.hasAttribute("data-footnote")
          ? {
              conversion: () => ({
                node: new FootnoteNode(element.getAttribute("data-footnote") ?? ""),
              }),
              priority: 2,
            }
          : null,
    };
  }

  updateFromJSON(json: LexicalUpdateJSON<SerializedFootnoteNode>): this {
    const node = super.updateFromJSON(json).getWritable();
    node.__note = typeof json.note === "string" ? json.note : "";
    node.__source = json.source ?? null;
    return node;
  }

  exportJSON(): SerializedFootnoteNode {
    const node = this.getLatest();
    return {
      ...super.exportJSON(),
      note: node.__note,
      ...(node.__source === null || node.__source === undefined ? {} : { source: node.__source }),
    };
  }

  exportDOM(): DOMExportOutput {
    return { element: buildDrawn({ tag: "sup", attributes: { "data-footnote": this.getNote() } }) };
  }

  createDOM(config: EditorConfig): HTMLElement {
    const theme = config.theme.footnote;
    return buildDrawn({
      tag: "span",
      attributes: {
        "data-slot": "footnote",
        ...(typeof theme === "string" && theme !== "" ? { class: theme } : {}),
      },
    });
  }

  updateDOM(): boolean {
    return false;
  }

  isInline(): true {
    return true;
  }

  getNote(): string {
    return this.getLatest().__note;
  }

  getSource(): unknown {
    return this.getLatest().__source;
  }

  setNote(note: string): this {
    const writable = this.getWritable();
    writable.__note = note;
    return writable;
  }

  setSource(source: unknown): this {
    const writable = this.getWritable();
    writable.__source = source;
    return writable;
  }

  decorate(): Decoration<this> {
    return (node) => (
      <FootnoteMark nodeKey={node().getKey()} note={node().__note} source={node().__source} />
    );
  }
}

export function $createFootnoteNode(note = ""): FootnoteNode {
  return new FootnoteNode(note);
}

export function $isFootnoteNode(node: LexicalNode | null | undefined): node is FootnoteNode {
  return node instanceof FootnoteNode;
}

/**
 * Adds a footnote after the words chosen, or at the caret, and chooses it so
 * its words are written next.
 */
export function $insertFootnote(): FootnoteNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  if (!selection.isCollapsed()) {
    const end = selection.isBackward() ? selection.anchor : selection.focus;
    const { key, offset, type: kind } = end;
    selection.anchor.set(key, offset, kind);
    selection.focus.set(key, offset, kind);
  }
  const node = $createFootnoteNode();
  selection.insertNodes([node]);
  const chosen = $createNodeSelection();
  chosen.add(node.getKey());
  $setSelection(chosen);
  return node;
}

/** A footnote left without words or a source is not kept; the caret goes where it was. */
function $settle(key: NodeKey): void {
  const node = $getNodeByKey(key);
  if (!$isFootnoteNode(node)) return;
  const kept = node.getNote().trim() !== "" || (node.getSource() ?? null) !== null;
  if (kept) {
    node.selectNext(0, 0);
    return;
  }
  const previous = node.getPreviousSibling();
  node.remove();
  if (previous !== null) previous.selectEnd();
}

interface FootnoteMarkProps {
  nodeKey: NodeKey;
  note: string;
  source: unknown;
}

function FootnoteMark(props: FootnoteMarkProps) {
  const editor = useLexicalEditor();
  const editable = useLexicalEditable();
  const messages = useArcMessages(ENGLISH);
  const locale = useLocale();
  const cls = footnoteStyles();
  const id = createUniqueId();
  const [selected, setSelected] = useLexicalNodeSelection(props.nodeKey);
  const [draft, setDraft] = createSignal("", { ownedWrite: true });
  const [sourceDraft, setSourceDraft] = createSignal<FootnoteSource | null>(null, {
    ownedWrite: true,
  });
  const [dismissed, setDismissed] = createSignal(false, { ownedWrite: true });
  function open(): boolean {
    return editable() && selected() && !dismissed();
  }
  function write(note: string): void {
    setDraft(note);
    editor.update(
      () => {
        const node = $getNodeByKey(props.nodeKey);
        if ($isFootnoteNode(node)) node.setNote(note);
      },
      { tag: SKIP_DOM_SELECTION_TAG },
    );
  }
  function writeSource(next: FootnoteSource | null): void {
    setSourceDraft(next);
    const keep =
      next !== null &&
      (next.authors.trim() !== "" || next.title.trim() !== "" || next.url.trim() !== "")
        ? next
        : null;
    editor.update(
      () => {
        const node = $getNodeByKey(props.nodeKey);
        if ($isFootnoteNode(node)) node.setSource(keep);
      },
      { tag: SKIP_DOM_SELECTION_TAG },
    );
  }
  function patchSource(patch: Partial<FootnoteSource>): void {
    writeSource({ ...(sourceDraft() ?? EMPTY_SOURCE), ...patch });
  }
  function close(): void {
    setDismissed(true);
    editor.update(() => $settle(props.nodeKey));
    editor.focus();
  }
  function remove(): void {
    editor.update(() => {
      const node = $getNodeByKey(props.nodeKey);
      const previous = node?.getPreviousSibling() ?? null;
      node?.remove();
      previous?.selectEnd();
    });
    editor.focus();
  }
  return (
    <ResponsiveOverlay
      heading={messages().footnote}
      desktop="popover"
      open={open()}
      onOpenChange={(next: boolean) => {
        if (next) {
          setDraft(untrack(() => props.note));
          setSourceDraft(untrack(() => normaliseSource(props.source)));
          setDismissed(false);
          setSelected(true);
        } else if (untrack(open)) close();
      }}
      trigger={
        <button
          type="button"
          class={arc(cls.mark, selected() ? documentStyles().blockSelected : undefined)}
          data-slot="footnote-mark"
          data-selected={selected() ? "" : undefined}
          aria-label={
            props.note === "" ? messages().footnote : `${messages().footnote}: ${props.note}`
          }
          onPointerDown={(event: PointerEvent) => event.preventDefault()}
        />
      }
      footer={
        <>
          <Button variant="ghost" size="sm" onPress={remove}>
            {messages().removeFootnote}
          </Button>
          <Button size="sm" onPress={close}>
            {messages().done}
          </Button>
        </>
      }
    >
      <div class={cls.form}>
        <Field>
          <FieldLabel for={id}>{messages().footnote}</FieldLabel>
          <Textarea
            id={id}
            dir="auto"
            rows={3}
            maxLength={2000}
            autoFocus
            value={draft()}
            placeholder={messages().footnoteHint}
            onInput={(event: Event) => write((event.currentTarget as HTMLTextAreaElement).value)}
          />
        </Field>
        <Show
          when={sourceDraft() !== null}
          fallback={
            <div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onPress={() => setSourceDraft({ ...EMPTY_SOURCE })}
              >
                Cite a source (APA / MLA / Chicago)
              </Button>
            </div>
          }
        >
          <div class={cls.citeGrid} data-slot="footnote-citation-editor">
            <div class={cls.citeRow}>
              <SegmentedControl
                size="sm"
                aria-label="Citation style"
                value={sourceDraft()?.style ?? "apa"}
                onChange={(v: string) => patchSource({ style: v as CitationStyle })}
                items={CITATION_STYLES.map((s) => ({ value: s, label: s.toUpperCase() }))}
              />
              <SegmentedControl
                size="sm"
                aria-label="Source kind"
                value={sourceDraft()?.kind ?? "book"}
                onChange={(v: string) => patchSource({ kind: v as SourceKind })}
                items={SOURCE_KINDS.map((k) => ({
                  value: k,
                  label: k === "book" ? "Book" : k === "article" ? "Article" : "Web",
                }))}
              />
            </div>
            <Input
              aria-label="Authors"
              placeholder="Authors (Last, First; Last, First)"
              dir="auto"
              value={sourceDraft()?.authors ?? ""}
              onInput={(e: Event) =>
                patchSource({ authors: (e.currentTarget as HTMLInputElement).value })
              }
            />
            <Input
              aria-label="Title"
              placeholder="Title"
              dir="auto"
              value={sourceDraft()?.title ?? ""}
              onInput={(e: Event) =>
                patchSource({ title: (e.currentTarget as HTMLInputElement).value })
              }
            />
            <div class={cls.citeRow}>
              <Input
                aria-label="Publisher or journal"
                placeholder="Publisher / journal / site"
                dir="auto"
                value={sourceDraft()?.container ?? ""}
                onInput={(e: Event) =>
                  patchSource({ container: (e.currentTarget as HTMLInputElement).value })
                }
              />
              <Input
                aria-label="Date"
                placeholder="YYYY or YYYY-MM-DD"
                dir="ltr"
                value={sourceDraft()?.date ?? ""}
                onInput={(e: Event) =>
                  patchSource({ date: (e.currentTarget as HTMLInputElement).value })
                }
              />
            </div>
            <div class={cls.citeRow}>
              <Input
                aria-label="Pages"
                placeholder="Pages (e.g. 14-28)"
                dir="ltr"
                value={sourceDraft()?.pages ?? ""}
                onInput={(e: Event) =>
                  patchSource({ pages: (e.currentTarget as HTMLInputElement).value })
                }
              />
              <Input
                aria-label="URL"
                placeholder="https://…"
                dir="ltr"
                value={sourceDraft()?.url ?? ""}
                onInput={(e: Event) =>
                  patchSource({ url: (e.currentTarget as HTMLInputElement).value })
                }
              />
            </div>
            <Show
              when={
                sourceDraft() !== null &&
                (sourceDraft()?.authors.trim() !== "" || sourceDraft()?.title.trim() !== "")
              }
            >
              <p class={cls.citePreview} data-slot="footnote-citation-preview">
                <For each={formatSource(sourceDraft() ?? EMPTY_SOURCE, locale().locale)}>
                  {(run) => (
                    <Show when={run.italic === true} fallback={run.text}>
                      <i>{run.text}</i>
                    </Show>
                  )}
                </For>
              </p>
            </Show>
            <div>
              <Button type="button" size="sm" variant="ghost" onPress={() => writeSource(null)}>
                Clear citation
              </Button>
            </div>
          </div>
        </Show>
      </div>
    </ResponsiveOverlay>
  );
}

/** Pandoc's inline note, `^[words]`, read and written as a footnote. */
const FOOTNOTE_MARKDOWN: TextMatchTransformer = {
  type: "text-match",
  dependencies: [FootnoteNode],
  export: (node) =>
    $isFootnoteNode(node) ? `^[${node.getNote().replace(/[\\\]]/g, "\\$&")}]` : null,
  importRegExp: /\^\[((?:[^\]\\]|\\.)*)\]/,
  regExp: /\^\[((?:[^\]\\]|\\.)*)\]$/,
  replace: (node, match) => {
    node.replace($createFootnoteNode((match[1] ?? "").replace(/\\(.)/g, "$1")));
  },
  trigger: "]",
};

interface LinkedProps {
  text: string;
}

interface LinkedPart {
  text: string;
  link: boolean;
}

/** Words in a note, with each web address in it a link. */
function Linked(props: LinkedProps) {
  function parts(): LinkedPart[] {
    return props.text
      .split(/(https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/u)
      .map((text, index) => ({ text, link: index % 2 === 1 }));
  }
  return (
    <For each={parts()}>
      {(part: LinkedPart) =>
        part.link ? (
          <a href={part.text} rel="noopener noreferrer" target="_blank">
            {part.text}
          </a>
        ) : (
          part.text
        )
      }
    </For>
  );
}

function insertFootnote(editor: LexicalEditor): void {
  editor.update(() => void $insertFootnote());
}

/**
 * Footnotes: a number in the line, numbered in reading order, and its words
 * written in a popover from it; Mod+Alt+F or the button over selected text
 * adds one. The renderer lists them under the document, each linking to its
 * place in the text and back. Markdown writes Pandoc's `^[note]`, and a Word
 * document's footnotes come in as footnotes.
 */
export const footnoteExtension = defineEditorExtension({
  name: "arc/footnote",
  nodes: [FootnoteNode],
  keys: [{ keys: "Mod+Alt+f", run: () => $insertFootnote() !== null }],
  commands: [
    {
      id: "footnote",
      label: (messages) => messages.footnote,
      icon: () => <Asterisk />,
      keywords: ["note", "reference", "citation"],
      places: ["slash"],
      run: insertFootnote,
    },
  ],
  floating: [
    {
      id: "footnote",
      label: (messages) => messages.addFootnote,
      icon: () => <Asterisk />,
      shortcut: "Mod+Alt+F",
      run: insertFootnote,
    },
  ],
  markdown: [FOOTNOTE_MARKDOWN],
  render: {
    footnote: (node, scope) => {
      const number = scope.formatNumber(scope.ordinal(node));
      if (scope.editing) {
        return (
          <span data-slot="footnote">
            <span class={footnoteStyles().mark} />
          </span>
        );
      }
      return (
        <sup class={footnoteStyles().reference} data-slot="footnote">
          <a
            href={`#${scope.id}-note-${number}`}
            id={`${scope.id}-ref-${number}`}
            aria-label={scope.messages.footnoteReference(number)}
          >
            {number}
          </a>
        </sup>
      );
    },
  },
  renderEnd: (scope) => {
    const notes = scope.nodesOf("footnote");
    const cls = footnoteStyles();
    return (
      <Show when={notes.length > 0}>
        <section class={cls.notes} aria-label={scope.messages.footnotes} data-slot="footnotes">
          <ol start={scope.footnoteOffset + 1}>
            <For each={notes}>
              {(note, index: () => number) => {
                const number = scope.formatNumber(scope.footnoteOffset + index() + 1);
                const text = typeof note.note === "string" ? note.note : "";
                const source = normaliseSource(note.source);
                const runs = source !== null ? formatSource(source, scope.locale) : [];
                return (
                  <li id={`${scope.id}-note-${number}`} dir="auto">
                    <Show when={runs.length > 0}>
                      <For each={runs}>
                        {(run) => (
                          <Show when={run.italic === true} fallback={run.text}>
                            <i>{run.text}</i>
                          </Show>
                        )}
                      </For>
                      <Show when={text !== ""}> </Show>
                    </Show>
                    <Show when={text !== ""}>
                      <Linked text={text} />
                    </Show>
                    <a
                      class={cls.back}
                      href={`#${scope.id}-ref-${number}`}
                      aria-label={scope.messages.backToReference(number)}
                    >
                      <CornerDownLeft aria-hidden="true" />
                    </a>
                  </li>
                );
              }}
            </For>
          </ol>
        </section>
      </Show>
    );
  },
});
