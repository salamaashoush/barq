import { Show, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { FieldDescription } from "@barqjs/ui/field";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { edge, focus, gap, layout, place, rounded, space, square } from "../style/index.ts";

/** Where a picture's subject sits, in percent (0–100) from its top-left corner. */
export interface FocusPoint {
  x: number;
  y: number;
}

const NUDGE: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function clampPercent(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)));
}

export const focusPickerStyles = variants({
  slots: {
    root: arc(layout.column, gap[1.5]),
    stage: arc(layout.relative, layout.fitWidth, place.stage, edge.all, rounded.md, {
      cursor: "crosshair",
      overflow: "hidden",
    }),
    image: arc({
      display: "block",
      maxHeight: "20rem",
      width: "auto",
      maxWidth: "100%",
    }),
    dot: arc(focus.visible, rounded.full, square.x6, {
      position: "absolute",
      translate: "-50% -50%",
      backgroundColor: "color-mix(in oklab, black 38%, transparent)",
      border: "2px solid white",
      boxShadow: "0 0 0 1px rgb(0 0 0 / 0.55), 0 0 0 9999px rgb(0 0 0 / 0.18)",
      padding: space.x0,
      cursor: "grab",
    }),
  },
});

export type FocusPickerSlots = ReturnType<typeof focusPickerStyles>;

export interface FocusPickerProps extends Customisable<FocusPickerSlots> {
  src: string;
  value: FocusPoint | undefined;
  onChange: (focus: FocusPoint) => void;
  /** Accessible label for the focal-point handle, announcing its coordinates. */
  label?: string | ((focus: FocusPoint) => string);
  /** Optional helper hint below the image (e.g. keyboard instructions). */
  hint?: string;
  id?: string;
}

/** Formats a `FocusPoint` as a CSS `object-position` value (e.g. `"35% 60%"`). */
export function focusPosition(focusPoint: FocusPoint | undefined): string {
  if (focusPoint === undefined) return "50% 50%";
  return `${String(clampPercent(focusPoint.x))}% ${String(clampPercent(focusPoint.y))}%`;
}

/**
 * Sets the subject focal point of an image so every crop and aspect ratio keeps
 * it in view. Supports pointer click/drag and arrow keys (5% per step, 1% with
 * Shift). Always renders in `dir="ltr"` because pixel coordinates don't flip in RTL.
 */
export function FocusPicker(props: FocusPickerProps) {
  const hintId = createUniqueId();

  function cls(): FocusPickerSlots {
    return parts(focusPickerStyles(), props.classes);
  }

  function current(): FocusPoint {
    return props.value ?? { x: 50, y: 50 };
  }

  function resolvedLabel(): string {
    const point = current();
    if (typeof props.label === "function") return props.label(point);
    return props.label ?? `Focal point at ${String(point.x)}% across, ${String(point.y)}% down`;
  }

  function placeAt(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    props.onChange({
      x: clampPercent(((event.clientX - box.left) / box.width) * 100),
      y: clampPercent(((event.clientY - box.top) / box.height) * 100),
    });
  }

  return (
    <div
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="focus-picker"
    >
      <div
        class={cls().stage}
        dir="ltr"
        data-slot="focus-picker-stage"
        onPointerDown={(event: PointerEvent) => {
          (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
          placeAt(event);
        }}
        onPointerMove={(event: PointerEvent) => {
          if ((event.currentTarget as HTMLElement).hasPointerCapture?.(event.pointerId) ?? false) {
            placeAt(event);
          }
        }}
      >
        <img class={cls().image} src={props.src} alt="" draggable={false} />
        <button
          type="button"
          class={cls().dot}
          data-slot="focus-picker-dot"
          aria-label={resolvedLabel()}
          aria-describedby={props.hint === undefined ? undefined : hintId}
          style={{ left: `${String(current().x)}%`, top: `${String(current().y)}%` }}
          onKeyDown={(event: KeyboardEvent) => {
            const step = NUDGE[event.key];
            if (step === undefined) return;
            event.preventDefault();
            const by = event.shiftKey ? 1 : 5;
            props.onChange({
              x: clampPercent(current().x + step[0] * by),
              y: clampPercent(current().y + step[1] * by),
            });
          }}
        />
      </div>
      <Show when={props.hint !== undefined}>
        <FieldDescription id={hintId}>{props.hint}</FieldDescription>
      </Show>
    </div>
  );
}
