import { Show } from "@barqjs/core";
import { CircleCheck } from "@barqjs/lucide/icons/circle-check";
import { CircleDashed } from "@barqjs/lucide/icons/circle-dashed";
import { CircleMinus } from "@barqjs/lucide/icons/circle-minus";
import { CircleX } from "@barqjs/lucide/icons/circle-x";
import { Info } from "@barqjs/lucide/icons/info";
import { TriangleAlert } from "@barqjs/lucide/icons/triangle-alert";
import { Spinner } from "@barqjs/ui/spinner";

import { arcLayer as arc } from "../layer.ts";
import { fg, glyph, layout, tone as tones } from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";

/**
 * How something ended or stands: a test, a step of a deploy, a check. One
 * glyph and one tone each, so every list that reports outcomes reads alike.
 */
export type StatusIconKind =
  | "success"
  | "failure"
  | "warning"
  | "skipped"
  | "running"
  | "pending"
  | "info";

export const STATUS_ICON_TONES: Record<StatusIconKind, Tone> = {
  success: "success",
  failure: "danger",
  warning: "warning",
  skipped: "neutral",
  running: "info",
  pending: "neutral",
  info: "info",
};

const root = arc(layout.inlineCentre, layout.noShrink, glyph.sm, fg.toneBase);

export interface StatusIconProps {
  kind: StatusIconKind;
  /** Says it in words to a screen reader; left out, the glyph is decoration beside words that say it. */
  label?: string;
  class?: string;
  /** @default "status-icon" */
  slot?: string;
  /** The caller's own name for the state, on `data-status`. */
  status?: string;
}

/**
 * An outcome's glyph in its tone: a check, a cross, a warning, a dash, a
 * spinner while it runs, a dashed ring while it waits.
 *
 * ```tsx
 * <StatusIcon kind="failure" /> Refused
 * <StatusIcon kind="running" label="Deploying" />
 * ```
 */
export function StatusIcon(props: StatusIconProps) {
  return (
    <span
      class={arc(root, tones[STATUS_ICON_TONES[props.kind]], props.class)}
      data-slot={props.slot ?? "status-icon"}
      data-status={props.status ?? props.kind}
      role={props.label === undefined ? undefined : "img"}
      aria-label={props.label}
      aria-hidden={props.label === undefined ? "true" : undefined}
    >
      <Show when={props.kind === "success"}>
        <CircleCheck />
      </Show>
      <Show when={props.kind === "failure"}>
        <CircleX />
      </Show>
      <Show when={props.kind === "warning"}>
        <TriangleAlert />
      </Show>
      <Show when={props.kind === "skipped"}>
        <CircleMinus />
      </Show>
      <Show when={props.kind === "running"}>
        <Spinner />
      </Show>
      <Show when={props.kind === "pending"}>
        <CircleDashed />
      </Show>
      <Show when={props.kind === "info"}>
        <Info />
      </Show>
    </span>
  );
}
