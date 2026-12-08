import { afterEach, describe, expect, test } from "bun:test";
import { createRoot, createSignal } from "@barqjs/core";
import { type VirtualFs, virtualFs } from "@barqjs/arc-workbench";
import { TraceMap, originalPositionFor } from "@jridgewell/trace-mapping";

import {
  PREVIEW_CLIENT,
  PREVIEW_WORKER_CLIENT,
  type PreviewRequest,
  type PreviewUpdate,
} from "./protocol.ts";
import type { PreviewAdapter } from "./adapter.ts";
import { type PreviewServer, hasPage, hotModule, injectHead, previewServer } from "./server.ts";

const WASM = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]);

const REACT = "https://esm.sh/react@19.2.0";

/** What every workspace module starts with: `import.meta.hot`, on its first line. */
const PRELUDE = hotModule("", [], () => undefined);

function project(): VirtualFs {
  return virtualFs({
    "index.html":
      '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
    "tsconfig.json": '{ "compilerOptions": { "jsx": "react-jsx" } }',
    src: {
      "main.tsx": [
        'import { createRoot } from "react-dom/client";',
        'import { App } from "./App";',
        'import "./app.css";',
        "",
        'createRoot(document.getElementById("root")!).render(<App />);',
        "",
      ].join("\n"),
      "App.tsx": [
        'import logo from "./logo.svg";',
        'import data from "./data.json";',
        'import styles from "./card.module.css";',
        'import notes from "./notes.md?raw";',
        "",
        "export function App() {",
        '  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });',
        "  const answer: number = data.answer;",
        "  return <img src={logo} title={notes} class={styles.card} data-answer={answer} data-worker={String(worker)} />;",
        "}",
        "",
      ].join("\n"),
      "worker.ts": 'import { add } from "./math";\nself.postMessage(add(2, 3));\n',
      "math.ts": "export const add = (a: number, b: number): number => a + b;\n",
      "app.css": "body { background: url(./bg.png) }\n",
      "card.module.css": ".card { color: red }\n",
      "data.json": '{ "answer": 42 }',
      "notes.md": "# Notes",
      "logo.svg": '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      "add.wasm": WASM,
    },
  });
}

let servers: PreviewServer[] = [];

function serve(fs: VirtualFs, idleMs = 20, adapter?: PreviewAdapter): PreviewServer {
  const server = previewServer({
    fs,
    idleMs,
    ...(adapter === undefined ? {} : { adapter }),
    imports: {
      react: REACT,
      "react/": `${REACT}/`,
      "react-dom/": "https://esm.sh/react-dom@19.2.0/",
    },
  });
  servers.push(server);
  return server;
}

afterEach(() => {
  for (const server of servers) server.dispose();
  servers = [];
});

function get(url: string, destination = ""): PreviewRequest {
  return { url, method: "GET", destination, headers: {} };
}

async function text(server: PreviewServer, url: string, destination = ""): Promise<string> {
  const response = await server.respond(get(url, destination));
  expect(response.status).toBe(200);
  return typeof response.body === "string"
    ? response.body
    : new TextDecoder().decode(response.body);
}

function inlineMap(code: string): TraceMap {
  const encoded = /sourceMappingURL=data:application\/json;base64,(\S+)/.exec(code)?.[1];
  if (encoded === undefined) throw new Error("no inline source map");
  return new TraceMap(Buffer.from(encoded, "base64").toString("utf8"));
}

