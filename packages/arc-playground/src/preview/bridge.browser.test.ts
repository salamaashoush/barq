/**
 * The adapter's bridges in Chrome: a host page on `localhost` frames an app on
 * the preview origin that reaches the host only through them. A provider runs
 * before the app, service calls from the page and from a worker come back
 * with their values and errors, a `fetch` to the preview's own origin is
 * answered by a route, and a virtual module the host rewrites reaches the
 * page as a hot update rather than a reload.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Server, createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { barqPlugin, browserEsbuild } from "../compile-setup.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";

interface Network {
  url: string;
  method: string;
  source: string;
}

let origin: PreviewOrigin;
let host: Server;
let hostUrl = "";

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/bridge-host-page.ts", import.meta.url))],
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

describe("preview bridges in Chrome", () => {
  test("providers, services, routes and env modules reach the playground", async () => {
    await withChrome(async (page) => {
      await page.open(`${hostUrl}/?origin=${encodeURIComponent(origin.origin)}`);
      const [result] = await waitFor<unknown[]>(
        page,
        "preview.results",
        (list) => list.length >= 1,
        "the app's report",
      );
      expect(result).toEqual({
        order: ["provider", "app"],
        signed: "signed hello for the page",
        sum: 5,
        failed: "the host said no",
        unknown: 'This playground has no service "nothing".',
        uncloneable: expect.stringContaining("could not be cloned"),
        route: {
          status: 200,
          type: "application/json",
          body: { method: "POST", url: `${origin.origin}/api/echo?x=1`, body: "ping" },
        },
        worker: 42,
      });
      const network = await page.evaluate<Network[]>("preview.network()");
      expect(network).toContainEqual({ url: "/api/echo?x=1", method: "POST", source: "route" });

      expect(await page.evaluate<string>("preview.greetingShown()")).toBe("hello from the host");
      await page.evaluate("preview.setGreeting('edited in the host'), true");
      await waitFor<string>(
        page,
        "preview.greetingShown()",
        (text) => text === "edited in the host",
        "the virtual module's update",
      );
      expect(await page.evaluate<number>("preview.sessions()")).toBe(1);
    });
  });
});
