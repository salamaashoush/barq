import { type Child, Show, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Button as AriaButton } from "@barqjs/aria/button";
import type { PressEvent } from "@barqjs/aria/interactions";
import { Link as AriaLink } from "@barqjs/aria/link";
import { controllable } from "@barqjs/aria/utils";
import { Checkbox } from "@barqjs/ui/checkbox";
import { contrast } from "@barqjs/ui/shared-contrast";
import type { RenderPart } from "@barqjs/ui/slot";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts, rendered } from "../lib/parts.ts";
import {
  bg,
  control,
  edge,
  fg,
  gap,
  interaction,
  layout,
  motion,
  place,
  space,
  surface,
  type,
} from "../style/index.ts";

export const tileStyles = variants({
  slots: {
    root: arc(
      surface.card,
      layout.relative,
      layout.minZero,
      layout.clip,
      motion.colours,
      contrast.edge,
      layout.column,
      { "[data-disabled]": { opacity: "0.6" } },
    ),
    media: arc(layout.noShrink, layout.clip, bg.muted, place.media),
    body: arc(layout.column, layout.minZero, layout.grow, gap[1.5], { padding: space.x4 }),
    header: arc(layout.rowStart, gap[2]),
    heading: arc(layout.column, layout.minZero, layout.grow, gap[1]),
    eyebrow: arc(type.meta),
    title: arc(type.label, layout.flush, fg.default),
    target: control.stretched,
    description: arc(type.sm, fg.muted, layout.flush),
    footer: arc(layout.row, layout.wrap, gap[2], layout.pushFooter),
    actions: arc(layout.row, layout.relative, gap[1], { zIndex: "1" }),
    check: arc(layout.relative, { zIndex: "1", alignSelf: "flex-start" }),
  },
  variants: {
    mediaPosition: {
      top: { media: arc(edge.bottom, { aspectRatio: "16 / 9" }) },
      start: {
        root: arc({ flexDirection: "row" }),
        media: arc(edge.end, { width: "33%", minWidth: space.x16 }),
      },
    },
    interactive: {
      true: {
        root: interaction.hoverEdge,
      },
      false: {},
    },
    selected: {
      true: {
        root: surface.selectedCard,
      },
      false: {},
    },
  },
  defaults: { mediaPosition: "top", interactive: false, selected: false },
});

type Slots = ReturnType<typeof tileStyles>;

export interface TileRenders {
  title?: RenderPart<Child>;
}

export interface TileProps extends Customisable<Slots> {
  title: Child;
  description?: Child;
  /** Above the title: a kind, a date, a status. */
  eyebrow?: Child;
  /** An image or a video, full bleed. */
  media?: Child;
  /** @default "top" */
  mediaPosition?: "top" | "start";
  /** Under the description, pushed to the tile's foot. */
  footer?: Child;
  /** At the top end: buttons that stay their own controls on an interactive tile. */
  actions?: Child;
  /** The whole tile is a link here. */
  href?: string;
  /** The whole tile is a button. */
  onPress?: (event: PressEvent) => void;
  /** A checkbox in the corner, the whole tile pressing it: a tile chosen among others. */
  selected?: boolean;
  defaultSelected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  isDisabled?: boolean;
  /** Another element for the title: an `<h3>` in a list under a heading. */
  renders?: TileRenders;
  id?: string;
}

/**
 * A card for one thing in a collection: a project, a template, a product.
 *
 * ```tsx
 * <Tile title="Northwind" description="12 checks" href="/projects/northwind" />
 * <Tile title="Starter" media={<img src={cover} alt="" />} selected={picked()} onSelectedChange={pick} />
 * ```
 *
 * With `href` or `onPress` the tile is one target: its title is the link or
 * the button, stretched over the whole card, so a screen reader hears one
 * name and the `actions` inside stay controls of their own. With `selected`
 * a checkbox named by the title holds the choice, and a press anywhere on
 * the tile toggles it. `media` sits on top or at the start, full bleed.
 */
export function Tile(props: TileProps) {
  const titleId = createUniqueId();
  function selectable(): boolean {
    return (
      props.selected !== undefined ||
      props.defaultSelected !== undefined ||
      props.onSelectedChange !== undefined
    );
  }
  const [selected, setSelected] = controllable<boolean>(
    () => props.selected,
    () => props.defaultSelected ?? false,
    (next) => props.onSelectedChange?.(next),
  );
  function interactive(): boolean {
    return props.href !== undefined || props.onPress !== undefined || selectable();
  }
  function cls(): Slots {
    return parts(
      tileStyles({
        mediaPosition: props.mediaPosition,
        interactive: interactive() && props.isDisabled !== true,
        selected: selectable() && selected(),
      }),
      props.classes,
    );
  }

  function titleContent(): Child {
    if (props.href !== undefined) {
      return (
        <AriaLink
          class={cls().target}
          data-slot="tile-target"
          href={props.href}
          isDisabled={props.isDisabled}
        >
          {props.title}
        </AriaLink>
      );
    }
    if (props.onPress !== undefined) {
      return (
        <AriaButton
          class={cls().target}
          data-slot="tile-target"
          isDisabled={props.isDisabled}
          onPress={(event: PressEvent) => props.onPress?.(event)}
        >
          {props.title}
        </AriaButton>
      );
    }
    return props.title;
  }

  return (
    <article
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="tile"
      data-selected={selectable() && selected() ? "" : undefined}
      data-disabled={props.isDisabled === true ? "" : undefined}
      aria-labelledby={titleId}
      onClick={(event: MouseEvent) => {
        if (!selectable() || props.isDisabled === true) return;
        const target = event.target as Element | null;
        if (target?.closest("button, a, input, label, [role=checkbox]") !== null) return;
        setSelected(!selected());
      }}
    >
      <Given part={props.media}>
        {(media) => (
          <div class={cls().media} data-slot="tile-media">
            {media()}
          </div>
        )}
      </Given>
      <div class={cls().body} data-slot="tile-body">
        <div class={cls().header} data-slot="tile-header">
          <div class={cls().heading} data-slot="tile-heading">
            <Given part={props.eyebrow}>
              {(eyebrow) => (
                <span class={cls().eyebrow} data-slot="tile-eyebrow">
                  {eyebrow()}
                </span>
              )}
            </Given>
            {props.renders?.title === undefined ? (
              <p class={cls().title} id={titleId} data-slot="tile-title">
                {titleContent()}
              </p>
            ) : (
              rendered(
                props.renders.title,
                { class: cls().title, id: titleId, "data-slot": "tile-title" },
                titleContent(),
              )
            )}
          </div>
          <Given part={props.actions}>
            {(actions) => (
              <div class={cls().actions} data-slot="tile-actions">
                {actions()}
              </div>
            )}
          </Given>
          <Show when={selectable()}>
            <span class={cls().check} data-slot="tile-check">
              <Checkbox
                isSelected={selected()}
                isDisabled={props.isDisabled}
                aria-labelledby={titleId}
                onChange={(next: boolean) => setSelected(next)}
              />
            </span>
          </Show>
        </div>
        <Given part={props.description}>
          {(description) => (
            <p class={cls().description} data-slot="tile-description">
              {description()}
            </p>
          )}
        </Given>
        <Given part={props.footer}>
          {(footer) => (
            <div class={cls().footer} data-slot="tile-footer">
              {footer()}
            </div>
          )}
        </Given>
      </div>
    </article>
  );
}
