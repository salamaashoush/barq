import { type Child, For, Show, createSignal, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import { Badge } from "@barqjs/ui/badge";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";

import {
  type Customisable,
  type DescriptionItem,
  DescriptionList,
  EmptyState,
  Given,
  List,
  ListItem,
  ResponsiveTabs,
  type TabItem,
  parts,
} from "@barqjs/arc";
import { useArcMessages } from "@barqjs/arc";
import { arcLayer as arc, edge, fg, gap, layout, space, truncate, type } from "@barqjs/arc/style";
import * as english from "@barqjs/arc/english";

const WORDS = {
  symbolOverview: english.symbolOverview,
  symbolPinned: english.symbolPinned,
  symbolChoose: english.symbolChoose,
};

/** One member of a symbol: a function, a capability, a table, a circuit. */
export interface SymbolMember {
  id: string;
  name: string;
  /** Its parameters and type as the language writes them: `(account:string amount:decimal)`. */
  signature?: string;
  /** Quieter, after the signature: a type that was inferred. */
  detail?: string;
  doc?: string;
  /** At the row's end: `managed`, `event`. */
  badges?: readonly string[];
  /** At the row's end: Show in the code, Watch. */
  actions?: Child;
  /** What the member shows once chosen, beside the list: a call form, a table's rows. */
  body?: () => Child;
}

/** A tab of a symbol's page: its members of one kind, or content of its own. */
export interface SymbolSection {
  id: string;
  label: string;
  icon?: Child;
  /** On its tab. @default how many members it has */
  count?: number;
  members?: readonly SymbolMember[];
  /** Drawn in place of a member list: the code, a comparison. */
  content?: () => Child;
}

export const symbolPageStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZero, { blockSize: "100%", minBlockSize: "0px" }),
    header: arc(layout.column, layout.noShrink, gap[1.5], edge.bottom, {
      paddingInline: space.x3,
      paddingBlock: space.x2,
    }),
    heading: arc(layout.row, gap[2], layout.minZero),
    title: arc(type.mono, truncate, layout.minZero, {
      margin: "0px",
      fontSize: "var(--text-sm)",
      fontWeight: "var(--font-weight-semibold)",
    }),
    meta: arc(type.meta, type.numeric, fg.muted, truncate),
    actions: arc(layout.row, gap[1], layout.noShrink, layout.pushEnd),
    tabs: arc(layout.grow, layout.minZeroBlock),
    panel: arc(layout.column, layout.minZero, { blockSize: "100%", minBlockSize: "0px" }),
    scroll: arc(layout.grow, layout.minZeroBlock, layout.scrollBlock),
    facts: arc({ padding: space.x3 }),
    signature: arc(type.mono, type.meta),
    detail: arc(type.mono, type.meta, fg.muted),
    doc: arc(type.meta, fg.muted),
    badges: arc(layout.row, gap[1]),
    empty: arc({ padding: space.x3 }),
  },
});

type Slots = ReturnType<typeof symbolPageStyles>;

/** What a symbol's page says while it has nothing to show. */
export interface SymbolPageEmpty {
  heading: string;
  description?: string;
}

export interface SymbolPageProps extends Customisable<Slots> {
  /** The symbol's name: `coin`, `counter`. */
  title: string;
  /** Beside the title: `Module`, `Chain 0`. */
  badges?: readonly string[];
  /** Quiet text after them: when it was read. */
  meta?: string;
  /** At the header's end. */
  actions?: Child;
  /** Values kept in view over every tab: reads that are watched. */
  pinned?: readonly DescriptionItem[];
  /** Its facts, in an Overview tab first: hash, governance, interfaces. */
  facts?: readonly DescriptionItem[];
  sections: readonly SymbolSection[];
  section?: string;
  defaultSection?: string;
  onSectionChange?: (id: string) => void;
  /** The member chosen in a section whose members have a `body`. @default the first */
  member?: string;
  onMemberChange?: (id: string) => void;
  /** Where the split between a list and its member is kept. */
  storageKey?: string;
  /** In place of the tabs while there is nothing to show: being read, or not found. */
  empty?: SymbolPageEmpty;
}

const OVERVIEW = "overview";

/**
 * A page of one symbol of a network or a program: a module, a contract,
 * an interface. Its header names it with its badges and actions, its facts
 * open first, and each section is a tab of members (each with its
 * signature, docs and badges, the chosen one's `body` beside the list) or of
 * content the app draws: the code, a comparison.
 *
 * ```tsx
 * <SymbolPage
 *   title="coin"
 *   badges={["Module", "Chain 0"]}
 *   facts={[{ term: "Hash", details: hash }]}
 *   sections={[
 *     { id: "code", label: "Code", content: () => <MonacoEditor value={code} readOnly /> },
 *     { id: "functions", label: "Functions", members: functions.map(asMember) },
 *   ]}
 * />
 * ```
 */
