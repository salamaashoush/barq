import { omit } from "@barqjs/core";
import { Switch as AriaSwitch, useSwitch, type SwitchComponentProps } from "@barqjs/aria/switch";
import { layer } from "@barqjs/css";

import "../theme/layers.ts";
import { box } from "../lib/shared-box.ts";
import { ringSlot } from "../lib/shared-ring-slot.ts";
import { when } from "../lib/shared-when.ts";
import { contrast } from "../lib/shared-contrast.ts";
import { touch } from "../lib/shared-touch.ts";

const ui = layer("barq.ui");

const track = ui(
  box.border,
  box.transition,
  box.outline,
  ringSlot.focus,
  touch.hitArea,
  contrast.focus,
  contrast.selected,
  contrast.disabled,
  ringSlot.invalid,
  ringSlot.invalidRing,
  ringSlot.invalidDark,
  ringSlot.invalidBorderDark,
  when.disabledCursor,
  // `peer` for a label beside it, `group/switch` for the thumb inside it.
  "peer group/switch",
  {
    position: "relative",
    display: "inline-flex",
    flexShrink: "0",
    alignItems: "center",
    borderRadius: "calc(infinity * 1px)",
    borderColor: "transparent",
    transitionProperty: "background-color, border-color, box-shadow, opacity",
    // A 32x18 track is under the 24px minimum a pointer target wants, so the
    // press area is grown past the paint with a pseudo-element.
    "::after": {
      content: "var(--ui-content)",
      position: "absolute",
      insetInline: "calc(var(--spacing) * -3)",
      insetBlock: "calc(var(--spacing) * -2)",
    },
    // A field label draws the focus ring around the whole row, so the switch
    // inside it draws no ring of its own, focused or invalid, and no focus
    // border; an invalid border still shows.
    ':is(:where([data-slot="field-label"]):has(:focus-visible) *):is([data-focus-visible], [data-invalid])':
      {
        "--ui-ring-shadow":
          "var(--ui-ring-inset,) 0 0 0 calc(0px + var(--ui-ring-offset-width)) var(--ui-ring-color, currentcolor)",
      },
    ':is(:where([data-slot="field-label"]):has(:focus-visible) *):not([data-invalid])': {
      borderColor: "transparent",
    },
    '[data-size="default"]': {
      height: "calc(var(--spacing) * 5)",
      width: "32px",
      padding: "2px",
    },
    '[data-size="sm"]': {
      height: "14px",
      width: "24px",
    },
    "[data-selected]": {
      backgroundColor: "var(--primary)",
    },
    ":where(:not([data-selected]))": {
      borderColor: "var(--ring)",
      "@supports (color: color-mix(in lab, red, red))": {
        borderColor: "color-mix(in oklab, var(--foreground) 22%, transparent)",
      },
    },
    ":not([data-selected])": {
      backgroundColor: "var(--input)",
      "@supports (color: color-mix(in lab, red, red))": {
        backgroundColor: "color-mix(in oklab, var(--foreground) 8%, var(--input))",
      },
    },
    ":is(.dark *):not([data-selected])": {
      backgroundColor: "var(--input)",
      "@supports (color: color-mix(in lab, red, red))": {
        backgroundColor: "color-mix(in oklab, var(--input) 80%, transparent)",
      },
    },
  },
);

