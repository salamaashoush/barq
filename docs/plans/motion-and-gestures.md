# Motion and gestures: one spring, one pan

Step 5 of `deskmate-findings-triage.md`. Decisions 3 and 4 are taken: `spring()`
moves to physical units so one solver serves a signal, a finger and a CSS
easing, and gestures become an aria `pan` interaction beside `press` and
`longPress`, with the drawer and the toast rebuilt on it and embla kept in the
carousel. This note settles what the triage left open (units, solver, settle
rule, the recogniser's rules) and lists every caller that moves. No code here.

## What exists

- `primitives/src/animation.ts`: `tween` and `spring`. The spring is per frame
  and dimensionless: `stiffness` 0.15 and `damping` 0.8 applied once per
  16.667 ms step, up to four catch-up steps a frame, velocity private, no way
  to hold it or seed a velocity. Converted to continuous terms its default is
  a stiffness of about 611 s^-2 and a damping of about 13.4 s^-1 at unit mass:
  a damping ratio of 0.27, which overshoots by 42%.
- `spring()` has no caller in barq, kadena-rs or moonproof outside its own
  three tests (`animation.test.ts`) and the server probe (`server-probe.ts`).
  The primitives README shows it in one line.
- `prefersReducedMotion()` in `primitives/src/media.ts` is the media query
  alone. `tween`, `spring` and arc's `CountUp` read it. Step 4 of the triage
  adds the app's override (`data-motion="reduced"` on the root), and this plan
  consumes it rather than defining a second one.
- aria `interactions`: `press` (stops propagation of `pointerdown` by default,
  listens for `pointercancel` on the document), `longPress` (dispatches a
  synthetic `pointercancel` at its threshold so other interactions on the
  element abandon), and `move` (deltas from pointer and arrow keys, starts on
  `pointerdown` with `preventDefault`, no slop, no velocity, no capture, no
  click suppression).
- Two partial recognisers, each with its own pointer plumbing on `window`:
  `drawerDrag` in `aria/src/drawer.ts` (no slop, last-sample speed plus
  whole-gesture speed in px/ms, Vaul's thresholds and snap points) and
  `toastSwipe` in `aria/src/toast.ts` (1 px slop, axis lock on the first
  move, whole-gesture speed in px/ms, resistance, reverse to cancel). Both
  avoid `setPointerCapture` on purpose: capturing at `pointerdown` retargets
  the click to the container and every control inside stops working.
- `ui/src/ui/drawer.tsx`, `toast.tsx` and `sonner.tsx` wire those two to the
  DOM. `aria/src/sheet.tsx` swipes with native scrolling and scroll snapping
  and shares nothing with either, by design. `ui/src/ui/carousel.tsx` drags
  through embla.
- Other hand-rolled pointer drags exist (arc's `Lightbox` swipe in
  `gallery.tsx`, `aria/src/splitter.ts`, the scroller thumb, the result-tree
  sash, `focus-picker`, `image-field`). Only the Lightbox swipe is a pan; the
  rest are `move`-shaped and stay out of this step.
- deskmate carries the behaviour this replaces: `shell/src/motion/spring.ts`
  (physical units, 240 Hz semi-implicit Euler substeps, `jump` and `to`),
  `shell/src/motion/springs.ts` (a `linear()` sampler from the same equation)
  and `shell/src/gesture.ts` (tap, long press and a horizontal pan from one
  source, 10 px slop, capture on recognition, click swallowed after a pan,
  velocity over the last 90 ms). Five design directions carry copies.

## Prior art, briefly

Read from source where cloned (motion, react-spring and use-gesture, in the
session scratchpad), from documentation for the platform APIs.

- motion.dev (`motion-dom/src/animation/generators/spring.ts`): stiffness,
  damping and mass in physical units, defaults 100, 10, 1. Solved in closed
  form for the under, critically and over damped cases, so a value at any time
  costs the same and needs no substeps. Retargeting inherits velocity. Also
  accepts `duration` and `bounce` and converts them, SwiftUI's way. A spring
  becomes a WAAPI `linear()` easing sampled every 10 ms
  (`waapi/utils/linear.ts`). Its pan (`PanSession.ts`) starts after 3 px and
  takes velocity from the points in the last 100 ms.
- react-spring: `tension`, `friction`, `mass` (default 170, 26, 1), integrated
  numerically in 1 ms steps every frame, with `frequency` and `damping`
  (ratio) as an alternative spelling.
- @use-gesture: drag with `threshold`, `axis` and direction lock, `filterTaps`
  (3 px), pointer capture at `pointerdown` (on by default), a click after a
  drag prevented, velocity in px/ms from recent deltas, swipe detection by
  velocity, distance and duration, and arrow keys emitting a 10 px drag.
- SwiftUI: `Spring(mass:stiffness:damping:)` beside `Spring(duration:bounce:)`
  and `response`/`dampingRatio`; animations retarget keeping velocity;
  `DragGesture.Value` carries a velocity and a predicted end. UIKit's spring
  animation takes an initial velocity normalised by the distance, which is
  what `springEasing` needs below.
- Android: `SpringForce` (stiffness and damping ratio, mass fixed at 1) and
  Compose's `Animatable` (`snapTo`, `animateTo(target, spec, initialVelocity)`)
  are the closest shape to `createSpring`; both solve the spring in closed
  form. `VelocityTracker` fits recent samples rather than differencing the
  last two, and touch slop comes from `ViewConfiguration` (8 dp).

The common ground is physical units with mass, closed-form solving in the
libraries that run on constrained devices, velocity carried through retargets,
a few pixels of slop before a drag, and velocity from a short window of
samples rather than the last pair.

## The spring

### Model and units

One damped harmonic oscillator per animated number: acceleration is
`(-stiffness * x - damping * v) / mass`, where `x` is the distance from the
target and `v` the velocity. At the default mass of 1, stiffness is in s^-2
and damping in s^-1; velocity is in the animated units per second (px/s for a
position). These are the units of motion.dev, react-spring's tension and
friction, SwiftUI's mass form and deskmate's shell, so a value copied from any
of them means the same thing here. A list value (a point, a colour) is one
oscillator per component with the same coefficients.

### Solver

Closed form, in the three regimes, as motion.dev and Android do. Write
`w0 = sqrt(stiffness / mass)` and the damping ratio
`z = damping / (2 * sqrt(stiffness * mass))`. A spring seeded at time 0 with
displacement `x0` and velocity `v0` then has an exact position and velocity at
any later time. It is a decaying sinusoid for `z < 1`,
`(x0 + (v0 + w0 x0) t) e^(-w0 t)` near `z = 1` (within 1e-6), and two decaying
exponentials for `z > 1`.

Why this rather than deskmate's fixed 240 Hz substeps, which also work:

- The Pi is the target. Four to sixteen substeps a frame per value is small,
  but a closed form is one evaluation whatever the frame rate.
- A background tab hands back an enormous frame delta. Today's integrator caps
  its catch-up steps and so runs slow after it; a closed form answers the
  exact position for any delta, and is past settling if that much time went.
- `springEasing` samples the same function the live spring evaluates, with no
  rounding difference between a 60 Hz loop and a sampler.
- Tests can compare against the formula to 1e-9 instead of a tolerance chosen
  to fit an integrator.

Retargeting reads the current position and velocity from the formula, then
re-seeds from them, so motion stays continuous through any number of `to`
calls and any change of physics mid-flight. A damping of 0 never settles; it
is rejected in development builds (core's `isDev`) rather than looping
forever.

### Settle rule

Settled when the distance is under `precision` and the speed is under ten
times `precision` per second, for every component. The value then snaps to
the target, the velocity to 0, and the frame loop stops, so an idle spring
costs nothing (as today). `precision` keeps its name and its default, 0.01 in
the animated units; a pager in pixels passes 0.5, as deskmate's does.

### API

In `@barqjs/primitives/animation`, exported from the barrel.

```ts
interface SpringPhysics {
  stiffness?: number; // default 170
  damping?: number;   // default 26
  mass?: number;      // default 1
  precision?: number; // default 0.01
}

interface SpringOptions extends SpringPhysics {
  respectReducedMotion?: boolean; // default true
}

interface Spring<T extends Animatable> {
  readonly value: Accessor<T>;
  /** Units per second, read without tracking. */
  velocity(): T;
  readonly moving: Accessor<boolean>;
  /** Hold here with no motion, as under a finger. */
  jump(value: T): void;
  /** Spring toward `target`, from `velocity` (default: the current one). */
  to(target: T, velocity?: T): void;
}

function createSpring<T extends Animatable>(
  initial: T,
  options?: MaybeAccessor<SpringOptions>,
): Spring<T>;

function spring<T extends Animatable>(source: Accessor<T>, options?: SpringOptions): Accessor<T>;

function springEasing(
  physics?: SpringPhysics,
  release?: { velocity: number; distance: number },
): { easing: string; duration: number };
```

- `value` follows the pattern `drawerDrag.offset` already uses: a read tracks
  the signal but answers from the spring's own copy, because a pointer handler
  that calls `jump` and then reads `value` in the same tick would otherwise see
  the value before the flush.
- `options` may be an accessor, so physics can follow a setting (deskmate's
  pager reads its spring from the active theme). A change re-seeds as a
  retarget does.
- `spring()` becomes `createSpring(untrack(source), options)` plus the render
  effect that calls `to(source())`, so a signal-following spring keeps its
  velocity across retargets, which today's does only by accident of its
  integrator.
- `springEasing` samples the step response from 0 to 1 every 10 ms until it
  stays within 0.1% of 1, drops points collinear within 0.0005 so the string
  stays short, and returns the CSS `linear()` easing and the duration in
  milliseconds. `duration` matches `tween`'s option and `drawerBackground`'s,
  both milliseconds under that name, rather than the triage's `durationMs`.
  `release` seeds the curve with a release velocity normalised by the
  distance still to travel (UIKit's rule), so a CSS transition can continue a
  flick instead of restarting from rest. At the defaults the curve takes
  about 700 ms and does not overshoot.
- The defaults are react-spring's 170 and 26 at mass 1: a damping ratio of
  0.997, no visible overshoot. Today's per-frame defaults convert to a ratio
  of 0.27; no caller depends on that, and the three tests that pass their own
  per-frame values get physical ones (decision 2).
- On the server, `createSpring` returns a spring whose `value` is the initial
  value and whose methods only write it; `springEasing` is pure and works
  anywhere.

### Reduced motion

`createSpring.to` and `spring()` jump straight to the target while
`prefersReducedMotion()` reads true, and a spring mid-flight when the
preference turns on jumps to its target, as `spring()` does today.
`springEasing` stays a pure function: it cannot observe a preference that
changes after the string is written into a stylesheet. CSS motion obeys ui's
`reducedMotion` condition, which step 4 extends to the root attribute, and
the README says so beside the function.

## Reduced motion source

One source for CSS and script, owned by step 4 and consumed here:

- The media query `(prefers-reduced-motion: reduce)`, or `data-motion="reduced"`
  on the document's root element, set by the app from its own setting (a kiosk
  has no OS switch to flip).
- `prefersReducedMotion()` reads either, reactively: one shared
  `MutationObserver` per document on that attribute beside the shared media
  query source `media.ts` already keeps.
- ui's `reducedMotion` condition matches either, so CSS and JavaScript cannot
  disagree.
- The attribute can only reduce. An app cannot force motion back on against
  the operating system's request (decision 7).
- A shadow-root island reads its host document's root; a preview iframe reads
  its own.

If step 4 has not landed when phase 1 starts, phase 1 carries it (1 day).

## pan

### What it recognises

One pointer moving past a slop, along an allowed axis, from press to release.
Before the slop it is nothing: a tap stays a native click and a press, and a
long press stays a long press. Once recognised it owns the pointer until the
pointer is released or cancelled, and reports where the pointer is and, on
release, how fast it was going.

### API

In `aria/src/interactions/pan.ts`, exported from `@barqjs/aria/interactions`
and by name from the aria index (the index re-exports by name, not `export *`).

```ts
interface PanOptions {
  /** Which way a pan may go. "both" keeps every direction. @default "both" */
  axis?: MaybeAccessor<"x" | "y" | "both" | undefined>;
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

interface PanEvent {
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

interface PanEndEvent extends PanEvent {
  /** CSS px per second at release; 0 if the pointer had stopped. */
  velocityX: number;
  velocityY: number;
}

function pan(options: PanOptions): { panProps: DOMProps; isPanning: Accessor<boolean> };
```

`event` is there for one reason: ui's `Drawer` keeps Vaul's
`onDrag(event: PointerEvent, progress)` and `onRelease(event, open)`.

### Slop and axis

- The slop is a distance (`hypot(dx, dy)`), per pointer type: 3 px for a mouse
  (motion's), 6 for a pen, 10 for touch (UIKit's hysteresis, Android's 8 dp
  rounded up for a finger on a 150 dpi panel).
- With `axis: "x"`, a pointer that crosses the slop mostly horizontally is a
  pan; mostly vertically, it is left to the browser for the rest of the
  gesture, as deskmate's `scroll` mode is. `"y"` the other way.
- With `"both"`, any direction is a pan; `lockAxis` then keeps the dominant
  axis at recognition and zeroes the other offset, which is the toast's rule.
- Offsets count from where the pointer went down, not from where the slop was
  crossed, so the point of content under the finger stays under it; the
  content catches up by the slop on the first frame of the pan (decision 5).

### Pointer capture and the click

- Nothing happens at `pointerdown` beyond recording it: no capture, no
  `preventDefault`, no propagation stopped. A tap is untouched.
- At recognition, `setPointerCapture` on the pan's element. Window listeners
  alone (what drawer and toast do today) lose moves while the pointer crosses
  an iframe, which the playground's preview is, and leave every element the
  pointer crosses firing hover changes.
- At recognition, a synthetic `pointercancel` carrying the real `pointerId` is
  dispatched at the pressed element, so a `press` underneath ends without
  firing and a pending `longPress` clears its timer. This is the contract
  `longPress` already uses in the other direction. The pan ignores its own
  dispatch.
- At release after a pan, a capture-phase `click` listener on the window
  swallows the click that follows, then disarms on the next `pointerdown` or
  at the end of the task, whichever is first. The comments in `drawer.tsx`
  and `toast.ts` against capture are about capturing at `pointerdown`; capture
  from recognition plus this listener keeps every control working on a tap.
- A native `dragstart` inside the element (an image, a link) is prevented while
  a pointer is pending or panning, since the browser would otherwise start
  HTML drag and drop and cancel the pointer.
- Text selection is suspended from recognition to the end, with the helper
  `move` already uses.

### touch-action and scrolling

A pan cannot recognise on touch if the browser has already claimed the
gesture. `pan` marks its element with `data-pan="x" | "y" | "both"` and
installs, once per document, the same kind of stylesheet `press` installs: an
anonymous layer prepended to `<head>` with `touch-action: pan-y pinch-zoom`
for `x`, `pan-x pinch-zoom` for `y`, `none` for `both`, and a compound
selector that beats press's `pan-x pan-y pinch-zoom` on an element that is
both. Being the lowest layer, a component's own `touch-action` (the drawer's
and both toasts' `none`) still wins.

A scroller inside a pan surface keeps native scrolling: touch-action is
resolved up to the nearest scroll container, so the pan's value never reaches
inside it. A touch that scrolls such a list sends `pointercancel`, and the pan
abandons. That is today's drawer behaviour on touch and stays so; `canDragFrom`
still decides for a mouse.

### Velocity

- Samples are kept for the last 100 ms, using `getCoalescedEvents()` where the
  browser offers it, so a 60 Hz `pointermove` on the Pi still yields every
  digitiser sample.
- Release velocity is the least-squares slope over those samples, per axis, in
  px/s. Fewer than two samples, or a newest sample older than 50 ms at
  release, gives 0: a hand that rested before letting go threw nothing. This
  is the measure the drawer's comment asks for, without the drawer computing
  it.

### Cancellation

`onPanCancel` and no `onPanEnd` on any of: a trusted `pointercancel` (the
browser took the gesture), `lostpointercapture` without a `pointerup`, Escape
during a pan, `isDisabled` turning true, the owner disposing (through
`tryCleanup`), or the document becoming hidden. A second pointer is ignored,
not turned into a pinch, as deskmate's shell does. Before recognition, any of
these simply forgets the pointer.

### Keyboard

`pan` has no keyboard path (decision 6). A pan's keyboard equivalent is a
discrete outcome, not a synthetic drag: the drawer's handle press cycles snap
points and Escape closes it, a toast has its close button and Escape, a pager
moves a page on the arrow keys. WCAG 2.5.7 asks that whatever a drag does is
reachable by a single pointer without dragging; the drawer and toast tests
assert their alternatives exist. A continuous value under keyboard and pointer
is `move`'s job and stays there.

### Reduced motion

A pan follows the pointer whatever the preference: direct manipulation is not
the motion the preference is about. What happens after release (a spring, a
settle transition, an exit) is where the preference applies, through the
spring or the CSS condition.

### Composition with press, longPress and move

- On one element, `mergeProps(pressProps, panProps)` or with
  `longPressHandlers`: press and long press run from `pointerdown`; whichever
  of the slop and the long-press threshold comes first wins. A pan cancels the
  press and the long press as above; a long press cancels the pending pan
  through the `pointercancel` it already dispatches. Tap, long press and pan
  then come from one pointer stream, which is what deskmate's pager needs.
- On an ancestor of pressable content (a drawer full of buttons, a pager of
  tiles), `press` stops `pointerdown` from bubbling. `pan` therefore listens
  with `onPointerDownCapture`, which barq's JSX supports, so a pan can begin on
  a button. Today a drag that starts on a ui `Button` inside the drawer does
  not move it; Vaul's does, and so will this one (decision 8).
- `move` claims its pointer at `pointerdown` (a slider thumb must move at once).
  A shared internal claims registry (`interactions/claims.ts`, keyed by
  `pointerId`) records that claim, and a pan never recognises a claimed
  pointer, so a slider inside a pager moves the slider.
- Nested pans (a horizontal pager inside a vertical drawer) register in
  capture order, outermost first. The registry evaluates pending pans
  innermost first at each move, so the innermost pan whose axis matches wins
  and the others forget the pointer.
- `move` itself keeps its behaviour. Giving it a slop would break sliders.

## Drawer and toast on pan

The decision logic stays in aria and keeps its documented rules; the pointer
plumbing, slop, axis lock and velocity move to `pan`.

- `drawerDrag` keeps thresholds, snap points, damping past the open edge,
  `landing`, `cycle` and the overall-speed measure (Vaul's). Its `start`,
  `move` and `end` take pan events; `end` uses the pan's release velocity
  where it used the last sample. The `now` option stays for the overall
  measure in tests.
- `ui/src/ui/drawer.tsx` replaces `onPointerDown` and its three window
  listeners with `panProps`: axis from the direction, `shouldStart` carrying
  today's checks (not a control, handle-only, dismissible or snapping,
  `canDragFrom`), `onPanCancel` doing what `onCancel` does. The slop is new:
  the first 10 px of a touch no longer move the drawer until they are a pan.
- `toastSwipe` keeps directions, resistance, reverse to cancel and the
  whole-gesture speed (Sonner's rule, and Base UI's distance-only rule through
  `velocity: Infinity` in `toast.tsx`). It returns `swipeProps` from a `pan`
  with `axis: "both"` and `lockAxis: true`; `track` and `release` go, since
  the pan owns the pointer and its cleanup. The slop rises from 1 px to the
  pan's defaults.
- `toast.tsx` and `sonner.tsx` spread `swipeProps` where they call
  `swipe.track`, and drop the `swipe.release()` they call on unmount.
- Velocity options change unit with the rest of barq (decision 4): the
  drawer's `velocity` default 0.4 px/ms becomes 400 px/s and its internal
  throw 2 px/ms becomes 2000; the toast's 0.11 becomes 110.
- Phase 4 (decision 9): a drawer let go short of closing, and a toast let go
  short of dismissing, settle back with `springEasing` seeded by the release
  velocity instead of the fixed 300 ms ease-out and 400 ms `ease`, so a flick
  that was not enough eases back from the speed it had. Exit keyframes stay.

## What stays as it is

- The carousel keeps embla (decision 4). A pan inside a carousel slide competes
  with embla's own listeners; that is the trigger for revisiting it.
- `sheet.tsx` keeps native scrolling; its momentum and rubber band run off the
  main thread and are better than a script's.
- `move` keeps its immediate start and keyboard deltas.
- The Lightbox swipe in arc's `gallery.tsx` is a pan written by hand; moving it
  is a quarter day after phase 2 and not part of this step (decision 10).
- `raf` is unchanged here; step 3 makes a rate-limited loop sleep, which
  springs do not use.

## Every caller that moves

barq:

- `primitives/src/animation.ts`: the spring rewritten on the closed-form
  solver; `createSpring` and `springEasing` added.
- `primitives/src/index.ts`: export `createSpring`, `springEasing`, `Spring`,
  `SpringPhysics`.
- `primitives/src/animation.test.ts`: the three `spring` tests pass physical
  options (for example `{ stiffness: 300, damping: 20 }` for their per-frame
  pairs); what they assert (arrival, list values, settling to the target)
  does not change.
- `primitives/src/server-probe.ts`: `spring(points)` keeps working; probes for
  `createSpring` and `springEasing` added.
- `primitives/README.md`: the Motion section (units, `createSpring`,
  `springEasing`, what reduced motion does to each).
- `primitives/src/media.ts` and its readers (`animation.ts`,
  `arc/src/components/count-up.tsx`, the server probe) through step 4's
  attribute; no change at the call sites.
- `aria/src/interactions/pan.ts` and `claims.ts` (new), `interactions.ts`,
  `index.ts`, `README.md` (the interactions list).
- `aria/src/interactions/move.ts`: claims its pointer at `pointerdown`.
- `aria/src/interactions/long-press.ts`: its synthetic `pointercancel` carries
  the pointer's id, so a pan keyed by id hears it.
- `aria/src/interactions/press.ts`: confirm a synthetic `pointercancel` with a
  matching id ends a press without firing it; a test pins it.
- `aria/src/drawer.ts`, `aria/src/drawer.test.ts` (59 tests),
  `aria/src/toast.ts`, `aria/src/toast.test.ts` (57 tests): the models take
  pan events. Tests keep their assertions on thresholds, snap points,
  resistance, reverse to cancel and axis lock, and change how they drive the
  model. The ones that pin the 1 px toast slop or a px/ms velocity change
  what they assert, under decision 4 and the new slop.
- `ui/src/ui/drawer.tsx`, `toast.tsx`, `sonner.tsx` and their tests
  (`drawer.test.tsx` 64, `toast.test.tsx` 35, `sonner.test.tsx` 87), driven by
  pointer events through `pan`.
- `ui/registry/drawer.json`, `toast.json`, `sonner.json`: regenerated with
  `bun run registry`, never edited.
- `ui/PORTING.md`: `drawerDrag` and `toastSwipe` now sit on `pan`.
- Changesets for `@barqjs/primitives` (spring units, new exports),
  `@barqjs/aria` (`pan`, `drawerDrag` and `toastSwipe` signatures, velocity
  units) and `@barqjs/ui` (drawer and toast slop).

kadena-rs and moonproof: no call to `spring`, `tween`, `move`, `longPress`,
`drawerDrag` or `toastSwipe`, and no `Drawer`. They call `toast()` (kadena-rs
`playground/src/pact/domain.tsx` and `packages/wallet-ui/src/wallet-view.tsx`)
and render arc's toaster through `ArcProvider`. Nothing to change; a toast now
needs 3 px of mouse travel or 10 px of finger before it follows.

deskmate (read only from here): `shell/src/motion/spring.ts`, `springs.ts`,
`gesture.ts`, `structure/shell/Pager.tsx` and the copies in five design
directions are what this replaces; the pager becomes `createSpring` plus `pan`
with `press` and `longPress` on one element. That move is deskmate's, after a
release.

## Tests

- Solver: closed form against an RK4 reference at 10 kHz for under, critical
  and over damping, position and velocity within 1e-9; continuity of position
  and velocity across a retarget and across a change of physics; scaling mass
  and stiffness together leaves the motion unchanged; a 10 s frame delta
  settles exactly; damping 0 throws in development.
- `createSpring`: `jump` holds with zero velocity and stops the loop; `to`
  with a velocity starts at that velocity; `to` without one keeps the current
  velocity; `moving` turns false on settling; reduced motion turns `to` into
  a jump and turns a running spring into one; disposal stops the loop.
- `spring()`: the three existing tests in physical units, plus retarget
  keeping velocity.
- `springEasing`: starts at 0 and ends at exactly 1, and is monotone at a
  damping ratio of 1 or more. For an underdamped spring the peak overshoot
  equals `exp(-z pi / sqrt(1 - z^2))`. `duration` equals the 0.1% settling
  time, and a release velocity sets the first segment's slope. The string
  parses as a `linear()` value and stays under a set number of points.
- `pan` in happy-dom with dispatched pointer events, recognition: slop per
  pointer type, axis `x` handing a vertical start to the browser, `lockAxis`,
  offsets from `pointerdown`, `setPointerCapture` only at recognition.
- `pan`, after recognition: the click swallowed after a pan and not after a
  tap, velocity from an injected clock and zero after a rest, cancellation by
  each path, a second pointer ignored, `dragstart` prevented, the touch-action
  stylesheet installed once, nothing on the server.
- `pan` with others: a press underneath ends without firing, a long press
  first cancels the pan, a claimed `move` pointer never pans, and nested pans
  pick the innermost matching axis.
- Drawer and toast: their existing assertions, re-driven; the keyboard and
  single-pointer alternatives asserted.
- In a browser: one ferridriver spec in `arc-gallery/visual/` drags a drawer
  and swipes a toast with touch emulation (CDP touch input), and pans a
  gallery pager example built from `createSpring` and `pan`, which step 8's
  navigation indicator will reuse.

## Phases and cost

Working days for one person, with tests. Estimates carry an error of about a
fifth.

1. The spring: solver, `createSpring`, `spring()` on it, `springEasing`,
   README, changeset. 2 days, plus 1 if step 4's reduced-motion source has not
   landed.
2. `pan` and the claims registry, `move` and `longPress` adjusted, the
   happy-dom suite. 2.5 days.
3. Drawer and toast on `pan`: both aria models, the three ui components, the
   re-driven tests, the registry, changesets. 1.5 days.
4. Settle with the release velocity in the drawer and both toasts, and the
   gallery pager example with its ferridriver spec. 1 day.

Total 7 days, 8 with the reduced-motion source. The triage said 5. The
difference is the claims registry and capture-phase start (needed for a pan
over buttons and sliders, which the triage did not cost), re-driving the gesture
tests among the 302 drawer and toast tests, and phase 4.

## Decisions

1. Solver. Recommend the closed form over deskmate's 240 Hz substeps: exact
   for any frame delta, one evaluation a frame on the Pi, and the same function
   for `springEasing` and the live spring.
2. Default physics. Recommend stiffness 170, damping 26, mass 1 (a damping
   ratio of 1, no overshoot, about 700 ms) over carrying today's feel, which
   converts to 611 and 13.4 with 42% overshoot and has no caller depending on
   it.
3. `springEasing`'s duration field. Recommend `duration` in milliseconds,
   matching `tween` and `drawerBackground`, over the triage's `durationMs`.
4. Velocity units. Recommend px/s everywhere, `drawerDrag` and `toastSwipe`
   options included (400, 110 and the internal 2000), so a pan's release
   velocity and a spring's initial velocity are one number; px/ms kept at the
   aria boundary is the alternative.
5. Offsets. Recommend measuring from `pointerdown`, so content stays under the
   finger and jumps by the slop once, over measuring from recognition, which
   avoids the jump but leaves the content lagging the finger by the slop for
   the whole pan.
6. Keyboard. Recommend no keyboard path in `pan`, with each consumer mapping
   keys to its discrete outcome, over arrow keys emitting synthetic pans
   (use-gesture's way), which produce throws nobody made.
7. Reduced motion override. Recommend that the attribute can only reduce
   motion, never force it on against the operating system.
8. Drags that start on a button inside a drawer. Recommend allowing them, as
   Vaul and deskmate do, through the capture-phase start; a tap on the button
   still works.
9. Phase 4. Recommend doing it: settling with the release velocity is what one
   solver for script and CSS was chosen for. Without it the drawer and toasts
   keep their fixed settle curves.
10. Lightbox swipe. Recommend moving it onto `pan` as a follow-up after phase
    2 (a quarter day), not inside this step.
11. Perceptual options (`duration` and `bounce`, SwiftUI's and motion's).
    Recommend not adding them now; physical units are the decision, and a
    converter can come when an app asks for one.