export function SymbolPage(props: SymbolPageProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(symbolPageStyles(), props.classes);
  }
  const [ownSection, setOwnSection] = createSignal<string | undefined>(
    untrack(() => props.defaultSection),
    { ownedWrite: true },
  );
  const [ownMember, setOwnMember] = createSignal<ReadonlyMap<string, string>>(new Map(), {
    ownedWrite: true,
  });

  function tabs(): TabItem[] {
    return [
      ...((props.facts?.length ?? 0) > 0
        ? [{ id: OVERVIEW, label: messages().symbolOverview }]
        : []),
      ...props.sections.map((section) => ({
        id: section.id,
        label: section.label,
        icon: section.icon,
        count: section.count ?? section.members?.length,
      })),
    ];
  }
  function selected(): string | undefined {
    const wanted = props.section ?? ownSection();
    const all = tabs();
    return all.some((tab) => tab.id === wanted) ? wanted : all[0]?.id;
  }
  function choose(id: string): void {
    setOwnSection(id);
    props.onSectionChange?.(id);
  }
  function chosen(section: SymbolSection): SymbolMember | undefined {
    const all = section.members ?? [];
    const wanted = props.member ?? ownMember().get(section.id);
    return all.find((member) => member.id === wanted) ?? all[0];
  }
  function pick(section: SymbolSection, id: string): void {
    setOwnMember(new Map([...untrack(ownMember), [section.id, id]]));
    props.onMemberChange?.(id);
  }

  function members(section: () => SymbolSection, choosing: () => boolean): Child {
    const c = cls();
    return (
      <List
        aria-label={section().label}
        items={section().members ?? []}
        getKey={(member: SymbolMember) => member.id}
        getTextValue={(member: SymbolMember) => member.name}
        selectionMode={choosing() ? "single" : "none"}
        selectionBehavior={choosing() ? "replace" : undefined}
        disallowEmptySelection={choosing()}
        selectedKeys={choosing() ? [chosen(section())?.id].filter((id) => id !== undefined) : []}
        onSelectionChange={(keys: "all" | Set<Key>) => {
          if (keys === "all") return;
          const key = [...keys][0];
          if (key !== undefined) pick(section(), String(key));
        }}
        divided
      >
        {(member: SymbolMember) => (
          <ListItem
            size="sm"
            title={<span class={type.mono}>{member.name}</span>}
            description={
              <span>
                <Show when={member.signature}>
                  {(signature: () => string) => <span class={c.signature}>{signature()}</span>}
                </Show>
                <Show when={member.detail}>
                  {(detail: () => string) => <span class={c.detail}>{` ${detail()}`}</span>}
                </Show>
                <Show when={member.doc}>
                  {(doc: () => string) => <span class={c.doc}>{` ${doc()}`}</span>}
                </Show>
              </span>
            }
            meta={
              (member.badges?.length ?? 0) > 0 ? (
                <span class={c.badges}>
                  <For each={member.badges ?? []}>
                    {(badge: string) => <Badge variant="outline">{badge}</Badge>}
                  </For>
                </span>
              ) : undefined
            }
            actions={member.actions}
          />
        )}
      </List>
    );
  }

  /** A section's tab, built once: what it shows follows the section as it changes. */
  function sectionPanel(section: () => SymbolSection): Child {
    const c = cls();
    const content = untrack(section).content;
    if (content !== undefined) return <div class={c.panel}>{content()}</div>;
    function choosing(): boolean {
      return (section().members ?? []).some((member) => member.body !== undefined);
    }
    return (
      <Show when={choosing()} fallback={<div class={c.scroll}>{members(section, choosing)}</div>}>
        <ResizablePanelGroup
          orientation="horizontal"
          autoSaveId={props.storageKey === undefined ? undefined : `${props.storageKey}:members`}
        >
          <ResizablePanel id={`${untrack(section).id}-list`} defaultSize={36} minSize="12rem">
            <div class={c.scroll}>{members(section, choosing)}</div>
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel id={`${untrack(section).id}-member`} defaultSize={64} minSize="18rem">
            <div class={c.scroll} data-slot="symbol-page-member">
              <For
                each={[chosen(section())].filter((member) => member !== undefined)}
                keyed={(member: SymbolMember) => member.id}
              >
                {(member: () => SymbolMember) => {
                  const body = untrack(member).body;
                  return body === undefined ? (
                    <div class={c.empty}>{messages().symbolChoose}</div>
                  ) : (
                    body()
                  );
                }}
              </For>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </Show>
    );
  }

  return (
    <div class={arc(cls().root, props.class, props.className)} data-slot="symbol-page">
      <header class={cls().header} data-slot="symbol-page-header">
        <div class={cls().heading}>
          <h2 class={cls().title} title={props.title}>
            {props.title}
          </h2>
          <For each={props.badges ?? []}>
            {(badge: string) => <Badge variant="secondary">{badge}</Badge>}
          </For>
          <Show when={props.meta}>
            {(meta: () => string) => <span class={cls().meta}>{meta()}</span>}
          </Show>
          <Given part={props.actions}>
            {(actions) => <span class={cls().actions}>{actions()}</span>}
          </Given>
        </div>
        <Show when={(props.pinned?.length ?? 0) > 0}>
          <DescriptionList
            aria-label={messages().symbolPinned}
            density="compact"
            items={props.pinned ?? []}
          />
        </Show>
      </header>
      <Show
        when={props.empty === undefined}
        fallback={
          <div class={cls().empty}>
            <EmptyState
              placement="section"
              heading={props.empty?.heading ?? ""}
              description={props.empty?.description}
            />
          </div>
        }
      >
        <ResponsiveTabs
          class={cls().tabs}
          aria-label={props.title}
          fill
          keepMounted
          items={tabs()}
          selectedKey={selected()}
          onSelectionChange={choose}
        >
          {(tab: TabItem) => {
            if (tab.id === OVERVIEW) {
              return (
                <div class={cls().scroll}>
                  <div class={cls().facts}>
                    <DescriptionList
                      aria-label={messages().symbolOverview}
                      density="compact"
                      items={props.facts ?? []}
                    />
                  </div>
                </div>
              );
            }
            function section(): SymbolSection | undefined {
              return props.sections.find((one) => one.id === tab.id);
            }
            return (
              <Show when={section() !== undefined}>
                {sectionPanel(() => section() as SymbolSection)}
              </Show>
            );
          }}
        </ResponsiveTabs>
      </Show>
    </div>
  );
}
