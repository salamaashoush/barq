import { type Child, For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Pin } from "@barqjs/lucide/icons/pin";
import { PinOff } from "@barqjs/lucide/icons/pin-off";
import { X } from "@barqjs/lucide/icons/x";
import { Skeleton } from "@barqjs/ui/skeleton";

import {
  type Customisable,
  EmptyState,
  IconButton,
  type Moment,
  PersonAvatar,
  RelativeTime,
  parts,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  control,
  edge,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  place,
  plainList,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";

export interface PinnedMessageItem {
  id: string;
  authorName: string;
  authorAvatar?: string;
  sentAt: Moment;
  body: Child;
  pinnedBy?: string;
}

export const pinnedPanelStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, layout.minZeroBlock, { overflow: "hidden" }),
    header: arc(surface.sunken, edge.bottom, layout.row, layout.between, gap[2], place.paddedBar),
    heading: arc(layout.row, gap[2], type.label, glyph.sm),
    body: arc(layout.column, layout.grow, layout.scrollBlock, gap[2], { padding: space.x3 }),
    list: arc(plainList, layout.column, gap[2]),
    item: arc(surface.bordered, interaction.hoverEdge, layout.column, gap[2], place.padded),
    itemHead: arc(layout.row, layout.between, gap[2]),
    author: arc(layout.row, gap[2], layout.minZero),
    authorMeta: arc(layout.column, gap[0.5], layout.minZero),
    authorName: arc(type.label),
    timestamp: arc(type.meta),
    content: arc(type.body),
    jump: arc(control.bare, focus.visible, rounded.sm, { textAlign: "start", width: "100%" }),
    pinnedBy: arc(type.meta),
    skeletonCard: arc(surface.bordered, layout.column, gap[2], place.padded),
  },
});

export type PinnedPanelSlots = ReturnType<typeof pinnedPanelStyles>;

export interface PinnedMessagesPanelProps extends Customisable<PinnedPanelSlots> {
  items: readonly PinnedMessageItem[];
  title?: string;
  loading?: boolean;
  onJump?: (id: string) => void;
  onUnpin?: (id: string) => void;
  onClose?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  id?: string;
}

/**
 * Side panel showing pinned or saved channel messages with author avatars,
 * relative timestamps, jump-to-message navigation, unpin controls, and loading
 * skeletons.
 */
export function PinnedMessagesPanel(props: PinnedMessagesPanelProps) {
  function cls(): PinnedPanelSlots {
    return parts(pinnedPanelStyles(), props.classes);
  }

  return (
    <aside
      id={props.id}
      aria-label={props.title ?? "Pinned messages"}
      class={arc(cls().root, props.class, props.className)}
      data-slot="pinned-messages-panel"
    >
      <header class={cls().header}>
        <h3 class={cls().heading}>
          <Pin aria-hidden="true" />
          <span>{props.title ?? "Pinned messages"}</span>
        </h3>
        <Show when={props.onClose !== undefined}>
          <IconButton
            size="sm"
            variant="ghost"
            label="Close pinned messages"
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
                  <Skeleton style={{ height: "0.875rem", width: "45%" }} />
                  <Skeleton style={{ height: "2.25rem", width: "100%" }} />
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
                icon={<Pin />}
                heading={props.emptyTitle ?? "No pinned messages"}
                description={
                  props.emptyDescription ??
                  "Pin important messages so everyone in the channel can find them quickly."
                }
              />
            }
          >
            <ul class={cls().list}>
              <For each={props.items}>
                {(item) => (
                  <li class={cls().item} data-slot="pinned-message-item">
                    <div class={cls().itemHead}>
                      <div class={cls().author}>
                        <PersonAvatar
                          person={{ name: item.authorName, src: item.authorAvatar }}
                          size="sm"
                        />
                        <div class={cls().authorMeta}>
                          <span class={cls().authorName}>{item.authorName}</span>
                          <span class={cls().timestamp}>
                            <RelativeTime value={item.sentAt} />
                          </span>
                        </div>
                      </div>
                      <Show when={props.onUnpin !== undefined}>
                        <IconButton
                          size="sm"
                          variant="ghost"
                          label={`Unpin message from ${item.authorName}`}
                          onPress={() => props.onUnpin?.(item.id)}
                        >
                          <PinOff />
                        </IconButton>
                      </Show>
                    </div>
                    <Show
                      when={props.onJump !== undefined}
                      fallback={<div class={cls().content}>{item.body}</div>}
                    >
                      <button
                        type="button"
                        class={arc(cls().content, cls().jump)}
                        data-slot="pinned-message-jump"
                        onClick={() => props.onJump?.(item.id)}
                      >
                        {item.body}
                      </button>
                    </Show>
                    <Show when={item.pinnedBy !== undefined}>
                      <span class={cls().pinnedBy}>{`Pinned by ${item.pinnedBy ?? ""}`}</span>
                    </Show>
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
