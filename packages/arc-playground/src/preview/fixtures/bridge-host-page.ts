import { createSignal } from "@barqjs/core";

import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import type { PreviewAdapter } from "../adapter.ts";
import { PREVIEW_SANDBOX, type PreviewNetworkEvent, hostPreview } from "../host.ts";
import { PREVIEW_COMPILER } from "../protocol.ts";
import { previewServer } from "../server.ts";
import type { PreviewSession } from "../session.ts";
import { BRIDGE_APP, WALLET_PROVIDER } from "./bridge-app.ts";

const origin = new URLSearchParams(location.search).get("origin") ?? "";
const [greeting, setGreeting] = createSignal("hello from the host");

const adapter: PreviewAdapter = {
  routes: [
    {
      prefix: "/api/",
      handle: async (request) =>
        Response.json({ method: request.method, url: request.url, body: await request.text() }),
    },
  ],
  services: {
    "math.add": (args) => {
      const [a, b] = args as [number, number];
      return a + b;
    },
    "math.fail": () => {
      throw new Error("the host said no");
    },
    "wallet.sign": (args, caller) => `signed ${String(args)} for the ${caller.context.kind}`,
  },
  providers: ["virtual:host/wallet"],
  env: () => ({
    "virtual:host/wallet": WALLET_PROVIDER,
    "virtual:host/settings": `export const greeting = ${JSON.stringify(greeting())};\n`,
  }),
};

const server = previewServer({
  fs: virtualFs(BRIDGE_APP),
  wasmURL: origin + PREVIEW_COMPILER,
  idleMs: 50,
  adapter,
});
const results: unknown[] = [];
const sessions: PreviewSession[] = [];
const network: PreviewNetworkEvent[] = [];

interface AppReport {
  type?: string;
  result?: unknown;
}

window.addEventListener("message", (event: MessageEvent<AppReport>) => {
  if (event.origin === origin && event.data.type === "app-result") results.push(event.data.result);
});

hostPreview({
  server,
  origin,
  onSession: (session) => sessions.push(session),
  onNetwork: (event) => network.push(event),
});

const frame = document.createElement("iframe");
frame.sandbox.value = PREVIEW_SANDBOX;
frame.src = `${origin}/`;
document.body.append(frame);

/** The page's greeting as the frame draws it, read through its console port. */
async function greetingShown(): Promise<string> {
  const result = await sessions
    .at(-1)
    ?.evaluate("page", 'document.getElementById("greeting").textContent');
  return result?.thrown === undefined && result?.value.kind === "string" ? result.value.text : "";
}

Object.assign(window, {
  preview: {
    results,
    sessions: () => sessions.length,
    network: () => network.map((one) => ({ url: one.url, method: one.method, source: one.source })),
    status: () => server.status(),
    setGreeting,
    greetingShown,
  },
});
