import { type Child, Show, createEffect, createMemo, createSignal, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import { RefreshCw } from "@barqjs/lucide/icons/refresh-cw";
import { isServer } from "@barqjs/web";

import {
  type Customisable,
  EmptyState,
  IconButton,
  SegmentedControl,
  type TreeNode,
  TreeView,
  parts,
} from "@barqjs/arc";
import { useArcMessages } from "@barqjs/arc";
import { arcLayer as arc, control, edge, fg, gap, layout, space, type } from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";
import type { OpenOptions } from "./document-area.tsx";
import { PaneHeader } from "./pane.tsx";

const WORDS = {
  catalogRefresh: english.catalogRefresh,
  catalogSearch: english.catalogSearch,
  catalogScopes: english.catalogScopes,
  catalogLoading: english.catalogLoading,
  catalogFailed: english.catalogFailed,
  catalogEmpty: english.catalogEmpty,
  catalogNoMatches: english.catalogNoMatches,
};

/** An entry of a catalogue: a group, a module, a contract, one of its members. */
export interface CatalogNode {
  id: string;
  label: string;
  icon?: Child;
  /** After the label, quieter: "2 of 4 chains". */
  description?: string;
  /** At the row's end: a count, a status. */
  end?: Child;
  /** Words a search finds it by besides its label and description. */
  keywords?: readonly string[];
  children?: readonly CatalogNode[];
  /** Its children are read with `loadChildren` as it opens, or as a search needs them. */
  hasChildren?: boolean;
  /** Only holds others, as a namespace does: Enter folds it, and nothing opens. */
  group?: boolean;
}

/** Whether the catalogue has read its nodes, and why it could not. */
type LoadState = "loading" | "ready" | LoadFailure;

interface LoadFailure {
  failed: string;
}

/** Where a catalogue looks: this chain, all chains. */
export interface CatalogScope {
  id: string;
  label: string;
}

export const catalogViewStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, { blockSize: "100%", minBlockSize: "0px" }),
    filter: arc(layout.column, layout.noShrink, gap[1.5], edge.bottom, {
      paddingInline: space.x2,
      paddingBlock: space.x2,
    }),
    // The filter grows along a toolbar's row; in this column it keeps its height.
    search: arc(control.filter, { flex: "none" }),
    body: arc(layout.grow, layout.minZeroBlock, layout.scrollBlock),
    status: arc(type.meta, fg.muted, { padding: space.x3 }),
  },
});

type Slots = ReturnType<typeof catalogViewStyles>;

export interface CatalogViewProps extends Customisable<Slots> {
  /** The view's name, over it. */
  title: string;
  /** What it lists in `scope`. */
  load: (scope: string) => Promise<readonly CatalogNode[]>;
  /** A node's children, for a node with `hasChildren`. */
  loadChildren?: (id: string, scope: string) => Promise<readonly CatalogNode[]>;
  /** Where it can look; a switch over it shows with two or more. */
  scopes?: readonly CatalogScope[];
  scope?: string;
  defaultScope?: string;
  onScopeChange?: (scope: string) => void;
  /** Read again whenever this changes: a deploy, a network reset. */
  revision?: unknown;
  /**
   * Open a node. A press shows it as a preview (`preview: true`); Enter or a
   * double press keep it.
   */
  onOpen: (id: string, options: OpenOptions) => void;
  /** Header actions beside Refresh. */
  actions?: Child;
  /**
   * How many nodes' children a search reads at most, so a search on a large
   * network never reads every module. @default 40
   */
  searchLimit?: number;
  /** The node shown open beside it, chosen in the tree. */
  activeId?: string;
}

function matches(node: CatalogNode, needle: string): boolean {
  return [node.label, node.description ?? "", ...(node.keywords ?? [])].some((text) =>
    text.toLocaleLowerCase().includes(needle),
  );
}

/** The nodes a search keeps: a match whole, and what holds a match with only its matches. */
function filtered(
  nodes: readonly CatalogNode[],
  needle: string,
  children: (node: CatalogNode) => readonly CatalogNode[] | undefined,
): CatalogNode[] {
  const out: CatalogNode[] = [];
  for (const node of nodes) {
    const own = children(node);
    if (matches(node, needle)) {
      out.push(own === undefined ? node : { ...node, children: own });
      continue;
    }
    const inside = filtered(own ?? [], needle, children);
    if (inside.length > 0) out.push({ ...node, children: inside });
  }
  return out;
}

