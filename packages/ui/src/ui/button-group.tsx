import { cells } from "@barqjs/core";
import { layer, variants } from "@barqjs/css";

import "../theme/layers.ts";
import { box } from "../lib/shared-box.ts";
import { icon } from "../lib/shared-icon.ts";
import { text } from "../lib/shared-text.ts";
import type { UiProps } from "../lib/props.ts";
import { uiProps } from "../lib/slot.ts";
import { Separator, type SeparatorProps } from "./separator.tsx";

const ui = layer("barq.ui");

export type ButtonGroupOrientation = "horizontal" | "vertical";

export const buttonGroupVariants = variants({
  base: ui({
    display: "flex",
    width: "fit-content",
    alignItems: "stretch",
    ':has(> [data-slot="button-group"])': {
      gap: "calc(var(--spacing) * 2)",
    },
    "& > *:focus-visible": {
      position: "relative",
      zIndex: "10",
    },
    ':has(> select[aria-hidden="true"]:last-child) > [data-slot="select-trigger"]:last-of-type': {
      borderStartEndRadius: "var(--radius)",
      borderEndEndRadius: "var(--radius)",
    },
    '& > [data-slot="select-trigger"]:not([class*="w-"])': {
      width: "fit-content",
    },
    "& > input": {
      flex: "1",
    },
  }),
  variants: {
    orientation: {
      horizontal: ui({
        "& > :first-child": {
          borderStartStartRadius: "var(--radius)",
          borderEndStartRadius: "var(--radius)",
        },
        "& > :not(:first-child)": {
          borderStartStartRadius: "0",
          borderEndStartRadius: "0",
          borderInlineStartStyle: "var(--ui-border-style)",
          borderInlineStartWidth: "0px",
        },
        "& > :not(:last-child)": {
          borderStartEndRadius: "0",
          borderEndEndRadius: "0",
        },
        // Solid buttons carry a transparent 1px border with `background-clip:
        // padding-box`, so keeping the trailing border opens a 1px slit between
        // adjacent solid buttons. Collapse it and draw a subtle inset divider.
        '& > :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"]):not(:last-child)':
          {
            borderInlineEndWidth: "0px",
          },
        '& > :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"]) + :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"])':
          {
            "--ui-inset-shadow":
              "inset 1px 0 0 0 color-mix(in oklab, currentColor 20%, transparent)",
            boxShadow:
              "var(--ui-inset-shadow), var(--ui-inset-ring-shadow), var(--ui-ring-offset-shadow), var(--ui-ring-shadow), var(--ui-shadow)",
          },
        ':where(:dir(rtl), [dir="rtl"], [dir="rtl"] *) & > :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"]) + :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"])':
          {
            "--ui-inset-shadow":
              "inset -1px 0 0 0 color-mix(in oklab, currentColor 20%, transparent)",
          },
        // The LAST slotted child, which is not always `:last-child`: a select
        // renders a hidden native `<select>` after its trigger, and the trigger
        // is what has to keep the group's outer corner.
        "& > [data-slot]:not(:has(~ [data-slot]))": {
          borderStartEndRadius: "var(--radius) !important",
          borderEndEndRadius: "var(--radius) !important",
        },
      }),
      vertical: ui({
        flexDirection: "column",
        "& > :first-child": {
          borderStartStartRadius: "var(--radius)",
          borderStartEndRadius: "var(--radius)",
        },
        "& > :not(:first-child)": {
          borderTopLeftRadius: "0",
          borderTopRightRadius: "0",
          borderTopStyle: "var(--ui-border-style)",
          borderTopWidth: "0px",
        },
        "& > :not(:last-child)": {
          borderBottomRightRadius: "0",
          borderBottomLeftRadius: "0",
        },
        '& > :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"]):not(:last-child)':
          {
            borderBottomWidth: "0px",
          },
        '& > :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"]) + :where([data-variant="default"], [data-variant="secondary"], [data-variant="destructive"])':
          {
            "--ui-inset-shadow":
              "inset 0 1px 0 0 color-mix(in oklab, currentColor 20%, transparent)",
            boxShadow:
              "var(--ui-inset-shadow), var(--ui-inset-ring-shadow), var(--ui-ring-offset-shadow), var(--ui-ring-shadow), var(--ui-shadow)",
          },
        "& > [data-slot]:not(:has(~ [data-slot]))": {
          borderBottomRightRadius: "var(--radius) !important",
          borderBottomLeftRadius: "var(--radius) !important",
        },
      }),
    },
  },
  defaults: { orientation: "horizontal" },
});

const label = ui(box.border, text.sm, text.medium, box.shadow, icon.sized, {
  display: "flex",
  alignItems: "center",
  gap: "calc(var(--spacing) * 2)",
  borderRadius: "calc(var(--radius) * 0.8)",
  backgroundColor: "var(--muted)",
  paddingInline: "calc(var(--spacing) * 4)",
  "--ui-shadow": "0 1px 2px 0 var(--ui-shadow-color, rgb(0 0 0 / 0.05))",
  "& svg": {
    pointerEvents: "none",
  },
});

const separator = ui({
  position: "relative",
  alignSelf: "stretch",
  backgroundColor: "var(--input)",
  // A hairline of its own margin on the axis it divides, so the rule sits
  // between the two controls rather than against the edge of one.
  '[data-orientation="horizontal"]': {
    marginInline: "1px",
    width: "auto",
  },
  '[data-orientation="vertical"]': {
    marginBlock: "1px",
    height: "auto",
  },
});

export interface ButtonGroupProps extends UiProps {
  /** @default "horizontal" */
  orientation?: ButtonGroupOrientation;
}

/**
 * Buttons welded into one control: the inner corners are squared and the
 * shared borders collapse.
 *
 * ```tsx
 * <ButtonGroup>
 *   <Button variant="outline">Day</Button>
 *   <Button variant="outline">Week</Button>
 *   <Button variant="outline">Month</Button>
 * </ButtonGroup>
 * ```
 *
 * The rules select `& > *`, so anything with a border joins the seam: a
 * `<Button>`, a `<ButtonGroupText>`, a `<Select>`'s trigger, an `<Input>`.
 */
export function ButtonGroup(props: ButtonGroupProps) {
  function className(): string {
    return buttonGroupVariants({ orientation: props.orientation });
  }
  return (
    <div
      {...uiProps("button-group", className, cells(props))}
      role={props.role ?? "group"}
      data-orientation={props.orientation ?? "horizontal"}
    >
      {props.children}
    </div>
  );
}

/** A label welded into the group: a unit, a prefix, an icon that is not a button. */
export function ButtonGroupText(props: UiProps) {
  return <div {...uiProps("button-group-text", label, cells(props))}>{props.children}</div>;
}

export interface ButtonGroupSeparatorProps extends SeparatorProps {}

/** The line between two segments. Vertical by default, which is what a row of buttons wants. */
export function ButtonGroupSeparator(props: ButtonGroupSeparatorProps) {
  return (
    <Separator
      {...props}
      data-slot={props["data-slot"] ?? "button-group-separator"}
      orientation={props.orientation ?? "vertical"}
      class={ui(separator, props.class, props.className)}
    />
  );
}
