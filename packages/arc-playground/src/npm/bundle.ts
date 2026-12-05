import { init as initLexer, parse as lexCommonJs } from "cjs-module-lexer";
import type * as Esbuild from "esbuild-wasm";

import { styleModule } from "../preview/compile.ts";
import { extensionOf } from "../preview/files.ts";
import {
  type Entry,
  type Install,
  type Resolved,
  type ResolvedFile,
  entryUrl,
  packageFileUrl,
} from "./install.ts";
import { readText } from "./package.ts";

type EsbuildApi = typeof Esbuild;

/** Bumped when what a prebundle holds changes, so an older cached one is not served. */
export const BUNDLE_FORMAT = 1;

/** The NODE_ENV dependencies see, as on a dev server. */
const NODE_ENV = "development";

export interface Bundled {
  /** Each output by its path on the preview origin, without the leading slash: `@deps/react@19.2.0/index.js`. */
  files: Record<string, string>;
}

export interface BundleError {
  text: string;
  /** The module it is in, as esbuild names it: `npm:/react-dom@19.2.0/client.js`. */
  file?: string | undefined;
}

export interface BundleFailure {
  errors: readonly BundleError[];
}

interface Lexed {
  exports: readonly string[];
  reexports: readonly string[];
}

interface WithMessages {
  errors?: readonly Esbuild.Message[];
}

const NPM = "npm";
const ENTRY = "npm-entry";
const EMPTY = "npm-empty";
const MISSING = "npm-missing";

function modulePath(id: string, file: string): string {
  return `/${id}/${file}`;
}

/** `/@tanstack/react-query@5.59.0/build/index.js` as its `name@version` and file. */
export function splitModulePath(path: string): ResolvedFile {
  const parts = path.slice(1).split("/");
  const size = parts[0]?.startsWith("@") ? 2 : 1;
  return { id: parts.slice(0, size).join("/"), file: parts.slice(size).join("/") };
}

function onResolved(resolved: Resolved): Esbuild.OnResolveResult {
  if ("empty" in resolved) return { path: "empty", namespace: EMPTY };
  if ("missing" in resolved) return { path: resolved.missing, namespace: MISSING };
  return { path: modulePath(resolved.id, resolved.file), namespace: NPM };
}

function failed(error: unknown): Esbuild.OnResolveResult {
  return { errors: [{ text: error instanceof Error ? error.message : String(error) }] };
}

const LOADERS: Readonly<Record<string, Esbuild.Loader>> = {
  js: "js",
  mjs: "js",
  cjs: "js",
  jsx: "jsx",
  ts: "ts",
  mts: "ts",
  cts: "ts",
  tsx: "tsx",
  json: "json",
};

