import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import { memoryPackageCache } from "../../npm/cache.ts";
import { previewConsole } from "../console.ts";
import { PREVIEW_SANDBOX, hostPreview } from "../host.ts";
import { PREVIEW_COMPILER, PREVIEW_REFRESH, type PreviewUpdate } from "../protocol.ts";
import { previewServer } from "../server.ts";
import type { PreviewSession } from "../session.ts";
import { HOT_APP } from "./hot-app.ts";

const params = new URLSearchParams(location.search);
const origin = params.get("origin") ?? "";
const registry = params.get("registry") ?? "";
const fs = virtualFs(HOT_APP);
const server = previewServer({
  fs,
  wasmURL: origin + PREVIEW_COMPILER,
  refreshURL: origin + PREVIEW_REFRESH,
  idleMs: 50,
  npm: { registry, cache: memoryPackageCache() },
});
const log = previewConsole({ server, origin });
const frame = document.createElement("iframe");
const sessions: PreviewSession[] = [];
const hot: unknown[] = [];
const updates: PreviewUpdate[] = [];
server.onUpdate((update) => updates.push(update));

hostPreview({
  server,
  origin,
  onSession(session) {
    if (session.page !== frame.contentWindow) return;
    sessions.push(session);
    log.attach(session, "frame");
    session.listen((event) => {
      if (event.type === "hot") hot.push(event);
    });
  },
  onNetwork: (event) => log.record(event),
});

frame.sandbox.value = PREVIEW_SANDBOX;
frame.src = `${origin}/`;
document.body.append(frame);

/** Runs `expression` in the page and answers its value, read as JSON; nothing is logged. */
async function read(expression: string): Promise<unknown> {
  const session = sessions.at(-1);
  if (session === undefined) throw new Error("no page yet");
  const result = await session.evaluate("page", `JSON.stringify(${expression})`);
  if (result.thrown !== undefined) throw new Error(JSON.stringify(result.thrown));
  return result.value.kind === "string" ? (JSON.parse(result.value.text) as unknown) : undefined;
}

Object.assign(window, {
  preview: {
    fs,
    status: () => server.status(),
    entries: () =>
      log.entries().map((entry) => ({
        text: entry.text,
        level: entry.level,
        location: entry.location,
      })),
    sessions: () => sessions.map((one) => ({ id: one.id, reloaded: one.reloaded })),
    hot: () => hot,
    updates: () => updates,
    read,
    source: (url: string) => server.source(url),
  },
});
