import type { VirtualFsTree } from "@barqjs/arc-workbench";

/** A 1x1 PNG, kept as bytes: binary files travel through projects and ZIPs as they are. */
const PIXEL = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  ),
  (char) => char.charCodeAt(0),
);

export const RATES: VirtualFsTree = {
  "rates.calc": `# Interest on a deposit. Run a line in the REPL, or the checks in Tests.
let rate = 0.035
let years = 10
let grown = 1000 * (1 + rate) ^ years
print grown
check grown == 1000 * 1.035 ^ 10
check rate * 100 == 3.5
check years == 12
`,
  "index.html": `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Rates</title></head>
  <body>
    <img src="/pixel.png" alt="" width="16" height="16" />
    <h1>Rates</h1>
    <p id="grown"></p>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  "pixel.png": PIXEL,
  src: {
    "rates.ts": `export function grow(amount: number, rate: number, years: number): number {
  return amount * (1 + rate) ** years;
}

export function cents(amount: number): number {
  return Math.round(amount * 100) / 100;
}
`,
    "main.ts": `import { cents, grow } from "./rates";

const shown = document.getElementById("grown")!;
shown.textContent = \`1000 at 3.5% for 10 years: \${cents(grow(1000, 0.035, 10))}\`;
console.log("rendered", { grown: grow(1000, 0.035, 10) });
`,
    "rates.test.ts": `import { describe, expect, test } from "vitest";
import { cents, grow } from "./rates";

describe("grow", () => {
  test("compounds once a year", () => {
    expect(cents(grow(1000, 0.035, 10))).toBe(1410.6);
  });

  test("keeps the amount with no rate", () => {
    expect(grow(250, 0, 5)).toBe(250);
  });
});

test("rounds to cents", () => {
  // Fails on purpose: the Tests view links its failure to this line.
  expect(cents(1.005)).toEqual(1.01);
});
`,
  },
};

export const SCRATCH: VirtualFsTree = {
  "scratch.calc": "let a = 6\nlet b = 7\nprint a * b\ncheck a * b == 42\n",
};
