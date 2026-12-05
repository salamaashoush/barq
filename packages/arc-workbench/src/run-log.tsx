import {
  type Child,
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  getOwner,
  onCleanup,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Eraser } from "@barqjs/lucide/icons/eraser";
import { History } from "@barqjs/lucide/icons/history";
import { RotateCcw } from "@barqjs/lucide/icons/rotate-ccw";
import { type KeyValueStore, indexedKeyValueStore } from "@barqjs/primitives/storage";
import { type MaybeAccessor, access } from "@barqjs/primitives/utils";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";
import { ToggleGroup, ToggleGroupItem } from "@barqjs/ui/toggle-group";

import {
  type ArcMessages,
  Button,
  type Customisable,
  DataTable,
  type DataTableColumn,
  EmptyState,
  HashDisplay,
  IconButton,
  StatusIcon,
  type StatusIconKind,
  parts,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  control,
  edge,
  fg,
  gap,
  layout,
  space,
  surface,
  truncate,
  type,
} from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";
import { centeredEmptyState } from "./panel-empty.ts";

const WORDS = {
  runLog: english.runLog,
  runLogEmpty: english.runLogEmpty,
  runLogNoMatches: english.runLogNoMatches,
  runLogFilter: english.runLogFilter,
  runLogRerun: english.runLogRerun,
  runLogClear: english.runLogClear,
  runLogTime: english.runLogTime,
  runLogStatus: english.runLogStatus,
  runLogKind: english.runLogKind,
  runLogTitle: english.runLogTitle,
  runLogScope: english.runLogScope,
  runLogReference: english.runLogReference,
  runLogDetail: english.runLogDetail,
  runLogPick: english.runLogPick,
  runLogCount: english.runLogCount,
  runPassed: english.runPassed,
  runFailed: english.runFailed,
  runRunning: english.runRunning,
  runPending: english.runPending,
};

export const RUN_STATUSES = ["running", "pending", "failed", "passed"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

/** One thing that ran: a call, a transaction sent, a deploy step, a simulation. */
export interface RunEntry {
  id: string;
  /** When it started, in milliseconds since the epoch. */
  time: number;
  /** What sort of run: `"local"`, `"send"`, `"deploy"`, `"simulate"`. */
  kind: string;
  /** What ran, in the code face: `coin.transfer`, `counter.increment()`. */
  title: string;
  /** Where it ran: `chain 0`, `preview`. */
  scope?: string;
  status: RunStatus;
  /** What it cost: gas, DUST. */
  cost?: RunCost;
  /** What names it elsewhere: a request key, a transaction hash, linked when it has `href`. */
  reference?: RunReference;
}

/** A run's cost under its unit's name: `{ label: "Gas", value: "704" }`. */
export interface RunCost {
  label: string;
  value: string;
}

/** What names a run elsewhere, linked when it has `href`. */
export interface RunReference {
  label: string;
  value: string;
  href?: string;
}

const ICONS: Readonly<Record<RunStatus, StatusIconKind>> = {
  running: "running",
  pending: "pending",
  failed: "failure",
  passed: "success",
};

type Words = Pick<ArcMessages, keyof typeof WORDS>;

function statusName(status: RunStatus, words: Words): string {
  switch (status) {
    case "running":
      return words.runRunning;
    case "pending":
      return words.runPending;
    case "failed":
      return words.runFailed;
    default:
      return words.runPassed;
  }
}

const TIME = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export const runLogStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, layout.clip, layout.container, surface.bordered, {
      blockSize: "100%",
    }),
    toolbar: arc(layout.row, layout.wrap, gap[2], edge.bottom, {
      alignItems: "center",
      boxSizing: "border-box",
      minBlockSize: "calc(var(--spacing) * 11 + 1px)",
      padding: space.x2,
    }),
    chips: arc(layout.minZero, layout.scrollInline),
    chip: arc(gap[1]),
    count: arc(type.numeric, fg.muted),
    search: control.filter,
    summary: arc(type.meta, type.numeric, layout.pushEnd, layout.nowrap),
    body: arc(layout.grow, layout.minZeroBlock),
    list: arc(layout.column, layout.minZero, { blockSize: "100%", overflow: "auto" }),
    detail: arc(layout.column, gap[2], layout.minZero, {
      blockSize: "100%",
      overflow: "auto",
      padding: space.x3,
    }),
    detailHead: arc(layout.row, gap[2], { alignItems: "center" }),
    detailTitle: arc(type.mono, type.sm, type.medium, truncate, layout.grow),
    detailFacts: arc(layout.row, layout.wrap, gap[3], type.meta),
    fact: arc(layout.inlineRow, gap[1]),
    status: arc(layout.inlineRow, gap[1], layout.nowrap),
    code: arc(type.mono, truncate),
    cell: arc(truncate, type.numeric, { display: "block" }),
    empty: arc(layout.grow, layout.centre, gap[2], type.sm, fg.muted, {
      padding: space.x4,
      textAlign: "center",
    }),
  },
  variants: {
    flush: { true: { root: arc(edge.none, { borderRadius: "0px" }) }, false: {} },
  },
});