describe("previewServer", () => {
  test("serves the project's own index.html with the page script and import map first", async () => {
    const server = serve(project());
    const html = await text(server, "/", "iframe");
    expect(html.indexOf(`<script src="${PREVIEW_CLIENT}" data-revision="1"></script>`)).toBe(
      html.indexOf("<head>") + "<head>".length,
    );
    expect(html).toContain(`"react":"${REACT}"`);
    expect(html.indexOf("importmap")).toBeLessThan(html.indexOf("/src/main.tsx"));
    const response = await server.respond(get("/", "iframe"));
    expect(response.headers["content-type"]).toBe("text/html; charset=utf-8");
  });

  test("hasPage is the page it serves: index.html, or Rsbuild's for a config and its entry", () => {
    expect(hasPage(["index.html", "src/main.ts"])).toBe(true);
    expect(hasPage(["rsbuild.config.ts", "src/index.tsx"])).toBe(true);
    expect(hasPage(["rsbuild.config.ts", "src/app.tsx"])).toBe(false);
    expect(hasPage(["src/sum.ts", "src/sum.test.ts"])).toBe(false);
  });

  test("answers a page address with no file with index.html, and anything else with 404", async () => {
    const server = serve(project());
    expect(await text(server, "/about", "iframe")).toContain('<div id="root">');
    expect(await text(server, "/users/7?tab=1", "document")).toContain('<div id="root">');
    expect((await server.respond(get("/missing.png", "image"))).status).toBe(404);
    expect((await server.respond(get("/api/items"))).status).toBe(404);
    expect((await server.respond(get("/missing.png", "document"))).status).toBe(404);
    expect((await server.respond({ ...get("/"), method: "POST" })).status).toBe(405);
  });

  test("builds each code file on its own, imports pointing at the URLs they are served from", async () => {
    const server = serve(project());
    const main = await text(server, "/src/main.tsx", "script");
    expect(main).toContain('from "/src/App.tsx"');
    expect(main).toContain('import "/src/app.css"');
    expect(main).toContain('from "https://esm.sh/react-dom@19.2.0/client"');
    expect(main).toContain('from "https://esm.sh/react@19.2.0/jsx-runtime"');
    expect(main).not.toContain("function App");

    const app = await text(server, "/src/App.tsx", "script");
    expect(app).toContain('from "/src/logo.svg"');
    expect(app).toContain('from "/src/notes.md?raw"');
    expect(app).not.toContain(": number");
    expect(app).toContain('new Worker(new URL("./worker.ts", import.meta.url)');

    const raw = await server.respond(get("/src/App.tsx"));
    expect(raw.headers["content-type"]).toBe("text/plain; charset=utf-8");
    expect(raw.body).toContain("const answer: number");
  });

  test("gives each module a source map back to its own file", async () => {
    const server = serve(project());
    const app = await text(server, "/src/App.tsx", "script");
    const map = inlineMap(app);
    const lines = app.split("\n");
    const line = lines.findIndex((one) => one.includes("data.answer"));
    const position = originalPositionFor(map, {
      line: line + 1,
      column: lines[line]!.indexOf("data.answer"),
    });
    expect(position.source).toBe("App.tsx");
    expect(new URL(position.source!, "http://preview/src/App.tsx").pathname).toBe("/src/App.tsx");
    expect(position.line).toBe(8);
    expect(map.sourcesContent?.[0]).toContain("const answer: number = data.answer;");
  });

  test("serves a worker's script as a module, with its own imports resolved", async () => {
    const server = serve(project());
    const worker = await text(server, "/src/worker.ts", "worker");
    expect(worker).toContain('from "/src/math.ts"');
    expect(worker).toContain("self.postMessage");
    expect(await text(server, "/src/math.ts", "worker")).toContain("a + b");
  });

  test("loads the console hook before a worker's own code, its source map untouched", async () => {
    const fs = project();
    fs.write("src/classic.js", 'console.log("classic");\n');
    fs.write("index.html", `${fs.read("index.html") ?? ""}<script src="/src/classic.js"></script>`);
    const server = serve(fs);
    await server.build();
    const module = await text(server, "/src/worker.ts", "worker");
    expect(
      module.startsWith(
        `import ${JSON.stringify(PREVIEW_WORKER_CLIENT)};${PRELUDE}// src/worker.ts`,
      ),
    ).toBe(true);
    const map = inlineMap(module);
    const call = module.split("\n").findIndex((line) => line.includes("self.postMessage"));
    expect(originalPositionFor(map, { line: call + 1, column: 0 }).line).toBe(2);
    expect(await text(server, "/src/worker.ts", "script")).not.toContain(PREVIEW_WORKER_CLIENT);

    const classic = await text(server, "/src/classic.js", "worker");
    expect(classic).toContain(`r.open("GET",${JSON.stringify(PREVIEW_WORKER_CLIENT)},false)`);
    expect(classic).not.toMatch(/^import /m);
    expect(server.source("/src/worker.ts")).toBe(await text(server, "/src/worker.ts", "script"));
    expect(server.source("/src/nothing.ts")).toBeUndefined();
  });

  test("an asset is its URL to an import and itself to everything else", async () => {
    const server = serve(project());
    expect(await text(server, "/src/logo.svg", "script")).toBe(
      `${PRELUDE}export default "/src/logo.svg";`,
    );
    const svg = await server.respond(get("/src/logo.svg", "image"));
    expect(svg.headers["content-type"]).toBe("image/svg+xml");
    expect(svg.body).toContain("<svg");
    expect(await text(server, "/src/notes.md?raw", "script")).toBe(
      `${PRELUDE}export default "# Notes";`,
    );
    expect(await text(server, "/src/App.tsx?url", "script")).toBe(
      `${PRELUDE}export default "/src/App.tsx";`,
    );
    expect(await text(server, "/src/data.json", "script")).toContain("42");
    expect(await text(server, "/src/data.json")).toBe('{ "answer": 42 }');
  });

  test("a stylesheet import adds one style element; a link gets the stylesheet", async () => {
    const server = serve(project());
    const module = await text(server, "/src/app.css", "script");
    expect(module).toContain('"/src/app.css"');
    expect(module).toContain("url(/src/bg.png)");
    expect(module).toContain('typeof document !== "undefined"');
    const sheet = await server.respond(get("/src/app.css", "style"));
    expect(sheet.headers["content-type"]).toBe("text/css; charset=utf-8");
    expect(sheet.body).toBe("body { background: url(./bg.png) }\n");

    const scoped = await text(server, "/src/card.module.css", "script");
    expect(scoped).toContain(".card_card {\\n  color: red;");
    expect(scoped).toContain('card: "card_card"');
  });

  test("resolves a TypeScript file's .js import to the TypeScript source, as tsc and Vite do", async () => {
    const fs = project();
    fs.write(
      "src/main.tsx",
      'import { add } from "./math.js";\nimport "./plain.js";\nadd(1, 2);\n',
    );
    fs.write("src/plain.js", 'import "./math.js";\n');
    expect((await serve(fs).build()).problems).toEqual([
      {
        severity: "error",
        message: 'Could not resolve "./math.js"',
        location: { uri: "src/plain.js", line: 1, column: 8 },
        source: "esbuild",
      },
    ]);
    fs.write("src/plain.js", "export {};\n");
    const server = serve(fs);
    expect((await server.build()).problems).toEqual([]);
    expect(await text(server, "/src/main.tsx", "script")).toContain('from "/src/math.ts"');
  });

  test("serves Rsbuild's own page for an Rsbuild project with no index.html", async () => {
    const fs = virtualFs({
      "rsbuild.config.ts": "export default {};\n",
      src: { "index.tsx": 'document.getElementById("root")!.textContent = "rsbuild";\n' },
    });
    const server = serve(fs);
    const html = await text(server, "/", "iframe");
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<script type="module" src="/src/index.tsx"></script>');
    expect(await text(server, "/src/index.tsx", "script")).toContain('textContent = "rsbuild"');

    fs.write(
      "index.html",
      '<!doctype html><div id="app"></div><script type="module" src="/src/index.tsx"></script>',
    );
    await server.build();
    expect(await text(server, "/", "iframe")).toContain('<div id="app"></div>');
  });

  test("serves binary files byte for byte with their type", async () => {
    const server = serve(project());
    const wasm = await server.respond(get("/src/add.wasm"));
    expect(wasm.headers["content-type"]).toBe("application/wasm");
    expect(new Uint8Array(wasm.body as ArrayBuffer)).toEqual(WASM);
    expect(await text(server, "/src/add.wasm", "script")).toBe(
      `${PRELUDE}export default "/src/add.wasm";`,
    );
  });

  test("keeps serving the last build that compiled while a file does not", async () => {
    const fs = project();
    const server = serve(fs);
    expect((await server.build()).revision).toBe(1);
    expect(server.status()).toEqual({ state: "ready", revision: 1, problems: [], tests: [] });
    const before = await text(server, "/src/math.ts", "script");

    fs.write("src/math.ts", "export const add = (a: number, b: number): number => a +\n");
    fs.write(
      "src/App.tsx",
      'import { gone } from "./gone";\nimport { add } from "./math";\nexport const App = () => add(gone, 1);\n',
    );
    const failed = await server.build();
    expect(failed.state).toBe("failed");
    expect(failed.revision).toBe(1);
    expect(
      failed.problems.map((one) => [one.location.uri, one.location.line, one.message]),
    ).toEqual([
      ["src/App.tsx", 1, 'Could not resolve "./gone"'],
      ["src/math.ts", 2, "Unexpected end of file"],
    ]);
    expect(await text(server, "/src/math.ts", "script")).toBe(before);
    expect(await text(server, "/src/App.tsx", "script")).toContain("data.answer");

    fs.write("src/math.ts", "export const add = (a: number, b: number): number => a - b;\n");
    fs.write("src/gone.ts", "export const gone = 1;\n");
    const fixed = await server.build();
    expect(fixed).toEqual({ state: "ready", revision: 2, problems: [], tests: [] });
    expect(await server.build()).toEqual({ state: "ready", revision: 2, problems: [], tests: [] });
    expect(await text(server, "/src/math.ts", "script")).toContain("a - b");
    // gone.ts is new in revision 2, so its importers point at that version.
    expect(await text(server, "/src/App.tsx", "script")).toContain('from "/src/gone.ts?v=2"');
  });

  test("rebuilds once typing pauses", async () => {
    const fs = project();
    const server = serve(fs, 40);
    await server.build();
    const seen: number[] = [];
    for (const step of ["1", "12", "123"]) {
      fs.write("src/math.ts", `export const add = (): number => ${step};\n`);
      await Bun.sleep(5);
      seen.push(server.status().revision);
    }
    await Bun.sleep(150);
    expect(seen).toEqual([1, 1, 1]);
    expect(server.status().revision).toBe(2);
    expect(await text(server, "/src/math.ts", "script")).toContain("123");
  });

  test("builds only what a page reaches, as a dev server does", async () => {
    const fs = project();
    fs.write(
      "tests/app.test.ts",
      'import { test } from "@app/test-runner";\ntest("x", () => {});\n',
    );
    fs.write("scripts/broken.ts", "export const = ;\n");
    const server = serve(fs);
    expect(await server.build()).toEqual({ state: "ready", revision: 1, problems: [], tests: [] });
    expect(await text(server, "/src/worker.ts", "script")).toContain('from "/src/math.ts"');
    const unbuilt = await server.respond(get("/tests/app.test.ts", "script"));
    expect(unbuilt.status).toBe(404);
    expect(unbuilt.body).toContain("tests/app.test.ts is not built");
  });

  test("names a bare import the preview has no URL for", async () => {
    const fs = project();
    fs.write("src/math.ts", 'import "lodash";\nexport const add = 1;\n');
    const server = serve(fs);
    const status = await server.build();
    expect(status.state).toBe("failed");
    expect(status.revision).toBe(0);
    expect(status.problems[0]?.message).toBe(
      '"lodash" is not a workspace file and the preview has no URL for it',
    );
    const page = await server.respond(get("/", "iframe"));
    expect(page.status).toBe(503);
    expect(page.body).toContain("src/math.ts:1:8");
  });
});

