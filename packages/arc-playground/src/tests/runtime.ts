/**
 * The preview's test runner, served from the preview origin as an ES module
 * (`PREVIEW_TESTS`). A test file imports it as `vitest` or `@rstest/core`;
 * the tests page imports it to start a worker per file, and that worker to
 * run the file and report each test to the playground.
 */

import { parseStack } from "../preview/hook.ts";
import {
  PREVIEW_BRIDGE_KEY,
  PREVIEW_TESTS,
  PREVIEW_TESTS_WORKER,
  type PreviewBridge,
  type RawFrame,
} from "../preview/protocol.ts";
import { AssertionError, expect, format, takeAssertionCount } from "./expect.ts";
import { type MockFunction, mockMatchers, vi } from "./mock.ts";
import {
  type CollectedTest,
  type FinishedMessage,
  type RawFailure,
  type RunMessage,
  type RunOrder,
  TESTS_SERVICE,
  type TestEvent,
  type TestMode,
  type TestOrder,
  type TestsCall,
} from "./protocol.ts";

export { expect, vi };
export type { MockFunction };

expect.extend(mockMatchers);

const DEFAULT_TIMEOUT_MS = 5000;

type Awaitable<T> = T | Promise<T>;
type Hook = () => Awaitable<unknown>;
/** The test a context belongs to. */
export interface TestTask {
  id: string;
  name: string;
}
export type TestContext = Record<string, unknown> & {
  task: TestTask;
  expect: typeof expect;
  onTestFinished: (run: Hook) => void;
  skip: () => never;
};
type TestFunction = (context: TestContext) => Awaitable<unknown>;
type FixtureScope = "test" | "file" | "worker";
type FixtureFunction = (
  context: Record<string, unknown>,
  use: (value: unknown) => Promise<void>,
) => Promise<void>;
type FixtureDefinition = unknown;
interface Fixture {
  setup: FixtureFunction | undefined;
  value?: unknown;
  scope: FixtureScope;
}
type Fixtures = ReadonlyMap<string, Fixture>;
/** A test's time limit in milliseconds, or Vitest's options object holding it. */
type Timeout = number | TimeoutOptions;
interface TimeoutOptions {
  timeout?: number;
}
interface FixtureOptions {
  scope?: FixtureScope;
}
/** A fixture's value for one test, and the rest of its setup's run. */
interface SetUp {
  value: Promise<unknown>;
  done: Promise<void>;
}
/** What a runner of another kind attaches to an error it throws: `expect` of Chai, Node's assert. */
interface Compared {
  expected?: unknown;
  actual?: unknown;
}

interface Suite {
  kind: "suite";
  id: string;
  name: string;
  parent: Suite | undefined;
  mode: TestMode;
  at: RawFrame | undefined;
  children: (Suite | Case)[];
  beforeAll: Hook[];
  afterAll: Hook[];
  beforeEach: ((context: TestContext) => Awaitable<unknown>)[];
  afterEach: ((context: TestContext) => Awaitable<unknown>)[];
}

interface Case {
  kind: "case";
  id: string;
  name: string;
  parent: Suite;
  mode: TestMode;
  at: RawFrame | undefined;
  run: TestFunction | undefined;
  fixtures: Fixtures;
  timeout: number;
}

function rootSuite(): Suite {
  return {
    kind: "suite",
    id: "",
    name: "",
    parent: undefined,
    mode: "run",
    at: undefined,
    children: [],
    beforeAll: [],
    afterAll: [],
    beforeEach: [],
    afterEach: [],
  };
}

let root = rootSuite();
let current = root;
const used = new Map<string, number>();

function idOf(parent: Suite, name: string): string {
  const base = parent.id === "" ? name : `${parent.id} › ${name}`;
  const seen = (used.get(base) ?? 0) + 1;
  used.set(base, seen);
  return seen === 1 ? base : `${base} #${String(seen)}`;
}

interface StackLimit {
  stackTraceLimit?: number;
}

