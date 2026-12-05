/**
 * `expect` as Vitest and Jest write it, for tests that run in the preview: the
 * usual matchers, `.not`, `.resolves` and `.rejects`, asymmetric matchers,
 * and `expect.extend` for a domain's own (`toSucceed`, `toEmit`).
 */

const ASYMMETRIC = Symbol.for("barq-tests:asymmetric");

export interface Asymmetric {
  readonly [ASYMMETRIC]: true;
  matches(actual: unknown): boolean;
  toString(): string;
}

function isAsymmetric(value: unknown): value is Asymmetric {
  return typeof value === "object" && value !== null && ASYMMETRIC in value;
}

function asymmetric(name: string, matches: (actual: unknown) => boolean): Asymmetric {
  return { [ASYMMETRIC]: true, matches, toString: () => name };
}

/** What an assertion wanted and what it got. */
interface Compared {
  expected: unknown;
  actual: unknown;
}

interface Named {
  name?: string;
}

interface Lengthy {
  length?: unknown;
}

interface Thrown {
  threw: boolean;
  error: unknown;
}

/** How a matcher prints values in its message. */
export interface MatcherUtils {
  stringify: (value: unknown) => string;
  printReceived: (value: unknown) => string;
  printExpected: (value: unknown) => string;
}

/** An assertion that did not hold, with what it wanted and what it got as text for a diff. */
export class AssertionError extends Error {
  readonly expected: string | undefined;
  readonly actual: string | undefined;
  constructor(message: string, compared?: Compared) {
    super(message);
    this.name = "AssertionError";
    this.expected = compared === undefined ? undefined : format(compared.expected);
    this.actual = compared === undefined ? undefined : format(compared.actual);
  }
}

const INDENT = "  ";

/** A value as a test's failure prints it: JSON-like, keys sorted as written, cycles marked. */
export function format(value: unknown, depth = 0, seen: Set<object> = new Set()): string {
  if (isAsymmetric(value)) return value.toString();
  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "bigint") return `${value.toString()}n`;
  if (typeof value === "number") return Object.is(value, -0) ? "-0" : String(value);
  if (typeof value === "undefined" || typeof value === "boolean" || value === null) {
    return String(value);
  }
  if (typeof value === "symbol") return value.toString();
  if (typeof value === "function") {
    return `[Function${value.name === "" ? "" : ` ${value.name}`}]`;
  }
  if (value instanceof Date)
    return `Date(${Number.isNaN(value.getTime()) ? "Invalid" : value.toISOString()})`;
  if (value instanceof RegExp) return value.toString();
  if (value instanceof Error) return `[${value.name}: ${value.message}]`;
  if (seen.has(value)) return "[Circular]";
  if (depth > 6) return Array.isArray(value) ? "[Array]" : "[Object]";
  seen.add(value);
  const pad = INDENT.repeat(depth + 1);
  const end = INDENT.repeat(depth);
  try {
    if (Array.isArray(value) || ArrayBuffer.isView(value)) {
      const items = Array.from(value as ArrayLike<unknown>, (item) =>
        format(item, depth + 1, seen),
      );
      const name = Array.isArray(value) ? "" : `${value.constructor.name} `;
      return items.length === 0
        ? `${name}[]`
        : `${name}[\n${items.map((one) => `${pad}${one},`).join("\n")}\n${end}]`;
    }
    if (value instanceof Map) {
      const items = [...value].map(
        ([key, one]) => `${pad}${format(key, depth + 1, seen)} => ${format(one, depth + 1, seen)},`,
      );
      return items.length === 0 ? "Map {}" : `Map {\n${items.join("\n")}\n${end}}`;
    }
    if (value instanceof Set) {
      const items = [...value].map((one) => `${pad}${format(one, depth + 1, seen)},`);
      return items.length === 0 ? "Set {}" : `Set {\n${items.join("\n")}\n${end}}`;
    }
    const prototype = Object.getPrototypeOf(value) as object | null;
    const name =
      prototype === null || prototype === Object.prototype
        ? ""
        : `${(prototype.constructor as Named | undefined)?.name ?? "Object"} `;
    const keys = Object.keys(value);
    const items = keys.map(
      (key) =>
        `${pad}${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${format((value as Record<string, unknown>)[key], depth + 1, seen)},`,
    );
    return items.length === 0 ? `${name}{}` : `${name}{\n${items.join("\n")}\n${end}}`;
  } finally {
    seen.delete(value);
  }
}

