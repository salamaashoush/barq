import { describe, expect as bunExpect, test } from "bun:test";

import { AssertionError, expect } from "./expect.ts";

interface Command {
  status?: string;
}

interface Succeeds {
  toSucceed(): void;
}

function fails(run: () => unknown): AssertionError {
  try {
    run();
  } catch (error) {
    if (error instanceof AssertionError) return error;
    throw error;
  }
  throw new Error("it held");
}

describe("the preview's expect", () => {
  test("holds what holds and says what it wanted of what does not", () => {
    expect({ a: 1, list: [1, new Map([["k", 2n]])] }).toEqual({
      a: 1,
      list: [1, new Map([["k", 2n]])],
    });
    expect([1, 2, 3]).toContain(2);
    expect("hello").toMatch(/ell/);
    expect({ a: { b: 1 } }).toHaveProperty("a.b", 1);
    expect({ a: 1, b: 2 }).toMatchObject({ a: 1 });
    expect(() => {
      throw new TypeError("bad input");
    }).toThrow("bad");
    expect(1).not.toBe(2);
    expect({ id: 7, name: "x" }).toEqual({
      id: expect.any(Number),
      name: expect.stringContaining("x"),
    });
    const failure = fails(() => expect({ total: 7 }).toEqual({ total: 3 }));
    bunExpect(failure.message).toContain("to equal");
    bunExpect(failure.expected).toContain("total: 3");
    bunExpect(failure.actual).toContain("total: 7");
    bunExpect(fails(() => expect({ a: undefined }).toStrictEqual({})).message).toContain(
      "strictly",
    );
  });

  test("waits on promises and takes a domain's own matchers", async () => {
    await expect(Promise.resolve(3)).resolves.toBe(3);
    await expect(Promise.reject(new Error("nope"))).rejects.toThrow("nope");
    expect.extend({
      toSucceed(received) {
        const ok = (received as Command).status === "success";
        return {
          pass: ok,
          message: () => `expected the command ${this.isNot ? "not " : ""}to succeed`,
        };
      },
    });
    (expect({ status: "success" }) as unknown as Succeeds).toSucceed();
    bunExpect(
      fails(() => (expect({ status: "failure" }) as unknown as Succeeds).toSucceed()).message,
    ).toBe("expected the command to succeed");
  });
});
