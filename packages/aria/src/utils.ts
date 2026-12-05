/**
 * The prop plumbing every hook in this package shares.
 *
 * Two things here are not what the same-named helper in `@barqjs/core` does,
 * and the difference is the point:
 *
 * - {@link mergeProps} CHAINS event handlers and COMBINES `class`, where the
 *   core's overrides. Two hooks both need `onKeyDown` on one element, and the
 *   last one to be merged is not more correct than the first.
 * - {@link id} hands back an accessor rather than a string, because
 *   {@link mergeIds} can repoint it: when two components label the same
 *   element, one id has to win and everything already pointing at the loser
 *   has to follow.
 */

import {
  asRecord,
  type Accessor,
  type Child,
  type Incoming,
  createContext,
  createUniqueId,
  getContext,
  getOwner,
  install,
  onCleanup,
  createSignal,
  untrack,
} from "@barqjs/core";
import { mergeRefs, type RefTarget } from "@barqjs/primitives/refs";
import { access, type MaybeAccessor } from "@barqjs/primitives/utils";

export type { MaybeAccessor };
export { access };

/** What a hook writes onto an element: static values, accessors, handlers. */
export type DOMProps = Record<string, unknown>;

export interface ProviderProps<T> {
  value: T;
  children?: Child;
}

/**
 * A callback option that may have arrived wrapped in a Cell.
 *
 * Inside a component every prop is a Cell, callbacks included, so
 * `getTextValue={(item) => item.name}` reaches the callee as a function that
 * RETURNS the callback. The two are told apart by arity: an option like this
 * always takes at least one argument, and a Cell takes none — the same rule
 * `access` uses, and sound here for the same reason.
 */
export function callback<A extends unknown[], R>(
  value: MaybeAccessor<((...args: A) => R) | undefined> | undefined,
): ((...args: A) => R) | undefined {
  if (typeof value !== "function") return undefined;
  if (value.length === 0) return (value as () => ((...args: A) => R) | undefined)();
  return value as (...args: A) => R;
}

/** One function calling each of `fns` in order with the same arguments. */
export function chain<Args extends unknown[]>(
  ...fns: (((...args: Args) => void) | undefined | null)[]
): (...args: Args) => void {
  return (...args: Args): void => {
    for (const fn of fns) fn?.(...args);
  };
}

const HANDLER = /^on[A-Z]/;

function isHandlerKey(key: string): boolean {
  return HANDLER.test(key);
}

/**
 * Both token lists, each token once: a caller's description id reaches a
 * control through its own props and through the field around it, and a
 * reader that met it twice would announce the description twice.
 */
function joinTokens(a: unknown, b: unknown): string | undefined {
  const tokens = new Set<string>();
  for (const value of [a, b]) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    for (const token of String(value).split(/\s+/)) {
      if (token !== "") tokens.add(token);
    }
  }
  return tokens.size === 0 ? undefined : [...tokens].join(" ");
}

function combineTokens(a: unknown, b: unknown): unknown {
  function empty(value: unknown): boolean {
    return value === undefined || value === null || value === "";
  }
  if (empty(a)) return b;
  if (empty(b)) return a;
  if (typeof a === "function" || typeof b === "function") {
    return (): string | undefined => joinTokens(access(a), access(b));
  }
  return joinTokens(a, b);
}

/**
 * Later sources win, except where losing would drop behaviour:
 *
 * - `on*` handlers are chained, in source order.
 * - `class` and `className` are concatenated.
 * - `aria-describedby` is concatenated. Descriptions ACCUMULATE: a field's
 *   help text, its error, and a tooltip on top of both are three descriptions
 *   of one control, and the last hook to be merged is not the only one that
 *   had something to say. A label does not work that way, so
 *   `aria-labelledby` still overrides.
 * - `id`s are merged, so both labels keep pointing at one element.
 * - `ref`s are merged, so both consumers get the node.
 * - a later `undefined` does not override an earlier value.
 *
 * Values may be accessors; nothing here calls one, so the result stays as lazy
 * as its sources.
 */
