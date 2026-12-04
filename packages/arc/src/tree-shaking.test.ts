/**
 * What a page pays for the parts of arc it does not use.
 *
 * Each probe bundles one import the way an application's bundler would and
 * looks for code that only another feature needs. A name appearing here means
 * a module that feature owns was reached through a static import.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, describe, expect, test } from "bun:test";

import { barqPlugin } from "./compile-setup.ts";

const root = fileURLToPath(new URL("./index.ts", import.meta.url));
// Inside the package, so the probe resolves arc's dependencies as arc does.
const workspace = mkdtempSync(
  join(fileURLToPath(new URL("../node_modules/", import.meta.url)), "barq-arc-treeshake-"),
);

afterAll(() => rmSync(workspace, { recursive: true, force: true }));

let probes = 0;

async function bundle(source: string): Promise<string> {
  const entry = join(workspace, `probe${String(probes++)}.tsx`);
  writeFileSync(entry, source.replaceAll("<arc>", root));
  const result = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    conditions: ["barq"],
    minify: false,
    plugins: [barqPlugin],
    external: ["@barqjs/core", "@barqjs/web", "@barqjs/css", "@barqjs/server"],
  });
  if (!result.success) throw new AggregateError(result.logs, "the probe did not build");
  return await result.outputs[0]!.text();
}

/** Which of `marks` the bundle holds, so a failure names them rather than printing the bundle. */
function carried(out: string, marks: readonly string[]): string[] {
  return marks.filter((mark) => out.includes(mark));
}

const DRAG_AND_DROP = ["class DragSession", "class ListDropTargetDelegate", "dragStartedKeyboard"];

describe("drag and drop", () => {
  test("a list that never reorders carries none of it", async () => {
    const out = await bundle(`
      import { List } from "<arc>";
      globalThis.probe = List;
    `);
    expect(carried(out, DRAG_AND_DROP)).toEqual([]);
  });

  test("a data table carries none of it", async () => {
    const out = await bundle(`
      import { DataTable } from "<arc>";
      globalThis.probe = DataTable;
    `);
    expect(carried(out, DRAG_AND_DROP)).toEqual([]);
  });

  test("a list that reorders brings it through listReorder", async () => {
    const out = await bundle(`
      import { List, listReorder } from "<arc>";
      globalThis.probe = [List, listReorder];
    `);
    expect(carried(out, DRAG_AND_DROP)).toEqual(DRAG_AND_DROP);
  });
});

const HOSTS = ["function Toaster(", "function ConfirmHost(", "function ModalHost("];

describe("the provider's hosts", () => {
  test("a provider alone carries none of them", async () => {
    const out = await bundle(`
      import { ArcProvider } from "<arc>";
      globalThis.probe = ArcProvider;
    `);
    expect(carried(out, HOSTS)).toEqual([]);
  });

  test("each comes with the call that mounts it", async () => {
    const out = await bundle(`
      import { ArcProvider, confirm, openModal } from "<arc>";
      import { toast } from "@barqjs/ui/sonner";
      globalThis.probe = [ArcProvider, confirm, openModal, toast];
    `);
    expect(carried(out, HOSTS)).toEqual(HOSTS);
  });
});

test("a data table asks through no confirm() dialog of its own", async () => {
  const out = await bundle(`
    import { DataTable } from "<arc>";
    globalThis.probe = DataTable;
  `);
  expect(carried(out, ["function ConfirmHost("])).toEqual([]);
});
