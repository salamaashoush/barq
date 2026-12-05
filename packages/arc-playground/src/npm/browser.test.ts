/**
 * npm dependencies in Chrome: a fixture registry on its own origin, the
 * playground's IndexedDB as the cache, and an app whose library and worker
 * import React. Only a browser shows that one React module serves the app,
 * its JSX runtime and the library, that a worker loads the same URLs, and
 * that a reload with the network gone runs from the cache.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Server, createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { browserEsbuild } from "../compile-setup.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";
import { fixtureRegistry } from "./fixtures/registry.ts";

interface WorkerReport {
  version: string;
  sameReact: boolean;
  reactAt: string;
}

interface AppReport {
  sameReact: boolean;
  reactAt: string;
  jsxSameReact: boolean;
  version: string;
  mode: string;
  client: number;
  date: string;
  wasm: number;
  wasmUrl: string;
  buttonColor: string;
  worker: WorkerReport | string;
  modules: string[];
}

interface BuildProblem {
  message: string;
}

interface BuildStatus {
  state: string;
  problems: readonly BuildProblem[];
}

interface WrittenLock {
  dependencies: Record<string, string>;
}

let origin: PreviewOrigin;
let host: Server;
let registry: Server;
let hostUrl = "";
let registryUrl = "";
let offline = false;
const asked: string[] = [];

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
    entrypoints: [fileURLToPath(new URL("./fixtures/npm-host-page.ts", import.meta.url))],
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
  const answer = fixtureRegistry(registryUrl);
  registry.on("request", (request, response) => {
    if (offline) {
      response.destroy();
      return;
    }
    const path = new URL(request.url ?? "/", "http://registry").pathname;
    asked.push(path);
    const found = answer(path);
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
  throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(last)}`);
}

async function report(page: Page): Promise<AppReport> {
  const [result] = await waitFor<AppReport[]>(
    page,
    "preview.results",
    (list) => list.length >= 1,
    "the app's report",
  );
  return result;
}

describe("npm dependencies in Chrome", () => {
  test("one React across the app, a library and a worker; a reload offline runs from the cache", async () => {
    await withChrome(async (page) => {
      const url = `${hostUrl}/?origin=${encodeURIComponent(origin.origin)}&registry=${encodeURIComponent(registryUrl)}`;
      await page.open(url);
      const first = await report(page);
      expect(first).toMatchObject({
        sameReact: true,
        jsxSameReact: true,
        version: "19.2.0",
        mode: "development",
        client: 1,
        date: "3.6.0:1970-01-01",
        wasm: 42,
        wasmUrl: `${origin.origin}/@npm/wasm-kit@0.3.0/add.wasm`,
        buttonColor: "rgb(102, 51, 153)",
        reactAt: "/@deps/react@19.2.0/index.js",
        worker: {
          version: "19.2.0",
          sameReact: true,
          reactAt: "/@deps/react@19.2.0/index.js",
        },
      });
      expect(first.modules).toContain("/%40npm/styled-kit%401.2.0/dist/kit.woff2");
      const depModules = first.modules.filter((path) => path.startsWith("/@deps/"));
      expect(depModules).toContain("/@deps/react@19.2.0/index.js");
      expect(depModules).toContain("/@deps/date-fns@3.6.0/index.js");
      // Six entries and the chunks they share: one request per import, not one per file.
      expect(new Set(depModules).size).toBeLessThanOrEqual(9);
      const lock = JSON.parse(await page.evaluate<string>("preview.lock()")) as WrittenLock;
      expect(lock.dependencies).toEqual({
        "@tanstack/react-query": "5.59.0",
        "date-fns": "3.6.0",
        react: "19.2.0",
        "styled-kit": "1.2.0",
        "wasm-kit": "0.3.0",
      });
      const online = asked.length;
      expect(online).toBeGreaterThan(0);

      offline = true;
      await page.open(url);
      const second = await report(page);
      expect(second).toMatchObject({
        sameReact: true,
        version: "19.2.0",
        date: "3.6.0:1970-01-01",
        wasm: 42,
      });
      expect(second.modules).toContain("/%40npm/styled-kit%401.2.0/dist/kit.woff2");
      expect((await page.evaluate<BuildStatus>("preview.status()")).problems).toEqual([]);
      expect(asked.length).toBe(online);
    });
  }, 120_000);
});
