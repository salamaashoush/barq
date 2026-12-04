import { createSignal, untrack } from "@barqjs/core";
import type { Problem, VirtualFs } from "@barqjs/arc-workbench";

import {
  type CompileContext,
  type Compiled,
  type EsbuildApi,
  compileCssModule,
  compileJson,
  compileModule,
  loadEsbuild,
  styleModule,
} from "./compile.ts";
import { codeLoader, contentType, extensionOf, isCssModule, splitUrl, urlOf } from "./files.ts";
import { PREVIEW_CLIENT, type PreviewRequest, type PreviewResponse } from "./protocol.ts";

export interface PreviewServerOptions {
  /** The workspace. Its `index.html` is the page, as on a dev server. */
  fs: VirtualFs;
  /**
   * Bare specifiers, and prefixes ending in `/`, to URLs: the page's import
   * map, and how each module's own imports are rewritten, which a worker
   * needs since import maps do not reach workers.
   */
  imports?: Readonly<Record<string, string>>;
  /**
   * esbuild-wasm's `esbuild.wasm`, of the version this package uses. Needed
   * in a browser; the preview origin serves it at `PREVIEW_COMPILER`.
   */
  wasmURL?: string | URL;
  /** How long typing has to pause before a rebuild. @default 300 */
  idleMs?: number;
}

export type PreviewState = "building" | "ready" | "failed";

export interface PreviewStatus {
  state: PreviewState;
  /**
   * How many builds have compiled to something new. The preview serves the
   * last of them; it is 0 until one has, and stays where it was while the
   * code does not compile.
   */
  revision: number;
  /** Why the latest build did not compile, empty when it did. */
  problems: readonly Problem[];
}

export interface PreviewServer {
  /** Reactive. */
  status(): PreviewStatus;
  /** Answers a request the preview made to its own origin, from the build being served. */
  respond(request: PreviewRequest): Promise<PreviewResponse>;
  /** Builds now rather than after the pause. Resolves when this build has finished. */
  build(): Promise<PreviewStatus>;
  dispose(): void;
}

interface Served {
  text?: string;
  bytes?: Uint8Array;
  /** What a module import of the file loads, for files that are not served as their URL. */
  module?: string;
}

interface CacheEntry {
  key: string;
  compiled: Compiled;
}

interface Content {
  text?: string;
  bytes?: Uint8Array | undefined;
}

interface Snapshot {
  files: ReadonlyMap<string, Served>;
}

const MODULE_DESTINATIONS = new Set(["script", "worker", "sharedworker", "serviceworker"]);
const PAGE_DESTINATIONS = new Set(["document", "iframe", "frame"]);

const NO_STORE = "no-store";

function moduleResponse(code: string): PreviewResponse {
  return {
    status: 200,
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": NO_STORE },
    body: code,
  };
}

function htmlResponse(status: number, html: string): PreviewResponse {
  return {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": NO_STORE },
    body: html,
  };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) =>
    char === "&" ? "&amp;" : char === "<" ? "&lt;" : char === ">" ? "&gt;" : "&quot;",
  );
}

/**
 * `html` with the preview's page script first, and the import map after it,
 * so both come before any script of the page's own.
 */
export function injectHead(html: string, imports: Readonly<Record<string, string>>): string {
  const map =
    Object.keys(imports).length === 0
      ? ""
      : `<script type="importmap">${JSON.stringify({ imports }).replace(/</g, "\\u003c")}</script>`;
  const head = `<script src="${PREVIEW_CLIENT}"></script>${map}`;
  for (const tag of [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /<!doctype[^>]*>/i]) {
    const found = tag.exec(html);
    if (found !== null) {
      const end = found.index + found[0].length;
      return html.slice(0, end) + head + html.slice(end);
    }
  }
  return head + html;
}

function sameFiles(a: ReadonlyMap<string, Served>, b: ReadonlyMap<string, Served>): boolean {
  if (a.size !== b.size) return false;
  for (const [path, one] of a) {
    const other = b.get(path);
    if (
      other === undefined ||
      other.text !== one.text ||
      other.bytes !== one.bytes ||
      other.module !== one.module
    ) {
      return false;
    }
  }
  return true;
}