const ASSET_URL = /new\s+URL\(\s*(['"])([^'"`$]+)\1\s*,\s*import\.meta\.url\s*\)/g;

/**
 * `new URL("./x.wasm", import.meta.url)` made absolute. Once bundled, a file's
 * `import.meta.url` is its chunk's URL, not the package file's, so a relative
 * asset is pointed at the package file it names, which the preview serves.
 */
export function pinAssetUrls(id: string, file: string, code: string): string {
  if (!code.includes("import.meta.url")) return code;
  const folder = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : "";
  return code.replace(ASSET_URL, (whole, quote: string, reference: string) => {
    if (!reference.startsWith("./") && !reference.startsWith("../")) return whole;
    const target = new URL(
      reference,
      `file:///${folder === "" ? "" : `${folder}/`}`,
    ).pathname.slice(1);
    return `new URL(${quote}${packageFileUrl(id, target)}${quote}, import.meta.url)`;
  });
}

let lexer: Promise<void> | undefined;

/**
 * The names a CommonJS file exports, as Node finds them so `import { x }` of
 * it works: its own `exports.x =` assignments, and those of every module it
 * re-exports whole (`module.exports = require("./impl")`).
 */
async function commonJsNames(
  install: Install,
  id: string,
  file: string,
  seen: Set<string>,
): Promise<Set<string>> {
  const names = new Set<string>();
  const key = `${id}/${file}`;
  if (seen.has(key)) return names;
  seen.add(key);
  const code = readText(await install.files(id), file);
  if (code === undefined) return names;
  lexer ??= initLexer();
  await lexer;
  let lexed: Lexed;
  try {
    lexed = lexCommonJs(code);
  } catch {
    return names;
  }
  for (const name of lexed.exports) names.add(name);
  for (const reexport of lexed.reexports) {
    try {
      const target =
        reexport.startsWith("./") || reexport.startsWith("../")
          ? await install.resolveRelative(id, file, reexport)
          : await install.resolve(id, reexport, true);
      if ("empty" in target || "missing" in target) continue;
      for (const name of await commonJsNames(install, target.id, target.file, seen))
        names.add(name);
    } catch {
      // A re-export that does not resolve adds no names; the bundle reports the import itself.
    }
  }
  return names;
}

interface EntryShape {
  format: "esm" | "cjs";
  hasDefault: boolean;
}

function npmPlugin(
  install: Install,
  wrappers: ReadonlyMap<string, string>,
  external: Readonly<Record<string, string>>,
): Esbuild.Plugin {
  return {
    name: "preview-npm",
    setup(build) {
      build.onResolve({ filter: /^npm-entry:/ }, (args) => ({
        path: args.path.slice(ENTRY.length + 1),
        namespace: ENTRY,
      }));
      build.onResolve({ filter: /.*/, namespace: ENTRY }, (args) => ({
        path: args.path,
        namespace: NPM,
      }));
      build.onResolve({ filter: /.*/, namespace: NPM }, async (args) => {
        const { id, file } = splitModulePath(args.importer);
        const require = args.kind === "require-call" || args.kind === "require-resolve";
        const served = external[args.path];
        if (served !== undefined) return { path: served, external: true };
        try {
          if (args.path.startsWith("./") || args.path.startsWith("../")) {
            return onResolved(await install.resolveRelative(id, file, args.path));
          }
          if (args.path.startsWith("/") || /^[a-z][a-z\d+.-]*:/i.test(args.path)) {
            if (args.path.startsWith("node:")) return { path: "empty", namespace: EMPTY };
            return { path: args.path, external: true };
          }
          return onResolved(await install.resolve(id, args.path, require));
        } catch (error) {
          return failed(error);
        }
      });
      build.onLoad({ filter: /.*/, namespace: ENTRY }, (args) => ({
        contents: wrappers.get(args.path) ?? "",
        loader: "js",
      }));
      build.onLoad({ filter: /.*/, namespace: EMPTY }, () => ({
        contents: "module.exports = {};",
        loader: "js",
      }));
      build.onLoad({ filter: /.*/, namespace: MISSING }, (args) => ({
        contents: `throw new Error(${JSON.stringify(`Cannot find module '${args.path}'`)});`,
        loader: "js",
      }));
      build.onLoad({ filter: /.*/, namespace: NPM }, async (args) => {
        const { id, file } = splitModulePath(args.path);
        const files = await install.files(id);
        const extension = extensionOf(file);
        if (extension === "css") {
          const css = readText(files, file) ?? "";
          return {
            contents: styleModule(`@npm/${id}/${file}`, css),
            loader: "js",
          };
        }
        const loader = LOADERS[extension];
        if (loader === undefined) {
          return {
            contents: `export default ${JSON.stringify(packageFileUrl(id, file))};`,
            loader: "js",
          };
        }
        const code = readText(files, file) ?? "";
        return { contents: loader === "json" ? code : pinAssetUrls(id, file, code), loader };
      });
    },
  };
}

/**
 * How each entry file exports: ES module or CommonJS, and whether it has a
 * default export, read from esbuild's own metafile over the entry files with
 * every import left out.
 */
async function shapes(
  esbuild: EsbuildApi,
  install: Install,
  files: readonly string[],
): Promise<Map<string, EntryShape>> {
  const result = await esbuild.build({
    entryPoints: [...files],
    absWorkingDir: "/",
    outdir: "/shape",
    bundle: true,
    write: false,
    metafile: true,
    format: "esm",
    platform: "browser",
    logLevel: "silent",
    plugins: [
      {
        name: "preview-npm-shape",
        setup(build) {
          build.onResolve({ filter: /.*/ }, (args) =>
            args.kind === "entry-point"
              ? { path: args.path, namespace: NPM }
              : { path: args.path, external: true },
          );
          build.onLoad({ filter: /.*/, namespace: NPM }, async (args) => {
            const { id, file } = splitModulePath(args.path);
            const loader = LOADERS[extensionOf(file)] ?? "js";
            return { contents: readText(await install.files(id), file) ?? "", loader };
          });
        },
      },
    ],
  });
  const out = new Map<string, EntryShape>();
  const metafile = result.metafile;
  if (metafile === undefined) return out;
  for (const output of Object.values(metafile.outputs)) {
    const input = output.entryPoint;
    if (input === undefined) continue;
    const path = input.slice(input.indexOf(":") + 1);
    const format = metafile.inputs[input]?.format === "cjs" ? "cjs" : "esm";
    out.set(path, { format, hasDefault: output.exports.includes("default") });
  }
  return out;
}

function identifier(index: number): string {
  return `__barq_${String(index)}`;
}

/** An entry module that re-exports `file`, CommonJS named exports made static. */
async function wrapper(
  install: Install,
  entry: Entry,
  shape: EntryShape | undefined,
): Promise<string> {
  const target = JSON.stringify(modulePath(entry.id, entry.file));
  if (shape?.format !== "cjs") {
    return `export * from ${target};\n${shape?.hasDefault === true ? `export { default } from ${target};\n` : ""}`;
  }
  const names = [...(await commonJsNames(install, entry.id, entry.file, new Set()))].filter(
    (name) => name !== "default" && name !== "__esModule",
  );
  const lines = [`import * as m from ${target};`, "export default m.default;"];
  names.forEach((name, index) => {
    const local = identifier(index);
    const exported = /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
    lines.push(
      `const ${local} = m[${JSON.stringify(name)}];`,
      `export { ${local} as ${exported} };`,
    );
  });
  return `${lines.join("\n")}\n`;
}

/**
 * Every entry the app imports, prebundled in one esbuild build with code
 * splitting, so a package two entries or two packages share is one module
 * (one React for `react`, `react-dom/client` and every library), and an entry
 * of many files (`date-fns`) is one request and its shared chunks. CommonJS
 * is converted, its named exports listed for `import { x }`, and
 * `process.env.NODE_ENV` is `"development"`.
 */
export async function prebundle(
  esbuild: EsbuildApi,
  install: Install,
  entries: readonly Entry[],
  external: Readonly<Record<string, string>> = {},
): Promise<Bundled | BundleFailure> {
  const wrappers = new Map<string, string>();
  try {
    const targets = [...new Set(entries.map((entry) => modulePath(entry.id, entry.file)))];
    const shaped = await shapes(esbuild, install, targets);
    for (const entry of entries) {
      const shape = shaped.get(modulePath(entry.id, entry.file));
      wrappers.set(`${entry.id}|${entry.subpath}`, await wrapper(install, entry, shape));
    }
    const result = await esbuild.build({
      entryPoints: entries.map((entry) => ({
        in: `${ENTRY}:${entry.id}|${entry.subpath}`,
        out: entryUrl(entry.id, entry.subpath).slice("/@deps/".length, -".js".length),
      })),
      absWorkingDir: "/",
      outdir: "/@deps",
      chunkNames: "chunks/[name]-[hash]",
      bundle: true,
      splitting: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "esnext",
      logLevel: "silent",
      define: { "process.env.NODE_ENV": JSON.stringify(NODE_ENV) },
      plugins: [npmPlugin(install, wrappers, external)],
    });
    const files: Record<string, string> = {};
    for (const output of result.outputFiles ?? []) files[output.path.slice(1)] = output.text;
    return { files };
  } catch (error) {
    const messages = (error as WithMessages).errors;
    if (messages === undefined || messages.length === 0) {
      return { errors: [{ text: error instanceof Error ? error.message : String(error) }] };
    }
    return {
      errors: messages.map((message) => ({
        text: message.text,
        file: message.location?.file,
      })),
    };
  }
}
