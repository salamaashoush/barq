import { cells } from "@barqjs/core";
import { layer } from "@barqjs/css";

import "../theme/layers.ts";
import { box } from "../lib/shared-box.ts";
import { text } from "../lib/shared-text.ts";
import type { UiProps } from "../lib/props.ts";
import { uiProps } from "../lib/slot.ts";

const ui = layer("barq.ui");

const kbd = ui(text.medium, box.noSelect, {
  direction: "ltr",
  unicodeBidi: "isolate",
  pointerEvents: "none",
  display: "inline-flex",
  height: "calc(var(--spacing) * 5)",
  width: "fit-content",
  minWidth: "calc(var(--spacing) * 5)",
  alignItems: "center",
  justifyContent: "center",
  gap: "var(--spacing)",
  borderRadius: "calc(var(--radius) * 0.6)",
  backgroundColor: "var(--muted)",
  paddingInline: "var(--spacing)",
  fontFamily: "var(--font-sans)",
  fontSize: "var(--text-xs)",
  lineHeight: "var(--ui-leading, var(--text-xs--line-height))",
  color: "var(--muted-foreground)",
  '& svg:not([class*="size-"])': {
    width: "calc(var(--spacing) * 3)",
    height: "calc(var(--spacing) * 3)",
  },
  '[data-slot="tooltip-content"] &': {
    backgroundColor: "var(--background)",
    color: "var(--background)",
    "@supports (color: color-mix(in lab, red, red))": {
      backgroundColor: "color-mix(in oklab, var(--background) 20%, transparent)",
    },
  },
  '[data-slot="tooltip-content"] &:is(.dark *)': {
    backgroundColor: "var(--background)",
    "@supports (color: color-mix(in lab, red, red))": {
      backgroundColor: "color-mix(in oklab, var(--background) 10%, transparent)",
    },
  },
});

const group = ui({
  direction: "ltr",
  unicodeBidi: "isolate",
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--spacing)",
});

/**
 * ```tsx
 * <KbdGroup>
 *   <Kbd>⌘</Kbd>
 *   <Kbd>K</Kbd>
 * </KbdGroup>
 * ```
 */
export function Kbd(props: UiProps) {
  return <kbd {...uiProps("kbd", kbd, cells(props))}>{props.children}</kbd>;
}

export function KbdGroup(props: UiProps) {
  return <kbd {...uiProps("kbd-group", group, cells(props))}>{props.children}</kbd>;
}
