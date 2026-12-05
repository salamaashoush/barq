import { afterEach, describe, expect, test } from "bun:test";
import { createRoot, createSignal, flush } from "@barqjs/core";
import { render, screen } from "@barqjs/testing";

import { mergeProps } from "../utils.ts";
import { longPress } from "./long-press.ts";
import { move } from "./move.ts";
import { pan, type PanAxis, type PanEndEvent, type PanEvent, type PanOptions } from "./pan.ts";
import { press } from "./press.ts";

interface Point {
  x: number;
  y: number;
}

let clock = 0;
function now(): number {
  return clock;
}

afterEach(() => {
  clock = 0;
});

function pointer(type: string, at: Point, init: PointerEventInit = {}): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    clientX: at.x,
    clientY: at.y,
    ...init,
  });
}

function down(target: Element, at: Point, init: PointerEventInit = {}): void {
  target.dispatchEvent(pointer("pointerdown", at, init));
}

function moveTo(at: Point, init: PointerEventInit = {}): void {
  window.dispatchEvent(pointer("pointermove", at, init));
}

function up(at: Point, init: PointerEventInit = {}): void {
  window.dispatchEvent(pointer("pointerup", at, init));
}

interface Logged {
  log: string[];
  events: PanEvent[];
  ends: PanEndEvent[];
  surface: HTMLElement;
  inner: HTMLElement;
}

function setup(options: Partial<PanOptions> = {}): Logged {
  const log: string[] = [];
  const events: PanEvent[] = [];
  const ends: PanEndEvent[] = [];
  function Surface() {
    const { panProps } = pan({
      now,
      ...options,
      onPanStart: (event) => {
        log.push("start");
        events.push(event);
      },
      onPan: (event) => {
        log.push(`pan:${event.offsetX},${event.offsetY}`);
        events.push(event);
      },
      onPanEnd: (event) => {
        log.push("end");
        ends.push(event);
      },
      onPanCancel: () => log.push("cancel"),
    });
    return (
      <div {...panProps} data-testid="surface">
        <span data-testid="inner">content</span>
      </div>
    );
  }
  render(() => <Surface />);
  return {
    log,
    events,
    ends,
    surface: screen.getByTestId("surface"),
    inner: screen.getByTestId("inner"),
  };
}