describe("hot updates", () => {
  test("names the files a build changed and every module above them, which move to its version", async () => {
    const fs = project();
    const server = serve(fs);
    await server.build();
    const seen = updates(server);
    const worker = await text(server, "/src/worker.ts", "script");
    expect(worker).toContain('from "/src/math.ts"');

    fs.write("src/math.ts", "export const add = (a: number, b: number): number => a * b;\n");
    await server.build();
    expect(seen).toEqual([
      {
        revision: 2,
        files: ["/src/math.ts"],
        importers: { "/src/math.ts": ["/src/worker.ts"], "/src/worker.ts": [] },
        pruned: [],
      },
    ]);
    expect(await text(server, "/src/worker.ts?v=2", "script")).toContain('from "/src/math.ts?v=2"');
    expect(await text(server, "/src/main.tsx", "script")).toContain('from "/src/App.tsx"');

    fs.write(
      "src/App.tsx",
      'import notes from "./notes.md?raw";\nexport const App = () => notes;\n',
    );
    await server.build();
    expect(seen[1]).toMatchObject({
      revision: 3,
      files: ["/src/App.tsx"],
      importers: { "/src/App.tsx": ["/src/main.tsx"], "/src/main.tsx": [] },
    });
    expect(seen[1]?.pruned.toSorted()).toEqual([
      "/src/card.module.css",
      "/src/data.json",
      "/src/logo.svg",
    ]);
    const main = await text(server, "/src/main.tsx", "script");
    expect(main).toContain('from "/src/App.tsx?v=3"');
    expect(await text(server, "/src/App.tsx?v=3", "script")).toContain('from "/src/notes.md?raw"');
  });

  test("an asset that changed is imported at its version, so its URL changes too", async () => {
    const fs = project();
    const server = serve(fs);
    await server.build();
    fs.write("src/logo.svg", '<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>');
    await server.build();
    expect(await text(server, "/src/App.tsx", "script")).toContain('from "/src/logo.svg?v=2"');
    expect(await text(server, "/src/logo.svg?v=2", "script")).toBe(
      `${PRELUDE}export default "/src/logo.svg?v=2";`,
    );
    fs.write("src/notes.md", "# Changed");
    await server.build();
    expect(await text(server, "/src/App.tsx", "script")).toContain('from "/src/notes.md?v=3&raw"');
    expect(await text(server, "/src/notes.md?v=3&raw", "script")).toBe(
      `${PRELUDE}export default "# Changed";`,
    );
  });

  test("only a page load can take a change to the page or its dependencies", async () => {
    const fs = project();
    fs.write("src/math.ts", 'import "lodash";\n');
    const server = serve(fs);
    expect((await server.build()).state).toBe("failed");
    const seen = updates(server);
    fs.write("src/math.ts", "export const add = 1;\n");
    await server.build();
    expect(seen.at(-1)).toEqual({
      revision: 1,
      files: [],
      importers: {},
      pruned: [],
      reload: "the project compiles",
    });
    fs.write(
      "index.html",
      '<!doctype html><title>Other</title><script type="module" src="/src/main.tsx"></script>',
    );
    await server.build();
    expect(seen.at(-1)?.reload).toBe("index.html changed");
    fs.write("src/math.ts", "export const add = 1 +;\n");
    await server.build();
    expect(seen).toHaveLength(2);
  });

  test("source answers each version of a module with what the page was sent", async () => {
    const fs = project();
    const server = serve(fs);
    await server.build();
    const first = await text(server, "/src/math.ts", "script");
    fs.write("src/math.ts", "export const add = (a: number, b: number): number => a - b;\n");
    await server.build();
    const second = await text(server, "/src/math.ts?v=2", "script");
    expect(second).toContain("a - b");
    expect(server.source("/src/math.ts")).toBe(first);
    expect(server.source("/src/math.ts?v=2")).toBe(second);
  });

  test("a stylesheet takes its own update; a CSS module and a classic script do not", async () => {
    const fs = project();
    fs.write("src/legacy.js", "window.legacy = true;\n");
    fs.write("index.html", `${fs.read("index.html") ?? ""}<script src="/src/legacy.js"></script>`);
    const server = serve(fs);
    await server.build();
    const style = await text(server, "/src/app.css", "script");
    expect(style).toContain("import.meta.hot?.accept();");
    expect(style).toContain("import.meta.hot?.prune(");
    const scoped = await text(server, "/src/card.module.css", "script");
    expect(scoped).not.toContain("import.meta.hot?.accept();");
    const classic = await server.respond({ ...get("/src/legacy.js", "script"), mode: "no-cors" });
    expect(classic.body).not.toContain("import.meta");
    expect(await text(server, "/src/legacy.js", "script")).toContain(PRELUDE);
  });
});

