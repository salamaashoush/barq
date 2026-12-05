import { render } from "@barqjs/web";

import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import { type PreviewConsole, previewConsole } from "../console.ts";
import { PreviewFrame } from "../frame.tsx";
import { PREVIEW_COMPILER } from "../protocol.ts";
import { previewServer } from "../server.ts";
import type { PreviewSession } from "../session.ts";
import { namedApp } from "./many-app.ts";

const params = new URLSearchParams(location.search);
const origin = params.get("origin") ?? "";
const names = ["alpha", "beta", "gamma"].slice(0, Number(params.get("count") ?? "2"));

interface Attached {
  session: PreviewSession;
  shown: string;
}

const previews = names.map((name) => {
  const fs = virtualFs(namedApp(name));
  const server = previewServer({ fs, wasmURL: origin + PREVIEW_COMPILER, idleMs: 50 });
  const log = previewConsole({ server, origin });
  const attached: Attached[] = [];
  const locations: string[] = [];
  const console: PreviewConsole = {
    ...log,
    attach(session, shown) {
      attached.push({ session, shown });
      log.attach(session, shown);
    },
  };
  return { name, fs, server, log, console, attached, locations };
});

render(
  () => (
    <main>
      {previews.map((preview) => (
        <div style={{ height: "240px" }} data-preview={preview.name}>
          <PreviewFrame
            server={preview.server}
            origin={origin}
            console={preview.console}
            onLocation={(path) => preview.locations.push(path)}
          />
        </div>
      ))}
    </main>
  ),
  document.body,
);

/** Runs `expression` in preview `at`'s latest page shown as `shown`, answered as JSON. */
async function read(at: number, shown: string, expression: string): Promise<unknown> {
  const session = previews[at]?.attached.findLast((one) => one.shown === shown)?.session;
  if (session === undefined) throw new Error(`no ${shown} page yet`);
  const result = await session.evaluate("page", `JSON.stringify(${expression})`);
  if (result.thrown !== undefined) throw new Error(JSON.stringify(result.thrown));
  return result.value.kind === "string" ? (JSON.parse(result.value.text) as unknown) : undefined;
}

function open(at: number): void {
  const frame = document.querySelectorAll('[data-slot="preview-frame"]')[at];
  frame?.querySelector<HTMLButtonElement>('button[aria-label="Open in a new tab"]')?.click();
}

Object.assign(window, {
  previews: {
    count: previews.length,
    names,
    write: (at: number, path: string, text: string) => previews[at]?.fs.write(path, text),
    entries: (at: number) => previews[at]?.log.entries().map((entry) => entry.text) ?? [],
    shown: (at: number) => previews[at]?.attached.map((one) => one.shown) ?? [],
    locations: (at: number) => previews[at]?.locations ?? [],
    read,
    open,
  },
});
