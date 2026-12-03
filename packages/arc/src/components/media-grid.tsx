import { type Child, For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Check } from "@barqjs/lucide/icons/check";
import { CircleAlert } from "@barqjs/lucide/icons/circle-alert";
import { File } from "@barqjs/lucide/icons/file";
import { RotateCcw } from "@barqjs/lucide/icons/rotate-ccw";
import { X } from "@barqjs/lucide/icons/x";
import { Button } from "@barqjs/ui/button";
import { Checkbox } from "@barqjs/ui/checkbox";
import { Progress } from "@barqjs/ui/progress";
import { Skeleton } from "@barqjs/ui/skeleton";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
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
  tone,
  truncate,
  type,
} from "../style/index.ts";
import { ActionMenu, type MenuAction } from "./action-menu.tsx";
import { EmptyState, type EmptyStateProps } from "./empty-state.tsx";
import type { UploadItem } from "./file-upload.tsx";
import { IconButton } from "./icon-button.tsx";
import { type SelectionAction, SelectionBar } from "./selection-bar.tsx";

export type MediaGridShape = "landscape" | "square";

export interface MediaGridTile<T> {
  /** Image URL for the tile thumbnail, or `null` to render `icon` / fallback glyph. */
  src: (item: T) => string | null;
  /** Optional CSS `object-position` (e.g. from `focusPosition(point)`). */
  position?: (item: T) => string | undefined;
  /** Optional fallback icon when `src(item)` is `null`. */
  icon?: (item: T) => Child;
  title: (item: T) => string;
  fact?: (item: T) => Child;
}

export interface MediaGridSelection {
  selected: ReadonlySet<string>;
  onChange: (selected: ReadonlySet<string>) => void;
  /** Allow multiple items to be selected with Shift-click and Cmd/Ctrl+A. @default true */
  multiple?: boolean;
}

export interface MediaGridUploads {
  items: readonly UploadItem[];
  onCancel?: (id: string) => void;
  onRetry?: (id: string) => void;
  onDismiss?: (id: string) => void;
}

export const mediaGridStyles = variants({
  slots: {
    root: arc(layout.column, gap[4], layout.minZero),
    grid: arc(plainList, gap[3], {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(12.5rem, 100%), 1fr))",
    }),
    card: arc(surface.card, layout.relative, layout.column, interaction.hoverEdge, {
      overflow: "hidden",
    }),
    cardSelected: surface.selectedCard,
    button: arc(
      layout.column,
      layout.fill,
      layout.startAlign,
      place.unpadded,
      bg.transparent,
      edge.none,
      focus.inset,
      interaction.pressable,
    ),
    frame: arc(layout.relative, surface.sunken, edge.bottom, layout.centre, layout.fill, {
      aspectRatio: "4 / 3",
      overflow: "hidden",
    }),
    img: arc(place.fill, { display: "block", objectFit: "cover" }),
    fallbackIcon: arc(surface.card, layout.centre, fg.muted, glyph.md, square.x10),
    meta: arc(layout.column, gap[0.5], place.padded, layout.minZero),
    title: arc(type.label, truncate),
    fact: arc(type.meta, truncate),
    checkBadge: arc(
      layout.centre,
      rounded.full,
      square.x5,
      glyph.sm,
      place.topInset,
      edge.strong,
      bg.cardOverlay,
      interaction.selectedCheck,
      {
        insetInlineEnd: space.x2,
        borderWidth: "1.5px",
        borderStyle: "solid",
        color: "transparent",
        boxShadow: "0 1px 2px var(--shadow-color, rgb(0 0 0 / 0.12))",
      },
    ),
    checkboxWrap: arc(place.topInset, layout.raised, {
      insetInlineStart: space.x2,
    }),
    menuWrap: arc(place.topEnd, place.pinnedOverlay),
    uploadOverlay: arc(layout.column, layout.centre, gap[2], place.padded, layout.fill),
    uploadBar: arc(layout.fill, { maxWidth: "10rem", height: space.x1_5 }),
    uploadError: arc(tone.danger, fg.tone, type.xs, layout.row, gap[1], glyph.sm),
    uploadActions: arc(layout.row, gap[1]),
    skeletonMeta: arc(layout.column, gap[1.5], place.padded),
  },
  variants: {
    shape: {
      landscape: {},
      square: {
        grid: arc({
          gridTemplateColumns: "repeat(auto-fit, minmax(min(9rem, 100%), 1fr))",
        }),
        frame: arc({ aspectRatio: "1 / 1" }),
      },
    },
  },
  defaults: { shape: "landscape" },
});

export type MediaGridSlots = ReturnType<typeof mediaGridStyles>;

export interface Identifiable {
  id: string;
}

