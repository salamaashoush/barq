import type { VirtualFsTree } from "@barqjs/arc-workbench";

/**
 * An app that reaches its playground only through the preview's bridges: a
 * provider the page loads first puts a wallet on `window` whose calls are
 * services, a worker calls a service of its own, a `fetch` to its own origin
 * is answered by a route, and a virtual module the host writes is rendered
 * by a module that takes its updates in place.
 */
export const BRIDGE_APP: VirtualFsTree = {
  "index.html": `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Bridges</title></head>
  <body>
    <p id="greeting"></p>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
  src: {
    "main.ts": `import "./view";

declare global {
  interface Window {
    order?: string[];
    hostWallet?: { sign(text: string): Promise<unknown> };
  }
}

interface Bridge {
  call(service: string, args?: unknown): Promise<unknown>;
}

const host = window.parent !== window ? window.parent : window.opener;
const bridge = (globalThis as unknown as Record<symbol, Bridge>)[Symbol.for("barq-preview:bridge")];

function failure(promise: Promise<unknown>): Promise<string> {
  return promise.then(
    () => "resolved",
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
}

async function run(): Promise<Record<string, unknown>> {
  window.order = [...(window.order ?? []), "app"];
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const fromWorker = new Promise((resolve) => worker.addEventListener("message", (event) => resolve(event.data)));
  const echo = await fetch("/api/echo?x=1", { method: "POST", body: "ping" });
  return {
    order: window.order,
    signed: await window.hostWallet?.sign("hello"),
    sum: await bridge.call("math.add", [2, 3]),
    failed: await failure(bridge.call("math.fail")),
    unknown: await failure(bridge.call("nothing")),
    uncloneable: await failure(bridge.call("math.add", [() => 1])),
    route: { status: echo.status, type: echo.headers.get("content-type"), body: await echo.json() },
    worker: await fromWorker,
  };
}

run().then(
  (result) => host?.postMessage({ type: "app-result", result }, "*"),
  (error: unknown) => host?.postMessage({ type: "app-result", result: { error: String(error) } }, "*"),
);
`,
    "view.ts": `import { greeting } from "virtual:host/settings";

document.getElementById("greeting")!.textContent = greeting;
import.meta.hot?.accept();
`,
    "worker.ts": `interface Bridge {
  call(service: string, args?: unknown): Promise<unknown>;
}

const bridge = (globalThis as unknown as Record<symbol, Bridge>)[Symbol.for("barq-preview:bridge")];
bridge.call("math.add", [40, 2]).then((sum) => self.postMessage(sum));
`,
  },
};

/** The provider: what a wallet extension would put on the page, answering through a service. */
export const WALLET_PROVIDER = `const bridge = globalThis[Symbol.for("barq-preview:bridge")];
window.order = [...(window.order ?? []), "provider"];
window.hostWallet = { sign: (text: string) => bridge.call("wallet.sign", text) };
`;
