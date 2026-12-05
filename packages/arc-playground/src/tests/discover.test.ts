import { describe, expect, test } from "bun:test";

import { discoverTests } from "./discover.ts";

describe("discoverTests", () => {
  test("nests suites and tests as written, with their lines and the runner's ids", () => {
    const source = `import { describe, it, test } from "vitest";
// test("a comment", () => {})
describe("math", () => {
  test("adds", () => {
    const text = "test('in a string')";
  });
  describe.each([[1], [2]])("with %i", (n) => {
    it.skip("waits", () => {});
  });
  test("adds", () => {});
});
test.only(\`top\`, async () => {});
`;
    const found = discoverTests("src/math.test.ts", source);
    expect(found.id).toBe("src/math.test.ts");
    expect(JSON.parse(JSON.stringify(found.children))).toEqual([
      {
        id: "src/math.test.ts::math",
        name: "math",
        location: { uri: "src/math.test.ts", line: 3 },
        children: [
          {
            id: "src/math.test.ts::math › adds",
            name: "adds",
            location: { uri: "src/math.test.ts", line: 4 },
            status: "queued",
          },
          {
            id: "src/math.test.ts::math › with %i",
            name: "with %i",
            location: { uri: "src/math.test.ts", line: 7 },
            children: [
              {
                id: "src/math.test.ts::math › with %i › waits",
                name: "waits",
                location: { uri: "src/math.test.ts", line: 8 },
                status: "queued",
              },
            ],
          },
          {
            id: "src/math.test.ts::math › adds #2",
            name: "adds",
            location: { uri: "src/math.test.ts", line: 10 },
            status: "queued",
          },
        ],
      },
      {
        id: "src/math.test.ts::top",
        name: "top",
        location: { uri: "src/math.test.ts", line: 12 },
        status: "queued",
      },
    ]);
  });
});
