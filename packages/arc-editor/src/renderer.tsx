import { type Child, For, Show, createMemo, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { type JSX, dynamic } from "@barqjs/web";
import {
  IS_BOLD,
  IS_CODE,
  IS_HIGHLIGHT,
  IS_ITALIC,
  IS_STRIKETHROUGH,
  IS_SUBSCRIPT,
  IS_SUPERSCRIPT,
  IS_UNDERLINE,
  type ElementFormatType,
  type SerializedEditorState,
} from "lexical";

import { TableCellHeaderStates } from "@lexical/table";

import { CodeBlock } from "@barqjs/arc-code";
import { type ArcMessages, ENGLISH, useArcMessages } from "@barqjs/arc";
import { Link } from "@barqjs/arc";
import { proseStyles } from "@barqjs/arc";
import { arcLayer as arc, layout, space } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import { type BlockDefinition, storedBlockData } from "./blocks.tsx";
import {
  type DocumentOptions,
  type DocumentValue,
  createDocumentEditor,
  documentEditorExtensions,
  markdownToDocument,
} from "./document.ts";
import type {
  EditorExtension,
  NodeRenderer,
  RenderScope,
  StoredNode as AnyStoredNode,
} from "./extension.ts";
import { codeGutter } from "./code-gutter.ts";
import { cachedNumberFormat } from "./number-format.ts";
import { sanitiseStyle } from "./text-style.ts";
import { type DocumentSlots, documentStyles } from "./theme.ts";

/** A node as stored, read loosely, with the fields of the nodes drawn here typed. */
interface StoredNode extends AnyStoredNode {
  children?: StoredNode[];
  text?: string;
  format?: number | string;
  indent?: number;
  tag?: string;
  listType?: "bullet" | "number" | "check";
  start?: number;
  checked?: boolean;
  url?: string;
  title?: string | null;
  language?: string | null;
  headerState?: number;
  colSpan?: number;
  colWidths?: readonly number[];
  rowSpan?: number;
  rowStriping?: boolean;
  backgroundColor?: string | null;
  verticalAlign?: string;
  mentionId?: string;
  mentionName?: string;
  trigger?: string;
  data?: unknown;
  style?: string;
}

/** A mention as `RichTextRenderer` hands it to `renderMention`. */
export interface RenderedMention {
  id: string;
  name: string;
  trigger: string;
}

interface RenderContext {
  slots: DocumentSlots;
  blocks: ReadonlyMap<string, BlockDefinition<unknown>>;
  renderers: ReadonlyMap<string, NodeRenderer>;
  scope: RenderScope;
  headingOffset: number;
  renderMention?: (mention: RenderedMention) => Child;
  linkHref?: (url: string) => string;
  /** Drawn as the editor draws it, for the page an editor will take over. */
  editing?: boolean;
}

const ALIGNMENTS = new Set(["left", "start", "center", "right", "end", "justify"]);

function blockStyle(node: StoredNode): Record<string, string> | undefined {
  const style: Record<string, string> = {};
  if (typeof node.format === "string" && ALIGNMENTS.has(node.format)) {
    style["text-align"] = node.format;
  }
  if (typeof node.indent === "number" && node.indent > 0) {
    style["padding-inline-start"] = `calc(${String(node.indent)} * 2em)`;
  }
  return Object.keys(style).length === 0 ? undefined : style;
}

function codeText(node: StoredNode): string {
  return (node.children ?? [])
    .map((child) =>
      child.type === "linebreak" ? "\n" : child.type === "tab" ? "\t" : (child.text ?? ""),
    )
    .join("");
}

interface TextProps {
  node: StoredNode;
  slots: DocumentSlots;
}

function Text(props: TextProps): JSX.Element {
  const node = props.node;
  const format = typeof node.format === "number" ? node.format : 0;
  function has(flag: number): boolean {
    return (format & flag) !== 0;
  }
  let out: Child = node.text ?? "";
  const underline = has(IS_UNDERLINE);
  const strike = has(IS_STRIKETHROUGH);
  if (underline || strike) {
    const cls =
      underline && strike
        ? props.slots.underlineStrikethrough
        : underline
          ? props.slots.underline
          : props.slots.strikethrough;
    out = <span class={cls}>{out}</span>;
  }
  if (has(IS_ITALIC)) out = <em>{out}</em>;
  if (has(IS_BOLD)) out = <strong>{out}</strong>;
  if (has(IS_HIGHLIGHT)) out = <mark class={props.slots.highlight}>{out}</mark>;
  if (has(IS_SUBSCRIPT)) out = <sub>{out}</sub>;
  if (has(IS_SUPERSCRIPT)) out = <sup>{out}</sup>;
  if (has(IS_CODE)) out = <code>{out}</code>;
  const style = typeof node.style === "string" ? styleOf(sanitiseStyle(node.style)) : undefined;
  if (style !== undefined) out = <span style={style}>{out}</span>;
  return out;
}

/** A sanitised style string as the properties JSX takes, or none when it is empty. */
function styleOf(style: string): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const declaration of style.split(";")) {
    const at = declaration.indexOf(":");
    if (at > 0) out[declaration.slice(0, at).trim()] = declaration.slice(at + 1).trim();
  }
  return Object.keys(out).length === 0 ? undefined : out;
}

