import type { Problem } from "@barqjs/arc-workbench";
import type * as Esbuild from "esbuild-wasm";

import {
  RESOLVE_EXTENSIONS,
  codeLoader,
  extensionOf,
  isCssModule,
  resolveSpecifier,
  splitUrl,
  urlOf,
} from "./files.ts";

export type EsbuildApi = typeof Esbuild;

let loading: Promise<EsbuildApi> | undefined;

/**
 * esbuild, started once per page: `initialize` throws when called twice. In a
 * browser it needs `wasmURL`; under Node or Bun it runs without one.
 */
export function loadEsbuild(wasmURL?: string | URL): Promise<EsbuildApi> {
  loading ??= (async () => {
    const esbuild = (await import("esbuild-wasm")) as EsbuildApi;
    if (wasmURL !== undefined) await esbuild.initialize({ wasmURL, worker: true });
    return esbuild;
  })().catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

/** What a file's build can see of the workspace. */
export interface CompileContext {
  isFile(path: string): boolean;
  /** Bare specifiers and prefixes ending in `/` to URLs, as an import map has them. */
  imports: Readonly<Record<string, string>>;
  /** The workspace's `tsconfig.json`, for `jsx`, `jsxImportSource` and the like. */
  tsconfig?: string | undefined;
  /** A bare import `imports` has no URL for, as the URL of its npm package. Throws why it has none. */
  resolvePackage?: ((specifier: string) => Promise<string>) | undefined;
  /**
   * Last-resort fallback URL (such as built-in browser shims for Node builtins)
   * tried only when no workspace file, import map entry, `tsconfig.json` alias,
   * or installed npm package provides `specifier`.
   */
  fallbackImport?: ((specifier: string) => string | undefined) | undefined;
  /**
   * React Fast Refresh's registration for a module that renders JSX: its
   * components registered and each one's hooks signed, so that an edit
   * re-renders them in place. Resolves to `undefined` when the module
   * declares no component.
   */
  refresh?: ((path: string, code: string) => Promise<string | undefined>) | undefined;
  /** What `import.meta.env` is in every module, as Vite's dev server gives it. */
  env?: Readonly<Record<string, string | boolean>> | undefined;
}

export interface CompiledCode {
  code: string;
  /** The bare imports `resolvePackage` gave a URL, and the URL. */
  packages?: Readonly<Record<string, string>>;
  /** The specifiers `fallbackImport` resolved (e.g. Node builtin shims), and their URLs. */
  shims?: Readonly<Record<string, string>>;
  /** The workspace files it imports, by path. */
  files?: readonly string[];
  /**
   * The workspace files it names by `new URL("./worker.ts", import.meta.url)`
   * or `new Worker("/src/worker.js")`: workers and assets.
   */
  references?: readonly string[];
  problems?: undefined;
}
export interface CompileFailure {
  problems: Problem[];
}
export type Compiled = CompiledCode | CompileFailure;

export interface ResolvedImport {
  url: string;
}
export interface UnresolvedImport {
  error: string;
}

/** Marks an import npm could not resolve, so its problem names npm as its source. */
const NPM_PROBLEM = "npm";

interface BuildFailure {
  errors?: readonly Esbuild.Message[];
}

/** TypeScript's emitted extensions, which a TypeScript file imports its siblings by. */
const TS_SOURCES: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};

function isTypeScript(path: string): boolean {
  return /\.[mc]?tsx?$/.test(path);
}

function findFile(target: string, importer: string, context: CompileContext): string | undefined {
  if (context.isFile(target)) return target;
  const emitted = /\.[mc]?jsx?$/.exec(target)?.[0];
  if (emitted !== undefined && isTypeScript(importer)) {
    const stem = target.slice(0, -emitted.length);
    for (const source of TS_SOURCES[emitted] ?? []) {
      if (context.isFile(stem + source)) return stem + source;
    }
  }
  for (const extension of RESOLVE_EXTENSIONS) {
    if (context.isFile(target + extension)) return target + extension;
  }
  const folder = target === "" || target.endsWith("/") ? target : `${target}/`;
  for (const extension of RESOLVE_EXTENSIONS) {
    if (context.isFile(`${folder}index${extension}`)) return `${folder}index${extension}`;
  }
  return undefined;
}

