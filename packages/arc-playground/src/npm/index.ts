import type { Problem } from "@barqjs/arc-workbench";
import type * as Esbuild from "esbuild-wasm";

import { BUNDLE_FORMAT, prebundle, splitModulePath } from "./bundle.ts";
import { type PackageCache, indexedDbPackageCache, memoryPackageCache } from "./cache.ts";
import {
  type Entry,
  type HostedPackage,
  Install,
  InstallError,
  type InstallWarning,
  nameOfId,
} from "./install.ts";
import { EMPTY_LOCK, type Lock, parseLock } from "./lock.ts";
import { parseManifest } from "./package.ts";
import { DEFAULT_REGISTRY, type Fetch, type Registry, registryClient } from "./registry.ts";
import { type PackageSource, PackageStore } from "./store.ts";

/** A prebundle as the cache keeps it: its modules, and the warnings resolving it gave. */
interface Prebundle {
  files: Readonly<Record<string, string>>;
  warnings: readonly InstallWarning[];
}

export interface NpmOptions {
  /** The registry, or a mirror that speaks its API. @default "https://registry.npmjs.org" */
  registry?: string;
  /**
   * Where packages, registry metadata and prebundles are kept between visits.
   * @default an IndexedDB database where the page has one, else memory
   */
  cache?: PackageCache;
  /** How many requests go to the registry at once. @default 6 */
  concurrency?: number;
  /** The `fetch` the registry is reached with, for a registry behind a proxy or a token. @default globalThis.fetch */
  fetch?: Fetch;
  /**
   * Packages the host provides by name, as their files with `package.json`
   * among them. They are used in place of the registry's, whatever range
   * asks for them.
   */
  packages?: Readonly<Record<string, ReadonlyMap<string, Uint8Array>>>;
}

/** What one build's dependencies came to. */
export interface DependencyBuild {
  /** Prebundled modules by path on the preview origin, without the leading slash. */
  files: Readonly<Record<string, string>>;
  /** The app's bare imports to the URLs they are served from: the page's import map. */
  imports: Readonly<Record<string, string>>;
  /** The lock file's text after this build. */
  lock: string;
  problems: readonly Problem[];
}

/** One build's view of the dependencies: resolves the app's imports, then prebundles them. */
export interface DependencySession {
  /** A bare import in the project's code as the URL it is served from. Throws an `InstallError`. */
  importUrl: (specifier: string) => Promise<string>;
  finish(esbuild: typeof Esbuild): Promise<DependencyBuild>;
}

export interface Dependencies {
  /**
   * A session for a build of the project with this `package.json` and lock
   * file. `implied` ranges packages the preview imports itself, for when
   * `package.json` names none: React Fast Refresh's runtime. `external` maps
   * bare imports the preview serves itself to their URLs, for packages as
   * well as the app: a test runner's `vitest`, which a package of fixtures
   * imports as its peer.
   */
  session(
    packageJson: string | undefined,
    lock: string | undefined,
    implied?: Readonly<Record<string, string>>,
    external?: Readonly<Record<string, string>>,
  ): DependencySession;
  /** A file of a package by its path on the preview origin (`@npm/katex@0.16.0/dist/katex.css`). */
  file(path: string): Promise<Uint8Array | undefined>;
  /**
   * Type declarations (`*.d.ts`, `*.d.mts`, `*.d.cts`, and `package.json`) from
   * every currently installed or hosted package, keyed as `node_modules/<pkg>/<file>`.
   */
  declarations(): Promise<Readonly<Record<string, string>>>;
}

const encoder = new TextEncoder();

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The line of `"name":` in a `package.json`, 1 when it is not there. */
export function lineOf(packageJson: string | undefined, name: string | undefined): number {
  if (packageJson === undefined || name === undefined) return 1;
  const at = packageJson.search(
    new RegExp(`"${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}"\\s*:`),
  );
  return at === -1 ? 1 : packageJson.slice(0, at).split("\n").length;
}

function hostedPackages(
  packages: Readonly<Record<string, ReadonlyMap<string, Uint8Array>>> | undefined,
): Map<string, HostedPackage> {
  const hosted = new Map<string, HostedPackage>();
  for (const [name, files] of Object.entries(packages ?? {})) {
    const text = files.get("package.json");
    const manifest = text === undefined ? {} : parseManifest(new TextDecoder().decode(text));
    const version = manifest.version ?? "0.0.0";
    hosted.set(name, { version, source: { name, version, files } });
  }
  return hosted;
}

/**
 * A project's npm dependencies for the preview: versions resolved from the
 * registry against `package.json` and the lock, tarballs fetched once and
 * cached, and the app's imports prebundled. The prebundle of a set of entries
 * and a lock is cached as well, so reopening a project with its lock asks the
 * network for nothing.
 */