interface ChildrenProps {
  nodes: readonly StoredNode[] | undefined;
  context: RenderContext;
}

function Children(props: ChildrenProps) {
  // An empty block holds a line in the editor, which draws a `<br>` in it.
  return (
    <Show
      when={props.context.editing === true && (props.nodes ?? []).length === 0}
      fallback={
        <For each={props.nodes ?? []}>
          {(child: StoredNode) => <Node node={child} context={props.context} />}
        </For>
      }
    >
      <br />
    </Show>
  );
}

interface ListItemProps {
  node: StoredNode;
  listType?: string;
  context: RenderContext;
}

function ListItem(props: ListItemProps) {
  const node = props.node;
  const nested =
    (node.children ?? []).length > 0 && (node.children ?? []).every((one) => one.type === "list");
  if (nested) {
    return (
      <li class={props.context.slots.nestedItem}>
        <Children nodes={node.children} context={props.context} />
      </li>
    );
  }
  if (props.listType === "check") {
    return (
      <li
        class={props.context.slots.checkItem}
        role="checkbox"
        aria-checked={node.checked === true}
        aria-readonly="true"
        dir="auto"
      >
        <Children nodes={node.children} context={props.context} />
      </li>
    );
  }
  return (
    <li dir="auto" style={blockStyle(node)}>
      <Children nodes={node.children} context={props.context} />
    </li>
  );
}

interface NodeProps {
  node: StoredNode;
  context: RenderContext;
}