export function mergeProps(...sources: (DOMProps | null | undefined)[]): Record<string, unknown> {
  const result: Record<string, unknown> = { ...sources[0] };

  for (let i = 1; i < sources.length; i++) {
    const source = sources[i];
    if (source === null || source === undefined) continue;

    for (const key in source) {
      const a = result[key];
      const b = source[key];

      if (typeof a === "function" && typeof b === "function" && isHandlerKey(key)) {
        result[key] = chain(a as (...args: unknown[]) => void, b as (...args: unknown[]) => void);
      } else if (key === "class" || key === "className" || key === "aria-describedby") {
        result[key] = combineTokens(a, b);
      } else if (key === "id" && a !== undefined && b !== undefined) {
        result[key] = mergeIds(a as MaybeAccessor<string>, b as MaybeAccessor<string>);
      } else if (key === "ref" && a !== undefined && b !== undefined) {
        result[key] = mergeRefs(a as RefTarget<never>, b as RefTarget<never>);
      } else {
        result[key] = b !== undefined ? b : a;
      }
    }
  }

  return result;
}

interface IdGroupMember {
  set: (next: string) => void;
}

// ---------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------

/**
 * Every accessor handed out for a given id value, so {@link mergeIds} can
 * repoint them all at once.
 *
 * A plain `Map` keyed by string leaks nothing that matters here: the entry is
 * removed when the last holder's scope disposes, and a component that never
 * disposes was going to hold its id anyway.
 */
const idGroups = new Map<string, IdGroupMember[]>();

/**
 * A stable, SSR-safe identifier.
 *
 * The value is `createUniqueId`'s: the declaration's position among the scopes
 * of its render, so the server and the client produce the same string for the
 * same element and hydration matches.
 *
 * ```tsx
 * const labelId = id();
 * <span id={labelId}>Name</span>
 * <input aria-labelledby={labelId} />
 * ```
 */
export function id(given?: MaybeAccessor<string | undefined>): Accessor<string> {
  const generated = createUniqueId();

  // `mergeIds` repoints this from a component body, and a second merge in the
  // same body asks where the first one left it. The value therefore lives
  // beside the signal, which only tells an attribute already bound to look
  // again.
  let now = generated;
  const [track, publish] = createSignal(generated, { ownedWrite: true });
  function current(): string {
    track();
    return now;
  }
  const entry = {
    set: (next: string): void => {
      now = next;
      publish(next);
    },
  };

  const group = idGroups.get(generated);
  if (group === undefined) idGroups.set(generated, [entry]);
  else group.push(entry);

  if (getOwner() !== null) {
    onCleanup(() => {
      const members = idGroups.get(now);
      if (members === undefined) return;
      const index = members.indexOf(entry);
      if (index !== -1) members.splice(index, 1);
      if (members.length === 0) idGroups.delete(now);
    });
  }

  if (given === undefined) return current;
  return () => access(given) ?? current();
}

