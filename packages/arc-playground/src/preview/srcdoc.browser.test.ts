/**
 * Single-origin `srcdoc` preview in real Chrome: verifies opaque-origin
 * isolation (`window.origin === "null"`, parent storage inaccessible),
 * TypeScript + `tsconfig.json` `@/*` path resolution, CSS injection,
 * `MessageChannel` `fetch()` routing, `PreviewBridge.call()` services, and
 * `console.log` capture with zero separate preview origin.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { barqPlugin, browserEsbuild } from "../compile-setup.ts";

const require = createRequire(import.meta.url);

interface SrcdocReport {
  origin: string;
  text: string;
  color: string;
  parentStorageReadable: boolean;
}

interface SrcdocState {
  ready: boolean;
  error?: string;
  console: string[];
  routes: string[];
  services: string[];
  reported?: SrcdocReport;
}

let host: Server;
let hostUrl = "";

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/srcdoc-host-page.ts", import.meta.url))],
    target: "browser",
    format: "esm",
    conditions: ["bun"],
    plugins: [barqPlugin, browserEsbuild],
  });
  if (!built.success) throw new AggregateError(built.logs, "srcdoc host page did not build");
  const script = await built.outputs[0].text();
  const wasmBytes = readFileSync(require.resolve("esbuild-wasm/esbuild.wasm"));

  host = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://host").pathname;
    if (path === "/host.js") {
      response.writeHead(200, { "content-type": "text/javascript; charset=utf-8" });
      response.end(script);
      return;
    }
    if (path === "/esbuild.wasm") {
      response.writeHead(200, { "content-type": "application/wasm" });
      response.end(wasmBytes);
      return;
    }
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(
      '<!doctype html><html><head><meta charset="utf-8"></head><body><script type="module" src="/host.js"></script></body></html>',
    );
  });

  hostUrl = await new Promise((resolve) =>
    host.listen(0, "127.0.0.1", () => {
      const address = host.address();
      resolve(
        `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`,
      );
    }),
  );
});

afterAll(() => {
  host?.close();
});

async function waitForState(page: Page): Promise<SrcdocState> {
  let last: SrcdocState | undefined;
  for (let i = 0; i < 150; i++) {
    last = await page.evaluate<SrcdocState>("window.__SRCDOC_STATE__");
    if (last?.error) throw new Error(`srcdoc host error: ${last.error}`);
    if (last?.ready) return last;
    await Bun.sleep(100);
  }
  throw new Error(`timed out waiting for srcdoc preview; last: ${JSON.stringify(last)}`);
}

describe("srcdoc preview in Chrome", () => {
  test("runs opaque-origin preview with TS aliases, CSS, fetch routes, services, and console", async () => {
    await withChrome(async (page) => {
      await page.open(hostUrl);
      const state = await waitForState(page);
      expect(state.reported).toBeDefined();
      expect(state.reported!.origin).toBe("null");
      expect(state.reported!.parentStorageReadable).toBe(false);
      expect(state.reported!.text).toBe("Hello, Barq! 42");
      expect(state.reported!.color).toBe("rgb(1, 2, 3)");
      expect(state.routes).toContain("/api/hello");
      expect(state.services).toContain("math.double");
      expect(state.console.some((line) => line.includes("srcdoc-booted"))).toBe(true);
    });
  });
});
