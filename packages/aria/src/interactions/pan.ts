/**
 * A pointer dragged across an element: a drawer pulled down, a toast thrown
 * away, a pager turned.
 *
 * Before the pointer has moved past a slop it is nothing, so a tap stays a
 * click and a press, and a long press stays a long press. Past it, along an
 * axis the pan allows, the pan owns the pointer until it is released or
 * cancelled, and reports where the pointer is and, on release, how fast it
 * was going.
 *
 * **Nothing happens at `pointerdown`.** No capture, no `preventDefault`, no
 * propagation stopped, so every control under the pointer still works on a
 * tap. It listens in the capture phase, because `press` stops `pointerdown`
 * from bubbling and a drag that starts on a button is still a drag.
 *
 * **Capture from recognition, not from the start.** Capturing at `pointerdown`
 * retargets the click to the capturing element and every control inside stops
 * working. Capturing once it is a pan keeps the moves coming while the pointer
 * crosses an iframe, and the click that follows the release is swallowed.
 *
 * **Offsets count from where the pointer went down**, so the content under the
 * finger stays under it and catches up by the slop on the first frame.
 *
 * **Velocity is a fit, not a difference.** The least-squares slope over the
 * last 100ms of samples, coalesced ones included, in px/s; a pointer that
 * rested 50ms before letting go threw nothing.
 */

import { type Accessor, createRenderEffect, createSignal } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { tryCleanup } from "@barqjs/primitives/utils";

import { ownerDocument, ownerWindow } from "../dom.ts";
import { access, type DOMProps, type MaybeAccessor } from "../utils.ts";
import { arbitrate, type Candidate, enlist, withdraw } from "./claims.ts";
import { globalListeners } from "./listeners.ts";
import type { PointerType } from "./modality.ts";
import { disableTextSelection, restoreTextSelection } from "./text-selection.ts";
import { installTouchActionStyle, PAN_ATTRIBUTE } from "./touch-action.ts";

export type PanAxis = "x" | "y" | "both";

export interface PanOptions {
  /** Which way a pan may go. "both" keeps every direction. @default "both" */
  axis?: MaybeAccessor<PanAxis | undefined>;
  /** With "both", keep the axis the pan was recognised along. @default false */
  lockAxis?: MaybeAccessor<boolean | undefined>;
  /** Slop in CSS px. @default 3 for a mouse, 6 for a pen, 10 for touch */
  threshold?: MaybeAccessor<number | undefined>;
  isDisabled?: MaybeAccessor<boolean | undefined>;
  /** Whether a pointer pressed here may become a pan at all. */
  shouldStart?: (event: PointerEvent) => boolean;
  /** For tests; event timestamps otherwise. */
  now?: () => number;
  onPanStart?: (event: PanEvent) => void;
  onPan?: (event: PanEvent) => void;
  onPanEnd?: (event: PanEndEvent) => void;
  onPanCancel?: (event: PanEvent) => void;
}

