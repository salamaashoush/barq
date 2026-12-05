/**
 * The preview's console in Chrome: a host page on `localhost` frames an app
 * on the preview origin that calls every console method, starts module,
 * classic, nested and blob workers, and fails in each way a page can. Only a
 * browser shows what reaches the host from each realm, that its stacks trace
 * back through the inline source maps, that an object logged is read as it is
 * when opened, and that a handle let go is gone.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Server, createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { browserEsbuild } from "../compile-setup.ts";
import {
  FIXTURE_PACKAGES,
  type FixturePackage,
  fixtureRegistry,
} from "../npm/fixtures/registry.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";

interface Frame {
  fn?: string;
  filename?: string;
  lineno?: number;
  colno?: number;
  inApp?: boolean;
  contextLine?: string;
}

interface Arg extends Inspected {
  preview?: Inspected;
}

interface Inspected {
  kind: string;
  value?: string | boolean | Inspected;
  text?: string;
  tag?: string;
  size?: number;
  more?: boolean;
  name?: string;
  params?: string;
  preview?: Inspected;
  items?: Inspected[];
  entries?: InspectedEntry[];
}

interface InspectedEntry {
  key: string | Inspected;
  value: Inspected;
}

interface Place {
  uri: string;
  line: number;
  column?: number;
}

interface Context {
  id: string;
  label: string;
}

interface Group {
  depth: number;
  collapsed?: boolean;
}

interface Row {
  key: string;
  cells: Record<string, Arg>;
}

interface Table {
  columns: string[];
  rows: Row[];
}

interface Entry {
  level?: string;
  kind?: string;
  text: string;
  source?: string;
  repeat?: number;
  args?: Arg[];
  location?: Place;
  stack?: Frame[];
  group?: Group;
  context?: Context;
  table?: Table;
}

interface Exception {
  title: string;
  message: string;
  frames: Frame[];
  location?: Place;
  context: Context;
}

interface NetworkEvent {
  url: string;
  status: number;
  source: string;
  destination: string;
}

const ESC = String.fromCharCode(27);

function explodes(version: string): FixturePackage {
  return {
    name: "explodes",
    version,
    files: {
      "package.json": JSON.stringify({
        name: "explodes",
        version,
        type: "module",
        main: "index.js",
      }),
      "index.js": `export const ok = 1;\nfunction explode() {\n  throw new Error("explodes ${version} at import");\n}\nexplode();\n`,
    },
  };
}

let origin: PreviewOrigin;
let host: Server;
let registry: Server;
let hostUrl = "";
let registryUrl = "";

function listen(server: Server, name: string): Promise<string> {
  return new Promise((resolve) =>
    server.listen(0, name, () => {
      const address = server.address();
      resolve(
        `http://${name}:${String(typeof address === "object" && address !== null ? address.port : 0)}`,
      );
    }),
  );
}

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/console-host-page.ts", import.meta.url))],
    target: "browser",
    format: "esm",
    conditions: ["bun"],
    plugins: [browserEsbuild],
  });
  if (!built.success) throw new AggregateError(built.logs, "the host page did not build");
  const script = await built.outputs[0].text();
  origin = await servePreviewOrigin({ host: "127.0.0.1" });
  host = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://host").pathname;
    const [type, body] =
      path === "/host.js"
        ? ["text/javascript", script]
        : [
            "text/html",
            '<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/host.js"></script></body></html>',
          ];
    response.writeHead(200, { "content-type": type });
    response.end(body);
  });
  hostUrl = await listen(host, "localhost");
  registry = createServer();
  registryUrl = await listen(registry, "127.0.0.1");
  const answer = fixtureRegistry(registryUrl, [
    ...FIXTURE_PACKAGES,
    explodes("1.0.0"),
    explodes("1.1.0"),
  ]);
  registry.on("request", (request, response) => {
    const found = answer(new URL(request.url ?? "/", "http://registry").pathname);
    response.writeHead(found.status, found.headers);
    response.end(found.body);
  });
});

afterAll(async () => {
  host?.close();
  registry?.close();
  await origin?.close();
});

async function waitFor<T>(
  page: Page,
  expression: string,
  done: (value: T) => boolean,
  what: string,
): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 300; attempt++) {
    try {
      const value = await page.evaluate<T>(expression);
      last = value;
      if (done(value)) return value;
    } catch (error) {
      last = error instanceof Error ? error.message : error;
    }
    await Bun.sleep(100);
  }
  throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(last)?.slice(0, 2000)}`);
}

function entries(page: Page): Promise<Entry[]> {
  return page.evaluate<Entry[]>("preview.entries()");
}

function line(list: readonly Entry[], text: string): Entry {
  const found = list.find((entry) => entry.text === text);
  if (found === undefined)
    throw new Error(`no line "${text}" in ${JSON.stringify(list.map((one) => one.text))}`);
  return found;
}

function holds(list: readonly Entry[], text: string): boolean {
  return list.some((entry) => entry.text.includes(text));
}

describe("preview console in Chrome", () => {
  test("every console method, every kind of worker, uncaught errors, live objects, the prompt, preserve log", async () => {
    await withChrome(async (page) => {
      await page.open(`${hostUrl}/?origin=${encodeURIComponent(origin.origin)}`);
      const all = await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) =>
          [
            "nested worker",
            "classic worker",
            "plain worker answered",
            "from a blob",
            "worker failed",
            "rejected on purpose",
            "reading 'y'",
            "/missing.txt",
          ].every((text) => holds(list, text)),
        "every realm's lines",
      );
      const page1 = all.filter((entry) => entry.context?.id === "page");

      const plain = line(page1, "plain 42 true null undefined 10n Symbol(s)");
      expect(plain.args?.map((arg) => arg.kind)).toEqual([
        "string",
        "decimal",
        "boolean",
        "null",
        "undefined",
        "decimal",
        "symbol",
      ]);
      expect(plain.location).toEqual({ uri: "src/main.ts", line: 4, column: 9 });

      expect(
        ["info line", "warn line", "error line", "debug line"].map(
          (text) => line(page1, text).level,
        ),
      ).toEqual(["info", "warn", "error", "debug"]);
      expect(line(page1, "error line").stack?.[0]).toMatchObject({
        filename: "src/main.ts",
        lineno: 8,
        inApp: true,
        contextLine: 'console.error("error line");',
      });
      expect(line(page1, "warn line").stack).toBeUndefined();

      const styled = line(page1, "styled and text 7%");
      expect(styled.args).toHaveLength(1);
      expect(styled.args?.[0]?.value).toBe(
        `${ESC}[0m${ESC}[31m${ESC}[1mstyled${ESC}[0m and text 7%${ESC}[0m`,
      );

      expect(
        ["outer", "inside", "inner", "deeper", "after groups"].map(
          (text) => line(page1, text).group,
        ),
      ).toEqual([
        { depth: 0, collapsed: false },
        { depth: 1 },
        { depth: 1, collapsed: true },
        { depth: 2 },
        undefined,
      ]);

      expect(
        page1.filter((entry) => entry.text.startsWith("default: ")).map((entry) => entry.text),
      ).toEqual(["default: 1", "default: 2"]);
      expect(line(page1, "named: 1").level).toBe("info");
      expect(line(page1, "Count for 'missing' does not exist").level).toBe("warn");
      expect(page1.some((entry) => /^timer: \d+(\.\d+)? ms$/.test(entry.text))).toBe(true);
      expect(line(page1, "Timer 'timer' does not exist").level).toBe("warn");

      const table = page1.find((entry) => entry.table !== undefined)?.table;
      expect(table?.columns).toEqual(["a", "b", "c"]);
      expect(table?.rows.map((row) => row.key)).toEqual(["0", "1"]);
      expect(table?.rows[1]?.cells.c).toEqual({ kind: "boolean", value: true });

      const assertion = line(page1, "Assertion failed: math is broken");
      expect(assertion.level).toBe("error");
      expect(assertion.stack?.[0]).toMatchObject({ filename: "src/main.ts", lineno: 26 });
      expect(holds(page1, "never shown")).toBe(false);
      expect(line(page1, "traced").stack?.[0]).toMatchObject({
        filename: "src/main.ts",
        lineno: 28,
      });
      expect(line(page1, "{dir: 1}").args?.[0]).toEqual({
        kind: "remote",
        preview: {
          kind: "object",
          entries: [{ key: "dir", value: { kind: "decimal", value: "1" } }],
        },
      });
      expect(line(page1, "again").repeat).toBe(3);

      const values =
        line(page1, 'Map(1) {"k" => 1} Set(2) {1, 2} (3) [1, 2, 3] ƒ named(a, b) <body>').args ??
        [];
      expect(values.map((arg) => (arg.kind === "remote" ? arg.preview?.kind : arg.kind))).toEqual([
        "map",
        "set",
        "list",
        "function",
        "node",
      ]);
      expect(values[0]?.preview).toEqual({
        kind: "map",
        entries: [{ key: { kind: "string", value: "k" }, value: { kind: "decimal", value: "1" } }],
        size: 1,
      });
      expect(values[2]?.preview?.items?.map((item) => item.value)).toEqual(["1", "2", "3"]);
      expect(values[3]).toEqual({ kind: "function", name: "named", params: "a, b" });

      const contexts = await page.evaluate<Context[]>("preview.contexts()");
      const labels = contexts.map((context) => context.label);
      for (const label of ["page", "worker.ts", "classic.js", "blob", "nested.ts", "network"]) {
        expect(labels).toContain(label);
      }
      const worker = all.find((entry) => entry.text === 'worker says 3 {from: "worker"}');
      expect(worker).toMatchObject({
        source: "worker.ts",
        location: { uri: "src/worker.ts", line: 3 },
      });
      expect(line(all, "classic worker function").source).toBe("classic.js");
      expect(line(all, "plain worker got 21").source).toBe("plain.ts");
      expect(line(page1, "plain worker answered 42").context?.id).toBe("page");
      expect(line(all, "nested worker true").source).toBe("nested.ts");
      expect(line(all, "from a blob").source).toBe("blob");
      const failed = all.filter((entry) => entry.text.includes("worker failed"));
      expect(failed).toHaveLength(1);
      expect(failed[0]).toMatchObject({
        text: "Uncaught Error: worker failed",
        source: "worker.ts",
        location: { uri: "src/worker.ts", line: 6 },
      });

      const uncaught = line(
        page1,
        "Uncaught TypeError: Cannot read properties of undefined (reading 'y')",
      );
      expect(uncaught.stack?.map((frame) => [frame.fn, frame.filename, frame.lineno])).toEqual([
        ["thrower", "src/boom.ts", 4],
        [undefined, "src/main.ts", 43],
      ]);
      expect(
        line(page1, "Uncaught (in promise) Error: rejected on purpose").location,
      ).toMatchObject({
        uri: "src/main.ts",
        line: 42,
      });
      const exceptions = await page.evaluate<Exception[]>("preview.exceptions()");
      expect(exceptions.map((one) => one.title)).toContain("Uncaught TypeError");
      expect(exceptions.find((one) => one.title === "Uncaught TypeError")).toMatchObject({
        message: "Cannot read properties of undefined (reading 'y')",
        location: { uri: "src/boom.ts", line: 4, column: 24 },
        frames: [
          { fn: "thrower", contextLine: "  console.log(value.x!.y);" },
          { filename: "src/main.ts" },
        ],
      });

      const network = await page.evaluate<NetworkEvent[]>("preview.network()");
      expect(network.find((event) => event.url === "/missing.txt")).toMatchObject({
        status: 404,
        source: "workspace",
      });
      expect(network.find((event) => event.url === "/src/worker.ts")).toMatchObject({
        status: 200,
        destination: "worker",
      });
      expect(line(all, "GET /missing.txt 404")).toMatchObject({
        level: "error",
        source: "network",
      });

      // Logged with count 1, changed to 2 afterwards: opening reads it now.
      const opened = await page.evaluate<Inspected>(`preview.open("{count: 1, nested", 0)`);
      expect(opened.entries?.map((entry) => entry.key)).toEqual(["count", "nested", "list"]);
      expect(opened.entries?.[0]?.value).toEqual({ kind: "decimal", value: "2" });
      expect(opened.entries?.[1]?.value).toEqual({
        kind: "remote",
        preview: {
          kind: "object",
          entries: [{ key: "deep", value: { kind: "object", entries: [], more: true } }],
        },
      });
      expect(opened.entries?.[2]?.value.preview?.kind).toBe("list");
      // Each opening reads one level, so the reader goes as deep as the value does.
      expect(
        await page.evaluate<Inspected>(
          `preview.open("{count: 1, nested", 0, ["nested", "deep", "deeper"])`,
        ),
      ).toEqual({
        kind: "object",
        entries: [{ key: "deepest", value: { kind: "decimal", value: "1" } }],
      });

      await page.evaluate(`preview.evaluate("state.count + 40")`);
      await page.evaluate(`preview.evaluate("nope.x")`);
      await page.evaluate(`preview.evaluate("await Promise.resolve(5)")`);
      const workerId = contexts.find((context) => context.label === "classic.js")?.id ?? "";
      await page.evaluate(`preview.evaluate("typeof importScripts", ${JSON.stringify(workerId)})`);
      const prompted = await waitFor<Entry[]>(
        page,
        "preview.entries().filter((entry) => entry.kind !== undefined)",
        (list) => list.length >= 8,
        "the prompt's lines",
      );
      expect(prompted.map((entry) => [entry.kind, entry.text, entry.level ?? "log"])).toEqual([
        ["input", "state.count + 40", "log"],
        ["result", "42", "log"],
        ["input", "nope.x", "log"],
        ["result", "Uncaught ReferenceError: nope is not defined", "error"],
        ["input", "await Promise.resolve(5)", "log"],
        ["result", "5", "log"],
        ["input", "typeof importScripts", "log"],
        ["result", "function", "log"],
      ]);
      expect(prompted[6]?.context?.label).toBe("classic.js");

      await page.evaluate(`preview.keep("{count: 1, nested", 0)`);
      await page.evaluate("preview.clear()");
      expect(await entries(page)).toEqual([]);
      expect(await page.evaluate<unknown>("preview.openKept()")).toEqual({ gone: "gone" });

      await page.evaluate("preview.reload()");
      const fresh = await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) => holds(list, "reading 'y'"),
        "the lines after a reload",
      );
      expect(
        fresh.filter((entry) => entry.text === "plain 42 true null undefined 10n Symbol(s)"),
      ).toHaveLength(1);
      expect(holds(fresh, "Navigated to")).toBe(false);

      await page.evaluate("preview.preserve(true)");
      await page.evaluate("preview.reload()");
      const kept = await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) => list.filter((entry) => entry.text.includes("reading 'y'")).length >= 2,
        "the lines of two loads",
      );
      expect(
        kept.filter((entry) => entry.text === "plain 42 true null undefined 10n Symbol(s)"),
      ).toHaveLength(2);
      expect(line(kept, "Navigated to /")).toMatchObject({ level: "info" });
    });
  }, 120_000);

  test("a package that throws while it is imported, and a lock change reloading with the log preserved", async () => {
    await withChrome(async (page) => {
      await page.open(
        `${hostUrl}/?origin=${encodeURIComponent(origin.origin)}&registry=${encodeURIComponent(registryUrl)}`,
      );
      const first = await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) => holds(list, "main ran") && holds(list, "explodes 1.0.0 at import"),
        "the import-time error",
      );
      const error = line(first, "Uncaught Error: explodes 1.0.0 at import");
      expect(error.location).toBeUndefined();
      expect(error.stack?.length).toBeGreaterThan(0);
      for (const frame of error.stack ?? []) {
        expect(frame.inApp).toBe(false);
        expect(frame.filename?.startsWith("@deps/")).toBe(true);
      }
      expect(holds(first, "never")).toBe(false);
      const exceptions = await page.evaluate<Exception[]>("preview.exceptions()");
      expect(exceptions).toHaveLength(1);
      expect(exceptions[0]).toMatchObject({
        title: "Uncaught Error",
        message: "explodes 1.0.0 at import",
      });
      const network = await page.evaluate<NetworkEvent[]>("preview.network()");
      expect(
        network.some((event) => event.source === "deps" && event.url.includes("explodes@1.0.0")),
      ).toBe(true);

      await page.evaluate("preview.preserve(true)");
      await page.evaluate(
        `preview.fs.write("package.json", JSON.stringify({ name: "explodes-app", dependencies: { explodes: "1.1.0" } }))`,
      );
      const after = await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) => holds(list, "explodes 1.1.0 at import"),
        "the error of the version the lock moved to",
      );
      expect(holds(after, "explodes 1.0.0 at import")).toBe(true);
      expect(line(after, "Navigated to /")).toMatchObject({ level: "info" });
      expect(after.filter((entry) => entry.text === "main ran")).toHaveLength(2);
      expect(await page.evaluate<string>(`preview.fs.read(".playground/lock.json")`)).toContain(
        "explodes@1.1.0",
      );
    });
  }, 120_000);
});
