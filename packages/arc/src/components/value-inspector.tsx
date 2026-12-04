import { type Child, Show, createEffect, createSignal } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import {
  Tree,
  TreeItem,
  TreeItemContent,
  TreeItemExpandButton,
  type TreeItemRenderState,
} from "@barqjs/aria/tree";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Copy } from "@barqjs/lucide/icons/copy";
import { Route } from "@barqjs/lucide/icons/route";
import { clipboard } from "@barqjs/primitives/clipboard";
import { ref as makeRef } from "@barqjs/primitives/refs";
import { icon } from "@barqjs/ui/shared-icon";
import { srOnly } from "@barqjs/ui/sr-only";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  control,
  fg,
  gap,
  glyph,
  interaction,
  layout,
  rounded,
  square,
  truncate,
  type,
} from "../style/index.ts";
import { type ArcMessages, useArcMessages } from "./messages.ts";
import { treeViewStyles } from "./tree-view.tsx";
import * as english from "./english.ts";

const WORDS = {
  copied: english.copied,
  copyFailed: english.copyFailed,
  inspectorShowAll: english.inspectorShowAll,
  inspectorShowLess: english.inspectorShowLess,
  inspectorCopyValue: english.inspectorCopyValue,
  inspectorCopyPath: english.inspectorCopyPath,
  inspectorFields: english.inspectorFields,
  inspectorItems: english.inspectorItems,
};

/**
 * A value to read: what a server answered, a record, an event's payload.
 * Integers are `bigint` and decimals their digits, so no float rounds them.
 */
export type InspectedValue =
  | { kind: "string"; value: string }
  | { kind: "integer"; value: bigint }
  | { kind: "decimal"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "time"; value: string }
  | { kind: "null" }
  | { kind: "list"; items: readonly InspectedValue[] }
  /** `tag` names a record of a kind of its own: a keyset, a guard. */
  | { kind: "object"; entries: readonly InspectedEntry[]; tag?: string }
  /** A value with no structure to open, written as its own text says. */
  | { kind: "other"; text: string; type?: string };

export interface InspectedEntry {
  key: string;
  value: InspectedValue;
}

/** A step from a value into one it holds: a field's name or a list's index. */
export type InspectedStep = string | number;

const tree = treeViewStyles();

export const valueInspectorStyles = variants({
  slots: {
    root: tree.root,
    row: tree.row,
    content: tree.content,
    expand: tree.expand,
    spacer: tree.spacer,
    key: arc(type.mono, fg.muted, layout.noShrink),
    value: arc(type.mono, layout.minZero, truncate),
    summary: arc(type.mono, fg.muted, layout.minZero, truncate),
    tag: arc(type.mono, { color: "var(--code-type)" }),
    string: arc({ color: "var(--code-string)" }),
    number: arc({ color: "var(--code-number)" }),
    keyword: arc({ color: "var(--code-keyword)" }),
    more: arc(control.bare, type.meta, fg.link, layout.noShrink, rounded.xs, {
      textDecorationLine: "underline",
    }),
    actions: arc(layout.row, gap[0.5], layout.pushEnd, layout.noShrink, interaction.reveal),
    action: arc(
      control.bare,
      layout.inlineCentre,
      rounded.sm,
      fg.muted,
      glyph.sm,
      square.x6,
      interaction.hover,
    ),
    status: srOnly,
  },
});

type Slots = ReturnType<typeof valueInspectorStyles>;

export interface ValueInspectorProps extends Customisable<Slots> {
  value: InspectedValue;
  "aria-label": string;
  /** The value's own row, and the start of every path. @default "value" */
  name?: string;
  /** Levels open at first. @default 1 */
  openLevels?: number;
  /** Characters of a string shown before the rest waits for Enter or "Show all". @default 120 */
  truncateAt?: number;
  /** A value as the clipboard takes it. @default JSON, integers and decimals as their digits */
  formatValue?: (value: InspectedValue) => string;
  /** A path as the clipboard takes it. @default `value.balance[0]` */
  formatPath?: (name: string, path: readonly InspectedStep[]) => string;
}

interface Row {
  id: string;
  key: string;
  path: readonly InspectedStep[];
  value: InspectedValue;
  children: Row[] | undefined;
}

/** A row's id is its position, `0.2.1`, which a selector takes as it is. */
function rowsOf(
  value: InspectedValue,
  key: string,
  path: readonly InspectedStep[],
  id: string,
): Row {
  const children =
    value.kind === "list"
      ? value.items.map((item, i) => rowsOf(item, String(i), [...path, i], `${id}.${String(i)}`))
      : value.kind === "object"
        ? value.entries.map((entry, i) =>
            rowsOf(entry.value, entry.key, [...path, entry.key], `${id}.${String(i)}`),
          )
        : undefined;
  return { id, key, path, value, children };
}

