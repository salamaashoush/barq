import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import { PREVIEW_SANDBOX, hostPreview } from "../host.ts";
import { type NavigateMessage, PREVIEW_COMPILER } from "../protocol.ts";
import { previewServer } from "../server.ts";
import { PROBE_APP } from "./probe-app.ts";

const origin = new URLSearchParams(location.search).get("origin") ?? "";
const fs = virtualFs(PROBE_APP);
const server = previewServer({ fs, wasmURL: origin + PREVIEW_COMPILER, idleMs: 50 });
const results: unknown[] = [];
const locations: string[] = [];

interface AppReport {
  type?: string;
  result?: unknown;
}

window.addEventListener("message", (event: MessageEvent<AppReport>) => {
  if (event.origin === origin && event.data.type === "app-result") results.push(event.data.result);
});

let frame = document.createElement("iframe");
let loaded = 0;

function host(): () => void {
  return hostPreview({
    server,
    origin,
    onLocation(url, kind, page) {
      if (page !== frame.contentWindow) return;
      locations.push(`${kind} ${url}`);
      if (kind === "load") loaded = server.status().revision;
    },
  });
}

function mount(): void {
  frame = document.createElement("iframe");
  frame.sandbox.value = PREVIEW_SANDBOX;
  frame.src = `${origin}/`;
  document.body.append(frame);
}

let stop = host();

/** What a re-render of a preview frame does: the old host and frame go, new ones come. */
function remount(): void {
  stop();
  frame.remove();
  stop = host();
  mount();
}

function navigate(message: NavigateMessage): void {
  frame.contentWindow?.postMessage(message, origin);
}

setInterval(() => {
  const revision = server.status().revision;
  if (loaded > 0 && revision > loaded) {
    loaded = revision;
    navigate({ type: "barq-preview:navigate", action: "reload" });
  }
}, 20);

document.title = "Host";
localStorage.setItem("host-secret", "1");
mount();

Object.assign(window, {
  preview: {
    fs,
    results,
    locations,
    status: () => server.status(),
    navigate,
    remount,
    open: (path: string) => window.open(origin + path, "_blank") !== null,
  },
});