describe("pan: recognition", () => {
  for (const [pointerType, slop] of [
    ["mouse", 3],
    ["pen", 6],
    ["touch", 10],
  ] as const) {
    test(`a ${pointerType} is a pan once it has moved more than ${slop}px`, () => {
      const { log, inner } = setup();
      down(inner, { x: 0, y: 0 }, { pointerType });
      moveTo({ x: slop, y: 0 }, { pointerType });
      expect(log).toEqual([]);
      moveTo({ x: slop + 1, y: 0 }, { pointerType });
      expect(log).toEqual(["start", `pan:${slop + 1},0`]);
      up({ x: slop + 1, y: 0 }, { pointerType });
    });
  }

  test("the slop is a distance, whichever way it goes", () => {
    const { log, inner } = setup();
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 2, y: 2 });
    expect(log).toEqual([]);
    moveTo({ x: 3, y: 3 });
    expect(log).toEqual(["start", "pan:3,3"]);
    up({ x: 3, y: 3 });
  });

  test("a threshold of its own replaces the pointer's", () => {
    const { log, inner } = setup({ threshold: 20 });
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 15, y: 0 });
    expect(log).toEqual([]);
    moveTo({ x: 21, y: 0 });
    expect(log).toEqual(["start", "pan:21,0"]);
    up({ x: 21, y: 0 });
  });

  test("offsets count from where the pointer went down, not from the slop", () => {
    const { events, inner } = setup();
    down(inner, { x: 100, y: 50 });
    moveTo({ x: 108, y: 51 });
    expect(events.map((event) => [event.type, event.offsetX, event.offsetY])).toEqual([
      ["panstart", 8, 1],
      ["pan", 8, 1],
    ]);
    moveTo({ x: 120, y: 40 });
    expect(events.at(-1)?.offsetX).toBe(20);
    expect(events.at(-1)?.offsetY).toBe(-10);
    expect(events.at(-1)?.axis).toBeNull();
    up({ x: 120, y: 40 });
  });

  test('with axis "x" a vertical start is the browser\'s for the rest of the gesture', () => {
    const { log, inner } = setup({ axis: "x" });
    down(inner, { x: 0, y: 0 }, { pointerType: "touch" });
    moveTo({ x: 2, y: 12 }, { pointerType: "touch" });
    moveTo({ x: 60, y: 12 }, { pointerType: "touch" });
    up({ x: 60, y: 12 }, { pointerType: "touch" });
    expect(log).toEqual([]);
  });

  test('with axis "x" a horizontal start pans along x alone', () => {
    const { events, inner } = setup({ axis: "x" });
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 5, y: 1 });
    moveTo({ x: 30, y: 25 });
    expect(events.at(-1)).toMatchObject({ axis: "x", offsetX: 30, offsetY: 0 });
    up({ x: 30, y: 25 });
  });

  test('with axis "y" a horizontal start is the browser\'s', () => {
    const { log, inner } = setup({ axis: "y" });
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 8, y: 1 });
    moveTo({ x: 8, y: 50 });
    up({ x: 8, y: 50 });
    expect(log).toEqual([]);
  });

  test("lockAxis keeps the axis it was recognised along and zeroes the other", () => {
    const { events, inner } = setup({ lockAxis: true });
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 1, y: 4 });
    moveTo({ x: 40, y: 10 });
    expect(events.at(-1)).toMatchObject({ axis: "y", offsetX: 0, offsetY: 10 });
    up({ x: 40, y: 10 });
  });

  test("the pointer is captured at recognition, not at pointerdown", () => {
    const { surface, inner } = setup();
    down(inner, { x: 0, y: 0 });
    expect(surface.hasPointerCapture(1)).toBe(false);
    moveTo({ x: 2, y: 0 });
    expect(surface.hasPointerCapture(1)).toBe(false);
    moveTo({ x: 10, y: 0 });
    expect(surface.hasPointerCapture(1)).toBe(true);
    up({ x: 10, y: 0 });
  });

  test("pointerdown is left as it was: not prevented, not stopped", () => {
    const { surface, inner } = setup();
    let reached = false;
    surface.parentElement?.addEventListener("pointerdown", () => {
      reached = true;
    });
    const event = pointer("pointerdown", { x: 0, y: 0 });
    inner.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toBe(true);
    up({ x: 0, y: 0 });
  });

  test("only the main button starts one", () => {
    const { log, inner } = setup();
    down(inner, { x: 0, y: 0 }, { button: 2 });
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    expect(log).toEqual([]);
  });

  test("shouldStart turns a pointer away at pointerdown", () => {
    const { log, inner } = setup({ shouldStart: () => false });
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    expect(log).toEqual([]);
  });

  test("the element says which way it pans, for the touch-action stylesheet", () => {
    const [axis, setAxis] = createSignal<PanAxis>("x");
    const { surface } = setup({ axis });
    expect(surface.getAttribute("data-pan")).toBe("x");
    setAxis("both");
    flush();
    expect(surface.getAttribute("data-pan")).toBe("both");
  });

  test("the touch-action stylesheet is installed once, and an element that also presses pans", () => {
    function Two() {
      const across = pan({ axis: "x" });
      const upright = pan({ axis: "y" });
      return (
        <>
          <div {...across.panProps} />
          <div {...upright.panProps} />
        </>
      );
    }
    render(() => <Two />);
    const sheets = document.querySelectorAll("#barq-aria-touch-action-style");
    expect(sheets).toHaveLength(1);
    const text = sheets[0]?.textContent ?? "";
    expect(text).toContain('[data-pan="x"]{touch-action:pan-y pinch-zoom}');
    expect(text).toContain('[data-pan="y"]{touch-action:pan-x pinch-zoom}');
    expect(text).toContain('[data-pan="both"]{touch-action:none}');
    // One layer, the pan rules after the press rule at the same specificity.
    expect(text.indexOf("data-barq-pressable")).toBeLessThan(text.indexOf("data-pan"));
  });
});

