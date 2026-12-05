/**
 * Tests run by `previewTests` in Chrome: a host page on `localhost` frames an
 * app on the preview origin and runs the workspace's tests in a worker of
 * that origin beside it. Results come back per test with failures traced to
 * their line, routes and tests-only services answer, a test's logs reach the
 * Console under its own context, a test that does not compile fails alone,
 * and the app's own page keeps running throughout.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Server, createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { barqPlugin, browserEsbuild } from "../compile-setup.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";

interface At {
  uri: string;
  line: number;
}

interface Failure {
  message: string;
  expected?: string;
  actual?: string;
  location?: At;
}

interface Node {
  id: string;
  name: string;
  status?: string;
  location?: At;
  failure?: Failure;
  children?: Node[];
}

interface Line {
  text: string;
  context?: string;
}

let origin: PreviewOrigin;
let host: Server;
let hostUrl = "";

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/tests-host-page.ts", import.meta.url))],
    target: "browser",
    format: "esm",
    conditions: ["bun"],
    plugins: [barqPlugin, browserEsbuild],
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
  await new Promise<void>((resolve) => host.listen(0, "localhost", () => resolve()));
  const address = host.address();
  hostUrl = `http://localhost:${String(typeof address === "object" && address !== null ? address.port : 0)}`;
});

afterAll(async () => {
  host?.close();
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
  throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(last)}`);
}

function leaves(node: Node): Node[] {
  return node.children === undefined ? [node] : node.children.flatMap(leaves);
}

describe("preview tests in Chrome", () => {
  test("run in a worker of the preview origin, traced to their lines", async () => {
    await withChrome(async (page) => {
      await page.open(`${hostUrl}/?origin=${encodeURIComponent(origin.origin)}`);
      await waitFor<string>(page, "preview.shown()", (text) => text === "two: 2", "the app");

      const found = await page.evaluate<Node>('preview.discover("src/math.test.ts")');
      expect(leaves(found).map((one) => [one.id, one.location?.line])).toEqual([
        ["src/math.test.ts::add › adds", 5],
        ["src/math.test.ts::add › subtracts", 10],
        ["src/math.test.ts::add › waits", 14],
        ["src/math.test.ts::reaches a route and a service", 17],
      ]);

      const ran = await page.evaluate<Node>('preview.run("src/math.test.ts")');
      const byId = new Map(
        leaves(ran).map((one) => [one.id.slice("src/math.test.ts::".length), one]),
      );
      expect([...byId].map(([id, one]) => [id, one.status])).toEqual([
        ["add › adds", "passed"],
        ["add › subtracts", "failed"],
        ["add › waits", "skipped"],
        ["reaches a route and a service", "passed"],
        ["gets a fixture", "passed"],
      ]);
      const failed = byId.get("add › subtracts");
      expect(failed?.location).toEqual({ uri: "src/math.test.ts", line: 10 });
      expect(failed?.failure?.location).toMatchObject({ uri: "src/math.test.ts", line: 11 });
      expect(failed?.failure?.expected).toContain("total: 3");
      expect(failed?.failure?.actual).toBe("7");

      const lines = await waitFor<Line[]>(
        page,
        "preview.lines()",
        (list) => list.some((one) => one.text.startsWith("adding")),
        "the test's log",
      );
      expect(lines.find((one) => one.text.startsWith("adding"))?.context).toBe("tests");

      const only = await page.evaluate<Node>(
        'preview.run("src/math.test.ts", ["src/math.test.ts::add › adds"])',
      );
      expect(leaves(only).map((one) => one.status)).toEqual([
        "passed",
        "skipped",
        "skipped",
        "skipped",
        "skipped",
      ]);

      const broken = await page.evaluate<Node>('preview.run("src/broken.test.ts")');
      const failure = leaves(broken).find((one) => one.status === "failed")?.failure;
      expect(failure?.location?.uri).toBe("src/broken.test.ts");
      expect(failure?.location?.line).toBe(3);

      expect(await page.evaluate<string>("preview.shown()")).toBe("two: 2");
      expect(await page.evaluate<number>("preview.sessions()")).toBe(1);
    });
  });

  test("give a test what Vitest does: setup files, inject, env, lazy fixtures, hook cleanups, skip notes", async () => {
    await withChrome(async (page) => {
      await page.open(`${hostUrl}/?origin=${encodeURIComponent(origin.origin)}`);
      await waitFor<string>(page, "preview.shown()", (text) => text === "two: 2", "the app");
      const ran = await page.evaluate<Node>('preview.run("src/parity.test.ts")');
      const statuses = leaves(ran).map((one) => [
        one.id.slice("src/parity.test.ts::".length),
        one.status,
        one.failure?.message,
      ]);
      expect(statuses).toEqual([
        ["sets up only the fixtures a test names", "passed", undefined],
        ["runs a beforeEach cleanup after afterEach", "passed", undefined],
        ["gets the runner's setup, provided values and environment", "passed", undefined],
        ["skips itself with a note", "skipped", undefined],
      ]);
      const lines = await waitFor<Line[]>(
        page,
        "preview.lines()",
        (list) => list.some((one) => one.text.includes("not on this network")),
        "the skip's note",
      );
      expect(lines.find((one) => one.text.includes("not on this network"))?.context).toBe("tests");
    });
  });
});
