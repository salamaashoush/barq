import { createEffect, createRoot, createSignal, untrack } from "@barqjs/core";
import type { Problem, VirtualFs } from "@barqjs/arc-workbench";

import { type DependencySession, type NpmOptions, npmDependencies } from "../npm/index.ts";
import { EMPTY_LOCK, LOCK_FILE, formatLock } from "../npm/lock.ts";
import type { PreviewAdapter } from "./adapter.ts";
import {
  type CompileContext,
  type Compiled,
  type EsbuildApi,
  compileCssModule,
  compileJson,
  compileModule,
  importMetaEnv,
  loadEsbuild,
  resolveImport,
  sourceReferences,
  styleModule,
} from "./compile.ts";
import { parseManifest } from "../npm/package.ts";
import {
  codeLoader,
  contentType,
  extensionOf,
  isCssModule,
  resolveSpecifier,
  splitUrl,
  urlOf,
} from "./files.ts";
import {
  PREVIEW_CLIENT,
  PREVIEW_HOT_KEY,
  PREVIEW_REFRESH_KEY,
  PREVIEW_TESTS,
  PREVIEW_TESTS_PAGE,
  PREVIEW_TESTS_WORKER,
  PREVIEW_WORKER_CLIENT,
  type PreviewRequest,
  type PreviewResponse,
  type PreviewUpdate,
} from "./protocol.ts";
import { NODE_SHIM_PREFIX, nodeBuiltinShim } from "./node-shims.ts";
import { refreshTransform } from "./refresh.ts";

export interface PreviewServerOptions {
  /** The workspace. Its `index.html` is the page, as on a dev server; an Rsbuild project without one gets Rsbuild's. */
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
  /**
   * React Fast Refresh's transform, which the preview origin serves at
   * `PREVIEW_REFRESH`. With it, and `npm`, a project that depends on `react`
   * has its components re-rendered in place on an edit, their state kept,
   * with React's refresh runtime installed from the registry. Without it, an
   * edit to a component imports its module again, and its importers up to
   * the first that accepts the change.
   */
  refreshURL?: string | URL;
  /** How long typing has to pause before a rebuild. @default 300 */
  idleMs?: number;
  /**
   * Install the workspace's npm dependencies: each bare import `imports` has
   * no URL for is resolved against `package.json` and `.playground/lock.json`
   * from the registry, prebundled, and served from the preview origin, and the
   * lock is written back. Without it, a bare import needs `imports`.
   */
  npm?: NpmOptions;
  /**
   * The app's bridges into the playground: routes the preview origin answers
   * from the playground, services its pages call, providers loaded before the
   * app, and virtual modules. Host packages are `npm.packages`.
   */
  adapter?: PreviewAdapter;
  /**
   * Which workspace files are tests (`isTestFile` for `*.test.ts` and
   * `*.spec.ts`). They and what they import are built beside the pages, for
   * `previewTests` to run in a worker of the preview origin; a test that does
   * not compile is a problem of the tests and leaves the pages running. A
   * test's `vitest`, `@rstest/core`, `@jest/globals` or `bun:test` import is
   * the preview's own runner.
   */
  tests?: (path: string) => boolean;
}

/** The specifiers a test file imports its runner by, each answered by the preview's own. */
export const TEST_RUNNER_SPECIFIERS: readonly string[] = [
  "vitest",
  "@rstest/core",
  "@jest/globals",
  "bun:test",
];

const TEST_FILE = /\.(test|spec)\.[mc]?[jt]sx?$/;

/** A test file by the name every JavaScript runner looks for: `*.test.ts`, `*.spec.tsx`. */
export function isTestFile(path: string): boolean {
  return TEST_FILE.test(path);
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
  /** Why test files, or what only they import, did not compile, from the latest build that read them. */
  tests: readonly Problem[];
}

/** One compiled file entry exposed in `PreviewBuildSnapshot`. */
export interface PreviewSnapshotFile {
  readonly text?: string;
  readonly bytes?: Uint8Array;
  readonly module?: string;
  readonly imports?: readonly string[];
}

/** Read-only compiled build snapshot exposed for zero-infra `srcdoc` previews. */
export interface PreviewBuildSnapshot {
  readonly revision: number;
  readonly files: ReadonlyMap<string, PreviewSnapshotFile>;
  readonly imports: Readonly<Record<string, string>>;
  readonly providers: readonly string[];
  readonly refresh: boolean;
  readonly tailwind: boolean;
}

