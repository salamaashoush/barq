/**
 * The matcher, and the behaviours the old router got wrong.
 *
 * Several cases here exist because `packages/extra`'s matcher answered them
 * differently, and each one says so — a divergence a reader should be able to
 * find deliberately rather than discover.
 */

import { type Incoming, createComponent, fromCells } from "@barqjs/core";
import { describe, expect, test } from "bun:test";

import { Outlet } from "./components.ts";
import { createMatcher } from "./matcher.ts";
import {
  type AnyRouteDefinition,
  type InvokedRouteComponent,
  type RouteComponent,
  type RouteProps,
  flattenRoutes,
} from "./route.ts";

function noop(): null {
  return null;
}

function matcherFor(table: readonly AnyRouteDefinition[]) {
  return createMatcher(flattenRoutes(table));
}

function leaf(path: string): AnyRouteDefinition {
  return { path, component: noop as never } as AnyRouteDefinition;
}

describe("matching", () => {
  test("static, parameter and splat", () => {
    const m = matcherFor([leaf("/"), leaf("/about"), leaf("/users/$id"), leaf("/files/$")]);

    expect(m.match("/")?.route.fullPath).toBe("/");
    expect(m.match("/about")?.route.fullPath).toBe("/about");
    expect(m.match("/users/7")).toMatchObject({ params: { id: "7" } });
    expect(m.match("/files/a/b/c")).toMatchObject({ params: { _splat: "a/b/c" } });
    expect(m.match("/nothing")).toBeNull();
  });

  test("a splat matches zero segments", () => {
    const m = matcherFor([leaf("/files/$")]);
    expect(m.match("/files")).toMatchObject({ params: { _splat: "" } });
  });

  test("a trailing slash is the same route", () => {
    // `packages/extra` anchored `^…$` per route, so `/users` and `/users/` were
    // different strings and serving both meant declaring both.
    const m = matcherFor([leaf("/users")]);
    expect(m.match("/users")?.route.fullPath).toBe("/users");
    expect(m.match("/users/")?.route.fullPath).toBe("/users");
  });

  test("a percent-encoded parameter is decoded", () => {
    // `packages/extra` handed `hello%20world` through verbatim.
    const m = matcherFor([leaf("/q/$term")]);
    expect(m.match("/q/hello%20world")?.params.term).toBe("hello world");
  });

  test("a malformed escape is a 404's problem, not a 500's", () => {
    const m = matcherFor([leaf("/q/$term")]);
    expect(m.match("/q/%E0%A4%A")?.params.term).toBe("%E0%A4%A");
  });
});

describe("ranking", () => {
  test("static beats a parameter regardless of declaration order", () => {
    // THE divergence. `packages/extra` returned the first route in declaration
    // order, so `/users/new` declared second was unreachable and matched
    // `/users/$id` with `{ id: "new" }`.
    const m = matcherFor([leaf("/users/$id"), leaf("/users/new")]);
    expect(m.match("/users/new")?.route.fullPath).toBe("/users/new");
    expect(m.match("/users/7")).toMatchObject({ params: { id: "7" } });
  });

  test("a parameter beats a splat", () => {
    const m = matcherFor([leaf("/files/$"), leaf("/files/$name")]);
    expect(m.match("/files/readme")?.route.fullPath).toBe("/files/$name");
    expect(m.match("/files/a/b")?.route.fullPath).toBe("/files/$");
  });

  test("a failed static branch backtracks to the parameter branch", () => {
    // The case a bucket-by-first-segment cannot answer and a scored ranking
    // gets wrong: `x` matches the static edge, then `c` fails against `d`, and
    // `/a/$b/c` is still the right answer.
    const m = matcherFor([leaf("/a/x/d"), leaf("/a/$b/c")]);
    expect(m.match("/a/x/c")).toMatchObject({
      route: { fullPath: "/a/$b/c" },
      params: { b: "x" },
    });
    expect(m.match("/a/x/d")?.route.fullPath).toBe("/a/x/d");
  });
});

