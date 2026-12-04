import type { InspectedEntry, InspectedValue } from "@barqjs/arc";
import type { LogEntry } from "@barqjs/arc-workbench";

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

hostPreview({
  server,
  origin,
  onSession: (session) =>
    log.attach(session, session.page === frame.contentWindow ? "frame" : "tab"),
  onNetwork: (event) => log.record(event),
});

function navigate(message: NavigateMessage): void {
  frame.contentWindow?.postMessage(message, origin);
}

frame.sandbox.value = PREVIEW_SANDBOX;
frame.src = `${origin}/`;
document.body.append(frame);

/** A value as JSON: a remote value's preview without its loader. */
function argument(value: InspectedValue): unknown {
  return JSON.parse(JSON.stringify(value)) as unknown;
}

async function load(value: InspectedValue | undefined, path: readonly string[]): Promise<unknown> {
  let at = value;
  for (const step of ["", ...path]) {
    if (step !== "") {
      const members: readonly InspectedEntry[] =
        at?.kind === "object" || at?.kind === "error" ? (at.entries ?? []) : [];
      at = members.find((member) => member.key === step)?.value;
    }
    if (at?.kind !== "remote") throw new Error(`${step === "" ? "the value" : step} is no handle`);
    try {
      at = await at.load();
    } catch (error) {
      return { gone: error instanceof Error ? error.message : String(error) };
    }
  }
  return argument(at as InspectedValue);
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

let kept: InspectedValue | undefined;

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
    /** Opens a line's value, then each field of `path` in what opened, as a reader clicks down. */
    open(text: string, index: number, path: readonly string[] = []): Promise<unknown> {
      return load(find(text).args?.[index], path);
    },
    keep(text: string, index: number): void {
      kept = find(text).args?.[index];
    },
    openKept(): Promise<unknown> {
      return load(kept, []);
    },
    evaluate: (expression: string, context?: string) => log.evaluate(expression, context),
    clear: () => log.clear(),
    preserve: (on: boolean) => log.setPreserveLog(on),
    reload: () => navigate({ type: "barq-preview:navigate", action: "reload" }),
  },
});
