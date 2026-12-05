import { type Child, Show, createEffect, createMemo, createSignal, untrack } from "@barqjs/core";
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
import { Spinner } from "@barqjs/ui/spinner";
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
import { shortenHash } from "../lib/shorten-hash.ts";
import {
  type InspectedStep,
  type InspectedValue,
  type Tone,
  hex,
  inspectedJson,
  inspectedPath,
  inspectedSummary,
  pieces,
} from "./inspected.ts";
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
  inspectorLoading: english.inspectorLoading,
  inspectorGone: english.inspectorGone,
};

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
    property: arc({ color: "var(--code-property)" }),
    function: arc({ color: "var(--code-function)", fontStyle: "italic" }),
    element: arc({ color: "var(--code-tag)" }),
    muted: fg.muted,
    inline: arc(type.mono),
    pending: arc(layout.inlineCentre, layout.noShrink, fg.muted, glyph.sm),
    gone: arc(fg.muted, { fontStyle: "italic" }),
    loading: arc(layout.row, gap[1.5], type.mono, fg.muted, { paddingBlock: "2px" }),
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

export interface ValueInspectorTreeProps extends Customisable<Slots> {
  value: InspectedValue;
  "aria-label": string;
  inline?: false;
  /** The value's own row, and the start of every path. @default "value" */
  name?: string;
  /**
   * Draw the value's own row. Without it the rows start at what it holds,
   * as a console opens a logged object under the line that shows it.
   * @default true
   */
  rootRow?: boolean;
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

/** The value on one line, as a console draws it inside a line: `{a: 1, b: {…}}`. */
export interface ValueInspectorInlineProps extends Customisable<Slots> {
  value: InspectedValue;
  inline: true;
}

export type ValueInspectorProps = ValueInspectorTreeProps | ValueInspectorInlineProps;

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
  /** Rows under it; a `remote` row's arrive once it is read. */
  children: Row[] | undefined;
  change?: InspectedChange;
  before?: InspectedValue;
  pair?: boolean;
}

interface Member {
  key: string;
  step: InspectedStep;
  value: InspectedValue;
  /** A map's pair, written `key => value`. */
  pair?: boolean;
}

/** What a value holds, by key: an object's fields, a list's places, a map's pairs, decoded bytes. */
function members(value: InspectedValue, decoded: string): Member[] {
  switch (value.kind) {
    case "list":
    case "set":
      return value.items.map((item, i) => ({ key: String(i), step: i, value: item }));
    case "object":
      return value.entries.map((entry) => ({
        key: entry.key,
        step: entry.key,
        value: entry.value,
      }));
    case "map":
      return value.entries.map((entry) => {
        const key = inspectedSummary(entry.key);
        return { key, step: key, value: entry.value, pair: true };
      });
    case "error":
      return (value.entries ?? []).map((entry) => ({
        key: entry.key,
        step: entry.key,
        value: entry.value,
      }));
    case "node":
      return (value.children ?? []).map((child, i) => ({ key: String(i), step: i, value: child }));
    case "bytes":
      return value.decoded === undefined
        ? []
        : [{ key: decoded, step: decoded, value: value.decoded }];
    default:
      return [];
  }
}

function container(value: InspectedValue): boolean {
  switch (value.kind) {
    case "list":
    case "object":
    case "map":
    case "set":
    case "remote":
      return true;
    case "error":
      return value.entries !== undefined;
    case "node":
      return value.children !== undefined;
    case "bytes":
      return value.decoded !== undefined;
    default:
      return false;
  }
}

/**
 * A row's id is its position, `0.2.1`, which a selector takes as it is.
 * With `before`, each row is set against what stood at its path.
 */