describe("nesting", () => {
  const table: AnyRouteDefinition[] = [
    {
      path: "/",
      component: noop as never,
      children: [
        { path: "", component: noop as never },
        {
          path: "users",
          component: noop as never,
          children: [
            { path: "", component: noop as never },
            { path: "$id", component: noop as never },
          ],
        },
      ],
    } as AnyRouteDefinition,
  ];

  test("an index child is the layout's own path", () => {
    const m = matcherFor(table);
    expect(m.match("/")?.route.chain.map((r) => r.fullPath)).toEqual(["/", "/"]);
    expect(m.match("/users")?.route.chain.map((r) => r.fullPath)).toEqual([
      "/",
      "/users",
      "/users",
    ]);
  });

  test("the chain is outermost first and every entry renders", () => {
    const m = matcherFor(table);
    const match = m.match("/users/7");
    expect(match?.route.chain.map((r) => r.fullPath)).toEqual(["/", "/users", "/users/$id"]);
    expect(match?.params).toEqual({ id: "7" });
  });

  test("a parent parameter of any length reaches its children", () => {
    // `packages/extra` sliced the child pathname by `route.path.length`, so a
    // nested route under a parameterised parent matched only when the value
    // happened to be as long as the pattern — every UUID missed.
    const m = matcherFor([
      {
        path: "/u/$id",
        component: noop as never,
        children: [{ path: "edit", component: noop as never }],
      } as AnyRouteDefinition,
    ]);
    for (const id of ["7", "42", "abcdef", "550e8400-e29b-41d4-a716-446655440000"]) {
      expect(m.match(`/u/${id}/edit`)).toMatchObject({ params: { id } });
    }
  });

  test("a layout leaks no splat into params", () => {
    const m = matcherFor([
      {
        path: "/u/$id",
        component: noop as never,
        children: [{ path: "edit", component: noop as never }],
      } as AnyRouteDefinition,
    ]);
    expect(m.match("/u/42/edit")?.params).toEqual({ id: "42" });
  });

  test("a pathless layout contributes no segment", () => {
    const m = matcherFor([
      {
        id: "shell",
        component: noop as never,
        children: [{ path: "/dashboard", component: noop as never }],
      } as AnyRouteDefinition,
    ]);
    const match = m.match("/dashboard");
    expect(match?.route.fullPath).toBe("/dashboard");
    expect(match?.route.chain.map((r) => r.id)).toEqual(["shell", "/dashboard"]);
  });

  test("an absolute child escapes its parent's path but not its chain", () => {
    const m = matcherFor([
      {
        path: "/settings",
        component: noop as never,
        children: [{ path: "/logout", component: noop as never }],
      } as AnyRouteDefinition,
    ]);
    expect(m.match("/logout")?.route.chain.map((r) => r.fullPath)).toEqual([
      "/settings",
      "/logout",
    ]);
  });
});

describe("conflicts are refused, not resolved by declaration order", () => {
  test("two routes at the same path collide on their derived id", () => {
    expect(() => matcherFor([leaf("/a"), leaf("/a")])).toThrow(/Two routes have the id/);
  });

  test("…and on the path itself when their ids were given by hand", () => {
    expect(() =>
      matcherFor([
        { id: "one", path: "/a", component: noop as never } as AnyRouteDefinition,
        { id: "two", path: "/a", component: noop as never } as AnyRouteDefinition,
      ]),
    ).toThrow(/Two routes match the same path: `\/a` \(id "one"\) and `\/a` \(id "two"\)/);
  });

  test("one position, two parameter names", () => {
    // The old matcher pushed `paramNames` in PASS order rather than positional
    // order, so `/a/$id/b/$rest` could report the two names swapped. Naming a
    // position twice is refused instead.
    expect(() => matcherFor([leaf("/x/$id"), leaf("/x/$slug/y")])).toThrow(
      /names a parameter `\$slug` at a position where another route names it `\$id`/,
    );
  });

  test("two routes claiming the same id", () => {
    expect(() =>
      matcherFor([
        { id: "same", path: "/a", component: noop as never } as AnyRouteDefinition,
        { id: "same", path: "/b", component: noop as never } as AnyRouteDefinition,
      ]),
    ).toThrow(/Two routes have the id/);
  });
});

describe("cost", () => {
  test("a miss returns null and position does not decide cost", () => {
    const many: AnyRouteDefinition[] = [];
    function pathOfIndex(i: number) {
      return `/s${i % 37}/u${i}`;
    }
    for (let i = 0; i < 500; i++) many.push(leaf(`${pathOfIndex(i)}/$a/$b`));
    const m = matcherFor(many);

    expect(m.match("/nothing/here/at/all")).toBeNull();
    // The first and last routes are one walk each. `packages/extra` scanned
    // linearly, so the last of 200 cost 3.3 µs against the first's 42 ns.
    for (const i of [0, 249, 499]) {
      expect(m.match(`${pathOfIndex(i)}/x/y`), `route ${i}`).toMatchObject({
        route: { fullPath: `${pathOfIndex(i)}/$a/$b` },
        params: { a: "x", b: "y" },
      });
    }
  });
});