/** Where the test file called into the runner: the first frame outside it. */
function callSite(): RawFrame | undefined {
  const holder = Error as StackLimit;
  const limit = holder.stackTraceLimit;
  holder.stackTraceLimit = 40;
  const stack = new Error("call site").stack;
  holder.stackTraceLimit = limit;
  return parseStack(stack).find((frame) => {
    try {
      return new URL(frame.url).pathname !== PREVIEW_TESTS;
    } catch {
      return true;
    }
  });
}

function failureOf(error: unknown): RawFailure {
  if (error instanceof Error) {
    const compared = error as Error & Compared;
    const own = error instanceof AssertionError;
    const expected = own
      ? error.expected
      : compared.expected === undefined
        ? undefined
        : format(compared.expected);
    const actual = own
      ? error.actual
      : compared.actual === undefined
        ? undefined
        : format(compared.actual);
    return {
      message: error.message,
      name: error.name,
      ...(expected === undefined ? {} : { expected }),
      ...(actual === undefined ? {} : { actual }),
      stack: parseStack(error.stack).filter((frame) => !frame.url.endsWith(PREVIEW_TESTS)),
    };
  }
  return { message: `Thrown: ${format(error)}`, stack: [] };
}

class Skipped extends Error {
  constructor() {
    super("skipped");
    this.name = "Skipped";
  }
}

function addSuite(
  name: string,
  body: (() => Awaitable<unknown>) | undefined,
  mode: TestMode,
): void {
  const suite: Suite = {
    ...rootSuite(),
    id: idOf(current, name),
    name,
    parent: current,
    mode,
    at: callSite(),
  };
  current.children.push(suite);
  if (body === undefined) return;
  const outer = current;
  current = suite;
  try {
    const answer = body();
    if (answer instanceof Promise) {
      throw new Error(`describe("${name}") has an async body: register tests synchronously.`);
    }
  } finally {
    current = outer;
  }
}