describe("pan: after recognition", () => {
  test("the click that follows a pan is swallowed", () => {
    const { inner } = setup();
    let clicks = 0;
    inner.addEventListener("click", () => clicks++);
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 30, y: 0 });
    up({ x: 30, y: 0 });
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(clicks).toBe(0);
  });

  test("the click after a tap is not", () => {
    const { inner } = setup();
    let clicks = 0;
    inner.addEventListener("click", () => clicks++);
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 1, y: 0 });
    up({ x: 1, y: 0 });
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(clicks).toBe(1);
  });

  test("the swallow disarms at the end of the task, so a later click is a click", async () => {
    const { inner } = setup();
    let clicks = 0;
    inner.addEventListener("click", () => clicks++);
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 30, y: 0 });
    up({ x: 30, y: 0 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(clicks).toBe(1);
  });

  test("the swallow disarms at the next pointerdown", () => {
    const { inner } = setup();
    let clicks = 0;
    inner.addEventListener("click", () => clicks++);
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 30, y: 0 });
    up({ x: 30, y: 0 });
    down(inner, { x: 30, y: 0 });
    up({ x: 30, y: 0 });
    inner.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(clicks).toBe(1);
  });

  test("release velocity is the least-squares slope over the last 100ms, in px/s", () => {
    const { ends, inner } = setup();
    down(inner, { x: 0, y: 0 });
    // 2px per ms for 200ms: the first half is outside the window.
    for (clock = 10; clock <= 200; clock += 10) moveTo({ x: clock * 2, y: clock });
    clock = 205;
    up({ x: 410, y: 205 });
    expect(ends[0]?.velocityX).toBeCloseTo(2000, 6);
    expect(ends[0]?.velocityY).toBeCloseTo(1000, 6);
    expect(ends[0]?.offsetX).toBe(410);
  });

  test("a fit, not the last pair: one late jitter does not decide the throw", () => {
    const { ends, inner } = setup();
    down(inner, { x: 0, y: 0 });
    for (clock = 10; clock <= 90; clock += 10) moveTo({ x: clock, y: 0 });
    clock = 91;
    moveTo({ x: 70, y: 0 });
    up({ x: 70, y: 0 });
    // The last pair alone reads -20px in 1ms, a throw backwards at 20000px/s.
    expect(ends[0]?.velocityX).toBeGreaterThan(0);
  });

  test("a pointer that rested before letting go threw nothing", () => {
    const { ends, inner } = setup();
    down(inner, { x: 0, y: 0 });
    for (clock = 10; clock <= 100; clock += 10) moveTo({ x: clock * 3, y: 0 });
    clock = 160;
    up({ x: 300, y: 0 });
    expect(ends[0]?.velocityX).toBe(0);
    expect(ends[0]?.velocityY).toBe(0);
  });

  test("velocity along a locked axis only", () => {
    const { ends, inner } = setup({ axis: "x" });
    down(inner, { x: 0, y: 0 });
    for (clock = 10; clock <= 50; clock += 10) moveTo({ x: clock, y: clock / 2 });
    up({ x: 50, y: 25 });
    expect(ends[0]?.velocityX).toBeCloseTo(1000, 6);
    expect(ends[0]?.velocityY).toBe(0);
  });

  test("a second pointer is ignored, not made a pinch", () => {
    const { log, inner } = setup();
    down(inner, { x: 0, y: 0 });
    moveTo({ x: 10, y: 0 });
    down(inner, { x: 200, y: 0 }, { pointerId: 2 });
    moveTo({ x: 260, y: 0 }, { pointerId: 2 });
    up({ x: 260, y: 0 }, { pointerId: 2 });
    expect(log).toEqual(["start", "pan:10,0"]);
    up({ x: 10, y: 0 });
    expect(log).toEqual(["start", "pan:10,0", "end"]);
  });

  test("a native drag is prevented while a pointer is pending or panning", () => {
    const { inner } = setup();
    const before = new Event("dragstart", { bubbles: true, cancelable: true });
    inner.dispatchEvent(before);
    expect(before.defaultPrevented).toBe(false);
    down(inner, { x: 0, y: 0 });
    const pending = new Event("dragstart", { bubbles: true, cancelable: true });
    inner.dispatchEvent(pending);
    expect(pending.defaultPrevented).toBe(true);
    moveTo({ x: 20, y: 0 });
    const panning = new Event("dragstart", { bubbles: true, cancelable: true });
    inner.dispatchEvent(panning);
    expect(panning.defaultPrevented).toBe(true);
    up({ x: 20, y: 0 });
  });

  test("text selection is off from recognition to the end", () => {
    const { surface, inner } = setup();
    down(inner, { x: 0, y: 0 });
    expect(surface.style.userSelect).toBe("");
    moveTo({ x: 20, y: 0 });
    expect(surface.style.userSelect).toBe("none");
    up({ x: 20, y: 0 });
    expect(surface.style.userSelect).toBe("");
  });

  test("isPanning is on from recognition to release", () => {
    let panning!: () => boolean;
    function Surface() {
      const result = pan({});
      panning = result.isPanning;
      return <div {...result.panProps} data-testid="surface" />;
    }
    render(() => <Surface />);
    const surface = screen.getByTestId("surface");
    down(surface, { x: 0, y: 0 });
    moveTo({ x: 2, y: 0 });
    flush();
    expect(panning()).toBe(false);
    moveTo({ x: 20, y: 0 });
    flush();
    expect(panning()).toBe(true);
    up({ x: 20, y: 0 });
    flush();
    expect(panning()).toBe(false);
  });
});

