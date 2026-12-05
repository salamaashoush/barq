import { describe, expect, test } from "bun:test";
import { createRenderEffect, createRoot, createSignal, flush, isDev } from "@barqjs/core";
import { createSpring, cubicBezier, easing, spring, springEasing, tween } from "./animation.ts";

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms));
}

/**
 * Wait for a condition, not for a duration.
 *
 * These tests drive real animation frames, and a machine under load delivers
 * them late — a fixed nap then measures the scheduler rather than the tween.
 * The deadline is what keeps a genuine hang a failure.
 */
async function eventually(predicate: () => boolean, what: string, deadline = 2000): Promise<void> {
  const until = Date.now() + deadline;
  while (Date.now() < until) {
    if (predicate()) return;
    await sleep(5);
  }
  throw new Error(`timed out after ${deadline}ms waiting for ${what}`);
}

describe("easing", () => {
  test("every easing is anchored at both ends", () => {
    for (const [name, fn] of Object.entries(easing)) {
      expect(fn(0), name).toBeCloseTo(0, 5);
      expect(fn(1), name).toBeCloseTo(1, 5);
    }
  });

  test("cubicBezier matches linear when its controls are", () => {
    const linear = cubicBezier(1 / 3, 1 / 3, 2 / 3, 2 / 3);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      expect(linear(t)).toBeCloseTo(t, 2);
    }
  });

  test("cubicBezier clamps outside the unit interval", () => {
    const ease = cubicBezier(0.4, 0, 0.2, 1);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
    expect(ease(0.5)).toBeGreaterThan(0);
    expect(ease(0.5)).toBeLessThan(1);
  });
});

describe("tween", () => {
  test("starts at the source value and arrives at the target", async () => {
    const [target, setTarget] = createSignal(0);
    const dispose = createRoot((d) => {
      const value = tween(target, { duration: 60, easing: easing.linear });
      expect(value()).toBe(0);
      return [d, value] as const;
    });
    setTarget(100);
    flush();

    // It moves off the start before it reaches the target, which is the whole
    // claim; how far it has moved at any wall-clock moment is not.
    await eventually(() => dispose[1]() > 0, "the tween to leave its start");
    expect(dispose[1]()).toBeLessThanOrEqual(100);

    await eventually(() => dispose[1]() === 100, "the tween to arrive");
    dispose[0]();
  });

  test("retargets from where it is", async () => {
    const [target, setTarget] = createSignal(0);
    const dispose = createRoot((d) => {
      const value = tween(target, { duration: 60, easing: easing.linear });
      return [d, value] as const;
    });
    setTarget(100);
    flush();

    await eventually(() => dispose[1]() > 0, "the tween to leave its start");
    setTarget(0);
    flush();
    await eventually(() => dispose[1]() === 0, "the retargeted tween to arrive");
    dispose[0]();
  });

  test("animates a list of numbers together", async () => {
    const [target, setTarget] = createSignal<readonly number[]>([0, 10]);
    const dispose = createRoot((d) => {
      const value = tween(target, { duration: 40, easing: easing.linear });
      return [d, value] as const;
    });
    setTarget([100, 110]);
    flush();
    await eventually(
      () => JSON.stringify(dispose[1]()) === "[100,110]",
      "the list tween to arrive",
    );
    dispose[0]();
  });

  test("stops with its owner", async () => {
    const [target, setTarget] = createSignal(0);
    let value!: () => number;
    const dispose = createRoot((d) => {
      value = tween(target, { duration: 60, easing: easing.linear });
      return d;
    });
    setTarget(100);
    flush();
    dispose();
    const frozen = value();
    await sleep(120);
    expect(value(), "a disposed tween kept animating").toBe(frozen);
  });
});