function messagePage(title: string, lines: readonly string[]): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body><h1>${escapeHtml(title)}</h1><pre>${lines.map(escapeHtml).join("\n")}</pre></body></html>`;
}

function problemLine(problem: Problem): string {
  return `${problem.location.uri}:${String(problem.location.line)}:${String(problem.location.column ?? 1)} ${problem.message}`;
}

/**
 * The host side of a preview: builds the workspace one file at a time and
 * answers the preview origin's requests from the last build that compiled.
 *
 * ```ts
 * const server = previewServer({ fs, imports: { react: "https://esm.sh/react@19.2.0" }, wasmURL });
 * <PreviewFrame server={server} origin="http://127.0.0.1:4701" />
 * ```
 *
 * A change rebuilds once typing pauses for `idleMs`. Each code file is
 * compiled on its own, with its imports pointing at the URLs they are served
 * from, so the page's module graph is the workspace's and every module has
 * its own source map. A build in which any file fails to compile is not
 * served: the preview keeps the last one that did, and `status().problems`
 * says why. Other files are served as they are, with their type; a module
 * import of one (`import logo from "./logo.svg"`) gives its URL, `?raw` its
 * text and `?url` its URL, as Vite does. A `.css` import adds a `<style>`,
 * and a `.module.css` one adds its scoped classes and exports their names.
 */
export function previewServer(options: PreviewServerOptions): PreviewServer {
  const { fs } = options;
  const imports = options.imports ?? {};
  const idleMs = options.idleMs ?? 300;
  const [status, setStatus] = createSignal<PreviewStatus>({
    state: "building",
    revision: 0,
    problems: [],
  });
  const cache = new Map<string, CacheEntry>();
  let layout = "";
  let snapshot: Snapshot | undefined;
  let queue: Promise<PreviewStatus> = Promise.resolve(status());
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  async function compiled(
    esbuild: EsbuildApi,
    path: string,
    text: string,
    context: CompileContext,
  ): Promise<Compiled | undefined> {
    const kind = codeLoader(path)
      ? "code"
      : isCssModule(path)
        ? "css-module"
        : extensionOf(path) === "json"
          ? "json"
          : undefined;
    if (kind === undefined) return undefined;
    const key = `${kind === "code" ? (context.tsconfig ?? "") : ""}\0${text}`;
    const hit = cache.get(path);
    if (hit?.key === key) return hit.compiled;
    const result =
      kind === "code"
        ? await compileModule(esbuild, path, text, context)
        : kind === "css-module"
          ? await compileCssModule(esbuild, path, text)
          : await compileJson(esbuild, path, text);
    cache.set(path, { key, compiled: result });
    return result;
  }

  async function run(): Promise<PreviewStatus> {
    if (disposed) return status();
    setStatus({ ...status(), state: "building" });
    const esbuild = await loadEsbuild(options.wasmURL);
    const read = untrack(() => {
      const paths = fs.files();
      return {
        paths,
        tsconfig: fs.read("tsconfig.json"),
        contents: paths.map((path) => {
          const text = fs.read(path);
          return text === undefined ? { bytes: fs.readBytes(path) } : { text };
        }),
      };
    });
    const nextLayout = read.paths.join("\n");
    if (nextLayout !== layout) {
      cache.clear();
      layout = nextLayout;
    }
    const known = new Set(read.paths);
    const context: CompileContext = {
      isFile: (path) => known.has(path),
      imports,
      tsconfig: read.tsconfig,
    };
    const problems: Problem[] = [];
    const files = new Map<string, Served>();
    await Promise.all(
      read.paths.map(async (path, index) => {
        const content: Content = read.contents[index] ?? {};
        const served: Served = { ...content };
        if (content.text !== undefined) {
          const result = await compiled(esbuild, path, content.text, context);
          if (result?.problems !== undefined) problems.push(...result.problems);
          else if (result !== undefined) served.module = result.code;
        }
        files.set(path, served);
      }),
    );
    if (disposed) return status();
    problems.sort(
      (a, b) =>
        a.location.uri.localeCompare(b.location.uri) ||
        a.location.line - b.location.line ||
        (a.location.column ?? 0) - (b.location.column ?? 0),
    );
    const previous = untrack(status);
    const changed = snapshot === undefined || !sameFiles(snapshot.files, files);
    const next: PreviewStatus =
      problems.length > 0
        ? { state: "failed", revision: previous.revision, problems }
        : { state: "ready", revision: previous.revision + (changed ? 1 : 0), problems: [] };
    if (problems.length === 0 && changed) snapshot = { files };
    setStatus(next);
    return next;
  }

  function build(): Promise<PreviewStatus> {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    queue = queue.then(run, run);
    return queue;
  }

  function answer(current: Snapshot | undefined, request: PreviewRequest): PreviewResponse {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return { status: 405, headers: { allow: "GET, HEAD" }, body: "" };
    }
    const page = PAGE_DESTINATIONS.has(request.destination);
    if (current === undefined) {
      const { problems } = untrack(status);
      return page
        ? htmlResponse(
            503,
            injectHead(
              messagePage("The project does not compile yet", problems.map(problemLine)),
              {},
            ),
          )
        : { status: 503, headers: { "cache-control": NO_STORE }, body: "" };
    }
    const url = splitUrl(request.url);
    const query = new URLSearchParams(url.query);
    let path = url.path === "" || url.path.endsWith("/") ? `${url.path}index.html` : url.path;
    let file = current.files.get(path);
    if (file === undefined && page && ["", "html"].includes(extensionOf(path))) {
      path = "index.html";
      file = current.files.get(path);
      if (file === undefined) {
        return htmlResponse(404, injectHead(messagePage("No index.html in the project", []), {}));
      }
    }
    if (file === undefined) {
      return { status: 404, headers: { "cache-control": NO_STORE }, body: "" };
    }
    if (MODULE_DESTINATIONS.has(request.destination) || query.has("import")) {
      if (query.has("raw"))
        return moduleResponse(`export default ${JSON.stringify(file.text ?? "")};`);
      if (query.has("url") || (file.module === undefined && extensionOf(path) !== "css")) {
        return moduleResponse(`export default ${JSON.stringify(urlOf(path))};`);
      }
      return moduleResponse(file.module ?? styleModule(path, file.text ?? ""));
    }
    const type = contentType(path);
    if (page && extensionOf(path) === "html") {
      return htmlResponse(200, injectHead(file.text ?? "", imports));
    }
    const body =
      file.text !== undefined ? file.text : (file.bytes ?? new Uint8Array()).slice().buffer;
    return { status: 200, headers: { "content-type": type, "cache-control": NO_STORE }, body };
  }

  const stop = fs.onChange(() => {
    if (disposed) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => void build(), idleMs);
  });

  const first = build();

  return {
    status,
    async respond(request) {
      if (snapshot === undefined) await first;
      return answer(snapshot, request);
    },
    build,
    dispose() {
      disposed = true;
      stop();
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
