import { readFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import {
  PREVIEW_BOOT,
  PREVIEW_CLIENT,
  PREVIEW_COMPILER,
  PREVIEW_REFRESH,
  PREVIEW_TESTS,
  PREVIEW_WORKER,
  PREVIEW_WORKER_CLIENT,
} from "./preview/protocol.ts";

export interface PreviewOriginFile {
  type: string;
  body: string | Uint8Array;
  /** Read by the playground's own page, across origins. */
  shared?: boolean;
}

/** The files a preview origin serves, by URL path. */
export type PreviewOriginFiles = Readonly<Record<string, PreviewOriginFile>>;

const BOOT_PAGE = `<!doctype html>
<html lang="en" data-preview-boot>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>Preview</title>
    <script src="${PREVIEW_CLIENT}"></script>
    <style>
      body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 13px/1.5 system-ui, sans-serif; }
    </style>
  </head>
  <body>
    <p id="status">Starting the preview</p>
  </body>
</html>
`;

interface SourceMap {
  sources: string[];
  /** The sources Chrome's devtools leave out of stacks and the console's links. */
  x_google_ignoreList?: number[];
}

/**
 * The page script and the worker, bundled from their sources when the origin
 * starts. The path climbs to `src` from this file, so it holds both from
 * `src/origin.ts` and from the build's `dist/origin.js`. Each carries a source
 * map that puts every one of its sources on Chrome's ignore list, so the
 * browser's own console names the app's line that logged rather than the
 * hook's wrapper.
 */
async function bundle(entry: string, format: "iife" | "esm" = "iife"): Promise<string> {
  const esbuild = await import("esbuild-wasm");
  const name = entry.slice(entry.lastIndexOf("/") + 1).replace(/\.ts$/, ".js");
  const result = await esbuild.build({
    entryPoints: [fileURLToPath(new URL(`../src/${entry}`, import.meta.url))],
    bundle: true,
    write: false,
    format,
    platform: "browser",
    target: "es2022",
    sourcemap: "external",
    outfile: `/${name}`,
    logLevel: "silent",
  });
  const code = result.outputFiles.find((file) => file.path.endsWith(".js"))?.text ?? "";
  const mapText = result.outputFiles.find((file) => file.path.endsWith(".map"))?.text;
  if (mapText === undefined) return code;
  const map = JSON.parse(mapText) as SourceMap;
  map.x_google_ignoreList = map.sources.map((_, index) => index);
  const inline = Buffer.from(JSON.stringify(map)).toString("base64");
  return `${code.replace(/\/\/# sourceMappingURL=.*\s*$/, "")}//# sourceMappingURL=data:application/json;base64,${inline}\n`;
}

/**
 * React Fast Refresh's transform: Babel's standalone build, which leaves
 * `Babel` on the worker's scope, then the worker that runs React's Babel
 * plugin with it. Babel ships minified and is put first as it is rather than
 * bundled again. The plugin's hashed signatures need Node's `crypto`, which
 * the worker never asks for, as it signs in full.
 */
async function refreshWorker(): Promise<string> {
  const esbuild = await import("esbuild-wasm");
  const require = createRequire(import.meta.url);
  const [babel, result] = await Promise.all([
    readFile(require.resolve("@babel/standalone/babel.min.js"), "utf8"),
    esbuild.build({
      entryPoints: [fileURLToPath(new URL("../src/preview/refresh-worker.ts", import.meta.url))],
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      target: "es2022",
      minify: true,
      define: { "process.env.NODE_ENV": JSON.stringify("development") },
      external: ["crypto"],
      logLevel: "silent",
    }),
  ]);
  return `${babel}\n${result.outputFiles[0]?.text ?? ""}`;
}

/**
 * The whole of a preview origin: its service worker, the scripts every page
 * and every worker load first, the boot page, the test runner, and the compiler and React
 * Fast Refresh transform the playground loads from it.
 * Deploy them at the root of their own origin (a subdomain), answering
 * `preview.html` for every path that is not a file, as a single-page app is
 * served (a preview opened in a new tab boots from it), and the files marked
 * `shared` with `Access-Control-Allow-Origin` for the playground.
 */
export async function previewOriginFiles(): Promise<PreviewOriginFiles> {
  const require = createRequire(import.meta.url);
  const [worker, client, workerClient, tests, refresh, compiler] = await Promise.all([
    bundle("preview/sw.ts"),
    bundle("preview/client.ts"),
    bundle("preview/worker-client.ts"),
    bundle("tests/runtime.ts", "esm"),
    refreshWorker(),
    readFile(require.resolve("esbuild-wasm/esbuild.wasm")),
  ]);
  const script = "text/javascript; charset=utf-8";
  return {
    [PREVIEW_WORKER]: { type: script, body: worker },
    [PREVIEW_CLIENT]: { type: script, body: client },
    [PREVIEW_WORKER_CLIENT]: { type: script, body: workerClient },
    [PREVIEW_TESTS]: { type: script, body: tests },
    [PREVIEW_BOOT]: { type: "text/html; charset=utf-8", body: BOOT_PAGE },
    [PREVIEW_COMPILER]: { type: "application/wasm", body: new Uint8Array(compiler), shared: true },
    [PREVIEW_REFRESH]: { type: script, body: refresh, shared: true },
  };
}

export interface PreviewOrigin {
  /** `http://127.0.0.1:4701` */
  origin: string;
  close(): Promise<void>;
}

export interface PreviewOriginOptions {
  /** @default a free one */
  port?: number;
  /** @default "127.0.0.1" */
  host?: string;
}

/**
 * A preview origin for development: `previewOriginFiles` over HTTP on its own
 * port. Use a host name that differs from the playground's as well
 * (`127.0.0.1` beside `localhost`), since cookies ignore the port.
 */
export async function servePreviewOrigin(
  options: PreviewOriginOptions = {},
): Promise<PreviewOrigin> {
  const files = await previewOriginFiles();
  const host = options.host ?? "127.0.0.1";
  const boot = files[PREVIEW_BOOT];
  const server: Server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://origin").pathname;
    const file = files[path] ?? boot;
    response.writeHead(200, {
      "content-type": file?.type ?? "text/plain",
      "cache-control": "no-cache",
      ...(file?.shared === true ? { "access-control-allow-origin": "*" } : {}),
    });
    response.end(request.method === "HEAD" ? undefined : file?.body);
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port ?? 0, host, () => resolve());
  });
  const address = server.address();
  const port = typeof address === "object" && address !== null ? address.port : options.port;
  return {
    origin: `http://${host}:${String(port)}`,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error === undefined ? resolve() : reject(error))),
      ),
  };
}