type Slots = ReturnType<typeof runLogStyles>;

export interface RunLogProps<E extends RunEntry> extends Customisable<Slots> {
  /** Oldest first, as `runLogStore` keeps them; shown newest first. */
  entries: readonly E[];
  /** The entry open beside the list. */
  selected?: string;
  onSelect?: (id: string | undefined) => void;
  /** What the open entry did, in the domain's words: its command, result, events. */
  detail?: (entry: E) => Child;
  /** Runs the entry again; a Run again button in its detail. */
  onRerun?: (entry: E) => void;
  /** Whether `onRerun` can run this one. @default every entry */
  canRerun?: (entry: E) => boolean;
  /** Empties the log; a button at the toolbar's end. */
  onClear?: () => void;
  /** Kind and status chips and a search over what ran. @default true */
  filter?: boolean;
  /** Names the kinds in the chips and rows: `{ send: "Send" }`. @default the kind */
  kinds?: Readonly<Record<string, string>>;
  /** What fills the log while nothing has run: what will. */
  empty?: Child;
  /** No edge or corner of its own, inside a panel. */
  flush?: boolean;
  "aria-label"?: string;
}

/**
 * What ran, newest first, for any engine: calls, transactions sent, deploy
 * steps, simulations. Each row has its status, time, kind, what ran, where,
 * its cost and its reference; the chosen one opens beside the list with the
 * domain's own `detail` and Run again.
 *
 * ```tsx
 * <RunLog
 *   entries={log.entries()}
 *   selected={chosen()}
 *   onSelect={setChosen}
 *   detail={(entry) => <TransactionDetail entry={entry} />}
 *   onRerun={rerun}
 *   onClear={log.clear}
 * />
 * ```
 *
 * The toolbar's chips narrow it by status and kind and its search by what
 * ran, where and the reference, as the Problems panel's do. `runLogStore`
 * keeps the entries in IndexedDB per project.
 */
