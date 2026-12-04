import { readFile } from "node:fs/promises";
import { type Server, createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import {
  PREVIEW_BOOT,
  PREVIEW_CLIENT,
  PREVIEW_COMPILER,
  PREVIEW_WORKER,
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

/**
 * The page script and the worker, bundled from their sources when the origin
 * starts. The path climbs to `src` from this file, so it holds both from
 * `src/origin.ts` and from the build's `dist/origin.js`.
 */
async function bundle(entry: string): Promise<string> {
  const esbuild = await import("esbuild-wasm");
  const result = await esbuild.build({
    entryPoints: [fileURLToPath(new URL(`../src/preview/${entry}`, import.meta.url))],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    target: "es2022",
    logLevel: "silent",
  });
  return result.outputFiles[0]?.text ?? "";
}

/**
 * The whole of a preview origin: its service worker, the script every page
 * loads first, the boot page, and the compiler the playground loads from it.
 * Deploy them at the root of their own origin (a subdomain), answering
 * `preview.html` for every path that is not a file, as a single-page app is
 * served (a preview opened in a new tab boots from it), and `esbuild.wasm`
 * with `Access-Control-Allow-Origin` for the playground.
 */
export async function previewOriginFiles(): Promise<PreviewOriginFiles> {
  const require = createRequire(import.meta.url);
  const [worker, client, compiler] = await Promise.all([
    bundle("sw.ts"),
    bundle("client.ts"),
    readFile(require.resolve("esbuild-wasm/esbuild.wasm")),
  ]);
  const script = "text/javascript; charset=utf-8";
  return {
    [PREVIEW_WORKER]: { type: script, body: worker },
    [PREVIEW_CLIENT]: { type: script, body: client },
    [PREVIEW_BOOT]: { type: "text/html; charset=utf-8", body: BOOT_PAGE },
    [PREVIEW_COMPILER]: { type: "application/wasm", body: new Uint8Array(compiler), shared: true },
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