interface Bridged {
  fs: VirtualFs;
  adapter: PreviewAdapter;
  setNetwork: (id: string) => void;
}

test("gives import.meta.env the workspace's VITE_ variables, as Vite's dev server does", async () => {
  const fs = virtualFs({
    "index.html":
      '<!doctype html><html><head></head><body><script type="module" src="/src/main.ts"></script></body></html>',
    ".env": 'VITE_NETWORK=undeployed\nVITE_TITLE="My dApp"\nSECRET=hidden\n',
    ".env.local": "VITE_TITLE=Local\n",
    src: {
      "main.ts":
        "console.log(import.meta.env.VITE_NETWORK, import.meta.env.VITE_TITLE, import.meta.env);\n",
    },
  });
  const [network, setNetwork] = createRoot(() => createSignal<string | undefined>(undefined));
  const server = serve(fs, 20, {
    importMetaEnv: (): Record<string, string> => {
      const chosen = network();
      return chosen === undefined ? {} : { VITE_NETWORK: chosen };
    },
  });
  expect((await server.build()).state).toBe("ready");
  let main = await text(server, "/src/main.ts", "script");
  expect(main).toContain('"undeployed"');
  expect(main).toContain('"Local"');
  expect(main).toContain("DEV: true");
  expect(main).not.toContain("hidden");
  setNetwork("preprod");
  await new Promise((resolve) => setTimeout(resolve, 60));
  expect((await server.build()).state).toBe("ready");
  main = await text(server, "/src/main.ts", "script");
  expect(main).toContain('"preprod"');
  expect(main).not.toContain('"undeployed"');
});

