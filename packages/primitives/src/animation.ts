import { type Accessor, createRenderEffect, createSignal, isDev, untrack } from "@barqjs/core";
import { isServer } from "@barqjs/web";
import { prefersReducedMotion } from "./media.ts";
import { raf } from "./raf.ts";
import { type MaybeAccessor, access } from "./utils.ts";

/** A number, or a fixed-length list of them — a colour, a point, a transform. */
export type Animatable = number | readonly number[];

export type Easing = (t: number) => number;

/**
 * The easings worth having by name. Everything else is a cubic Bézier, and
 * {@link cubicBezier} builds those.
 */
export const easing = {
  linear: (t: number): number => t,
  quadIn: (t: number): number => t * t,
  quadOut: (t: number): number => t * (2 - t),
  quadInOut: (t: number): number => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  cubicIn: (t: number): number => t * t * t,
  cubicOut: (t: number): number => --t * t * t + 1,
  cubicInOut: (t: number): number =>
    t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,
  expoOut: (t: number): number => (t === 1 ? 1 : 1 - 2 ** (-10 * t)),
} as const;

/**
 * A CSS-style cubic Bézier easing.
 *
 * Solved by bisection on each call rather than by Newton's method: at 60fps
 * the cost is invisible either way, and bisection cannot diverge on the
 * control points people actually paste in from a design tool.
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Easing {
  function curve(a: number, b: number, t: number): number {
    const inverse = 1 - t;
    return 3 * inverse * inverse * t * a + 3 * inverse * t * t * b + t * t * t;
  }

  return (progress: number): number => {
    if (progress <= 0) return 0;
    if (progress >= 1) return 1;
    let low = 0;
    let high = 1;
    let t = progress;
    for (let i = 0; i < 20; i++) {
      const x = curve(x1, x2, t);
      if (Math.abs(x - progress) < 1e-5) break;
      if (x < progress) low = t;
      else high = t;
      t = (low + high) / 2;
    }
    return curve(y1, y2, t);
  };
}

export interface TweenOptions {
  /** Milliseconds. Defaults to 200. */
  duration?: MaybeAccessor<number>;
  easing?: Easing;
  /**
   * Jump straight to the target when the user has asked for reduced motion.
   * On by default — an interface that ignores that setting is an
   * accessibility defect, not a style choice.
   */
  respectReducedMotion?: boolean;
}

/**
 * `source`, but arriving over time.
 *
 * Retargets mid-flight: a change while a tween is running eases from wherever
 * it currently is to the new value over a fresh duration, rather than
 * finishing the old journey first.
 */
export function tween<T extends Animatable>(
  source: Accessor<T>,
  options?: TweenOptions,
): Accessor<T> {
  const start = untrack(source);
  const [value, setValue] = createSignal<T>(start as Exclude<T, Function>);
  if (isServer) return value;

  const ease = options?.easing ?? easing.cubicOut;
  const reduced = options?.respectReducedMotion === false ? undefined : prefersReducedMotion();

  let from: Animatable = start;
  let to: Animatable = start;
  // Where the tween is, kept beside the signal: a frame's write is not
  // readable back until the next flush, and a retarget may land before it.
  let current: Animatable = start;
  let began = 0;
  let span = 0;

  const loop = raf((timestamp) => {
    const progress = span <= 0 ? 1 : Math.min(1, (timestamp - began) / span);
    const next = mix(from, to, ease(progress));
    current = next;
    setValue(() => next as T);
    if (progress >= 1) loop.stop();
  });

  createRenderEffect(
    () => [source(), reduced?.() === true, access(options?.duration ?? 200)] as const,
    ([target, still, duration]) => {
      if (still) {
        loop.stop();
        from = to = current = target;
        setValue(() => target);
        return;
      }
      from = current;
      to = target;
      span = duration;
      began = performance.now();
      loop.start();
    },
    { defer: true },
  );

  return value;
}