function openIds(row: Row, levels: number): string[] {
  if (row.children === undefined || levels <= 0) return [];
  return [row.id, ...row.children.flatMap((child) => openIds(child, levels - 1))];
}

/** JSON, with integers and decimals as their own digits. */
export function inspectedJson(value: InspectedValue): string {
  switch (value.kind) {
    case "string":
    case "time":
      return JSON.stringify(value.value);
    case "integer":
      return value.value.toString();
    case "decimal":
      return value.value;
    case "boolean":
      return String(value.value);
    case "null":
      return "null";
    case "list":
      return `[${value.items.map(inspectedJson).join(",")}]`;
    case "object":
      return `{${value.entries.map((e) => `${JSON.stringify(e.key)}:${inspectedJson(e.value)}`).join(",")}}`;
    default:
      return value.text;
  }
}

/** `value.balance[0]`, with a key no identifier can spell as `["a key"]`. */
export function inspectedPath(name: string, path: readonly InspectedStep[]): string {
  return path.reduce<string>(
    (out, step) =>
      typeof step === "number"
        ? `${out}[${String(step)}]`
        : /^[A-Za-z_$][\w$]*$/.test(step)
          ? `${out}.${step}`
          : `${out}[${JSON.stringify(step)}]`,
    name,
  );
}

function summary(
  value: InspectedValue,
  messages: Pick<
    ArcMessages,
    | "copied"
    | "copyFailed"
    | "inspectorCopyPath"
    | "inspectorCopyValue"
    | "inspectorFields"
    | "inspectorItems"
    | "inspectorShowAll"
    | "inspectorShowLess"
  >,
): string {
  if (value.kind === "list") return messages.inspectorItems(value.items.length);
  if (value.kind === "object") return messages.inspectorFields(value.entries.length);
  return "";
}

/**
 * A structured value as a tree that folds: objects and lists open in place,
 * each leaf in its type's colour, a long string cut until asked for.
 *
 * ```tsx
 * <ValueInspector
 *   aria-label="Result"
 *   value={{ kind: "object", entries: [{ key: "balance", value: { kind: "decimal", value: "1.5" } }] }}
 * />
 * ```
 *
 * One Tab stop: the arrows move and fold, Enter shows the whole of a cut
 * string, Mod+C copies the focused value and Mod+Shift+C its path. The copy
 * buttons at a row's end are the pointer's way to the same.
 */
