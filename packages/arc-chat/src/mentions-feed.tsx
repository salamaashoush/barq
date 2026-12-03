import { type Child, For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { AtSign } from "@barqjs/lucide/icons/at-sign";
import { CheckCheck } from "@barqjs/lucide/icons/check-check";
import { Hash } from "@barqjs/lucide/icons/hash";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { Skeleton } from "@barqjs/ui/skeleton";
import { tokens } from "@barqjs/ui/theme/tokens";

import {
  type Customisable,
  EmptyState,
  type Moment,
  PersonAvatar,
  RelativeTime,
  parts,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  bg,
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
  square,
  surface,
  type,
} from "@barqjs/arc/style";

export interface MentionItem {
  id: string;
  authorName: string;
  authorAvatar?: string;
  channelName?: string;
  sentAt: Moment;
  body: Child;
  read: boolean;
}

export const mentionsFeedStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(
      surface.sunken,
      edge.bottom,
      layout.row,
      layout.between,
      layout.wrap,
      gap[2],
      place.paddedBar,
      { paddingBlock: space.x3 },
    ),
    titleGroup: arc(layout.row, gap[2], type.label, glyph.sm),
    list: arc(plainList, layout.column),
    row: arc({ "& + &": { borderBlockStart: `1px solid ${tokens.border}` } }),
    rowButton: arc(
      layout.row,
      gap[3],
      bg.transparent,
      edge.none,
      focus.inset,
      interaction.pressable,
      place.paddedBar,
      {
        width: "100%",
        paddingBlock: space.x3,
        textAlign: "start",
        alignItems: "flex-start",
        ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 45%, transparent)" },
      },
    ),
    rowUnread: arc({
      backgroundColor: "color-mix(in oklab, var(--primary) 4%, transparent)",
      "& [data-slot=person-avatar]": {
        boxShadow: `0 0 0 1px ${tokens.border}`,
      },
    }),
    rowBody: arc(layout.column, gap[1], layout.grow, layout.minZero),
    metaRow: arc(layout.row, layout.wrap, gap[2]),
    author: arc(type.label),
    channel: arc(layout.inlineRow, gap[0.5], type.meta, glyph.sm),
    time: arc(type.meta),
    snippet: arc(type.body),
    unreadDot: arc(rounded.full, square.x2, bg.primary, layout.noShrink, {
      marginBlockStart: space.x1_5,
    }),
    empty: arc({ padding: space.x4 }),
    skeletonRow: arc(layout.row, gap[3], place.paddedBar, { paddingBlock: space.x3 }),
  },
});

export type MentionsFeedSlots = ReturnType<typeof mentionsFeedStyles>;

export interface MentionsFeedProps extends Customisable<MentionsFeedSlots> {
  items: readonly MentionItem[];
  title?: string;
  loading?: boolean;
  onSelect?: (item: MentionItem) => void;
  onMarkAllRead?: () => void;
  markingAll?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  id?: string;
}

/**
 * Activity and `@mentions` inbox listing unread/read mentions with channel
 * context, unread counters, "Mark all as read", and direct jump callbacks.
 */
export function MentionsFeed(props: MentionsFeedProps) {
  function cls(): MentionsFeedSlots {
    return parts(mentionsFeedStyles(), props.classes);
  }

  function unreadCount(): number {
    return props.items.filter((i) => !i.read).length;
  }

  return (
    <section
      id={props.id}
      aria-label={props.title ?? "Activity & mentions"}
      class={arc(cls().root, props.class, props.className)}
      data-slot="mentions-feed"
    >
      <header class={cls().header}>
        <div class={cls().titleGroup}>
          <AtSign aria-hidden="true" />
          <span>{props.title ?? "Activity"}</span>
          <Show when={unreadCount() > 0}>
            <Badge variant="secondary">{`${String(unreadCount())} unread`}</Badge>
          </Show>
        </div>
        <Show when={unreadCount() > 0 && props.onMarkAllRead !== undefined}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={props.markingAll === true}
            onPress={() => props.onMarkAllRead?.()}
          >
            <CheckCheck aria-hidden="true" />
            Mark all as read
          </Button>
        </Show>
      </header>

      <Show
        when={props.loading !== true}
        fallback={
          <For each={[0, 1, 2]}>
            {() => (
              <div class={cls().skeletonRow} aria-hidden="true">
                <Skeleton style={{ width: "2rem", height: "2rem", borderRadius: "9999px" }} />
                <div class={arc(layout.column, gap[1.5], layout.grow)}>
                  <Skeleton style={{ height: "0.75rem", width: "35%" }} />
                  <Skeleton style={{ height: "1rem", width: "85%" }} />
                </div>
              </div>
            )}
          </For>
        }
      >
        <Show
          when={props.items.length > 0}
          fallback={
            <div class={cls().empty}>
              <EmptyState
                placement="section"
                icon={<AtSign />}
                heading={props.emptyTitle ?? "No mentions yet"}
                description={
                  props.emptyDescription ??
                  "When teammates mention you in a channel, it shows up here."
                }
              />
            </div>
          }
        >
          <ul class={cls().list}>
            <For each={props.items}>
              {(item) => (
                <li
                  class={cls().row}
                  data-slot="mention-item"
                  data-unread={!item.read ? "" : undefined}
                >
                  <button
                    type="button"
                    class={arc(cls().rowButton, !item.read ? cls().rowUnread : undefined)}
                    onClick={() => props.onSelect?.(item)}
                  >
                    <PersonAvatar
                      person={{ name: item.authorName, src: item.authorAvatar }}
                      size="sm"
                    />
                    <div class={cls().rowBody}>
                      <div class={cls().metaRow}>
                        <span class={cls().author}>{item.authorName}</span>
                        <Show when={item.channelName !== undefined}>
                          <span class={cls().channel}>
                            <Hash aria-hidden="true" />
                            <span>{item.channelName}</span>
                          </span>
                        </Show>
                        <span class={cls().time}>
                          <RelativeTime value={item.sentAt} />
                        </span>
                      </div>
                      <div class={cls().snippet}>{item.body}</div>
                    </div>
                    <Show when={!item.read}>
                      <span class={cls().unreadDot} aria-label="Unread" />
                    </Show>
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Show>
    </section>
  );
}