export interface MediaGridProps<T extends Identifiable> extends Customisable<MediaGridSlots> {
  /** Accessible name for the grid region. */
  label: string;
  items: readonly T[];
  tile: MediaGridTile<T>;
  /** Optional leading tiles rendered before `items` (e.g. folders). */
  leading?: Child;
  /** Called when an item tile is activated (outside selection mode). */
  onOpen?: (item: T) => void;
  /** Interactive picker selection mode with Shift-click range and Cmd/Ctrl+A. */
  selection?: MediaGridSelection;
  /** Per-tile overflow action menu. */
  itemActions?: (item: T) => readonly MenuAction[];
  /** Batch actions bar shown whenever items are checked. */
  batchActions?: readonly SelectionAction<T>[];
  /** In-flight uploads shown as live progress tiles before `items`. */
  uploads?: MediaGridUploads;
  /** Empty state displayed when there are no items or uploads. */
  empty?: EmptyStateProps;
  shape?: MediaGridShape;
  loading?: boolean;
  /** Number of skeleton cards shown when `loading` is true. @default 8 */
  skeletonCount?: number;
  id?: string;
}

/**
 * Responsive asset/media tile grid supporting landscape or square cards, focal
 * point positioning, inline upload progress tiles, keyboard-accessible range
 * selection (Shift-click & Cmd/Ctrl+A), per-tile menus, and batch actions.
 */
