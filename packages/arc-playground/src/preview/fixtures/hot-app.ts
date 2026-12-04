import type { VirtualFsTree } from "@barqjs/arc-workbench";

/**
 * A React app for live reload: a counter whose state an edit must keep, a
 * module that accepts its own updates with `import.meta.hot`, one the entry
 * accepts as a dependency, one nothing accepts, an imported and a linked
 * stylesheet, and a worker with a module of its own.
 */
export const HOT_APP: VirtualFsTree = {
  "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="/src/linked.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
  "package.json": `{
  "name": "hot-app",
  "private": true,
  "type": "module",
  "dependencies": { "react": "19.3.1", "react-dom": "19.3.1" }
}
`,
  "tsconfig.json": `{ "compilerOptions": { "jsx": "react-jsx", "strict": true } }
`,
  src: {
    "main.tsx": `import { createRoot } from "react-dom/client";

import { App } from "./App";
import { value } from "./dep";
import { setting } from "./config";
import "./ticker";
import "./app.css";

declare global {
  interface Window {
    depValue: number;
    setting: string;
    workerSaid: string;
  }
}

console.log("main ran");
window.depValue = value;
window.setting = setting;
import.meta.hot?.accept("./dep", (next) => {
  window.depValue = (next as { value: number }).value;
});

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
worker.onmessage = (event: MessageEvent<string>) => {
  window.workerSaid = event.data;
};

createRoot(document.getElementById("root")!).render(<App />);
`,
    "App.tsx": `import { useState } from "react";

import { Counter } from "./Counter";
import { label } from "./label";

export function App() {
  const [text, setText] = useState("typed");
  return (
    <main>
      <input id="text" value={text} onChange={(event) => setText(event.currentTarget.value)} />
      <Counter />
      <p id="label">{label}</p>
    </main>
  );
}
`,
    "Counter.tsx": `import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button id="count" onClick={() => setCount((now) => now + 1)}>
      Count: {count}
    </button>
  );
}
`,
    "label.ts": `export const label = "first label";
`,
    "dep.ts": `export const value = 1;
`,
    "config.ts": `export const setting = "first";
`,
    "ticker.ts": `declare global {
  interface Window {
    ticker: { version: number; runs: number; disposed: number };
    accepted: number;
  }
}

export const version = 1;
const data = import.meta.hot?.data as { runs?: number; disposed?: number } | undefined;
const runs = (data?.runs ?? 0) + 1;
if (import.meta.hot !== undefined && data !== undefined) {
  data.runs = runs;
  import.meta.hot.dispose((kept) => {
    kept.disposed = ((kept.disposed as number | undefined) ?? 0) + 1;
  });
  import.meta.hot.accept((next) => {
    window.accepted = (next as { version: number }).version;
  });
}
window.ticker = { version, runs, disposed: data?.disposed ?? 0 };
`,
    "app.css": `#label { color: rgb(255, 0, 0); }
`,
    "linked.css": `body { background-color: rgb(255, 255, 255); }
`,
    "worker.ts": `import { greeting } from "./greeting";

self.postMessage(greeting);
`,
    "greeting.ts": `export const greeting = "hello from the worker";
`,
  },
};
