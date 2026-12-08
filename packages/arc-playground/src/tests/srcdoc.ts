/**
 * Isolated headless opaque-origin `srcdoc` test runner for single-origin hosts
 * (such as GitHub Pages) when no dedicated cross-origin preview origin is
 * configured. Discovers and runs `*.test.ts` / `*.spec.ts` files inside a
 * hidden `<iframe sandbox={SRCDOC_SANDBOX}>` using the preview's built-in
 * `PREVIEW_TESTS` API, reporting structured `TestNode` updates back to the
 * workbench `TestResults` panel.
 */

import type { SourceLocation } from "@barqjs/arc";
import type { Problem, StackFrame, TestFailure, TestNode } from "@barqjs/arc-workbench";

import type { PreviewService } from "../preview/adapter.ts";
import type { PreviewConsole } from "../preview/console.ts";
import { urlOf } from "../preview/files.ts";
import { PREVIEW_BRIDGE_KEY, PREVIEW_TESTS } from "../preview/protocol.ts";
import {
  type PreviewBuildSnapshot,
  type PreviewServer,
  TEST_RUNNER_SPECIFIERS,
  isTestFile,
} from "../preview/server.ts";
import {
  SRCDOC_SANDBOX,
  SRCDOC_VIRTUAL_ORIGIN,
  buildSrcdocHtml,
  createSrcdocToken,
  hostSrcdocPreview,
} from "../preview/srcdoc.ts";
import { stackMapper } from "../preview/stack.ts";
import { discoverTests } from "./discover.ts";
import type { PreviewTests } from "./preview-tests.ts";
import {
  type CollectedTest,
  type RawFailure,
  type RunOrder,
  TESTS_SERVICE,
  type TestEvent,
  type TestsCall,
} from "./protocol.ts";
import type { TestRun } from "./workspace.ts";

export interface SrcdocTestRunOptions {
  /** Preview server built with `tests` enabled. */
  server: PreviewServer;
  /** Workspace path of the test file (`src/sum.test.ts`). */
  path: string;
  /** Only run these test/suite ids (prefixed with `<path>::` or bare); all tests when omitted. */
  only?: readonly string[];
  /** Abort signal to stop the run and tear down the hidden iframe. */
  signal?: AbortSignal;
  /** Called as each test starts or finishes. */
  onUpdate?: (node: TestNode) => void;
  /** Optional console sink for logs emitted by the test iframe. */
  console?: PreviewConsole;
  /** Extra bridge services exposed to tests beside `server.adapter.services`. */
  services?: Readonly<Record<string, PreviewService>>;
}

export interface SrcdocTestProviderOptions {
  server: PreviewServer;
  console?: PreviewConsole;
  services?: Readonly<Record<string, PreviewService>>;
  /** Which workspace files this provider runs. @default `server.tests ?? isTestFile` */
  matches?: (path: string) => boolean;
}

interface SrcdocJob {
  path: string;
  node: TestNode;
  byId: Map<string, TestNode>;
  order: string[];
  parents: Map<string, string | undefined>;
}

const SRCDOC_TEST_HTML =
  '<!doctype html><html><head><meta charset="utf-8"><title>Tests</title></head><body></body></html>';

/**
 * Self-contained browser ES module answering `vitest` / `@rstest/core` /
 * `@jest/globals` / `bun:test` inside an opaque-origin `srcdoc` test iframe.
 */
