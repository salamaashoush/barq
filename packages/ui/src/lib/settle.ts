/**
 * The transition that carries something let go back to where it rests, from
 * the speed it was let go at.
 *
 * A drawer or a toast pulled short of leaving used to ease back on a fixed
 * curve, starting from rest whatever the hand had been doing. This is the same
 * spring written as a CSS `linear()` easing, seeded with the release, so a
 * flick that was not enough slows down into place instead of stopping and
 * starting again. Critically damped, about 460ms from rest: Vaul's 500ms
 * settle, as a spring.
 */

import { springEasing } from "@barqjs/primitives/animation";
import { prefersReducedMotion } from "@barqjs/primitives/media";
import type { Accessor } from "@barqjs/core";

const SETTLE = { stiffness: 400, damping: 40 } as const;

export interface Settle {
  /** A CSS `linear()` easing. */
  easing: string;
  /** A CSS duration. */
  duration: string;
}

export type SettleFrom = (velocity: number, distance: number) => Settle | null;

/**
 * `velocity` is toward where it rests, in px/s; `distance` is how far it still
 * has to go, in px. Answers null with nothing to go, and under reduced motion,
 * where the component's own transition (or none) is what applies.
 */
export function settler(): SettleFrom {
  const reduced: Accessor<boolean> = prefersReducedMotion();
  return (velocity, distance) => {
    if (distance <= 0 || reduced()) return null;
    const { easing, duration } = springEasing(SETTLE, { velocity, distance });
    return { easing, duration: `${String(duration)}ms` };
  };
}
