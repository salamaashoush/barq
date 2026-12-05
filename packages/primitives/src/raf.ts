import { type Accessor, createSignal } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { type Clear, type MaybeAccessor, access, tryCleanup } from "./utils.ts";

export interface Loop {
  /** Begin requesting frames. Calling it while running does nothing. */
  start: Clear;
  /** Stop requesting frames. The next `start` resumes with a fresh timestamp. */
  stop: Clear;
  running: Accessor<boolean>;
}

/**
 * A frame at 60 Hz. A budget with less than this left asks for the next frame
 * directly, since a timer would wake no sooner than the frame does.
 */
const FRAME_MS = 1000 / 60;

/**
 * An animation-frame loop that stops with its owner.
 *
 * `callback` receives the frame timestamp. With `fps` set, the loop holds that
 * rate by sleeping on a timer until the budget is nearly spent and only then
 * asking for a frame, so a 20 fps loop wakes about 20 times a second rather
 * than at every vsync, and each call still lands on a frame.
 *
 * The loop does not start on its own — call `start`, which keeps a hidden tab
 * from queueing work nobody asked for.
 */
export function raf(callback: (timestamp: number) => void, rate?: MaybeAccessor<number>): Loop {
  if (isServer) {
    return { start: () => {}, stop: () => {}, running: () => false };
  }

  const [running, setRunning] = createSignal(false, { ownedWrite: true });
  // `start` and `stop` decide on this, not on the signal: a write is not
  // readable back until the next flush, and the two are called back to back.
  let active = false;
  let id = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let previous = 0;

  function request(): void {
    timer = undefined;
    id = requestAnimationFrame(frame);
  }

  function next(remaining: number): void {
    if (remaining > FRAME_MS) timer = setTimeout(request, remaining);
    else request();
  }

  function frame(timestamp: number): void {
    id = 0;
    const limit = rate === undefined ? undefined : access(rate);
    if (limit === undefined || limit <= 0) {
      request();
      callback(timestamp);
      return;
    }
    const budget = 1000 / limit;
    const elapsed = timestamp - previous;
    if (elapsed < budget) {
      next(budget - elapsed);
      return;
    }
    // Carrying the remainder rather than resetting to `timestamp` keeps the
    // long-run rate honest; resetting loses the overshoot on every frame and
    // drifts slow.
    previous = timestamp - (elapsed % budget);
    next(budget - (timestamp - previous));
    callback(timestamp);
  }

  function start(): void {
    if (active) return;
    active = true;
    setRunning(true);
    previous = performance.now();
    request();
  }

  function stop(): void {
    if (!active) return;
    active = false;
    setRunning(false);
    cancelAnimationFrame(id);
    clearTimeout(timer);
    id = 0;
    timer = undefined;
  }

  tryCleanup(stop);
  return { start, stop, running };
}

/**
 * Frames per second, averaged over the last `sample` frames.
 *
 * Reads 0 until the first full sample, so a caller cannot mistake the warm-up
 * for a stalled display.
 */
export function fps(sample = 10): Accessor<number> {
  const [rate, setRate] = createSignal(0);
  let frames = 0;
  let since = 0;

  const loop = raf((timestamp) => {
    if (frames === 0) {
      since = timestamp;
      frames = 1;
      return;
    }
    if (++frames <= sample) return;
    const seconds = (timestamp - since) / 1000;
    if (seconds > 0) setRate((frames - 1) / seconds);
    frames = 0;
  });
  loop.start();

  return rate;
}