const SRCDOC_TEST_RUNTIME = `const BRIDGE_KEY = Symbol.for(${JSON.stringify(PREVIEW_BRIDGE_KEY)});
const TESTS_SERVICE = ${JSON.stringify(TESTS_SERVICE)};
const PREVIEW_TESTS = ${JSON.stringify(PREVIEW_TESTS)};
const DEFAULT_TIMEOUT_MS = 5000;

function parseStack(stack) {
  if (typeof stack !== "string") return [];
  const frames = [];
  for (const raw of stack.split("\\n")) {
    const line = raw.trim();
    let m = /^at\\s+(?:(.+?)\\s+\\()?(.+?):(\\d+):(\\d+)\\)?$/.exec(line);
    if (m) {
      frames.push({ fn: m[1] || undefined, url: m[2], line: Number(m[3]), column: Number(m[4]) });
      continue;
    }
    m = /^([^@]*)@(.+?):(\\d+):(\\d+)$/.exec(line);
    if (m) {
      frames.push({ fn: m[1] || undefined, url: m[2], line: Number(m[3]), column: Number(m[4]) });
    }
  }
  return frames;
}

function format(value, seen = new Set()) {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === null || value === undefined || typeof value !== "object") return String(value);
  if (value instanceof RegExp || value instanceof Date) return value.toString();
  if (value instanceof Error) return value.name + ": " + value.message;
  if (seen.has(value)) return "[Circular]";
  seen.add(value);
  try {
    if (Array.isArray(value)) return "[" + value.map((v) => format(v, seen)).join(", ") + "]";
    const entries = Object.keys(value).map((k) => k + ": " + format(value[k], seen));
    return "{ " + entries.join(", ") + " }";
  } finally {
    seen.delete(value);
  }
}

class AssertionError extends Error {
  constructor(message, expected, actual) {
    super(message);
    this.name = "AssertionError";
    if (expected !== undefined) this.expected = expected;
    if (actual !== undefined) this.actual = actual;
  }
}

class AsymmetricMatcher {
  constructor(name, match) {
    this.name = name;
    this.match = match;
  }
  toString() {
    return this.name;
  }
}

function deepEqual(a, b, strict = false) {
  if (b instanceof AsymmetricMatcher) return b.match(a);
  if (a instanceof AsymmetricMatcher) return a.match(b);
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof RegExp && b instanceof RegExp) return a.source === b.source && a.flags === b.flags;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!deepEqual(a[i], b[i], strict)) return false;
    return true;
  }
  if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !deepEqual(v, b.get(k), strict)) return false;
    return true;
  }
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false;
    for (const v of a) if (!b.has(v)) return false;
    return true;
  }
  const keysA = Object.keys(a).filter((k) => strict || a[k] !== undefined);
  const keysB = Object.keys(b).filter((k) => strict || b[k] !== undefined);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!deepEqual(a[k], b[k], strict)) return false;
  }
  return true;
}

function matchesSubset(actual, subset) {
  if (subset instanceof AsymmetricMatcher) return subset.match(actual);
  if (actual === null || typeof actual !== "object" || subset === null || typeof subset !== "object") {
    return deepEqual(actual, subset);
  }
  if (Array.isArray(subset)) {
    if (!Array.isArray(actual) || actual.length !== subset.length) return false;
    return subset.every((item, idx) => matchesSubset(actual[idx], item));
  }
  for (const key of Object.keys(subset)) {
    if (!(key in actual) || !matchesSubset(actual[key], subset[key])) return false;
  }
  return true;
}

function getProp(target, path) {
  const parts = Array.isArray(path) ? path : String(path).split(".");
  let cur = target;
  for (const key of parts) {
    if (cur == null || !(key in Object(cur))) return { found: false, value: undefined };
    cur = cur[key];
  }
  return { found: true, value: cur };
}

const customMatchers = Object.create(null);

function createExpect(actual, negated = false) {
  function check(pass, message, expected, received) {
    const ok = negated ? !pass : pass;
    if (!ok) {
      throw new AssertionError(
        message,
        expected === undefined ? undefined : format(expected),
        received === undefined ? undefined : format(received),
      );
    }
  }
  const api = {
    get not() {
      return createExpect(actual, !negated);
    },
    get resolves() {
      return new Proxy(
        {},
        {
          get(_, prop) {
            if (prop === "not") {
              return new Proxy(
                {},
                {
                  get(_2, inner) {
                    return async (...args) => {
                      const resolved = await actual;
                      return createExpect(resolved, !negated)[inner](...args);
                    };
                  },
                },
              );
            }
            return async (...args) => {
              const resolved = await actual;
              return createExpect(resolved, negated)[prop](...args);
            };
          },
        },
      );
    },
    get rejects() {
      return new Proxy(
        {},
        {
          get(_, prop) {
            const runReject = async (inner, isNeg, args) => {
              let threw = false;
              let caught;
              try {
                await actual;
              } catch (err) {
                threw = true;
                caught = err;
              }
              if (!threw) throw new AssertionError("Expected promise to reject, but it resolved");
              if (inner === "toThrow") {
                return createExpect(() => {
                  throw caught;
                }, isNeg).toThrow(...args);
              }
              return createExpect(caught, isNeg)[inner](...args);
            };
            if (prop === "not") {
              return new Proxy(
                {},
                { get(_2, inner) { return (...args) => runReject(inner, !negated, args); } },
              );
            }
            return (...args) => runReject(prop, negated, args);
          },
        },
      );
    },
    toBe(expected) {
      check(Object.is(actual, expected), "Expected " + format(actual) + (negated ? " not" : "") + " to be " + format(expected), expected, actual);
    },
    toEqual(expected) {
      check(deepEqual(actual, expected, false), "Expected " + format(actual) + (negated ? " not" : "") + " to equal " + format(expected), expected, actual);
    },
    toStrictEqual(expected) {
      check(deepEqual(actual, expected, true), "Expected " + format(actual) + (negated ? " not" : "") + " to strictly equal " + format(expected), expected, actual);
    },
    toBeTruthy() {
      check(Boolean(actual), "Expected " + format(actual) + (negated ? " not" : "") + " to be truthy");
    },
    toBeFalsy() {
      check(!actual, "Expected " + format(actual) + (negated ? " not" : "") + " to be falsy");
    },
    toBeNull() {
      check(actual === null, "Expected " + format(actual) + (negated ? " not" : "") + " to be null");
    },
    toBeUndefined() {
      check(actual === undefined, "Expected " + format(actual) + (negated ? " not" : "") + " to be undefined");
    },
    toBeDefined() {
      check(actual !== undefined, "Expected " + format(actual) + (negated ? " not" : "") + " to be defined");
    },
    toBeNaN() {
      check(Number.isNaN(actual), "Expected " + format(actual) + (negated ? " not" : "") + " to be NaN");
    },
    toBeGreaterThan(n) {
      check(actual > n, "Expected " + format(actual) + (negated ? " not" : "") + " to be > " + format(n));
    },
    toBeGreaterThanOrEqual(n) {
      check(actual >= n, "Expected " + format(actual) + (negated ? " not" : "") + " to be >= " + format(n));
    },
    toBeLessThan(n) {
      check(actual < n, "Expected " + format(actual) + (negated ? " not" : "") + " to be < " + format(n));
    },
    toBeLessThanOrEqual(n) {
      check(actual <= n, "Expected " + format(actual) + (negated ? " not" : "") + " to be <= " + format(n));
    },
    toBeCloseTo(n, digits = 2) {
      const pass = Math.abs(actual - n) < Math.pow(10, -digits) / 2;
      check(pass, "Expected " + format(actual) + (negated ? " not" : "") + " to be close to " + format(n));
    },
    toContain(item) {
      const pass = typeof actual === "string"
        ? actual.includes(String(item))
        : actual && typeof actual[Symbol.iterator] === "function"
          ? [...actual].includes(item)
          : false;
      check(pass, "Expected " + format(actual) + (negated ? " not" : "") + " to contain " + format(item));
    },
    toContainEqual(item) {
      const pass = actual && typeof actual[Symbol.iterator] === "function"
        ? [...actual].some((one) => deepEqual(one, item))
        : false;
      check(pass, "Expected " + format(actual) + (negated ? " not" : "") + " to contain equal " + format(item));
    },
    toHaveLength(len) {
      const got = actual?.length ?? actual?.size;
      check(got === len, "Expected length " + format(got) + (negated ? " not" : "") + " to be " + format(len), len, got);
    },
    toMatch(pattern) {
      const pass = typeof actual === "string" && (pattern instanceof RegExp ? pattern.test(actual) : actual.includes(String(pattern)));
      check(pass, "Expected " + format(actual) + (negated ? " not" : "") + " to match " + format(pattern));
    },
    toMatchObject(subset) {
      check(matchesSubset(actual, subset), "Expected " + format(actual) + (negated ? " not" : "") + " to match object " + format(subset), subset, actual);
    },
    toBeInstanceOf(ctor) {
      check(actual instanceof ctor, "Expected value" + (negated ? " not" : "") + " to be instance of " + (ctor?.name || String(ctor)));
    },
    toHaveProperty(path, expected) {
      const got = getProp(actual, path);
      const pass = got.found && (arguments.length < 2 || deepEqual(got.value, expected));
      check(pass, "Expected property " + format(path) + (negated ? " not" : "") + " to exist" + (arguments.length >= 2 ? " with value " + format(expected) : ""));
    },
    toThrow(expected) {
      let threw = false;
      let caught;
      try {
        actual();
      } catch (err) {
        threw = true;
        caught = err;
      }
      let pass = threw;
      if (threw && expected !== undefined) {
        const msg = caught instanceof Error ? caught.message : String(caught);
        if (typeof expected === "string") pass = msg.includes(expected);
        else if (expected instanceof RegExp) pass = expected.test(msg);
        else if (typeof expected === "function") pass = caught instanceof expected;
        else if (expected instanceof Error) pass = msg === expected.message;
      }
      check(pass, "Expected function" + (negated ? " not" : "") + " to throw" + (expected === undefined ? "" : " " + format(expected)));
    },
    toHaveBeenCalled() {
      check((actual?.mock?.calls?.length ?? 0) > 0, "Expected mock" + (negated ? " not" : "") + " to have been called");
    },
    toHaveBeenCalledTimes(n) {
      const got = actual?.mock?.calls?.length ?? 0;
      check(got === n, "Expected mock to be called " + n + " times, got " + got, n, got);
    },
    toHaveBeenCalledWith(...args) {
      const calls = actual?.mock?.calls ?? [];
      check(calls.some((c) => deepEqual(c, args)), "Expected mock to have been called with " + format(args));
    },
    toHaveBeenLastCalledWith(...args) {
      const calls = actual?.mock?.calls ?? [];
      const last = calls[calls.length - 1];
      check(calls.length > 0 && deepEqual(last, args), "Expected mock to have been last called with " + format(args));
    },
    toReturnWith(val) {
      const results = actual?.mock?.results ?? [];
      check(results.some((r) => r.type === "return" && deepEqual(r.value, val)), "Expected mock to return " + format(val));
    },
  };
  for (const name of Object.keys(customMatchers)) {
    api[name] = (...args) => {
      const res = customMatchers[name](actual, ...args);
      const ok = negated ? !res.pass : res.pass;
      if (!ok) throw new AssertionError(typeof res.message === "function" ? res.message() : "Custom matcher failed");
    };
  }
  return api;
}

export function expect(actual) {
  return createExpect(actual, false);
}
expect.extend = (matchers) => Object.assign(customMatchers, matchers);
expect.anything = () => new AsymmetricMatcher("anything", (v) => v !== null && v !== undefined);
expect.any = (ctor) => new AsymmetricMatcher("any(" + (ctor?.name || "") + ")", (v) => {
  if (ctor === String) return typeof v === "string" || v instanceof String;
  if (ctor === Number) return typeof v === "number" || v instanceof Number;
  if (ctor === Boolean) return typeof v === "boolean" || v instanceof Boolean;
  if (ctor === Function) return typeof v === "function";
  if (ctor === Object) return v !== null && typeof v === "object";
  if (ctor === Array) return Array.isArray(v);
  return v instanceof ctor;
});
expect.objectContaining = (subset) => new AsymmetricMatcher("objectContaining", (v) => matchesSubset(v, subset));
expect.arrayContaining = (items) => new AsymmetricMatcher("arrayContaining", (v) => Array.isArray(v) && items.every((item) => v.some((one) => deepEqual(one, item))));
expect.stringContaining = (str) => new AsymmetricMatcher("stringContaining", (v) => typeof v === "string" && v.includes(str));
expect.stringMatching = (pat) => new AsymmetricMatcher("stringMatching", (v) => typeof v === "string" && (pat instanceof RegExp ? pat.test(v) : v.includes(pat)));

const allMocks = new Set();
function createMock(impl) {
  let defaultImpl = impl;
  const onceImpls = [];
  const state = { calls: [], results: [] };
  function mockFn(...args) {
    state.calls.push(args);
    const fn = onceImpls.length > 0 ? onceImpls.shift() : defaultImpl;
    try {
      const value = fn ? fn.apply(this, args) : undefined;
      state.results.push({ type: "return", value });
      return value;
    } catch (error) {
      state.results.push({ type: "throw", value: error });
      throw error;
    }
  }
  mockFn.mock = state;
  mockFn.mockImplementation = (fn) => { defaultImpl = fn; return mockFn; };
  mockFn.mockImplementationOnce = (fn) => { onceImpls.push(fn); return mockFn; };
  mockFn.mockReturnValue = (v) => mockFn.mockImplementation(() => v);
  mockFn.mockReturnValueOnce = (v) => mockFn.mockImplementationOnce(() => v);
  mockFn.mockResolvedValue = (v) => mockFn.mockImplementation(() => Promise.resolve(v));
  mockFn.mockResolvedValueOnce = (v) => mockFn.mockImplementationOnce(() => Promise.resolve(v));
  mockFn.mockRejectedValue = (e) => mockFn.mockImplementation(() => Promise.reject(e));
  mockFn.mockRejectedValueOnce = (e) => mockFn.mockImplementationOnce(() => Promise.reject(e));
  mockFn.mockClear = () => { state.calls.length = 0; state.results.length = 0; return mockFn; };
  mockFn.mockReset = () => { mockFn.mockClear(); onceImpls.length = 0; defaultImpl = undefined; return mockFn; };
  mockFn.mockRestore = () => mockFn.mockReset();
  allMocks.add(mockFn);
  return mockFn;
}

export const vi = {
  fn: (impl) => createMock(impl),
  spyOn(obj, key) {
    const orig = obj[key];
    const spy = createMock(typeof orig === "function" ? orig : undefined);
    obj[key] = spy;
    spy.mockRestore = () => {
      obj[key] = orig;
      spy.mockClear();
      return spy;
    };
    return spy;
  },
  clearAllMocks: () => { for (const m of allMocks) m.mockClear(); },
  resetAllMocks: () => { for (const m of allMocks) m.mockReset(); },
  restoreAllMocks: () => { for (const m of allMocks) m.mockRestore(); },
};

function rootSuite() {
  return { kind: "suite", id: "", name: "", parent: undefined, mode: "run", at: undefined, children: [], beforeAll: [], afterAll: [], beforeEach: [], afterEach: [] };
}

let root = rootSuite();
let current = root;
let injected = {};
const used = new Map();

export function inject(key) { return injected[key]; }

function idOf(parent, name) {
  const base = parent.id === "" ? name : parent.id + " › " + name;
  const seen = (used.get(base) ?? 0) + 1;
  used.set(base, seen);
  return seen === 1 ? base : base + " #" + String(seen);
}

function callSite() {
  const frames = parseStack(new Error("call site").stack);
  return frames.find((f) => {
    try { return new URL(f.url).pathname !== PREVIEW_TESTS; }
    catch { return !f.url.endsWith(PREVIEW_TESTS); }
  });
}

function failureOf(error) {
  if (error instanceof Error) {
    const own = error instanceof AssertionError;
    const expected = own ? error.expected : error.expected === undefined ? undefined : format(error.expected);
    const actual = own ? error.actual : error.actual === undefined ? undefined : format(error.actual);
    return {
      message: error.message,
      name: error.name,
      ...(expected === undefined ? {} : { expected }),
      ...(actual === undefined ? {} : { actual }),
      stack: parseStack(error.stack).filter((f) => !f.url.endsWith(PREVIEW_TESTS)),
    };
  }
  return { message: "Thrown: " + format(error), stack: [] };
}

class Skipped extends Error {
  constructor(note) {
    super(note ?? "skipped");
    this.name = "Skipped";
    this.note = note;
  }
}

function addSuite(name, body, mode) {
  const s = { ...rootSuite(), id: idOf(current, name), name, parent: current, mode, at: callSite() };
  current.children.push(s);
  if (body === undefined) return;
  const outer = current;
  current = s;
  try {
    const res = body();
    if (res instanceof Promise) throw new Error('describe("' + name + '") has an async body: register tests synchronously.');
  } finally {
    current = outer;
  }
}

function addCase(name, run, mode, fixtures, timeout) {
  current.children.push({
    kind: "case",
    id: idOf(current, name),
    name,
    parent: current,
    mode: run === undefined ? "todo" : mode,
    at: callSite(),
    run,
    fixtures,
    timeout: (typeof timeout === "number" ? timeout : timeout?.timeout) ?? DEFAULT_TIMEOUT_MS,
  });
}

function eachTitle(title, row, index) {
  const vals = Array.isArray(row) ? [...row] : [row];
  return title.replace(/%([sdifjo#%])/g, (_, k) => {
    if (k === "%") return "%";
    if (k === "#") return String(index);
    const v = vals.shift();
    if (k === "d" || k === "i") return String(Math.trunc(Number(v)));
    if (k === "f") return String(Number(v));
    if (k === "s") return typeof v === "string" ? v : format(v);
    return format(v);
  });
}

function testApi(fixtures) {
  function make(mode) {
    return (name, run, timeout) => addCase(name, run, mode, fixtures, timeout);
  }
  return Object.assign(make("run"), {
    skip: make("skip"),
    only: make("only"),
    todo: (name) => addCase(name, undefined, "todo", fixtures, undefined),
    skipIf: (cond) => make(cond ? "skip" : "run"),
    runIf: (cond) => make(cond ? "run" : "skip"),
    each: (table) => (name, run, timeout) => {
      table.forEach((row, index) => {
        const args = Array.isArray(row) ? row : [row];
        addCase(eachTitle(name, row, index), () => run(...args), "run", fixtures, timeout);
      });
    },
    extend: (defs) => {
      const next = new Map(fixtures);
      for (const [k, v] of Object.entries(defs)) {
        const [given, opts] = Array.isArray(v) ? v : [v, undefined];
        next.set(k, typeof given === "function" ? { setup: given, scope: opts?.scope ?? "test", auto: opts?.auto === true } : { setup: undefined, value: given, scope: "test", auto: false });
      }
      return testApi(next);
    },
  });
}

export const test = testApi(new Map());
export const it = test;
export const describe = Object.assign((name, body) => addSuite(name, body, "run"), {
  skip: (name, body) => addSuite(name, body, "skip"),
  only: (name, body) => addSuite(name, body, "only"),
  todo: (name) => addSuite(name, undefined, "todo"),
  skipIf: (cond) => (name, body) => addSuite(name, body, cond ? "skip" : "run"),
  runIf: (cond) => (name, body) => addSuite(name, body, cond ? "run" : "skip"),
  each: (table) => (name, body) => {
    table.forEach((row, index) => {
      const args = Array.isArray(row) ? row : [row];
      addSuite(eachTitle(name, row, index), () => body(...args), "run");
    });
  },
});
export const suite = describe;
export function beforeAll(fn) { current.beforeAll.push(fn); }
export function afterAll(fn) { current.afterAll.push(fn); }
export function beforeEach(fn) { current.beforeEach.push(fn); }
export function afterEach(fn) { current.afterEach.push(fn); }

function collected(group) {
  return group.children.flatMap((child) => [
    {
      id: child.id,
      name: child.name,
      ...(group.id === "" ? {} : { parent: group.id }),
      suite: child.kind === "suite",
      mode: child.mode,
      ...(child.at === undefined ? {} : { at: child.at }),
    },
    ...(child.kind === "suite" ? collected(child) : []),
  ]);
}

function hasOnly(group) {
  return group.children.some((c) => c.mode === "only" || (c.kind === "suite" && hasOnly(c)));
}

function withTimeout(work, ms) {
  let timer;
  return Promise.race([
    work,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("The test timed out in " + String(ms) + "ms")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

function skipAll(group, report) {
  for (const child of group.children) {
    if (child.kind === "suite") skipAll(child, report);
    else report({ type: "finished", id: child.id, status: "skipped" });
  }
}

function setUpFixture(setup, context, until) {
  let give = () => {};
  let fail = () => {};
  const value = new Promise((resolve, reject) => {
    give = resolve;
    fail = reject;
  });
  const done = Promise.resolve()
    .then(() =>
      setup(context, async (provided) => {
        give(provided);
        await until;
      }),
    )
    .catch((error) => {
      fail(error);
      throw error;
    });
  return { value, done };
}

function closingBracket(source, open) {
  let depth = 0;
  for (let at = open; at < source.length; at++) {
    const ch = source[at];
    if (ch === '"' || ch === "'" || ch === "\`") {
      for (at++; at < source.length && source[at] !== ch; at++) if (source[at] === "\\\\") at++;
    } else if (ch === "{" || ch === "(" || ch === "[") depth++;
    else if (ch === "}" || ch === ")" || ch === "]") {
      depth--;
      if (depth === 0) return at;
    }
  }
  return source.length;
}

function usedProps(fn) {
  const source = fn.toString();
  const params = source.indexOf("(");
  const arrow = source.indexOf("=>");
  if (params === -1 || (arrow !== -1 && arrow < params)) return [];
  const first = source.slice(params + 1).trimStart();
  if (!first.startsWith("{")) return [];
  const start = source.indexOf("{", params);
  const pattern = source.slice(start + 1, closingBracket(source, start));
  const names = [];
  let depth = 0;
  let entry = "";
  function take() {
    const text = entry.trim();
    entry = "";
    if (text === "") return true;
    if (text.startsWith("...")) return false;
    const m = /^([A-Za-z_$][\\w$]*)/.exec(text);
    if (m) names.push(m[1]);
    return true;
  }
  for (const ch of pattern) {
    if (ch === "{" || ch === "(" || ch === "[") depth++;
    else if (ch === "}" || ch === ")" || ch === "]") depth--;
    if (ch === "," && depth === 0) {
      if (!take()) return undefined;
    } else entry += ch;
  }
  return take() ? names : undefined;
}

async function runCase(spec, running, ancestors) {
  if (!running.chosen(spec.id, ancestors, spec.mode) || spec.mode === "skip" || spec.mode === "todo") {
    running.report({ type: "finished", id: spec.id, status: "skipped" });
    return;
  }
  running.report({ type: "started", id: spec.id });
  const start = performance.now();
  let finish = () => {};
  const over = new Promise((resolve) => {
    finish = resolve;
  });
  const finished = [];
  const cleanups = [];
  const teardowns = [];
  const context = {
    task: { id: spec.id, name: spec.name },
    expect,
    onTestFinished: (fn) => finished.push(fn),
    skip: (cond, note) => {
      if (typeof cond === "string") throw new Skipped(cond);
      if (cond === undefined || cond) throw new Skipped(note);
    },
  };
  const ready = new Map();
  function fixture(name, chain) {
    const known = ready.get(name);
    if (known !== undefined) return known;
    const found = spec.fixtures.get(name);
    if (found === undefined) return Promise.resolve(context[name]);
    if (chain.includes(name)) {
      return Promise.reject(new Error("Fixture " + JSON.stringify(name) + " depends on itself: " + [...chain, name].join(" -> ")));
    }
    const made = (async () => {
      if (found.setup === undefined) return found.value;
      const setup = found.setup;
      await fixtures(usedProps(setup) ?? [], [...chain, name]);
      if (found.scope !== "test") {
        let shared = running.shared.get(name);
        if (shared === undefined) {
          let release = () => {};
          const fileOver = new Promise((resolve) => { release = resolve; });
          const done = setUpFixture(setup, context, fileOver);
          shared = done.value;
          running.shared.set(name, shared);
          running.teardowns.push(async () => {
            release();
            await done.done;
          });
        }
        return shared;
      }
      const done = setUpFixture(setup, context, over);
      teardowns.push(done.done);
      return done.value;
    })().then((value) => {
      context[name] = value;
      return value;
    });
    ready.set(name, made);
    return made;
  }
  async function fixtures(names, chain = []) {
    for (const name of names) await fixture(name, chain);
  }
  function wanted(fn) {
    return usedProps(fn) ?? [...spec.fixtures.keys()];
  }
  let failure;
  let skipped = false;
  try {
    await fixtures([...spec.fixtures].filter(([, one]) => one.auto).map(([name]) => name));
    const chain = [];
    for (let at = spec.parent; at !== undefined; at = at.parent) chain.unshift(at);
    try {
      for (const group of chain) {
        for (const hook of group.beforeEach) {
          await fixtures(wanted(hook));
          const cleanup = await hook(context);
          if (typeof cleanup === "function") cleanups.push(cleanup);
        }
      }
      const body = spec.run;
      if (body !== undefined) await fixtures(wanted(body));
      await withTimeout(Promise.resolve().then(() => body?.(context)), spec.timeout);
    } finally {
      for (const group of chain.slice().reverse()) {
        for (const hook of group.afterEach) {
          await fixtures(wanted(hook));
          await hook(context);
        }
      }
      for (const cleanup of cleanups.slice().reverse()) await cleanup();
      for (const hook of finished) await hook();
    }
  } catch (error) {
    if (error instanceof Skipped) skipped = true;
    else failure = failureOf(error);
  } finally {
    finish();
    for (const td of teardowns.slice().reverse()) {
      try { await td; } catch (error) { if (failure === undefined) failure = failureOf(error); }
    }
  }
  running.report({
    type: "finished",
    id: spec.id,
    status: skipped ? "skipped" : failure === undefined ? "passed" : "failed",
    duration: Math.round(performance.now() - start),
    ...(failure === undefined ? {} : { failure }),
  });
}

async function runSuite(group, running, ancestors) {
  const inner = group.id === "" ? ancestors : [...ancestors, group.id];
  if (group.mode === "skip" || group.mode === "todo") {
    skipAll(group, running.report);
    return;
  }
  try {
    for (const hook of group.beforeAll) await hook();
  } catch (error) {
    const failure = failureOf(error);
    for (const child of group.children) {
      if (child.kind === "case") running.report({ type: "finished", id: child.id, status: "failed", failure });
      else skipAll(child, running.report);
    }
    return;
  }
  for (const child of group.children) {
    if (child.kind === "suite") await runSuite(child, running, inner);
    else await runCase(child, running, inner);
  }
  for (const hook of group.afterAll) await hook();
}

export async function __runSrcdocOrder(order) {
  const reached = globalThis[BRIDGE_KEY];
  const pending = [];
  function report(event) {
    pending.push(reached?.call(TESTS_SERVICE, { type: "report", job: order.job, event }).catch(() => {}) ?? Promise.resolve());
  }
  root = rootSuite();
  current = root;
  used.clear();
  injected = order.provided ?? {};
  if (order.env !== undefined) {
    globalThis.process = globalThis.process ?? { env: {} };
    Object.assign(globalThis.process.env, order.env);
  }
  try {
    for (const setup of order.setup ?? []) {
      await import("__barq__" + setup);
    }
    await import("__barq__" + order.file);
  } catch (error) {
    report({ type: "done", error: failureOf(error) });
    await Promise.all(pending);
    return;
  }
  report({ type: "collected", tests: collected(root) });
  const asked = order.only === undefined ? undefined : new Set(order.only);
  const focused = asked === undefined && hasOnly(root);
  const onlySuites = new Set();
  (function mark(group) {
    for (const child of group.children) {
      if (child.kind !== "suite") continue;
      if (child.mode === "only") onlySuites.add(child.id);
      mark(child);
    }
  })(root);
  const running = {
    report,
    shared: new Map(),
    teardowns: [],
    chosen: (id, ancestors, mode) => {
      if (asked !== undefined) return asked.has(id) || ancestors.some((one) => asked.has(one));
      if (!focused) return true;
      return mode === "only" || ancestors.some((one) => onlySuites.has(one));
    },
  };
  let error;
  try {
    await runSuite(root, running, []);
  } catch (thrown) {
    error = failureOf(thrown);
  } finally {
    for (const td of running.teardowns.slice().reverse()) {
      try { await td(); } catch (thrown) { if (error === undefined) error = failureOf(thrown); }
    }
  }
  report(error === undefined ? { type: "done" } : { type: "done", error });
  await Promise.all(pending);
}
`;

