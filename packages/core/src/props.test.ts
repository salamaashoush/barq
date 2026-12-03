/**
 * LAZINESS CONFORMANCE, as an acceptance test.
 *
 * A counting Cell must read **zero** after spread, rest-destructure,
 * `Object.assign`, `for…in`, `merge`, `omit`, and forwarding through three
 * wrappers.
 *
 * This is the falsification procedure for C3's Law 4 (copy-transparency). It
 * matters because the defect it replaces was not diagnosable: barq's six props
 * helpers all flattened getters, so `merge(a, b)` EVALUATED every prop of
 * both, and a component that spread its props evaluated them again at every
 * hop. With a Cell there is nothing to flatten — copying a function copies a
 * function — and the property is a consequence of the language rather than of
 * the runtime remembering to be careful.
 *
 * The counter is the observation. Every case asserts `reads === 0` after the
 * operation AND that the copy still resolves to the live value, because a
 * carrier that has been destroyed also reads zero.
 */

import { describe, expect, test } from "bun:test";
import { cell, elementProps, merge, omit, props, SOURCES } from "./props.ts";
import { createSignal } from "./signals.ts";

interface Counting<T> {
  readonly carrier: () => T;
  reads: number;
}

/** A Cell that records every call. Reading it is the only way to its value. */
function counting<T>(value: T): Counting<T> {
  const box = {
    reads: 0,
    carrier: (): T => {
      box.reads++;
      return value;
    },
  };
  return box;
}

interface YProps {
  y: () => number;
}

type XProps = {
  x: () => string;
};

describe("laziness conformance: a counting Cell reads 0 after", () => {
  test("spread", () => {
    const box = counting("v");
    const source = { x: box.carrier, y: cell(1) };

    const copy = { ...source };

    expect(box.reads).toBe(0);
    expect(copy.x()).toBe("v");
    expect(box.reads).toBe(1);
  });

  test("rest-destructure", () => {
    const box = counting("v");
    const source = props([{ x: box.carrier, y: cell(1), z: cell(2) }, { w: cell(3) }]);

    const { y, ...rest } = source as YProps & Record<string, () => unknown>;

    expect(box.reads).toBe(0);
    expect(Object.keys(rest).toSorted()).toEqual(["w", "x", "z"]);
    expect(rest.x()).toBe("v");
    expect(box.reads).toBe(1);
    expect(y()).toBe(1);
  });

  test("Object.assign", () => {
    const box = counting("v");
    const source = props([{ a: cell(0) }, { x: box.carrier }]);

    const copy = Object.assign({}, source) as XProps;

    expect(box.reads).toBe(0);
    expect(copy.x()).toBe("v");
    expect(box.reads).toBe(1);
  });

  test("for…in", () => {
    const box = counting("v");
    const source = props([{ x: box.carrier }, { y: cell(1) }]);

    const seen: string[] = [];
    for (const key in source) seen.push(key);

    expect(box.reads).toBe(0);
    expect(seen.toSorted()).toEqual(["x", "y"]);
  });

  test("merge", () => {
    const box = counting("v");
    const other = counting("w");
    const merged = merge({ x: box.carrier }, { y: other.carrier });

    expect(box.reads).toBe(0);
    expect(other.reads).toBe(0);
    expect(merged.x()).toBe("v");
    expect(box.reads).toBe(1);
    expect(other.reads).toBe(0);
  });

  test("omit", () => {
    const box = counting("v");
    const dropped = counting("gone");
    const rest = omit({ x: box.carrier, secret: dropped.carrier }, "secret");

    expect(box.reads).toBe(0);
    expect(dropped.reads).toBe(0);
    expect(Object.keys(rest)).toEqual(["x"]);
    expect("secret" in rest).toBe(false);
    expect(rest.x()).toBe("v");
    expect(box.reads).toBe(1);
    expect(dropped.reads).toBe(0);
  });

  test("forwarding through three wrappers", () => {
    const box = counting("v");

    // C5: forwarding is IDENTITY. Each hop passes the same Cell, so depth costs
    // nothing and the kind cannot change on the way.
    function one(p: Record<string, unknown>): Record<string, unknown> {
      return props([p]);
    }
    function two(p: Record<string, unknown>): Record<string, unknown> {
      return one(merge(p, { hop: cell(2) }));
    }
    function three(p: Record<string, unknown>): Record<string, unknown> {
      return two(merge(p, { hop: cell(3) }));
    }

    const forwarded = three({ x: box.carrier });

    expect(box.reads).toBe(0);
    expect(forwarded.x).toBe(box.carrier);
    expect((forwarded.x as () => string)()).toBe("v");
    expect(box.reads).toBe(1);
  });

  test("every operation in sequence, on one carrier", () => {
    const box = counting("v");
    let carried: Record<string, unknown> = { x: box.carrier };
    carried = { ...carried };
    carried = Object.assign({}, carried);
    carried = merge(carried, { pad: cell(0) });
    carried = omit(carried, "pad");
    for (const _key in carried) {
      // walking the keys is itself one of the operations
    }
    const { ...rest } = carried;

    expect(box.reads).toBe(0);
    expect((rest.x as () => string)()).toBe("v");
    expect(box.reads).toBe(1);
  });
});

