import { createSignal, untrack } from "@barqjs/core";
import type { Problem, VirtualFs } from "@barqjs/arc-workbench";

import { type DependencySession, type NpmOptions, npmDependencies } from "../npm/index.ts";
import { EMPTY_LOCK, LOCK_FILE, formatLock } from "../npm/lock.ts";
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
import {
  PREVIEW_CLIENT,
  PREVIEW_WORKER_CLIENT,
  type PreviewRequest,
  type PreviewResponse,
} from "./protocol.ts";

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
  /**
   * Install the workspace's npm dependencies: each bare import `imports` has
   * no URL for is resolved against `package.json` and `.playground/lock.json`
   * from the registry, prebundled, and served from the preview origin, and the
   * lock is written back. Without it, a bare import needs `imports`.
   */
  npm?: NpmOptions;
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
  /**
   * Why the latest build did not compile, and what it warned of when it did:
   * a dependency whose peer the project pins at a version outside its range.
   */
  problems: readonly Problem[];
}

export interface PreviewServer {
  /** The workspace it serves. */
  readonly fs: VirtualFs;
  /** Reactive. */
  status(): PreviewStatus;
  /** Answers a request the preview made to its own origin, from the build being served. */
  respond(request: PreviewRequest): Promise<PreviewResponse>;
  /** Builds now rather than after the pause. Resolves when this build has finished. */
  build(): Promise<PreviewStatus>;
  /**
   * The JavaScript the build being served answers a module request for `url`
   * with, its inline source map included: how a stack frame of the preview
   * is traced back to the workspace.
   */
  source(url: string): string | undefined;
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
  /** The page's import map: the dependencies' entries, then `imports`. */
  imports: Readonly<Record<string, string>>;
}

const MODULE_DESTINATIONS = new Set(["script", "worker", "sharedworker", "serviceworker"]);
const PAGE_DESTINATIONS = new Set(["document", "iframe", "frame"]);

const NO_STORE = "no-store";

/** Where files of npm packages are served as they are: `/@npm/name@version/path`. */
const PACKAGE_FILES = "@npm/";
const TEXT_TYPES = new Set(["js", "mjs", "cjs", "css", "json", "svg", "html", "txt", "xml"]);
const CODE_TYPES = new Set(["js", "mjs", "cjs"]);
const decoder = new TextDecoder();

const EMPTY_LOCK_TEXT = formatLock(EMPTY_LOCK);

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

/** A file of an npm package, as the preview serves it: its text, and its module when it is code. */
function packageFile(path: string, bytes: Uint8Array): Served {
  const extension = extensionOf(path);
  if (!TEXT_TYPES.has(extension)) return { bytes };
  const text = decoder.decode(bytes);
  if (extension === "json") return { bytes, text, module: `export default ${text};` };
  return CODE_TYPES.has(extension) ? { bytes, text, module: text } : { bytes, text };
}

const HOOK_URL = JSON.stringify(PREVIEW_WORKER_CLIENT);

/**
 * A worker's script with the console hook loaded before any code of its own.
 * It goes on the first line, which holds esbuild's file comment and no
 * mapping, so the source map still holds. A module with imports loads it as
 * its first import, since imports run before a module's own lines; one
 * without may be a classic worker, so it reads the hook synchronously, which
 * both kinds allow, and runs without it when the origin does not serve it.
 */