function isEmptyId(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

/**
 * One id for two components that both wrote one onto the same element.
 *
 * Whichever of the two was handed out by {@link id} loses its own value and
 * follows the other, so an `aria-labelledby` written before the merge still
 * resolves. When neither is ours, the later one wins, as `mergeProps` would.
 */
export function mergeIds(
  a: MaybeAccessor<string>,
  b: MaybeAccessor<string>,
): MaybeAccessor<string> {
  const left = access(a);
  const right = access(b);
  if (left === right) return a;

  // A side that names no id has nothing to merge: repointing a generated id
  // at it would leave the element with no id and every reference to it
  // dangling. Whichever side has one keeps it, and an empty one that later
  // gains a value still wins, as `mergeProps` lets a later value win.
  if (isEmptyId(left) || isEmptyId(right)) {
    return () => {
      const later = access(b);
      return isEmptyId(later) ? access(a) : later;
    };
  }

  const leftGroup = idGroups.get(left);
  if (leftGroup !== undefined) {
    for (const entry of leftGroup) entry.set(right);
    idGroups.delete(left);
    const rightGroup = idGroups.get(right);
    if (rightGroup === undefined) idGroups.set(right, leftGroup);
    else rightGroup.push(...leftGroup);
    return b;
  }

  const rightGroup = idGroups.get(right);
  if (rightGroup !== undefined) {
    for (const entry of rightGroup) entry.set(left);
    idGroups.delete(right);
    idGroups.set(left, rightGroup);
    return a;
  }

  return b;
}

export interface LabelPropsInput {
  "aria-label"?: MaybeAccessor<string | undefined>;
  "aria-labelledby"?: MaybeAccessor<string | undefined>;
  defaultLabel?: MaybeAccessor<string | undefined>;
}

/**
 * `aria-labelledby`/`aria-label` for a widget whose label lives elsewhere.
 *
 * Returns nothing when neither is given, so a caller can spread the result
 * unconditionally without writing an empty `aria-labelledby`.
 */
export function labelProps(props: LabelPropsInput): DOMProps {
  return {
    "aria-label": () => access(props["aria-label"]) ?? access(props.defaultLabel),
    "aria-labelledby": () => access(props["aria-labelledby"]),
  };
}

// ---------------------------------------------------------------------------
// filterDOMProps
// ---------------------------------------------------------------------------

const LABELLING = new Set(["aria-label", "aria-labelledby", "aria-describedby", "aria-details"]);

const LINK = new Set(["href", "hrefLang", "target", "rel", "download", "ping", "referrerPolicy"]);

/**
 * The global attributes a component forwards.
 *
 * `tabIndex` and `title` are as global as `dir` is, and both are load-bearing
 * rather than decorative: an overlay with nothing focusable inside needs
 * `tabIndex={-1}` on itself or a focus scope has nowhere to put focus, and
 * Escape — whose handler is on the overlay — then never reaches it.
 */
const GLOBAL_ATTRS = new Set([
  "dir",
  "lang",
  "hidden",
  "inert",
  "translate",
  "tabIndex",
  "title",
  "draggable",
]);

const GLOBAL_EVENTS = new Set([
  // The focus four. A collection here moves REAL DOM focus through its items
  // rather than a virtual highlight, so `onFocus` on an item is how a caller
  // hears about keyboard browsing — and without these it was filtered out,
  // leaving the pointer as the only observable way through a menu.
  "onFocus",
  "onBlur",
  "onFocusIn",
  "onFocusOut",
  "onClick",
  "onAuxClick",
  "onContextMenu",
  "onDblClick",
  "onDoubleClick",
  "onMouseDown",
  "onMouseEnter",
  "onMouseLeave",
  "onMouseMove",
  "onMouseOut",
  "onMouseOver",
  "onMouseUp",
  "onDragStart",
  "onTouchCancel",
  "onTouchEnd",
  "onTouchMove",
  "onTouchStart",
  "onPointerDown",
  "onPointerMove",
  "onPointerUp",
  "onPointerCancel",
  "onPointerEnter",
  "onPointerLeave",
  "onPointerOver",
  "onPointerOut",
  "onGotPointerCapture",
  "onLostPointerCapture",
  "onScroll",
  "onWheel",
  "onAnimationStart",
  "onAnimationEnd",
  "onAnimationIteration",
  "onTransitionCancel",
  "onTransitionEnd",
  "onTransitionRun",
  "onTransitionStart",
]);

const DATA_ATTR = /^data-/;

export interface FilterDOMPropsOptions {
  /** Include `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`. */
  labelable?: boolean;
  /** Include the `<a>` attributes. */
  isLink?: boolean;
  /** Include `dir`, `lang`, `hidden`, `inert`, `translate`, `tabIndex`, `title`, `draggable`. */
  global?: boolean;
  /** Include the global DOM events. Defaults to `global`. */
  events?: boolean;
  /** Any other names to keep. */
  propNames?: ReadonlySet<string>;
  /**
   * Keep `id`. @default true
   *
   * `false` for the OUTER element of a control that wraps a hidden input in a
   * label — a checkbox, a switch, a radio, a colour swatch. `id` belongs on
   * the input, which is the labelable element: an `id` on both writes it
   * twice, `document.getElementById` answers with the label because it comes
   * first, and `<label for>` pointing at a `<label>` does nothing at all.
   * Measured on the site's checkbox page as clicking the text toggling
   * nothing.
   */
  id?: boolean;
}

/**
 * The subset of a component's props that belongs on a DOM element.
 *
 * A widget's own options (`isDisabled`, `onSelectionChange`) must not reach
 * the element: React tolerates unknown props by dropping them, but barq writes
 * every unrecognised key as an attribute, so an unfiltered spread puts
 * `isdisabled="true"` in the document.
 */
export function filterDOMProps(props: object, options: FilterDOMPropsOptions = {}): DOMProps {
  const { labelable, isLink, global, events = global, propNames, id: keepId = true } = options;
  const filtered: DOMProps = {};
  const source = props as DOMProps;

  for (const key in source) {
    if (!Object.hasOwn(source, key)) continue;
    const keep =
      (key === "id" && keepId) ||
      (labelable === true && LABELLING.has(key)) ||
      (isLink === true && LINK.has(key)) ||
      (global === true && GLOBAL_ATTRS.has(key)) ||
      (events === true &&
        (GLOBAL_EVENTS.has(key) ||
          (key.endsWith("Capture") && GLOBAL_EVENTS.has(key.slice(0, -7))))) ||
      propNames?.has(key) === true ||
      DATA_ATTR.test(key);
    if (keep) filtered[key] = source[key];
  }

  return filtered;
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

export function clamp(
  value: number,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * `value` rounded to the number of decimals `step` implies.
 *
 * Without it, `0.1 + 0.2` reaches an `aria-valuenow` as `0.30000000000000004`
 * and a screen reader reads all seventeen digits.
 */
export function roundToStepPrecision(value: number, step: number): number {
  let precision = 0;
  const text = step.toString();
  const exponent = text.toLowerCase().indexOf("e-");
  if (exponent > 0) {
    precision = Math.abs(Math.floor(Math.log10(Math.abs(step)))) + exponent;
  } else {
    const point = text.indexOf(".");
    if (point >= 0) precision = text.length - point;
  }

  if (precision <= 0) return value;
  const scale = 10 ** precision;
  return Math.round(value * scale) / scale;
}

/** The nearest value reachable from `min` in whole `step`s, inside the range. */
export function snapValueToStep(
  value: number,
  min: number | undefined,
  max: number | undefined,
  step: number,
): number {
  const low = Number(min);
  const high = Number(max);
  const remainder = (value - (Number.isNaN(low) ? 0 : low)) % step;
  let snapped = roundToStepPrecision(
    Math.abs(remainder) * 2 >= step
      ? value + Math.sign(remainder) * (step - Math.abs(remainder))
      : value - remainder,
    step,
  );

  if (!Number.isNaN(low)) {
    if (snapped < low) {
      snapped = low;
    } else if (!Number.isNaN(high) && snapped > high) {
      snapped = low + Math.floor(roundToStepPrecision((high - low) / step, step)) * step;
    }
  } else if (!Number.isNaN(high) && snapped > high) {
    snapped = Math.floor(roundToStepPrecision(high / step, step)) * step;
  }

  return roundToStepPrecision(snapped, step);
}

export function toFixedNumber(value: number, digits: number, base = 10): number {
  const scale = base ** digits;
  return Math.round(value * scale) / scale;
}

// ---------------------------------------------------------------------------
// Controlled and uncontrolled state
// ---------------------------------------------------------------------------

/** The two halves of a piece of state a component may or may not own. */
export type Controllable<T> = [Accessor<T>, (next: T | ((previous: T) => T)) => void];

interface PendingValue<T> {
  value: T;
}

/**
 * State the caller may control, and owns when it does.
 *
 * `value` present means controlled: reads go to the prop and the setter only
 * reports. `value` absent means uncontrolled: the setter writes the signal
 * behind this and reports as well. One component supports both without its
 * body knowing which it got.
 *
 * ```ts
 * const [isOpen, setOpen] = controllable(props.isOpen, () => props.defaultOpen?.() ?? false, props.onOpenChange?.());
 * ```
 */
export function controllable<T>(
  value: MaybeAccessor<T | undefined> | undefined,
  defaultValue: MaybeAccessor<T>,
  onChange?: (value: T) => void,
): Controllable<T> {
  function isControlled(): boolean {
    return access(value) !== undefined;
  }
  const [internal, setInternal] = createSignal<T>(
    (access(value) ?? access(defaultValue)) as Exclude<T, Function>,
  );

  // What the LAST setter call produced, kept only long enough for a second
  // call in the same event to compose from it. A controlled parent has not
  // re-run by then, so the prop still reads as the value before the first call.
  let pending: PendingValue<T> | null = null;
  let scheduled = false;

  function read(): T {
    const controlled = access(value);
    return controlled !== undefined ? (controlled as T) : internal();
  }

  function currentUntracked(): T {
    if (pending !== null) return pending.value;
    return untrack(read);
  }

  function set(next: T | ((previous: T) => T)): void {
    const previous = currentUntracked();
    const resolved = typeof next === "function" ? (next as (previous: T) => T)(previous) : next;
    if (Object.is(previous, resolved)) return;

    pending = { value: resolved };
    if (!scheduled) {
      scheduled = true;
      queueMicrotask(() => {
        scheduled = false;
        pending = null;
      });
    }

    // Written even when controlled, so a component that later drops the prop
    // continues from where the caller left it rather than from its default.
    if (!isControlled()) setInternal(() => resolved);
    onChange?.(resolved);
  }

  return [read, set];
}

// ---------------------------------------------------------------------------
// Component props, as hook options
// ---------------------------------------------------------------------------

/**
 * What a hook in this package accepts: every value option may be an accessor,
 * and every handler is a plain function.
 */
export type Options<P> = {
  [K in keyof P]?: K extends `on${string}` ? P[K] : MaybeAccessor<P[K]>;
};

/**
 * A component's props, as hook options.
 *
 * Inside a barq component EVERY prop is a Cell, handlers included: the caller
 * wrote `onPress={handler}` and the compiler wrapped it, so `props.onPress` is
 * `() => handler` rather than the handler. Passing that straight to a hook
 * would bind a function that returns the handler and calls nothing.
 *
 * A value Cell is already a valid accessor and passes through untouched. A
 * handler key — `on` followed by a capital — is wrapped in one stable function
 * that reads the current Cell and invokes what it yields, so a handler prop
 * that changes is followed without the hook re-running.
 *
 * ```tsx
 * export function Button(props: Incoming<ButtonProps>) {
 *   const { buttonProps } = button(fromProps(props), domRef);
 *   return <button {...buttonProps}>{props.children}</button>;
 * }
 * ```
 *
 * Calling a hook directly, outside a component, needs none of this: write the
 * options object by hand and pass handlers as themselves.
 */
export function fromProps<P extends object>(props: Incoming<P>): Options<P> {
  const wrappers = new Map<string, (...args: unknown[]) => void>();

  return new Proxy(props, {
    get(target, key: string | symbol): unknown {
      const value = Reflect.get(target, key);
      if (typeof key !== "string" || value === undefined || !HANDLER.test(key)) return value;

      let wrapper = wrappers.get(key);
      if (wrapper === undefined) {
        wrapper = (...args: unknown[]): void => {
          const carrier = Reflect.get(target, key) as (() => unknown) | undefined;
          const handler = typeof carrier === "function" ? carrier() : carrier;
          if (typeof handler === "function") (handler as (...a: unknown[]) => void)(...args);
        };
        wrappers.set(key, wrapper);
      }
      return wrapper;
    },
  }) as Options<P>;
}

// ---------------------------------------------------------------------------
// What the surroundings contribute to a control
// ---------------------------------------------------------------------------

export interface TriggerSlot {
  /** Props for the control's own element. */
  props: DOMProps;
  /**
   * The control's element, for whatever anchors to or measures it.
   *
   * Method syntax, so the parameter is checked BIVARIANTLY. A ref created for
   * an `HTMLButtonElement` is what a menu trigger has, and a property-shaped
   * `(element: Element | null) => void` refuses it under
   * `strictFunctionTypes` — every caller then wrote the same cast, which is a
   * claim nobody was checking. The element handed here is the control's own,
   * so the narrower ref is the right one and the widening was the fiction.
   *
   * `this: void` because it is passed as a VALUE — `mergeRefs(domRef.set,
   * slot.ref)` — and a method referenced unbound is what `unbound-method`
   * exists to catch. Declaring that it uses no `this` is the difference between
   * silencing that and answering it.
   */
  ref?(this: void, element: Element | null): void;
}

const TriggerSlotContext = createContext<TriggerSlot | null>(null);

/**
 * Contribute props to the control rendered inside this component.
 *
 * A tooltip trigger has to write `aria-describedby` and its focus handlers on
 * the control ITSELF. Focus does not bubble, so a wrapper never hears it, and
 * a description on a wrapper describes the wrapper. The alternative — reaching
 * into the child element and setting attributes on it — fights every part of
 * the rendering model, so the trigger OFFERS and the control TAKES.
 *
 * Nesting accumulates rather than replaces: a button inside a menu trigger
 * inside a tooltip trigger gets both, the inner one's handlers chained after
 * the outer one's.
 */
export function provideTriggerSlot(slot: TriggerSlot): void {
  const owner = getOwner();
  if (owner === null) return;
  const outer = getContext(TriggerSlotContext) ?? null;
  const merged: TriggerSlot =
    outer === null
      ? slot
      : {
          props: mergeProps(outer.props, slot.props),
          ref:
            outer.ref === undefined || slot.ref === undefined
              ? (slot.ref ?? outer.ref)
              : (element: Element | null): void => {
                  outer.ref?.(element);
                  slot.ref?.(element);
                },
        };
  install(owner, TriggerSlotContext, () => merged);
}

/** What the surroundings want on this control, if anything. */
export function triggerSlot(): TriggerSlot {
  return getContext(TriggerSlotContext) ?? { props: {} };
}

/**
 * End the reach of every trigger slot above, for what the calling component
 * builds. A slot is meant for the control that opens an overlay, and the
 * overlay's own content is written under the same trigger: without this a
 * close button inside a popover takes the trigger's `onPress` and its
 * `aria-expanded`, and pressing it opens what it was meant to close.
 */
export function clearTriggerSlot(): void {
  const owner = getOwner();
  if (owner === null) return;
  install(owner, TriggerSlotContext, () => null);
}

// ---------------------------------------------------------------------------
// The caller's element in a part's place
// ---------------------------------------------------------------------------

/** What a part hands the element a caller draws in its place. */
export interface PartRender {
  /** The part's slot, class and state, and whatever the caller wrote on the part. */
  props: DOMProps;
  /** For the same element, so a `ref` written on the part still reaches it. */
  ref: (element: Element | null) => void;
}

/**
 * A part's `render`: another element in the place of the one it draws.
 *
 * shadcn's `asChild` clones its child; nothing is cloned here, so the caller
 * builds the element from the props and the ref it is handed, as a trigger's
 * `render` does.
 *
 * A part with state hands it as the second argument, every field an accessor:
 * the element is built once, so a value read at that moment would never change.
 *
 * ```tsx
 * <BreadcrumbLink render={(link) => <RouterLink {...link.props} ref={link.ref} to="/" />} />
 *
 * <QuestionnaireProgress
 *   render={(part, state) => (
 *     <div {...part.props} ref={part.ref}>{() => `${state.current()} / ${state.total()}`}</div>
 *   )}
 * />
 * ```
 */
export type RenderPart<State = void> = (part: PartRender, state: State) => Child;

interface MaybeRefProps {
  ref?: RefTarget<Element | null>;
}

export function partRender(props: DOMProps): PartRender {
  const { ref, ...rest } = props as DOMProps & MaybeRefProps;
  return { props: asRecord(rest), ref: mergeRefs<Element | null>(ref) };
}

/**
 * What every headless component in this package accepts on top of its own
 * props: how it looks, and how a test finds it.
 */
/**
 * The events every component forwards, typed.
 *
 * `filterDOMProps(options, { global: true })` passes `GLOBAL_EVENTS` through to
 * the element, and until these were declared the type said otherwise: a caller
 * with a pointer handler to add had nowhere to put it, and spreading a props
 * OBJECT instead is worse than nothing, because `fromProps` unwraps a component
 * prop by CALLING it. A plain handler spread that way runs once, immediately,
 * with no event.
 */
export interface GlobalEvents {
  onFocus?: (event: FocusEvent) => void;
  onBlur?: (event: FocusEvent) => void;
  onFocusIn?: (event: FocusEvent) => void;
  onFocusOut?: (event: FocusEvent) => void;
  onClick?: (event: MouseEvent) => void;
  onAuxClick?: (event: MouseEvent) => void;
  onContextMenu?: (event: MouseEvent) => void;
  onDblClick?: (event: MouseEvent) => void;
  onDoubleClick?: (event: MouseEvent) => void;
  onMouseDown?: (event: MouseEvent) => void;
  onMouseEnter?: (event: MouseEvent) => void;
  onMouseLeave?: (event: MouseEvent) => void;
  onMouseMove?: (event: MouseEvent) => void;
  onMouseOut?: (event: MouseEvent) => void;
  onMouseOver?: (event: MouseEvent) => void;
  onMouseUp?: (event: MouseEvent) => void;
  onTouchCancel?: (event: TouchEvent) => void;
  onTouchEnd?: (event: TouchEvent) => void;
  onTouchMove?: (event: TouchEvent) => void;
  onTouchStart?: (event: TouchEvent) => void;
  onPointerDown?: (event: PointerEvent) => void;
  onPointerMove?: (event: PointerEvent) => void;
  onPointerUp?: (event: PointerEvent) => void;
  onPointerCancel?: (event: PointerEvent) => void;
  onPointerEnter?: (event: PointerEvent) => void;
  onPointerLeave?: (event: PointerEvent) => void;
  onPointerOver?: (event: PointerEvent) => void;
  onPointerOut?: (event: PointerEvent) => void;
  onGotPointerCapture?: (event: PointerEvent) => void;
  onLostPointerCapture?: (event: PointerEvent) => void;
  onScroll?: (event: Event) => void;
  onWheel?: (event: WheelEvent) => void;
  onAnimationStart?: (event: AnimationEvent) => void;
  onAnimationEnd?: (event: AnimationEvent) => void;
  onAnimationIteration?: (event: AnimationEvent) => void;
  onTransitionCancel?: (event: TransitionEvent) => void;
  onTransitionEnd?: (event: TransitionEvent) => void;
  onTransitionRun?: (event: TransitionEvent) => void;
  onTransitionStart?: (event: TransitionEvent) => void;
}

export interface StyleProps extends GlobalEvents {
  class?: string;
  className?: string;
  style?: Record<string, string | number | undefined>;
  id?: string;
  /**
   * The global attributes, which every component forwards.
   *
   * Declared here rather than on each component because the runtime already
   * treats them uniformly — `filterDOMProps(options, { global: true })` — and a
   * type that refused what the component then wrote to the element was the
   * inconsistency this removes.
   */
  dir?: "ltr" | "rtl" | "auto";
  lang?: string;
  hidden?: boolean;
  inert?: boolean;
  translate?: "yes" | "no";
  tabIndex?: number;
  title?: string;
  /** Whether the browser's own drag starts from it: an item reordered by dragging. */
  draggable?: boolean;
  /** Anything `data-*`, which is how a design system marks the elements it styles. */
  readonly [attribute: `data-${string}`]: unknown;
}

export interface StyleAccessors {
  class?: () => string | undefined;
  className?: () => string | undefined;
  style?: () => Record<string, string | number | undefined> | undefined;
}

/**
 * The presentation props, passed through untouched.
 *
 * `class` and `className` are both accepted because both are written in the
 * wild; barq maps them to the same attribute.
 */
export function styleProps(props: StyleAccessors): DOMProps {
  const out: DOMProps = {};
  // A key is only present when the caller GAVE it. Returning `style: () => …`
  // unconditionally made this the last word on `style` in every merge that
  // ends with it — `mergeProps` keeps the later value, and an accessor that
  // yields `undefined` is still a value — so a popover with no `style` prop
  // lost the `position: absolute` and the coordinates `overlayPosition` had
  // just computed, and rendered in the document flow.
  if (props.class !== undefined || props.className !== undefined) {
    out.class = () => props.class?.() ?? props.className?.();
  }
  if (props.style !== undefined) out.style = () => props.style?.();
  return out;
}