export interface PreviewServer {
  /** The workspace it serves. */
  readonly fs: VirtualFs;
  /** The bridges it was made with, which `hostPreview` serves routes and services from. */
  readonly adapter: PreviewAdapter | undefined;
  /** Which files it builds as tests, when it does. */
  readonly tests: ((path: string) => boolean) | undefined;
  /** The URLs of the test runner's setup files, as the build being served resolved them. */
  testSetup(): readonly string[];
  /** Reactive. */
  status(): PreviewStatus;
  /** Answers a request the preview made to its own origin, from the build being served. */
  respond(request: PreviewRequest): Promise<PreviewResponse>;
  /** Builds now rather than after the pause. Resolves when this build has finished. */
  build(): Promise<PreviewStatus>;
  /**
   * The JavaScript a module request for `url` (`/src/App.tsx?v=3`) was last
   * answered with, else what the build being served answers it with, its
   * inline source map included: how a stack frame of the preview is traced
   * back to the workspace, through the version of the module the page runs.
   */
  source(url: string): string | undefined;
  /** Current compiled build snapshot, once at least one build has succeeded. */
  snapshot(): PreviewBuildSnapshot | undefined;
  /** Unpacked `*.d.ts` and `package.json` declarations from npm/host packages. */
  declarations(): Promise<Readonly<Record<string, string>>>;
  /**
   * Hears each build served after another: the files it changed and the
   * modules above them, which a preview page takes as a hot update. Returns
   * the way to stop.
   */
  onUpdate(listener: (update: PreviewUpdate) => void): () => void;
  dispose(): void;
}

interface Served {
  text?: string;
  bytes?: Uint8Array;
  /** What a module import of the file loads, for files that are not served as their URL. */
  module?: string;
  /** The workspace files its module imports. */
  imports?: readonly string[];
}

interface CacheEntry {
  key: string;
  compiled: Compiled;
}

interface Content {
  text?: string;
  bytes?: Uint8Array | undefined;
}

/** A file a build compiles and serves: the workspace's, or an `env` module's. */
interface Source {
  path: string;
  content: Content;
}

interface Snapshot {
  files: ReadonlyMap<string, Served>;
  /** The page's import map: the dependencies' entries, then `imports`. */
  imports: Readonly<Record<string, string>>;
  /** Whether pages load React's refresh runtime before the app. */
  refresh: boolean;
  /** Whether pages load Tailwind CSS v4 browser runtime. */
  tailwind: boolean;
  /** The adapter's providers, by the URLs pages load them from. */
  providers: readonly string[];
  /** The test runner's setup files, by the URLs a test's worker imports them from. */
  testSetup: readonly string[];
}

/** What a page's HTML carries besides the import map. */
interface PageHead {
  revision: number;
  /** Load React's refresh runtime, through the import map, before any script of the page's own. */
  refresh?: boolean;
  /** Load Tailwind CSS v4 browser runtime when the project uses Tailwind. */
  tailwind?: boolean;
  /** Modules to load after React's refresh runtime and before any script of the page's own. */
  providers?: readonly string[];
}

const MODULE_DESTINATIONS = new Set(["script", "worker", "sharedworker", "serviceworker"]);
const PAGE_DESTINATIONS = new Set(["document", "iframe", "frame"]);

const NO_STORE = "no-store";

/** Where files of npm packages are served as they are: `/@npm/name@version/path`. */
const PACKAGE_FILES = "@npm/";
/** Where the prebundled npm modules are served: `/@deps/react@19.2.0/index.js`. */
const PREBUNDLED = "@deps/";
/** Module answers kept for `source(url)`, the oldest let go first. */
const SERVED_KEPT = 512;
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

/** The module React's refresh runtime is installed by, the npm package's entry, before React DOM loads. */
const REFRESH_RUNTIME = "react-refresh/runtime";
/** What a project gets when `package.json` does not name React's refresh runtime itself. */
const REFRESH_RANGE = "^0.19.0";

const REFRESH_PREAMBLE = `<script type="module">import * as runtime from ${JSON.stringify(REFRESH_RUNTIME)};globalThis[Symbol.for(${JSON.stringify(PREVIEW_REFRESH_KEY)})]?.install(runtime);</script>`;

/**
 * `html` with the preview's page script first, carrying the build that served
 * the page, then the import map, then React's refresh runtime when the app
 * refreshes, then the adapter's providers, so all of them come before any
 * script of the page's own.
 */