export function RunLog<E extends RunEntry>(props: RunLogProps<E>) {
  const messages = useArcMessages(WORDS);
  const [statuses, setStatuses] = createSignal<readonly RunStatus[]>([]);
  const [kinds, setKinds] = createSignal<readonly string[]>([]);
  const [query, setQuery] = createSignal("");
  function cls(): Slots {
    return parts(runLogStyles({ flush: props.flush === true }), props.classes);
  }
  function kindName(kind: string): string {
    return props.kinds?.[kind] ?? kind;
  }
  const present = createMemo(() => {
    const status = new Map<RunStatus, number>();
    const kind = new Map<string, number>();
    for (const entry of props.entries) {
      status.set(entry.status, (status.get(entry.status) ?? 0) + 1);
      kind.set(entry.kind, (kind.get(entry.kind) ?? 0) + 1);
    }
    return { status, kind };
  });
  const shown = createMemo(() => {
    const wantStatus = statuses();
    const wantKind = kinds();
    const text = query().trim().toLowerCase();
    return props.entries
      .filter(
        (entry) =>
          (wantStatus.length === 0 || wantStatus.includes(entry.status)) &&
          (wantKind.length === 0 || wantKind.includes(entry.kind)) &&
          (text === "" ||
            [entry.title, entry.scope, entry.reference?.value, kindName(entry.kind)]
              .filter((part) => part !== undefined)
              .some((part) => part.toLowerCase().includes(text))),
      )
      .toReversed();
  });
  function chosen(): E | undefined {
    return props.entries.find((entry) => entry.id === props.selected);
  }
  function clearFilters(): void {
    setStatuses([]);
    setKinds([]);
    setQuery("");
  }

  function columns(): DataTableColumn<E>[] {
    const words = messages();
    return [
      {
        id: "status",
        header: words.runLogStatus,
        accessorFn: (entry: E) => statusName(entry.status, words),
        cell: (info) => (
          <span class={cls().status}>
            <StatusIcon kind={ICONS[info.row.original.status]} status={info.row.original.status} />
            {statusName(info.row.original.status, words)}
          </span>
        ),
        width: "6.5rem",
      },
      {
        id: "time",
        header: words.runLogTime,
        accessorFn: (entry: E) => TIME.format(entry.time),
        cell: (info) => <span class={cls().cell}>{TIME.format(info.row.original.time)}</span>,
        width: "5.5rem",
      },
      {
        id: "kind",
        header: words.runLogKind,
        accessorFn: (entry: E) => kindName(entry.kind),
        cell: (info) => <span class={cls().cell}>{kindName(info.row.original.kind)}</span>,
        width: "5rem",
      },
      {
        id: "title",
        header: words.runLogTitle,
        accessorFn: (entry: E) => entry.title,
        cell: (info) => <span class={cls().code}>{info.row.original.title}</span>,
        isRowHeader: true,
        width: "minmax(12rem, 2fr)",
      },
      {
        id: "scope",
        header: words.runLogScope,
        accessorFn: (entry: E) => entry.scope ?? "",
        cell: (info) => <span class={cls().cell}>{info.row.original.scope ?? ""}</span>,
        width: "6rem",
        hideBelow: "sm",
      },
      {
        id: "cost",
        header: props.entries.find((entry) => entry.cost !== undefined)?.cost?.label ?? "",
        accessorFn: (entry: E) => entry.cost?.value ?? "",
        cell: (info) => <span class={cls().cell}>{info.row.original.cost?.value ?? ""}</span>,
        align: "end",
        width: "5.5rem",
      },
      {
        id: "reference",
        header: words.runLogReference,
        accessorFn: (entry: E) => entry.reference?.value ?? "",
        cell: (info) => <span class={cls().code}>{info.row.original.reference?.value ?? ""}</span>,
        width: "minmax(8rem, 1fr)",
        hideBelow: "md",
      },
    ];
  }

  function detailOf(entry: E) {
    const words = messages();
    return (
      <div class={cls().detail} data-slot="run-log-detail" aria-label={words.runLogDetail}>
        <div class={cls().detailHead}>
          <StatusIcon
            kind={ICONS[entry.status]}
            status={entry.status}
            label={statusName(entry.status, words)}
          />
          <span class={cls().detailTitle} title={entry.title}>
            {entry.title}
          </span>
          <Show when={props.onRerun !== undefined && (props.canRerun?.(entry) ?? true)}>
            <Button size="xs" variant="secondary" onPress={() => props.onRerun?.(entry)}>
              <RotateCcw aria-hidden="true" />
              {words.runLogRerun}
            </Button>
          </Show>
        </div>
        <div class={cls().detailFacts}>
          <span class={cls().fact}>
            {kindName(entry.kind)}
            <Show when={entry.scope !== undefined}>
              <span>{`· ${entry.scope ?? ""}`}</span>
            </Show>
          </span>
          <span class={cls().fact}>{TIME.format(entry.time)}</span>
          <Show when={entry.cost}>
            {(cost: () => RunCost) => (
              <span class={cls().fact}>{`${cost().value} ${cost().label}`}</span>
            )}
          </Show>
          <Show when={entry.reference}>
            {(reference: () => RunReference) => (
              <span class={cls().fact}>
                {reference().label}
                <HashDisplay value={reference().value} href={reference().href} chars={8} />
              </span>
            )}
          </Show>
        </div>
        {props.detail?.(entry)}
      </div>
    );
  }

  return (
    <div
      class={arc(cls().root, props.class, props.className)}
      data-slot="run-log"
      role="region"
      aria-label={props["aria-label"] ?? messages().runLog}
    >
      <Show when={props.filter !== false || props.onClear !== undefined}>
        <div class={cls().toolbar} data-slot="run-log-toolbar">
          <Show when={props.filter !== false}>
            <Show when={present().status.size > 1}>
              <ToggleGroup
                type="multiple"
                variant="outline"
                size="xs"
                class={cls().chips}
                aria-label={messages().runLogStatus}
                value={[...statuses()]}
                onValueChange={(value: string | string[]) => {
                  setStatuses((Array.isArray(value) ? value : [value]) as RunStatus[]);
                }}
              >
                <For each={RUN_STATUSES.filter((status) => present().status.has(status))}>
                  {(status: RunStatus) => (
                    <ToggleGroupItem value={status} class={cls().chip} data-slot="run-log-status">
                      <StatusIcon kind={ICONS[status]} />
                      {statusName(status, messages())}
                      <span class={cls().count}>{present().status.get(status)}</span>
                    </ToggleGroupItem>
                  )}
                </For>
              </ToggleGroup>
            </Show>
            <Show when={present().kind.size > 1}>
              <ToggleGroup
                type="multiple"
                variant="outline"
                size="xs"
                class={cls().chips}
                aria-label={messages().runLogKind}
                value={[...kinds()]}
                onValueChange={(value: string | string[]) => {
                  setKinds(Array.isArray(value) ? value : [value]);
                }}
              >
                <For each={[...present().kind.keys()]}>
                  {(kind: string) => (
                    <ToggleGroupItem value={kind} class={cls().chip} data-slot="run-log-kind">
                      {kindName(kind)}
                      <span class={cls().count}>{present().kind.get(kind)}</span>
                    </ToggleGroupItem>
                  )}
                </For>
              </ToggleGroup>
            </Show>
            <input
              type="search"
              class={cls().search}
              data-slot="run-log-search"
              aria-label={messages().runLogFilter}
              placeholder={messages().runLogFilter}
              value={query()}
              onInput={(event: Event) => setQuery((event.currentTarget as HTMLInputElement).value)}
            />
          </Show>
          <span class={cls().summary} role="status">
            {props.entries.length === 0
              ? ""
              : messages().runLogCount(shown().length, props.entries.length)}
          </span>
          <Show when={props.onClear !== undefined}>
            <IconButton
              label={messages().runLogClear}
              size="xs"
              tooltipSide="bottom"
              isDisabled={props.entries.length === 0}
              onPress={() => props.onClear?.()}
            >
              <Eraser />
            </IconButton>
          </Show>
        </div>
      </Show>
      <div class={cls().body}>
        <Show
          when={shown().length > 0}
          fallback={
            <div class={cls().empty} data-slot="run-log-empty">
              <EmptyState
                placement="section"
                classes={centeredEmptyState}
                icon={props.entries.length === 0 ? <History /> : undefined}
                kind={props.entries.length === 0 ? "empty" : "filtered"}
                heading={
                  props.entries.length === 0 ? messages().runLogEmpty : messages().runLogNoMatches
                }
                description={props.entries.length === 0 ? props.empty : undefined}
                onClearFilters={clearFilters}
              />
            </div>
          }
        >
          <ResizablePanelGroup orientation="horizontal" autoSaveId="arc-run-log">
            <ResizablePanel id="run-log-list" defaultSize={chosen() === undefined ? 100 : 58}>
              <div class={cls().list}>
                <DataTable
                  label={props["aria-label"] ?? messages().runLog}
                  density="compact"
                  data={shown()}
                  getRowId={(entry: E) => entry.id}
                  columns={columns()}
                  activeKey={props.selected ?? null}
                  onRowAction={(entry: E) =>
                    props.onSelect?.(entry.id === props.selected ? undefined : entry.id)
                  }
                />
              </div>
            </ResizablePanel>
            <Show when={chosen()}>
              {(entry: () => E) => (
                <>
                  <ResizableHandle />
                  <ResizablePanel id="run-log-detail" defaultSize={42} minSize="16rem">
                    {detailOf(entry())}
                  </ResizablePanel>
                </>
              )}
            </Show>
          </ResizablePanelGroup>
        </Show>
      </div>
    </div>
  );
}