describe("spring", () => {
  test("settles on the target", async () => {
    const [target, setTarget] = createSignal(0);
    const dispose = createRoot((d) => {
      const value = spring(target, { stiffness: 300, damping: 20 });
      expect(value()).toBe(0);
      return [d, value] as const;
    });
    setTarget(50);
    flush();

    await eventually(() => dispose[1]() === 50, "the spring to settle", 3000);
    dispose[0]();
  });

  test("settles on a list target", async () => {
    const [target, setTarget] = createSignal<readonly number[]>([0, 0]);
    const dispose = createRoot((d) => {
      const value = spring(target, { stiffness: 300, damping: 20 });
      return [d, value] as const;
    });
    setTarget([10, 20]);
    flush();
    await eventually(
      () => JSON.stringify(dispose[1]()) === "[10,20]",
      "the list spring to settle",
      3000,
    );
    dispose[0]();
  });

  test("stops its loop once settled", async () => {
    const [target, setTarget] = createSignal(0);
    const dispose = createRoot((d) => {
      const value = spring(target, { stiffness: 400, damping: 25 });
      return [d, value] as const;
    });
    setTarget(1);
    flush();
    await eventually(() => dispose[1]() === 1, "the spring to settle", 3000);
    const settled = dispose[1]();
    await sleep(120);
    expect(dispose[1](), "the loop kept running after settling").toBe(settled);
    dispose[0]();
  });

  test("a retarget keeps the velocity it had", () => {
    const frames = frameClock();
    const [target, setTarget] = createSignal(0);
    const [dispose, value] = createRoot((d) => [d, spring(target)] as const);
    setTarget(100);
    flush();
    frames.advance(100);
    const before = value();
    setTarget(-100);
    flush();
    frames.advance(1);
    // Still travelling toward 100 a millisecond after being sent back: the
    // retarget changed where it is pulled, not how fast it was going.
    expect(value()).toBeGreaterThan(before);
    dispose();
    frames.restore();
  });
});

/**
 * Animation frames and `performance.now()` under the test's hand, so a spring
 * can be read at an exact time and compared with the formula.
 */
function frameClock() {
  const realNow = performance.now.bind(performance);
  const realRequest = globalThis.requestAnimationFrame;
  const realCancel = globalThis.cancelAnimationFrame;
  let clock = 1000;
  let queue = new Map<number, FrameRequestCallback>();
  let ids = 0;
  performance.now = () => clock;
  globalThis.requestAnimationFrame = (callback) => {
    queue.set(++ids, callback);
    return ids;
  };
  globalThis.cancelAnimationFrame = (id) => {
    queue.delete(id);
  };
  return {
    get now() {
      return clock;
    },
    get pending() {
      return queue.size;
    },
    /** Move the clock by `ms` and run one frame at the new time. */
    advance(ms: number) {
      clock += ms;
      const due = queue;
      queue = new Map();
      for (const callback of due.values()) callback(clock);
    },
    restore() {
      performance.now = realNow;
      globalThis.requestAnimationFrame = realRequest;
      globalThis.cancelAnimationFrame = realCancel;
    },
  };
}

interface Physics {
  stiffness: number;
  damping: number;
  mass: number;
}