export interface SpringPhysics {
  /** How hard it pulls toward the target, in s^-2 at a mass of 1. @default 170 */
  stiffness?: number;
  /** How fast it loses energy, in s^-1 at a mass of 1. @default 26 */
  damping?: number;
  /** @default 1 */
  mass?: number;
  /**
   * When to call it settled, in the units being animated: the distance under
   * this, the speed under ten times it per second. @default 0.01
   */
  precision?: number;
}

export interface SpringOptions extends SpringPhysics {
  /** Jump straight to the target under reduced motion. @default true */
  respectReducedMotion?: boolean;
}

export interface Spring<T extends Animatable> {
  readonly value: Accessor<T>;
  /** Units per second, read without tracking. */
  velocity(): T;
  readonly moving: Accessor<boolean>;
  /** Hold here with no motion, as under a finger. */
  jump(value: T): void;
  /** Spring toward `target`, from `velocity` (default: the current one). */
  to(target: T, velocity?: T): void;
}

const STIFFNESS = 170;
const DAMPING = 26;
const MASS = 1;
const PRECISION = 0.01;

/** The oscillator's constants, worked out once per set of physics. */
interface Oscillator {
  /** The undamped angular frequency. */
  w0: number;
  /** The damping ratio. */
  ratio: number;
  /** `ratio * w0`, how fast the envelope decays. */
  decay: number;
  /** The damped frequency, or the spread of the two roots when overdamped. */
  wd: number;
}

function oscillator({
  stiffness = STIFFNESS,
  damping = DAMPING,
  mass = MASS,
}: SpringPhysics): Oscillator {
  if (isDev && !(damping > 0)) {
    throw new RangeError(
      `[barq] A spring with a damping of ${String(damping)} never settles. Give it a damping above 0.`,
    );
  }
  const w0 = Math.sqrt(stiffness / mass);
  const ratio = damping / (2 * Math.sqrt(stiffness * mass));
  return { w0, ratio, decay: ratio * w0, wd: w0 * Math.sqrt(Math.abs(1 - ratio * ratio)) };
}

// What `solve` answers, kept here rather than in a fresh pair per call: a
// spring is evaluated once per component per frame.
let solvedX = 0;
let solvedV = 0;

/**
 * Where a spring seeded with displacement `x0` and velocity `v0` is after `t`
 * seconds, and how fast it is going: the closed-form solution, so any `t`
 * costs one evaluation and a long frame lands exactly where it should.
 */
