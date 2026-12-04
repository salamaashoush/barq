import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import { PREVIEW_SANDBOX, hostPreview } from "../../preview/host.ts";
import { PREVIEW_COMPILER } from "../../preview/protocol.ts";
import { previewServer } from "../../preview/server.ts";
import { LOCK_FILE } from "../lock.ts";

const params = new URLSearchParams(location.search);
const origin = params.get("origin") ?? "";
const registry = params.get("registry") ?? "";
const SAVED_LOCK = "npm-host:lock";

/** Built at run time, so the compiler leaves it as it is. */
const REACT_URL = `const reactUrl = ["", "@deps", "react@19.2.0", "index.js"].join("/");\n`;

const MAIN = `import * as React from "react";
import { jsx } from "react/jsx-runtime";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { button } from "styled-kit";
import "styled-kit/styles.css";
import { add, wasmUrl } from "wasm-kit";

const host = window.parent !== window ? window.parent : window.opener;
${REACT_URL}
const query = useQuery({ initialData: 1 });
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const fromWorker = await new Promise((resolve) => {
  worker.onmessage = (event) => resolve(event.data);
  worker.onerror = (event) => resolve("error: " + event.message);
});
const probe = document.createElement("button");
probe.className = button;
document.body.append(probe);
await document.fonts.load("16px Kit").catch(() => {});
host.postMessage({
  type: "app-result",
  result: {
    sameReact: query.react === React.instance,
    jsxSameReact: jsx("a", {}).owner === React.instance,
    version: React.version,
    mode: React.mode,
    client: new QueryClient().id,
    date: format(0),
    wasm: await add(2, 40),
    wasmUrl,
    buttonColor: getComputedStyle(probe).color,
    reactAt: (await import(reactUrl)) === React ? reactUrl : "elsewhere",
    worker: fromWorker,
    modules: performance.getEntriesByType("resource").map((entry) => new URL(entry.name).pathname),
  },
}, "*");
`;

const WORKER = `import * as React from "react";
import { useQuery } from "@tanstack/react-query";
${REACT_URL}
self.postMessage({
  version: React.version,
  sameReact: useQuery({ initialData: 0 }).react === React.instance,
  reactAt: (await import(reactUrl)) === React ? reactUrl : "elsewhere",
});
`;

const fs = virtualFs({
  "package.json": `${JSON.stringify(
    {
      name: "npm-probe",
      private: true,
      type: "module",
      dependencies: {
        react: "19.2.0",
        "@tanstack/react-query": "~5.59.0",
        "date-fns": "^3.0.0",
        "styled-kit": "^1.0.0",
        "wasm-kit": "0.3.0",
      },
    },
    null,
    2,
  )}\n`,
  "index.html":
    '<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/src/main.ts"></script></body></html>',
  src: { "main.ts": MAIN, "worker.ts": WORKER },
});
const saved = localStorage.getItem(SAVED_LOCK);
if (saved !== null) fs.write(LOCK_FILE, saved);
fs.onChange((change) => {
  if (change.path === LOCK_FILE) localStorage.setItem(SAVED_LOCK, fs.read(LOCK_FILE) ?? "");
});

const server = previewServer({
  fs,
  wasmURL: origin + PREVIEW_COMPILER,
  idleMs: 50,
  npm: { registry },
});
const results: unknown[] = [];

interface AppMessage {
  type?: string;
  result?: unknown;
}

window.addEventListener("message", (event: MessageEvent<AppMessage>) => {
  if (event.origin === origin && event.data.type === "app-result") results.push(event.data.result);
});

hostPreview({ server, origin });
const frame = document.createElement("iframe");
frame.sandbox.value = PREVIEW_SANDBOX;
frame.src = `${origin}/`;
document.body.append(frame);

Object.assign(window, {
  preview: {
    results,
    status: () => server.status(),
    lock: () => fs.read(LOCK_FILE),
  },
});