export function ValueInspector(props: ValueInspectorProps) {
  const messages = useArcMessages(WORDS);
  const copier = clipboard({ resetAfter: 2000 });
  const [whole, setWhole] = createSignal<ReadonlySet<string>>(new Set());
  function cls(): Slots {
    return parts(valueInspectorStyles(), props.classes);
  }
  function name(): string {
    return props.name ?? "value";
  }
  function root(): Row {
    return rowsOf(props.value, name(), [], "0");
  }
  function limit(): number {
    return props.truncateAt ?? 120;
  }
  const element = makeRef<HTMLDivElement>();

  function byId(row: Row, id: string): Row | undefined {
    if (row.id === id) return row;
    for (const child of row.children ?? []) {
      const found = byId(child, id);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  function copy(text: string): void {
    copier.copy(text).catch(() => {});
  }
  function copyValue(row: Row): void {
    copy((props.formatValue ?? inspectedJson)(row.value));
  }
  function copyPath(row: Row): void {
    copy((props.formatPath ?? inspectedPath)(name(), row.path));
  }
  function said(): string {
    if (copier.copied()) return messages().copied;
    return copier.error() === undefined ? "" : messages().copyFailed;
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key.toLowerCase() !== "c" || !(event.metaKey || event.ctrlKey)) return;
    const focused = (event.target as Element | null)?.closest<HTMLElement>(
      '[role="row"][data-key]',
    );
    const id = focused?.dataset["key"];
    const row = id === undefined ? undefined : byId(root(), id);
    if (row === undefined) return;
    event.preventDefault();
    if (event.shiftKey) copyPath(row);
    else copyValue(row);
  }

  if (!isServer) {
    createEffect(element, (node) => {
      if (node === null) return undefined;
      node.addEventListener("keydown", onKeyDown, true);
      return () => node.removeEventListener("keydown", onKeyDown, true);
    });
  }

  function toggleWhole(id: string): void {
    const next = new Set(whole());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setWhole(next);
  }

  function leaf(row: Row): Child {
    const value = row.value;
    const c = cls();
    switch (value.kind) {
      case "string": {
        const cut = value.value.length > limit() && !whole().has(row.id);
        return (
          <>
            <span class={arc(c.value, c.string)}>
              {JSON.stringify(cut ? `${value.value.slice(0, limit())}…` : value.value)}
            </span>
            <Show when={value.value.length > limit()}>
              <button
                type="button"
                tabIndex={-1}
                class={c.more}
                data-slot="value-inspector-more"
                onClick={(event: MouseEvent) => {
                  event.stopPropagation();
                  toggleWhole(row.id);
                }}
              >
                {cut
                  ? messages().inspectorShowAll(value.value.length)
                  : messages().inspectorShowLess}
              </button>
            </Show>
          </>
        );
      }
      case "integer":
        return <span class={arc(c.value, c.number)}>{value.value.toString()}</span>;
      case "decimal":
        return <span class={arc(c.value, c.number)}>{value.value}</span>;
      case "boolean":
        return <span class={arc(c.value, c.keyword)}>{String(value.value)}</span>;
      case "null":
        return <span class={arc(c.value, c.keyword)}>null</span>;
      case "time":
        return <span class={arc(c.value, c.string)}>{value.value}</span>;
      case "other":
        return (
          <>
            <span class={c.value}>{value.text}</span>
            <Show when={value.type}>{(kind) => <span class={c.summary}>{kind()}</span>}</Show>
          </>
        );
      default:
        return (
          <>
            <Show when={value.kind === "object" ? value.tag : undefined}>
              {(tag) => <span class={c.tag}>{tag()}</span>}
            </Show>
            <span class={c.summary}>{summary(value, messages())}</span>
          </>
        );
    }
  }

  function content(row: Row, state: TreeItemRenderState): Child {
    const c = cls();
    return (
      <div class={c.content} data-slot="value-inspector-content">
        <Show
          when={state.hasChildItems()}
          fallback={<span class={c.spacer} data-slot="value-inspector-spacer" />}
        >
          <TreeItemExpandButton class={c.expand} data-slot="value-inspector-expand">
            <ChevronRight class={icon.directional} aria-hidden="true" />
          </TreeItemExpandButton>
        </Show>
        <span class={c.key} data-slot="value-inspector-key">
          {row.path.length === 0 ? row.key : `${row.key}:`}
        </span>
        {leaf(row)}
        <span class={c.actions} data-slot="value-inspector-actions">
          <button
            type="button"
            tabIndex={-1}
            class={c.action}
            aria-label={messages().inspectorCopyValue}
            title={`${messages().inspectorCopyValue} (Mod+C)`}
            onClick={(event: MouseEvent) => {
              event.stopPropagation();
              copyValue(row);
            }}
          >
            <Copy aria-hidden="true" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            class={c.action}
            aria-label={messages().inspectorCopyPath}
            title={`${messages().inspectorCopyPath} (Mod+Shift+C)`}
            onClick={(event: MouseEvent) => {
              event.stopPropagation();
              copyPath(row);
            }}
          >
            <Route aria-hidden="true" />
          </button>
        </span>
      </div>
    );
  }

  return (
    <div class={arc(props.class, props.className)} data-slot="value-inspector">
      <Tree<Row>
        ref={element.set}
        class={cls().root}
        data-slot="value-inspector-tree"
        aria-label={props["aria-label"]}
        aria-keyshortcuts="Control+C Meta+C Control+Shift+C Meta+Shift+C"
        items={[root()]}
        getKey={(row: Row) => row.id}
        getTextValue={(row: Row) => row.key}
        getChildren={(row: Row) => row.children}
        defaultExpandedKeys={openIds(root(), props.openLevels ?? 1)}
        onAction={(key: Key) => {
          const row = byId(root(), String(key));
          if (row?.value.kind === "string" && row.value.value.length > limit()) {
            toggleWhole(row.id);
          }
        }}
      >
        {(row: Row) => (
          <TreeItem
            class={cls().row}
            data-slot="value-inspector-row"
            hasChildItems={(row.children?.length ?? 0) > 0}
          >
            <TreeItemContent>{(state: TreeItemRenderState) => content(row, state)}</TreeItemContent>
          </TreeItem>
        )}
      </Tree>
      <span class={cls().status} role="status" data-slot="value-inspector-status">
        {said()}
      </span>
    </div>
  );
}
