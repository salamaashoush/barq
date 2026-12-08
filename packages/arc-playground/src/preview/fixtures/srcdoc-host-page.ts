import { virtualFs } from "@barqjs/arc-workbench";
import { PREVIEW_BRIDGE_KEY } from "../protocol.ts";
import { previewServer } from "../server.ts";
import { SRCDOC_SANDBOX, buildSrcdocHtml, hostSrcdocPreview } from "../srcdoc.ts";

interface SrcdocHostState {
  ready: boolean;
  error?: string;
  console: string[];
  routes: string[];
  services: string[];
  reported?: Record<string, unknown>;
}

declare global {
  interface Window {
    __SRCDOC_STATE__: SrcdocHostState;
  }
}

window.__SRCDOC_STATE__ = {
  ready: false,
  console: [],
  routes: [],
  services: [],
};

// Seed parent localStorage to verify the opaque srcdoc iframe cannot read it.
window.localStorage.setItem("barq-parent-secret", "do-not-leak");

async function main(): Promise<void> {
  const fs = virtualFs({
    "index.html":
      '<!doctype html><html><head><meta charset="utf-8"><title>Srcdoc</title></head><body><div id="root"></div><script type="module" src="/src/main.ts"></script></body></html>',
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        baseUrl: ".",
        paths: { "@/*": ["./src/*"] },
      },
    }),
    src: {
      "style.css": "#root { color: rgb(1, 2, 3); }\n",
      "lib.ts": "export const greeting = (name: string): string => `Hello, ${name}!`;\n",
      "main.ts": [
        'import "./style.css";',
        'import { greeting } from "@/lib";',
        "",
        "async function run() {",
        "  const apiRes = await fetch('/api/hello');",
        "  const apiJson = await apiRes.json();",
        `  const bridge = (globalThis as any)[Symbol.for(${JSON.stringify(PREVIEW_BRIDGE_KEY)})];`,
        "  const doubled = await bridge.call('math.double', 21);",
        "  const root = document.getElementById('root')!;",
        "  root.textContent = greeting(apiJson.name) + ' ' + String(doubled);",
        "  const color = getComputedStyle(root).color;",
        "  let parentStorageReadable = false;",
        "  try { parentStorageReadable = window.parent.localStorage.getItem('barq-parent-secret') === 'do-not-leak'; } catch {}",
        "  console.log('srcdoc-booted', root.textContent);",
        "  await bridge.call('report', {",
        "    origin: window.origin,",
        "    text: root.textContent,",
        "    color,",
        "    parentStorageReadable,",
        "  });",
        "}",
        "void run();",
      ].join("\n"),
    },
  });

  const server = previewServer({
    fs,
    wasmURL: "/esbuild.wasm",
    adapter: {
      routes: [
        {
          prefix: "/api/",
          handle: (req) => {
            window.__SRCDOC_STATE__.routes.push(new URL(req.url).pathname);
            return Response.json({ name: "Barq" });
          },
        },
      ],
      services: {
        "math.double": (arg) => {
          window.__SRCDOC_STATE__.services.push("math.double");
          return Number(arg) * 2;
        },
        report: (arg) => {
          window.__SRCDOC_STATE__.reported = arg as Record<string, unknown>;
          window.__SRCDOC_STATE__.ready = true;
          return true;
        },
      },
    },
  });

  const status = await server.build();
  if (status.state !== "ready") {
    throw new Error(`build failed: ${JSON.stringify(status.problems)}`);
  }

  const token = "srcdoc-e2e-token";
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", SRCDOC_SANDBOX);
  document.body.appendChild(frame);

  hostSrcdocPreview({
    server,
    getFrame: () => frame,
    getToken: () => token,
    onSession: (session) => {
      session.listen((event) => {
        if (event.type === "console") {
          window.__SRCDOC_STATE__.console.push(
            event.args
              .map((a) => ("text" in a && typeof a.text === "string" ? a.text : JSON.stringify(a)))
              .join(" "),
          );
        }
      });
    },
  });

  frame.srcdoc = buildSrcdocHtml(server.snapshot()!, token, "/");
}

main().catch((err: unknown) => {
  window.__SRCDOC_STATE__.error = err instanceof Error ? err.message : String(err);
});