/** The same oscillator integrated by classical Runge-Kutta at 10 kHz. */
function reference(physics: Physics, x0: number, v0: number, seconds: number): [number, number] {
  const { stiffness, damping, mass } = physics;
  const dt = 1e-4;
  const steps = Math.round(seconds / dt);
  let x = x0;
  let v = v0;
  function accel(px: number, pv: number): number {
    return (-stiffness * px - damping * pv) / mass;
  }
  for (let i = 0; i < steps; i++) {
    const k1x = v;
    const k1v = accel(x, v);
    const k2x = v + (dt / 2) * k1v;
    const k2v = accel(x + (dt / 2) * k1x, v + (dt / 2) * k1v);
    const k3x = v + (dt / 2) * k2v;
    const k3v = accel(x + (dt / 2) * k2x, v + (dt / 2) * k2v);
    const k4x = v + dt * k3v;
    const k4v = accel(x + dt * k3x, v + dt * k3v);
    x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    v += (dt / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  }
  return [x, v];
}

const UNDER = { stiffness: 200, damping: 8, mass: 1 };
// A damping ratio of exactly 1: 2 * sqrt(100 * 1).
const CRITICAL = { stiffness: 100, damping: 20, mass: 1 };
const OVER = { stiffness: 50, damping: 40, mass: 2 };

describe("createSpring", () => {
  for (const [name, physics] of [
    ["under", UNDER],
    ["critically", CRITICAL],
    ["over", OVER],
  ] as const) {
    test(`${name} damped, it is the exact solution at any time`, () => {
      const frames = frameClock();
      const [dispose, motion] = createRoot((d) => [d, createSpring(0, physics)] as const);
      motion.to(1, 3);
      for (const ms of [10, 37, 120, 250]) {
        frames.advance(ms);
        const elapsed = (frames.now - 1000) / 1000;
        const [x, v] = reference(physics, -1, 3, elapsed);
        expect(Math.abs(motion.value() - (1 + x))).toBeLessThan(1e-9);
        expect(Math.abs(motion.velocity() - v)).toBeLessThan(1e-9);
      }
      dispose();
      frames.restore();
    });
  }

  test("position and velocity are continuous through a retarget", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring(0, UNDER)] as const);
    motion.to(100);
    frames.advance(80);
    const position = motion.value();
    const velocity = motion.velocity();
    motion.to(-50);
    expect(motion.velocity()).toBeCloseTo(velocity, 9);
    frames.advance(0);
    expect(motion.value()).toBeCloseTo(position, 9);
    // From here it is a fresh spring seeded where the old one was.
    frames.advance(60);
    const [x, v] = reference(UNDER, position + 50, velocity, 0.06);
    expect(Math.abs(motion.value() - (-50 + x))).toBeLessThan(1e-9);
    expect(Math.abs(motion.velocity() - v)).toBeLessThan(1e-9);
    dispose();
    frames.restore();
  });

  test("position and velocity are continuous through a change of physics", () => {
    const frames = frameClock();
    const [physics, setPhysics] = createSignal<Physics>(UNDER);
    const [dispose, motion] = createRoot((d) => [d, createSpring(0, physics)] as const);
    motion.to(100);
    frames.advance(80);
    const position = motion.value();
    const velocity = motion.velocity();
    setPhysics(OVER);
    flush();
    expect(motion.velocity()).toBeCloseTo(velocity, 9);
    frames.advance(50);
    const [x, v] = reference(OVER, position - 100, velocity, 0.05);
    expect(Math.abs(motion.value() - (100 + x))).toBeLessThan(1e-9);
    expect(Math.abs(motion.velocity() - v)).toBeLessThan(1e-9);
    dispose();
    frames.restore();
  });

  test("scaling stiffness, damping and mass together leaves the motion unchanged", () => {
    const frames = frameClock();
    const [dispose, one, ten] = createRoot(
      (d) =>
        [
          d,
          createSpring(0, UNDER),
          createSpring(0, { stiffness: 2000, damping: 80, mass: 10 }),
        ] as const,
    );
    one.to(1);
    ten.to(1);
    for (const ms of [16, 33, 200]) {
      frames.advance(ms);
      expect(Math.abs(one.value() - ten.value())).toBeLessThan(1e-12);
    }
    dispose();
    frames.restore();
  });

  test("a ten-second frame lands exactly on the target and stops", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring([0, 0], UNDER)] as const);
    motion.to([300, -40]);
    frames.advance(10_000);
    expect(motion.value()).toEqual([300, -40]);
    expect(motion.velocity()).toEqual([0, 0]);
    expect(motion.moving()).toBe(false);
    expect(frames.pending).toBe(0);
    dispose();
    frames.restore();
  });

  test("settles once the distance is under precision and the speed under ten times it", () => {
    const frames = frameClock();
    const precision = 0.5;
    const [dispose, motion] = createRoot(
      (d) => [d, createSpring(0, { ...CRITICAL, precision })] as const,
    );
    motion.to(100);
    let before: [number, number] = [-100, 0];
    while (motion.moving()) {
      before = [motion.value() - 100, motion.velocity()];
      frames.advance(16);
    }
    expect(motion.value()).toBe(100);
    expect(motion.velocity()).toBe(0);
    const [x, v] = reference(CRITICAL, -100, 0, (frames.now - 1000) / 1000);
    expect(Math.abs(x)).toBeLessThan(precision);
    expect(Math.abs(v)).toBeLessThan(10 * precision);
    expect(Math.abs(before[0]) >= precision || Math.abs(before[1]) >= 10 * precision).toBe(true);
    dispose();
    frames.restore();
  });

  test("jump holds with no velocity and stops the loop", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    motion.to(100);
    frames.advance(50);
    flush();
    expect(motion.moving()).toBe(true);
    motion.jump(40);
    flush();
    expect(motion.value()).toBe(40);
    expect(motion.velocity()).toBe(0);
    expect(motion.moving()).toBe(false);
    expect(frames.pending).toBe(0);
    dispose();
    frames.restore();
  });

  test("to with a velocity starts at that velocity", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    motion.jump(20);
    motion.to(0, -1500);
    expect(motion.velocity()).toBe(-1500);
    frames.advance(1);
    expect(motion.value()).toBeLessThan(20 - 1);
    dispose();
    frames.restore();
  });

  test("to without a velocity keeps the current one", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    motion.to(0, 800);
    frames.advance(5);
    const velocity = motion.velocity();
    motion.to(10);
    expect(motion.velocity()).toBe(velocity);
    dispose();
    frames.restore();
  });

  test("value tracks, and answers the jump made in the same tick", () => {
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    const seen: number[] = [];
    const stop = createRoot((d) => {
      createRenderEffect(motion.value, (value) => {
        seen.push(value);
      });
      return d;
    });
    motion.jump(12);
    expect(motion.value()).toBe(12);
    flush();
    expect(seen).toEqual([0, 12]);
    stop();
    dispose();
  });

  test("moving turns false when it settles", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    motion.to(1);
    flush();
    expect(motion.moving()).toBe(true);
    frames.advance(5000);
    flush();
    expect(motion.moving()).toBe(false);
    dispose();
    frames.restore();
  });

  test("under reduced motion, to is a jump and a running spring jumps to its target", () => {
    const frames = frameClock();
    const root = document.documentElement;
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    motion.to(100);
    frames.advance(20);
    expect(motion.value()).toBeLessThan(100);
    root.setAttribute("data-motion", "reduced");
    return settleObserver().then(() => {
      flush();
      expect(motion.value()).toBe(100);
      expect(motion.moving()).toBe(false);
      motion.to(-5);
      expect(motion.value()).toBe(-5);
      expect(frames.pending).toBe(0);
      root.removeAttribute("data-motion");
      dispose();
      frames.restore();
    });
  });

  test("respectReducedMotion: false keeps the motion", async () => {
    const frames = frameClock();
    const root = document.documentElement;
    root.setAttribute("data-motion", "reduced");
    await settleObserver();
    const [dispose, motion] = createRoot(
      (d) => [d, createSpring(0, { respectReducedMotion: false })] as const,
    );
    motion.to(100);
    frames.advance(20);
    expect(motion.value()).toBeGreaterThan(0);
    expect(motion.value()).toBeLessThan(100);
    root.removeAttribute("data-motion");
    dispose();
    frames.restore();
  });

  test("disposing its owner stops the loop", () => {
    const frames = frameClock();
    const [dispose, motion] = createRoot((d) => [d, createSpring(0)] as const);
    motion.to(100);
    frames.advance(16);
    dispose();
    expect(frames.pending).toBe(0);
    frames.restore();
  });

  test.if(isDev)("a damping of zero never settles, and is refused in development", () => {
    expect(() => createRoot(() => createSpring(0, { damping: 0 }))).toThrow(/damping/);
    expect(() => springEasing({ damping: 0 })).toThrow(/damping/);
  });
});