describe("adapter", () => {
  function bridged(): Bridged {
    const [network, setNetwork] = createRoot(() => createSignal("simulator"));
    const fs = virtualFs({
      "index.html":
        '<!doctype html><html><head></head><body><script type="module" src="/src/main.ts"></script></body></html>',
      src: {
        "main.ts": 'import { network } from "virtual:app/network";\nconsole.log(network);\n',
      },
    });
    const adapter: PreviewAdapter = {
      providers: ["virtual:app/wallet", "/src/main.ts"],
      env: () => ({
        "virtual:app/network": `export const network: string = ${JSON.stringify(network())};\n`,
        "virtual:app/wallet":
          'import { network } from "virtual:app/network";\nwindow.wallet = network;\n',
      }),
    };
    return { fs, adapter, setNetwork };
  }

  test("serves env modules as workspace modules, which the import map and every import name", async () => {
    const { fs, adapter } = bridged();
    const server = serve(fs, 20, adapter);
    expect((await server.build()).state).toBe("ready");
    const env = "/%40env/virtual%3Aapp/network.ts";
    const main = await text(server, "/src/main.ts", "script");
    expect(main).toContain(`from "${env}"`);
    const network = await text(server, env, "script");
    expect(network.startsWith(PRELUDE)).toBe(true);
    expect(network).toContain('var network = "simulator"');
    const html = await text(server, "/", "document");
    expect(html).toContain(`"virtual:app/network":"${env}"`);
  });

  test("loads providers after the import map and before the page's own scripts", async () => {
    const { fs, adapter } = bridged();
    const server = serve(fs, 20, adapter);
    await server.build();
    const html = await text(server, "/", "document");
    const wallet = html.indexOf('<script type="module" src="/%40env/virtual%3Aapp/wallet.ts">');
    expect(wallet).toBeGreaterThan(html.indexOf("importmap"));
    expect(html.indexOf('<script type="module" src="/src/main.ts"></script>')).toBeGreaterThan(
      wallet,
    );
    expect(html.indexOf('<script type="module" src="/src/main.ts">')).toBeGreaterThan(
      html.indexOf("importmap"),
    );
  });

  test("a provider that does not resolve fails the build, named", async () => {
    const { fs, adapter } = bridged();
    const server = serve(fs, 20, { ...adapter, providers: ["@app/missing"] });
    const status = await server.build();
    expect(status.state).toBe("failed");
    expect(status.problems[0]?.message).toContain('The provider "@app/missing" does not load');
  });

  test("a change to what an env module reads is a hot update of its importers", async () => {
    const { fs, adapter, setNetwork } = bridged();
    const server = serve(fs, 20, adapter);
    await server.build();
    const seen: PreviewUpdate[] = [];
    const built = new Promise<void>((resolve) =>
      server.onUpdate((update) => {
        seen.push(update);
        resolve();
      }),
    );
    setNetwork("preview");
    await built;
    expect(seen).toEqual([
      {
        revision: 2,
        files: ["/%40env/virtual%3Aapp/network.ts"],
        importers: {
          "/%40env/virtual%3Aapp/network.ts": ["/src/main.ts", "/%40env/virtual%3Aapp/wallet.ts"],
          "/%40env/virtual%3Aapp/wallet.ts": [],
          "/src/main.ts": [],
        },
        pruned: [],
      },
    ]);
    expect(await text(server, "/%40env/virtual%3Aapp/network.ts?v=2", "script")).toContain(
      '"preview"',
    );
  });

  test("a change to the providers reloads", async () => {
    const { fs, adapter } = bridged();
    let providers = ["virtual:app/wallet"];
    const server = serve(fs, 20, {
      ...adapter,
      get providers() {
        return providers;
      },
    });
    await server.build();
    const seen = updates(server);
    providers = [];
    await server.build();
    expect(seen[0]?.reload).toBe("the providers changed");
  });
});