describe("pan: cancellation", () => {
  function panned(options: Partial<PanOptions> = {}): Logged {
    const logged = setup(options);
    down(logged.inner, { x: 0, y: 0 });
    moveTo({ x: 20, y: 0 });
    return logged;
  }

  test("a pointercancel: the browser took the gesture", () => {
    const { log } = panned();
    window.dispatchEvent(pointer("pointercancel", { x: 20, y: 0 }));
    up({ x: 20, y: 0 });
    expect(log).toEqual(["start", "pan:20,0", "cancel"]);
  });

  test("losing the capture without a pointerup", () => {
    const { log, surface } = panned();
    surface.dispatchEvent(pointer("lostpointercapture", { x: 20, y: 0 }));
    expect(log).toEqual(["start", "pan:20,0", "cancel"]);
  });

  test("not the implicit capture a touch hands over from what it pressed", () => {
    const { log, inner } = panned();
    // A touch is captured by its target at pointerdown; capturing the pan's
    // element moves it, and the old target hears that it lost it.
    inner.dispatchEvent(pointer("lostpointercapture", { x: 20, y: 0 }));
    moveTo({ x: 30, y: 0 });
    up({ x: 30, y: 0 });
    expect(log).toEqual(["start", "pan:20,0", "pan:30,0", "end"]);
  });

  test("Escape, which the pan takes for itself", () => {
    const { log } = panned();
    let reached = false;
    document.body.addEventListener("keydown", () => {
      reached = true;
    });
    const escape = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    document.body.dispatchEvent(escape);
    expect(log).toEqual(["start", "pan:20,0", "cancel"]);
    expect(reached).toBe(false);
    expect(escape.defaultPrevented).toBe(true);
  });

  test("isDisabled turning true", () => {
    const [disabled, setDisabled] = createSignal(false);
    const { log } = panned({ isDisabled: disabled });
    setDisabled(true);
    flush();
    expect(log).toEqual(["start", "pan:20,0", "cancel"]);
  });

  test("the owner disposing", () => {
    const log: string[] = [];
    const surface = document.createElement("div");
    document.body.append(surface);
    const dispose = createRoot((d) => {
      const { panProps } = pan({
        onPanStart: () => log.push("start"),
        onPanCancel: () => log.push("cancel"),
      });
      surface.addEventListener("pointerdown", panProps.onPointerDownCapture as EventListener, true);
      return d;
    });
    down(surface, { x: 0, y: 0 });
    moveTo({ x: 20, y: 0 });
    dispose();
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    expect(log).toEqual(["start", "cancel"]);
    surface.remove();
  });

  test("the document becoming hidden", () => {
    const { log } = panned();
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    expect(log).toEqual(["start", "pan:20,0", "cancel"]);
  });

  test("no onPanEnd after a cancel, and the pointer is free again", () => {
    const { log, inner } = panned();
    window.dispatchEvent(pointer("pointercancel", { x: 20, y: 0 }));
    up({ x: 20, y: 0 });
    down(inner, { x: 0, y: 0 }, { pointerId: 3 });
    moveTo({ x: 0, y: 30 }, { pointerId: 3 });
    up({ x: 0, y: 30 }, { pointerId: 3 });
    expect(log).toEqual(["start", "pan:20,0", "cancel", "start", "pan:0,30", "end"]);
  });

  test("before recognition each of them simply forgets the pointer", () => {
    const { log, inner } = setup();
    down(inner, { x: 0, y: 0 });
    window.dispatchEvent(pointer("pointercancel", { x: 0, y: 0 }));
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    down(inner, { x: 0, y: 0 });
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    expect(log).toEqual([]);
  });
});