function mapBare(specifier: string, imports: Readonly<Record<string, string>>): string | undefined {
  const exact = imports[specifier];
  if (exact !== undefined) return exact;
  let best: string | undefined;
  for (const key of Object.keys(imports)) {
    if (
      key.endsWith("/") &&
      specifier.startsWith(key) &&
      (best === undefined || key.length > best.length)
    ) {
      best = key;
    }
  }
  return best === undefined ? undefined : imports[best] + specifier.slice(best.length);
}

interface TsconfigPaths {
  baseUrl: string;
  paths: Readonly<Record<string, readonly string[]>>;
}

const parsedTsconfigs = new Map<string, TsconfigPaths | null>();

function stripJsonComments(text: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i] ?? "";
    const next = text[i + 1] ?? "";
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < text.length && text[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

interface RawTsconfigCompilerOptions {
  baseUrl?: unknown;
  paths?: unknown;
}

interface RawTsconfig {
  compilerOptions?: RawTsconfigCompilerOptions;
}

function parseTsconfigPaths(tsconfig: string | undefined): TsconfigPaths | undefined {
  if (tsconfig === undefined || tsconfig.trim() === "") return undefined;
  const cached = parsedTsconfigs.get(tsconfig);
  if (cached !== undefined) return cached ?? undefined;
  try {
    const parsed = JSON.parse(stripJsonComments(tsconfig)) as RawTsconfig;
    const opts = parsed.compilerOptions;
    const rawBase =
      typeof opts?.baseUrl === "string"
        ? opts.baseUrl.replace(/^\.?\//, "").replace(/\/+$/, "")
        : "";
    const baseUrl = rawBase === "." ? "" : rawBase;
    const rawPaths = opts?.paths;
    const paths: Record<string, string[]> = {};
    if (rawPaths !== null && typeof rawPaths === "object") {
      for (const [pattern, targets] of Object.entries(rawPaths as Record<string, unknown>)) {
        if (Array.isArray(targets)) {
          const valid = targets.filter((t): t is string => typeof t === "string");
          if (valid.length > 0) paths[pattern] = valid;
        }
      }
    }
    const result: TsconfigPaths | null =
      Object.keys(paths).length > 0 || baseUrl !== "" ? { baseUrl, paths } : null;
    if (parsedTsconfigs.size > 32) parsedTsconfigs.clear();
    parsedTsconfigs.set(tsconfig, result);
    return result ?? undefined;
  } catch {
    parsedTsconfigs.set(tsconfig, null);
    return undefined;
  }
}

function resolveTsconfigPath(
  specifier: string,
  importer: string,
  context: CompileContext,
): string | undefined {
  const config = parseTsconfigPaths(context.tsconfig);
  if (config === undefined) return undefined;
  const prefix = config.baseUrl === "" ? "" : `${config.baseUrl}/`;
  for (const [pattern, targets] of Object.entries(config.paths)) {
    const star = pattern.indexOf("*");
    let wildcard: string | undefined;
    if (star === -1) {
      if (specifier !== pattern) continue;
      wildcard = "";
    } else {
      const before = pattern.slice(0, star);
      const after = pattern.slice(star + 1);
      if (
        !specifier.startsWith(before) ||
        !specifier.endsWith(after) ||
        specifier.length < before.length + after.length
      ) {
        continue;
      }
      wildcard = specifier.slice(before.length, specifier.length - after.length);
    }
    for (const target of targets) {
      const substituted = target.includes("*") ? target.replace("*", wildcard) : target;
      const normalized = `${prefix}${substituted.replace(/^\.\//, "").replace(/^\//, "")}`;
      const found = findFile(normalized, importer, context);
      if (found !== undefined) return found;
    }
  }
  if (config.baseUrl !== "") {
    return findFile(`${prefix}${specifier}`, importer, context);
  }
  return undefined;
}

/**
 * Where an import in `importer` points on the preview origin: a workspace file
 * by its URL, with any `?raw` or `?url` kept, a bare specifier through
 * `imports` or `tsconfig.json` `paths`, and a URL as it is.
 */
export function resolveImport(
  importer: string,
  specifier: string,
  context: CompileContext,
): ResolvedImport | UnresolvedImport {
  const at = specifier.indexOf("?");
  const bare = at === -1 ? specifier : specifier.slice(0, at);
  const query = at === -1 ? "" : specifier.slice(at);
  const relative = bare.startsWith(".") || bare.startsWith("/");
  // Before the URL test, as an import map is: `virtual:app/network` is a URL to the browser.
  const mapped = relative ? undefined : mapBare(bare, context.imports);
  if (mapped !== undefined) return { url: mapped + query };
  const isNodeFallback = bare.startsWith("node:") && context.fallbackImport?.(bare) !== undefined;
  if (!isNodeFallback && (/^[a-z][a-z\d+.-]*:/i.test(bare) || bare.startsWith("//"))) {
    return { url: specifier };
  }
  if (relative) {
    const found = findFile(resolveSpecifier(importer, bare), importer, context);
    if (found === undefined) return { error: `Could not resolve "${specifier}"` };
    return { url: urlOf(found) + query };
  }
  const alias = resolveTsconfigPath(bare, importer, context);
  if (alias !== undefined) return { url: urlOf(alias) + query };
  return { error: `"${bare}" is not a workspace file and the preview has no URL for it` };
}

function problemsOf(path: string, error: unknown): Problem[] {
  const messages = (error as BuildFailure).errors;
  if (messages === undefined || messages.length === 0) {
    return [
      {
        severity: "error",
        message: error instanceof Error ? error.message : String(error),
        location: { uri: path, line: 1, column: 1 },
        source: "esbuild",
      },
    ];
  }
  return messages.map((message) => ({
    severity: "error",
    message: message.text,
    location: {
      uri: path,
      line: message.location?.line ?? 1,
      column: (message.location?.column ?? 0) + 1,
    },
    source: message.detail === NPM_PROBLEM ? "npm" : "esbuild",
  }));
}

function isBare(specifier: string): boolean {
  return !/^([a-z][a-z\d+.-]*:|\/|\.)/i.test(specifier);
}

function resolverPlugin(
  path: string,
  context: CompileContext,
  packages: Record<string, string>,
  shims: Record<string, string>,
  files: Set<string>,
): Esbuild.Plugin {
  return {
    name: "preview-resolve",
    setup(build) {
      build.onResolve({ filter: /.*/ }, async (args) => {
        const resolved = resolveImport(path, args.path, context);
        if (!("error" in resolved)) {
          const target = splitUrl(resolved.url).path;
          if (
            args.path.startsWith(".") ||
            args.path.startsWith("/") ||
            (/^\/(?!\/)/.test(resolved.url) && context.isFile(target))
          ) {
            files.add(target);
          }
          return { path: resolved.url, external: true };
        }
        const at = args.path.indexOf("?");
        const bare = at === -1 ? args.path : args.path.slice(0, at);
        const query = at === -1 ? "" : args.path.slice(at);
        if (context.resolvePackage !== undefined && isBare(args.path)) {
          try {
            const url = await context.resolvePackage(args.path);
            packages[args.path] = url;
            return { path: url, external: true };
          } catch (error) {
            const fallback = context.fallbackImport?.(bare);
            if (fallback !== undefined) {
              shims[bare] = fallback;
              return { path: fallback + query, external: true };
            }
            return {
              errors: [
                {
                  text: `Could not resolve "${args.path}": ${error instanceof Error ? error.message : String(error)}`,
                  detail: NPM_PROBLEM,
                },
              ],
            };
          }
        }
        const fallback = context.fallbackImport?.(bare);
        if (fallback !== undefined) {
          shims[bare] = fallback;
          return { path: fallback + query, external: true };
        }
        return { errors: [{ text: resolved.error }] };
      });
    },
  };
}

const JSX_RUNTIME = /^react\/jsx(-dev)?-runtime$/;

/** Whether a module can declare React components: it is JSX, or its JSX became React's runtime calls. */
function rendersJsx(path: string, packages: Readonly<Record<string, string>>): boolean {
  const loader = codeLoader(path);
  return (
    loader === "jsx" ||
    loader === "tsx" ||
    Object.keys(packages).some((one) => JSX_RUNTIME.test(one))
  );
}

function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

function folderOf(path: string): string {
  return `/${path.slice(0, Math.max(0, path.lastIndexOf("/")))}`;
}

/**
 * One code file as an ES module the browser loads from its own URL: TypeScript
 * and JSX compiled, every import rewritten to the URL it is served from, and
 * an inline source map whose source resolves to the file's own URL.
 */
export async function compileModule(
  esbuild: EsbuildApi,
  path: string,
  source: string,
  context: CompileContext,
): Promise<Compiled> {
  const loader = codeLoader(path);
  if (loader === undefined) throw new Error(`not a code file: ${path}`);
  const jsxSet = context.tsconfig !== undefined && /"jsx"\s*:/.test(context.tsconfig);
  const packages: Record<string, string> = {};
  const shims: Record<string, string> = {};
  const files = new Set<string>();
  let code: string;
  try {
    const result = await esbuild.build({
      stdin: { contents: source, sourcefile: nameOf(path), loader, resolveDir: folderOf(path) },
      absWorkingDir: "/",
      outfile: `/${path}.js`,
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "esnext",
      sourcemap: "inline",
      logLevel: "silent",
      ...(context.tsconfig === undefined ? {} : { tsconfigRaw: context.tsconfig }),
      ...(jsxSet ? {} : { jsx: "automatic" as const }),
      ...(context.env === undefined
        ? {}
        : { define: { "import.meta.env": JSON.stringify(context.env) } }),
      plugins: [resolverPlugin(path, context, packages, shims, files)],
    });
    code = result.outputFiles?.[0]?.text ?? "";
  } catch (error) {
    return { problems: problemsOf(path, error) };
  }
  if (context.refresh !== undefined && rendersJsx(path, packages)) {
    try {
      code = (await context.refresh(path, code)) ?? code;
    } catch (error) {
      return { problems: problemsOf(path, error) };
    }
  }
  const references = referencesOf(path, source, context);
  return {
    code,
    ...(Object.keys(packages).length === 0 ? {} : { packages }),
    ...(Object.keys(shims).length === 0 ? {} : { shims }),
    ...(files.size === 0 ? {} : { files: [...files].toSorted() }),
    ...(references.length === 0 ? {} : { references }),
  };
}

const URL_REFERENCE =
  /new\s+(?:URL|Worker|SharedWorker)\(\s*(['"])([^'"`$]+)\1\s*(?:,\s*import\.meta\.url\s*)?[,)]/g;
const IMPORT_REFERENCE =
  /(?:\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"`$]+)\1|new\s+(?:URL|Worker|SharedWorker)\(\s*(['"])([^'"`$]+)\3\s*(?:,\s*import\.meta\.url\s*)?[,)]/g;

function referencesOf(path: string, source: string, context: CompileContext): string[] {
  return workspaceTargets(path, source, URL_REFERENCE, context);
}

/**
 * The workspace files a module's source names, read without compiling it: its
 * imports and its `new URL(..., import.meta.url)` references. What a build
 * follows from a module that does not compile, so the files below it are still
 * built and their own errors still named.
 */
export function sourceReferences(path: string, source: string, context: CompileContext): string[] {
  return workspaceTargets(path, source, IMPORT_REFERENCE, context);
}

function workspaceTargets(
  path: string,
  source: string,
  pattern: RegExp,
  context: CompileContext,
): string[] {
  const found = new Set<string>();
  for (const match of source.matchAll(pattern)) {
    const specifier = match[2] ?? match[4];
    if (specifier === undefined || !/^\.{0,2}\//.test(specifier)) continue;
    const resolved = resolveImport(path, specifier, context);
    if (!("error" in resolved)) found.add(splitUrl(resolved.url).path);
  }
  return [...found].toSorted();
}

/** A JSON file as a module whose default export is its value. */
export async function compileJson(
  esbuild: EsbuildApi,
  path: string,
  source: string,
): Promise<Compiled> {
  try {
    const result = await esbuild.transform(source, {
      loader: "json",
      format: "esm",
      sourcefile: path,
      logLevel: "silent",
    });
    return { code: result.code };
  } catch (error) {
    return { problems: problemsOf(path, error) };
  }
}

function isRelativeReference(reference: string): boolean {
  return !/^([a-z][a-z\d+.-]*:|\/|#)/i.test(reference);
}

/**
 * A stylesheet's relative `url()` and `@import` references made absolute: a
 * `<style>` element resolves them against the page, not the file.
 */
export function absoluteCssUrls(path: string, css: string): string {
  return css
    .replace(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)/g, (whole, quote: string, reference: string) =>
      isRelativeReference(reference)
        ? `url(${quote}${urlOf(resolveSpecifier(path, reference))}${quote})`
        : whole,
    )
    .replace(/@import\s+(['"])([^'"]+)\1/g, (whole, quote: string, reference: string) =>
      isRelativeReference(reference)
        ? `@import ${quote}${urlOf(resolveSpecifier(path, reference))}${quote}`
        : whole,
    );
}

/**
 * A module that puts a stylesheet into the page, once per file: imported again
 * after a change, it replaces its own `<style>` rather than adding one, so it
 * takes a hot update itself, and its `<style>` goes when nothing imports it
 * any more. In a worker, which has no document, it does nothing.
 *
 * A CSS module's class names are its exports, which its importers read, so
 * it leaves an update to them (`accept: false`), as Vite does.
 */
export function styleModule(path: string, css: string, accept = true): string {
  return `const css = ${JSON.stringify(absoluteCssUrls(path, css))};
if (typeof document !== "undefined") {
  const id = ${JSON.stringify(urlOf(path))};
  const find = () => [...document.querySelectorAll("style[data-preview-css]")].find((one) => one.dataset.previewCss === id);
  let style = find();
  if (style === undefined) {
    style = document.createElement("style");
    style.dataset.previewCss = id;
    document.head.append(style);
  }
  style.textContent = css;
  ${accept ? "import.meta.hot?.accept();\n  " : ""}import.meta.hot?.prune(() => find()?.remove());
}
`;
}

/** A `.module.css` file: its scoped classes injected, their names as the default export. */
export async function compileCssModule(
  esbuild: EsbuildApi,
  path: string,
  source: string,
): Promise<Compiled> {
  if (!isCssModule(path) || extensionOf(path) !== "css")
    throw new Error(`not a CSS module: ${path}`);
  try {
    const result = await esbuild.build({
      stdin: { contents: `export { default } from "virtual:module.css";`, loader: "js" },
      absWorkingDir: "/",
      outdir: "/out",
      bundle: true,
      write: false,
      format: "esm",
      logLevel: "silent",
      plugins: [
        {
          name: "preview-css-module",
          setup(build) {
            build.onResolve({ filter: /^virtual:module\.css$/ }, () => ({
              path: `/${path}`,
              namespace: "preview",
            }));
            build.onLoad({ filter: /.*/, namespace: "preview" }, () => ({
              contents: source,
              loader: "local-css",
            }));
          },
        },
      ],
    });
    const files = result.outputFiles ?? [];
    const css = files.find((file) => file.path.endsWith(".css"))?.text ?? "";
    const js = files.find((file) => file.path.endsWith(".js"))?.text ?? "";
    return { code: styleModule(path, css, false) + js };
  } catch (error) {
    return { problems: problemsOf(path, error) };
  }
}

/** The `.env` files Vite reads in development, the later overriding the earlier. */
const ENV_FILES = [".env", ".env.local", ".env.development", ".env.development.local"];

/** `KEY=value` lines of a `.env` file, quotes taken off a quoted value. */
function parseEnvFile(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([\w.-]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m === null) continue;
    const [, key = "", raw = ""] = m;
    const quoted = /^(["'`])([\s\S]*)\1$/.exec(raw);
    out[key] = quoted ? (quoted[2] ?? "") : raw.replace(/\s+#.*$/, "");
  }
  return out;
}

/**
 * `import.meta.env` as Vite's dev server makes it: the `VITE_` variables of
 * the workspace's `.env` files, then `given` over them as the shell's
 * environment is, and Vite's own `MODE`, `DEV`, `PROD`, `SSR` and `BASE_URL`.
 */
export function importMetaEnv(
  read: (path: string) => string | undefined,
  given: Readonly<Record<string, string>> = {},
): Record<string, string | boolean> {
  const vars: Record<string, string> = {};
  for (const file of ENV_FILES) {
    const text = read(file);
    if (text !== undefined) Object.assign(vars, parseEnvFile(text));
  }
  Object.assign(vars, given);
  const exposed = Object.fromEntries(
    Object.entries(vars).filter(([key]) => key.startsWith("VITE_")),
  );
  return { ...exposed, MODE: "development", DEV: true, PROD: false, SSR: false, BASE_URL: "/" };
}