interface DollarCarrier {
  $: unknown[];
}

describe("the source list", () => {
  test("one plain record is returned unchanged", () => {
    const only = { x: cell(1) };
    expect(props([only])).toBe(only);
  });

  test("later sources win, and a merge over a merge stays flat", () => {
    const inner = props([{ a: cell(1) }, { b: cell(2) }]);
    const outer = props([inner, { b: cell(3) }]);

    expect((outer.a as () => number)()).toBe(1);
    expect((outer.b as () => number)()).toBe(3);
    // $ concatenates rather than nesting: three records, not a record and a proxy.
    expect((outer as unknown as DollarCarrier).$.length).toBe(3);
  });

  test("merge treats a later undefined as a value", () => {
    expect(merge({ x: cell(1) }, { x: undefined }).x).toBeUndefined();
  });

  test("ownKeys and has union the list", () => {
    const view = props([{ a: cell(1) }, { b: cell(2) }, null]);
    expect(Object.keys(view).toSorted()).toEqual(["a", "b"]);
    expect("a" in view).toBe(true);
    expect("c" in view).toBe(false);
  });

  test("a filtered view does not republish the list it filtered", () => {
    // Otherwise a consumer that spliced `$` back in would resurrect the keys
    // `omit` exists to remove.
    const rest = omit({ x: cell(1), secret: cell(2) }, "secret");
    const rebuilt = props([rest]);
    expect("secret" in rebuilt).toBe(false);
  });

  test("a view is LIVE: it reads the source list, it does not snapshot it", () => {
    const source: Record<string, unknown> = { x: cell(1) };
    const view = props([source, { y: cell(2) }]);
    source.x = cell(9);
    expect((view.x as () => number)()).toBe(9);
  });
});

describe("cell", () => {
  test("evaluates once, so an identity-observable prop keeps its identity", () => {
    function handler(): void {}
    const carrier = cell(handler);
    expect(carrier()).toBe(handler);
    expect(carrier()).toBe(carrier());
  });

  test("a Cell is arity-tolerant: cell($s) and cell() are one call", () => {
    const carrier = cell(7);
    const scoped = carrier as unknown as (s: unknown) => number;
    expect(scoped(Symbol("scope"))).toBe(carrier());
  });

  test("a signal accessor is already a Cell, so forwarding needs no wrapper", () => {
    const [count] = createSignal(3);
    const view = props([{ n: count }]);
    expect(view.n).toBe(count);
    expect((view.n as () => number)()).toBe(3);
  });
});

/**
 * The claim is about the SOURCE LIST, and the eight named operations do not
 * test it: they read zero because the carrier is a thunk, and an eager
 * plain-object copy of a props record passes every one of them. What the source
 * list buys is that a view READS the list, so these are the cases a copy cannot
 * pass and they are what the claim rests on.
 */
describe("the source list is a view, not a copy", () => {
  test("a key added to a source AFTER the view was built is visible through it", () => {
    // The case an eager copy cannot pass. A copy fixes both the key set and the
    // carriers at construction; a view resolves each read against the sources.
    const later: Record<string, unknown> = { a: () => "first" };
    const view = props([{ base: () => "b" }, later]);
    expect((view.a as () => string)()).toBe("first");
    expect("added" in view).toBe(false);
    expect(Object.keys(view).toSorted()).toEqual(["a", "base"]);

    later.a = (): string => "second";
    later.added = (): string => "new key";

    expect((view.a as () => string)()).toBe("second");
    expect("added" in view).toBe(true);
    expect(Object.keys(view).toSorted()).toEqual(["a", "added", "base"]);
    expect((view.added as () => string)()).toBe("new key");
  });

  test("the fixed part is the LIST: `props([one])` hands the record straight back", () => {
    // Stated because it is the case that makes the test above need two sources.
    // One plain record is returned unchanged — the overwhelming case allocates
    // nothing — so what a consumer holds there IS the caller's record, and the
    // liveness is the record's own.
    const only: Record<string, unknown> = { a: () => "first" };
    expect(props([only])).toBe(only);
  });

  test("a merge over a merge stays FLAT, so forwarding depth is not proxy depth", () => {
    // Sources that resolve on READ keep the view, and the view splices the
    // inner list in rather than nesting a proxy per hop.
    const one = props([{ x: () => 1 }, { w: () => 0 }]);
    const two = merge(one, { y: () => 2 });
    const three = merge(two, { z: () => 3 });
    const list = three[SOURCES];
    expect(Array.isArray(list)).toBe(true);
    expect((list as unknown[]).some((s) => s === two)).toBe(false);
    expect(Object.keys(three).toSorted()).toEqual(["w", "x", "y", "z"]);
  });

  test("a merge of ordinary objects is an ordinary object, so there is no hop at all", () => {
    const one = props([{ x: () => 1 }]);
    const three = merge(merge(one, { y: () => 2 }), { z: () => 3 });
    expect(three[SOURCES]).toBeUndefined();
    expect(Object.keys(three).toSorted()).toEqual(["x", "y", "z"]);
    expect((three.x as () => number)()).toBe(1);
  });
});