describe("pan: with press, longPress and move", () => {
  test("a press underneath ends without firing once the pointer pans", () => {
    const log: string[] = [];
    function Drawer() {
      const { panProps } = pan({ onPanStart: () => log.push("pan") });
      const { pressProps } = press({
        onPressStart: () => log.push("pressstart"),
        onPressEnd: () => log.push("pressend"),
        onPress: () => log.push("press"),
      });
      return (
        <div {...panProps}>
          <button type="button" {...pressProps}>
            inside
          </button>
        </div>
      );
    }
    render(() => <Drawer />);
    const button = screen.getByRole("button");
    down(button, { x: 0, y: 0 });
    moveTo({ x: 0, y: 30 });
    up({ x: 0, y: 30 });
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(log).toEqual(["pressstart", "pressend", "pan"]);
  });

  test("a tap on a button inside a pan is still the button's", () => {
    const log: string[] = [];
    function Drawer() {
      const { panProps } = pan({ onPanStart: () => log.push("pan") });
      const { pressProps } = press({ onPress: () => log.push("press") });
      return (
        <div {...panProps}>
          <button type="button" {...pressProps}>
            inside
          </button>
        </div>
      );
    }
    render(() => <Drawer />);
    const button = screen.getByRole("button");
    down(button, { x: 0, y: 0 });
    moveTo({ x: 1, y: 1 });
    button.dispatchEvent(pointer("pointerup", { x: 1, y: 1 }));
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(log).toEqual(["press"]);
  });

  test("press and pan on one element: tap, then pan, from one pointer stream", () => {
    const log: string[] = [];
    function Tile() {
      const { panProps } = pan({ onPanStart: () => log.push("pan") });
      const { pressProps } = press({ onPress: () => log.push("press") });
      return (
        <div role="button" tabIndex={0} {...mergeProps(pressProps, panProps)}>
          tile
        </div>
      );
    }
    render(() => <Tile />);
    const tile = screen.getByRole("button");
    down(tile, { x: 0, y: 0 });
    tile.dispatchEvent(pointer("pointerup", { x: 0, y: 0 }));
    tile.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(log).toEqual(["press"]);
    down(tile, { x: 0, y: 0 });
    moveTo({ x: 30, y: 0 });
    up({ x: 30, y: 0 });
    tile.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(log).toEqual(["press", "pan"]);
  });

  test("a long press that fires first cancels the pending pan", async () => {
    const log: string[] = [];
    function Tile() {
      const { panProps } = pan({ onPanStart: () => log.push("pan") });
      const { longPressProps } = longPress({
        threshold: 20,
        onLongPress: () => log.push("longpress"),
      });
      return (
        <div role="button" tabIndex={0} {...mergeProps(longPressProps, panProps)}>
          tile
        </div>
      );
    }
    render(() => <Tile />);
    const tile = screen.getByRole("button");
    down(tile, { x: 0, y: 0 });
    await new Promise((resolve) => setTimeout(resolve, 40));
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    expect(log).toEqual(["longpress"]);
  });

  test("a pan that wins first cancels the pending long press", async () => {
    const log: string[] = [];
    function Tile() {
      const { panProps } = pan({ onPanStart: () => log.push("pan") });
      const { longPressProps } = longPress({
        threshold: 20,
        onLongPress: () => log.push("longpress"),
      });
      return (
        <div role="button" tabIndex={0} {...mergeProps(longPressProps, panProps)}>
          tile
        </div>
      );
    }
    render(() => <Tile />);
    const tile = screen.getByRole("button");
    down(tile, { x: 0, y: 0 });
    moveTo({ x: 40, y: 0 });
    await new Promise((resolve) => setTimeout(resolve, 40));
    up({ x: 40, y: 0 });
    expect(log).toEqual(["pan"]);
  });

  test("a pointer a move has claimed never pans", () => {
    const log: string[] = [];
    function Pager() {
      const { panProps } = pan({ axis: "x", onPanStart: () => log.push("pan") });
      const { moveProps } = move({ onMoveStart: () => log.push("move") });
      return (
        <div {...panProps}>
          <div role="slider" tabIndex={0} aria-valuenow={0} aria-label="value" {...moveProps} />
        </div>
      );
    }
    render(() => <Pager />);
    const slider = screen.getByRole("slider");
    slider.dispatchEvent(pointer("pointerdown", { x: 0, y: 0 }));
    moveTo({ x: 40, y: 0 });
    up({ x: 40, y: 0 });
    expect(log).not.toContain("pan");
  });

  test("nested pans: the innermost whose axis matches takes the pointer", () => {
    const log: string[] = [];
    function Nested() {
      const outer = pan({ axis: "y", onPanStart: () => log.push("outer") });
      const inner = pan({ axis: "x", onPanStart: () => log.push("inner") });
      return (
        <div {...outer.panProps} data-testid="outer">
          <div {...inner.panProps} data-testid="inner">
            <span data-testid="tile">tile</span>
          </div>
        </div>
      );
    }
    render(() => <Nested />);
    const tile = screen.getByTestId("tile");

    down(tile, { x: 0, y: 0 });
    moveTo({ x: 30, y: 2 });
    up({ x: 30, y: 2 });
    expect(log).toEqual(["inner"]);

    down(tile, { x: 0, y: 0 });
    moveTo({ x: 2, y: 30 });
    up({ x: 2, y: 30 });
    expect(log).toEqual(["inner", "outer"]);
  });

  test("nested pans on one axis: the inner one wins", () => {
    const log: string[] = [];
    function Nested() {
      const outer = pan({ onPanStart: () => log.push("outer") });
      const inner = pan({ onPanStart: () => log.push("inner") });
      return (
        <div {...outer.panProps}>
          <div {...inner.panProps}>
            <span data-testid="tile">tile</span>
          </div>
        </div>
      );
    }
    render(() => <Nested />);
    down(screen.getByTestId("tile"), { x: 0, y: 0 });
    moveTo({ x: 30, y: 30 });
    up({ x: 30, y: 30 });
    expect(log).toEqual(["inner"]);
  });
});