function settleObserver(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The points of a `linear()` easing, as [input, output] pairs from 0 to 1. */
function parseLinear(curve: string): [number, number][] {
  const match = /^linear\((.*)\)$/.exec(curve);
  if (match === null) throw new Error(`not a linear() easing: ${curve}`);
  const entries = (match[1] ?? "").split(",").map((entry) => entry.trim().split(/\s+/));
  return entries.map(([output, input], index) => {
    if (output === undefined || !/^-?\d+(\.\d+)?$/.test(output)) {
      throw new Error(`not a number: ${String(output)}`);
    }
    const at =
      input === undefined
        ? index === 0
          ? 0
          : index === entries.length - 1
            ? 1
            : Number.NaN
        : Number(/^(\d+(?:\.\d+)?)%$/.exec(input)?.[1]) / 100;
    if (Number.isNaN(at)) throw new Error(`no position on ${entries[index]?.join(" ")}`);
    return [at, Number(output)];
  });
}

/** When the step response last leaves 0.1% of its end, to the millisecond. */
function settlingTime(physics: Physics): number {
  let last = 0;
  let x = 1;
  let v = 0;
  for (let ms = 1; ms <= 10_000; ms++) {
    [x, v] = reference(physics, x, v, 0.001);
    if (Math.abs(x) > 0.001) last = ms;
  }
  return last;
}

describe("springEasing", () => {
  test("runs from exactly 0 to exactly 1", () => {
    const points = parseLinear(springEasing().easing);
    expect(points[0]).toEqual([0, 0]);
    expect(points.at(-1)).toEqual([1, 1]);
  });

  test("the defaults take about 700ms and do not overshoot", () => {
    const curve = springEasing();
    expect(curve.duration).toBeGreaterThan(650);
    expect(curve.duration).toBeLessThan(760);
    for (const [, output] of parseLinear(curve.easing)) expect(output).toBeLessThanOrEqual(1);
  });

  test("is monotone at a damping ratio of 1 or more", () => {
    for (const physics of [CRITICAL, OVER]) {
      const points = parseLinear(springEasing(physics).easing);
      for (let i = 1; i < points.length; i++) {
        expect(points[i]![1]).toBeGreaterThanOrEqual(points[i - 1]![1]);
      }
    }
  });

  test("an underdamped spring overshoots by exp(-z pi / sqrt(1 - z^2))", () => {
    const ratio = UNDER.damping / (2 * Math.sqrt(UNDER.stiffness * UNDER.mass));
    const expected = Math.exp((-ratio * Math.PI) / Math.sqrt(1 - ratio * ratio));
    const peak = Math.max(...parseLinear(springEasing(UNDER).easing).map(([, output]) => output));
    expect(Math.abs(peak - 1 - expected)).toBeLessThan(0.005);
  });

  test("the duration is the 0.1% settling time", () => {
    for (const physics of [UNDER, CRITICAL, OVER]) {
      const { duration } = springEasing(physics);
      const settles = settlingTime(physics);
      expect(duration).toBeGreaterThanOrEqual(settles);
      expect(duration - settles).toBeLessThanOrEqual(10);
    }
  });

  test("a release velocity sets the first segment's slope", () => {
    const thrown = parseLinear(springEasing(undefined, { velocity: 1500, distance: 150 }).easing);
    const { duration } = springEasing(undefined, { velocity: 1500, distance: 150 });
    const [at, output] = thrown[1]!;
    const slope = output / ((at * duration) / 1000);
    // 1500px/s over 150px is 10 of the distance per second at the start.
    expect(slope).toBeGreaterThan(9);
    expect(slope).toBeLessThan(10.5);
    const still = springEasing();
    const [restAt, restOutput] = parseLinear(still.easing)[1]!;
    expect(restOutput / ((restAt * still.duration) / 1000)).toBeLessThan(slope / 4);
  });

  test("stays a short string", () => {
    for (const physics of [CRITICAL, OVER, undefined]) {
      expect(parseLinear(springEasing(physics).easing).length).toBeLessThan(48);
    }
    // A ratio of 0.28 rings for a second and a half, and every swing costs points.
    expect(parseLinear(springEasing(UNDER).easing).length).toBeLessThan(100);
  });
});
