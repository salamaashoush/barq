import type { VirtualFsTree } from "@barqjs/arc-workbench";

/** `add(a, b)` for two i32s: the smallest module that proves a `.wasm` file loads. */
export const ADD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01,
  0x7f, 0x03, 0x02, 0x01, 0x00, 0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00, 0x0a, 0x09,
  0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b,
]);

const MAIN = `import logo from "./logo.svg";
import "./app.css";
import data from "./data.json";
import { mark } from "./mark";

declare global {
  interface Window { probeRuns?: number }
}

const host = window.parent !== window ? window.parent : window.opener;

function report(result: unknown): void {
  host?.postMessage({ type: "app-result", result }, "*");
}

async function probe(): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {
    context: window.parent !== window ? "frame" : "tab",
    mark: mark(),
    origin: location.origin,
    path: location.pathname,
    moduleUrl: import.meta.url,
    answer: data.answer,
  };

  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  result.worker = await new Promise((resolve) => {
    worker.onmessage = (event) => resolve(event.data);
    worker.onerror = (event) => resolve("error: " + event.message);
  });

  const wasm = await WebAssembly.instantiateStreaming(fetch(new URL("./add.wasm", import.meta.url)));
  result.wasm = (wasm.instance.exports.add as (a: number, b: number) => number)(2, 40);

  const image = new Image();
  image.src = logo;
  await image.decode();
  result.svg = [logo, image.naturalWidth];

  const style = getComputedStyle(document.body);
  result.css = [style.getPropertyValue("--from-import").trim(), style.getPropertyValue("--from-link").trim()];

  if (window.parent !== window) {
    try {
      result.parentDocument = window.parent.document.title;
    } catch (error) {
      result.parentDocument = (error as Error).name;
    }
    try {
      result.parentStorage = String(window.parent.localStorage.length);
    } catch (error) {
      result.parentStorage = (error as Error).name;
    }
    try {
      window.top!.location.href = "about:blank#taken";
      result.topNavigation = "no error";
    } catch (error) {
      result.topNavigation = (error as Error).name;
    }
  }

  if (location.pathname === "/") {
    history.pushState({}, "", "/about?tab=1");
    result.pushed = location.pathname + location.search;
  }
  return result;
}

probe().then(report, (error) => report({ error: String(error && error.stack || error) }));
`;

/** A multi-file app with no dependencies, which reports what worked to the window that framed or opened it. */
export const PROBE_APP: VirtualFsTree = {
  "index.html": `<!doctype html>
<html>
  <head>
    <title>Probe</title>
    <link rel="stylesheet" href="/src/base.css" />
  </head>
  <body>
    <main id="app"></main>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  src: {
    "main.ts": MAIN,
    "mark.ts": 'export const mark = (): string => "first";\n',
    "worker.ts":
      'import { add } from "./math";\nself.postMessage({ sum: add(20, 22), url: import.meta.url });\n',
    "math.ts": "export const add = (a: number, b: number): number => a + b;\n",
    "data.json": '{ "answer": 42 }\n',
    "app.css": "body { --from-import: yes; }\n",
    "base.css": "body { --from-link: yes; }\n",
    "logo.svg":
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="10"/></svg>',
    "add.wasm": ADD_WASM,
  },
};
