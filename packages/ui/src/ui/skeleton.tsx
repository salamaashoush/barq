import { cells } from "@barqjs/core";
import { layer } from "@barqjs/css";

import "../theme/layers.ts";
import type { UiProps } from "../lib/props.ts";
import { uiProps } from "../lib/slot.ts";

const ui = layer("barq.ui");

const skeleton = ui({
  animation: "var(--animate-pulse)",
  borderRadius: "calc(var(--radius) * 0.8)",
  backgroundColor: "var(--muted)",
  "@supports (color: color-mix(in lab, red, red))": {
    backgroundColor: "color-mix(in oklab, var(--foreground) 8%, transparent)",
  },
  ":is(.dark *)": {
    backgroundColor: "var(--muted)",
    "@supports (color: color-mix(in lab, red, red))": {
      backgroundColor: "color-mix(in oklab, var(--foreground) 14%, transparent)",
    },
  },
});

/**
 * ```tsx
 * <Skeleton class={css`width: 12rem; height: 1rem`} />
 * ```
 *
 * It has no size of its own: a skeleton is the shape of whatever has not
 * arrived, so the caller gives it one.
 */
export function Skeleton(props: UiProps) {
  return <div {...uiProps("skeleton", skeleton, cells(props))}>{props.children}</div>;
}