function solve({ w0, ratio, decay, wd }: Oscillator, x0: number, v0: number, t: number): void {
  // Within a millionth of critical the underdamped form divides by a damped
  // frequency near zero, and the critical one is exact to well under that.
  if (Math.abs(ratio - 1) < 1e-6) {
    const envelope = Math.exp(-w0 * t);
    const b = v0 + w0 * x0;
    solvedX = (x0 + b * t) * envelope;
    solvedV = (v0 - w0 * b * t) * envelope;
  } else if (ratio < 1) {
    const envelope = Math.exp(-decay * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    solvedX = envelope * (x0 * cos + ((v0 + decay * x0) / wd) * sin);
    solvedV = envelope * (v0 * cos - ((decay * v0 + w0 * w0 * x0) / wd) * sin);
  } else {
    // Two decaying exponentials, a slow root and a fast one. Kept apart rather
    // than written with cosh and sinh, which overflow on a long frame.
    const fastShare = (v0 + (decay - wd) * x0) / (-2 * wd);
    const slow = (x0 - fastShare) * Math.exp((wd - decay) * t);
    const fast = fastShare * Math.exp(-(decay + wd) * t);
    solvedX = slow + fast;
    solvedV = (wd - decay) * slow - (decay + wd) * fast;
  }
}

function components(value: Animatable): number[] {
  return typeof value === "number" ? [value] : [...value];
}

/**
 * A spring you drive: hold it under a finger with `jump`, let it go with `to`
 * and the speed the finger had, and read where it is from `value`.
 *
 * Physical units, solved in closed form: stiffness, damping and mass mean what
 * they mean in motion, react-spring and SwiftUI, velocity is in the animated
 * units per second, and a retarget or a change of physics carries the current
 * position and velocity through. The frame loop stops once it settles.
 *
 * ```ts
 * const x = createSpring(0, { stiffness: 300, damping: 30, precision: 0.5 });
 * x.jump(offset);           // while dragging
 * x.to(page * width, -vx);  // on release, from the finger's speed
 * ```
 */
export function createSpring(
  initial: number,
  options?: MaybeAccessor<SpringOptions>,
): Spring<number>;
export function createSpring<T extends readonly number[]>(
  initial: T,
  options?: MaybeAccessor<SpringOptions>,
): Spring<T>;
export function createSpring<T extends Animatable>(
  initial: T,
  options?: MaybeAccessor<SpringOptions>,
): Spring<T> {
  const [read, write] = createSignal<T>(initial as Exclude<T, Function>, { ownedWrite: true });
  const [trackMoving, setMoving] = createSignal(false, { ownedWrite: true });
  const list = typeof initial !== "number";
  // What `value` answers. A pointer handler that calls `jump` and then reads
  // `value` in the same tick would otherwise see the value before the flush.
  let current = initial;
  function value(): T {
    read();
    return current;
  }
  function settle(next: T): void {
    current = next;
    write(() => next as Exclude<T, Function>);
  }
  let active = false;
  function moving(): boolean {
    trackMoving();
    return active;
  }

  if (isServer) {
    return {
      value,
      velocity: () => (list ? (components(initial).fill(0) as unknown as T) : (0 as T)),
      moving,
      jump: settle,
      to: settle,
    };
  }

  function physics(): SpringOptions {
    return access(options) ?? {};
  }
  let target = components(initial);
  let position = target.slice();
  let velocity = target.map(() => 0);
  let seedX = velocity;
  let seedV = velocity;
  let began = 0;
  let o: Oscillator;
  let precision: number;
  function adopt(next: SpringOptions): void {
    o = oscillator(next);
    precision = next.precision ?? PRECISION;
  }
  adopt(untrack(physics));
  const reduced =
    untrack(physics).respectReducedMotion === false ? undefined : prefersReducedMotion();

  function shaped(values: number[]): T {
    return (list ? values.slice() : values[0]) as T;
  }

  /** Fills `position` and `velocity` for time `at`; answers whether that is at rest. */
  function evaluate(at: number): boolean {
    const t = Math.max(0, at - began) / 1000;
    let rest = true;
    for (let i = 0; i < target.length; i++) {
      solve(o, seedX[i] as number, seedV[i] as number, t);
      position[i] = (target[i] as number) + solvedX;
      velocity[i] = solvedV;
      if (Math.abs(solvedX) >= precision || Math.abs(solvedV) >= 10 * precision) rest = false;
    }
    return rest;
  }

  /** Start a fresh solution from wherever the spring is at `at`. */
  function reseed(at: number): void {
    seedX = position.map((x, i) => x - (target[i] as number));
    seedV = velocity.slice();
    began = at;
  }

  function hold(next: number[]): void {
    if (active) {
      active = false;
      loop.stop();
      setMoving(false);
    }
    target = next;
    position = next.slice();
    velocity = next.map(() => 0);
    settle(shaped(position));
  }

  const loop = raf((timestamp) => {
    if (evaluate(timestamp)) hold(target);
    else settle(shaped(position));
  });

  function to(goal: T, from?: T): void {
    if (untrack(() => reduced?.()) === true) {
      hold(components(goal));
      return;
    }
    const at = performance.now();
    if (active) evaluate(at);
    target = components(goal);
    if (from !== undefined) velocity = components(from);
    reseed(at);
    if (active) return;
    active = true;
    setMoving(true);
    loop.start();
  }

  if (typeof options === "function") {
    createRenderEffect(
      physics,
      (next) => {
        const at = performance.now();
        if (active) evaluate(at);
        adopt(next);
        if (active) reseed(at);
      },
      { defer: true },
    );
  }

  if (reduced !== undefined) {
    createRenderEffect(
      reduced,
      (still) => {
        if (still && active) hold(target);
      },
      { defer: true },
    );
  }

  return {
    value,
    velocity() {
      if (active) evaluate(performance.now());
      return shaped(velocity);
    },
    moving,
    jump: (next) => hold(components(next)),
    to,
  };
}

/**
 * `source`, followed by a spring: {@link createSpring} retargeted to every new
 * value, so a change mid-flight keeps the speed it had.
 */
export function spring<T extends Animatable>(
  source: Accessor<T>,
  options?: SpringOptions,
): Accessor<T> {
  const motion = createSpring(untrack(source) as T & readonly number[], options) as Spring<T>;
  if (isServer) return motion.value;
  createRenderEffect(source, (target) => motion.to(target), { defer: true });
  return motion.value;
}

/** How a pointer let go: its speed toward the target, and the distance left, px/s and px. */
export interface SpringRelease {
  velocity: number;
  distance: number;
}

export interface SpringEasing {
  /** A CSS `linear()` easing. */
  easing: string;
  /** Milliseconds. */
  duration: number;
}

const SAMPLE_MS = 10;
const SETTLED = 0.001;
const COLLINEAR = 0.0005;

/**
 * A spring as a CSS easing: the step response written as `linear()`, and how
 * long it takes in milliseconds, for a transition or a WAAPI animation.
 *
 * ```ts
 * const { easing, duration } = springEasing({ stiffness: 300, damping: 30 });
 * element.style.transition = `transform ${duration}ms ${easing}`;
 * ```
 *
 * `release` continues a flick rather than starting from rest: the speed the
 * pointer had toward the target and the distance still to go, in the same
 * units (px/s and px). The curve is sampled every 10ms until it stays within
 * 0.1% of the end, which is its duration.
 *
 * A pure function: it cannot see reduced motion change after its string is
 * written into a style. Write the transition under a condition that the
 * preference stops, as ui's `reducedMotion` and `reducedMotionRoot` do.
 */
export function springEasing(physics?: SpringPhysics, release?: SpringRelease): SpringEasing {
  const o = oscillator(physics ?? {});
  // The curve is progress from 0 to 1, which is a displacement from 1 to 0:
  // a speed toward the target is a negative velocity of the displacement.
  const v0 =
    release === undefined || release.distance === 0 ? 0 : -release.velocity / release.distance;
  const samples: number[] = [];
  let last = 0;
  for (let i = 0; ; i++) {
    const t = (i * SAMPLE_MS) / 1000;
    solve(o, 1, v0, t);
    samples.push(1 - solvedX);
    if (Math.abs(solvedX) > SETTLED) last = i;
    // Damping only ever takes energy out, so the displacement can never again
    // exceed what the energy left now would carry it to.
    if (Math.hypot(solvedX, solvedV / o.w0) < SETTLED) break;
  }
  const end = last + 1;
  samples.length = end + 1;
  samples[end] = 1;

  // A point whose neighbours already draw it within a twentieth of a percent is
  // left out: the string is parsed on every style recalc that reads it.
  const entries = ["0"];
  let from = 0;
  for (let i = 1; i < end; i++) {
    for (let j = from + 1; j <= i; j++) {
      const line =
        (samples[from] as number) +
        (((samples[i + 1] as number) - (samples[from] as number)) * (j - from)) / (i + 1 - from);
      if (Math.abs((samples[j] as number) - line) > COLLINEAR) {
        entries.push(`${+(samples[i] as number).toFixed(4)} ${+((i / end) * 100).toFixed(2)}%`);
        from = i;
        break;
      }
    }
  }
  entries.push("1");
  return { easing: `linear(${entries.join(", ")})`, duration: end * SAMPLE_MS };
}

function mix(from: Animatable, to: Animatable, t: number): Animatable {
  if (typeof from === "number") return from + ((to as number) - from) * t;
  const goal = to as readonly number[];
  const out = new Array<number>(from.length);
  for (let i = 0; i < from.length; i++) {
    out[i] = (from[i] as number) + ((goal[i] as number) - (from[i] as number)) * t;
  }
  return out;
}