function rowsOf(
  member: Member,
  path: readonly InspectedStep[],
  id: string,
  decoded: string,
  before?: Before,
): Row {
  const value = member.value;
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
  const oldByKey = new Map(old.map((item) => [item.key, item.value]));
  const children =
    value.kind === "remote"
      ? []
      : container(value)
        ? own.map((item, i) =>
            rowsOf(
              item,
              [...path, item.step],
              `${id}.${String(i)}`,
              decoded,
              compareChildren ? { value: oldByKey.get(item.key) } : undefined,
            ),
          )
        : undefined;
  if (children !== undefined && compareChildren) {
    const kept = new Set(own.map((item) => item.key));
    for (const item of old) {
      if (kept.has(item.key)) continue;
      const removed = rowsOf(
        item,
        [...path, item.step],
        `${id}.${String(children.length)}`,
        decoded,
      );
      children.push({ ...removed, change: "removed" });
    }
  }
  return {
    id,
    key: member.key,
    path,
    value,
    children,
    change,
    before: change === "changed" ? was : undefined,
    ...(member.pair === true ? { pair: true } : {}),
  };
}

function openIds(row: Row, levels: number): string[] {
  if (row.children === undefined || row.value.kind === "remote" || levels <= 0) return [];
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

type Words = Pick<ArcMessages, keyof typeof WORDS>;

function countSummary(value: InspectedValue, messages: Words): string | undefined {
  if (value.kind === "list" && value.tag === undefined && value.size === undefined) {
    return messages.inspectorItems(value.items.length);
  }
  if (value.kind === "object" && value.more !== true) {
    return messages.inspectorFields(value.entries.length);
  }
  return undefined;
}

function toneClass(c: Slots, tone: Tone | undefined): string | undefined {
  return tone === undefined ? undefined : c[tone];
}

interface PiecesProps {
  value: InspectedValue;
  classes: Slots;
}

function Pieces(props: PiecesProps) {
  return (
    <>
      {pieces(props.value, false).map((piece) => (
        <span class={toneClass(props.classes, piece.tone)}>{piece.text}</span>
      ))}
    </>
  );
}

/** A remote row's state: being read, read, or its realm let it go. */
type Load = "loading" | "gone" | InspectedValue;

/**
 * A structured value as a tree that folds: objects, lists, maps and sets
 * open in place, each leaf in its type's colour, a long string cut until
 * asked for. A `remote` value is read as its row opens, and what it holds
 * may be remote again, so a page's object opens as deep as the reader goes.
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
 * buttons at a row's end are the pointer's way to the same. With `inline`
 * it is the value's one line, `{a: 1, b: {…}}`, as a console writes it.
 */
export function ValueInspector(props: ValueInspectorProps) {
  return (
    <Show
      when={props.inline === true}
      fallback={<InspectorTree {...(props as ValueInspectorTreeProps)} />}
    >
      <span
        class={arc(
          parts(valueInspectorStyles(), props.classes).inline,
          props.class,
          props.className,
        )}
        data-slot="value-inspector-inline"
      >
        <Pieces value={props.value} classes={parts(valueInspectorStyles(), props.classes)} />
      </span>
    </Show>
  );
}

function InspectorTree(props: ValueInspectorTreeProps) {
  const messages = useArcMessages(WORDS);
  const copier = clipboard({ resetAfter: 2000 });
  const [whole, setWhole] = createSignal<ReadonlySet<string>>(new Set());
  const [loads, setLoads] = createSignal<ReadonlyMap<string, Load>>(new Map());
  function cls(): Slots {
    return parts(valueInspectorStyles({ comparing: props.compare !== undefined }), props.classes);
  }
  function name(): string {
    return props.name ?? "value";
  }
  const root = createMemo((): Row => {
    const before = props.compare;
    return rowsOf(
      { key: name(), step: name(), value: props.value },
      [],
      "0",
      messages().inspectorDecoded,
      before === undefined ? undefined : { value: before },
    );
  });
  function limit(): number {
    return props.truncateAt ?? 120;
  }
  function showsRoot(): boolean {
    return props.rootRow !== false;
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

  /** Reads a remote row once; its rows join the tree in place, so the rows around it are kept. */
  function load(row: Row): void {
    if (row.value.kind !== "remote" || untrack(loads).has(row.id)) return;
    const value = row.value;
    const at = root();
    setLoads(new Map([...untrack(loads), [row.id, "loading"]]));
    value.load().then(
      (loaded) => {
        if (root() !== at) return;
        const decoded = untrack(messages).inspectorDecoded;
        row.children = members(loaded, decoded).map((item, i) =>
          rowsOf(item, [...row.path, item.step], `${row.id}.${String(i)}`, decoded),
        );
        setLoads(new Map([...untrack(loads), [row.id, loaded]]));
      },
      () => {
        if (root() !== at) return;
        setLoads(new Map([...untrack(loads), [row.id, "gone"]]));
      },
    );
  }

  if (!isServer) {
    // Runs for a new root only: what it reads to load the rows (the levels
    // to open, a value to compare) is read once here, not followed.
    createEffect(root, (row) =>
      untrack(() => {
        setLoads(new Map());
        if (!showsRoot()) load(row);
        for (const id of opening()) {
          const found = byId(row, id);
          if (found !== undefined) load(found);
        }
        return undefined;
      }),
    );
  }

  function opening(): string[] {
    const top = untrack(root);
    const levels = props.openLevels ?? 1;
    const start = showsRoot() ? [top] : (top.children ?? []);
    const open = start.flatMap((row) => openIds(row, showsRoot() ? levels : levels - 1));
    return props.compare === undefined ? open : [...new Set([...open, ...openToChanges(top)])];
  }

  function rows(): Row[] {
    loads();
    const top = root();
    if (showsRoot()) return [top];
    return [...(top.children ?? [])];
  }

  function copy(text: string): void {
    copier.copy(text).catch(() => {});
  }
  function copyValue(row: Row): void {
    const state = untrack(loads).get(row.id);
    const value = state !== undefined && typeof state === "object" ? state : row.value;
    copy((props.formatValue ?? inspectedJson)(value));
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

  function hasChildren(row: Row): boolean {
    if (row.value.kind === "remote") {
      const state = loads().get(row.id);
      return state === undefined || state === "loading" || (row.children?.length ?? 0) > 0;
    }
    return (row.children?.length ?? 0) > 0;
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
      case "list":
      case "object": {
        const counted = countSummary(value, messages());
        if (counted === undefined) {
          return (
            <span class={c.value}>
              <Pieces value={value} classes={c} />
            </span>
          );
        }
        return (
          <>
            <Show when={value.tag}>{(tag) => <span class={c.tag}>{tag()}</span>}</Show>
            <span class={c.summary}>{counted}</span>
          </>
        );
      }
      case "remote": {
        function state(): Load | undefined {
          return loads().get(row.id);
        }
        return (
          <>
            <span class={c.value}>
              <Pieces value={value} classes={c} />
            </span>
            <Show when={state() === "loading"}>
              <span class={c.pending} data-slot="value-inspector-loading">
                <Spinner label={messages().inspectorLoading} />
              </span>
            </Show>
            <Show when={state() === "gone"}>
              <span class={c.gone}>{messages().inspectorGone}</span>
            </Show>
          </>
        );
      }
      default:
        return (
          <span class={c.value}>
            <Pieces value={value} classes={c} />
          </span>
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
          {row.path.length === 0 ? row.key : row.pair === true ? `${row.key} =>` : `${row.key}:`}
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

  function topState(): Load | undefined {
    return showsRoot() ? undefined : loads().get(root().id);
  }

  return (
    <div class={arc(props.class, props.className)} data-slot="value-inspector">
      <Show when={topState() === "loading"}>
        <div class={cls().loading} data-slot="value-inspector-loading">
          <Spinner label={messages().inspectorLoading} />
          {messages().inspectorLoading}
        </div>
      </Show>
      <Show when={topState() === "gone"}>
        <div class={arc(cls().loading, cls().gone)}>{messages().inspectorGone}</div>
      </Show>
      <Tree<Row>
        ref={element.set}
        class={cls().root}
        data-slot="value-inspector-tree"
        aria-label={props["aria-label"]}
        aria-keyshortcuts="Control+C Meta+C Control+Shift+C Meta+Shift+C"
        items={rows()}
        getKey={(row: Row) => row.id}
        getTextValue={(row: Row) => row.key}
        getChildren={(row: Row) => row.children}
        defaultExpandedKeys={opening()}
        onExpandedChange={(keys: Set<Key>) => {
          for (const key of keys) {
            const row = byId(untrack(root), String(key));
            if (row !== undefined) load(row);
          }
        }}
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
            hasChildItems={hasChildren(row)}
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
