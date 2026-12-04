import type { VirtualFsTree } from "@barqjs/arc-workbench";

/** `add(a, b)` for two i32s, as a compiled `.wasm` file. */
const ADD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x07, 0x01, 0x60, 0x02, 0x7f, 0x7f, 0x01,
  0x7f, 0x03, 0x02, 0x01, 0x00, 0x07, 0x07, 0x01, 0x03, 0x61, 0x64, 0x64, 0x00, 0x00, 0x0a, 0x09,
  0x01, 0x07, 0x00, 0x20, 0x00, 0x20, 0x01, 0x6a, 0x0b,
]);

/**
 * A small React app: routes, a worker, a `.wasm` file, an SVG, a stylesheet,
 * and npm packages at pinned versions, react-query among them, which only
 * renders when it shares the app's one React.
 */
export const ORBIT: VirtualFsTree = {
  "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Orbit</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
  "package.json": `{
  "name": "orbit",
  "private": true,
  "type": "module",
  "dependencies": {
    "@tanstack/react-query": "5.59.0",
    "date-fns": "3.6.0",
    "react": "19.2.0",
    "react-dom": "19.2.0",
    "react-router": "7.9.4"
  }
}
`,
  "tsconfig.json": `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true
  }
}
`,
  src: {
    "main.tsx": `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router";

import { App } from "./App";
import "./app.css";

const queries = new QueryClient();
console.info("Orbit %cstarted", "color: green; font-weight: bold", { routes: 4, react: "19.2.0" });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
`,
    "App.tsx": `import { NavLink, Route, Routes } from "react-router";

import logo from "./logo.svg";
import { About } from "./pages/About";
import { Home } from "./pages/Home";
import { Launches } from "./pages/Launches";
import { Primes } from "./pages/Primes";

export function App() {
  return (
    <div className="shell">
      <header className="top">
        <img src={logo} alt="" width={28} height={28} />
        <strong>Orbit</strong>
        <nav>
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/primes">Primes</NavLink>
          <NavLink to="/launches">Launches</NavLink>
          <NavLink to="/about">About</NavLink>
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/primes" element={<Primes />} />
          <Route path="/launches" element={<Launches />} />
          <Route path="/about" element={<About />} />
          <Route path="*" element={<p>Nothing lives at {location.pathname}.</p>} />
        </Routes>
      </main>
    </div>
  );
}
`,
    pages: {
      "Home.tsx": `import { useEffect, useState } from "react";

import { checkFuel } from "../lib/fuel";
import { add } from "../math/add";

const mission = {
  id: 7,
  crew: ["Ada", "Lin", "Grace"],
  launch: new Date(Date.UTC(2027, 0, 4, 9, 30)),
  stages: new Map([
    ["booster", { burn: 162 }],
    ["upper", { burn: 397 }],
  ]),
};

export function Home() {
  const [count, setCount] = useState(0);
  const [sum, setSum] = useState<number>();
  useEffect(() => {
    add(2, 40).then((value) => {
      console.debug("add.wasm answered", value);
      setSum(value);
    });
  }, []);
  return (
    <section>
      <h1>Welcome to Orbit</h1>
      <p>
        2 + 40, added by <code>src/math/add.wasm</code>: <output id="wasm">{sum ?? "..."}</output>
      </p>
      <button onClick={() => setCount((value) => value + 1)}>Pressed {count} times</button>
      <p className="actions">
        <button
          onClick={() => {
            console.log("mission", mission);
            console.table(mission.crew.map((name, seat) => ({ name, seat })));
          }}
        >
          Log the mission
        </button>
        <button onClick={() => checkFuel(count - 1)}>Check the fuel</button>
      </p>
    </section>
  );
}
`,
      "Primes.tsx": `import { useEffect, useState } from "react";

export function Primes() {
  const [primes, setPrimes] = useState<number[]>([]);
  useEffect(() => {
    const worker = new Worker(new URL("../workers/primes.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<number[]>) => setPrimes(event.data);
    worker.postMessage(24);
    return () => worker.terminate();
  }, []);
  return (
    <section>
      <h1>Primes</h1>
      <p>
        Found by a worker, <code>src/workers/primes.ts</code>, loaded from its own URL.
      </p>
      <ol className="primes">
        {primes.map((prime) => (
          <li key={prime}>{prime}</li>
        ))}
      </ol>
    </section>
  );
}
`,
      "Launches.tsx": `import { useQuery } from "@tanstack/react-query";
import { addDays, format } from "date-fns";

async function launches(): Promise<Date[]> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  const first = new Date(2027, 0, 4);
  return [0, 9, 23, 40].map((days) => addDays(first, days));
}

export function Launches() {
  const { data, isPending } = useQuery({ queryKey: ["launches"], queryFn: launches });
  return (
    <section>
      <h1>Launches</h1>
      <p>
        Fetched with <code>@tanstack/react-query</code>, dated with <code>date-fns</code>.
      </p>
      {isPending ? (
        <p>Loading</p>
      ) : (
        <ul id="launches">
          {data?.map((day) => <li key={day.toISOString()}>{format(day, "EEE d MMM yyyy")}</li>)}
        </ul>
      )}
    </section>
  );
}
`,
      "About.tsx": `function reachPlayground(): string {
  try {
    return "read " + window.parent.document.title;
  } catch (error) {
    return (error as Error).name;
  }
}

export function About() {
  return (
    <section>
      <h1>About</h1>
      <p>
        This page is <code>{location.href}</code>.
      </p>
      <p>
        Reading the playground's document: <output id="reach">{reachPlayground()}</output>
      </p>
    </section>
  );
}
`,
    },
    workers: {
      "primes.ts": `self.onmessage = (event: MessageEvent<number>) => {
  const found: number[] = [];
  for (let candidate = 2; found.length < event.data; candidate++) {
    if (found.every((prime) => candidate % prime !== 0)) found.push(candidate);
  }
  console.log("primes worker found", found.length, "primes, the last", found.at(-1));
  self.postMessage(found);
};
`,
    },
    lib: {
      "fuel.ts": `export function checkFuel(level: number): void {
  if (level < 0) throw new RangeError(\`Fuel cannot be \${String(level)}\`);
  console.info("Fuel at", level);
}
`,
    },
    math: {
      "add.ts": `const url = new URL("./add.wasm", import.meta.url);
let loading: Promise<WebAssembly.Instance> | undefined;

export async function add(a: number, b: number): Promise<number> {
  loading ??= WebAssembly.instantiateStreaming(fetch(url)).then((result) => result.instance);
  const instance = await loading;
  return (instance.exports.add as (a: number, b: number) => number)(a, b);
}
`,
      "add.wasm": ADD_WASM,
    },
    "logo.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="#6d4aff" stroke-width="2">
  <circle cx="16" cy="16" r="5" fill="#6d4aff" />
  <ellipse cx="16" cy="16" rx="14" ry="6" transform="rotate(-30 16 16)" />
</svg>
`,
    "app.css": `:root {
  color-scheme: light;
  font-family: system-ui, sans-serif;
  --accent: #6d4aff;
}

body {
  margin: 0;
  color: #1d1d2b;
  background: #fafaff;
}

.top {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 20px;
  border-bottom: 1px solid #e4e2f5;
  background: white;
}

nav {
  display: flex;
  gap: 4px;
  margin-inline-start: auto;
}

nav a {
  padding: 4px 10px;
  border-radius: 6px;
  color: inherit;
  text-decoration: none;
}

nav a.active {
  background: var(--accent);
  color: white;
}

main {
  padding: 20px;
}

.primes {
  display: grid;
  grid-template-columns: repeat(6, 3em);
  gap: 4px;
}

.actions {
  display: flex;
  gap: 8px;
}
`,
  },
};