/** Nodes whose children are read when wanted, in `out`. */
function walkLazy(nodes: readonly CatalogNode[], out: CatalogNode[]): void {
  for (const node of nodes) {
    if (node.hasChildren === true && node.children === undefined) out.push(node);
    walkLazy(node.children ?? [], out);
  }
}

function ids(nodes: readonly CatalogNode[]): string[] {
  return nodes.flatMap((node) => [
    ...(node.children === undefined || node.children.length === 0 ? [] : [node.id]),
    ...ids(node.children ?? []),
  ]);
}

/**
 * A side bar view of what a network holds, grouped and searchable: modules
 * by namespace, contracts by address, on this chain or all of them.
 *
 * ```tsx
 * <CatalogView
 *   title="Modules"
 *   scopes={[{ id: "chain", label: "Chain 0" }, { id: "all", label: "All chains" }]}
 *   load={(scope) => listModules(scope)}
 *   loadChildren={(id) => membersOf(id)}
 *   onOpen={(id, how) => docs.open(`module://${id}`, how)}
 * />
 * ```
 *
 * The search keeps what matches by label, description or `keywords`, with
 * the groups that hold it open; past two letters it reads the children of
 * nodes that have them, at most `searchLimit`, so a member's name finds its
 * module. A press previews a node, Enter or a double press opens it.
 */
