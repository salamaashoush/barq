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
import { shortenHash } from "./hash-display.tsx";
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
  inspectorBytes: english.inspectorBytes,
  inspectorDecoded: english.inspectorDecoded,
  inspectorAdded: english.inspectorAdded,
  inspectorRemoved: english.inspectorRemoved,
  inspectorChanged: english.inspectorChanged,
  inspectorWas: english.inspectorWas,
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
  /** Raw bytes, shown as hex; `decoded` opens under them as what they mean. */
  | { kind: "bytes"; value: Uint8Array; decoded?: InspectedValue }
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
    was: arc(type.mono, fg.muted, layout.minZero, truncate, {
      textDecorationLine: "line-through",
    }),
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
  variants: {
    comparing: {
      true: {
        row: arc({
          '&[data-change="added"]': {
            backgroundColor: "color-mix(in oklab, var(--success) 12%, transparent)",
            boxShadow: "inset 2px 0 0 var(--success)",
          },
          '&[data-change="removed"]': {
            backgroundColor: "color-mix(in oklab, var(--danger) 10%, transparent)",
            boxShadow: "inset 2px 0 0 var(--danger)",
          },
          '&[data-change="removed"] [data-slot="value-inspector-content"]': {
            textDecorationLine: "line-through",
          },
          '&[data-change="changed"]': {
            backgroundColor: "color-mix(in oklab, var(--warning) 12%, transparent)",
            boxShadow: "inset 2px 0 0 var(--warning)",
          },
        }),
      },
      false: {},
    },
  },
  defaults: { comparing: false },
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
  /**
   * The value before a change: rows added, removed and changed are marked,
   * a changed leaf shows what it was, and what holds a change opens.
   */
  compare?: InspectedValue;
}

export type InspectedChange = "added" | "removed" | "changed";

/** What stood at a row's path before a change; `value` is missing where nothing did. */
interface Before {
  value: InspectedValue | undefined;
}

interface Row {
  id: string;
  key: string;
  path: readonly InspectedStep[];
  value: InspectedValue;
  children: Row[] | undefined;
  change?: InspectedChange;
  before?: InspectedValue;
}

/** What a value holds, by key: an object's fields, a list's places, decoded bytes. */
function members(
  value: InspectedValue,
  decoded: string,
): [string, InspectedStep, InspectedValue][] {
  if (value.kind === "list") return value.items.map((item, i) => [String(i), i, item]);
  if (value.kind === "object")
    return value.entries.map((entry) => [entry.key, entry.key, entry.value]);
  if (value.kind === "bytes" && value.decoded !== undefined) {
    return [[decoded, decoded, value.decoded]];
  }
  return [];
}

function container(value: InspectedValue): boolean {
  return (
    value.kind === "list" ||
    value.kind === "object" ||
    (value.kind === "bytes" && value.decoded !== undefined)
  );
}

/**
 * A row's id is its position, `0.2.1`, which a selector takes as it is.
 * With `before`, each row is set against what stood at its path.
 */
function rowsOf(
  value: InspectedValue,
  key: string,
  path: readonly InspectedStep[],
  id: string,
  decoded: string,
  before?: Before,
): Row {
  let change: InspectedChange | undefined;
  let compareChildren = before !== undefined;
  if (before !== undefined) {
    if (before.value === undefined) {
      change = "added";
      compareChildren = false;
    } else if (
      before.value.kind !== value.kind ||
      (!container(value) && inspectedJson(value) !== inspectedJson(before.value))
    ) {
      change = "changed";
      compareChildren = false;
    }
  }
  const was = before?.value;
  const own = members(value, decoded);
  const old = compareChildren && was !== undefined ? members(was, decoded) : [];
  const oldByKey = new Map(old.map(([name, , item]) => [name, item]));
  const children = container(value)
    ? own.map(([name, step, item], i) =>
        rowsOf(
          item,
          name,
          [...path, step],
          `${id}.${String(i)}`,
          decoded,
          compareChildren ? { value: oldByKey.get(name) } : undefined,
        ),
      )
    : undefined;
  if (children !== undefined && compareChildren) {
    const kept = new Set(own.map(([name]) => name));
    for (const [name, step, item] of old) {
      if (kept.has(name)) continue;
      const removed = rowsOf(
        item,
        name,
        [...path, step],
        `${id}.${String(children.length)}`,
        decoded,
      );
      children.push({ ...removed, change: "removed" });
    }
  }
  return { id, key, path, value, children, change, before: change === "changed" ? was : undefined };
}

function openIds(row: Row, levels: number): string[] {
  if (row.children === undefined || levels <= 0) return [];
  return [row.id, ...row.children.flatMap((child) => openIds(child, levels - 1))];
}

function changed(row: Row): boolean {
  return row.change !== undefined || (row.children ?? []).some(changed);
}

/** What holds a change, open, so every change shows. */
function openToChanges(row: Row): string[] {
  if (row.children === undefined || !(row.children ?? []).some(changed)) return [];
  return [row.id, ...row.children.flatMap(openToChanges)];
}