export function npmDependencies(options: NpmOptions = {}): Dependencies {
  const cache =
    options.cache ??
    (typeof indexedDB === "undefined" ? memoryPackageCache() : indexedDbPackageCache());
  const registry: Registry = registryClient({
    registry: options.registry ?? DEFAULT_REGISTRY,
    cache,
    fetch: options.fetch ?? ((url, init) => globalThis.fetch(url, init)),
    concurrency: options.concurrency ?? 6,
  });
  const store = new PackageStore(registry, cache);
  const hosted = hostedPackages(options.packages);
  const bundles = new Map<string, Prebundle>();

  function keyOf(
    entries: readonly Entry[],
    lock: string,
    external: Readonly<Record<string, string>>,
  ): Promise<string> {
    return sha256(
      JSON.stringify({
        format: BUNDLE_FORMAT,
        entries: entries.map((entry) => [entry.id, entry.subpath, entry.file]),
        hosted: [...hosted.values()].map((one) => `${one.source.name}@${one.version}`),
        lock,
        external,
      }),
    );
  }

  /** The lock of the latest session, for files of packages its cached prebundle never unpacked. */
  let latestLock: Lock = EMPTY_LOCK;

  async function bundled(key: string): Promise<Prebundle | undefined> {
    const found = bundles.get(key);
    if (found !== undefined) return found;
    const cached = (await cache.get(`bundle:${key}`).catch(() => undefined)) as
      | Prebundle
      | undefined;
    if (cached !== undefined) bundles.set(key, cached);
    return cached;
  }

  function session(
    packageJson: string | undefined,
    lockText: string | undefined,
    implied?: Readonly<Record<string, string>>,
    external: Readonly<Record<string, string>> = {},
  ): DependencySession {
    latestLock = parseLock(lockText);
    const imports: Record<string, string> = {};

    function problem(
      severity: Problem["severity"],
      message: string,
      dependency: string | undefined,
    ): Problem {
      return {
        severity,
        message,
        location: { uri: "package.json", line: lineOf(packageJson, dependency), column: 1 },
        source: "npm",
      };
    }

    let install: Install;
    try {
      install = new Install(store, registry, hosted, packageJson, lockText, implied);
    } catch (error) {
      const message = `package.json does not parse: ${error instanceof Error ? error.message : String(error)}`;
      return {
        importUrl: () => Promise.reject(new InstallError(message)),
        finish: async () => ({
          files: {},
          imports: {},
          lock: lockText ?? "",
          problems: [problem("error", message, undefined)],
        }),
      };
    }

    function done(files: Readonly<Record<string, string>>, cached?: Prebundle): DependencyBuild {
      const lock = install.lock();
      latestLock = parseLock(lock);
      const warnings = cached?.warnings ?? install.warnings;
      return {
        files,
        imports,
        lock,
        problems: warnings.map((one) => problem("warning", one.message, one.dependency)),
      };
    }

    return {
      async importUrl(specifier) {
        const url = await install.importUrl(specifier);
        imports[specifier] = url;
        return url;
      },
      async finish(esbuild) {
        const entries = [...install.entries.values()].toSorted(
          (a, b) => a.id.localeCompare(b.id) || a.subpath.localeCompare(b.subpath),
        );
        if (entries.length === 0) return done({});
        const hit = await bundled(await keyOf(entries, lockText ?? "", external));
        if (hit !== undefined) return done(hit.files, hit);
        const result = await prebundle(esbuild, install, entries, external);
        if ("errors" in result) {
          const build = done({});
          return {
            ...build,
            problems: [
              ...build.problems,
              ...result.errors.map((error) => {
                const where =
                  error.file === undefined
                    ? undefined
                    : splitModulePath(error.file.slice(error.file.indexOf(":") + 1));
                const dependency =
                  where === undefined
                    ? undefined
                    : (install.dependencyOf(where.id) ?? nameOfId(where.id));
                const prefix = where === undefined ? "" : `${where.id}/${where.file}: `;
                return problem("error", prefix + error.text, dependency);
              }),
            ],
          };
        }
        const prebundled: Prebundle = { files: result.files, warnings: [...install.warnings] };
        const build = done(result.files, prebundled);
        const key = await keyOf(entries, build.lock, external);
        bundles.set(key, prebundled);
        await cache.set(`bundle:${key}`, prebundled).catch(() => {});
        return build;
      },
    };
  }

  const textDecoder = new TextDecoder();

  async function declarations(): Promise<Readonly<Record<string, string>>> {
    const out: Record<string, string> = {};
    const collected = new Map<string, PackageSource>();
    for (const [name, entry] of hosted) {
      collected.set(name, entry.source);
    }
    for (const [id, source] of store.sources) {
      const name = nameOfId(id);
      if (!collected.has(name)) collected.set(name, source);
    }
    for (const [id, locked] of Object.entries(latestLock.packages)) {
      const name = nameOfId(id);
      if (collected.has(name) || locked.resolved === undefined) continue;
      collected.set(name, {
        name,
        version: id.slice(name.length + 1),
        resolved: locked.resolved,
        ...(locked.integrity === undefined ? {} : { integrity: locked.integrity }),
      });
    }
    await Promise.all(
      [...collected.entries()].map(async ([name, source]) => {
        try {
          const files = await store.files(source);
          for (const [filePath, bytes] of files) {
            if (
              filePath === "package.json" ||
              filePath.endsWith("/package.json") ||
              /\.d\.[mc]?ts$/.test(filePath)
            ) {
              out[`node_modules/${name}/${filePath}`] = textDecoder.decode(bytes);
            }
          }
        } catch {
          // Best-effort: skip packages whose tarball could not be read.
        }
      }),
    );
    return out;
  }

  return {
    session,
    async file(path) {
      const { id, file } = splitModulePath(path.slice("@npm".length));
      const locked = latestLock.packages[id];
      const source: PackageSource | undefined =
        store.sources.get(id) ??
        (locked?.resolved === undefined
          ? undefined
          : {
              name: nameOfId(id),
              version: id.slice(nameOfId(id).length + 1),
              resolved: locked.resolved,
              ...(locked.integrity === undefined ? {} : { integrity: locked.integrity }),
            });
      if (source === undefined) return undefined;
      return (await store.files(source)).get(file);
    },
    declarations,
  };
}