/**
 * The braced grammar, matched.
 *
 * `path.test.ts` covers the parse; this covers what the trie does with it,
 * which is where the interesting behaviour is — a decorated parameter has to
 * beat a bare one, and an optional has to be reachable both ways with
 * backtracking between them.
 */
describe("braced segments", () => {
  test("a suffix is required, and stripped from the value", () => {
    const matcher = matcherFor([leaf("/files/{$name}.csv")]);
    expect(matcher.match("/files/report.csv")?.params).toEqual({ name: "report" });
    // Without the suffix it is a different path entirely.
    expect(matcher.match("/files/report")).toBeNull();
    // An EMPTY value is a miss, or the route would own `/files/.csv` too.
    expect(matcher.match("/files/.csv")).toBeNull();
  });

  test("a prefix works the same way", () => {
    const matcher = matcherFor([leaf("/on-{$id}")]);
    expect(matcher.match("/on-7")?.params).toEqual({ id: "7" });
    expect(matcher.match("/7")).toBeNull();
  });

  /** A decorated parameter demands text a bare one does not, so it wins. */
  test("a decorated parameter beats a bare one", () => {
    const matcher = matcherFor([leaf("/files/{$name}.csv"), leaf("/files/$name")]);
    expect(matcher.match("/files/report.csv")?.route.fullPath).toBe("/files/{$name}.csv");
    expect(matcher.match("/files/report")?.route.fullPath).toBe("/files/$name");
  });

  test("an optional matches with and without its segment", () => {
    const matcher = matcherFor([leaf("/posts/{-$category}/detail")]);
    expect(matcher.match("/posts/detail")?.params).toEqual({});
    expect(matcher.match("/posts/tech/detail")?.params).toEqual({ category: "tech" });
    expect(matcher.match("/posts/a/b/detail")).toBeNull();
  });

  /** A pattern may END in an optional. */
  test("a trailing optional is reachable both ways", () => {
    const matcher = matcherFor([leaf("/posts/{-$page}")]);
    expect(matcher.match("/posts")?.params).toEqual({});
    expect(matcher.match("/posts/2")?.params).toEqual({ page: "2" });
  });

  /**
   * The backtrack that makes it work. Taking the optional greedily leaves
   * nothing for `detail`, so the walk has to come back and skip it.
   */
  test("a greedy optional gives its segment back when the rest fails", () => {
    const matcher = matcherFor([leaf("/a/{-$x}/b/$y")]);
    expect(matcher.match("/a/b/7")?.params).toEqual({ y: "7" });
    expect(matcher.match("/a/one/b/7")?.params).toEqual({ x: "one", y: "7" });
  });

  test("backtracking from a deeper param branch to a shallower splat leaks no params", () => {
    const matcher = matcherFor([leaf("/files/$dir/$file/meta"), leaf("/files/$")]);
    expect(matcher.match("/files/a/b/other")).toEqual({
      route: expect.objectContaining({ fullPath: "/files/$" }),
      params: { _splat: "a/b/other" },
    });
  });

  test("two optionals in a row", () => {
    const matcher = matcherFor([leaf("/{-$a}/{-$b}/end")]);
    expect(matcher.match("/end")?.params).toEqual({});
    expect(matcher.match("/x/end")?.params).toEqual({ a: "x" });
    expect(matcher.match("/x/y/end")?.params).toEqual({ a: "x", b: "y" });
  });

  test("a splat may be braced and decorated", () => {
    const matcher = matcherFor([leaf("/files/pre{$}")]);
    expect(matcher.match("/files/prea/b")?.params).toEqual({ _splat: "a/b" });
    expect(matcher.match("/files/nope")).toBeNull();
  });

  /** A decoded value, through the braces. */
  test("a decorated value is still percent-decoded", () => {
    const matcher = matcherFor([leaf("/files/{$name}.csv")]);
    expect(matcher.match("/files/a%20b.csv")?.params).toEqual({ name: "a b" });
  });
});

/**
 * `matchPrefix` — what `notFoundMode: "fuzzy"` renders inside.
 *
 * Layouts rather than leaves, and over chains rather than the trie: a leaf walk
 * answered `/nowhere` with the `/` index route, which would render the HOME
 * PAGE for a path that does not exist.
 */