/**
 * Covers the track so pointer hit-testing on `[role="switch"]` lands directly
 * on the native input instead of being intercepted by the outer `<span>` or
 * its `::after` hit-area pseudo-element.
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

const thumb = ui(box.shadow, box.transition, {
  pointerEvents: "none",
  display: "block",
  "--ui-translate-x": "0px",
  translate: "var(--ui-translate-x) var(--ui-translate-y)",
  borderRadius: "calc(infinity * 1px)",
  backgroundColor: "var(--background)",
  "--ui-ring-shadow":
    "var(--ui-ring-inset,) 0 0 0 calc(0px + var(--ui-ring-offset-width)) var(--ui-ring-color, currentcolor)",
  transitionProperty: "transform, translate, scale, rotate",
  ":is(.dark *):not([data-selected] *)": {
    backgroundColor: "var(--muted-foreground)",
    "@supports (color: color-mix(in lab, red, red))": {
      backgroundColor: "color-mix(in oklab, var(--foreground) 60%, var(--background))",
    },
  },
  "[data-selected] &": {
    "--ui-translate-x": "calc(100% - 2px)",
    translate: "var(--ui-translate-x) var(--ui-translate-y)",
  },
  // The track is an inline flex row, so the thumb already rests at the right
  // when the text runs that way and has to travel left to switch on.
  "[data-selected] &:dir(rtl)": {
    "--ui-translate-x": "calc((100% - 2px) * -1)",
  },
  "[data-selected] &:is(.dark *)": {
    backgroundColor: "var(--primary-foreground)",
    "--ui-ring-shadow": "0 0 0 1px var(--primary)",
    "--ui-shadow": "0 1px 2px 0 rgb(0 0 0 / 0.45)",
    "@supports (color: color-mix(in lab, red, red))": {
      "--ui-ring-shadow": "0 0 0 1px color-mix(in oklab, var(--primary) 60%, transparent)",
    },
  },
  '[data-size="default"] &': {
    width: "14px",
    height: "14px",
  },
  '[data-size="sm"] &': {
    width: "calc(var(--spacing) * 3)",
    height: "calc(var(--spacing) * 3)",
  },
});

export type SwitchSize = "default" | "sm";

export interface SwitchProps extends SwitchComponentProps {
  size?: SwitchSize;
  children?: never;
  /** shadcn's spelling of `isSelected`. */
  checked?: boolean;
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
 * <Switch id="wifi" defaultSelected onChange={(on) => setWifi(on)} />
 * <Label for="wifi">Wi-Fi</Label>
 * ```
 *
 * The thumb's position is a rule keyed off the track's `data-selected`, not a
 * class the component swaps: `[data-selected] &` moves it, so the transition
 * runs off one attribute changing.
 *
 * The track is a `<span>`, not a `<label>`: it holds a thumb and no text, and a
 * label may not contain another, so it has to be able to sit inside the
 * `<label>` or `<FieldLabel>` that names it.
 *
 * ```tsx
 * <FieldLabel>
 *   <Field orientation="horizontal">
 *     <FieldTitle>Wi-Fi</FieldTitle>
 *     <Switch />
 *   </Field>
 * </FieldLabel>
 * ```
 */
export function Switch(props: SwitchProps) {
  return (
    <AriaSwitch
      {...omit(props, ...UPSTREAM)}
      elementType="span"
      data-slot={props["data-slot"] ?? "switch"}
      data-size={props.size ?? "default"}
      class={ui(track, props.class, props.className)}
      inputClass={input}
      isSelected={props.isSelected ?? props.checked}
      defaultSelected={props.defaultSelected ?? props.defaultChecked}
      isDisabled={props.isDisabled ?? props.disabled}
      isRequired={props.isRequired ?? props.required}
      // shadcn's `required` is both of Radix's: `aria-required` on the switch
      // and the native attribute on its input, so the browser holds the form.
      validationBehavior={
        props.validationBehavior ?? (props.required === true ? "native" : undefined)
      }
      aria-required={props.required === true ? true : undefined}
      onChange={(checked: boolean) => {
        props.onChange?.(checked);
        props.onCheckedChange?.(checked);
      }}
    >
      <SwitchThumb />
    </AriaSwitch>
  );
}

function SwitchThumb() {
  const control = useSwitch();
  return (
    <span
      data-slot="switch-thumb"
      class={thumb}
      data-state={() => (control.isSelected() ? "checked" : "unchecked")}
      data-disabled={() => (control.isDisabled() ? "" : undefined)}
    />
  );
}