function updates(server: PreviewServer): PreviewUpdate[] {
  const seen: PreviewUpdate[] = [];
  server.onUpdate((update) => seen.push(update));
  return seen;
}

describe("injectHead", () => {
  test("goes after <head>, or <html>, or the doctype, or first", () => {
    const tag = `<script src="${PREVIEW_CLIENT}"></script>`;
    expect(injectHead('<head lang="en"><title>x</title>', {})).toBe(
      `<head lang="en">${tag}<title>x</title>`,
    );
    expect(injectHead("<!doctype html><html><body></body>", {})).toBe(
      `<!doctype html><html>${tag}<body></body>`,
    );
    expect(injectHead("<p>hi</p>", {})).toBe(`${tag}<p>hi</p>`);
    expect(injectHead("<head>", { a: "/</script>" })).toContain('"a":"/\\u003c/script>"');
  });

  test("names the build and loads React's refresh runtime before the page's own scripts", () => {
    const html = injectHead(
      '<head><script type="module" src="/src/main.tsx"></script>',
      {
        "react-refresh/runtime": "/@deps/react-refresh@0.19.0/runtime/index.js",
      },
      { revision: 4, refresh: true },
    );
    expect(html).toContain(`<script src="${PREVIEW_CLIENT}" data-revision="4"></script>`);
    const preamble = html.indexOf('import * as runtime from "react-refresh/runtime"');
    expect(preamble).toBeGreaterThan(html.indexOf("importmap"));
    expect(preamble).toBeLessThan(html.indexOf("/src/main.tsx"));
    expect(injectHead("<head>", {}, { revision: 4 })).not.toContain("react-refresh");
  });

  test("loads the providers after React's refresh runtime", () => {
    const html = injectHead("<head>", {}, { revision: 1, refresh: true, providers: ["/a.ts"] });
    expect(html.indexOf('<script type="module" src="/a.ts"></script>')).toBeGreaterThan(
      html.indexOf("react-refresh/runtime"),
    );
  });
});