function trace(frames: readonly StackFrame[]): string {
  return frames
    .map(
      (frame) =>
        `    at ${frame.fn === undefined ? "" : `${frame.fn} (`}${frame.filename ?? "?"}:${String(frame.lineno ?? 0)}:${String(frame.colno ?? 0)}${frame.fn === undefined ? "" : ")"}`,
    )
    .join("\n");
}

function locationOfProblem(problem: Problem): SourceLocation {
  return problem.location;
}

function rebuild(job: SrcdocJob): TestNode {
  function build(id: string | undefined): TestNode[] {
    return job.order
      .filter((one) => job.parents.get(one) === id)
      .map((one) => {
        const node = job.byId.get(one) as TestNode;
        return node.children === undefined ? node : { ...node, children: build(one) };
      });
  }
  return { ...job.node, children: build(undefined) };
}

function settled(job: SrcdocJob, error?: TestFailure): TestNode {
  for (const [id, node] of job.byId) {
    if (node.children === undefined && (node.status === "queued" || node.status === "running")) {
      job.byId.set(id, { ...node, status: "skipped" });
    }
  }
  const node = rebuild(job);
  if (error === undefined) return node;
  return {
    ...node,
    children: [
      ...(node.children ?? []),
      {
        id: `${job.path}::`,
        name: error.message.split("\n")[0] ?? "The file did not run",
        status: "failed",
        failure: error,
        location: error.location ?? { uri: job.path, line: 1 },
      },
    ],
  };
}

/**
 * Builds the isolated `srcdoc` HTML document that boots `PREVIEW_TESTS` and
 * runs `order` inside an opaque-origin iframe.
 */
export function buildSrcdocTestHtml(
  snapshot: PreviewBuildSnapshot,
  token: string,
  order: RunOrder,
): string {
  const runnerImports = Object.fromEntries(
    TEST_RUNNER_SPECIFIERS.map((spec) => [spec, PREVIEW_TESTS]),
  );
  const entryScript = `import { __runSrcdocOrder } from ${JSON.stringify(PREVIEW_TESTS)};\nvoid __runSrcdocOrder(${JSON.stringify(order)});\n`;
  return buildSrcdocHtml(snapshot, token, "/", {
    html: SRCDOC_TEST_HTML,
    extraModules: { [PREVIEW_TESTS]: SRCDOC_TEST_RUNTIME },
    extraImports: runnerImports,
    entries: [],
    inlineModules: [entryScript],
    skipProviders: true,
  });
}

let nextSrcdocJobId = 0;

/**
 * Runs one workspace test file inside a fresh headless opaque-origin `srcdoc`
 * iframe and resolves with its completed `TestNode` tree.
 */
export async function runSrcdocTests(options: SrcdocTestRunOptions): Promise<TestNode> {
  const { server, path } = options;
  const source = server.fs.read(path) ?? "";
  const discovered = discoverTests(path, source);
  await server.build();

  const job: SrcdocJob = {
    path,
    node: { id: path, name: path, location: { uri: path, line: 1 } },
    byId: new Map(),
    order: [],
    parents: new Map(),
  };
  (function seed(nodes: readonly TestNode[], parent: string | undefined): void {
    for (const one of nodes) {
      job.order.push(one.id);
      job.parents.set(one.id, parent);
      job.byId.set(one.id, one.children === undefined ? one : { ...one, children: [] });
      if (one.children !== undefined) seed(one.children, one.id);
    }
  })(discovered.children ?? [], undefined);

  if (options.signal?.aborted === true) {
    return settled(job);
  }

  const snapshot = server.snapshot();
  const compileErrors = server.status().tests.filter((one) => one.severity === "error");
  const mine = compileErrors.filter((one) => one.location.uri === path);
  const relevantErrors = mine.length > 0 ? mine : compileErrors;

  if (snapshot === undefined || snapshot.files.get(path)?.module === undefined) {
    const first = relevantErrors[0];
    return settled(
      job,
      first === undefined
        ? { message: `${path} did not compile`, location: { uri: path, line: 1 } }
        : {
            message: relevantErrors
              .map((one) => `${one.location.uri}:${String(one.location.line)}: ${one.message}`)
              .join("\n"),
            location: locationOfProblem(first),
          },
    );
  }

  const mapper = stackMapper(SRCDOC_VIRTUAL_ORIGIN, (url) => server.source(url));

  function locationOf(frames: readonly StackFrame[]): SourceLocation | undefined {
    const inApp = frames.filter((one) => one.inApp === true && one.filename !== undefined);
    const best = inApp.find((one) => one.filename === path) ?? inApp[0];
    if (best?.filename === undefined) return undefined;
    return {
      uri: best.filename,
      line: best.lineno ?? 1,
      ...(best.colno === undefined ? {} : { column: best.colno }),
    };
  }

  function failureOf(raw: RawFailure): TestFailure {
    const frames = mapper.frames(raw.stack);
    const at = locationOf(frames);
    return {
      message:
        raw.name === undefined || raw.name === "Error" || raw.name === "AssertionError"
          ? raw.message
          : `${raw.name}: ${raw.message}`,
      ...(raw.expected === undefined ? {} : { expected: raw.expected }),
      ...(raw.actual === undefined ? {} : { actual: raw.actual }),
      ...(at === undefined ? {} : { location: at }),
      ...(frames.length === 0 ? {} : { trace: trace(frames) }),
    };
  }

  function collect(tests: readonly CollectedTest[]): void {
    const before = job.byId;
    job.byId = new Map();
    job.order = [];
    job.parents = new Map();
    for (const one of tests) {
      const id = `${path}::${one.id}`;
      const at = one.at === undefined ? undefined : mapper.frame(one.at);
      const placed: SourceLocation | undefined =
        at?.filename === undefined
          ? before.get(id)?.location
          : { uri: at.filename, line: at.lineno ?? 1 };
      job.order.push(id);
      job.parents.set(id, one.parent === undefined ? undefined : `${path}::${one.parent}`);
      job.byId.set(id, {
        id,
        name: one.name,
        ...(placed === undefined ? {} : { location: placed }),
        ...(one.suite
          ? { children: [] }
          : {
              status:
                before.get(id)?.status === "running"
                  ? "queued"
                  : (before.get(id)?.status ?? "queued"),
            }),
      });
    }
  }

  const jobId = ++nextSrcdocJobId;
  const prefix = `${path}::`;
  const only = options.only?.map((one) =>
    one.startsWith(prefix) ? one.slice(prefix.length) : one,
  );
  const runner = server.adapter?.tests;
  const setup = server.testSetup();
  const provided = runner?.provide?.();
  const env = runner?.env?.();
  const order: RunOrder = {
    type: "run",
    job: jobId,
    file: urlOf(path),
    ...(only === undefined || only.length === 0 ? {} : { only }),
    ...(setup.length === 0 ? {} : { setup }),
    ...(provided === undefined ? {} : { provided }),
    ...(env === undefined ? {} : { env }),
  };

  const token = createSrcdocToken();
  const html = buildSrcdocTestHtml(snapshot, token, order);

  return new Promise<TestNode>((resolve) => {
    let finished = false;
    let frame: HTMLIFrameElement | undefined;
    let stopHost: (() => void) | undefined;

    function complete(result: TestNode): void {
      if (finished) return;
      finished = true;
      options.signal?.removeEventListener("abort", onAbort);
      stopHost?.();
      stopHost = undefined;
      frame?.remove();
      frame = undefined;
      resolve(result);
    }

    function onAbort(): void {
      complete(settled(job));
    }

    function hear(event: TestEvent): void {
      if (event.type === "collected") {
        collect(event.tests);
        options.onUpdate?.(rebuild(job));
        return;
      }
      if (event.type === "started" || event.type === "finished") {
        const id = `${path}::${event.id}`;
        const node = job.byId.get(id);
        if (node === undefined) return;
        job.byId.set(
          id,
          event.type === "started"
            ? { ...node, status: "running" }
            : {
                ...node,
                status: event.status,
                ...(event.duration === undefined ? {} : { duration: event.duration }),
                ...(event.failure === undefined ? {} : { failure: failureOf(event.failure) }),
              },
        );
        options.onUpdate?.(rebuild(job));
        return;
      }
      if (event.error === undefined) {
        complete(settled(job));
        return;
      }
      const errors = server.status().tests.filter((one) => one.severity === "error");
      const ownErrors = errors.filter((one) => one.location.uri === path);
      const problems = ownErrors.length > 0 ? ownErrors : errors;
      const first = problems[0];
      complete(
        settled(
          job,
          first === undefined
            ? failureOf(event.error)
            : {
                message: problems
                  .map((one) => `${one.location.uri}:${String(one.location.line)}: ${one.message}`)
                  .join("\n"),
                location: locationOfProblem(first),
              },
        ),
      );
    }

    const testsService: PreviewService = (args) => {
      const call = args as TestsCall;
      if (call.type === "report" && call.job === jobId) {
        hear(call.event);
      }
      return undefined;
    };

    options.signal?.addEventListener("abort", onAbort, { once: true });

    const made = document.createElement("iframe");
    made.title = "Tests";
    made.hidden = true;
    made.setAttribute("aria-hidden", "true");
    made.setAttribute("sandbox", SRCDOC_SANDBOX);
    frame = made;

    stopHost = hostSrcdocPreview({
      server,
      getFrame: () => frame,
      getToken: () => token,
      services: { ...options.services, [TESTS_SERVICE]: testsService },
      onSession(session) {
        options.console?.attach(session, "tests");
      },
    });

    made.srcdoc = html;
    document.body.append(made);
  });
}

/**
 * `TestProvider` (compatible with `workspaceTests` and `Playground`) that
 * discovers and runs JavaScript/TypeScript test files inside isolated
 * opaque-origin `srcdoc` iframes without requiring a cross-origin host.
 */
export function srcdocTestProvider(options: SrcdocTestProviderOptions): PreviewTests {
  const matches = options.matches ?? options.server.tests ?? isTestFile;
  const controllers = new Set<AbortController>();

  return {
    matches,
    discover: (path, source) => discoverTests(path, source),
    async run(path: string, run: TestRun): Promise<TestNode> {
      const controller = new AbortController();
      controllers.add(controller);
      function forwardAbort(): void {
        controller.abort();
      }
      run.signal.addEventListener("abort", forwardAbort, { once: true });
      try {
        return await runSrcdocTests({
          server: options.server,
          path,
          ...(run.only === undefined ? {} : { only: run.only }),
          signal: controller.signal,
          onUpdate: run.onUpdate,
          ...(options.console === undefined ? {} : { console: options.console }),
          ...(options.services === undefined ? {} : { services: options.services }),
        });
      } finally {
        run.signal.removeEventListener("abort", forwardAbort);
        controllers.delete(controller);
      }
    },
    dispose() {
      for (const controller of controllers) controller.abort();
      controllers.clear();
    },
  };
}
