import { type Accessor, createMemo, createSignal, onCleanup } from "@barqjs/core";
import { isHydrating, isServer, onHydrationEnd } from "@barqjs/web";
import { on } from "./event.ts";
import { type MaybeAccessor, access, sharedKeyed } from "./utils.ts";

const source = sharedKeyed((query: string): Accessor<boolean> => {
  if (isServer) return () => false;
  const list = window.matchMedia(query);
  // A page being hydrated has to build what the server wrote, and the server
  // answered `false`. The browser's own answer takes over once that is done.
  const hydrating = isHydrating();
  const [matches, setMatches] = createSignal(hydrating ? false : list.matches);
  if (hydrating) onHydrationEnd(() => setMatches(list.matches));
  // `change` on the list itself, not a resize listener: the browser already
  // knows when the answer changed, and a resize handler that re-evaluates
  // every query on the page is the usual way this gets expensive.
  on(list, "change", (event) => setMatches(event.matches));
  return matches;
});

/**
 * Whether a media query matches.
 *
 * One `MediaQueryList` per distinct query, shared by every caller: a design
 * system asking `(min-width: 768px)` in forty components installs one listener.
 * A reactive query switches which shared source is read.
 *
 * On the server, and in the browser while the page is being hydrated, every
 * query reads `false`, so the first client render matches the server's markup.
 * The real answer arrives as soon as hydration ends.
 */
export function mediaQuery(query: MaybeAccessor<string>): Accessor<boolean> {
  if (typeof query === "string") return source(query);
  return createMemo(() => source(access(query))());
}

/** Whether the user asked for a dark colour scheme. */
export function prefersDark(): Accessor<boolean> {
  return source("(prefers-color-scheme: dark)");
}

const rootAttribute = sharedKeyed((name: string): Accessor<string | null> => {
  if (isServer) return () => null;
  const root = document.documentElement;
  const hydrating = isHydrating();
  const [value, setValue] = createSignal(hydrating ? null : root.getAttribute(name));
  if (hydrating) onHydrationEnd(() => setValue(root.getAttribute(name)));
  const observer = new MutationObserver(() => setValue(root.getAttribute(name)));
  observer.observe(root, { attributes: true, attributeFilter: [name] });
  onCleanup(() => observer.disconnect());
  return value;
});

/**
 * Whether the user asked for reduced motion: the system setting, or the page's
 * own `data-motion="reduced"` on the root element, which is how a kiosk with
 * no system setting asks and what ui's `on.reducedMotionRoot` reads in CSS.
 * Gate every non-essential animation on this.
 */
export function prefersReducedMotion(): Accessor<boolean> {
  const query = source("(prefers-reduced-motion: reduce)");
  const chosen = rootAttribute("data-motion");
  return () => chosen() === "reduced" || query();
}

/** Whether the pointer is coarse, which is the honest test for "touch device". */
export function coarsePointer(): Accessor<boolean> {
  return source("(pointer: coarse)");
}

export type Breakpoints<K extends string> = Record<K, string>;

export interface BreakpointState<K extends string> {
  /** Whether each breakpoint's minimum is met. */
  matches: Record<K, Accessor<boolean>>;
  /** The largest breakpoint currently met, or `undefined` below the smallest. */
  current: Accessor<K | undefined>;
}

export interface BreakpointOptions {
  watch?: "min" | "max";
}

/**
 * A set of named breakpoints as media queries.
 *
 * ```ts
 * const bp = breakpoints({ sm: "640px", md: "768px", lg: "1024px" });
 * bp.matches.md();  // true at 800px
 * bp.current();     // "md"
 * ```
 *
 * The widths are read as minimums in the order given, so `current` is the last
 * one that matches. Each query is a shared source, so two components asking for
 * the same set cost one listener per breakpoint rather than one per component.
 */
export function breakpoints<K extends string>(
  definitions: Breakpoints<K>,
  options?: BreakpointOptions,
): BreakpointState<K> {
  const bound = options?.watch === "max" ? "max-width" : "min-width";
  const names = Object.keys(definitions) as K[];
  const matches = {} as Record<K, Accessor<boolean>>;

  for (const name of names) {
    matches[name] = source(`(${bound}: ${definitions[name]})`);
  }

  const current = createMemo(() => {
    let found: K | undefined;
    for (const name of names) {
      if (matches[name]()) found = name;
    }
    return found;
  });

  return { matches, current };
}
