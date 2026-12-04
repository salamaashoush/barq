import type { VirtualFsTree } from "@barqjs/arc-workbench";

/**
 * A small React app for live reload: a counter and a note whose state an
 * edit keeps, a stylesheet that swaps in place, and a clock that stops its
 * timer through `import.meta.hot` before its next version starts one.
 */
export const PULSE: VirtualFsTree = {
  "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Pulse</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
  "package.json": `{
  "name": "pulse",
  "private": true,
  "type": "module",
  "dependencies": {
    "react": "19.2.0",
    "react-dom": "19.2.0"
  }
}
`,
  "tsconfig.json": `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "types": ["vite/client"]
  }
}
`,
  src: {
    "main.tsx": `import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./clock";
import "./styles.css";

console.info("Pulse started");
createRoot(document.getElementById("root")!).render(<App />);
`,
    "App.tsx": `import { useState } from "react";

import { Counter } from "./Counter";

export function App() {
  const [note, setNote] = useState("Click the button, then edit Counter.tsx");
  return (
    <main className="card">
      <h1>Pulse</h1>
      <Counter />
      <label>
        Note
        <input value={note} onChange={(event) => setNote(event.currentTarget.value)} />
      </label>
      <p className="clock">
        Up for <output id="clock">0</output> s
      </p>
    </main>
  );
}
`,
    "Counter.tsx": `import { useState } from "react";

// Change the label or the step: the count stays where it is.
export function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button className="counter" onClick={() => setCount((now) => now + 1)}>
      Clicked {count} times
    </button>
  );
}
`,
    "clock.ts": `// Each version of this module starts a timer; the old one stops first.
const started = (import.meta.hot?.data.started as number | undefined) ?? Date.now();
const timer = setInterval(() => {
  const output = document.getElementById("clock");
  if (output !== null) output.textContent = String(Math.round((Date.now() - started) / 1000));
}, 1000);

if (import.meta.hot) {
  import.meta.hot.data.started = started;
  import.meta.hot.dispose(() => clearInterval(timer));
  import.meta.hot.accept();
}
`,
    "styles.css": `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  font: 15px/1.5 system-ui, sans-serif;
  background: #f4f1ea;
  color: #1f2328;
}

.card {
  display: grid;
  gap: 12px;
  padding: 24px 28px;
  border-radius: 8px;
  background: #ffffff;
  box-shadow: 0 2px 12px rgb(0 0 0 / 0.08);
}

h1 {
  margin: 0;
  font-size: 20px;
}

.counter {
  font: inherit;
  padding: 8px 14px;
  border: 0;
  border-radius: 6px;
  background: #2f6feb;
  color: #ffffff;
  cursor: pointer;
}

label {
  display: grid;
  gap: 4px;
}

input {
  font: inherit;
  padding: 6px 8px;
}

.clock {
  margin: 0;
  color: #57606a;
}
`,
  },
};
