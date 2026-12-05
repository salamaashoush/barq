/**
 * Several previews on one page in Chrome: each `PreviewFrame` has a server
 * and a console of its own, and every frame shares the one service worker the
 * preview origin has under the host. Only a browser shows that the worker
 * sends each page's, worker's and tab's requests to the host that framed or
 * opened that page, and that each host answers only its own pages.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type Server, createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { type Page, withChrome } from "../../../compiler/test/chrome.ts";
import { barqPlugin, browserEsbuild } from "../compile-setup.ts";
import { type PreviewOrigin, servePreviewOrigin } from "../origin.ts";

let origin: PreviewOrigin;
let host: Server;
let hostUrl = "";

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/many-host-page.tsx", import.meta.url))],
    target: "browser",
    format: "esm",
    conditions: ["bun"],
    plugins: [barqPlugin, browserEsbuild],
  });
  if (!built.success) throw new AggregateError(built.logs, "the host page did not build");
  const entry = built.outputs.find((output) => output.kind === "entry-point");
  if (entry === undefined) throw new Error("the host page built no script");
  const script = await entry.text();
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
  throw new Error(`timed out waiting for ${what}; last: ${JSON.stringify(last)?.slice(0, 2000)}`);
}

function read<T>(page: Page, at: number, shown: string, expression: string): Promise<T> {
  return page.evaluate<T>(
    `previews.read(${String(at)}, ${JSON.stringify(shown)}, ${JSON.stringify(expression)})`,
  );
}

function readUntil<T>(
  page: Page,
  at: number,
  shown: string,
  expression: string,
  done: (value: T) => boolean,
  what: string,
): Promise<T> {
  return waitFor<T>(
    page,
    `previews.read(${String(at)}, ${JSON.stringify(shown)}, ${JSON.stringify(expression)})`,
    done,
    what,
  );
}

function entries(page: Page, at: number): Promise<string[]> {
  return page.evaluate<string[]>(`previews.entries(${String(at)})`);
}

/** Every line in preview `at`'s console names it and no other preview. */
async function onlyItsOwn(page: Page, names: readonly string[], at: number): Promise<void> {
  const lines = await entries(page, at);
  for (const [other, name] of names.entries()) {
    if (other === at) continue;
    expect(lines.filter((line) => line.includes(name))).toEqual([]);
  }
}

