import {
  type Child,
  For,
  Show,
  children,
  createSignal,
  getOwner,
  isBlock,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import type { Key } from "@barqjs/aria/collections";
import { on } from "@barqjs/ui/conditions";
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
import {
  arcLayer as arc,
  edge,
  fg,
  gap,
  glyph,
  layout,
  panel,
  rhythm,
  space,
  truncate,
  type,
} from "@barqjs/arc/style";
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
  /** Muted, at the row's end: what it counts, `12 rows`, `k=7, 2 findings`. */
  description?: string;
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
    header: arc(layout.column, layout.noShrink, gap[2], edge.bottom, {
      paddingInlineStart: rhythm.inset,
      paddingInlineEnd: rhythm.edge,
      paddingBlock: space.x2,
    }),
    heading: arc(layout.row, gap[2], layout.minZero),
    icon: arc(layout.inlineCentre, layout.noShrink, glyph.lg, fg.muted),
    names: arc(layout.column, layout.grow, layout.minZero, gap[0.5]),
    title: arc(truncate, layout.minZero, {
      margin: "0px",
      fontSize: "var(--text-base)",
      lineHeight: "var(--text-base--line-height)",
      fontWeight: "var(--font-weight-semibold)",
    }),
    meta: arc(type.meta, type.numeric, truncate, layout.minZero, { margin: "0px" }),
    // The line's separators, between the parts that draw.
    metaPart: arc({ "& + &::before": { content: '" · "' } }),
    description: arc(type.body, fg.muted, { margin: "0px" }),
    actions: arc(layout.row, gap[1], layout.noShrink, layout.pushEnd),
    tabs: arc(layout.grow, layout.minZeroBlock),
    // A tab that has only something to say says it on the page's inset.
    panel: arc(layout.column, layout.minZero, {
      blockSize: "100%",
      minBlockSize: "0px",
      "& > [data-slot=empty-state]": { paddingInline: rhythm.inset, paddingBlock: space.x2 },
    }),
    // A tab's own content and the aside's column at its end.
    // Stretched, so a tab's content starts at the top beside the aside: a row
    // that centred its children put a one-row list in the middle of the tab.
    page: arc(layout.rowStretch, layout.minZero, { blockSize: "100%", minBlockSize: "0px" }),
    main: arc(layout.column, layout.grow, layout.minZero, { minBlockSize: "0px" }),
    aside: arc(layout.column, layout.noShrink, gap[4], layout.scrollBlock, edge.start, {
      inlineSize: "16rem",
      maxInlineSize: "40%",
      paddingInline: rhythm.inset,
      paddingBlock: space.x2,
      "&:empty": { display: "none" },
    }),
    scroll: arc(layout.grow, layout.minZeroBlock, layout.scrollBlock),
    facts: arc({ paddingInline: rhythm.inset, paddingBlock: space.x1 }),
    // The Overview's terms in one narrow column, as a details editor sets them.
    fact: arc({
      gridTemplateColumns: "7.5rem minmax(0, 1fr) auto",
      [on.cqBelowSm]: { gridTemplateColumns: "7.5rem minmax(0, 1fr) auto" },
    }),
    // A member's two lines, its name over its signature, from the page's inset.
    member: arc({ paddingInline: rhythm.inset, paddingBlock: rhythm.gap }),
    name: arc(type.mono),
    signature: arc(truncate, layout.minZero, { display: "block" }),
    code: arc(type.mono, type.meta, fg.default),
    detail: arc(type.mono, type.meta),
    doc: arc(type.meta),
    count: arc(type.meta, type.numeric, layout.nowrap),
    empty: arc(layout.grow, panel.padded),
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
  /** Before the title: the kind's glyph. Hidden from assistive tech. */
  icon?: Child;
  /** Plain facts on one muted line under the title, joined by " · ": `Module`, `Chain 0`. */
  meta?: readonly Child[];
  /** A sentence under the header's line: what the symbol is for. */
  description?: Child;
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
  /**
   * A column at the end of a tab, by the tab's id (`overview` for the
   * Overview): an analysis, the last runs. Drawn while it returns something.
   */
  aside?: (section: string) => Child | undefined;
  /** Where the split between a list and its member is kept. */
  storageKey?: string;
  /** In place of the tabs while there is nothing to show: being read, or not found. */
  empty?: SymbolPageEmpty;
}

