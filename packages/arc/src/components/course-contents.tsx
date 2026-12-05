import { type Child, For, Show, children, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Circle } from "@barqjs/lucide/icons/circle";
import { CircleCheck } from "@barqjs/lucide/icons/circle-check";
import { Lock } from "@barqjs/lucide/icons/lock";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  control,
  edge,
  expandChevron,
  fg,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  place,
  plainList,
  space,
  surface,
  tone,
  truncate,
  type,
} from "../style/index.ts";

export type ContentsItemState = "done" | "open" | "locked";

export interface ContentsPart {
  id: string;
  title: string;
  /** Optional video chapter timestamp (e.g. "04:12"). */
  time?: string;
  inset?: boolean;
  active?: boolean;
  onSelect?: () => void;
}

export interface ContentsItem {
  id: string;
  title: string;
  length?: string | null;
  state: ContentsItemState;
  href?: string;
  current?: boolean;
  onSelect?: () => void;
  parts?: readonly ContentsPart[];
}

export interface ContentsGroup {
  id: string;
  title: string;
  note?: string;
  items: readonly ContentsItem[];
}

export const courseContentsStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    group: arc(layout.column, { "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    groupToggle: arc(
      control.navRow,
      edge.none,
      focus.inset,
      interaction.pressable,
      layout.row,
      layout.between,
      gap[2],
      place.paddedSection,
    ),
    groupMeta: arc(layout.column, gap[0.5], layout.minZero),
    groupTitle: arc(type.label),
    groupNote: arc(type.meta),
    chevron: arc(expandChevron, fg.muted),
    itemList: arc(plainList, layout.column, edge.top),
    itemRow: arc(layout.column, { "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    itemLink: arc(
      layout.row,
      gap[2],
      place.paddedBar,
      control.navRow,
      edge.none,
      focus.inset,
      interaction.pressable,
      fg.default,
      {
        paddingBlock: space.x2_5,
        textDecorationLine: "none",
      },
    ),
    itemCurrent: arc(bg.primarySubtle),
    itemLocked: arc(fg.muted, { cursor: "not-allowed", opacity: "0.7" }),
    stateIcon: arc(layout.noShrink, glyph.sm),
    itemTitle: arc(type.sm, layout.grow, layout.minZero, truncate),
    itemLength: arc(type.meta, type.numeric, layout.noShrink),
    partList: arc(plainList, layout.column, surface.sunken, edge.top, {
      paddingBlock: space.x1,
    }),
    partButton: arc(
      layout.row,
      layout.between,
      gap[2],
      control.navRow,
      edge.none,
      focus.inset,
      interaction.pressable,
      interaction.hoverText,
      fg.muted,
      type.xs,
      {
        paddingBlock: space.x1_5,
        paddingInlineStart: space.x9,
      },
    ),
    partInset: arc({ paddingInlineStart: space.x12 }),
    partActive: arc(fg.primary, type.medium),
    empty: arc(type.meta, place.paddedSection),
  },
  variants: {
    state: {
      done: { stateIcon: arc(tone.success, fg.tone) },
      open: { stateIcon: arc(fg.faint) },
      locked: { stateIcon: arc(fg.faint) },
    },
  },
  defaults: { state: "open" },
});

export type CourseContentsSlots = ReturnType<typeof courseContentsStyles>;

export interface CourseContentsProps extends Customisable<CourseContentsSlots> {
  label: string;
  groups: readonly ContentsGroup[];
  emptyText?: Child;
  id?: string;
}

interface StateGlyphProps {
  state: ContentsItemState;
}

function StateGlyph(props: StateGlyphProps) {
  return (
    <Show
      when={props.state === "done"}
      fallback={
        <Show when={props.state === "locked"} fallback={<Circle aria-hidden="true" />}>
          <Lock aria-hidden="true" />
        </Show>
      }
    >
      <CircleCheck aria-hidden="true" />
    </Show>
  );
}

/**
 * Collapsible curriculum/course outline displaying units, lessons with
 * done/open/locked state and duration, and nested section headings or video
 * chapter timestamps under the currently active lesson.
 */