function ownKeys(value: object): string[] {
  return Object.keys(value);
}

/**
 * Deep equality as `toEqual` means it: same structure and values, a
 * property holding `undefined` equal to one missing; `strict` is
 * `toStrictEqual`'s, where they differ and so do classes.
 */
export function equals(
  a: unknown,
  b: unknown,
  strict = false,
  seen = new Map<object, object>(),
): boolean {
  if (isAsymmetric(b)) return b.matches(a);
  if (isAsymmetric(a)) return a.matches(b);
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (seen.get(a) === b) return true;
  seen.set(a, b);
  if (strict && Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && Object.is(a.getTime(), b.getTime());
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return a instanceof RegExp && b instanceof RegExp && a.toString() === b.toString();
  }
  if (a instanceof Error && b instanceof Error) {
    return a.name === b.name && a.message === b.message;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false;
    for (const [key, one] of a) {
      if (!b.has(key) || !equals(one, b.get(key), strict, seen)) return false;
    }
    return true;
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set && b instanceof Set) || a.size !== b.size) return false;
    for (const one of a) {
      if (!b.has(one) && ![...b].some((other) => equals(one, other, strict, seen))) return false;
    }
    return true;
  }
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!(ArrayBuffer.isView(a) && ArrayBuffer.isView(b))) return false;
    const left = a as unknown as ArrayLike<unknown>;
    const right = b as unknown as ArrayLike<unknown>;
    if (left.length !== right.length) return false;
    for (let at = 0; at < left.length; at++) if (!Object.is(left[at], right[at])) return false;
    return true;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...ownKeys(left), ...ownKeys(right)]);
  for (const key of keys) {
    const inLeft = Object.hasOwn(left, key);
    const inRight = Object.hasOwn(right, key);
    if (strict && inLeft !== inRight) return false;
    if (!equals(left[key], right[key], strict, seen)) return false;
  }
  return true;
}

/** Whether `actual` holds everything `expected` names, as `toMatchObject` means it. */
function containsObject(actual: unknown, expected: unknown): boolean {
  if (isAsymmetric(expected)) return expected.matches(actual);
  if (typeof expected !== "object" || expected === null) return equals(actual, expected);
  if (typeof actual !== "object" || actual === null) return false;
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((one, at) => containsObject(actual[at], one))
    );
  }
  return Object.keys(expected).every(
    (key) =>
      key in actual &&
      containsObject(
        (actual as Record<string, unknown>)[key],
        (expected as Record<string, unknown>)[key],
      ),
  );
}

function propertyPath(path: string | readonly (string | number)[]): (string | number)[] {
  if (typeof path !== "string") return [...path];
  return path
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter((one) => one !== "");
}

/** What `this` is inside a matcher, as Vitest gives it. */
export interface MatcherContext {
  isNot: boolean;
  promise: "" | "resolves" | "rejects";
  equals: (a: unknown, b: unknown) => boolean;
  utils: MatcherUtils;
}

export interface MatcherResult {
  pass: boolean;
  message: () => string;
  expected?: unknown;
  actual?: unknown;
}

export type Matcher = (
  this: MatcherContext,
  received: unknown,
  ...expected: never[]
) => MatcherResult | Promise<MatcherResult>;

const UTILS: MatcherUtils = {
  stringify: (value) => format(value),
  printReceived: (value) => format(value),
  printExpected: (value) => format(value),
};

function result(
  pass: boolean,
  message: (not: string) => string,
  compared?: Compared,
): (isNot: boolean) => MatcherResult {
  return (isNot) => ({
    pass,
    message: () => message(isNot ? "not " : ""),
    ...(compared === undefined ? {} : compared),
  });
}

type Built = (isNot: boolean) => MatcherResult;

function thrown(run: unknown): Thrown {
  if (typeof run !== "function") return { threw: false, error: undefined };
  try {
    (run as () => unknown)();
    return { threw: false, error: undefined };
  } catch (error) {
    return { threw: true, error };
  }
}

