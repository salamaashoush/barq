import { type Child, For, Show, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { CircleAlert } from "@barqjs/lucide/icons/circle-alert";
import { Info } from "@barqjs/lucide/icons/info";
import { TriangleAlert } from "@barqjs/lucide/icons/triangle-alert";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  edge,
  fg,
  gap,
  glyph,
  layout,
  place,
  plainList,
  space,
  surface,
  tone,
  type,
} from "../style/index.ts";
import { EmptyState } from "./empty-state.tsx";

export type AttentionTone = "danger" | "warning" | "info";

export interface AttentionItem {
  id: string;
  tone: AttentionTone;
  title: Child;
  detail?: Child;
  /** The button or link that resolves the item. */
  action?: Child;
}

const PRIORITY: Readonly<Record<AttentionTone, number>> = {
  danger: 0,
  warning: 1,
  info: 2,
};

export const attentionListStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(surface.sunken, edge.bottom, layout.row, gap[2], place.paddedBar, type.label),
    count: arc(type.meta, type.numeric, type.normal),
    list: arc(plainList, layout.column),
    item: arc(layout.row, layout.wrap, gap[3], place.paddedBar, place.dividedItem),
    icon: arc(layout.noShrink, glyph.md, fg.tone),
    body: arc(layout.column, gap[0.5], layout.grow, layout.minZero, { flexBasis: "14rem" }),
    title: arc(type.label),
    detail: arc(type.meta),
    action: arc(layout.noShrink),
    empty: arc(place.paddedBar, { paddingBlock: space.x3 }),
  },
  variants: {
    tone: {
      danger: { icon: tone.danger },
      warning: { icon: tone.warning },
      info: { icon: tone.info },
    },
  },
  defaults: { tone: "info" },
});

export type AttentionListSlots = ReturnType<typeof attentionListStyles>;

export interface AttentionListProps extends Customisable<AttentionListSlots> {
  title: Child;
  items: readonly AttentionItem[];
  /**
   * Shown under the header when nothing needs attention.
   * @default "All clear"
   */
  emptyTitle?: string;
  emptyDescription?: string;
  id?: string;
}

interface ToneIconProps {
  tone: AttentionTone;
}

function ToneIcon(props: ToneIconProps) {
  return (
    <Show
      when={props.tone === "danger"}
      fallback={
        <Show when={props.tone === "warning"} fallback={<Info aria-hidden="true" />}>
          <TriangleAlert aria-hidden="true" />
        </Show>
      }
    >
      <CircleAlert aria-hidden="true" />
    </Show>
  );
}

/**
 * A severity-ordered triage panel listing what needs action right now
 * (`danger`, then `warning`, then `info`), each with a short explanation and
 * direct fix action.
 */
export function AttentionList(props: AttentionListProps) {
  const headingId = createUniqueId();

  function baseCls(): AttentionListSlots {
    return parts(attentionListStyles(), props.classes);
  }

  function sorted(): AttentionItem[] {
    return props.items.toSorted((a, b) => PRIORITY[a.tone] - PRIORITY[b.tone]);
  }

  return (
    <section
      id={props.id}
      aria-labelledby={headingId}
      class={arc(baseCls().root, props.class, props.className)}
      data-slot="attention-list"
    >
      <h2 id={headingId} class={baseCls().header} data-slot="attention-list-header">
        <span>{props.title}</span>
        <Show when={props.items.length > 0}>
          <span class={baseCls().count}>{String(props.items.length)}</span>
        </Show>
      </h2>

      <Show
        when={props.items.length > 0}
        fallback={
          <div class={baseCls().empty}>
            <EmptyState
              placement="section"
              kind="done"
              heading={props.emptyTitle ?? "All clear"}
              description={props.emptyDescription}
            />
          </div>
        }
      >
        <ul class={baseCls().list} data-slot="attention-list-items">
          <For each={sorted()}>
            {(item) => {
              function rowCls(): AttentionListSlots {
                return parts(attentionListStyles({ tone: item.tone }), props.classes);
              }
              return (
                <li class={rowCls().item} data-slot="attention-list-item" data-tone={item.tone}>
                  <span class={rowCls().icon}>
                    <ToneIcon tone={item.tone} />
                  </span>
                  <div class={rowCls().body}>
                    <span class={rowCls().title}>{item.title}</span>
                    <Show when={item.detail !== undefined}>
                      <span class={rowCls().detail}>{item.detail}</span>
                    </Show>
                  </div>
                  <Show when={item.action !== undefined}>
                    <div class={rowCls().action}>{item.action}</div>
                  </Show>
                </li>
              );
            }}
          </For>
        </ul>
      </Show>
    </section>
  );
}
