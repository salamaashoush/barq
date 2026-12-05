import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { flush, createRoot, createSignal } from "@barqjs/core";
import { hydrate } from "@barqjs/web";
import { breakpoints, mediaQuery, prefersReducedMotion } from "./media.ts";

interface MatchEvent {
  matches: boolean;
}

interface FakeList {
  media: string;
  matches: boolean;
  listeners: Set<(event: MatchEvent) => void>;
  addEventListener: (type: string, handler: (event: MatchEvent) => void) => void;
  removeEventListener: (type: string, handler: (event: MatchEvent) => void) => void;
}

const lists = new Map<string, FakeList>();
const realMatchMedia = window.matchMedia;

function setMatches(media: string, matches: boolean): void {
  const list = lists.get(media);
  if (list === undefined) throw new Error(`nothing asked for ${media}`);
  list.matches = matches;
  for (const handler of list.listeners) handler({ matches });
}

beforeEach(() => {
  lists.clear();
  window.matchMedia = ((media: string) => {
    let list = lists.get(media);
    if (list === undefined) {
      const listeners = new Set<(event: MatchEvent) => void>();
      list = {
        media,
        matches: false,
        listeners,
        addEventListener: (_type, handler) => listeners.add(handler),
        removeEventListener: (_type, handler) => listeners.delete(handler),
      };
      lists.set(media, list);
    }
    return list;
  }) as unknown as typeof window.matchMedia;
});

afterEach(() => {
  window.matchMedia = realMatchMedia;
});

let unique = 0;
function query() {
  return `(min-width: ${1000 + unique++}px)`;
}

describe("mediaQuery", () => {
  test("follows the list and shares one list per query", async () => {
    const q = query();
    const dispose = createRoot((d) => {
      const a = mediaQuery(q);
      const b = mediaQuery(q);
      expect(a).toBe(b);
      expect(a()).toBe(false);
      setMatches(q, true);
      flush();
      expect(a()).toBe(true);
      return d;
    });
    expect(lists.get(q)!.listeners.size).toBe(1);
    dispose();
    await Promise.resolve();
    expect(lists.get(q)!.listeners.size).toBe(0);
  });

  test("reads the server's answer while the page hydrates, then the browser's", async () => {
    const q = query();
    window.matchMedia(q);
    lists.get(q)!.matches = true;
    const container = document.createElement("div");
    container.textContent = "wide";
    const seen: boolean[] = [];
    let read: () => boolean = () => false;
    const dispose = hydrate(() => {
      read = mediaQuery(q);
      seen.push(read());
      return read() ? "narrow" : "wide";
    }, container);
    expect(seen).toEqual([false]);
    expect(hydrate.report.mismatches).toEqual([]);
    await Promise.resolve();
    flush();
    expect(read()).toBe(true);
    dispose();
  });

  test("a query first asked after hydration reads the browser at once", () => {
    const q = query();
    window.matchMedia(q);
    lists.get(q)!.matches = true;
    createRoot((dispose) => {
      expect(mediaQuery(q)()).toBe(true);
      dispose();
    });
  });

  test("a reactive query switches sources", () => {
    const first = query();
    const second = query();
    const [which, setWhich] = createSignal(first);
    const [dispose, matches] = createRoot((d) => {
      const isMatching = mediaQuery(which);
      expect(isMatching()).toBe(false);
      return [d, isMatching] as const;
    });

    window.matchMedia(second);
    setMatches(second, true);
    flush();
    expect(matches()).toBe(false);

    setWhich(second);
    flush();
    expect(matches()).toBe(true);
    dispose();
  });
});

describe("breakpoints", () => {
  test("reports each bound and the largest match", () => {
    const suffix = unique++;
    const dispose = createRoot((d) => {
      const bp = breakpoints({
        sm: `${suffix}40px`,
        md: `${suffix}68px`,
        lg: `${suffix}99px`,
      });
      expect(bp.current()).toBeUndefined();

      setMatches(`(min-width: ${suffix}40px)`, true);
      flush();
      expect(bp.matches.sm()).toBe(true);
      expect(bp.current()).toBe("sm");

      setMatches(`(min-width: ${suffix}68px)`, true);
      flush();
      expect(bp.current()).toBe("md");

      setMatches(`(min-width: ${suffix}68px)`, false);
      flush();
      setMatches(`(min-width: ${suffix}40px)`, false);
      flush();
      expect(bp.current()).toBeUndefined();
      return d;
    });
    dispose();
  });

  test("max-width bounds", () => {
    const suffix = unique++;
    const dispose = createRoot((d) => {
      const bp = breakpoints({ small: `${suffix}00px` }, { watch: "max" });
      setMatches(`(max-width: ${suffix}00px)`, true);
      flush();
      expect(bp.matches.small()).toBe(true);
      return d;
    });
    dispose();
  });
});

describe("prefersReducedMotion", () => {
  test("follows the system setting, and the page's data-motion on the root", async () => {
    const root = document.documentElement;
    const dispose = createRoot((d) => {
      const reduced = prefersReducedMotion();
      expect(reduced()).toBe(false);
      setMatches("(prefers-reduced-motion: reduce)", true);
      flush();
      expect(reduced()).toBe(true);
      setMatches("(prefers-reduced-motion: reduce)", false);
      flush();
      expect(reduced()).toBe(false);
      return d;
    });
    const later = createRoot((d) => [prefersReducedMotion(), d] as const);
    root.setAttribute("data-motion", "reduced");
    await Promise.resolve();
    flush();
    expect(later[0]()).toBe(true);
    root.removeAttribute("data-motion");
    await Promise.resolve();
    flush();
    expect(later[0]()).toBe(false);
    later[1]();
    dispose();
  });
});
