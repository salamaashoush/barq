/**
 * Live reload in Chrome: a host page on `localhost` frames a React app on the
 * preview origin, whose React, React DOM and React's refresh runtime install
 * from a registry on a third origin, published from this package's own
 * `node_modules`. Only a browser shows that a stylesheet swaps, a module takes
 * its update through `import.meta.hot`, a component keeps its state across an
 * edit, and the page reloads, its log kept, when nothing accepts a change.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { type Server, createServer } from "node:http";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { barqPlugin, browserEsbuild } from "../compile-setup.ts";
import { type FixturePackage, fixtureRegistry } from "../npm/fixtures/registry.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";

interface Place {
  uri: string;
  line: number;
}

interface Entry {
  text: string;
  level?: string;
  location?: Place;
}

interface Manifest {
  version: string;
}

interface HotSession {
  id: number;
  reloaded: boolean;
}

interface HotEvent {
  status: string;
  modules?: string[];
  reason?: string;
}

interface Status {
  state: string;
  revision: number;
}

interface Ticker {
  version: number;
  runs: number;
  disposed: number;
}

const require = createRequire(import.meta.url);

/** A package as it is installed here, published as the registry serves it. */
function installed(name: string, from = import.meta.url): FixturePackage {
  const resolve = createRequire(from).resolve;
  const root = dirname(resolve(`${name}/package.json`));
  const files: Record<string, string | Uint8Array> = {};
  function walk(folder: string): void {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(path);
      } else if (entry.isFile()) {
        files[relative(root, path)] = readFileSync(path);
      }
    }
  }
  walk(root);
  files["package.json"] = readFileSync(join(root, "package.json"), "utf8");
  const manifest = JSON.parse(files["package.json"]) as Manifest;
  return { name, version: manifest.version, files };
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
    entrypoints: [fileURLToPath(new URL("./fixtures/hot-host-page.ts", import.meta.url))],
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
  hostUrl = await listen(host, "localhost");
  registry = createServer();
  registryUrl = await listen(registry, "127.0.0.1");
  const reactDom = require.resolve("react-dom/package.json");
  const answer = fixtureRegistry(registryUrl, [
    installed("react"),
    installed("react-dom"),
    installed("scheduler", reactDom),
    installed("react-refresh"),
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

function read<T>(page: Page, expression: string): Promise<T> {
  return page.evaluate<T>(`preview.read(${JSON.stringify(expression)})`);
}

function write(page: Page, path: string, text: string): Promise<unknown> {
  return page.evaluate(`preview.fs.write(${JSON.stringify(path)}, ${JSON.stringify(text)})`);
}

async function edit(page: Page, path: string, from: string, to: string): Promise<void> {
  const text = await page.evaluate<string>(`preview.fs.read(${JSON.stringify(path)})`);
  if (!text.includes(from)) throw new Error(`${path} has no ${from}`);
  await write(page, path, text.replace(from, to));
}

function count(list: readonly Entry[], text: string): number {
  return list.filter((entry) => entry.text === text).length;
}

describe("live reload in Chrome", () => {
  test("styles, modules and components update in place; a page load takes the rest", async () => {
    await withChrome(async (page) => {
      await page.open(
        `${hostUrl}/?origin=${encodeURIComponent(origin.origin)}&registry=${encodeURIComponent(registryUrl)}`,
      );
      await waitFor<string>(
        page,
        `preview.read("document.querySelector('#count')?.textContent ?? ''")`,
        (text) => text === "Count: 0",
        "the counter",
      );
      await waitFor<string>(
        page,
        `preview.read("window.workerSaid ?? ''")`,
        (text) => text === "hello from the worker",
        "the worker",
      );
      const firstSession = (await page.evaluate<HotSession[]>("preview.sessions()")).length;
      for (let click = 0; click < 3; click++) {
        await read(page, "document.querySelector('#count').click()");
      }
      expect(await read<string>(page, "document.querySelector('#count').textContent")).toBe(
        "Count: 3",
      );

      // A component: refreshed in place, its state and its parent's kept.
      await edit(page, "src/Counter.tsx", "Count: {count}", "Clicks: {count}");
      await waitFor<string>(
        page,
        `preview.read("document.querySelector('#count').textContent")`,
        (text) => text === "Clicks: 3",
        "the refreshed counter",
      );
      expect(await read<string>(page, "document.querySelector('#text').value")).toBe("typed");
      const hot = await page.evaluate<HotEvent[]>("preview.hot()");
      expect(hot.at(-1)).toMatchObject({ status: "updated", modules: ["/src/Counter.tsx"] });

      // A module that is not a component hands its update to the component importing it.
      await edit(page, "src/label.ts", "first label", "second label");
      await waitFor<string>(
        page,
        `preview.read("document.querySelector('#label').textContent")`,
        (text) => text === "second label",
        "the label through App",
      );
      expect(await read<string>(page, "document.querySelector('#count').textContent")).toBe(
        "Clicks: 3",
      );

      // A syntax error mid-edit leaves the page, and its state, as they were.
      await edit(page, "src/Counter.tsx", "Clicks: {count}", "Clicks: {count");
      await waitFor<Status>(
        page,
        "preview.status()",
        (status) => status.state === "failed",
        "the failed build",
      );
      expect(await read<string>(page, "document.querySelector('#count').textContent")).toBe(
        "Clicks: 3",
      );
      await edit(page, "src/Counter.tsx", "Clicks: {count", "Taps: {count}");
      await waitFor<string>(
        page,
        `preview.read("document.querySelector('#count').textContent")`,
        (text) => text === "Taps: 3",
        "the counter after the fix",
      );

      // A stylesheet imported by a module, and one linked from the page, swap.
      await edit(page, "src/app.css", "rgb(255, 0, 0)", "rgb(0, 128, 0)");
      await waitFor<string>(
        page,
        `preview.read("getComputedStyle(document.querySelector('#label')).color")`,
        (color) => color === "rgb(0, 128, 0)",
        "the imported stylesheet",
      );
      expect(
        await read<number>(page, "document.querySelectorAll('style[data-preview-css]').length"),
      ).toBe(1);
      await edit(page, "src/linked.css", "rgb(255, 255, 255)", "rgb(0, 0, 255)");
      await waitFor<string>(
        page,
        `preview.read("getComputedStyle(document.body).backgroundColor")`,
        (color) => color === "rgb(0, 0, 255)",
        "the linked stylesheet",
      );
      expect(await read<number>(page, "document.querySelectorAll('link').length")).toBe(1);

      // import.meta.hot: a module accepting itself, with dispose and data, and
      // the entry accepting a dependency.
      await edit(
        page,
        "src/ticker.ts",
        "export const version = 1;",
        'export const version = 2;\nconsole.log("ticker", version);',
      );
      await waitFor<Ticker>(
        page,
        `preview.read("window.ticker")`,
        (ticker) => ticker.version === 2,
        "the ticker's update",
      );
      expect(await read<Ticker>(page, "window.ticker")).toEqual({
        version: 2,
        runs: 2,
        disposed: 1,
      });
      expect(await read<number>(page, "window.accepted")).toBe(2);
      await edit(page, "src/dep.ts", "value = 1", "value = 2");
      await waitFor<number>(
        page,
        `preview.read("window.depValue")`,
        (value) => value === 2,
        "the accepted dependency",
      );

      // A component module that gains an export it cannot refresh hands the
      // update to its importer, which refreshes in its place.
      await edit(
        page,
        "src/Counter.tsx",
        "export function Counter() {",
        'export const unit = "taps";\n\nexport function Counter() {',
      );
      await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) =>
          list.some(
            (entry) =>
              entry.text ===
              "[hmr] invalidate /src/Counter.tsx: Could not Fast Refresh (new export)",
          ) && count(list, "[hmr] hot updated: /src/App.tsx") === 2,
        "the update handed to App",
      );

      // The console is the same session: one load, and the new module's line
      // traced through the version the page runs.
      const kept = await page.evaluate<Entry[]>("preview.entries()");
      expect(count(kept, "main ran")).toBe(1);
      expect((await page.evaluate<HotSession[]>("preview.sessions()")).length).toBe(firstSession);
      const ticker = kept.find((entry) => entry.text === "ticker 2");
      expect(ticker?.location).toMatchObject({ uri: "src/ticker.ts", line: 9 });
      expect(await read<string>(page, "document.querySelector('#count').textContent")).toBe(
        "Taps: 3",
      );

      // Nothing above config.ts accepts it: the page loads again, its log kept.
      await edit(page, "src/config.ts", '"first"', '"second"');
      await waitFor<string>(
        page,
        `preview.read("window.setting")`,
        (setting) => setting === "second",
        "the reloaded page",
      );
      const reloaded = await page.evaluate<HotSession[]>("preview.sessions()");
      expect(reloaded.at(-1)?.reloaded).toBe(true);
      const after = await waitFor<Entry[]>(
        page,
        "preview.entries()",
        (list) => count(list, "main ran") === 2,
        "the log of both loads",
      );
      expect(after.some((entry) => entry.text === "Navigated to /")).toBe(true);
      expect(await read<string>(page, "document.querySelector('#count').textContent")).toBe(
        "Taps: 0",
      );

      // A module only the worker loaded: the page loads again.
      const sessions = (await page.evaluate<HotSession[]>("preview.sessions()")).length;
      await waitFor<string>(
        page,
        `preview.read("window.workerSaid ?? ''")`,
        (text) => text === "hello from the worker",
        "the worker after the reload",
      );
      await edit(page, "src/greeting.ts", "hello from the worker", "hello again");
      await waitFor<string>(
        page,
        `preview.read("window.workerSaid ?? ''")`,
        (text) => text === "hello again",
        "the worker's new module",
      );
      expect((await page.evaluate<HotSession[]>("preview.sessions()")).length).toBe(sessions + 1);
      const reasons = (await page.evaluate<HotEvent[]>("preview.hot()"))
        .filter((event) => event.status === "reload")
        .map((event) => event.reason);
      expect(reasons).toContain("/src/greeting.ts changed, which a worker loaded");
    });
  }, 180_000);
});