describe("modern framework & tsconfig support", () => {
  test("resolves tsconfig.json JSONC paths aliases and baseUrl", async () => {
    const fs = virtualFs({
      "index.html":
        '<!doctype html><html><body><script type="module" src="/src/main.ts"></script></body></html>',
      "tsconfig.json": [
        "{",
        "  // Path alias for src/",
        '  "compilerOptions": {',
        '    "baseUrl": ".",',
        '    "paths": {',
        '      "@/*": ["./src/*"],',
        "    },",
        "  },",
        "}",
      ].join("\n"),
      src: {
        "main.ts": 'import { value } from "@/lib/answer";\nconsole.log(value);\n',
        lib: {
          "answer.ts": "export const value = 42;\n",
        },
      },
    });
    const server = serve(fs);
    const status = await server.build();
    expect(status.state).toBe("ready");
    expect(status.problems).toEqual([]);
    const compiled = await text(server, "/src/main.ts", "script");
    expect(compiled).toContain("/src/lib/answer.ts");
  });

  test("serves files from public/ at the root URL", async () => {
    const fs = virtualFs({
      "index.html": "<!doctype html><html><body>hi</body></html>",
      public: {
        "favicon.svg": '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
      },
    });
    const server = serve(fs);
    await server.build();
    const res = await server.respond(get("/favicon.svg"));
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("image/svg+xml");
  });

  test("synthesizes a preview page for Next.js App Router projects and shims next/link", async () => {
    expect(hasPage(["next.config.mjs", "src/app/page.tsx"])).toBe(true);
    const fs = virtualFs({
      "next.config.mjs": "export default {};\n",
      "tsconfig.json":
        '{ "compilerOptions": { "jsx": "react-jsx", "paths": { "@/*": ["./src/*"] } } }',
      src: {
        app: {
          "layout.tsx":
            "export default function RootLayout({ children }: { children: any }) { return <main>{children}</main>; }\n",
          "page.tsx":
            'import Link from "next/link";\nexport default function Home() { return <Link href="/about">About</Link>; }\n',
        },
      },
    });
    const server = serve(fs);
    const status = await server.build();
    expect(status.state).toBe("ready");
    expect(status.problems).toEqual([]);
    const html = await text(server, "/", "iframe");
    expect(html).toContain("/@next/entry.tsx");
    expect(html).toContain('"next/link":"/%40next/link.tsx"');
    const pageJs = await text(server, "/src/app/page.tsx");
    expect(pageJs).toContain("next/link");
  });

  test("injects Tailwind CSS v4 browser runtime when CSS uses @import tailwindcss", async () => {
    const fs = virtualFs({
      "index.html":
        '<!doctype html><html><head></head><body><script type="module" src="/src/main.ts"></script></body></html>',
      src: {
        "main.ts": 'import "./index.css";\n',
        "index.css": '@import "tailwindcss";\n',
      },
    });
    const server = serve(fs);
    const status = await server.build();
    expect(status.state).toBe("ready");
    expect(server.snapshot()?.tailwind).toBe(true);
    const html = await text(server, "/", "iframe");
    expect(html).toContain("@tailwindcss/browser@4");
  });
});

interface EventEmitterInstance {
  on(event: string, fn: (...args: unknown[]) => void): unknown;
  once(event: string, fn: (...args: unknown[]) => void): unknown;
  off(event: string, fn: (...args: unknown[]) => void): unknown;
  emit(event: string, ...args: unknown[]): boolean;
  listenerCount(event: string): number;
}

interface EventsShimModule {
  EventEmitter: new () => EventEmitterInstance;
}

interface PathShimModule {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
  dirname(p: string): string;
  basename(p: string, ext?: string): string;
  extname(p: string): string;
  normalize(p: string): string;
}

interface ProcessShimModule {
  env: Record<string, string | undefined>;
  platform: string;
  cwd(): string;
  nextTick(fn: () => void): void;
}

interface BufferShimInstance extends Uint8Array {
  toString(encoding?: string): string;
  equals(other: Uint8Array): boolean;
}

interface BufferStatic {
  from(value: string | Uint8Array, encoding?: string): BufferShimInstance;
  alloc(size: number, fill?: number | string): BufferShimInstance;
  concat(list: readonly Uint8Array[]): BufferShimInstance;
  isBuffer(value: unknown): boolean;
}

interface BufferShimModule {
  Buffer: BufferStatic;
}

async function importModuleCode<T>(code: string): Promise<T> {
  const url = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
  return (await import(url)) as T;
}

