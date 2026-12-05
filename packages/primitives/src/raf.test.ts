import { describe, expect, test } from "bun:test";
import { flush, createRoot } from "@barqjs/core";
import { raf } from "./raf.ts";

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

/** Wait for a condition rather than a duration; a loaded machine delivers frames late. */
async function eventually(predicate: () => boolean, what: string, deadline = 2000): Promise<void> {
  const until = Date.now() + deadline;
  while (Date.now() < until) {
    if (predicate()) return;
    await sleep(5);
  }
  throw new Error(`timed out after ${deadline}ms waiting for ${what}`);
}

describe("raf", () => {
  test("does not run until started, and stops on request", async () => {
    let frames = 0;
    const loop = raf(() => frames++);
    expect(loop.running()).toBe(false);
    await sleep(50);
    expect(frames).toBe(0);

    loop.start();
    flush();
    expect(loop.running()).toBe(true);
    await eventually(() => frames > 0, "the first frame");

    loop.stop();
    flush();
    expect(loop.running()).toBe(false);
    const seen = frames;
    await sleep(80);
    expect(frames, "frames kept arriving after stop()").toBe(seen);
  });

  test("stops when its owner disposes", async () => {
    let frames = 0;
    const dispose = createRoot((d) => {
      raf(() => frames++).start();
      return d;
    });
    await eventually(() => frames > 0, "the first frame");
    dispose();
    const seen = frames;
    await sleep(80);
    expect(frames, "frames kept arriving after the owner disposed").toBe(seen);
  });

  test("a repeated start does not stack loops", async () => {
    let frames = 0;
    const loop = raf(() => frames++);
    loop.start();
    flush();
    loop.start();
    flush();
    loop.start();
    flush();

    // One `stop` cancels one request. Three stacked loops would keep going
    // after it, which is the observation, and it does not depend on how many
    // frames a loaded machine managed to deliver first.
    await eventually(() => frames > 0, "the first frame");
    loop.stop();
    flush();
    const seen = frames;
    await sleep(80);
    expect(frames, "a second loop survived stop()").toBe(seen);
  });

  test("a budget sleeps between calls rather than waking every frame", async () => {
    // happy-dom answers a frame request at once, so a display is stood in for:
    // a frame every 16ms, which is what makes waking per frame countable.
    const real = {
      request: globalThis.requestAnimationFrame,
      cancel: globalThis.cancelAnimationFrame,
    };
    let requests = 0;
    globalThis.requestAnimationFrame = (callback) => {
      requests++;
      return setTimeout(() => callback(performance.now()), 16) as unknown as number;
    };
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
    try {
      let calls = 0;
      const loop = raf(() => calls++, 10);
      loop.start();
      await eventually(() => calls >= 3, "three budgeted calls", 4000);
      loop.stop();
      // About one frame per call, and a stray one where the timer woke a hair
      // early. Waking every frame is six per call at 60 Hz.
      expect(requests, `${requests} frames for ${calls} calls`).toBeLessThanOrEqual(calls * 2 + 1);
    } finally {
      globalThis.requestAnimationFrame = real.request;
      globalThis.cancelAnimationFrame = real.cancel;
    }
  });

  test("a budget keeps its long-run rate", async () => {
    let calls = 0;
    const loop = raf(() => calls++, 20);
    const began = performance.now();
    loop.start();
    await eventually(() => calls >= 10, "ten budgeted calls", 4000);
    loop.stop();
    const perSecond = (calls * 1000) / (performance.now() - began);
    expect(perSecond, "faster than its budget").toBeLessThanOrEqual(22);
  });

  test("stop cancels a loop sleeping out its budget", async () => {
    let calls = 0;
    const loop = raf(() => calls++, 4);
    loop.start();
    await eventually(() => calls >= 1, "the first budgeted call", 4000);
    loop.stop();
    await sleep(400);
    expect(calls, "a call arrived after stop()").toBe(1);
  });

  test("an fps budget drops frames", async () => {
    let unlimited = 0;
    let limited = 0;
    const a = raf(() => unlimited++);
    const b = raf(() => limited++, 5);
    a.start();
    b.start();

    // Measured against the unlimited loop rather than the clock: what the
    // budget promises is fewer calls than every frame, and a machine that
    // delivers frames slowly makes both counts small together.
    await eventually(() => unlimited >= 20, "twenty unbudgeted frames", 4000);
    a.stop();
    b.stop();
    expect(limited, "the budget let every frame through").toBeLessThan(unlimited);
  });
});
