import type { VirtualFsTree } from "@barqjs/arc-workbench";

const MAIN = `import { thrower } from "./boom";

const state = { count: 1, nested: { deep: { deeper: { deepest: 1 } } }, list: [1, "two", { three: 3 }] };
console.log("plain", 42, true, null, undefined, 10n, Symbol("s"));
console.log(state);
console.info("info line");
console.warn("warn line");
console.error("error line");
console.debug("debug line");
console.log("%cstyled%c and %s %d%%", "color: red; font-weight: bold", "", "text", 7.9);
console.group("outer");
console.log("inside");
console.groupCollapsed("inner");
console.log("deeper");
console.groupEnd();
console.groupEnd();
console.log("after groups");
console.count();
console.count();
console.count("named");
console.countReset("missing");
console.time("timer");
console.timeEnd("timer");
console.timeEnd("timer");
console.table([{ a: 1, b: "x" }, { a: 2, c: true }]);
console.assert(1 > 2, "math is", "broken");
console.assert(true, "never shown");
console.trace("traced");
console.dir({ dir: 1 });
for (let i = 0; i < 3; i++) console.log("again");
console.log(new Map([["k", 1]]), new Set([1, 2]), [1, 2, 3], function named(a: number, b: number) { return a + b; }, document.body);
state.count = 2;
Object.assign(window, { state });

new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
new Worker("/src/classic.js");
const plain = new Worker(new URL("./plain.ts", import.meta.url), { type: "module" });
plain.onmessage = (event: MessageEvent<number>) => console.log("plain worker answered", event.data);
plain.postMessage(21);
new Worker(URL.createObjectURL(new Blob(['console.log("from a blob")'], { type: "text/javascript" })));
void fetch("/missing.txt");
void Promise.reject(new Error("rejected on purpose"));
setTimeout(() => thrower(), 0);
`;

const BOOM = `export function thrower(): void {
  const value: { x?: { y: number } } = {};
  // The next line throws.
  console.log(value.x!.y);
}
`;

const WORKER = `import { add } from "./math";

console.log("worker says", add(1, 2), { from: "worker" });
new Worker(new URL("./nested.ts", import.meta.url), { type: "module" });
setTimeout(() => {
  throw new Error("worker failed");
}, 0);
`;

/** An app that calls every console method, starts module, classic, nested and blob workers, and fails in three ways. */
export const CONSOLE_APP: VirtualFsTree = {
  "index.html": `<!doctype html>
<html>
  <head><title>Console</title></head>
  <body>
    <main id="app"></main>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  src: {
    "main.ts": MAIN,
    "boom.ts": BOOM,
    "worker.ts": WORKER,
    "nested.ts": 'console.log("nested worker", self.name === "");\n',
    "plain.ts":
      'self.onmessage = (event: MessageEvent<number>) => {\n  console.log("plain worker got", event.data);\n  self.postMessage(event.data * 2);\n};\n',
    "classic.js": 'console.log("classic worker", typeof importScripts);\n',
    "math.ts": "export const add = (a: number, b: number): number => a + b;\n",
  },
};

/** An app whose second script imports a package that throws while it is evaluated. */
export function explodingApp(range: string): VirtualFsTree {
  return {
    "index.html": `<!doctype html>
<html>
  <head><title>Explodes</title></head>
  <body>
    <script type="module" src="/src/main.ts"></script>
    <script type="module" src="/src/uses.ts"></script>
  </body>
</html>
`,
    "package.json": JSON.stringify(
      { name: "explodes-app", dependencies: { explodes: range } },
      null,
      2,
    ),
    src: {
      "main.ts": 'console.log("main ran");\n',
      "uses.ts": 'import { ok } from "explodes";\nconsole.log("never", ok);\n',
    },
  };
}