function addCase(
  name: string,
  run: TestFunction | undefined,
  mode: TestMode,
  fixtures: Fixtures,
  timeout: Timeout | undefined,
): void {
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

/** `%s`, `%d`, `%i`, `%f`, `%j`, `%o`, `%#` and `$name` in a `.each` title. */
function eachTitle(title: string, row: unknown, index: number): string {
  const values = Array.isArray(row) ? [...row] : [row];
  let out = title.replace(/%([sdifjo#%])/g, (_, kind: string) => {
    if (kind === "%") return "%";
    if (kind === "#") return String(index);
    const value = values.shift();
    if (kind === "d" || kind === "i") return String(Math.trunc(Number(value)));
    if (kind === "f") return String(Number(value));
    if (kind === "s") return typeof value === "string" ? value : format(value);
    return format(value);
  });
  if (row !== null && typeof row === "object" && !Array.isArray(row)) {
    out = out.replace(/\$([A-Za-z_][\w.]*)/g, (whole, path: string) => {
      let at: unknown = row;
      for (const key of path.split(".")) at = (at as Record<string, unknown> | undefined)?.[key];
      return at === undefined ? whole : typeof at === "string" ? at : format(at);
    });
  }
  return out;
}

export interface TestApi {
  (name: string, run?: TestFunction, timeout?: Timeout): void;
  skip: (name: string, run?: TestFunction, timeout?: number) => void;
  only: (name: string, run?: TestFunction, timeout?: number) => void;
  todo: (name: string) => void;
  skipIf: (condition: unknown) => (name: string, run?: TestFunction, timeout?: number) => void;
  runIf: (condition: unknown) => (name: string, run?: TestFunction, timeout?: number) => void;
  each: (
    table: readonly unknown[],
  ) => (name: string, run: (...args: never[]) => Awaitable<unknown>, timeout?: number) => void;
  /** A `test` whose tests get the fixtures named, as Vitest's `test.extend` does. */
  extend: (definitions: Readonly<Record<string, FixtureDefinition>>) => TestApi;
}

function fixturesFrom(
  base: Fixtures,
  definitions: Readonly<Record<string, FixtureDefinition>>,
): Fixtures {
  const out = new Map(base);
  for (const [name, definition] of Object.entries(definitions)) {
    const [given, options] = Array.isArray(definition)
      ? (definition as [unknown, FixtureOptions | undefined])
      : [definition, undefined];
    out.set(
      name,
      typeof given === "function"
        ? { setup: given as FixtureFunction, scope: options?.scope ?? "test" }
        : { setup: undefined, value: given, scope: "test" },
    );
  }
  return out;
}

function testApi(fixtures: Fixtures): TestApi {
  function make(mode: TestMode) {
    return (name: string, run?: TestFunction, timeout?: Timeout): void =>
      addCase(name, run, mode, fixtures, timeout);
  }
  return Object.assign(make("run"), {
    skip: make("skip"),
    only: make("only"),
    todo: (name: string) => addCase(name, undefined, "todo", fixtures, undefined),
    skipIf: (condition: unknown) => make(condition ? "skip" : "run"),
    runIf: (condition: unknown) => make(condition ? "run" : "skip"),
    each:
      (table: readonly unknown[]) =>
      (name: string, run: (...args: never[]) => Awaitable<unknown>, timeout?: number) => {
        table.forEach((row, index) => {
          const args = (Array.isArray(row) ? row : [row]) as never[];
          addCase(eachTitle(name, row, index), () => run(...args), "run", fixtures, timeout);
        });
      },
    extend: (definitions: Readonly<Record<string, FixtureDefinition>>) =>
      testApi(fixturesFrom(fixtures, definitions)),
  });
}

export const test: TestApi = testApi(new Map());
export const it: TestApi = test;

export interface DescribeApi {
  (name: string, body?: () => void): void;
  skip: (name: string, body?: () => void) => void;
  only: (name: string, body?: () => void) => void;
  todo: (name: string) => void;
  skipIf: (condition: unknown) => (name: string, body?: () => void) => void;
  runIf: (condition: unknown) => (name: string, body?: () => void) => void;
  each: (table: readonly unknown[]) => (name: string, body: (...args: never[]) => void) => void;
}

export const describe: DescribeApi = Object.assign(
  (name: string, body?: () => void) => addSuite(name, body, "run"),
  {
    skip: (name: string, body?: () => void) => addSuite(name, body, "skip"),
    only: (name: string, body?: () => void) => addSuite(name, body, "only"),
    todo: (name: string) => addSuite(name, undefined, "todo"),
    skipIf: (condition: unknown) => (name: string, body?: () => void) =>
      addSuite(name, body, condition ? "skip" : "run"),
    runIf: (condition: unknown) => (name: string, body?: () => void) =>
      addSuite(name, body, condition ? "run" : "skip"),
    each: (table: readonly unknown[]) => (name: string, body: (...args: never[]) => void) => {
      table.forEach((row, index) => {
        const args = (Array.isArray(row) ? row : [row]) as never[];
        addSuite(eachTitle(name, row, index), () => body(...args), "run");
      });
    },
  },
);
export const suite: DescribeApi = describe;

export function beforeAll(run: Hook): void {
  current.beforeAll.push(run);
}
export function afterAll(run: Hook): void {
  current.afterAll.push(run);
}
export function beforeEach(run: (context: TestContext) => Awaitable<unknown>): void {
  current.beforeEach.push(run);
}
export function afterEach(run: (context: TestContext) => Awaitable<unknown>): void {
  current.afterEach.push(run);
}

function collected(group: Suite): CollectedTest[] {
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

function hasOnly(group: Suite): boolean {
  return group.children.some(
    (child) => child.mode === "only" || (child.kind === "suite" && hasOnly(child)),
  );
}

function withTimeout<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${what} timed out in ${String(ms)}ms`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

interface Running {
  report: (event: TestEvent) => void;
  /** Whether a test or suite is asked for. */
  chosen: (id: string, ancestors: readonly string[], mode: TestMode) => boolean;
  /** File-scoped fixtures, set up once and torn down after the file. */
  shared: Map<string, Promise<unknown>>;
  teardowns: (() => Promise<void>)[];
}

/**
 * A fixture's value for one test: its setup runs until it calls `use`, and the
 * rest of it once the test (or, for a file's, the file) is over.
 */
function setUp(
  setup: FixtureFunction,
  context: Record<string, unknown>,
  until: Promise<void>,
): SetUp {
  let give: (value: unknown) => void = () => {};
  let fail: (error: unknown) => void = () => {};
  const value = new Promise<unknown>((resolve, reject) => {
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
    .catch((error: unknown) => {
      fail(error);
      throw error;
    });
  return { value, done };
}

async function runCase(spec: Case, running: Running, ancestors: readonly string[]): Promise<void> {
  if (
    !running.chosen(spec.id, ancestors, spec.mode) ||
    spec.mode === "skip" ||
    spec.mode === "todo"
  ) {
    running.report({ type: "finished", id: spec.id, status: "skipped" });
    return;
  }
  running.report({ type: "started", id: spec.id });
  const start = performance.now();
  let finish: () => void = () => {};
  const over = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const finished: Hook[] = [];
  const teardowns: Promise<void>[] = [];
  const context = {
    task: { id: spec.id, name: spec.name },
    expect,
    onTestFinished: (run: Hook) => finished.push(run),
    skip: () => {
      throw new Skipped();
    },
  } as TestContext;
  takeAssertionCount();
  let failure: RawFailure | undefined;
  let skipped = false;
  try {
    for (const [name, fixture] of spec.fixtures) {
      if (fixture.setup === undefined) {
        context[name] = fixture.value;
        continue;
      }
      if (fixture.scope !== "test") {
        let shared = running.shared.get(name);
        if (shared === undefined) {
          let release: () => void = () => {};
          const fileOver = new Promise<void>((resolve) => {
            release = resolve;
          });
          const made = setUp(fixture.setup, { ...context }, fileOver);
          shared = made.value;
          running.shared.set(name, shared);
          running.teardowns.push(async () => {
            release();
            await made.done;
          });
        }
        context[name] = await shared;
        continue;
      }
      const made = setUp(fixture.setup, { ...context }, over);
      teardowns.push(made.done);
      context[name] = await made.value;
    }
    const chain: Suite[] = [];
    for (let at: Suite | undefined = spec.parent; at !== undefined; at = at.parent)
      chain.unshift(at);
    for (const group of chain) for (const hook of group.beforeEach) await hook(context);
    try {
      // Called on its own, so a stack names the test's line rather than this runner's property.
      const body = spec.run;
      await withTimeout(
        Promise.resolve().then(() => body?.(context)),
        spec.timeout,
        "The test",
      );
    } finally {
      for (const group of chain.toReversed())
        for (const hook of group.afterEach) await hook(context);
      for (const hook of finished) await hook();
    }
  } catch (error) {
    if (error instanceof Skipped) skipped = true;
    else failure = failureOf(error);
  } finally {
    finish();
    try {
      await Promise.all(teardowns);
    } catch (error) {
      failure ??= failureOf(error);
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

function skipAll(group: Suite, running: Running): void {
  for (const child of group.children) {
    if (child.kind === "suite") skipAll(child, running);
    else running.report({ type: "finished", id: child.id, status: "skipped" });
  }
}

async function runSuite(
  group: Suite,
  running: Running,
  ancestors: readonly string[],
): Promise<void> {
  const inner = group.id === "" ? ancestors : [...ancestors, group.id];
  if (group.mode === "skip" || group.mode === "todo") {
    skipAll(group, running);
    return;
  }
  try {
    for (const hook of group.beforeAll) await hook();
  } catch (error) {
    const failure = failureOf(error);
    for (const child of group.children) {
      if (child.kind === "case")
        running.report({ type: "finished", id: child.id, status: "failed", failure });
      else skipAll(child, running);
    }
    return;
  }
  for (const child of group.children) {
    if (child.kind === "suite") await runSuite(child, running, inner);
    else await runCase(child, running, inner);
  }
  for (const hook of group.afterAll) await hook();
}

function bridge(): PreviewBridge | undefined {
  return (globalThis as unknown as Record<symbol, PreviewBridge | undefined>)[
    Symbol.for(PREVIEW_BRIDGE_KEY)
  ];
}

/** Imports the test file, runs what it registered and reports each test as it goes. */
async function runFile(order: RunMessage): Promise<void> {
  const reached = bridge();
  const pending: Promise<unknown>[] = [];
  function report(event: TestEvent): void {
    const call: TestsCall = { type: "report", job: order.job, event };
    pending.push(reached?.call(TESTS_SERVICE, call).catch(() => {}) ?? Promise.resolve());
  }
  root = rootSuite();
  current = root;
  used.clear();
  try {
    await import(/* @vite-ignore */ new URL(order.file, location.origin).href);
  } catch (error) {
    report({ type: "done", error: failureOf(error) });
    await Promise.all(pending);
    return;
  }
  report({ type: "collected", tests: collected(root) });
  const asked = order.only === undefined ? undefined : new Set(order.only);
  const focused = asked === undefined && hasOnly(root);
  const onlySuites = new Set<string>();
  (function mark(group: Suite): void {
    for (const child of group.children) {
      if (child.kind !== "suite") continue;
      if (child.mode === "only") onlySuites.add(child.id);
      mark(child);
    }
  })(root);
  const running: Running = {
    report,
    chosen: (id, ancestors, mode) => {
      if (asked !== undefined) return asked.has(id) || ancestors.some((one) => asked.has(one));
      if (!focused) return true;
      return mode === "only" || ancestors.some((one) => onlySuites.has(one));
    },
    shared: new Map(),
    teardowns: [],
  };
  let error: RawFailure | undefined;
  try {
    await runSuite(root, running, []);
    for (const teardown of running.teardowns) await teardown();
  } catch (thrown) {
    error = failureOf(thrown);
  }
  report(error === undefined ? { type: "done" } : { type: "done", error });
  await Promise.all(pending);
}

interface WorkerScope {
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
  postMessage(message: unknown, transfer: Transferable[]): void;
}

/** In the worker the tests page starts: waits for its file, runs it once and says so. */
export function serveTestWorker(): void {
  const scope = globalThis as unknown as WorkerScope;
  scope.addEventListener("message", (event) => {
    const data = event.data as Partial<RunMessage> | null;
    if (data?.type !== "barq-tests:run") return;
    void runFile(data as RunMessage).finally(() => {
      const message: FinishedMessage = { type: "barq-tests:finished" };
      scope.postMessage(message, []);
    });
  });
}

/**
 * The tests page's own script: asks the playground for each file to run and
 * runs it in a module worker of its own, so every run starts from a fresh
 * module graph and nothing it does reaches the page.
 */
export function serveTestPage(): void {
  const reached = bridge();
  if (reached === undefined) return;
  const workers = new Map<number, Worker>();
  function report(job: number, event: TestEvent): void {
    const call: TestsCall = { type: "report", job, event };
    void reached?.call(TESTS_SERVICE, call).catch(() => {});
  }
  function start(order: RunOrder): void {
    const worker = new Worker(PREVIEW_TESTS_WORKER, {
      type: "module",
      name: order.file.slice(order.file.lastIndexOf("/") + 1),
    });
    workers.set(order.job, worker);
    function end(): void {
      worker.terminate();
      workers.delete(order.job);
    }
    worker.addEventListener("message", (event: MessageEvent<unknown>) => {
      if ((event.data as Partial<FinishedMessage> | null)?.type === "barq-tests:finished") end();
    });
    worker.addEventListener("error", (event: ErrorEvent) => {
      event.preventDefault();
      report(order.job, {
        type: "done",
        error: { message: event.message || "The test worker did not start.", stack: [] },
      });
      end();
    });
    const message: RunMessage = {
      type: "barq-tests:run",
      job: order.job,
      file: order.file,
      ...(order.only === undefined ? {} : { only: order.only }),
    };
    worker.postMessage(message, []);
  }
  void (async () => {
    for (;;) {
      let order: TestOrder;
      try {
        order = (await reached.call(TESTS_SERVICE, {
          type: "next",
        } satisfies TestsCall)) as TestOrder;
      } catch {
        return;
      }
      if (order.type === "stop") {
        workers.get(order.job)?.terminate();
        workers.delete(order.job);
      } else start(order);
    }
  })();
}
