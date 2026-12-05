/**
 * The preview in Chrome: a host page on `localhost` frames an app served by
 * the preview origin on `127.0.0.1`, so the frame is cross-site, its service
 * worker is partitioned under the host, and a tab the host opens gets a
 * worker of its own. Only a browser shows whether a service worker answers,
 * a worker module loads from its URL, and the frame is kept out of the page.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Server, createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { browserEsbuild } from "../compile-setup.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";

interface WorkerReport {
  sum: number;
  url: string;
}

interface BuildStatus {
  state: string;
  revision: number;
  problems: readonly BuildProblem[];
}

interface BuildProblem {
  message: string;
}

interface Evaluated {
  result: EvaluatedValue;
}

interface EvaluatedValue {
  value: boolean;
}

interface ProbeResult {
  context: string;
  mark: string;
  origin: string;
  path: string;
  moduleUrl: string;
  answer: number;
  worker: WorkerReport | string;
  wasm: number;
  svg: [string, number];
  css: [string, string];
  parentDocument?: string;
  parentStorage?: string;
  topNavigation?: string;
  pushed?: string;
  error?: string;
}

let origin: PreviewOrigin;
let host: Server;
let hostUrl = "";

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/host-page.ts", import.meta.url))],
    target: "browser",
    format: "esm",
    conditions: ["bun"],
    plugins: [browserEsbuild],
  });
  if (!built.success) throw new AggregateError(built.logs, "the host page did not build");
  const script = await built.outputs[0].text();
  origin = await servePreviewOrigin({ host: "127.0.0.1" });
  // node:http rather than Bun.serve: the happy-dom preload has replaced the
  // global Response, which Bun.serve cannot send.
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

function results(page: Page): Promise<ProbeResult[]> {
  return waitFor<ProbeResult[]>(page, "preview.results", () => true, "results");
}

describe("preview origin in Chrome", () => {
  test("serves a multi-file app on its own origin, real URLs, isolated, last good build kept", async () => {
    await withChrome(async (page) => {
      await page.open(`${hostUrl}/?origin=${encodeURIComponent(origin.origin)}`);

      const [first] = await waitFor<ProbeResult[]>(
        page,
        "preview.results",
        (list) => list.length >= 1,
        "the app's first report",
      );
      expect(first?.error).toBeUndefined();
      expect(first).toMatchObject({
        context: "frame",
        mark: "first",
        origin: origin.origin,
        path: "/",
        moduleUrl: `${origin.origin}/src/main.ts`,
        answer: 42,
        worker: { sum: 42, url: `${origin.origin}/src/worker.ts` },
        wasm: 42,
        svg: ["/src/logo.svg", 24],
        css: ["yes", "yes"],
        parentDocument: "SecurityError",
        parentStorage: "SecurityError",
        topNavigation: "SecurityError",
        pushed: "/about?tab=1",
      });
      expect(await page.evaluate<string>("document.title")).toBe("Host");
      expect(await page.evaluate<string>("location.hash")).toBe("");
      expect(await page.evaluate<string[]>("preview.locations")).toEqual([
        "load /",
        "push /about?tab=1",
      ]);

      await page.evaluate(`preview.navigate({ type: "barq-preview:navigate", action: "reload" })`);
      const reloaded = await waitFor<ProbeResult[]>(
        page,
        "preview.results",
        (list) => list.length >= 2,
        "the report after a reload at /about",
      );
      expect(reloaded[1]).toMatchObject({ path: "/about", mark: "first", wasm: 42 });
      expect((await page.evaluate<string[]>("preview.locations")).at(-1)).toBe("load /about?tab=1");

      const revision = (await page.evaluate<BuildStatus>("preview.status()")).revision;
      await page.evaluate(
        `preview.fs.write("src/mark.ts", 'export const mark = (): string => "second";\\n')`,
      );
      await page.evaluate(
        `preview.fs.write("src/math.ts", "export const add = (a: number, b: number) => a +")`,
      );
      const failed = await waitFor<BuildStatus>(
        page,
        "preview.status()",
        (status) => status.state === "failed",
        "the build to fail",
      );
      expect(failed.revision).toBe(revision);
      expect(failed.problems.map((one) => one.message)).toEqual(["Unexpected end of file"]);
      await Bun.sleep(600);
      expect((await results(page)).length).toBe(2);

      await page.evaluate(
        `preview.fs.write("src/math.ts", "export const add = (a: number, b: number) => a + b;")`,
      );
      const third = await waitFor<ProbeResult[]>(
        page,
        "preview.results",
        (list) => list.length >= 3,
        "the report after the build compiled again",
      );
      expect(third[2]).toMatchObject({ path: "/about", mark: "second", worker: { sum: 42 } });
      expect((await page.evaluate<BuildStatus>("preview.status()")).revision).toBe(revision + 1);

      for (const count of [4, 5, 6, 7]) {
        const started = Date.now();
        await page.evaluate("preview.remount()");
        await waitFor<ProbeResult[]>(
          page,
          "preview.results",
          (list) => list.length >= count,
          `report ${String(count)}, from a frame mounted by a new host`,
        );
        expect(Date.now() - started).toBeLessThan(10_000);
      }

      const opened = (await page.send("Runtime.evaluate", {
        expression: `preview.open("/tab")`,
        userGesture: true,
        returnByValue: true,
      })) as Evaluated;
      expect(opened.result.value).toBe(true);
      const tab = await waitFor<ProbeResult[]>(
        page,
        "preview.results",
        (list) => list.some((one) => one.context === "tab"),
        "the report from the preview opened in a tab",
      );
      expect(tab.find((one) => one.context === "tab")).toMatchObject({
        origin: origin.origin,
        path: "/tab",
        mark: "second",
        worker: { sum: 42 },
        wasm: 42,
        svg: ["/src/logo.svg", 24],
        css: ["yes", "yes"],
      });
    });
  }, 120_000);

  test("a preview opened with no playground behind it says so", async () => {
    await withChrome(async (page) => {
      await page.open(`${origin.origin}/somewhere`);
      expect(
        await waitFor<string>(
          page,
          "document.getElementById('status')?.textContent ?? ''",
          (text) => text !== "" && text !== "Starting the preview",
          "the boot page's verdict",
        ),
      ).toBe("Open this preview from its playground.");
    });
  }, 60_000);
});
