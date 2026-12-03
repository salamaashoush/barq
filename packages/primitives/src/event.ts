import {
  type Accessor,
  createRenderEffect,
  createRoot,
  createSignal,
  getOwner,
  runWithOwner,
} from "@barqjs/core";
import { isServer, listen } from "@barqjs/web";
import { type Clear, type MaybeAccessor, access, noop } from "./utils.ts";

/**
 * The event map a target publishes, so `type` autocompletes and the handler's
 * argument is the concrete event rather than `Event`.
 */
export type EventMapOf<T> = T extends Window
  ? WindowEventMap
  : T extends Document
    ? DocumentEventMap
    : T extends HTMLVideoElement | HTMLAudioElement
      ? HTMLMediaElementEventMap
      : T extends MediaQueryList
        ? MediaQueryListEventMap
        : T extends AbortSignal
          ? AbortSignalEventMap
          : T extends XMLHttpRequest
            ? XMLHttpRequestEventMap
            : T extends WebSocket
              ? WebSocketEventMap
              : T extends SVGElement
                ? SVGElementEventMap
                : T extends Element
                  ? // Not `ElementEventMap`, which holds two fullscreen events and
                    // nothing else. Every element in a browser is HTML or SVG, and
                    // both of those maps are supersets of it.
                    HTMLElementEventMap
                  : Record<string, Event>;

export type EventTypeOf<T> = keyof EventMapOf<T> & string;

export type EventOf<T, K extends EventTypeOf<T>> = EventMapOf<T>[K] extends Event
  ? EventMapOf<T>[K]
  : Event;

export interface CurrentTarget<T> {
  currentTarget: T;
}

/** A handler whose `currentTarget` is the element the listener was bound to. */
export type EventHandler<T, K extends EventTypeOf<T>> = (
  event: EventOf<T, K> & CurrentTarget<T>,
) => void;

type Options = boolean | AddEventListenerOptions;

function bindOne(
  target: EventTarget,
  type: string,
  handler: EventListener,
  options: Options | undefined,
): void {
  // Through `@barqjs/web`'s `listen`, not `addEventListener` directly: a throw out
  // of a handler has to reach the enclosing `Errored` boundary the same way a
  // compiled `onClick` does, and the listener has to be removed with this
  // owner. The handler itself runs with no owner, so it may write signals.
  listen(target, type, handler, options);
}

function bindAll(
  target: EventTarget,
  types: string | readonly string[],
  handler: EventListener,
  options: Options | undefined,
): void {
  if (typeof types === "string") {
    bindOne(target, types, handler, options);
    return;
  }
  for (const type of types) bindOne(target, type, handler, options);
}

function isAccessor(value: unknown): boolean {
  return typeof value === "function";
}

/**
 * Listen to an event, with the listener removed when the owning scope disposes
 * or when the returned function is called.
 *
 * Any of the target, the type and the options may be an accessor: the listener
 * is then rebound whenever one of them changes, which is what makes a `ref`
 * that fills in after mount work without a manual effect.
 *
 * ```ts
 * on(window, "resize", () => …);
 * on(el, ["mousedown", "touchstart"], () => …, { passive: true });
 * on(target, "click", () => …); // target is an accessor; rebinds on change
 * ```
 */
export function on<T extends EventTarget, K extends EventTypeOf<T>>(
  target: MaybeAccessor<T | null | undefined>,
  type: MaybeAccessor<K | readonly K[]>,
  handler: EventHandler<T, K>,
  options?: MaybeAccessor<Options>,
): Clear {
  if (isServer) return noop;
  return createRoot((dispose) => {
    if (isAccessor(target) || isAccessor(type) || isAccessor(options)) {
      // `listen` removes its listener with the owner in scope, and an effect's
      // apply has none: each binding gets a scope of its own under this one,
      // released when the binding is replaced.
      const owner = getOwner();
      createRenderEffect(
        () => [access(target), access(type), access(options)] as const,
        ([element, types, bound]) => {
          if (element === null || element === undefined) return undefined;
          return runWithOwner(owner, () =>
            createRoot((release) => {
              bindAll(element, types, handler as EventListener, bound);
              return release;
            }),
          );
        },
      );
    } else if (target !== null && target !== undefined) {
      bindAll(
        target as T,
        type as string | readonly string[],
        handler as EventListener,
        options as Options | undefined,
      );
    }
    return dispose;
  });
}

/**
 * The most recent event of `type`, as a signal.
 *
 * ```ts
 * const click = eventSignal(window, "click");
 * createEffect(click, (event) => console.log(event?.clientX));
 * ```
 */
export function eventSignal<T extends EventTarget, K extends EventTypeOf<T>>(
  target: MaybeAccessor<T | null | undefined>,
  type: MaybeAccessor<K>,
  options?: MaybeAccessor<Options>,
): Accessor<EventOf<T, K> | undefined> {
  const [last, setLast] = createSignal<EventOf<T, K> | undefined>(undefined, { equals: false });
  on<T, K>(target, type, (event) => setLast(() => event), options);
  return last;
}

/** Every handler a target needs, bound in one call and removed together. */
export function onMap<T extends EventTarget>(
  target: MaybeAccessor<T | null | undefined>,
  handlers: { [K in EventTypeOf<T>]?: EventHandler<T, K> },
  options?: MaybeAccessor<Options>,
): Clear {
  return createRoot((dispose) => {
    for (const type of Object.keys(handlers) as EventTypeOf<T>[]) {
      const handler = handlers[type];
      if (handler !== undefined) on<T, EventTypeOf<T>>(target, type, handler, options);
    }
    return dispose;
  });
}

/**
 * Listen until the first event, then unbind.
 *
 * `{ once: true }` does the same for a static target; this also covers the
 * reactive form, where the option would rearm on every rebind.
 */
export function once<T extends EventTarget, K extends EventTypeOf<T>>(
  target: MaybeAccessor<T | null | undefined>,
  type: MaybeAccessor<K>,
  handler: EventHandler<T, K>,
  options?: MaybeAccessor<Options>,
): Clear {
  let done = false;
  const clear = on<T, K>(
    target,
    type,
    (event) => {
      if (done) return;
      done = true;
      clear();
      handler(event);
    },
    options,
  );
  return clear;
}
