import {
  Checkbox as AriaCheckbox,
  useCheckbox,
  type CheckboxComponentProps,
} from "@barqjs/aria/checkbox";
import { omit, Show } from "@barqjs/core";
import { layer } from "@barqjs/css";

import { Check } from "@barqjs/lucide/icons/check";
import { Minus } from "@barqjs/lucide/icons/minus";

import "../theme/layers.ts";
import { box } from "../lib/shared-box.ts";
import { ringSlot } from "../lib/shared-ring-slot.ts";
import { when } from "../lib/shared-when.ts";
import { contrast } from "../lib/shared-contrast.ts";
import { touch } from "../lib/shared-touch.ts";

const ui = layer("barq.ui");

const control = ui(
  box.border,
  box.transition,
  box.outline,
  when.darkInput,
  ringSlot.focus,
  touch.hitArea,
  contrast.focus,
  contrast.selected,
  contrast.disabled,
  when.disabledCursor,
  ringSlot.invalid,
  ringSlot.invalidRing,
  ringSlot.invalidDark,
  ringSlot.invalidBorderDark,
  // A label beside it reads `.peer:disabled ~ *`.
  "peer",
  {
    position: "relative",
    display: "flex",
    width: "calc(var(--spacing) * 4)",
    height: "calc(var(--spacing) * 4)",
    flexShrink: "0",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "min(calc(var(--radius) * 0.45), 6px)",
    borderColor: "var(--input)",
    ":where(:not([data-selected], [data-indeterminate], [data-focus-visible], [data-invalid]))": {
      "@supports (color: color-mix(in lab, red, red))": {
        borderColor:
          "var(--border-strong, color-mix(in oklab, var(--foreground) 32%, transparent))",
      },
    },
    ":is(.dark *):where(:not([data-selected], [data-indeterminate], [data-focus-visible], [data-invalid]))":
      {
        "@supports (color: color-mix(in lab, red, red))": {
          borderColor: "color-mix(in oklab, var(--foreground) 40%, transparent)",
        },
      },
    "[data-disabled]:not([data-selected]):not([data-indeterminate])": {
      backgroundColor: "var(--muted)",
    },
    "[data-disabled]:not([data-selected]):not([data-indeterminate]):not([data-invalid])": {
      borderColor: "var(--border)",
      "@supports (color: color-mix(in lab, red, red))": {
        borderColor: "color-mix(in oklab, var(--foreground) 35%, transparent)",
      },
    },
    transitionProperty:
      "color, background-color, border-color, outline-color, text-decoration-color, fill, stroke, --ui-gradient-from, --ui-gradient-via, --ui-gradient-to",
    // 16px is under the pointer-target minimum, so the press area is grown
    // past the paint. Same trick as the switch.
    "::after": {
      content: "var(--ui-content)",
      position: "absolute",
      insetInline: "calc(var(--spacing) * -3)",
      insetBlock: "calc(var(--spacing) * -2)",
    },
    // Inside a field the ROW carries the ring and the box carries none, or
    // there are two rings around one control.
    ':is(:where([data-slot="field"]):is([data-disabled], :has(:disabled)) *)': {
      opacity: "50%",
    },
    // The row's ring stands for the control's own focus and invalid rings, so
    // inside a focused field label neither is drawn on the control.
    ':is(:where([data-slot="field-label"]):has(:focus-visible) *):is([data-focus-visible], [data-invalid])':
      {
        "--ui-ring-shadow":
          "var(--ui-ring-inset,) 0 0 0 calc(0px + var(--ui-ring-offset-width)) var(--ui-ring-color, currentcolor)",
      },
    // Its border is not the focus colour either, but an invalid one still is.
    ':is(:where([data-slot="field-label"]):has(:focus-visible) *):not([data-selected], [data-invalid])':
      {
        borderColor: "var(--input)",
        "@supports (color: color-mix(in lab, red, red))": {
          borderColor:
            "var(--border-strong, color-mix(in oklab, var(--foreground) 32%, transparent))",
        },
      },
    ':is(.dark *):is(:where([data-slot="field-label"]):has(:focus-visible) *):not([data-selected], [data-invalid])':
      {
        "@supports (color: color-mix(in lab, red, red))": {
          borderColor: "color-mix(in oklab, var(--foreground) 40%, transparent)",
        },
      },
    // Chosen, it stays primary, except where the dark invalid border wins.
    ':is(:where([data-slot="field-label"]):has(:focus-visible) *)[data-selected]:not(:is(.dark *)[data-invalid])':
      {
        borderColor: "var(--primary)",
      },
    // An invalid box that is nonetheless ticked keeps the primary border: the
    // tick is not the thing that is wrong. In the dark upstream's
    // `dark:aria-invalid:` border wins instead.
    "[data-invalid][data-selected]:not(:is(.dark *))": {
      borderColor: "var(--primary)",
    },
    // As weak as upstream's `data-checked:`, so a focused or invalid box
    // shows the focus or invalid border.
    ":where([data-selected])": {
      borderColor: "var(--primary)",
      backgroundColor: "var(--primary)",
      color: "var(--primary-foreground)",
    },
    ":is(.dark *)[data-selected]": {
      backgroundColor: "var(--primary)",
    },
    ":is(.dark *)[data-indeterminate]": {
      backgroundColor: "var(--primary)",
    },
    ":where([data-indeterminate])": {
      borderColor: "var(--primary)",
      backgroundColor: "var(--primary)",
      color: "var(--primary-foreground)",
    },
  },
);

