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

interface Split {
  /** The chunk a page loads first. */
  entry: string;
  /** Every chunk, the entry and what it imports on demand. */
  all: string;
}

/** As `bundle`, split as an application's bundler splits at a dynamic import. */
async function split(source: string): Promise<Split> {
  const entry = join(workspace, `probe${String(probes++)}.tsx`);
  writeFileSync(entry, source.replaceAll("<arc>", root));
  const result = await Bun.build({
    entrypoints: [entry],
    target: "browser",
    conditions: ["barq"],
    minify: false,
    splitting: true,
    plugins: [barqPlugin],
    external: ["@barqjs/core", "@barqjs/web", "@barqjs/css", "@barqjs/server"],
  });
  if (!result.success) throw new AggregateError(result.logs, "the probe did not build");
  const texts = await Promise.all(result.outputs.map(async (output) => await output.text()));
  const first = result.outputs.findIndex((output) => output.kind === "entry-point");
  return { entry: texts[first] ?? "", all: texts.join("\n") };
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

const FILTER = ["function CommandInput(", "function comboBoxState("];
const SHEET = ["function DrawerContent("];
const ENCODER = ["function encodeQrMatrix(", "function rsGenerator("];

describe("what a part fetches when it is first used", () => {
  test("a context picker's filter arrives when it opens", async () => {
    const out = await split(`
      import { ContextPicker } from "<arc>";
      globalThis.probe = ContextPicker;
    `);
    expect(carried(out.entry, FILTER)).toEqual([]);
    expect(carried(out.all, FILTER)).toEqual(FILTER);
  });

  test("a responsive overlay's sheet arrives when it draws one", async () => {
    const out = await split(`
      import { ResponsiveOverlay } from "<arc>";
      globalThis.probe = ResponsiveOverlay;
    `);
    expect(carried(out.entry, SHEET)).toEqual([]);
    expect(carried(out.all, SHEET)).toEqual(SHEET);
  });

  test("a QR code's encoder arrives with the first code drawn", async () => {
    const out = await split(`
      import { QrCode } from "<arc>";
      globalThis.probe = QrCode;
    `);
    expect(carried(out.entry, ENCODER)).toEqual([]);
    expect(carried(out.all, ENCODER)).toEqual(ENCODER);
  });
});

/** ui's scale, which `@barqjs/ui/theme` registers on import. */
const SCALE = ["@layer barq.base{"];

describe("the theme", () => {
  test("a component from the barrel carries none of it", async () => {
    const out = await bundle(`
      import { Meter, TONES } from "<arc>";
      globalThis.probe = [Meter, TONES];
    `);
    expect(carried(out, SCALE)).toEqual([]);
  });

  test("the provider brings the scale with what it installs", async () => {
    const out = await bundle(`
      import { ArcProvider } from "<arc>";
      globalThis.probe = ArcProvider;
    `);
    expect(carried(out, SCALE)).toEqual(SCALE);
  });
});
