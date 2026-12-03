import { type Child, createSignal, onCleanup, onSettled } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { isServer } from "@barqjs/web";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { layout, place, rounded, surface } from "../style/index.ts";

export interface PreviewDimensions {
  width: number;
  height: number;
}

export interface PreviewFitInput {
  box: PreviewDimensions;
  content: PreviewDimensions;
  /** Minimum scale as a share of width-fit scale so tall content stays legible. */
  minShrink: number;
}

export interface PreviewFit {
  scale: number;
  x: number;
  y: number;
}

/**
 * Computes the uniform scale and offset to fit `content` into `box`, never
 * shrinking below `minShrink` of the width-fit ratio so tall pages keep legible
 * typography and crop cleanly at the bottom.
 */
export function previewFit(input: PreviewFitInput): PreviewFit {
  if (input.content.width <= 0 || input.box.width <= 0) {
    return { scale: 0, x: 0, y: 0 };
  }
  const across = Math.min(1, input.box.width / input.content.width);
  const down = input.content.height > 0 ? input.box.height / input.content.height : across;
  const scale = Math.max(Math.min(across, down), across * input.minShrink);
  return {
    scale,
    x: (input.box.width - input.content.width * scale) / 2,
    y: Math.max(0, (input.box.height - input.content.height * scale) / 2),
  };
}

export const scaledPreviewStyles = variants({
  slots: {
    root: arc(place.passive, layout.relative, surface.bordered, surface.sunken, rounded.md, {
      overflow: "hidden",
    }),
    stage: arc({
      position: "absolute",
      top: "0px",
      left: "0px",
      transformOrigin: "top left",
    }),
  },
});

export type ScaledPreviewSlots = ReturnType<typeof scaledPreviewStyles>;

export interface ScaledPreviewProps extends Customisable<ScaledPreviewSlots> {
  /** Logical layout width in pixels (e.g. `1024` for a desktop page preview). */
  width: number;
  /** Preview frame height in pixels. */
  height: number;
  /** Minimum shrink ratio relative to width fit. @default 0.6 */
  minShrink?: number;
  children: Child;
  id?: string;
}

/**
 * Renders live UI laid out at a real logical width and scales it down cleanly
 * into a fixed-height preview frame. Marked `aria-hidden` and non-interactive
 * so it behaves as a thumbnail inside template or theme pickers.
 */
export function ScaledPreview(props: ScaledPreviewProps) {
  const [boxWidth, setBoxWidth] = createSignal(0, { ownedWrite: true });
  const [contentHeight, setContentHeight] = createSignal(0, { ownedWrite: true });

  let boxEl: HTMLDivElement | undefined;
  let stageEl: HTMLDivElement | undefined;
  let observer: ResizeObserver | undefined;

  function cls(): ScaledPreviewSlots {
    return parts(scaledPreviewStyles(), props.classes);
  }

  function fit(): PreviewFit {
    return previewFit({
      box: { width: boxWidth() || props.width, height: props.height },
      content: { width: props.width, height: contentHeight() },
      minShrink: props.minShrink ?? 0.6,
    });
  }

  onSettled(() => {
    if (isServer || !boxEl || !stageEl) return;
    function measure(): void {
      if (!boxEl || !stageEl) return;
      setBoxWidth(boxEl.clientWidth);
      setContentHeight(stageEl.offsetHeight);
    }
    measure();
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(boxEl);
      observer.observe(stageEl);
    }
  });

  onCleanup(() => {
    observer?.disconnect();
    observer = undefined;
  });

  return (
    <div
      id={props.id}
      ref={(node: HTMLDivElement) => {
        boxEl = node;
      }}
      aria-hidden="true"
      class={arc(cls().root, props.class, props.className)}
      data-slot="scaled-preview"
      style={{ height: `${String(props.height)}px` }}
    >
      <div
        ref={(node: HTMLDivElement) => {
          stageEl = node;
        }}
        class={cls().stage}
        style={{
          width: `${String(props.width)}px`,
          transform: `translate(${String(fit().x)}px, ${String(fit().y)}px) scale(${String(fit().scale)})`,
        }}
      >
        {props.children}
      </div>
    </div>
  );
}