/**
 * Covers the box so pointer hit-testing on `[role="checkbox"]` /
 * `input[type="checkbox"]` lands directly on the native input instead of being
 * intercepted by the outer `<span>` or its `::after` hit-area pseudo-element.
 */
const input = ui({
  position: "absolute",
  inset: "0px",
  zIndex: "1",
  margin: "0px",
  padding: "0px",
  width: "100%",
  height: "100%",
  cursor: "inherit",
  opacity: "0%",
});

const indicator = ui({
  pointerEvents: "none",
  display: "none",
  placeContent: "center",
  color: "currentcolor",
  transitionProperty: "none",
  "& > svg": {
    width: "calc(var(--spacing) * 3.5)",
    height: "calc(var(--spacing) * 3.5)",
  },
  // The box's own state, not an ancestor's: a checkbox in a selected row of a
  // list is not itself ticked.
  "[data-indeterminate] > &": {
    display: "grid",
  },
  "[data-selected] > &": {
    display: "grid",
  },
});

export interface CheckboxProps extends CheckboxComponentProps {
  children?: never;
  /** shadcn's spelling of `isSelected`, with `"indeterminate"` for `isIndeterminate`. */
  checked?: boolean | "indeterminate";
  /** shadcn's spelling of `defaultSelected`. */
  defaultChecked?: boolean;
  /** shadcn's spelling of `onChange`. */
  onCheckedChange?: (checked: boolean) => void;
  /** shadcn's spelling of `isDisabled`. */
  disabled?: boolean;
  /** shadcn's spelling of `isRequired`. */
  required?: boolean;
}

const UPSTREAM = ["checked", "defaultChecked", "onCheckedChange", "disabled", "required"] as const;

/**
 * ```tsx
 * <Checkbox id="terms" onChange={(on) => accepted.set(on)} />
 * <Label for="terms">Accept the terms</Label>
 * ```
 *
 * The box is a `<span>` around a visually hidden `<input type="checkbox">`, so
 * the control is the platform's own: it is in the form's data, a `<Label for>`
 * pointing at its id toggles it, and so does a `<label>` or `<FieldLabel>`
 * wrapped around it. shadcn renders a `<button role="checkbox">` and has to
 * reimplement all of that.
 *
 * It is not a `<label>` itself: it holds a tick and no text, and a label may
 * not contain another, so it has to be able to sit inside the one naming it.
 *
 * ```tsx
 * <FieldLabel>
 *   <Field orientation="horizontal">
 *     <Checkbox />
 *     <FieldTitle>Accept the terms</FieldTitle>
 *   </Field>
 * </FieldLabel>
 * ```
 */
export function Checkbox(props: CheckboxProps) {
  return (
    <AriaCheckbox
      {...omit(props, ...UPSTREAM)}
      // Written around text it is the label it used to be; on its own it is
      // the bare control, for the `<Label>` or `<Field>` that names it.
      elementType={props.children === undefined ? "span" : "label"}
      data-slot={props["data-slot"] ?? "checkbox"}
      class={ui(control, props.class, props.className)}
      inputClass={ui(input, props.inputClass)}
      isSelected={
        props.isSelected ?? (props.checked === undefined ? undefined : props.checked === true)
      }
      isIndeterminate={props.isIndeterminate ?? props.checked === "indeterminate"}
      defaultSelected={props.defaultSelected ?? props.defaultChecked}
      isDisabled={props.isDisabled ?? props.disabled}
      isRequired={props.isRequired ?? props.required}
      // shadcn's `required` is the native attribute: Radix writes it on its
      // hidden input and the browser refuses the submit. `@barqjs/aria` writes
      // it only under native validation, so that is what it asks for.
      validationBehavior={
        props.validationBehavior ?? (props.required === true ? "native" : undefined)
      }
      onChange={(checked: boolean) => {
        props.onChange?.(checked);
        props.onCheckedChange?.(checked);
      }}
    >
      <CheckboxIndicator />
    </AriaCheckbox>
  );
}

function CheckboxIndicator() {
  const state = useCheckbox();
  return (
    <span
      data-slot="checkbox-indicator"
      class={indicator}
      data-state={() =>
        state.isIndeterminate() ? "indeterminate" : state.isSelected() ? "checked" : "unchecked"
      }
      data-disabled={() => (state.isDisabled() ? "" : undefined)}
    >
      <Show when={state.isIndeterminate()} fallback={<Check />}>
        <Minus />
      </Show>
    </span>
  );
}