function hex(bytes: Uint8Array): string {
  let out = "0x";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

const SOURCE = Symbol("inspected");

/** What `JSON.parse` hands its reviver beside a value: the text it was read from. */
interface JsonSource {
  source?: string;
}

interface Wrapped {
  [SOURCE]: InspectedValue;
}

function unwrap(value: unknown): InspectedValue {
  return (value as Wrapped)[SOURCE];
}

/**
 * A value read from plain JSON or a JavaScript value, for a `ValueInspector`:
 * a `bigint` and an integral number are integers, other numbers decimals,
 * a `Uint8Array` bytes and a `Date` a time.
 *
 * ```ts
 * <ValueInspector aria-label="Response" value={inspectJson(await response.json())} />
 * ```
 */
export function inspectJson(value: unknown): InspectedValue {
  if (value === null || value === undefined) return { kind: "null" };
  if (typeof value === "boolean") return { kind: "boolean", value };
  if (typeof value === "bigint") return { kind: "integer", value };
  if (typeof value === "number") {
    return Number.isSafeInteger(value)
      ? { kind: "integer", value: BigInt(value) }
      : { kind: "decimal", value: String(value) };
  }
  if (typeof value === "string") return { kind: "string", value };
  if (value instanceof Uint8Array) return { kind: "bytes", value };
  if (value instanceof Date) return { kind: "time", value: value.toISOString() };
  if (Array.isArray(value)) return { kind: "list", items: value.map(inspectJson) };
  if (typeof value === "object") {
    return {
      kind: "object",
      entries: Object.entries(value).map(([key, item]) => ({ key, value: inspectJson(item) })),
    };
  }
  return {
    kind: "other",
    text:
      typeof value === "symbol"
        ? value.toString()
        : typeof value === "function"
          ? value.name
          : typeof value,
    type: typeof value,
  };
}

/**
 * JSON text read for a `ValueInspector` as its digits say: an integer past
 * 2^53 stays exact and a decimal keeps its trailing zeros (`1.10`), which
 * `JSON.parse` then `inspectJson` would round and drop.
 */
export function inspectJsonText(text: string): InspectedValue {
  return unwrap(
    JSON.parse(text, function (_key, value: unknown, context?: JsonSource): Wrapped {
      if (typeof value === "number") {
        const source = context?.source ?? String(value);
        return {
          [SOURCE]: /^-?\d+$/.test(source)
            ? { kind: "integer", value: BigInt(source) }
            : { kind: "decimal", value: source },
        };
      }
      if (Array.isArray(value)) return { [SOURCE]: { kind: "list", items: value.map(unwrap) } };
      if (value !== null && typeof value === "object") {
        return {
          [SOURCE]: {
            kind: "object",
            entries: Object.entries(value).map(([key, item]) => ({ key, value: unwrap(item) })),
          },
        };
      }
      return { [SOURCE]: inspectJson(value) };
    }),
  );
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
    case "bytes":
      return JSON.stringify(hex(value.value));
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

type Words = Pick<ArcMessages, keyof typeof WORDS>;

function summary(value: InspectedValue, messages: Words): string {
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
    return parts(valueInspectorStyles({ comparing: props.compare !== undefined }), props.classes);
  }
  function name(): string {
    return props.name ?? "value";
  }
  function root(): Row {
    const before = props.compare;
    return rowsOf(
      props.value,
      name(),
      [],
      "0",
      messages().inspectorDecoded,
      before === undefined ? undefined : { value: before },
    );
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
      case "bytes": {
        const text = hex(value.value);
        const cut = !whole().has(row.id);
        return (
          <>
            <span class={arc(c.value, c.number)} title={text}>
              {cut ? shortenHash(text, 10) : text}
            </span>
            <span class={c.summary}>{messages().inspectorBytes(value.value.length)}</span>
          </>
        );
      }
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
        <Show when={row.before}>
          {(was: () => InspectedValue) => (
            <span class={c.was} data-slot="value-inspector-was">
              {messages().inspectorWas(inspectedJson(was()))}
            </span>
          )}
        </Show>
        <Show when={row.change}>
          {(change: () => InspectedChange) => (
            <span class={srOnly}>
              {change() === "added"
                ? messages().inspectorAdded
                : change() === "removed"
                  ? messages().inspectorRemoved
                  : messages().inspectorChanged}
            </span>
          )}
        </Show>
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
        defaultExpandedKeys={
          props.compare === undefined
            ? openIds(root(), props.openLevels ?? 1)
            : [...new Set([...openIds(root(), props.openLevels ?? 1), ...openToChanges(root())])]
        }
        onAction={(key: Key) => {
          const row = byId(root(), String(key));
          if (
            (row?.value.kind === "string" && row.value.value.length > limit()) ||
            row?.value.kind === "bytes"
          ) {
            toggleWhole(row.id);
          }
        }}
      >
        {(row: Row) => (
          <TreeItem
            class={cls().row}
            data-slot="value-inspector-row"
            data-change={row.change}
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