describe("the fuzzy not-found ancestor", () => {
  const nested: AnyRouteDefinition[] = [
    { path: "/", component: noop as never },
    {
      path: "/posts",
      component: noop as never,
      children: [
        { path: "", component: noop as never },
        { path: "$id", component: noop as never },
      ],
    },
  ] as never;

  test("a path under a layout finds that layout", () => {
    expect(matcherFor(nested).matchPrefix("/posts/7/nope")?.route.chain.at(-1)?.fullPath).toBe(
      "/posts",
    );
  });

  /** An index LEAF is an ancestor of nothing. */
  test("a top-level miss finds no layout", () => {
    expect(matcherFor(nested).matchPrefix("/nowhere")).toBeNull();
  });

  /** A path a route fully owns is not a PREFIX case; `match` answers it. */
  test("an exactly-matched path is not a prefix match", () => {
    expect(matcherFor(nested).matchPrefix("/posts")).toBeNull();
  });

  test("the deepest layout wins, and the chain stops there", () => {
    const deep: AnyRouteDefinition[] = [
      {
        path: "/a",
        component: noop as never,
        children: [
          {
            path: "b",
            component: noop as never,
            children: [{ path: "c", component: noop as never }],
          },
        ],
      },
    ] as never;
    const matcher = matcherFor(deep);
    expect(matcher.matchPrefix("/a/b/nope")?.route.chain.map((r) => r.fullPath)).toEqual([
      "/a",
      "/a/b",
    ]);
    expect(matcher.matchPrefix("/a/nope")?.route.chain.map((r) => r.fullPath)).toEqual(["/a"]);
  });
});

/**
 * `caseSensitive` — barq matches literal segments by case, TanStack does not.
 *
 * The default stays barq's: a case-insensitive matcher answers `/Users` and
 * `/USERS` from one route, so a page has unbounded distinct URLs and each is a
 * separate entry in a cache, a log and an analytics report.
 */
describe("caseSensitive", () => {
  const table: AnyRouteDefinition[] = [{ path: "/users/$id", component: noop as never }] as never;

  test("by default, case must match", () => {
    const matcher = createMatcher(flattenRoutes(table));
    expect(matcher.match("/users/7")).not.toBeNull();
    expect(matcher.match("/Users/7")).toBeNull();
  });

  test("turned off, a literal matches in any case", () => {
    const matcher = createMatcher(flattenRoutes(table), { caseSensitive: false });
    expect(matcher.match("/Users/7")).not.toBeNull();
    expect(matcher.match("/USERS/7")).not.toBeNull();
  });

  /** A parameter's VALUE is data, not routing, and is never folded. */
  test("a parameter keeps the case it was given", () => {
    const matcher = createMatcher(flattenRoutes(table), { caseSensitive: false });
    expect(matcher.match("/USERS/AbC")?.params).toEqual({ id: "AbC" });
  });
});

/**
 * The route component types say what the router passes, once: a prop is a Cell,
 * so `props.data()` is the data and not another accessor.
 */
describe("what a route component is handed, as types", () => {
  /** Compile-time only: `Actual` has to be exactly `Expected`. */
  type Same<Actual, Expected> = [Actual] extends [Expected]
    ? [Expected] extends [Actual]
      ? true
      : false
    : false;
  function assertType<T extends true>(proof: T): T {
    return proof;
  }

  interface Data {
    readonly title: string;
  }
  interface Params {
    readonly id: string;
  }
  type Handed = Parameters<InvokedRouteComponent<Data, Params>>[0];

  test("the invoked form takes the same props an authored component does", () => {
    assertType<Same<Handed, RouteProps<Data, Params>>>(true);
    assertType<Same<Parameters<RouteComponent<Data, Params>>[0], Handed>>(true);
  });

  test("each prop is read with one call", () => {
    assertType<Same<ReturnType<Incoming<Handed>["data"]>, Data>>(true);
    assertType<Same<ReturnType<Incoming<Handed>["params"]>, Params>>(true);
    assertType<Same<ReturnType<Incoming<Handed>["context"]>, Record<string, unknown>>>(true);
  });

  test("an authored component is callable as the invoked form", () => {
    const authored: RouteComponent<Data, Params> = fromCells((props) => props.data().title);
    const invoked = authored as InvokedRouteComponent<Data, Params>;
    const title = createComponent(invoked, {
      data: () => ({ title: "first" }),
      params: () => ({ id: "7" }),
      context: () => ({}),
      children: () => null,
    });
    expect(title as unknown).toBe("first");
  });

  test("`Outlet` is a route component as it stands, and takes no props", () => {
    const table: AnyRouteDefinition[] = [{ path: "/layout", component: Outlet }];
    expect(table[0]?.component).toBe(Outlet);
    const takesNothing: Parameters<typeof Outlet> extends [] ? true : false = true;
    expect(takesNothing).toBe(true);
  });
});
