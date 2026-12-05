import { type Child, For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { on } from "@barqjs/ui/conditions";
import type { RenderPart } from "@barqjs/ui/slot";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts, rendered } from "../lib/parts.ts";
import { edge, fg, gap, layout, space, type } from "../style/index.ts";

export interface DescriptionItem {
  id?: string;
  /** What the value is: "Plan", "Owner". */
  term: Child;
  /** The value. */
  details: Child;
  /** Beside the value, at the end: an edit button, a copy button. */
  action?: Child;
}

export const descriptionListStyles = variants({
  slots: {
    root: arc(layout.container, layout.flush, layout.track),
    row: arc(layout.minZero, layout.baselineGrid, gap.line, {
      gridTemplateColumns: "minmax(0, 1fr) auto",
      paddingBlock: space.x3,
    }),
    term: arc(type.sm, fg.muted, layout.minZero, { gridColumn: "1 / -1" }),
    details: arc(type.sm, fg.default, layout.minZero, layout.flush, {
      overflowWrap: "anywhere",
      "&:last-child": { gridColumn: "1 / -1" },
    }),
    action: arc(layout.row, gap[1], type.sm, { gridRow: "span 1" }),
  },
  variants: {
    layout: {
      auto: {
        row: arc({
          [on.cqSm]: { gridTemplateColumns: "minmax(8rem, 14rem) minmax(0, 1fr) auto" },
        }),
        term: arc({ [on.cqSm]: { gridColumn: "auto" } }),
        details: arc({ [on.cqSm]: { "&:last-child": { gridColumn: "2 / -1" } } }),
      },
      inline: {
        // Under its sm step (a popover, a side bar) an 8rem term leaves the
        // value too little, so the term is a share of the list and wraps.
        // Each row is a grid of its own: a share of the container, not of
        // the row's content, keeps the values of every row in one column.
        row: arc({
          gridTemplateColumns: "minmax(8rem, 14rem) minmax(0, 1fr) auto",
          [on.cqBelowSm]: { gridTemplateColumns: "minmax(0, 35cqi) minmax(0, 1fr) auto" },
        }),
        term: arc({ gridColumn: "auto", [on.cqBelowSm]: { overflowWrap: "anywhere" } }),
        details: arc({ "&:last-child": { gridColumn: "2 / -1" } }),
      },
      stacked: {},
    },
    columns: {
      1: {
        row: arc({
          "&:first-child": { paddingBlockStart: "0px" },
          "&:last-child": { paddingBlockEnd: "0px" },
        }),
      },
      2: {
        root: arc({
          columnGap: space.x8,
          [on.cqLg]: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
        }),
      },
      3: {
        root: arc({
          columnGap: space.x8,
          [on.cqLg]: { gridTemplateColumns: "repeat(3, minmax(0, 1fr))" },
        }),
      },
    },
    divided: {
      true: { row: arc(edge.bottom, { ":last-child": { borderBlockEndWidth: "0px" } }) },
      false: {},
    },
    align: { start: {}, end: { details: arc({ textAlign: "end" }) } },
    // A pane's facts beside an editor's rows: a pair a line apart rather than a card's.
    density: {
      default: {},
      compact: { row: arc({ paddingBlock: space.x1 }) },
    },
  },
  compound: [
    {
      when: { layout: "auto", columns: 2 },
      use: {
        row: arc({ [on.cqSm]: { gridTemplateColumns: "minmax(0, auto) minmax(0, 1fr) auto" } }),
      },
    },
    {
      when: { layout: "inline", columns: 2 },
      use: { row: arc({ gridTemplateColumns: "minmax(0, auto) minmax(0, 1fr) auto" }) },
    },
    {
      when: { layout: "auto", columns: 3 },
      use: {
        row: arc({ [on.cqSm]: { gridTemplateColumns: "minmax(0, auto) minmax(0, 1fr) auto" } }),
      },
    },
    {
      when: { layout: "inline", columns: 3 },
      use: { row: arc({ gridTemplateColumns: "minmax(0, auto) minmax(0, 1fr) auto" }) },
    },
    {
      when: { columns: 2, divided: true },
      use: {
        row: arc({ [on.cqLg]: { "&:nth-last-child(-n+2)": { borderBlockEndWidth: "0px" } } }),
      },
    },
    {
      when: { columns: 3, divided: true },
      use: {
        row: arc({ [on.cqLg]: { "&:nth-last-child(-n+3)": { borderBlockEndWidth: "0px" } } }),
      },
    },
  ],
  defaults: { layout: "auto", columns: 1, divided: true, align: "start", density: "default" },
});

type Slots = ReturnType<typeof descriptionListStyles>;

export interface DescriptionListRenders {
  term?: RenderPart<Child>;
  details?: RenderPart<Child>;
}

export interface DescriptionListProps extends Customisable<Slots> {
  items: readonly DescriptionItem[];
  /**
   * `auto` puts each term beside its value once the container is wide enough
   * and above it when it is not; `inline` and `stacked` always do one.
   * @default "auto"
   */
  layout?: "auto" | "inline" | "stacked";
  /** Pairs side by side across a wide container. @default 1 */
  columns?: 1 | 2 | 3;
  /** A rule under each pair. @default true */
  divided?: boolean;
  /** The values at the start or the end of their column. @default "start" */
  align?: "start" | "end";
  /** `compact` sets pairs a line apart, for a workbench pane among compact rows. @default "default" */
  density?: "default" | "compact";
  /** Another element for a term or a value: a heading, a link. */
  renders?: DescriptionListRenders;
  "aria-label"?: string;
  id?: string;
}

/**
 * A record's facts as names and values: an invoice's, a member's, a check's.
 *
 * ```tsx
 * <DescriptionList
 *   items={[
 *     { term: "Plan", details: "Team", action: <Button size="sm">Change</Button> },
 *     { term: "Renews", details: <FormattedDate value={renewsAt} /> },
 *   ]}
 * />
 * ```
 *
 * A `<dl>` with each pair in a `<div>`, as HTML allows, so a screen reader
 * hears a term with its value. Two columns from a container's `sm` step, one
 * name above its value below it, and `columns` pairs side by side across a
 * wide container.
 */
export function DescriptionList(props: DescriptionListProps) {
  function cls(): Slots {
    return parts(
      descriptionListStyles({
        layout: props.layout,
        columns: props.columns ?? 1,
        divided: props.divided !== false,
        align: props.align,
        density: props.density,
      }),
      props.classes,
    );
  }
  return (
    <dl
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="description-list"
      aria-label={props["aria-label"]}
    >
      <For each={() => props.items}>
        {(item: DescriptionItem) => (
          <div class={cls().row} data-slot="description-list-row">
            {props.renders?.term === undefined ? (
              <dt class={cls().term} data-slot="description-list-term">
                {item.term}
              </dt>
            ) : (
              rendered(
                props.renders.term,
                { class: cls().term, "data-slot": "description-list-term" },
                item.term,
              )
            )}
            {props.renders?.details === undefined ? (
              <dd class={cls().details} data-slot="description-list-details">
                {item.details}
              </dd>
            ) : (
              rendered(
                props.renders.details,
                { class: cls().details, "data-slot": "description-list-details" },
                item.details,
              )
            )}
            <Show when={item.action !== undefined}>
              <dd class={cls().action} data-slot="description-list-action">
                {item.action}
              </dd>
            </Show>
          </div>
        )}
      </For>
    </dl>
  );
}