export function CatalogView(props: CatalogViewProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(catalogViewStyles(), props.classes);
  }
  const [ownScope, setOwnScope] = createSignal(
    untrack(() => props.defaultScope ?? props.scopes?.[0]?.id ?? ""),
    { ownedWrite: true },
  );
  function scope(): string {
    return props.scope ?? ownScope();
  }
  function changeScope(next: string): void {
    setOwnScope(next);
    props.onScopeChange?.(next);
  }
  const [nodes, setNodes] = createSignal<readonly CatalogNode[]>([], { ownedWrite: true });
  const [state, setState] = createSignal<LoadState>("loading", {
    ownedWrite: true,
  });
  const [query, setQuery] = createSignal("", { ownedWrite: true });
  const [loaded, setLoaded] = createSignal<ReadonlyMap<string, readonly CatalogNode[]>>(new Map(), {
    ownedWrite: true,
  });
  const [loading, setLoading] = createSignal<ReadonlySet<string>>(new Set(), { ownedWrite: true });
  const [closed, setClosed] = createSignal<ReadonlySet<string>>(new Set(), { ownedWrite: true });
  const [opened, setOpened] = createSignal<ReadonlySet<string>>(new Set(), { ownedWrite: true });
  const [reload, setReload] = createSignal(0, { ownedWrite: true });
  const [chosen, setChosen] = createSignal<string | undefined>(undefined, { ownedWrite: true });
  let epoch = 0;

  if (!isServer) {
    createEffect(
      () => [scope(), props.revision, reload()] as const,
      ([at]) => {
        const mine = ++epoch;
        setState("loading");
        props.load(at).then(
          (found) => {
            if (mine !== epoch) return;
            setNodes(found);
            setLoaded(new Map());
            setLoading(new Set<string>());
            setState("ready");
          },
          (error: unknown) => {
            if (mine !== epoch) return;
            setState({ failed: error instanceof Error ? error.message : String(error) });
          },
        );
      },
    );
  }

  function childrenOf(node: CatalogNode): readonly CatalogNode[] | undefined {
    return node.children ?? loaded().get(node.id);
  }

  function readChildren(id: string): void {
    const read = props.loadChildren;
    if (read === undefined || untrack(loaded).has(id) || untrack(loading).has(id)) return;
    const mine = epoch;
    setLoading(new Set([...untrack(loading), id]));
    read(id, untrack(scope)).then(
      (found) => {
        if (mine !== epoch) return;
        setLoaded(new Map([...untrack(loaded), [id, found]]));
        const rest = new Set(untrack(loading));
        rest.delete(id);
        setLoading(rest);
      },
      () => {
        if (mine !== epoch) return;
        setLoaded(new Map([...untrack(loaded), [id, []]]));
        const rest = new Set(untrack(loading));
        rest.delete(id);
        setLoading(rest);
      },
    );
  }

  if (!isServer) {
    createEffect(
      () => [query().trim(), nodes()] as const,
      ([text, all]) => {
        if (text.length < 2 || props.loadChildren === undefined) return undefined;
        const timer = setTimeout(() => {
          const lazy: CatalogNode[] = [];
          walkLazy(all, lazy);
          if (lazy.length > (props.searchLimit ?? 40)) return;
          for (const node of lazy) readChildren(node.id);
        }, 300);
        return () => clearTimeout(timer);
      },
    );
  }

  function needle(): string {
    return query().trim().toLocaleLowerCase();
  }

  function asTree(list: readonly CatalogNode[]): TreeNode[] {
    return list.map((node) => {
      const own = childrenOf(node);
      return {
        id: node.id,
        label: node.label,
        icon: node.icon,
        description: node.description,
        end: node.end,
        ...(own === undefined ? {} : { children: asTree(own) }),
        ...(node.hasChildren === true && own === undefined ? { hasChildren: true } : {}),
      };
    });
  }

  const shown = createMemo((): TreeNode[] => {
    const text = needle();
    const list = text === "" ? nodes() : filtered(nodes(), text, childrenOf);
    return asTree(list);
  });

  function expanded(): string[] {
    if (needle() !== "") return ids(shown());
    const top = shown()
      .filter((node) => (node.children?.length ?? 0) > 0)
      .map((node) => node.id);
    return [...new Set([...top, ...opened()])].filter((id) => !closed().has(id));
  }

  function remember(keys: Set<Key>): void {
    if (needle() !== "") return;
    const now = new Set([...keys].map(String));
    const before = new Set(expanded());
    const shut = new Set(untrack(closed));
    const kept = new Set(untrack(opened));
    for (const id of before) {
      if (!now.has(id)) {
        shut.add(id);
        kept.delete(id);
      }
    }
    for (const id of now) {
      if (!before.has(id)) {
        shut.delete(id);
        kept.add(id);
      }
    }
    setClosed(shut);
    setOpened(kept);
  }

  function find(list: readonly CatalogNode[], id: string): CatalogNode | undefined {
    for (const node of list) {
      if (node.id === id) return node;
      const inside = find(childrenOf(node) ?? [], id);
      if (inside !== undefined) return inside;
    }
    return undefined;
  }

  function open(key: Key, preview: boolean): void {
    const id = String(key);
    const node = find(untrack(nodes), id);
    if (node?.group !== true) {
      props.onOpen(id, { preview });
      return;
    }
    if (preview) return;
    const now = new Set(expanded());
    if (now.has(id)) now.delete(id);
    else now.add(id);
    remember(new Set(now));
  }

  function failure(): string | undefined {
    const now = state();
    return typeof now === "object" ? now.failed : undefined;
  }

  return (
    <div class={arc(cls().root, props.class, props.className)} data-slot="catalog-view">
      <PaneHeader
        title={props.title}
        actions={
          <>
            {props.actions}
            <IconButton
              label={messages().catalogRefresh}
              size="xs"
              variant="ghost"
              onPress={() => setReload((n) => n + 1)}
            >
              <RefreshCw />
            </IconButton>
          </>
        }
      />
      <div class={cls().filter} data-slot="catalog-view-filter">
        <input
          type="search"
          class={cls().search}
          data-slot="catalog-view-search"
          aria-label={messages().catalogSearch}
          placeholder={messages().catalogSearch}
          value={query()}
          onInput={(event: Event) => setQuery((event.currentTarget as HTMLInputElement).value)}
        />
        <Show when={(props.scopes?.length ?? 0) > 1}>
          <SegmentedControl
            aria-label={messages().catalogScopes}
            size="sm"
            value={scope()}
            onChange={(next) => changeScope(next)}
            items={(props.scopes ?? []).map((one) => ({ value: one.id, label: one.label }))}
          />
        </Show>
      </div>
      <div class={cls().body} data-slot="catalog-view-body">
        <Show
          when={failure() === undefined}
          fallback={
            <EmptyState
              placement="section"
              heading={messages().catalogFailed}
              description={failure()}
            />
          }
        >
          <Show
            when={shown().length > 0}
            fallback={
              <Show
                when={state() !== "loading"}
                fallback={<div class={cls().status}>{messages().catalogLoading}</div>}
              >
                <EmptyState
                  placement="section"
                  heading={needle() === "" ? messages().catalogEmpty : messages().catalogNoMatches}
                />
              </Show>
            }
          >
            <TreeView
              aria-label={props.title}
              items={shown()}
              openOn="enter"
              selectedKeys={[chosen() ?? props.activeId].filter((id) => id !== undefined)}
              onSelectionChange={(keys) => {
                const key = keys === "all" ? undefined : [...keys][0];
                if (key !== undefined) setChosen(String(key));
              }}
              expandedKeys={expanded()}
              onExpandedChange={remember}
              loadingKeys={loading()}
              onLoadChildren={readChildren}
              onPreview={(key) => open(key, true)}
              onAction={(key) => open(key, false)}
            />
          </Show>
        </Show>
      </div>
    </div>
  );
}