export function injectHead(
  html: string,
  imports: Readonly<Record<string, string>>,
  page?: PageHead,
): string {
  const map =
    Object.keys(imports).length === 0
      ? ""
      : `<script type="importmap">${JSON.stringify({ imports }).replace(/</g, "\\u003c")}</script>`;
  const client =
    page === undefined
      ? `<script src="${PREVIEW_CLIENT}"></script>`
      : `<script src="${PREVIEW_CLIENT}" data-revision="${String(page.revision)}"></script>`;
  const providers = (page?.providers ?? [])
    .map((url) => `<script type="module" src="${escapeHtml(url)}"></script>`)
    .join("");
  const TAILWIND_BROWSER_SCRIPT =
    '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>';

  const tailwind = page?.tailwind === true ? TAILWIND_BROWSER_SCRIPT : "";
  const head = `${client}${map}${tailwind}${page?.refresh === true ? REFRESH_PREAMBLE : ""}${providers}`;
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

const RSBUILD_CONFIG = /^rsbuild\.config\.[mc]?[jt]s$/;
const RSBUILD_ENTRY = /^src\/index\.[mc]?[jt]sx?$/;
const NEXT_PAGE = /^(?:src\/)?app\/page\.[mc]?[jt]sx?$/;
const NEXT_LAYOUT = /^(?:src\/)?app\/layout\.[mc]?[jt]sx?$/;
const NEXT_ENTRY_PATH = "@next/entry.tsx";

interface SyntheticEntry {
  html: string;
  extraFiles?: readonly Source[];
  extraImports?: Readonly<Record<string, string>>;
}

function usesTailwind(packageJson: string | undefined, sources: readonly Source[]): boolean {
  if (packageJson !== undefined && /"tailwindcss"\s*:/.test(packageJson)) return true;
  return sources.some(
    (one) =>
      one.path.endsWith(".css") &&
      one.content.text !== undefined &&
      /@import\s+["']tailwindcss["']|@tailwind\s+/.test(one.content.text),
  );
}

/**
 * Whether a workspace of these files has a page the preview serves: its own
 * `index.html`, an Rsbuild entry, or a Next.js App Router `app/page.*` entry.
 */
export function hasPage(paths: readonly string[]): boolean {
  return paths.includes("index.html") || bundlerSynthetic(paths) !== undefined;
}

/**
 * Synthesizes an `index.html` (and optional virtual mount entry) for projects
 * without a root `index.html` (Rsbuild and Next.js App Router).
 */
function bundlerSynthetic(paths: readonly string[]): SyntheticEntry | undefined {
  if (paths.includes("index.html")) return undefined;
  if (paths.some((path) => RSBUILD_CONFIG.test(path))) {
    const entry = paths.find((path) => RSBUILD_ENTRY.test(path));
    if (entry !== undefined) {
      return {
        html: `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Rsbuild App</title>
    <script type="module" src="/${entry}"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`,
      };
    }
  }
  const nextPage = paths.find((path) => NEXT_PAGE.test(path));
  if (nextPage !== undefined) {
    const nextLayout = paths.find((path) => NEXT_LAYOUT.test(path));
    const mountSource =
      nextLayout === undefined
        ? `import React from "react";
import { createRoot } from "react-dom/client";
import Page from "/${nextPage}";
createRoot(document.getElementById("root")!).render(React.createElement(Page));
`
        : `import React from "react";
import { createRoot } from "react-dom/client";
import Layout from "/${nextLayout}";
import Page from "/${nextPage}";
function mount() {
  const tree = React.createElement(Layout, null, React.createElement(Page));
  createRoot(document.getElementById("root")!).render(tree);
}
mount();
`;
    const nextLinkPath = "@next/link.tsx";
    const nextNavPath = "@next/navigation.ts";
    const nextImagePath = "@next/image.tsx";
    return {
      html: `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Next.js App</title>
    <script type="module" src="/${NEXT_ENTRY_PATH}"></script>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`,
      extraFiles: [
        { path: NEXT_ENTRY_PATH, content: { text: mountSource } },
        {
          path: nextLinkPath,
          content: {
            text: `import React from "react";
export default function Link({ href, children, ...rest }: any) {
  const url = typeof href === "string" ? href : (href?.pathname ?? "/");
  return React.createElement("a", {
    ...rest,
    href: url,
    onClick: (e: any) => {
      rest.onClick?.(e);
      if (!e.defaultPrevented && url.startsWith("/")) {
        e.preventDefault();
        history.pushState({}, "", url);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    },
  }, children);
}
`,
          },
        },
        {
          path: nextNavPath,
          content: {
            text: `export function usePathname() { return location.pathname; }
export function useSearchParams() { return new URLSearchParams(location.search); }
export function useParams() { return {}; }
export function useRouter() {
  return {
    push: (url: string) => { history.pushState({}, "", url); window.dispatchEvent(new PopStateEvent("popstate")); },
    replace: (url: string) => { history.replaceState({}, "", url); window.dispatchEvent(new PopStateEvent("popstate")); },
    back: () => history.back(),
    forward: () => history.forward(),
    refresh: () => location.reload(),
    prefetch: () => {},
  };
}
`,
          },
        },
        {
          path: nextImagePath,
          content: {
            text: `import React from "react";
export default function Image({ src, alt = "", ...rest }: any) {
  return React.createElement("img", { src: typeof src === "string" ? src : src?.src ?? "", alt, ...rest });
}
`,
          },
        },
      ],
      extraImports: {
        "next/link": urlOf(nextLinkPath),
        "next/navigation": urlOf(nextNavPath),
        "next/image": urlOf(nextImagePath),
      },
    };
  }
  return undefined;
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

const TESTS_PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Tests</title></head><body><script type="module">import { serveTestPage } from ${JSON.stringify(PREVIEW_TESTS)}; serveTestPage();</script></body></html>`;
const TESTS_WORKER = `import { serveTestWorker } from ${JSON.stringify(PREVIEW_TESTS)}; serveTestWorker();`;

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

const HOT_PRELUDE = `import.meta.hot=globalThis[Symbol.for(${JSON.stringify(PREVIEW_HOT_KEY)})]?.(import.meta.url);`;
const MODULE_SYNTAX = /^(import|export)[\s{*"']|\bimport\.meta\b/m;

/**
 * A workspace module as the page gets it: `import.meta.hot` set on its first
 * line, where esbuild's file comment sits and no mapping does, and each
 * import of a module a build changed pointing at that build's version
 * (`/src/Counter.tsx?v=4`), so a module imported again for an update imports
 * the changed modules below it rather than the ones the page already holds.
 */
export function hotModule(
  code: string,
  imports: readonly string[],
  version: (path: string) => number | undefined,
): string {
  let out = code;
  for (const path of imports) {
    const v = version(path);
    if (v === undefined) continue;
    const url = JSON.stringify(urlOf(path)).slice(0, -1);
    out = out
      .replaceAll(`${url}?`, `${url}?v=${String(v)}&`)
      .replaceAll(`${url}"`, `${url}?v=${String(v)}"`);
  }
  return HOT_PRELUDE + out;
}

/** Whether a module without the prelude may be a classic script, which cannot read `import.meta`. */
function maybeClassic(request: PreviewRequest, code: string): boolean {
  if (request.destination === "script") return request.mode === "no-cors";
  return request.destination !== "" && !MODULE_SYNTAX.test(code);
}

function isWorkspace(path: string): boolean {
  return (
    !path.startsWith(PACKAGE_FILES) &&
    !path.startsWith(PREBUNDLED) &&
    !path.startsWith(NODE_SHIM_PREFIX)
  );
}

/** Each module of a build, and the modules importing it. */
function importersOf(files: ReadonlyMap<string, Served>): Map<string, string[]> {
  const importers = new Map<string, string[]>();
  for (const [path, file] of files) {
    for (const dep of file.imports ?? []) {
      const list = importers.get(dep);
      if (list === undefined) importers.set(dep, [path]);
      else list.push(path);
    }
  }
  return importers;
}

function sameServed(a: Served | undefined, b: Served | undefined): boolean {
  return (
    a !== undefined &&
    b !== undefined &&
    a.text === b.text &&
    a.bytes === b.bytes &&
    a.module === b.module
  );
}

/** Whether two import maps map the same specifiers to the same URLs, in whatever order resolving them ran. */
function sameImports(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>,
): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => a[key] === b[key]);
}

function hasReact(packageJson: string | undefined): boolean {
  if (packageJson === undefined) return false;
  try {
    const manifest = parseManifest(packageJson);
    return [
      manifest.dependencies,
      manifest.devDependencies,
      manifest.peerDependencies,
      manifest.optionalDependencies,
    ].some((field) => field?.react !== undefined);
  } catch {
    return false;
  }
}

const PAGE_ATTRIBUTE = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
const INLINE_MODULE = /<script\b[^>]*\btype\s*=\s*["']module["'][^>]*>([\s\S]*?)<\/script>/gi;
const MODULE_SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g;

/**
 * The workspace files a page names: its scripts, stylesheets and other
 * attributes' URLs, and the imports of its inline module scripts. They and
 * what they import, directly or by `new URL(..., import.meta.url)`, are what
 * a build compiles; a file nothing reaches (a test, a script for Node) is not
 * built, as on a dev server.
 */
export function pageReferences(page: string, html: string, context: CompileContext): string[] {
  const found: string[] = [];
  function add(url: string): void {
    if (/^[a-z][a-z\d+.-]*:|^\/\/|^#/i.test(url)) return;
    found.push(resolveSpecifier(page, url.replace(/[?#].*$/, "")));
  }
  for (const [, url] of html.matchAll(PAGE_ATTRIBUTE)) if (url !== undefined) add(url);
  for (const [, body] of html.matchAll(INLINE_MODULE)) {
    for (const [, specifier] of (body ?? "").matchAll(MODULE_SPECIFIER)) {
      if (specifier === undefined) continue;
      const resolved = resolveImport(page, specifier, context);
      if (
        !("error" in resolved) &&
        resolved.url.startsWith("/") &&
        !resolved.url.startsWith("//")
      ) {
        found.push(splitUrl(resolved.url).path);
      }
    }
  }
  return found;
}

/** Where an `env` module is served from, as a workspace module: `@env/virtual:app/network.ts`. */
export function envPath(specifier: string): string {
  return `@env/${specifier}${codeLoader(specifier) === undefined ? ".ts" : ""}`;
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((one, index) => one === b[index]);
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
  if (compiled.problems !== undefined) return true;
  if (compiled.packages !== undefined) {
    const resolve = context.resolvePackage;
    if (resolve === undefined) return false;
    for (const [specifier, url] of Object.entries(compiled.packages)) {
      try {
        if ((await resolve(specifier)) !== url) return false;
      } catch {
        return false;
      }
    }
  }
  if (compiled.shims !== undefined) {
    for (const specifier of Object.keys(compiled.shims)) {
      if (!("error" in resolveImport("index.html", specifier, context))) return false;
      if (context.resolvePackage !== undefined && !specifier.startsWith("node:")) {
        try {
          await context.resolvePackage(specifier);
          return false;
        } catch {
          // Still unresolved by npm, so the shim remains the fallback.
        }
      }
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
    tests: [],
  });
  const cache = new Map<string, CacheEntry>();
  const dependencies = options.npm === undefined ? undefined : npmDependencies(options.npm);
  const refresh =
    options.refreshURL === undefined || dependencies === undefined
      ? undefined
      : refreshTransform(options.refreshURL);
  /** The build each module, or a module below it, last changed in: its `?v=`. */
  const versions = new Map<string, number>();
  /** What each module URL was last answered with. */
  const answered = new Map<string, string>();
  const listeners = new Set<(update: PreviewUpdate) => void>();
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
    const key = `${kind === "code" ? `${context.tsconfig ?? ""}\0${String(context.refresh !== undefined)}\0${JSON.stringify(context.env ?? {})}` : ""}\0${text}`;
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
    let esbuild: EsbuildApi;
    try {
      esbuild = await loadEsbuild(options.wasmURL);
    } catch (error) {
      // Thrown, it went nowhere: builds start under `void`, and the state stayed `building`.
      const failed: PreviewStatus = {
        ...untrack(status),
        state: "failed",
        problems: [
          {
            severity: "error",
            message: `The preview's compiler did not load: ${error instanceof Error ? error.message : String(error)}`,
            location: { uri: "index.html", line: 1, column: 1 },
            source: "preview",
          },
        ],
      };
      setStatus(failed);
      return failed;
    }
    const read = untrack(() => {
      const paths = fs.files();
      return {
        paths,
        tsconfig: fs.read("tsconfig.json"),
        env: importMetaEnv((path) => fs.read(path), options.adapter?.importMetaEnv?.()),
        packageJson: fs.read("package.json"),
        lock: fs.read(LOCK_FILE),
        contents: paths.map((path) => {
          const text = fs.read(path);
          return text === undefined ? { bytes: fs.readBytes(path) } : { text };
        }),
      };
    });
    const env = Object.entries(untrack(() => options.adapter?.env?.() ?? {})).map(
      ([specifier, text]) => ({ specifier, path: envPath(specifier), text }),
    );
    const envImports = Object.fromEntries(env.map((one) => [one.specifier, urlOf(one.path)]));
    const synthetic = bundlerSynthetic(read.paths);
    const sources: Source[] = [
      ...read.paths.map((path, index) => ({ path, content: read.contents[index] ?? {} })),
      ...(synthetic === undefined
        ? []
        : [
            { path: "index.html", content: { text: synthetic.html } },
            ...(synthetic.extraFiles ?? []),
          ]),
      ...env.map((one) => ({ path: one.path, content: { text: one.text } })),
    ];
    const nextLayout = sources.map((one) => one.path).join("\n");
    if (nextLayout !== layout) {
      cache.clear();
      layout = nextLayout;
    }
    const known = new Set(sources.map((one) => one.path));
    const refreshes = refresh !== undefined && hasReact(read.packageJson);
    const tailwind = usesTailwind(read.packageJson, sources);
    const runnerImports: Record<string, string> =
      options.tests === undefined
        ? {}
        : Object.fromEntries(TEST_RUNNER_SPECIFIERS.map((one) => [one, PREVIEW_TESTS]));
    const session: DependencySession | undefined = dependencies?.session(
      read.packageJson,
      read.lock,
      refreshes ? { "react-refresh": REFRESH_RANGE } : {},
      runnerImports,
    );
    const syntheticImports = synthetic?.extraImports ?? {};
    const usedShims = new Map<string, string>();
    const context: CompileContext = {
      isFile: (path) => known.has(path),
      imports: { ...syntheticImports, ...runnerImports, ...envImports, ...imports },
      tsconfig: read.tsconfig,
      env: read.env,
      resolvePackage: session?.importUrl,
      fallbackImport: (specifier) => {
        const shim = nodeBuiltinShim(specifier);
        return shim === undefined ? undefined : `/${shim.path}`;
      },
      refresh: refreshes ? refresh : undefined,
    };
    const problems: Problem[] = [];
    const files = new Map<string, Served>();
    for (const { path, content } of sources) files.set(path, { ...content });
    const providers: string[] = [];
    for (const specifier of options.adapter?.providers ?? []) {
      const resolved = resolveImport("index.html", specifier, context);
      try {
        if (!("error" in resolved)) providers.push(resolved.url);
        else if (session === undefined || /^[./]/.test(specifier)) throw new Error(resolved.error);
        else providers.push(await session.importUrl(specifier));
      } catch (error) {
        problems.push({
          severity: "error",
          message: `The provider "${specifier}" does not load: ${error instanceof Error ? error.message : String(error)}`,
          location: { uri: "index.html", line: 1, column: 1 },
          source: "preview",
        });
      }
    }
    const testSetup: string[] = [];
    const setupProblems: Problem[] = [];
    const setupSpecifiers =
      options.tests === undefined ? [] : (options.adapter?.tests?.setupFiles?.() ?? []);
    for (const specifier of setupSpecifiers) {
      const resolved = resolveImport("index.html", specifier, context);
      try {
        if (!("error" in resolved)) testSetup.push(resolved.url);
        else if (session === undefined || /^[./]/.test(specifier)) throw new Error(resolved.error);
        else testSetup.push(await session.importUrl(specifier));
      } catch (error) {
        setupProblems.push({
          severity: "error",
          message: `The test setup file "${specifier}" does not load: ${error instanceof Error ? error.message : String(error)}`,
          location: { uri: "package.json", line: 1, column: 1 },
          source: "preview",
        });
      }
    }
    const roots = [
      ...sources.flatMap(({ path, content }) =>
        ["html", "htm"].includes(extensionOf(path))
          ? pageReferences(path, content.text ?? "", context)
          : [],
      ),
      ...env.map((one) => one.path),
      ...providers.map((url) => splitUrl(url).path),
    ];
    const reached = new Set<string>();
    async function reach(from: readonly string[], found: Problem[]): Promise<void> {
      for (let frontier = from; frontier.length > 0;) {
        const next: string[] = [];
        await Promise.all(
          frontier.map(async (path) => {
            const served = files.get(path);
            if (reached.has(path) || served?.text === undefined) return;
            reached.add(path);
            const result = await compiled(esbuild, path, served.text, context);
            if (result?.problems !== undefined) {
              found.push(...result.problems);
              next.push(...sourceReferences(path, served.text, context));
            } else if (result !== undefined) {
              served.module = result.code;
              if (result.files !== undefined) served.imports = result.files;
              if (result.shims !== undefined) {
                for (const specifier of Object.keys(result.shims)) {
                  const shim = nodeBuiltinShim(specifier);
                  if (shim !== undefined) usedShims.set(shim.path, shim.code);
                }
              }
              next.push(...(result.files ?? []), ...(result.references ?? []));
            }
          }),
        );
        frontier = next;
      }
    }
    await reach(roots, problems);
    // After the pages, so a module both reach counts against the pages.
    const testProblems: Problem[] = [...setupProblems];
    const isTest = options.tests;
    if (isTest !== undefined) {
      await reach(
        [...read.paths.filter(isTest), ...testSetup.map((url) => splitUrl(url).path)],
        testProblems,
      );
    }
    // A file the pages no longer reach keeps the module it last compiled to,
    // so a build does not count it as changed for having been left out.
    for (const [path, served] of files) {
      const kept = reached.has(path) ? undefined : cache.get(path);
      if (
        kept !== undefined &&
        kept.compiled.problems === undefined &&
        kept.key.endsWith(`\0${served.text ?? ""}`)
      ) {
        served.module = kept.compiled.code;
        if (kept.compiled.files !== undefined) served.imports = kept.compiled.files;
        if (kept.compiled.shims !== undefined) {
          for (const specifier of Object.keys(kept.compiled.shims)) {
            const shim = nodeBuiltinShim(specifier);
            if (shim !== undefined) usedShims.set(shim.path, shim.code);
          }
        }
      }
    }
    for (const [shimPath, shimCode] of usedShims) {
      files.set(shimPath, { text: shimCode, module: shimCode });
    }
    let pageImports: Readonly<Record<string, string>> = {
      ...syntheticImports,
      ...envImports,
      ...imports,
    };
    let refreshing = false;
    if (session !== undefined && !problems.some(isError)) {
      if (refreshes) {
        try {
          await session.importUrl(REFRESH_RUNTIME);
          refreshing = true;
        } catch (error) {
          problems.push({
            severity: "warning",
            message: `React Fast Refresh is off: ${error instanceof Error ? error.message : String(error)}`,
            location: { uri: "package.json", line: 1, column: 1 },
            source: "npm",
          });
        }
      }
      const installed = await session.finish(esbuild);
      problems.push(...installed.problems);
      for (const [path, code] of Object.entries(installed.files)) {
        files.set(path, { text: code, module: code });
      }
      pageImports = { ...syntheticImports, ...installed.imports, ...envImports, ...imports };
      const { lock } = installed;
      const fresh = read.lock === undefined && lock === EMPTY_LOCK_TEXT;
      // A project with no package.json installs nothing of its own: only the
      // host's packages, which its adapter's modules import, and those are
      // the host's to pin, so it gets no lock file it never asked for.
      const owned = read.packageJson !== undefined;
      if (!disposed && owned && lock !== "" && lock !== (read.lock ?? "") && !fresh) {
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
      !sameImports(snapshot.imports, pageImports) ||
      snapshot.refresh !== refreshing ||
      snapshot.tailwind !== tailwind ||
      !sameList(snapshot.providers, providers) ||
      !sameList(snapshot.testSetup, testSetup);
    const failed = problems.some(isError);
    const next: PreviewStatus = failed
      ? { state: "failed", revision: previous.revision, problems, tests: previous.tests }
      : {
          state: "ready",
          revision: previous.revision + (changed ? 1 : 0),
          problems,
          tests: testProblems,
        };
    const before = snapshot;
    if (!failed && changed) {
      snapshot = {
        files,
        imports: pageImports,
        refresh: refreshing,
        tailwind,
        providers,
        testSetup,
      };
    }
    setStatus(next);
    if (!failed && changed && snapshot !== undefined) {
      const update = updateOf(before, snapshot, next.revision);
      for (const listener of listeners) listener(update);
    }
    return next;
  }

  /**
   * What a new build changed since the one before, for the pages that loaded
   * it. Every module importing a changed one, directly or not, moves to this
   * build's version, so whichever of them a page imports again imports the
   * new modules below it.
   */
  function updateOf(
    before: Snapshot | undefined,
    after: Snapshot,
    revision: number,
  ): PreviewUpdate {
    const empty = { revision, files: [], importers: {}, pruned: [] };
    if (before === undefined) return { ...empty, reload: "the project compiles" };
    const changed: string[] = [];
    for (const [path, file] of after.files) {
      if (!sameServed(before.files.get(path), file)) changed.push(path);
    }
    for (const path of before.files.keys()) if (!after.files.has(path)) changed.push(path);
    if (
      !sameImports(before.imports, after.imports) ||
      before.refresh !== after.refresh ||
      changed.some((path) => !isWorkspace(path))
    ) {
      return { ...empty, reload: "the dependencies changed" };
    }
    if (!sameList(before.providers, after.providers)) {
      return { ...empty, reload: "the providers changed" };
    }
    const html = changed.find((path) => ["html", "htm"].includes(extensionOf(path)));
    if (html !== undefined) return { ...empty, reload: `${html} changed` };
    const importers = importersOf(after.files);
    const above = new Set<string>();
    const pending = [...changed];
    for (let path = pending.pop(); path !== undefined; path = pending.pop()) {
      if (above.has(path)) continue;
      above.add(path);
      pending.push(...(importers.get(path) ?? []));
    }
    for (const path of above) versions.set(path, revision);
    const formerly = importersOf(before.files);
    const pruned = [...formerly.keys()].filter((path) => (importers.get(path) ?? []).length === 0);
    return {
      revision,
      files: changed.map(urlOf),
      importers: Object.fromEntries(
        [...above].map((path) => [urlOf(path), (importers.get(path) ?? []).map(urlOf)]),
      ),
      pruned: pruned.map(urlOf),
    };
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
      const { problems, revision } = untrack(status);
      return page
        ? htmlResponse(
            503,
            injectHead(
              messagePage("The project does not compile yet", problems.map(problemLine)),
              {},
              { revision },
            ),
          )
        : { status: 503, headers: { "cache-control": NO_STORE }, body: "" };
    }
    const url = splitUrl(request.url);
    const query = new URLSearchParams(url.query);
    if (options.tests !== undefined && `/${url.path}` === PREVIEW_TESTS_PAGE) {
      return htmlResponse(
        200,
        injectHead(TESTS_PAGE, current.imports, { revision: untrack(status).revision }),
      );
    }
    if (options.tests !== undefined && `/${url.path}` === PREVIEW_TESTS_WORKER) {
      return moduleResponse(withWorkerHook(TESTS_WORKER));
    }
    let path = url.path === "" || url.path.endsWith("/") ? `${url.path}index.html` : url.path;
    let file = current.files.get(path);
    if (file === undefined && !path.startsWith("public/")) {
      const publicPath = `public/${path}`;
      const publicFile = current.files.get(publicPath);
      if (publicFile !== undefined) {
        path = publicPath;
        file = publicFile;
      }
    }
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

  function remember(url: string, code: string): void {
    answered.delete(url);
    answered.set(url, code);
    if (answered.size > SERVED_KEPT) {
      const oldest = answered.keys().next().value;
      if (oldest !== undefined) answered.delete(oldest);
    }
  }

  function serve(
    path: string,
    file: Served,
    request: PreviewRequest,
    page: boolean,
    query: URLSearchParams,
  ): PreviewResponse {
    if (MODULE_DESTINATIONS.has(request.destination) || query.has("import")) {
      const version = versions.get(path);
      let code: string;
      if (
        !query.has("raw") &&
        !query.has("url") &&
        file.module === undefined &&
        isWorkspace(path) &&
        (codeLoader(path) !== undefined || isCssModule(path) || extensionOf(path) === "json")
      ) {
        return {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": NO_STORE },
          body: `${path} is not built: no page imports it, by a path the preview can read.`,
        };
      }
      if (query.has("raw")) code = `export default ${JSON.stringify(file.text ?? "")};`;
      else if (query.has("url") || (file.module === undefined && extensionOf(path) !== "css")) {
        const url = version === undefined ? urlOf(path) : `${urlOf(path)}?v=${String(version)}`;
        code = `export default ${JSON.stringify(url)};`;
      } else code = file.module ?? styleModule(path, file.text ?? "");
      if (isWorkspace(path) && !maybeClassic(request, code)) {
        code = hotModule(code, file.imports ?? [], (one) => versions.get(one));
        remember(request.url, code);
      }
      return moduleResponse(request.destination === "worker" ? withWorkerHook(code) : code);
    }
    const type = contentType(path);
    if (page && extensionOf(path) === "html") {
      return htmlResponse(
        200,
        injectHead(file.text ?? "", snapshot?.imports ?? imports, {
          revision: untrack(status).revision,
          refresh: snapshot?.refresh === true,
          tailwind: snapshot?.tailwind === true,
          providers: snapshot?.providers ?? [],
        }),
      );
    }
    const body =
      file.text !== undefined ? file.text : (file.bytes ?? new Uint8Array()).slice().buffer;
    return { status: 200, headers: { "content-type": type, "cache-control": NO_STORE }, body };
  }

  function schedule(): void {
    if (disposed) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => void build(), idleMs);
  }

  const stop = fs.onChange(schedule);
  const envModules = options.adapter?.env;
  const envVars = options.adapter?.importMetaEnv;
  const setupFiles = options.tests === undefined ? undefined : options.adapter?.tests?.setupFiles;
  const readEnv =
    envModules === undefined && envVars === undefined && setupFiles === undefined
      ? undefined
      : () => [envModules?.(), envVars?.(), setupFiles?.()];
  const stopEnv =
    readEnv === undefined
      ? undefined
      : createRoot((dispose) => {
          let first = true;
          createEffect(readEnv, () => {
            if (first) first = false;
            else schedule();
          });
          return dispose;
        });

  const first = build();

  return {
    fs,
    adapter: options.adapter,
    tests: options.tests,
    testSetup: () => snapshot?.testSetup ?? [],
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
      return answered.get(url) ?? snapshot?.files.get(splitUrl(url).path)?.module;
    },
    snapshot() {
      if (snapshot === undefined) return undefined;
      return {
        revision: untrack(status).revision,
        files: snapshot.files,
        imports: snapshot.imports,
        providers: snapshot.providers,
        refresh: snapshot.refresh,
        tailwind: snapshot.tailwind,
      };
    },
    async declarations() {
      if (dependencies === undefined) return {};
      return dependencies.declarations();
    },
    onUpdate(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      disposed = true;
      listeners.clear();
      stop();
      stopEnv?.();
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
