import { For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { type Decoration, useLexicalEditor, useLexicalNodeSelection } from "@barqjs/lexical";
import { BookMarked } from "@barqjs/lucide/icons/book-marked";
import type { ElementTransformer } from "@lexical/markdown";
import { $dfs } from "@lexical/utils";
import {
  DecoratorNode,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
} from "lexical";

import {
  arcLayer as arc,
  fg,
  gap,
  glyph,
  layout,
  place,
  plainList,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import {
  type Bibliography,
  type CitationRun,
  type CitationStyle,
  type FootnoteSource,
  bibliographyOf,
  normaliseSource,
} from "./citations.ts";
import { $insertBlock } from "./commands.ts";
import { buildDrawn } from "./containers.tsx";
import { type EditorExtension, defineEditorExtension } from "./extension.ts";
import { $isFootnoteNode } from "./footnote.tsx";
import { useRegistration } from "./hooks.ts";
import { blockGap, documentStyles } from "./theme.ts";

export {
  type Bibliography,
  CITATION_STYLES,
  type CitationRun,
  type CitationStyle,
  EMPTY_SOURCE,
  type FootnoteSource,
  SOURCE_KINDS,
  type SourceKind,
  bibliographyOf,
  documentSources,
  footnoteCount,
  formatReference,
  formatSource,
  isFootnoteSource,
  normaliseSource,
  sourceText,
} from "./citations.ts";

export const bibliographyStyles = variants({
  slots: {
    card: arc(surface.card, layout.column, gap[3], place.padded, blockGap),
    header: arc(layout.row, gap[2], type.label, glyph.sm),
    list: arc(plainList, layout.column, gap[2], type.sm),
    item: arc({
      paddingInlineStart: space.x6,
      textIndent: `calc(-1 * ${space.x6})`,
      lineHeight: "1.6",
    }),
    empty: arc(type.meta, fg.muted),
  },
});

const HEADINGS: Readonly<Record<CitationStyle, string>> = {
  apa: "References",
  mla: "Works Cited",
  chicago: "Bibliography",
};

export interface CitationRunsProps {
  runs: readonly CitationRun[];
}

/** Renders formatted citation runs with proper italics. */
export function CitationRuns(props: CitationRunsProps) {
  return (
    <For each={props.runs}>
      {(run) => (
        <Show when={run.italic === true} fallback={run.text}>
          <i>{run.text}</i>
        </Show>
      )}
    </For>
  );
}

export interface BibliographyListProps {
  bibliography: Bibliography | null;
  emptyText?: string;
}

/** Renders a styled hanging-indent bibliography (`References`, `Works Cited`, or `Bibliography`). */
export function BibliographyList(props: BibliographyListProps) {
  const cls = bibliographyStyles();
  return (
    <section
      class={cls.card}
      aria-label={props.bibliography ? HEADINGS[props.bibliography.style] : "Bibliography"}
      data-slot="editor-bibliography"
    >
      <div class={cls.header}>
        <BookMarked aria-hidden="true" />
        <span>{props.bibliography ? HEADINGS[props.bibliography.style] : "Bibliography"}</span>
      </div>
      <Show
        when={props.bibliography !== null && props.bibliography.entries.length > 0}
        fallback={
          <p class={cls.empty}>
            {props.emptyText ??
              "Add a source citation to any footnote to build this reference list."}
          </p>
        }
      >
        <ul class={cls.list} data-slot="bibliography-list">
          <For each={props.bibliography?.entries ?? []}>
            {(runs) => (
              <li class={cls.item} dir="auto" data-slot="bibliography-entry">
                <CitationRuns runs={runs} />
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}

function $editorSources(): FootnoteSource[] {
  const found: FootnoteSource[] = [];
  for (const { node } of $dfs()) {
    if ($isFootnoteNode(node)) {
      const parsed = normaliseSource(node.getSource());
      if (parsed !== null) found.push(parsed);
    }
  }
  return found;
}

interface NodeKeyProps {
  nodeKey: NodeKey;
}

function BibliographyBlockView(props: NodeKeyProps) {
  const editor = useLexicalEditor();
  const locale = useLocale();
  const [selected] = useLexicalNodeSelection(props.nodeKey);
  const [sources, setSources] = createSignal<FootnoteSource[]>(
    editor.getEditorState().read(() => $editorSources()),
    { ownedWrite: true },
  );

  useRegistration(() =>
    editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves }) => {
      if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
      const next = editorState.read(() => $editorSources());
      setSources((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }),
  );

  return (
    <div class={selected() ? documentStyles().blockSelected : undefined}>
      <BibliographyList bibliography={bibliographyOf(sources(), locale().locale)} />
    </div>
  );
}

/** Bibliography block stored as `{ type: "bibliography" }`, auto-populated from cited footnotes. */
export class BibliographyNode extends DecoratorNode<Decoration> {
  $config() {
    return this.config("bibliography", { extends: DecoratorNode });
  }

  static clone(node: BibliographyNode): BibliographyNode {
    return new BibliographyNode(node.__key);
  }

  static importJSON(json: SerializedLexicalNode): BibliographyNode {
    return new BibliographyNode().updateFromJSON(json);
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
    return (node) => <BibliographyBlockView nodeKey={node().getKey()} />;
  }
}

export function $createBibliographyNode(): BibliographyNode {
  return new BibliographyNode();
}

export function $isBibliographyNode(
  node: LexicalNode | null | undefined,
): node is BibliographyNode {
  return node instanceof BibliographyNode;
}

const BIBLIOGRAPHY_MARKDOWN: ElementTransformer = {
  type: "element",
  dependencies: [BibliographyNode],
  export: (node) => ($isBibliographyNode(node) ? "<div data-bibliography></div>" : null),
  regExp: /^<div\s+data-bibliography\s*><\/div>$/,
  replace: (parent) => {
    parent.replace($createBibliographyNode());
  },
};

/**
 * Bibliography extension: collects cited footnote sources anywhere in the
 * document and renders a deduplicated, locale-sorted reference list in the
 * document's dominant citation style (APA, MLA, or Chicago).
 */
export const bibliographyExtension: EditorExtension = defineEditorExtension({
  name: "arc/bibliography",
  nodes: [BibliographyNode],
  markdown: [BIBLIOGRAPHY_MARKDOWN],
  commands: [
    {
      id: "bibliography",
      label: "Bibliography",
      group: (messages) => messages.layoutBlocks,
      icon: () => <BookMarked />,
      keywords: ["bibliography", "references", "citations", "works cited", "apa", "mla", "chicago"],
      places: ["slash", "insert", "picker"],
      run: (editor: LexicalEditor) => {
        editor.update(() => {
          $insertBlock($createBibliographyNode());
        });
      },
    },
  ],
  render: {
    bibliography: (_node, scope) => {
      const sources = scope
        .nodesOf("footnote")
        .map((n) => normaliseSource(n.source))
        .filter((s): s is FootnoteSource => s !== null);
      return <BibliographyList bibliography={bibliographyOf(sources, scope.locale)} />;
    },
  },
});
