import type { LogEntry, LogValue } from "@barqjs/arc-workbench";

import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import { memoryPackageCache } from "../../npm/cache.ts";
import { previewConsole } from "../console.ts";
import { PREVIEW_SANDBOX, hostPreview } from "../host.ts";
import { type NavigateMessage, PREVIEW_COMPILER } from "../protocol.ts";
import { previewServer } from "../server.ts";
import { CONSOLE_APP, explodingApp } from "./console-app.ts";

const params = new URLSearchParams(location.search);
const origin = params.get("origin") ?? "";
const registry = params.get("registry");
const fs = virtualFs(registry === null ? CONSOLE_APP : explodingApp("1.0.0"));
const server = previewServer({
  fs,
  wasmURL: origin + PREVIEW_COMPILER,
  idleMs: 50,
  ...(registry === null ? {} : { npm: { registry, cache: memoryPackageCache() } }),
});
const log = previewConsole({ server, origin });
const frame = document.createElement("iframe");
let loaded = 0;

hostPreview({
  server,
  origin,
  onSession: (session) =>
    log.attach(session, session.page === frame.contentWindow ? "frame" : "tab"),
  onNetwork: (event) => log.record(event),
  onLocation(_url, kind, page) {
    if (page === frame.contentWindow && kind === "load") loaded = server.status().revision;
  },
});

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

frame.sandbox.value = PREVIEW_SANDBOX;
frame.src = `${origin}/`;
document.body.append(frame);

function argument(value: LogValue): unknown {
  if (value.kind === "remote") {
    return {
      kind: "remote",
      description: value.description,
      subtype: value.subtype,
      preview: value.preview,
    };
  }
  return value;
}

/** An entry as JSON: its values without their loaders. */
function plain(entry: LogEntry): unknown {
  return {
    ...entry,
    time: undefined,
    args: entry.args?.map(argument),
    table:
      entry.table === undefined
        ? undefined
        : {
            columns: entry.table.columns,
            rows: entry.table.rows.map((row) => ({
              key: row.key,
              cells: Object.fromEntries(
                Object.entries(row.cells).map(([column, cell]) => [column, argument(cell)]),
              ),
            })),
          },
  };
}

let kept: LogValue | undefined;

function find(text: string): LogEntry {
  const entry = log.entries().find((one) => one.text.includes(text));
  if (entry === undefined) throw new Error(`no line holds ${text}`);
  return entry;
}

Object.assign(window, {
  preview: {
    fs,
    status: () => server.status(),
    entries: () => log.entries().map(plain),
    exceptions: () => log.exceptions(),
    network: () => log.network(),
    contexts: () => log.contexts(),
    async open(text: string, index: number): Promise<unknown> {
      const value = find(text).args?.[index];
      if (value?.kind !== "remote")
        throw new Error(`argument ${String(index)} of ${text} is no handle`);
      try {
        return await value.load();
      } catch (error) {
        return { gone: error instanceof Error ? error.message : String(error) };
      }
    },
    keep(text: string, index: number): void {
      kept = find(text).args?.[index];
    },
    async openKept(): Promise<unknown> {
      if (kept?.kind !== "remote") throw new Error("nothing kept");
      try {
        return await kept.load();
      } catch (error) {
        return { gone: error instanceof Error ? error.message : String(error) };
      }
    },
    evaluate: (expression: string, context?: string) => log.evaluate(expression, context),
    clear: () => log.clear(),
    preserve: (on: boolean) => log.setPreserveLog(on),
    reload: () => navigate({ type: "barq-preview:navigate", action: "reload" }),
  },
});