function errorMatches(error: unknown, expected: unknown): boolean {
  if (expected === undefined) return true;
  const message = error instanceof Error ? error.message : String(error);
  if (typeof expected === "string") return message.includes(expected);
  if (expected instanceof RegExp) return expected.test(message);
  if (typeof expected === "function") return error instanceof (expected as new () => unknown);
  if (expected instanceof Error) return message === expected.message;
  return containsObject(error, expected);
}

function toThrow(actual: unknown, expected?: unknown): Built {
  const { threw, error } = thrown(actual);
  return result(threw && errorMatches(error, expected), (not) =>
    threw
      ? `expected the error ${format(error instanceof Error ? error.message : error)} ${not}to match ${format(expected)}`
      : `expected the function ${not}to throw`,
  );
}

const BUILT_IN: Readonly<Record<string, (actual: unknown, ...args: never[]) => Built>> = {
  toBe: (actual, expected: unknown) =>
    result(
      Object.is(actual, expected),
      (not) => `expected ${format(actual)} ${not}to be ${format(expected)}`,
      {
        expected,
        actual,
      },
    ),
  toEqual: (actual, expected: unknown) =>
    result(
      equals(actual, expected),
      (not) => `expected ${format(actual)} ${not}to equal ${format(expected)}`,
      {
        expected,
        actual,
      },
    ),
  toStrictEqual: (actual, expected: unknown) =>
    result(
      equals(actual, expected, true),
      (not) => `expected ${format(actual)} ${not}to strictly equal ${format(expected)}`,
      { expected, actual },
    ),
  toMatchObject: (actual, expected: unknown) =>
    result(
      containsObject(actual, expected),
      (not) => `expected ${format(actual)} ${not}to match ${format(expected)}`,
      { expected, actual },
    ),
  toBeTruthy: (actual) =>
    result(Boolean(actual), (not) => `expected ${format(actual)} ${not}to be truthy`),
  toBeFalsy: (actual) => result(!actual, (not) => `expected ${format(actual)} ${not}to be falsy`),
  toBeNull: (actual) =>
    result(actual === null, (not) => `expected ${format(actual)} ${not}to be null`),
  toBeUndefined: (actual) =>
    result(actual === undefined, (not) => `expected ${format(actual)} ${not}to be undefined`),
  toBeDefined: (actual) =>
    result(actual !== undefined, (not) => `expected ${format(actual)} ${not}to be defined`),
  toBeNaN: (actual) =>
    result(Number.isNaN(actual), (not) => `expected ${format(actual)} ${not}to be NaN`),
  toBeTypeOf: (actual, type: string) =>
    result(
      typeof actual === type,
      (not) => `expected ${format(actual)} ${not}to be of type ${type}`,
    ),
  toBeInstanceOf: (actual, type: new (...args: never[]) => unknown) =>
    result(
      actual instanceof type,
      (not) => `expected ${format(actual)} ${not}to be an instance of ${type.name}`,
    ),
  toBeGreaterThan: (actual, than: number | bigint) =>
    result(
      (actual as number) > than,
      (not) => `expected ${format(actual)} ${not}to be greater than ${format(than)}`,
    ),
  toBeGreaterThanOrEqual: (actual, than: number | bigint) =>
    result(
      (actual as number) >= than,
      (not) => `expected ${format(actual)} ${not}to be at least ${format(than)}`,
    ),
  toBeLessThan: (actual, than: number | bigint) =>
    result(
      (actual as number) < than,
      (not) => `expected ${format(actual)} ${not}to be less than ${format(than)}`,
    ),
  toBeLessThanOrEqual: (actual, than: number | bigint) =>
    result(
      (actual as number) <= than,
      (not) => `expected ${format(actual)} ${not}to be at most ${format(than)}`,
    ),
  toBeCloseTo: (actual, expected: number, digits?: number) =>
    result(
      Math.abs((actual as number) - expected) < 10 ** -(digits ?? 2) / 2,
      (not) => `expected ${format(actual)} ${not}to be close to ${format(expected)}`,
    ),
  toContain: (actual, item: unknown) =>
    result(
      typeof actual === "string"
        ? actual.includes(String(item))
        : actual !== null && typeof actual === "object" && Symbol.iterator in actual
          ? [...(actual as Iterable<unknown>)].includes(item)
          : false,
      (not) => `expected ${format(actual)} ${not}to contain ${format(item)}`,
    ),
  toContainEqual: (actual, item: unknown) =>
    result(
      actual !== null &&
        typeof actual === "object" &&
        Symbol.iterator in actual &&
        [...(actual as Iterable<unknown>)].some((one) => equals(one, item)),
      (not) => `expected ${format(actual)} ${not}to contain an item equal to ${format(item)}`,
    ),
  toHaveLength: (actual, length: number) => {
    const has = (actual as Lengthy | null | undefined)?.length;
    return result(
      has === length,
      (not) => `expected length ${format(has)} ${not}to be ${format(length)}`,
      {
        expected: length,
        actual: has,
      },
    );
  },
  toHaveProperty: (actual, path: string | readonly (string | number)[], ...value: unknown[]) => {
    let at: unknown = actual;
    let found = true;
    for (const key of propertyPath(path)) {
      if (at === null || at === undefined || !(key in Object(at))) {
        found = false;
        break;
      }
      at = (at as Record<string | number, unknown>)[key];
    }
    const pass = found && (value.length === 0 || equals(at, value[0]));
    return result(
      pass,
      (not) =>
        `expected ${format(actual)} ${not}to have property ${format(path)}${value.length === 0 ? "" : ` equal to ${format(value[0])}`}`,
      value.length === 0 ? undefined : { expected: value[0], actual: at },
    );
  },
  toMatch: (actual, pattern: string | RegExp) =>
    result(
      typeof actual === "string" &&
        (typeof pattern === "string" ? actual.includes(pattern) : pattern.test(actual)),
      (not) => `expected ${format(actual)} ${not}to match ${format(pattern)}`,
    ),
  toThrow,
  toThrowError: toThrow,
};

