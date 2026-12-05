import { exports as resolveExports, imports as resolveImports } from "resolve.exports";

import type { PackageIndex } from "./store.ts";

/** The fields of a `package.json` that installing and resolving read. */
export interface Manifest {
  name?: string;
  version?: string;
  type?: string;
  main?: string;
  module?: string;
  browser?: string | Readonly<Record<string, string | false>>;
  exports?: unknown;
  imports?: unknown;
  dependencies?: Readonly<Record<string, string>>;
  devDependencies?: Readonly<Record<string, string>>;
  peerDependencies?: Readonly<Record<string, string>>;
  optionalDependencies?: Readonly<Record<string, string>>;
  peerDependenciesMeta?: Readonly<Record<string, PeerMeta>>;
}

export interface PeerMeta {
  optional?: boolean;
}

/** A package's unpacked files by path inside it, `package.json` among them. */
export type PackageFiles = ReadonlyMap<string, Uint8Array>;

export interface Specifier {
  name: string;
  /** `.` for the package itself, else `./` and the rest: `./client`. */
  subpath: string;
}

/** Node's own modules, which a package written for both Node and browsers may import. */
const BUILTINS = new Set(
  "assert async_hooks buffer child_process cluster console constants crypto dgram diagnostics_channel dns domain events fs http http2 https inspector module net os path perf_hooks process punycode querystring readline repl stream string_decoder sys timers tls trace_events tty url util v8 vm wasi worker_threads zlib".split(
    " ",
  ),
);

export function isBuiltin(specifier: string): boolean {
  if (specifier.startsWith("node:")) return true;
  const slash = specifier.indexOf("/");
  return BUILTINS.has(slash === -1 ? specifier : specifier.slice(0, slash));
}

/** `@scope/name/sub/path` as its package name and subpath; `undefined` for anything not a package name. */
export function parseSpecifier(specifier: string): Specifier | undefined {
  const parts = specifier.split("/");
  const scoped = specifier.startsWith("@");
  const size = scoped ? 2 : 1;
  if (parts.length < size || parts.slice(0, size).some((part) => part === "")) return undefined;
  const name = parts.slice(0, size).join("/");
  if (!/^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/i.test(name)) return undefined;
  const rest = parts.slice(size).join("/");
  return { name, subpath: rest === "" ? "." : `./${rest}` };
}

export function parseManifest(text: string): Manifest {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("package.json is not an object");
  }
  return raw;
}

const decoder = new TextDecoder();

export function readText(files: PackageFiles, path: string): string | undefined {
  const bytes = files.get(path);
  return bytes === undefined ? undefined : decoder.decode(bytes);
}

/** `a/./b/../c` as `a/c`, inside the package: a path that climbs out of it is `undefined`. */
export function normalise(path: string): string | undefined {
  const out: string[] = [];
  for (const part of path.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (out.length === 0) return undefined;
      out.pop();
    } else out.push(part);
  }
  return out.join("/");
}

export function folderOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash === -1 ? "" : path.slice(0, slash);
}

export function joinPath(folder: string, relative: string): string | undefined {
  return normalise(folder === "" ? relative : `${folder}/${relative}`);
}

const EXTENSIONS = [".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx", ".json", ".css"];

/** A `browser` field's object form, with its keys as package paths or bare names. */
function browserMap(manifest: Manifest): ReadonlyMap<string, string | false> {
  const map = new Map<string, string | false>();
  if (typeof manifest.browser !== "object" || manifest.browser === null) return map;
  for (const [key, value] of Object.entries(manifest.browser)) {
    const local = key.startsWith(".") ? normalise(key) : undefined;
    const target = typeof value === "string" && value.startsWith(".") ? normalise(value) : value;
    if (target === undefined) continue;
    map.set(local ?? key, target);
  }
  return map;
}

export interface FileTarget {
  file: string;
}

/** An import a browser build leaves out: a Node module, or one a `browser` field sets to `false`. */
export interface EmptyTarget {
  empty: true;
}

/** An optional peer the project does not install: importing it fails, as Node's resolution would. */
export interface MissingTarget {
  missing: string;
}

export interface SpecifierTarget {
  specifier: string;
}

