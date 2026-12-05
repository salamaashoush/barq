import { equals, format, type Matcher, type MatcherResult } from "./expect.ts";

type Implementation = (...args: never[]) => unknown;

/** One call's outcome: what it returned or threw. */
export interface MockResult {
  type: "return" | "throw";
  value: unknown;
}

export interface MockState {
  calls: unknown[][];
  results: MockResult[];
}

interface Compared {
  expected: unknown;
  actual: unknown;
}

/** A function that records its calls, as `vi.fn()` makes. */
export interface MockFunction<T extends Implementation = Implementation> {
  (...args: Parameters<T>): ReturnType<T>;
  readonly mock: MockState;
  mockImplementation(run: T): MockFunction<T>;
  mockImplementationOnce(run: T): MockFunction<T>;
  mockReturnValue(value: ReturnType<T>): MockFunction<T>;
  mockReturnValueOnce(value: ReturnType<T>): MockFunction<T>;
  mockResolvedValue(value: Awaited<ReturnType<T>>): MockFunction<T>;
  mockRejectedValue(value: unknown): MockFunction<T>;
  mockClear(): MockFunction<T>;
  mockReset(): MockFunction<T>;
  mockRestore(): void;
}

const MOCK = Symbol.for("barq-tests:mock");
const made = new Set<MockFunction>();

function fn<T extends Implementation>(implementation?: T, restore?: () => void): MockFunction<T> {
  let base: Implementation | undefined = implementation;
  const once: Implementation[] = [];
  const state: MockState = { calls: [], results: [] };
  const mock = function (this: unknown, ...args: unknown[]): unknown {
    state.calls.push(args);
    const run = once.shift() ?? base;
    try {
      const value =
        run === undefined ? undefined : (run as (...given: unknown[]) => unknown).apply(this, args);
      state.results.push({ type: "return", value });
      return value;
    } catch (error) {
      state.results.push({ type: "throw", value: error });
      throw error;
    }
  } as unknown as MockFunction<T>;
  Object.assign(mock, {
    [MOCK]: true,
    mock: state,
    mockImplementation: (run: T) => ((base = run), mock),
    mockImplementationOnce: (run: T) => (once.push(run), mock),
    mockReturnValue: (value: unknown) => ((base = () => value), mock),
    mockReturnValueOnce: (value: unknown) => (once.push(() => value), mock),
    mockResolvedValue: (value: unknown) => ((base = () => Promise.resolve(value)), mock),
    mockRejectedValue: (value: unknown) => ((base = () => Promise.reject(value)), mock),
    mockClear: () => {
      state.calls.length = 0;
      state.results.length = 0;
      return mock;
    },
    mockReset: () => {
      state.calls.length = 0;
      state.results.length = 0;
      once.length = 0;
      base = undefined;
      return mock;
    },
    mockRestore: () => {
      restore?.();
      made.delete(mock);
    },
  });
  made.add(mock);
  return mock;
}

/** Mocks as Vitest's `vi` makes them: `vi.fn()`, `vi.spyOn(object, "method")`. */
export const vi = {
  fn,
  spyOn<O extends object>(object: O, method: keyof O): MockFunction {
    const original = object[method] as unknown as Implementation;
    const spy = fn(
      function (this: unknown, ...args: never[]) {
        return (original as (...given: unknown[]) => unknown).apply(this, args);
      },
      () => {
        object[method] = original as O[keyof O];
      },
    );
    object[method] = spy as unknown as O[keyof O];
    return spy;
  },
  isMockFunction(value: unknown): value is MockFunction {
    return typeof value === "function" && MOCK in value;
  },
  clearAllMocks(): void {
    for (const one of made) one.mockClear();
  },
  resetAllMocks(): void {
    for (const one of made) one.mockReset();
  },
  restoreAllMocks(): void {
    for (const one of made) one.mockRestore();
  },
};

function calls(received: unknown): unknown[][] {
  if (!vi.isMockFunction(received))
    throw new TypeError(`${format(received)} is not a mock function`);
  return received.mock.calls;
}

function outcome(pass: boolean, message: () => string, compared?: Compared): MatcherResult {
  return { pass, message, ...compared };
}

/** The matchers that read a mock's calls. */
export const mockMatchers: Readonly<Record<string, Matcher>> = {
  toHaveBeenCalled(this, received) {
    const count = calls(received).length;
    return outcome(
      count > 0,
      () =>
        `expected the mock ${this.isNot ? "not " : ""}to be called, it was called ${String(count)} times`,
    );
  },
  toHaveBeenCalledTimes(this, received, times: never) {
    const count = calls(received).length;
    return outcome(
      count === (times as number),
      () =>
        `expected the mock ${this.isNot ? "not " : ""}to be called ${String(times)} times, it was called ${String(count)}`,
      { expected: times, actual: count },
    );
  },
  toHaveBeenCalledWith(this, received, ...expected: never[]) {
    const all = calls(received);
    return outcome(
      all.some((args) => equals(args, expected)),
      () => `expected the mock ${this.isNot ? "not " : ""}to be called with ${format(expected)}`,
      { expected, actual: all.at(-1) },
    );
  },
  toHaveBeenLastCalledWith(this, received, ...expected: never[]) {
    const last = calls(received).at(-1);
    return outcome(
      last !== undefined && equals(last, expected),
      () =>
        `expected the mock's last call ${this.isNot ? "not " : ""}to be with ${format(expected)}`,
      { expected, actual: last },
    );
  },
  toHaveReturnedWith(this, received, expected: never) {
    const results = (received as MockFunction).mock.results;
    return outcome(
      results.some((one) => one.type === "return" && equals(one.value, expected)),
      () => `expected the mock ${this.isNot ? "not " : ""}to return ${format(expected)}`,
    );
  },
};