const OVERVIEW = "overview";

/**
 * A page of one symbol of a network or a program: a module, a contract,
 * an interface, laid out as an editor's details page. Its header names it
 * with its glyph, a muted line of plain facts and its actions, its facts
 * open first, and each section is a tab of members (each a name over its
 * signature, a count at its end, the chosen one's `body` beside the list)
 * or of content the app draws: the code, a comparison. `aside` adds a
 * column at a tab's end.
 *
 * ```tsx
 * <SymbolPage
 *   title="coin"
 *   icon={<Box />}
 *   meta={["Module", "Chain 0"]}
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
            size="2xs"
            classes={{ item: c.member }}
            title={<span class={c.name}>{member.name}</span>}
            description={
              <span class={c.signature} title={memberLine(member)}>
                <Show when={member.signature}>
                  {(signature: () => string) => <span class={c.code}>{signature()}</span>}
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
              member.description === undefined ? undefined : (
                <span class={c.count}>{member.description}</span>
              )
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

  /**
   * The meta line's parts that draw. A list holding a part chosen by a plain
   * value reaches here as one Block; opening it builds nothing, since each
   * JSX part in the list is a Block of its own, built in its span.
   */
  function metaParts(): Child[] {
    const given: unknown = props.meta;
    const list = isBlock(given) ? (given as (scope: unknown) => unknown)(getOwner()) : given;
    if (!Array.isArray(list)) return [];
    return (list as Child[]).filter((part) => !children(() => part).isEmpty());
  }

  /**
   * A tab's content, with the aside's column at its end. The column is built
   * whether or not the aside draws, and hides while it is empty, since asking
   * the caller's function would build what it returns.
   */
  function withAside(id: string, content: () => Child): Child {
    const aside = props.aside;
    if (aside === undefined) return content();
    return (
      <div class={cls().page}>
        <div class={cls().main}>{content()}</div>
        <aside class={cls().aside} data-slot="symbol-page-aside">
          {aside(id)}
        </aside>
      </div>
    );
  }

  return (
    <div class={arc(cls().root, props.class, props.className)} data-slot="symbol-page">
      <header class={cls().header} data-slot="symbol-page-header">
        <div class={cls().heading}>
          <Given part={props.icon}>
            {(icon) => (
              <span class={cls().icon} data-slot="symbol-page-icon" aria-hidden="true">
                {icon()}
              </span>
            )}
          </Given>
          <div class={cls().names}>
            <h2 class={cls().title} title={props.title}>
              {props.title}
            </h2>
            <Show when={metaParts().length > 0}>
              <p class={cls().meta} data-slot="symbol-page-meta">
                <For each={metaParts()}>
                  {(part: Child) => <span class={cls().metaPart}>{part}</span>}
                </For>
              </p>
            </Show>
          </div>
          <Given part={props.actions}>
            {(actions) => <span class={cls().actions}>{actions()}</span>}
          </Given>
        </div>
        <Given part={props.description}>
          {(description) => (
            <p class={cls().description} data-slot="symbol-page-description">
              {description()}
            </p>
          )}
        </Given>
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
              return withAside(OVERVIEW, () => (
                <div class={cls().scroll}>
                  <div class={cls().facts}>
                    <DescriptionList
                      aria-label={messages().symbolOverview}
                      layout="inline"
                      density="compact"
                      classes={{ row: cls().fact }}
                      items={props.facts ?? []}
                    />
                  </div>
                </div>
              ));
            }
            function section(): SymbolSection | undefined {
              return props.sections.find((one) => one.id === tab.id);
            }
            return (
              <Show when={section() !== undefined}>
                {withAside(tab.id, () => sectionPanel(() => section() as SymbolSection))}
              </Show>
            );
          }}
        </ResponsiveTabs>
      </Show>
    </div>
  );
}

function memberLine(member: SymbolMember): string {
  return [member.signature, member.detail, member.doc]
    .filter((part) => part !== undefined && part !== "")
    .join(" ");
}
