import { For, type JSXElement, Show, createMemo, createSignal, createUniqueId } from "@barqjs/core";
import type { Key } from "@barqjs/aria/collections";
import {
  EmptyState,
  type SettingSpec,
  type SettingSpecs,
  type Settings,
  SettingsView,
  TreeView,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  control,
  edge,
  layout,
  space,
  type as typography,
} from "@barqjs/arc/style";
import { on } from "@barqjs/ui/conditions";

/** The document id the Settings tab is opened under. */
export const SETTINGS_DOCUMENT = "settings://";

export interface SettingsEditorWords {
  /** Names the tab's region and its search field's label. */
  settings: string;
  search: string;
  /** The group of settings that name none. */
  general: string;
  contents: string;
}

interface SettingsEditorProps {
  settings: Settings<SettingSpecs>;
  words: SettingsEditorWords;
}

interface Group {
  id: string;
  label: string;
  keys: string[];
}

const styles = {
  root: arc(layout.column, layout.minZero, layout.container, { blockSize: "100%" }),
  header: arc(layout.row, layout.noShrink, edge.bottom, {
    paddingInline: space.x3,
    paddingBlock: space.x2,
  }),
  search: arc(control.filter, { flex: "1 1 auto", maxInlineSize: "60rem" }),
  body: arc(layout.row, layout.grow, layout.minZeroBlock, { alignItems: "stretch" }),
  contents: arc(layout.noShrink, layout.scrollBlock, edge.end, {
    display: { default: "none", [on.cqLg]: "block" },
    inlineSize: "12rem",
    paddingBlock: space.x2,
    paddingInline: space.x1,
  }),
  rows: arc(layout.grow, layout.minZero, layout.scrollBlock, {
    position: "relative",
    paddingBlockEnd: space.x6,
  }),
  group: arc(layout.column, { maxInlineSize: "60rem" }),
  heading: arc(typography.label, layout.flush, {
    fontWeight: "var(--font-weight-semibold)",
    paddingInline: space.x3,
    paddingBlockStart: space.x4,
    paddingBlockEnd: space.x1,
  }),
  empty: arc(layout.grow, layout.centre, { padding: space.x6 }),
};

function matches(key: string, spec: SettingSpec, group: string, needle: string): boolean {
  if (needle === "") return true;
  return [
    key,
    spec.label,
    spec.description,
    group,
    ...(spec.type === "choice" ? spec.options.map((option) => option.label) : []),
  ]
    .filter((part) => part !== undefined)
    .join(" ")
    .toLocaleLowerCase()
    .includes(needle);
}

/**
 * The Settings tab of a playground: a search field over the app's settings,
 * listed by group with a table of contents of the groups beside them, each
 * row arc's `SettingsView` row. A press in the contents scrolls to its group,
 * and scrolling marks the group being read.
 */
export function SettingsEditor(props: SettingsEditorProps): JSXElement {
  const prefix = createUniqueId();
  const [query, setQuery] = createSignal("");
  const [current, setCurrent] = createSignal<string | undefined>(undefined);
  let rows: HTMLElement | undefined;

  const groups = createMemo((): Group[] => {
    const needle = query().trim().toLocaleLowerCase();
    const byLabel = new Map<string, string[]>();
    for (const [key, spec] of Object.entries(props.settings.specs)) {
      const label = spec.group ?? props.words.general;
      const keys = byLabel.get(label) ?? [];
      if (matches(key, spec, label, needle)) keys.push(key);
      byLabel.set(label, keys);
    }
    return [...byLabel]
      .map(([label, keys], index) => ({ id: `${prefix}-${String(index)}`, label, keys }))
      .filter((group) => group.keys.length > 0);
  });

  function shown(): string | undefined {
    const all = groups();
    const wanted = current();
    return all.some((one) => one.id === wanted) ? wanted : all[0]?.id;
  }

  function reveal(id: string): void {
    setCurrent(id);
    rows?.querySelector<HTMLElement>(`[id="${id}"]`)?.scrollIntoView({ block: "start" });
  }

  function onScroll(): void {
    if (rows === undefined) return;
    const top = rows.getBoundingClientRect().top;
    let reached: string | undefined;
    for (const section of rows.querySelectorAll<HTMLElement>("[data-settings-group]")) {
      if (section.getBoundingClientRect().top - top > 8) break;
      reached = section.id;
    }
    if (reached !== undefined) setCurrent(reached);
  }

  return (
    <div
      class={styles.root}
      data-slot="playground-settings"
      role="region"
      aria-label={props.words.settings}
    >
      <div class={styles.header}>
        <input
          type="search"
          class={styles.search}
          data-slot="playground-settings-search"
          aria-label={props.words.search}
          placeholder={props.words.search}
          value={query()}
          onInput={(event: Event) => setQuery((event.currentTarget as HTMLInputElement).value)}
        />
      </div>
      <Show
        when={groups().length > 0}
        fallback={
          <div class={styles.empty} data-slot="playground-settings-empty">
            <EmptyState kind="filtered" onClearFilters={() => setQuery("")} />
          </div>
        }
      >
        <div class={styles.body}>
          <div class={styles.contents} data-slot="playground-settings-contents">
            <TreeView
              aria-label={props.words.contents}
              openOn="enter"
              items={groups().map((group) => ({ id: group.id, label: group.label }))}
              selectedKeys={shown() === undefined ? [] : [shown() as string]}
              onSelectionChange={(keys: "all" | Set<Key>) => {
                if (keys === "all") return;
                const [first] = keys;
                if (first !== undefined) reveal(String(first));
              }}
            />
          </div>
          <div
            class={styles.rows}
            data-slot="playground-settings-rows"
            ref={(element: HTMLElement) => {
              rows = element;
            }}
            onScroll={onScroll}
          >
            <For each={groups()} keyed={(group: Group) => group.label}>
              {(group: () => Group) => (
                <section
                  id={group().id}
                  class={styles.group}
                  data-settings-group=""
                  aria-labelledby={`${group().id}-heading`}
                >
                  <h3 id={`${group().id}-heading`} class={styles.heading}>
                    {group().label}
                  </h3>
                  <SettingsView settings={props.settings} keys={group().keys} />
                </section>
              )}
            </For>
          </div>
        </div>
      </Show>
    </div>
  );
}