export interface PanEvent {
  type: "panstart" | "pan" | "panend" | "pancancel";
  pointerType: PointerType;
  /** The element the pan is bound to. */
  target: Element;
  /** The axis it was recognised along, or null for a free pan. */
  axis: "x" | "y" | null;
  /** From where the pointer went down, in CSS px. */
  offsetX: number;
  offsetY: number;
  /** The pointer event behind this one, for a consumer with a DOM-event API. */
  event: PointerEvent;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export interface PanEndEvent extends PanEvent {
  /** CSS px per second at release; 0 if the pointer had stopped. */
  velocityX: number;
  velocityY: number;
}

export interface PanResult {
  panProps: DOMProps;
  isPanning: Accessor<boolean>;
}

const SLOP: Readonly<Record<string, number>> = { mouse: 3, pen: 6, touch: 10 };
/** How far back the velocity fit reaches. */
const WINDOW_MS = 100;
/** A newest sample older than this at release means the pointer had stopped. */
const RESTED_MS = 50;

interface Sample {
  t: number;
  x: number;
  y: number;
}

interface Gesture {
  id: number;
  pointerType: PointerType;
  element: Element;
  /** What the pointer went down on, which a press underneath is bound around. */
  pressed: EventTarget | null;
  startX: number;
  startY: number;
  axis: "x" | "y" | null;
  panning: boolean;
  samples: Sample[];
  last: PointerEvent;
}

/** The slope of `y` over `t` by least squares, per ms. */
function fit(samples: readonly Sample[], along: "x" | "y"): number {
  let meanT = 0;
  let meanV = 0;
  for (const sample of samples) {
    meanT += sample.t;
    meanV += sample[along];
  }
  meanT /= samples.length;
  meanV /= samples.length;
  let covariance = 0;
  let spread = 0;
  for (const sample of samples) {
    covariance += (sample.t - meanT) * (sample[along] - meanV);
    spread += (sample.t - meanT) ** 2;
  }
  return spread === 0 ? 0 : covariance / spread;
}

/**
 * ```tsx
 * const { panProps } = pan({
 *   axis: "x",
 *   onPan: (e) => offset.jump(e.offsetX),
 *   onPanEnd: (e) => offset.to(nearest(e.offsetX), e.velocityX),
 * });
 * <div {...panProps} />
 * ```
 */
export function pan(options: PanOptions): PanResult {
  const [isPanning, setPanning] = createSignal(false, { ownedWrite: true });
  function attribute(): PanAxis {
    return access(options.axis) ?? "both";
  }
  if (isServer || typeof PointerEvent === "undefined") {
    return { panProps: { [PAN_ATTRIBUTE]: attribute }, isPanning };
  }

  if (typeof document !== "undefined") installTouchActionStyle(document);
  const listeners = globalListeners();
  const swallow = globalListeners();
  let gesture: Gesture | null = null;
  // The `pointercancel` this pan sends to the press under it comes back to its
  // own listener, and is not the browser taking the pointer.
  let cancelling = false;

  function now(event: Event): number {
    return options.now?.() ?? event.timeStamp;
  }

  function record(current: Gesture, event: PointerEvent): void {
    const coalesced =
      options.now === undefined && typeof event.getCoalescedEvents === "function"
        ? event.getCoalescedEvents()
        : [];
    for (const sample of coalesced.length > 0 ? coalesced : [event]) {
      current.samples.push({ t: now(sample), x: sample.clientX, y: sample.clientY });
    }
    const since = now(event) - WINDOW_MS;
    while ((current.samples[0]?.t ?? since) < since) current.samples.shift();
  }

  function panEvent(current: Gesture, type: PanEvent["type"], event: PointerEvent): PanEvent {
    const offsetX = event.clientX - current.startX;
    const offsetY = event.clientY - current.startY;
    return {
      type,
      pointerType: current.pointerType,
      target: current.element,
      axis: current.axis,
      offsetX: current.axis === "y" ? 0 : offsetX,
      offsetY: current.axis === "x" ? 0 : offsetY,
      event,
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
    };
  }

  function finish(current: Gesture): void {
    listeners.removeAll();
    withdraw(current.id, candidate);
    gesture = null;
    if (!current.panning) return;
    restoreTextSelection(current.element);
    setPanning(false);
  }

  function cancel(): void {
    const current = gesture;
    if (current === null) return;
    finish(current);
    if (current.panning) options.onPanCancel?.(panEvent(current, "pancancel", current.last));
  }

  const candidate: Candidate = {
    decide(event) {
      const current = gesture;
      if (current === null) return "browser";
      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;
      const slop = access(options.threshold) ?? SLOP[current.pointerType] ?? SLOP.mouse;
      if (Math.hypot(dx, dy) <= (slop as number)) return "wait";
      const axis = attribute();
      if (axis === "x") return Math.abs(dx) > Math.abs(dy) ? "pan" : "browser";
      if (axis === "y") return Math.abs(dy) > Math.abs(dx) ? "pan" : "browser";
      return "pan";
    },
    recognise(event) {
      const current = gesture;
      if (current === null) return;
      const axis = attribute();
      const dx = Math.abs(event.clientX - current.startX);
      const dy = Math.abs(event.clientY - current.startY);
      current.axis =
        axis !== "both" ? axis : access(options.lockAxis) === true ? (dx > dy ? "x" : "y") : null;
      current.panning = true;
      current.last = event;
      const element = current.element;
      element.setPointerCapture(current.id);
      listeners.add(element, "lostpointercapture", onLostCapture, false);
      // A press or a long press on what was pressed ends without firing: this
      // is the contract `longPress` uses in the other direction.
      cancelling = true;
      current.pressed?.dispatchEvent(
        new PointerEvent("pointercancel", {
          bubbles: true,
          pointerId: current.id,
          pointerType: current.pointerType,
        }),
      );
      cancelling = false;
      disableTextSelection(element);
      setPanning(true);
      options.onPanStart?.(panEvent(current, "panstart", event));
      options.onPan?.(panEvent(current, "pan", event));
    },
    forget() {
      if (gesture !== null && !gesture.panning) finish(gesture);
    },
  };

  function onPointerMove(raw: Event): void {
    const event = raw as PointerEvent;
    const current = gesture;
    if (current === null || event.pointerId !== current.id) return;
    record(current, event);
    if (!current.panning) {
      arbitrate(event);
      return;
    }
    current.last = event;
    options.onPan?.(panEvent(current, "pan", event));
  }

  function onPointerUp(raw: Event): void {
    const event = raw as PointerEvent;
    const current = gesture;
    if (current === null || event.pointerId !== current.id) return;
    finish(current);
    if (!current.panning) return;
    armSwallow(event);
    const at = now(event);
    const recent = current.samples.filter((sample) => sample.t >= at - WINDOW_MS);
    const newest = recent.at(-1);
    const moving = recent.length >= 2 && newest !== undefined && at - newest.t <= RESTED_MS;
    const ended = panEvent(current, "panend", event);
    options.onPanEnd?.({
      ...ended,
      velocityX: moving && current.axis !== "y" ? fit(recent, "x") * 1000 : 0,
      velocityY: moving && current.axis !== "x" ? fit(recent, "y") * 1000 : 0,
    });
  }

  function onPointerCancel(raw: Event): void {
    const event = raw as PointerEvent;
    if (cancelling || gesture === null || event.pointerId !== gesture.id) return;
    cancel();
  }

  function onLostCapture(raw: Event): void {
    const event = raw as PointerEvent;
    // Only the capture this pan took. A touch is captured by what it pressed,
    // and handing that over to the pan's element fires this on the old target,
    // which bubbles here.
    if (gesture?.panning !== true || event.pointerId !== gesture.id) return;
    if (event.target === gesture.element) cancel();
  }

  function onKeyDown(raw: Event): void {
    const event = raw as KeyboardEvent;
    if (event.key !== "Escape" || gesture === null) return;
    if (gesture.panning) {
      // The pan takes the key: a drawer mid-drag is not also closed by it.
      event.preventDefault();
      event.stopPropagation();
    }
    cancel();
  }

  function onVisibilityChange(raw: Event): void {
    if ((raw.target as Document | null)?.hidden === true) cancel();
  }

  let disarmTimer: ReturnType<typeof setTimeout> | undefined;
  function disarm(): void {
    clearTimeout(disarmTimer);
    swallow.removeAll();
  }

  /**
   * The click a pan's release is followed by is the pan's, not a press. It is
   * dispatched in the same task as the `pointerup`, so the listener goes at the
   * next `pointerdown` or the end of the task, whichever is first.
   */
  function armSwallow(event: PointerEvent): void {
    const view = ownerWindow(event.target);
    disarm();
    swallow.add(
      view,
      "click",
      (click) => {
        click.preventDefault();
        click.stopPropagation();
        disarm();
      },
      true,
    );
    swallow.add(view, "pointerdown", disarm, true);
    disarmTimer = setTimeout(disarm, 0);
  }

  function onPointerDownCapture(event: PointerEvent): void {
    if (gesture !== null || event.button !== 0 || access(options.isDisabled) === true) return;
    if (options.shouldStart?.(event) === false) return;
    const element = event.currentTarget as Element | null;
    if (element === null) return;
    const started: Gesture = {
      id: event.pointerId,
      pointerType: (event.pointerType || "mouse") as PointerType,
      element,
      pressed: event.target,
      startX: event.clientX,
      startY: event.clientY,
      axis: null,
      panning: false,
      samples: [],
      last: event,
    };
    if (!enlist(event.pointerId, candidate)) return;
    gesture = started;
    record(started, event);
    const doc = ownerDocument(element);
    installTouchActionStyle(doc);
    const view = ownerWindow(element);
    listeners.add(view, "pointermove", onPointerMove, false);
    listeners.add(view, "pointerup", onPointerUp, false);
    listeners.add(view, "pointercancel", onPointerCancel, false);
    listeners.add(view, "keydown", onKeyDown, true);
    listeners.add(doc, "visibilitychange", onVisibilityChange, false);
  }

  function onDragStartCapture(event: DragEvent): void {
    // The browser would start HTML drag and drop on an image or a link, and
    // cancel the pointer the pan is waiting on.
    if (gesture !== null) event.preventDefault();
  }

  createRenderEffect(
    () => access(options.isDisabled) === true,
    (disabled) => {
      if (disabled) cancel();
    },
    { defer: true },
  );
  tryCleanup(() => {
    cancel();
    disarm();
  });

  return {
    panProps: {
      [PAN_ATTRIBUTE]: attribute,
      onPointerDownCapture,
      onDragStartCapture,
    },
    isPanning,
  };
}