const extended = new Map<string, Matcher>();
let assertions = 0;

/** How many assertions ran since the count was last read: a test with none still passes. */
export function takeAssertionCount(): number {
  const count = assertions;
  assertions = 0;
  return count;
}

function context(isNot: boolean, promise: MatcherContext["promise"]): MatcherContext {
  return { isNot, promise, equals: (a, b) => equals(a, b), utils: UTILS };
}

function check(outcome: MatcherResult, isNot: boolean): void {
  assertions++;
  if (outcome.pass === isNot) {
    throw new AssertionError(
      outcome.message(),
      "expected" in outcome || "actual" in outcome
        ? { expected: outcome.expected, actual: outcome.actual }
        : undefined,
    );
  }
}

/** What `expect(value)` offers: the matchers below, and any `expect.extend` added. */
export interface Assertion {
  not: Assertion;
  resolves: Assertion;
  rejects: Assertion;
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toStrictEqual(expected: unknown): void;
  toMatchObject(expected: unknown): void;
  toBeTruthy(): void;
  toBeFalsy(): void;
  toBeNull(): void;
  toBeUndefined(): void;
  toBeDefined(): void;
  toBeNaN(): void;
  toBeTypeOf(type: string): void;
  toBeInstanceOf(type: new (...args: never[]) => unknown): void;
  toBeGreaterThan(than: number | bigint): void;
  toBeGreaterThanOrEqual(than: number | bigint): void;
  toBeLessThan(than: number | bigint): void;
  toBeLessThanOrEqual(than: number | bigint): void;
  toBeCloseTo(expected: number, digits?: number): void;
  toContain(item: unknown): void;
  toContainEqual(item: unknown): void;
  toHaveLength(length: number): void;
  toHaveProperty(path: string | readonly (string | number)[], value?: unknown): void;
  toMatch(pattern: string | RegExp): void;
  toThrow(expected?: unknown): void;
  toThrowError(expected?: unknown): void;
  toHaveBeenCalled(): void;
  toHaveBeenCalledTimes(times: number): void;
  toHaveBeenCalledWith(...expected: unknown[]): void;
  toHaveBeenLastCalledWith(...expected: unknown[]): void;
  toHaveReturnedWith(expected: unknown): void;
}