function Node(props: NodeProps): JSX.Element {
  const node = props.node;
  const context = props.context;
  const override = context.renderers.get(node.type);
  if (override !== undefined) return <>{override(node, context.scope)}</>;
  switch (node.type) {
    case "paragraph":
      return (
        <p dir="auto" style={blockStyle(node)}>
          <Children nodes={node.children} context={context} />
        </p>
      );
    case "heading": {
      const level = Math.min(6, Number((node.tag ?? "h2").slice(1)) + context.headingOffset);
      const Heading = dynamic(() => `h${String(level)}` as "h2");
      return (
        <Heading dir="auto" style={blockStyle(node)}>
          <Children nodes={node.children} context={context} />
        </Heading>
      );
    }
    case "quote":
      return (
        <blockquote dir="auto" style={blockStyle(node)}>
          <Children nodes={node.children} context={context} />
        </blockquote>
      );
    case "list":
      return node.listType === "number" ? (
        <ol start={node.start !== undefined && node.start !== 1 ? node.start : undefined}>
          <For each={node.children ?? []}>
            {(child: StoredNode) => <ListItem node={child} listType="number" context={context} />}
          </For>
        </ol>
      ) : (
        <ul data-list={node.listType}>
          <For each={node.children ?? []}>
            {(child: StoredNode) => (
              <ListItem node={child} listType={node.listType} context={context} />
            )}
          </For>
        </ul>
      );
    case "listitem":
      return <ListItem node={node} context={context} />;
    case "code":
      return context.editing === true ? (
        <code
          class={context.slots.codeBlock}
          spellcheck={false}
          data-language={node.language ?? undefined}
          data-gutter={codeGutter(codeText(node))}
        >
          {codeText(node)}
        </code>
      ) : (
        <CodeBlock code={codeText(node)} language={node.language ?? undefined} />
      );
    case "table":
      return (
        <div class={context.slots.tableScroller}>
          <table
            class={arc(
              context.slots.table,
              node.rowStriping === true ? context.slots.tableStriped : undefined,
            )}
            data-lexical-row-striping={node.rowStriping === true ? "true" : undefined}
          >
            <Show when={(node.colWidths?.length ?? 0) > 0}>
              <colgroup>
                <For each={node.colWidths ?? []}>
                  {(width: number) => (
                    <col style={width > 0 ? { width: `${String(width)}px` } : undefined} />
                  )}
                </For>
              </colgroup>
            </Show>
            <tbody>
              <Children nodes={node.children} context={context} />
            </tbody>
          </table>
        </div>
      );
    case "tablerow":
      return (
        <tr>
          <Children nodes={node.children} context={context} />
        </tr>
      );
    case "tablecell": {
      const header = (node.headerState ?? 0) !== 0;
      const Cell = dynamic(() => (header ? "th" : "td") as "td");
      const columnHeader = ((node.headerState ?? 0) & TableCellHeaderStates.ROW) === 0;
      const colour =
        typeof node.backgroundColor === "string"
          ? styleOf(sanitiseStyle(`background-color: ${node.backgroundColor}`))
          : undefined;
      const vertical =
        node.verticalAlign === "middle" || node.verticalAlign === "bottom"
          ? { "vertical-align": node.verticalAlign }
          : undefined;
      const cellStyle =
        colour === undefined && vertical === undefined ? undefined : { ...colour, ...vertical };
      return (
        <Cell
          class={
            context.editing === true
              ? arc(context.slots.tableCell, header ? context.slots.tableCellHeader : undefined)
              : header
                ? context.slots.tableCellHeader
                : undefined
          }
          colSpan={node.colSpan !== undefined && node.colSpan > 1 ? node.colSpan : undefined}
          rowSpan={node.rowSpan !== undefined && node.rowSpan > 1 ? node.rowSpan : undefined}
          scope={header ? (columnHeader ? "row" : "col") : undefined}
          style={cellStyle}
        >
          <Children nodes={node.children} context={context} />
        </Cell>
      );
    }
    case "horizontalrule":
      return <hr />;
    case "linebreak":
      return <br />;
    case "tab":
      return "\t";
    case "link":
    case "autolink": {
      const url = node.url ?? "";
      return context.editing === true ? (
        <a class={context.slots.link} href={url}>
          <Children nodes={node.children} context={context} />
        </a>
      ) : (
        <Link href={context.linkHref?.(url) ?? url}>
          <Children nodes={node.children} context={context} />
        </Link>
      );
    }
    case "mention": {
      const mention = {
        id: node.mentionId ?? "",
        name: node.mentionName ?? "",
        trigger: node.trigger ?? "@",
      };
      return (
        <Show
          when={context.renderMention !== undefined}
          fallback={
            <span
              class={context.slots.mention}
              data-slot="mention"
              data-mention-id={mention.id}
              dir="auto"
            >
              {node.text ?? `${mention.trigger}${mention.name}`}
            </span>
          }
        >
          {context.renderMention?.(mention)}
        </Show>
      );
    }
    case "text":
    case "code-highlight":
      return <Text node={node} slots={context.slots} />;
    default: {
      const renderer = context.renderers.get(node.type);
      if (renderer !== undefined) return <>{renderer(node, context.scope)}</>;
      const definition = context.blocks.get(node.type);
      if (definition !== undefined) {
        const Component = definition.component;
        return (
          <div class={context.slots.block}>
            <Component
              data={storedBlockData(definition, node)}
              editable={context.editing === true}
              selected={false}
              nodeKey=""
              format={(typeof node.format === "string" ? node.format : "") as ElementFormatType}
              setData={() => undefined}
              remove={() => undefined}
            />
          </div>
        );
      }
      return <Children nodes={node.children} context={context} />;
    }
  }
}