describe("Node builtin browser shims", () => {
  test("provides fallback shims for node:events, node:path, node:process, and node:buffer", async () => {
    const fs = virtualFs({
      "index.html":
        '<!doctype html><html><head></head><body><script type="module" src="/src/main.ts"></script></body></html>',
      src: {
        "main.ts": [
          'import { EventEmitter } from "node:events";',
          'import path from "node:path";',
          'import process from "node:process";',
          'import { Buffer } from "node:buffer";',
          "console.log(EventEmitter, path, process, Buffer);",
          "",
        ].join("\n"),
      },
    });
    const server = serve(fs);
    const status = await server.build();
    expect(status.state).toBe("ready");
    expect(status.problems).toEqual([]);

    const main = await text(server, "/src/main.ts", "script");
    expect(main).toContain('from "/@shim/events.js"');
    expect(main).toContain('from "/@shim/path.js"');
    expect(main).toContain('from "/@shim/process.js"');
    expect(main).toContain('from "/@shim/buffer.js"');

    const eventsMod = await importModuleCode<EventsShimModule>(
      await text(server, "/@shim/events.js", "script"),
    );
    const emitter = new eventsMod.EventEmitter();
    const seen: unknown[] = [];
    function onPing(val: unknown): void {
      seen.push(val);
    }
    emitter.on("ping", onPing);
    emitter.once("ping", (val) => seen.push(`once:${String(val)}`));
    expect(emitter.listenerCount("ping")).toBe(2);
    expect(emitter.emit("ping", 1)).toBe(true);
    expect(emitter.listenerCount("ping")).toBe(1);
    emitter.off("ping", onPing);
    expect(emitter.emit("ping", 2)).toBe(false);
    expect(seen).toEqual([1, "once:1"]);

    const pathMod = await importModuleCode<PathShimModule>(
      await text(server, "/@shim/path.js", "script"),
    );
    expect(pathMod.join("/a", "b", "../c.ts")).toBe("/a/c.ts");
    expect(pathMod.resolve("/a/b", "../c")).toBe("/a/c");
    expect(pathMod.dirname("/a/b/c.ts")).toBe("/a/b");
    expect(pathMod.basename("/a/b/c.ts", ".ts")).toBe("c");
    expect(pathMod.extname("/a/b/c.ts")).toBe(".ts");
    expect(pathMod.normalize("a/./b/../c/")).toBe("a/c/");

    const processMod = await importModuleCode<ProcessShimModule>(
      await text(server, "/@shim/process.js", "script"),
    );
    expect(processMod.cwd()).toBe("/");
    expect(typeof processMod.env.NODE_ENV).toBe("string");
    let ticked = false;
    await new Promise<void>((resolve) => {
      processMod.nextTick(() => {
        ticked = true;
        resolve();
      });
    });
    expect(ticked).toBe(true);

    const bufferMod = await importModuleCode<BufferShimModule>(
      await text(server, "/@shim/buffer.js", "script"),
    );
    const hello = bufferMod.Buffer.from("hello", "utf8");
    expect(bufferMod.Buffer.isBuffer(hello)).toBe(true);
    expect(hello.toString("hex")).toBe("68656c6c6f");
    expect(hello.toString("base64")).toBe("aGVsbG8=");
    expect(bufferMod.Buffer.from("68656c6c6f", "hex").toString("utf8")).toBe("hello");
    expect(bufferMod.Buffer.from("aGVsbG8=", "base64").toString("utf8")).toBe("hello");
    const joined = bufferMod.Buffer.concat([hello, bufferMod.Buffer.from("!")]);
    expect(joined.toString("utf8")).toBe("hello!");
  });

  test("only uses Node shims as fallback when imports, workspace aliases, and npm do not provide them", async () => {
    const encoder = new TextEncoder();
    const customBuffer = new Map<string, Uint8Array>([
      [
        "package.json",
        encoder.encode('{ "name": "buffer", "version": "6.0.3", "module": "index.js" }'),
      ],
      ["index.js", encoder.encode('export const Buffer = { custom: "npm" };\n')],
    ]);
    const fs = virtualFs({
      "package.json": '{ "name": "app", "dependencies": { "buffer": "6.0.3" } }',
      "tsconfig.json": '{ "compilerOptions": { "paths": { "path": ["./src/my-path.ts"] } } }',
      "index.html":
        '<!doctype html><html><head></head><body><script type="module" src="/src/main.ts"></script></body></html>',
      src: {
        "my-path.ts": 'export const join = () => "workspace";\n',
        "main.ts": [
          'import { EventEmitter } from "events";',
          'import { join } from "path";',
          'import { Buffer } from "buffer";',
          'import process from "process";',
          "console.log(EventEmitter, join, Buffer, process);",
          "",
        ].join("\n"),
      },
    });
    const server = previewServer({
      fs,
      idleMs: 20,
      imports: { events: "https://esm.sh/events@3.3.0" },
      npm: { packages: { buffer: customBuffer } },
    });
    servers.push(server);
    const status = await server.build();
    expect(status.state).toBe("ready");
    expect(status.problems).toEqual([]);

    const main = await text(server, "/src/main.ts", "script");
    expect(main).toContain('from "https://esm.sh/events@3.3.0"');
    expect(main).toContain('from "/src/my-path.ts"');
    expect(main).toContain('from "/@deps/buffer@6.0.3/index.js"');
    // Unprovided `process` still falls back to built-in shim
    expect(main).toContain('from "/@shim/process.js"');
  });
});