export function withWorkerHook(code: string): string {
  if (/^(import|export)[\s{*"']/m.test(code)) return `import ${HOOK_URL};${code}`;
  return `if(!globalThis[Symbol.for("barq-preview:hook")])try{const r=new XMLHttpRequest();r.open("GET",${HOOK_URL},false);r.send();if(/javascript/.test(r.getResponseHeader("content-type")||""))(0,eval)(r.responseText+"\\n//# sourceURL="+new URL(${HOOK_URL},location.href).href)}catch{}${code}`;
}

function isError(problem: Problem): boolean {
  return problem.severity === "error";
}

function problemLine(problem: Problem): string {
  return `${problem.location.uri}:${String(problem.location.line)}:${String(problem.location.column ?? 1)} ${problem.message}`;
}

/**
 * Whether a cached module's bare imports still resolve to the URLs it was
 * compiled with. A change of lock or `package.json` that moves a package to
 * another version recompiles the modules importing it, and only those.
 */
async function resolvesAsBefore(compiled: Compiled, context: CompileContext): Promise<boolean> {
  if (compiled.problems !== undefined || compiled.packages === undefined) return true;
  const resolve = context.resolvePackage;
  if (resolve === undefined) return false;
  for (const [specifier, url] of Object.entries(compiled.packages)) {
    try {
      if ((await resolve(specifier)) !== url) return false;
    } catch {
      return false;
    }
  }
  return true;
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
  const dependencies = options.npm === undefined ? undefined : npmDependencies(options.npm);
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
    if (hit?.key === key && (await resolvesAsBefore(hit.compiled, context))) return hit.compiled;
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
        packageJson: fs.read("package.json"),
        lock: fs.read(LOCK_FILE),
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
    const session: DependencySession | undefined = dependencies?.session(
      read.packageJson,
      read.lock,
    );
    const context: CompileContext = {
      isFile: (path) => known.has(path),
      imports,
      tsconfig: read.tsconfig,
      resolvePackage: session?.importUrl,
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
    let pageImports = imports;
    if (session !== undefined && !problems.some(isError)) {
      const installed = await session.finish(esbuild);
      problems.push(...installed.problems);
      for (const [path, code] of Object.entries(installed.files)) {
        files.set(path, { text: code, module: code });
      }
      pageImports = { ...installed.imports, ...imports };
      const { lock } = installed;
      const fresh = read.lock === undefined && lock === EMPTY_LOCK_TEXT;
      if (!disposed && lock !== "" && lock !== (read.lock ?? "") && !fresh) {
        // Served as written, so the rebuild the write sets off finds nothing new.
        fs.write(LOCK_FILE, lock);
        files.set(LOCK_FILE, { text: lock });
      }
    }
    if (disposed) return status();
    problems.sort(
      (a, b) =>
        a.location.uri.localeCompare(b.location.uri) ||
        a.location.line - b.location.line ||
        (a.location.column ?? 0) - (b.location.column ?? 0),
    );
    const previous = untrack(status);
    const changed =
      snapshot === undefined ||
      !sameFiles(snapshot.files, files) ||
      JSON.stringify(snapshot.imports) !== JSON.stringify(pageImports);
    const failed = problems.some(isError);
    const next: PreviewStatus = failed
      ? { state: "failed", revision: previous.revision, problems }
      : { state: "ready", revision: previous.revision + (changed ? 1 : 0), problems };
    if (!failed && changed) snapshot = { files, imports: pageImports };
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
    return serve(path, file, request, page, query);
  }

  function serve(
    path: string,
    file: Served,
    request: PreviewRequest,
    page: boolean,
    query: URLSearchParams,
  ): PreviewResponse {
    if (MODULE_DESTINATIONS.has(request.destination) || query.has("import")) {
      if (query.has("raw"))
        return moduleResponse(`export default ${JSON.stringify(file.text ?? "")};`);
      if (query.has("url") || (file.module === undefined && extensionOf(path) !== "css")) {
        return moduleResponse(`export default ${JSON.stringify(urlOf(path))};`);
      }
      const code = file.module ?? styleModule(path, file.text ?? "");
      return moduleResponse(request.destination === "worker" ? withWorkerHook(code) : code);
    }
    const type = contentType(path);
    if (page && extensionOf(path) === "html") {
      return htmlResponse(200, injectHead(file.text ?? "", snapshot?.imports ?? imports));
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
    fs,
    status,
    async respond(request) {
      if (snapshot === undefined) await first;
      const url = splitUrl(request.url);
      if (dependencies !== undefined && url.path.startsWith(PACKAGE_FILES)) {
        const bytes = await dependencies.file(url.path).catch(() => undefined);
        if (bytes === undefined) {
          return { status: 404, headers: { "cache-control": NO_STORE }, body: "" };
        }
        return serve(
          url.path,
          packageFile(url.path, bytes),
          request,
          false,
          new URLSearchParams(url.query),
        );
      }
      return answer(snapshot, request);
    },
    build,
    source(url) {
      return snapshot?.files.get(splitUrl(url).path)?.module;
    },
    dispose() {
      disposed = true;
      stop();
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
