import { type Child, For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Clock } from "@barqjs/lucide/icons/clock";
import { Send } from "@barqjs/lucide/icons/send";
import { Trash2 } from "@barqjs/lucide/icons/trash-2";
import { X } from "@barqjs/lucide/icons/x";
import { Skeleton } from "@barqjs/ui/skeleton";

import {
  type Customisable,
  EmptyState,
  FormattedDate,
  IconButton,
  type Moment,
  parts,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  gap,
  glyph,
  interaction,
  layout,
  place,
  plainList,
  space,
  surface,
  type,
} from "@barqjs/arc/style";

export interface ScheduledMessageItem {
  id: string;
  scheduledAt: Moment;
  channel?: string;
  body: Child;
}

export const scheduledPanelStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, layout.minZeroBlock, { overflow: "hidden" }),
    header: arc(surface.sunken, edge.bottom, layout.row, layout.between, gap[2], place.paddedBar),
    heading: arc(layout.row, gap[2], type.label, glyph.sm),
    body: arc(layout.column, layout.grow, layout.scrollBlock, gap[2], { padding: space.x3 }),
    list: arc(plainList, layout.column, gap[2]),
    item: arc(surface.bordered, interaction.hoverEdge, layout.column, gap[2], place.padded),
    itemHead: arc(layout.row, layout.between, gap[2]),
    scheduleMeta: arc(layout.row, layout.wrap, gap[1.5], type.meta, glyph.sm),
    actions: arc(layout.row, gap[1], layout.noShrink),
    content: arc(type.body),
    skeletonCard: arc(surface.bordered, layout.column, gap[2], place.padded),
  },
});

export type ScheduledPanelSlots = ReturnType<typeof scheduledPanelStyles>;

export interface ScheduledMessagesPanelProps extends Customisable<ScheduledPanelSlots> {
  items: readonly ScheduledMessageItem[];
  title?: string;
  loading?: boolean;
  onSendNow?: (id: string) => void;
  onCancel?: (id: string) => void;
  onClose?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  id?: string;
}

/**
 * Side panel displaying queued scheduled messages with their delivery time,
 * target channel, "Send now" and cancel actions, and skeleton/empty states.
 */
export function ScheduledMessagesPanel(props: ScheduledMessagesPanelProps) {
  function cls(): ScheduledPanelSlots {
    return parts(scheduledPanelStyles(), props.classes);
  }

  return (
    <aside
      id={props.id}
      aria-label={props.title ?? "Scheduled messages"}
      class={arc(cls().root, props.class, props.className)}
      data-slot="scheduled-messages-panel"
    >
      <header class={cls().header}>
        <h3 class={cls().heading}>
          <Clock aria-hidden="true" />
          <span>{props.title ?? "Scheduled messages"}</span>
        </h3>
        <Show when={props.onClose !== undefined}>
          <IconButton
            size="sm"
            variant="ghost"
            label="Close scheduled messages"
            onPress={() => props.onClose?.()}
          >
            <X />
          </IconButton>
        </Show>
      </header>

      <div class={cls().body}>
        <Show
          when={props.loading !== true}
          fallback={
            <For each={[0, 1, 2]}>
              {() => (
                <div class={cls().skeletonCard} aria-hidden="true">
                  <Skeleton style={{ height: "0.75rem", width: "40%" }} />
                  <Skeleton style={{ height: "2rem", width: "100%" }} />
                </div>
              )}
            </For>
          }
        >
          <Show
            when={props.items.length > 0}
            fallback={
              <EmptyState
                placement="section"
                icon={<Clock />}
                heading={props.emptyTitle ?? "No scheduled messages"}
                description={
                  props.emptyDescription ??
                  "Use the schedule button in the composer to queue a message for later."
                }
              />
            }
          >
            <ul class={cls().list}>
              <For each={props.items}>
                {(item) => (
                  <li class={cls().item} data-slot="scheduled-message-item">
                    <div class={cls().itemHead}>
                      <span class={cls().scheduleMeta}>
                        <Clock aria-hidden="true" />
                        <FormattedDate
                          value={item.scheduledAt}
                          options={{ dateStyle: "medium", timeStyle: "short" }}
                        />
                        <Show when={item.channel !== undefined}>
                          <span>{`· #${item.channel ?? ""}`}</span>
                        </Show>
                      </span>
                      <div class={cls().actions}>
                        <Show when={props.onSendNow !== undefined}>
                          <IconButton
                            size="sm"
                            variant="ghost"
                            label="Send now"
                            onPress={() => props.onSendNow?.(item.id)}
                          >
                            <Send />
                          </IconButton>
                        </Show>
                        <Show when={props.onCancel !== undefined}>
                          <IconButton
                            size="sm"
                            variant="ghost"
                            label="Cancel scheduled message"
                            onPress={() => props.onCancel?.(item.id)}
                          >
                            <Trash2 />
                          </IconButton>
                        </Show>
                      </div>
                    </div>
                    <div class={cls().content}>{item.body}</div>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </Show>
      </div>
    </aside>
  );
}