function assertion(actual: unknown, isNot: boolean, promise: MatcherContext["promise"]): Assertion {
  function apply(name: string, args: unknown[]): unknown {
    function run(value: unknown): unknown {
      const own = extended.get(name);
      if (own !== undefined) {
        const answer = own.call(context(isNot, promise), value, ...(args as never[]));
        if (answer instanceof Promise) return settle(answer);
        check(answer, isNot);
        return undefined;
      }
      const builtIn = BUILT_IN[name];
      if (builtIn === undefined) throw new TypeError(`expect(...).${name} is not a matcher`);
      check(builtIn(value, ...(args as never[]))(isNot), isNot);
      return undefined;
    }
    async function settle(answer: Promise<MatcherResult>): Promise<void> {
      check(await answer, isNot);
    }
    if (promise === "") return run(actual);
    return Promise.resolve(actual).then(
      (value) => {
        if (promise === "rejects")
          throw new AssertionError(
            `expected the promise to reject, it resolved to ${format(value)}`,
          );
        return run(value);
      },
      (error: unknown) => {
        if (promise === "resolves")
          throw new AssertionError(
            `expected the promise to resolve, it rejected with ${format(error)}`,
          );
        // `rejects.toThrow` asks of the reason what `toThrow` asks of a thrown error.
        const throws = BUILT_IN[name] === toThrow && extended.get(name) === undefined;
        return run(
          throws
            ? () => {
                throw error;
              }
            : error,
        );
      },
    );
  }
  return new Proxy({} as Assertion, {
    get(_, name) {
      if (typeof name !== "string") return undefined;
      if (name === "not") return assertion(actual, !isNot, promise);
      if (name === "resolves") return assertion(actual, isNot, "resolves");
      if (name === "rejects") return assertion(actual, isNot, "rejects");
      if (name === "then") return undefined;
      return (...args: unknown[]) => apply(name, args);
    },
  });
}

export interface Expect {
  (actual: unknown): Assertion;
  extend(matchers: Readonly<Record<string, Matcher>>): void;
  any(type: unknown): Asymmetric;
  anything(): Asymmetric;
  objectContaining(expected: Readonly<Record<string, unknown>>): Asymmetric;
  arrayContaining(expected: readonly unknown[]): Asymmetric;
  stringContaining(expected: string): Asymmetric;
  stringMatching(expected: string | RegExp): Asymmetric;
}

const PRIMITIVES = new Map<unknown, string>([
  [String, "string"],
  [Number, "number"],
  [Boolean, "boolean"],
  [BigInt, "bigint"],
  [Symbol, "symbol"],
  [Function, "function"],
]);

export const expect: Expect = Object.assign((actual: unknown) => assertion(actual, false, ""), {
  extend(matchers: Readonly<Record<string, Matcher>>) {
    for (const [name, matcher] of Object.entries(matchers)) extended.set(name, matcher);
  },
  any(type: unknown) {
    const primitive = PRIMITIVES.get(type);
    return asymmetric(`Any<${(type as Named).name ?? "?"}>`, (actual) =>
      primitive === undefined
        ? actual instanceof (type as new () => unknown)
        : typeof actual === primitive || actual instanceof (type as new () => unknown),
    );
  },
  anything() {
    return asymmetric("Anything", (actual) => actual !== null && actual !== undefined);
  },
  objectContaining(expected: Readonly<Record<string, unknown>>) {
    return asymmetric(
      `ObjectContaining ${format(expected)}`,
      (actual) =>
        typeof actual === "object" &&
        actual !== null &&
        Object.keys(expected).every(
          (key) => key in actual && equals((actual as Record<string, unknown>)[key], expected[key]),
        ),
    );
  },
  arrayContaining(expected: readonly unknown[]) {
    return asymmetric(
      `ArrayContaining ${format(expected)}`,
      (actual) =>
        Array.isArray(actual) && expected.every((one) => actual.some((item) => equals(item, one))),
    );
  },
  stringContaining(expected: string) {
    return asymmetric(
      `StringContaining ${format(expected)}`,
      (actual) => typeof actual === "string" && actual.includes(expected),
    );
  },
  stringMatching(expected: string | RegExp) {
    return asymmetric(
      `StringMatching ${format(expected)}`,
      (actual) =>
        typeof actual === "string" &&
        (typeof expected === "string" ? new RegExp(expected) : expected).test(actual),
    );
  },
});