/** What a resolved import inside a package is: a file of the package, or nothing at all. */
export type PackageTarget = FileTarget | EmptyTarget;

/**
 * A file of the package from a path that may lack its extension or name a
 * folder, as Node and bundlers find one: the path, the path with each
 * extension, a folder's own `package.json` entry, its `index` file. The
 * package's `browser` field then swaps or removes it.
 */
export function findFile(index: PackageIndex, path: string): PackageTarget | undefined {
  const browser = browserMap(index.manifest);
  function swap(found: string): PackageTarget {
    for (const key of [found, ...EXTENSIONS.map((ext) => found.replace(/\.[^./]+$/, "") + ext)]) {
      const target = browser.get(key);
      if (target === false) return { empty: true };
      if (target !== undefined) return findPlain(target) ?? { file: found };
    }
    return { file: found };
  }
  function findPlain(target: string): PackageTarget | undefined {
    if (index.has(target)) return { file: target };
    for (const ext of EXTENSIONS) if (index.has(target + ext)) return { file: target + ext };
    const folder = target === "" ? "" : `${target}/`;
    const nested = index.packageJson(`${folder}package.json`);
    if (nested !== undefined && target !== "") {
      const inner = parseManifest(nested);
      const main =
        (typeof inner.browser === "string" ? inner.browser : undefined) ??
        inner.module ??
        inner.main;
      if (main !== undefined) {
        const entry = joinPath(target, main);
        const found = entry === undefined ? undefined : findPlain(entry);
        if (found !== undefined) return found;
      }
    }
    for (const ext of EXTENSIONS) {
      if (index.has(`${folder}index${ext}`)) return { file: `${folder}index${ext}` };
    }
    return undefined;
  }
  const normal = normalise(path);
  if (normal === undefined) return undefined;
  const found = findPlain(normal);
  return found === undefined || "empty" in found ? found : swap(found.file);
}

/** The conditions a browser preview resolves `exports` with, as Vite's dev server does. */
const CONDITIONS = ["browser", "module", "development"];

/**
 * A package subpath (`.`, `./client`) as one of its files: through `exports`
 * with the `browser`, `module`, `development` and `import` (or `require`)
 * conditions when the package has an `exports` field, else the `browser`
 * field, `module`, `main` and `index`, and the subpath as a path.
 */
export function resolveSubpath(
  index: PackageIndex,
  subpath: string,
  require: boolean,
): PackageTarget | undefined {
  const { manifest } = index;
  if (manifest.exports !== undefined && manifest.exports !== null) {
    let targets: readonly string[] | void;
    try {
      targets = resolveExports(manifest as never, subpath, {
        browser: true,
        require,
        conditions: CONDITIONS,
      });
    } catch {
      return undefined;
    }
    for (const target of targets ?? []) {
      const found = findFile(index, target);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (subpath === ".") {
    const fields = [
      typeof manifest.browser === "string" ? manifest.browser : undefined,
      manifest.module,
      manifest.main,
    ];
    for (const field of fields) {
      if (field === undefined) continue;
      const found = findFile(index, field);
      if (found !== undefined) return found;
    }
    return findFile(index, "index");
  }
  const bare = browserMap(manifest).get(subpath.slice(2));
  if (bare === false) return { empty: true };
  return findFile(index, subpath);
}

/** A `#internal` import through the package's `imports` field: a file of it, or a package specifier. */
export function resolvePackageImport(
  manifest: Manifest,
  specifier: string,
  require: boolean,
): string | undefined {
  try {
    return resolveImports(manifest as never, specifier, {
      browser: true,
      require,
      conditions: CONDITIONS,
    })?.[0];
  } catch {
    return undefined;
  }
}

/**
 * A bare specifier through the importing package's `browser` field: removed
 * (`false`), swapped for a file of the package, or for another specifier.
 */
export function browserSwap(
  manifest: Manifest,
  specifier: string,
): PackageTarget | SpecifierTarget {
  if (typeof manifest.browser !== "object" || manifest.browser === null) return { specifier };
  const target = manifest.browser[specifier];
  if (target === undefined) return { specifier };
  if (target === false) return { empty: true };
  if (target.startsWith(".")) {
    const file = normalise(target);
    return file === undefined ? { specifier } : { file };
  }
  return { specifier: target };
}