export interface RunLogStoreOptions {
  /** The project's log: `pact-playground/token`. A new key loads that project's log. */
  key: MaybeAccessor<string>;
  /** The latest this many are kept. @default 200 */
  keep?: number;
  /** @default the IndexedDB database `arc-run-log` */
  store?: KeyValueStore;
}

export interface RunLogStore<E extends RunEntry> {
  /** Oldest first. */
  entries(): readonly E[];
  /** Whether the project's log has been read back. */
  loaded(): boolean;
  record(entry: E): void;
  update(id: string, patch: Partial<E>): void;
  clear(): void;
}

let shared: KeyValueStore | undefined;

/**
 * A `RunLog`'s entries kept per project in IndexedDB, so a log follows its
 * project across reloads and a large result does not meet `localStorage`'s
 * quota. Entries are written as given, so anything structured clone copies
 * may ride on them: a result, its events, the request to run again.
 *
 * ```ts
 * const log = runLogStore<Transaction>({ key: () => `pact-playground/${project()}` });
 * log.record({ id, time: Date.now(), kind: "send", title: "coin.transfer", status: "running" });
 * ```
 *
 * What is recorded before the project's log has loaded joins it after what
 * was kept. Inside an owner a changing `key` is followed.
 */
export function runLogStore<E extends RunEntry>(options: RunLogStoreOptions): RunLogStore<E> {
  const store = options.store ?? (shared ??= indexedKeyValueStore("arc-run-log"));
  const keep = options.keep ?? 200;
  const [entries, setEntries] = createSignal<readonly E[]>([], { ownedWrite: true });
  const [loaded, setLoaded] = createSignal(false, { ownedWrite: true });
  let key = untrack(() => access(options.key));
  let held: readonly E[] = [];
  let generation = 0;

  function write(next: readonly E[]): void {
    held = next.slice(-keep);
    setEntries(held);
    if (untrack(loaded)) void store.set(key, held).catch(() => undefined);
  }
  function load(at: string): void {
    key = at;
    generation += 1;
    const mine = generation;
    held = [];
    setEntries([]);
    setLoaded(false);
    void store.get<readonly E[]>(at).then(
      (kept) => {
        if (mine !== generation) return;
        const early = held;
        held = [...(kept ?? []), ...early].slice(-keep);
        setEntries(held);
        setLoaded(true);
        if (early.length > 0) void store.set(at, held).catch(() => undefined);
      },
      () => {
        if (mine === generation) setLoaded(true);
      },
    );
  }

  if (getOwner() !== null && typeof options.key === "function") {
    createEffect(
      () => access(options.key),
      (next) => {
        if (next !== key || !untrack(loaded)) load(next);
      },
    );
    onCleanup(() => {
      generation += 1;
    });
  } else {
    load(key);
  }

  return {
    entries,
    loaded,
    record(entry) {
      write([...held, entry]);
    },
    update(id, patch) {
      write(held.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
    },
    clear() {
      write([]);
    },
  };
}