export function CourseContents(props: CourseContentsProps) {
  const emptyText = children(() => props.emptyText);
  function initialOpen(): ReadonlySet<string> {
    const active = props.groups.find((g) => g.items.some((i) => i.current === true));
    if (active !== undefined) return new Set([active.id]);
    const first = props.groups[0];
    return first !== undefined ? new Set([first.id]) : new Set();
  }

  const [openIds, setOpenIds] = createSignal<ReadonlySet<string>>(initialOpen(), {
    ownedWrite: true,
  });

  function baseCls(): CourseContentsSlots {
    return parts(courseContentsStyles(), props.classes);
  }

  function toggleGroup(id: string): void {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <nav
      id={props.id}
      aria-label={props.label}
      class={arc(baseCls().root, props.class, props.className)}
      data-slot="course-contents"
    >
      <For each={props.groups}>
        {(group) => {
          function isOpen(): boolean {
            return openIds().has(group.id);
          }
          return (
            <section class={baseCls().group} data-slot="course-contents-group">
              <button
                type="button"
                class={baseCls().groupToggle}
                aria-expanded={isOpen()}
                data-open={isOpen() ? "" : undefined}
                onClick={() => toggleGroup(group.id)}
              >
                <span class={baseCls().groupMeta}>
                  <span class={baseCls().groupTitle}>{group.title}</span>
                  <Show when={group.note !== undefined}>
                    <span class={baseCls().groupNote}>{group.note}</span>
                  </Show>
                </span>
                <ChevronRight class={baseCls().chevron} aria-hidden="true" />
              </button>

              <Show when={isOpen()}>
                <Show
                  when={group.items.length > 0}
                  fallback={
                    <p class={baseCls().empty}>
                      {emptyText.isEmpty() ? "No items in this section." : props.emptyText}
                    </p>
                  }
                >
                  <ol class={baseCls().itemList}>
                    <For each={group.items}>
                      {(item) => {
                        function rowCls(): CourseContentsSlots {
                          return parts(courseContentsStyles({ state: item.state }), props.classes);
                        }
                        const linkCls = arc(
                          rowCls().itemLink,
                          item.current === true ? rowCls().itemCurrent : undefined,
                          item.state === "locked" ? rowCls().itemLocked : undefined,
                        );
                        function renderRowBody() {
                          return (
                            <>
                              <span class={rowCls().stateIcon}>
                                <StateGlyph state={item.state} />
                              </span>
                              <span class={rowCls().itemTitle}>{item.title}</span>
                              <Show when={item.length !== undefined && item.length !== null}>
                                <span class={rowCls().itemLength}>{item.length}</span>
                              </Show>
                            </>
                          );
                        }

                        return (
                          <li
                            class={rowCls().itemRow}
                            data-slot="course-contents-item"
                            data-state={item.state}
                            data-current={item.current === true ? "" : undefined}
                          >
                            <Show
                              when={item.state !== "locked" && item.href !== undefined}
                              fallback={
                                <button
                                  type="button"
                                  class={linkCls}
                                  disabled={item.state === "locked"}
                                  aria-current={item.current === true ? "page" : undefined}
                                  onClick={() => item.onSelect?.()}
                                >
                                  {renderRowBody()}
                                </button>
                              }
                            >
                              <a
                                href={item.href}
                                class={linkCls}
                                aria-current={item.current === true ? "page" : undefined}
                              >
                                {renderRowBody()}
                              </a>
                            </Show>

                            <Show when={item.current === true && (item.parts?.length ?? 0) > 0}>
                              <ul class={rowCls().partList}>
                                <For each={item.parts ?? []}>
                                  {(part) => (
                                    <li>
                                      <button
                                        type="button"
                                        class={arc(
                                          rowCls().partButton,
                                          part.inset === true ? rowCls().partInset : undefined,
                                          part.active === true ? rowCls().partActive : undefined,
                                        )}
                                        aria-current={part.active === true ? "location" : undefined}
                                        onClick={() => part.onSelect?.()}
                                      >
                                        <span class={truncate}>{part.title}</span>
                                        <Show when={part.time !== undefined}>
                                          <span class={type.numeric}>{part.time}</span>
                                        </Show>
                                      </button>
                                    </li>
                                  )}
                                </For>
                              </ul>
                            </Show>
                          </li>
                        );
                      }}
                    </For>
                  </ol>
                </Show>
              </Show>
            </section>
          );
        }}
      </For>
    </nav>
  );
}