export type RootSlot = {
  root: string;
};

const rendererStyles = variants({
  slots: {
    root: arc(layout.minZero, {
      "& [data-slot=code-block]": {
        maxWidth: "100%",
        minWidth: "0px",
      },
      "& pre": {
        overflowX: "auto",
        paddingInline: space.x3_5,
        maxWidth: "100%",
      },
      "& [data-slot=code-block] pre": {
        marginBlock: "0px",
        paddingBlock: "var(--code-pad-y, 0.5rem)",
      },
      "& [data-slot=code-block] pre:not([data-numbered]) [data-line]": {
        paddingInline: "0px",
        width: "max-content",
        minWidth: "100%",
      },
    }),
  },
});

export interface RichTextRendererProps
  extends Customisable<DocumentSlots & RootSlot>, ExtensionOptions {
  /** A stored document: what `RichTextEditor` reported. */
  value?: DocumentValue;
  /** Markdown, read with the same rules the editor writes it with. */
  markdown?: string;
  /** @default "md" */
  size?: "sm" | "md" | "lg";
  /** `prose` holds lines to a readable measure; `full` takes the room. @default "full" */
  width?: "prose" | "full";
  /** Levels added to each heading, so a document under a page's own `<h1>` starts at `<h2>`. @default 0 */
  headingOffset?: number;
  /** Starting footnote number for documents rendered in parts. @default 1 */
  footnoteStart?: number;
  /** Draws a mention: a link to a profile, a hover card. A highlighted name otherwise. */
  renderMention?: (mention: RenderedMention) => Child;
  /** Where a link really goes: an app's own route for its own addresses. */
  linkHref?: (url: string) => string;
}

type ExtensionOptions = Pick<DocumentOptions, "preset" | "extensions">;

function storedNodes(
  value: DocumentValue | undefined,
  markdown: string | undefined,
  options: ExtensionOptions,
): StoredNode[] {
  if (markdown !== undefined) {
    return markdownToDocument(markdown, options).root.children;
  }
  if (value === undefined) return [];
  // Read through an editor with the document's nodes, so a stored state
  // from an older version comes out in the shape it has today.
  const editor = createDocumentEditor(options);
  try {
    const state: SerializedEditorState = editor.parseEditorState(value).toJSON();
    return state.root.children;
  } finally {
    editor.dispose();
  }
}

/** Where each node stands among its type's, counted in reading order as first asked. */
function orderOf(nodes: readonly StoredNode[]): (type: string) => readonly StoredNode[] {
  const byType = new Map<string, StoredNode[]>();
  let walked = false;
  function walk(list: readonly StoredNode[]): void {
    for (const node of list) {
      const same = byType.get(node.type) ?? [];
      same.push(node);
      byType.set(node.type, same);
      if (node.children !== undefined) walk(node.children);
    }
  }
  return (type) => {
    if (!walked) {
      walk(nodes);
      walked = true;
    }
    return byType.get(type) ?? [];
  };
}

interface RenderReader {
  messages: ArcMessages;
  id: string;
  locale: string;
  footnoteOffset: number;
}