export function MediaGrid<T extends Identifiable>(props: MediaGridProps<T>) {
  const [checked, setChecked] = createSignal<ReadonlySet<string>>(new Set(), { ownedWrite: true });
  const [anchorId, setAnchorId] = createSignal<string | undefined>(undefined, { ownedWrite: true });

  function cls(): MediaGridSlots {
    return parts(mediaGridStyles({ shape: props.shape }), props.classes);
  }

  function hasBatch(): boolean {
    return (props.batchActions?.length ?? 0) > 0 && props.selection === undefined;
  }

  function activeSelection(): ReadonlySet<string> {
    return props.selection ? props.selection.selected : checked();
  }

  function setSelection(next: ReadonlySet<string>): void {
    if (props.selection) {
      props.selection.onChange(next);
    } else {
      setChecked(next);
    }
  }

  function toggleItem(id: string, shiftKey: boolean): void {
    const multiple = props.selection ? props.selection.multiple !== false : true;
    const current = activeSelection();
    if (!multiple) {
      const next = new Set<string>();
      if (!current.has(id)) next.add(id);
      setSelection(next);
      setAnchorId(id);
      return;
    }

    const next = new Set(current);
    const anchor = anchorId();
    if (shiftKey && anchor !== undefined) {
      const ids = props.items.map((item) => item.id);
      const from = ids.indexOf(anchor);
      const to = ids.indexOf(id);
      if (from !== -1 && to !== -1) {
        const [start, end] = from < to ? [from, to] : [to, from];
        for (let i = start; i <= end; i += 1) {
          const entry = ids[i];
          if (entry !== undefined) next.add(entry);
        }
        setSelection(next);
        return;
      }
    }

    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelection(next);
    setAnchorId(id);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    const multiple = props.selection ? props.selection.multiple !== false : hasBatch();
    if (event.key === "Escape" && activeSelection().size > 0) {
      setSelection(new Set());
      return;
    }
    if (!multiple) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      setSelection(new Set(props.items.map((item) => item.id)));
    }
  }

  function selectedRows(): T[] {
    const sel = activeSelection();
    return props.items.filter((item) => sel.has(item.id));
  }

  function isEmpty(): boolean {
    return (
      props.loading !== true &&
      props.items.length === 0 &&
      (props.uploads?.items.length ?? 0) === 0 &&
      props.leading === undefined
    );
  }

  return (
    <div
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="media-grid"
      onKeyDown={handleKeyDown}
    >
      <Show
        when={!isEmpty()}
        fallback={
          <Show when={props.empty !== undefined}>
            <EmptyState
              heading={props.empty?.title ?? "No items"}
              description={props.empty?.description}
              actions={props.empty?.actions}
              icon={props.empty?.icon}
              kind={props.empty?.kind}
              placement={props.empty?.placement ?? "section"}
            />
          </Show>
        }
      >
        <ul aria-label={props.label} class={cls().grid} data-slot="media-grid-list">
          <Show when={props.leading !== undefined}>{props.leading}</Show>

          <Show when={props.uploads !== undefined}>
            <For each={props.uploads?.items ?? []}>
              {(upload) => (
                <li class={cls().card} data-slot="media-grid-upload" data-status={upload.status}>
                  <div class={cls().frame}>
                    <div class={cls().uploadOverlay}>
                      <Show
                        when={upload.status === "error"}
                        fallback={
                          <>
                            <Progress
                              class={cls().uploadBar}
                              value={Math.round(upload.progress * 100)}
                              aria-label={`Uploading ${upload.file.name}`}
                            />
                            <div class={cls().uploadActions}>
                              <Show when={props.uploads?.onCancel !== undefined}>
                                <IconButton
                                  size="sm"
                                  variant="ghost"
                                  label={`Cancel ${upload.file.name}`}
                                  onPress={() => props.uploads?.onCancel?.(upload.id)}
                                >
                                  <X />
                                </IconButton>
                              </Show>
                            </div>
                          </>
                        }
                      >
                        <span class={cls().uploadError} role="alert">
                          <CircleAlert aria-hidden="true" />
                          <span>{upload.error ?? "Upload failed"}</span>
                        </span>
                        <div class={cls().uploadActions}>
                          <Show when={props.uploads?.onRetry !== undefined}>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onPress={() => props.uploads?.onRetry?.(upload.id)}
                            >
                              <RotateCcw aria-hidden="true" />
                              Retry
                            </Button>
                          </Show>
                          <Show when={props.uploads?.onDismiss !== undefined}>
                            <IconButton
                              size="sm"
                              variant="ghost"
                              label={`Dismiss ${upload.file.name}`}
                              onPress={() => props.uploads?.onDismiss?.(upload.id)}
                            >
                              <X />
                            </IconButton>
                          </Show>
                        </div>
                      </Show>
                    </div>
                  </div>
                  <div class={cls().meta}>
                    <span class={cls().title}>{upload.file.name}</span>
                  </div>
                </li>
              )}
            </For>
          </Show>

          <Show
            when={props.loading !== true}
            fallback={
              <For each={Array.from({ length: props.skeletonCount ?? 8 }, (_, i) => i)}>
                {() => (
                  <li class={cls().card} aria-hidden="true">
                    <div class={cls().frame}>
                      <Skeleton class={place.fill} />
                    </div>
                    <div class={cls().skeletonMeta}>
                      <Skeleton style={{ height: "0.875rem", width: "70%" }} />
                      <Skeleton style={{ height: "0.75rem", width: "45%" }} />
                    </div>
                  </li>
                )}
              </For>
            }
          >
            <For each={props.items}>
              {(item) => {
                function selected(): boolean {
                  return activeSelection().has(item.id);
                }
                function src(): string | null {
                  return props.tile.src(item);
                }
                function actions(): readonly MenuAction[] {
                  return props.itemActions?.(item) ?? [];
                }
                return (
                  <li
                    class={arc(cls().card, selected() ? cls().cardSelected : undefined)}
                    data-slot="media-grid-item"
                    data-selected={selected() ? "" : undefined}
                  >
                    <Show when={hasBatch()}>
                      <div class={cls().checkboxWrap}>
                        <Checkbox
                          aria-label={`Select ${props.tile.title(item)}`}
                          checked={selected()}
                          onCheckedChange={() => toggleItem(item.id, false)}
                        />
                      </div>
                    </Show>

                    <Show when={actions().length > 0}>
                      <div class={cls().menuWrap}>
                        <ActionMenu
                          label={`Actions for ${props.tile.title(item)}`}
                          actions={actions()}
                        />
                      </div>
                    </Show>

                    <button
                      type="button"
                      class={cls().button}
                      aria-pressed={props.selection !== undefined ? selected() : undefined}
                      onClick={(event: MouseEvent) => {
                        if (props.selection !== undefined) {
                          toggleItem(item.id, event.shiftKey);
                        } else {
                          props.onOpen?.(item);
                        }
                      }}
                    >
                      <div class={cls().frame}>
                        <Show
                          when={src() !== null}
                          fallback={
                            <span class={cls().fallbackIcon} aria-hidden="true">
                              {props.tile.icon?.(item) ?? <File />}
                            </span>
                          }
                        >
                          <img
                            class={cls().img}
                            src={src() ?? ""}
                            alt=""
                            loading="lazy"
                            style={{
                              objectPosition: props.tile.position?.(item) ?? "50% 50%",
                            }}
                          />
                        </Show>
                        <Show when={props.selection !== undefined}>
                          <span
                            class={cls().checkBadge}
                            data-selected={selected() ? "" : undefined}
                            aria-hidden="true"
                          >
                            <Show when={selected()}>
                              <Check />
                            </Show>
                          </span>
                        </Show>
                      </div>
                      <div class={cls().meta}>
                        <span class={cls().title}>{props.tile.title(item)}</span>
                        <Show when={props.tile.fact?.(item) !== undefined}>
                          <span class={cls().fact}>{props.tile.fact?.(item)}</span>
                        </Show>
                      </div>
                    </button>
                  </li>
                );
              }}
            </For>
          </Show>
        </ul>
      </Show>

      <Show when={hasBatch() && activeSelection().size > 0}>
        <SelectionBar
          count={activeSelection().size}
          rows={selectedRows()}
          actions={props.batchActions ?? []}
          onClear={() => setChecked(new Set())}
          onKeep={(rows) => setChecked(new Set(rows.map((r) => r.id)))}
        />
      </Show>
    </div>
  );
}