describe("a spread of plain values into a component", () => {
  /**
   * The hole this closes.
   *
   * `Outgoing<Incoming<P>>` admits a bare `T` because the compiler wraps it,
   * and the compiler wraps a literal ATTRIBUTE. It cannot wrap a key it only
   * sees at run time, so `<Card {...{ trend: "up" }} />` typechecked and then
   * threw `props.trend is not a function` inside the callee.
   */
  test("every member crosses as a Cell", () => {
    const merged = props([{ trend: "up" }, { title: () => "Revenue" }]);
    expect(typeof merged["trend"]).toBe("function");
    expect((merged["trend"] as () => unknown)()).toBe("up");
    expect((merged["title"] as () => unknown)()).toBe("Revenue");
  });

  test("a lone spread does not take the unchanged fast path", () => {
    const merged = props([{ trend: "up" }]);
    expect((merged["trend"] as () => unknown)()).toBe("up");
  });

  test("a record that is already all carriers is returned unchanged", () => {
    const only = { title: () => "Revenue" };
    expect(props([only])).toBe(only);
  });

  // C5's identity claim: a consumer can compare a prop across reads, so the
  // Cell has to be the same object and not a fresh closure per access.
  test("the Cell it mints is stable", () => {
    const merged = props([{ rows: [1, 2] }]);
    expect(merged["rows"]).toBe(merged["rows"]);
  });

  // Read THROUGH, not closed over: a source mutated after the first read is
  // still seen, which is what a plain object source can do and a Cell cannot.
  test("the Cell reads through to the source", () => {
    const source: Record<string, unknown> = { trend: "up" };
    const merged = props([source, { title: () => "Revenue" }]);
    const trend = merged["trend"] as () => unknown;
    source["trend"] = "down";
    expect(trend()).toBe("down");
  });

  // Absence is load-bearing: the read is `props.k?.()` and the default lives
  // beside it, so wrapping `undefined` would make every optional prop present.
  test("an absent prop is still absent", () => {
    const merged = props([{ trend: undefined }, { title: () => "Revenue" }]);
    expect(merged["trend"]).toBeUndefined();
  });

  // A function in a spread already carries the calling convention, so it is
  // forwarded by name rather than wrapped a second time.
  test("a member that is already a Cell is forwarded", () => {
    function cellular(): string {
      return "up";
    }
    const merged = props([{ trend: cellular }, { title: () => "Revenue" }]);
    expect(merged["trend"]).toBe(cellular);
  });

  // `merge` and `omit` are utilities over ordinary objects, where a caller
  // merging `{ count: 1 }` wants `count` to be `1`.
  test("merge is untouched by any of this", () => {
    const merged = merge({ count: 1 }, { flag: true });
    expect(merged["count"]).toBe(1);
    expect(merged["flag"]).toBe(true);
  });

  test("elementProps unwraps both camelCase and lowercase on* event handlers", () => {
    function onClick(): string {
      return "clicked";
    }
    function onInput(): string {
      return "typed";
    }
    const resolved = elementProps({
      onClick: () => onClick,
      onclick: () => onClick,
      oninput: () => onInput,
      title: () => "hi",
    });
    expect(resolved["onClick"]).toBe(onClick);
    expect(resolved["onclick"]).toBe(onClick);
    expect(resolved["oninput"]).toBe(onInput);
    expect(typeof resolved["title"]).toBe("function");
    expect((resolved["title"] as () => string)()).toBe("hi");
  });
});