function renderContext(
  nodes: readonly StoredNode[],
  extensions: readonly EditorExtension[],
  reader: RenderReader,
  base: Omit<RenderContext, "blocks" | "renderers" | "scope">,
): RenderContext {
  const numbers = cachedNumberFormat(reader.locale, "decimal");
  const nodesOf = orderOf(nodes);
  const context: RenderContext = {
    ...base,
    blocks: new Map(
      extensions.flatMap((extension) =>
        (extension.blocks ?? []).map((block) => [block.type, block.definition] as const),
      ),
    ),
    renderers: new Map(extensions.flatMap((extension) => Object.entries(extension.render ?? {}))),
    scope: {
      editing: base.editing === true,
      slots: base.slots,
      messages: reader.messages,
      id: reader.id,
      locale: reader.locale,
      footnoteOffset: reader.footnoteOffset,
      formatNumber: (value) => numbers.format(value),
      children: (node) => <Children nodes={(node as StoredNode).children} context={context} />,
      ordinal: (node) =>
        nodesOf(node.type).indexOf(node) +
        1 +
        (node.type === "footnote" ? reader.footnoteOffset : 0),
      nodesOf,
    },
  };
  return context;
}

export interface EditorDocumentProps {
  value?: DocumentValue;
  markdown?: string;
  /** Whether the editor starts read-only, omitting authoring controls from SSR blocks. */
  readOnly?: boolean;
}

/**
 * A document's blocks as `RichTextEditor` draws them, with no editor: what a
 * server writes in the editable root for the editor to take over.
 */
export function EditorDocument(props: ExtensionOptions & EditorDocumentProps) {
  const messages = useArcMessages(ENGLISH);
  const locale = useLocale();
  const id = createUniqueId();
  function options(): ExtensionOptions {
    return { preset: props.preset, extensions: props.extensions };
  }
  const nodes = createMemo(() => storedNodes(props.value, props.markdown, options()));
  function context(): RenderContext {
    return renderContext(
      nodes(),
      documentEditorExtensions(options()),
      { messages: messages(), id, locale: locale().locale, footnoteOffset: 0 },
      {
        slots: documentStyles(),
        headingOffset: 0,
        editing: props.readOnly !== true,
      },
    );
  }
  return (
    <Show when={nodes().length > 0}>
      <Children nodes={nodes()} context={context()} />
    </Show>
  );
}

/**
 * A document drawn without an editor: what `RichTextEditor` stored, or
 * markdown, in `Prose`'s type, for a message list, a comment or a page.
 *
 * ```tsx
 * <RichTextRenderer value={message.body} size="sm" renderMention={(m) => <Link href={`/people/${m.id}`}>@{m.name}</Link>} />
 * <RichTextRenderer markdown={release.notes} headingOffset={1} />
 * ```
 *
 * The document is read with Lexical's headless editor, from the same nodes
 * the editor writes, and drawn as plain elements, so a server writes all of
 * it, code highlighted and links as links, and the browser adopts it with
 * nothing to load. Each block takes its direction from its own text, and an
 * app's blocks draw with their own components, read-only.
 */
export function RichTextRenderer(props: RichTextRendererProps) {
  const messages = useArcMessages(ENGLISH);
  const locale = useLocale();
  const id = createUniqueId();
  function options(): ExtensionOptions {
    return { preset: props.preset, extensions: props.extensions };
  }
  const extensions = createMemo(() => documentEditorExtensions(options()));
  const nodes = createMemo(() => storedNodes(props.value, props.markdown, options()));
  function cls() {
    return parts({ ...documentStyles(), root: rendererStyles().root }, props.classes);
  }
  function context(): RenderContext {
    return renderContext(
      nodes(),
      extensions(),
      {
        messages: messages(),
        id,
        locale: locale().locale,
        footnoteOffset: Math.max(0, (props.footnoteStart ?? 1) - 1),
      },
      {
        slots: cls(),
        headingOffset: props.headingOffset ?? 0,
        renderMention: props.renderMention,
        linkHref: props.linkHref,
      },
    );
  }
  return (
    <div
      class={arc(
        proseStyles({ size: props.size, width: props.width ?? "full" }).root,
        cls().root,
        props.class,
        props.className,
      )}
      data-slot="rich-text"
    >
      <Children nodes={nodes()} context={context()} />
      <For each={extensions()}>
        {(extension: EditorExtension) => extension.renderEnd?.(context().scope)}
      </For>
    </div>
  );
}