async function manyPreviews(count: number): Promise<void> {
  await withChrome(async (page) => {
    await page.open(
      `${hostUrl}/?origin=${encodeURIComponent(origin.origin)}&count=${String(count)}`,
    );
    const names = await waitFor<string[]>(
      page,
      "previews.names",
      (list) => list.length === count,
      "the host page",
    );

    // Each frame runs its own app, its page and its worker logging to its own console.
    for (const [at, name] of names.entries()) {
      await waitFor<string[]>(
        page,
        `previews.entries(${String(at)})`,
        (lines) => lines.includes(`page ${name} /`) && lines.includes(`worker of ${name}`),
        `${name}'s page and worker`,
      );
    }
    for (const at of names.keys()) await onlyItsOwn(page, names, at);

    // An edit to one preview's files updates that preview in place and no other.
    const loads: number[] = [];
    for (const at of names.keys()) loads.push(await read<number>(page, at, "frame", "loadId"));
    for (const [at, name] of names.entries()) {
      await page.evaluate(
        `previews.write(${String(at)}, "src/label.ts", 'export const label = "${name} two";\\n')`,
      );
      await readUntil<string>(
        page,
        at,
        "frame",
        "label",
        (label) => label === `${name} two`,
        `${name}'s update`,
      );
      expect(await read<number>(page, at, "frame", "loadId")).toBe(loads[at]);
      for (const [other, otherName] of names.entries()) {
        const expected = other <= at ? `${otherName} two` : otherName;
        expect(await read<string>(page, other, "frame", "label")).toBe(expected);
        expect(await read<number>(page, other, "frame", "loadId")).toBe(loads[other]);
      }
    }
    for (const at of names.keys()) await onlyItsOwn(page, names, at);

    // Each frame's address is its own: a pushed route, then a page load
    // through the service worker that comes back to the frame's own server.
    for (const [at, name] of names.entries()) {
      await read(page, at, "frame", `history.pushState({}, "", "/pushed-${name}")`);
      await waitFor<string[]>(
        page,
        `previews.locations(${String(at)})`,
        (list) => list.at(-1) === `/pushed-${name}`,
        `${name}'s pushed route`,
      );
      await read(page, at, "frame", `location.assign("/loaded-${name}")`);
      await waitFor<string[]>(
        page,
        `previews.entries(${String(at)})`,
        (lines) =>
          lines.includes(`page ${name} two /loaded-${name}`) &&
          lines.filter((line) => line === `worker of ${name}`).length >= 1,
        `${name}'s page at its new address`,
      );
      await waitFor<string[]>(
        page,
        `previews.locations(${String(at)})`,
        (list) => list.at(-1) === `/loaded-${name}`,
        `${name}'s loaded route`,
      );
    }
    for (const [at, name] of names.entries()) {
      const locations = await page.evaluate<string[]>(`previews.locations(${String(at)})`);
      expect(locations.filter((path) => !path.endsWith(`-${name}`))).toEqual(["/"]);
      await onlyItsOwn(page, names, at);
    }

    // The browser stops the service worker, which forgets every route: each
    // page and each worker is still answered by its own server.
    await page.send("ServiceWorker.enable", {});
    await page.send("ServiceWorker.stopAllWorkers", {});
    for (const [at, name] of names.entries()) {
      await read(page, at, "frame", `worker.postMessage("/src/label.ts?raw")`);
      await readUntil<string>(
        page,
        at,
        "frame",
        "workerSaid",
        (said) => said === `export const label = "${name} two";\n`,
        `${name}'s worker fetching after the service worker stopped`,
      );
      await read(
        page,
        at,
        "frame",
        `void fetch("/src/greet.ts?raw").then((one) => one.text()).then((text) => { window.fetched = text; })`,
      );
      await readUntil<string>(
        page,
        at,
        "frame",
        "window.fetched ?? ''",
        (text) => text.includes(`worker of ${name}`),
        `${name}'s page fetching after the service worker stopped`,
      );
    }

    // A tab opened from each frame is served by that frame's server, at its address.
    for (const [at, name] of names.entries()) {
      await page.send("Runtime.evaluate", {
        expression: `previews.open(${String(at)})`,
        userGesture: true,
      });
      await waitFor<string[]>(
        page,
        `previews.shown(${String(at)})`,
        (shown) => shown.includes("tab"),
        `${name}'s tab`,
      );
      expect(await read<string>(page, at, "tab", "label")).toBe(`${name} two`);
      expect(await read<string>(page, at, "tab", "location.pathname")).toBe(`/loaded-${name}`);
      await readUntil<string>(
        page,
        at,
        "tab",
        "workerSaid ?? ''",
        (said) => said === `worker of ${name}`,
        `the worker in ${name}'s tab`,
      );
    }
    for (const [at, name] of names.entries()) {
      const shown = await page.evaluate<string[]>(`previews.shown(${String(at)})`);
      expect(shown.filter((one) => one === "tab").length, `${name}'s tabs`).toBe(1);
    }

    // An edit reaches the frame and the tab of its own preview, in place.
    for (const [at, name] of names.entries()) {
      const frameLoad = await read<number>(page, at, "frame", "loadId");
      const tabLoad = await read<number>(page, at, "tab", "loadId");
      await page.evaluate(
        `previews.write(${String(at)}, "src/label.ts", 'export const label = "${name} three";\\n')`,
      );
      for (const shown of ["frame", "tab"]) {
        await readUntil<string>(
          page,
          at,
          shown,
          "label",
          (label) => label === `${name} three`,
          `${name}'s ${shown} update`,
        );
      }
      expect(await read<number>(page, at, "frame", "loadId")).toBe(frameLoad);
      expect(await read<number>(page, at, "tab", "loadId")).toBe(tabLoad);
    }
    for (const [at, name] of names.entries()) {
      for (const shown of ["frame", "tab"]) {
        expect(await read<string>(page, at, shown, "label")).toBe(`${name} three`);
      }
      await onlyItsOwn(page, names, at);
    }
  });
}

describe("several previews on one page in Chrome", () => {
  test("two previews each run their own build, console, updates, routes and tab", async () => {
    await manyPreviews(2);
  }, 180_000);

  test("three previews each run their own build, console, updates, routes and tab", async () => {
    await manyPreviews(3);
  }, 240_000);
});
