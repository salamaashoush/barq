import maxSatisfying from "semver/ranges/max-satisfying";

import { type Lock, type LockedPackage, formatLock, parseLock } from "./lock.ts";
import {
  type EmptyTarget,
  type Manifest,
  type MissingTarget,
  type PackageTarget,
  browserSwap,
  findFile,
  folderOf,
  isBuiltin,
  joinPath,
  parseManifest,
  parseSpecifier,
  resolvePackageImport,
  resolveSubpath,
} from "./package.ts";
import { type Registry, fills, isSemverRange, pickVersion } from "./registry.ts";
import type { PackageIndex, PackageSource, PackageStore } from "./store.ts";

/** A package the host provides, by name. */
export interface HostedPackage {
  version: string;
  source: PackageSource;
}

/** Something that resolved, but not as its packages asked, under the project dependency it concerns. */
export interface InstallWarning {
  message: string;
  dependency: string;
}

/** A file of package `id`. */
export interface ResolvedFile {
  id: string;
  file: string;
}

/** What an import resolved to inside the dependency graph. */
export type Resolved = ResolvedFile | EmptyTarget | MissingTarget;

/** One package subpath the app imports, prebundled to its own URL. */
export interface Entry {
  id: string;
  subpath: string;
  file: string;
}

/** Why an import has no package to load. */
export class InstallError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InstallError";
  }
}

/** `name@version` back to its name. */
export function nameOfId(id: string): string {
  return id.slice(0, id.lastIndexOf("@"));
}

/** Code a prebundle can take in; anything else is served as a file of its package. */
const BUNDLED = /\.(m?js|cjs|jsx|ts|tsx|json)$/;

export function isBundled(file: string): boolean {
  return BUNDLED.test(file);
}

/** The URL a prebundled entry is served from: `/@deps/react-dom@19.2.0/client/index.js`. */
export function entryUrl(id: string, subpath: string): string {
  return `/@deps/${id}/${subpath === "." ? "" : `${subpath.slice(2)}/`}index.js`;
}

/** The URL a file of a package is served from as it is: `/@npm/katex@0.16.0/dist/katex.css`. */
export function packageFileUrl(id: string, file: string): string {
  return encodeURI(`/@npm/${id}/${file}`);
}

const RANGE_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;

/**
 * One resolution of a project's dependencies, made for one build: the
 * project's imports and each package's own, resolved lazily to versions the
 * way npm lays out a tree, and written back as the lock.
 *
 * A dependency keeps its locked version while that version still fills the
 * range asking for it. Otherwise it takes a version already in the graph that
 * fills the range, so one copy serves every package that accepts it, and only
 * then the registry's pick. A peer dependency is the project's own copy when
 * the project depends on the package, which is what keeps one React under
 * every library that expects one.
 */
export class Install {
  readonly #store: PackageStore;
  readonly #registry: Registry;
  readonly #hosted: ReadonlyMap<string, HostedPackage>;
  readonly #root: Manifest;
  readonly #implied: Readonly<Record<string, string>>;
  readonly #lock: Lock;
  readonly #choices = new Map<string, Promise<string>>();
  readonly #chosen = new Map<string, Set<string>>();
  readonly #sources = new Map<string, PackageSource>();
  readonly #edges = new Map<string, Map<string, string>>();
  readonly #via = new Map<string, string>();
  readonly entries = new Map<string, Entry>();
  /** What resolved, but not as its packages asked. */
  readonly warnings: InstallWarning[] = [];

  constructor(
    store: PackageStore,
    registry: Registry,
    hosted: ReadonlyMap<string, HostedPackage>,
    packageJson: string | undefined,
    lock: string | undefined,
    implied: Readonly<Record<string, string>> = {},
  ) {
    this.#store = store;
    this.#registry = registry;
    this.#hosted = hosted;
    this.#root = packageJson === undefined ? {} : parseManifest(packageJson);
    this.#implied = implied;
    this.#lock = parseLock(lock);
  }

  /**
   * The range the project's `package.json` asks for, from any of its
   * dependency fields; for a package the preview itself imports, the range it
   * implies when `package.json` names none.
   */
  rootRange(name: string): string | undefined {
    for (const field of RANGE_FIELDS) {
      const range = this.#root[field]?.[name];
      if (range !== undefined) return range;
    }
    return this.#implied[name];
  }

  /** The project dependency a package was first reached under. */
  dependencyOf(id: string): string | undefined {
    return this.#via.get(id);
  }

  source(id: string): PackageSource | undefined {
    return this.#sources.get(id);
  }

  index(id: string): Promise<PackageIndex> {
    const source = this.#sources.get(id);
    if (source === undefined) throw new Error(`${id} was never resolved`);
    return this.#store.index(source);
  }

  files(id: string): Promise<ReadonlyMap<string, Uint8Array>> {
    const source = this.#sources.get(id);
    if (source === undefined) throw new Error(`${id} was never resolved`);
    return this.#store.files(source);
  }

  /** The `name@version` that `from` (a `name@version`, or `""` for the project) gets for `name`. */
  version(from: string, name: string): Promise<string> {
    const key = `${from}\n${name}`;
    let found = this.#choices.get(key);
    if (found === undefined) {
      found = this.#choose(from, name);
      this.#choices.set(key, found);
    }
    return found;
  }

  async #choose(from: string, name: string): Promise<string> {
    const via = from === "" ? name : this.#via.get(from);
    const hosted = this.#hosted.get(name);
    if (hosted !== undefined) {
      const id = `${name}@${hosted.version}`;
      this.#record(from, name, id, hosted.source, via);
      return id;
    }
    let range: string;
    if (from === "") {
      const root = this.rootRange(name);
      if (root === undefined) {
        throw new InstallError(`"${name}" is not a dependency in package.json`);
      }
      range = root;
    } else {
      const manifest = (await this.index(from)).manifest;
      if (manifest.name === name) return from;
      const own = manifest.dependencies?.[name] ?? manifest.optionalDependencies?.[name];
      const peer = manifest.peerDependencies?.[name];
      if (own === undefined && this.rootRange(name) !== undefined) {
        // A peer, or a dependency the package relies on without declaring it:
        // the project's own copy, as a flat node_modules gives it.
        const id = await this.version("", name);
        this.#edge(from, name, id);
        const version = id.slice(name.length + 1);
        if (peer !== undefined && !fills(version, peer)) {
          this.warnings.push({
            message: `${from} expects ${name} "${peer}" as a peer, and the project has ${version}`,
            dependency: name,
          });
        }
        return id;
      }
      const wanted = own ?? peer;
      if (wanted === undefined) {
        throw new InstallError(`${from} imports "${name}", which it does not depend on`);
      }
      range = wanted;
    }
    const locked =
      from === "" ? this.#lock.dependencies[name] : this.#lock.packages[from]?.dependencies?.[name];
    const source = await this.#pick(name, range, locked);
    const id = `${name}@${source.version}`;
    this.#record(from, name, id, source, via);
    return id;
  }

  async #pick(name: string, range: string, locked: string | undefined): Promise<PackageSource> {
    if (/^(npm|file|link|workspace|git|git\+[a-z]+|github|https?):/.test(range)) {
      throw new InstallError(
        `"${name}": "${range}" is not a registry version; the preview installs from ${this.#registry.base} only`,
      );
    }
    if (locked !== undefined && fills(locked, range)) {
      const entry: LockedPackage | undefined = this.#lock.packages[`${name}@${locked}`];
      if (entry?.resolved !== undefined) {
        return {
          name,
          version: locked,
          resolved: entry.resolved,
          ...(entry.integrity === undefined ? {} : { integrity: entry.integrity }),
        };
      }
    }
    if (isSemverRange(range)) {
      const present = maxSatisfying([...(this.#chosen.get(name) ?? [])], range);
      const known = present === null ? undefined : this.#sources.get(`${name}@${present}`);
      if (known !== undefined) return known;
    }
    let packument;
    try {
      packument = await this.#registry.packument(name);
    } catch (error) {
      throw new InstallError(error instanceof Error ? error.message : String(error));
    }
    const version = pickVersion(packument, range);
    const picked = version === undefined ? undefined : packument.versions[version];
    if (version === undefined || picked === undefined) {
      throw new InstallError(`No version of ${name} matches "${range}"`);
    }
    return {
      name,
      version,
      resolved: picked.dist.tarball,
      ...(picked.dist.integrity === undefined ? {} : { integrity: picked.dist.integrity }),
      ...(picked.dist.shasum === undefined ? {} : { shasum: picked.dist.shasum }),
    };
  }

  #record(from: string, name: string, id: string, source: PackageSource, via?: string): void {
    if (!this.#sources.has(id)) this.#sources.set(id, source);
    let versions = this.#chosen.get(name);
    if (versions === undefined) {
      versions = new Set();
      this.#chosen.set(name, versions);
    }
    versions.add(source.version);
    if (via !== undefined && !this.#via.has(id)) this.#via.set(id, via);
    this.#edge(from, name, id);
  }

  #edge(from: string, name: string, id: string): void {
    let edges = this.#edges.get(from);
    if (edges === undefined) {
      edges = new Map();
      this.#edges.set(from, edges);
    }
    edges.set(name, id.slice(name.length + 1));
  }

  /**
   * A bare or `#` import from inside `from`, or from the project when `from`
   * is `""`, as a file of the package it lands in. `require` picks the
   * `require` condition of an `exports` map rather than `import`.
   */
  async resolve(from: string, specifier: string, require: boolean): Promise<Resolved> {
    let wanted = specifier;
    if (from !== "") {
      const index = await this.index(from);
      if (wanted.startsWith("#")) {
        const target = resolvePackageImport(index.manifest, wanted, require);
        if (target === undefined) {
          throw new InstallError(`${from} has no "${wanted}" in its imports`);
        }
        if (target.startsWith("./")) return this.#inPackage(from, findFile(index, target), wanted);
        wanted = target;
      }
      const swapped = browserSwap(index.manifest, wanted);
      if ("empty" in swapped) return swapped;
      if ("file" in swapped) return this.#inPackage(from, findFile(index, swapped.file), wanted);
      wanted = swapped.specifier;
    }
    const parsed = parseSpecifier(wanted);
    if (isBuiltin(wanted)) {
      const provided =
        parsed !== undefined &&
        (this.#hosted.has(parsed.name) ||
          (from === "" && this.rootRange(parsed.name) !== undefined));
      if (!provided) {
        if (from === "") {
          throw new InstallError(`"${wanted}" is a Node module, which does not run in a browser`);
        }
        return { empty: true };
      }
    }
    if (parsed === undefined) {
      throw new InstallError(`"${wanted}" is not a package name`);
    }
    if (from !== "" && (await this.#absentOptionalPeer(from, parsed.name))) {
      return { missing: parsed.name };
    }
    const id = await this.version(from, parsed.name);
    const index = await this.index(id);
    const target = resolveSubpath(index, parsed.subpath, require);
    if (target === undefined) {
      throw new InstallError(
        parsed.subpath === "."
          ? `${id} has no entry a browser can import`
          : `${id} does not export "${parsed.subpath}"`,
      );
    }
    return "empty" in target ? target : { id, file: target.file };
  }

  /**
   * Whether `from` names `name` as an optional peer that neither the project
   * nor the host provides: a package that falls back when it is missing
   * (`import("a").catch(() => import("b"))`) gets that failure, rather than
   * the install fetching a package nobody asked for.
   */
  async #absentOptionalPeer(from: string, name: string): Promise<boolean> {
    if (this.#hosted.has(name) || this.rootRange(name) !== undefined) return false;
    const manifest = (await this.index(from)).manifest;
    return (
      manifest.peerDependenciesMeta?.[name]?.optional === true &&
      manifest.dependencies?.[name] === undefined &&
      manifest.optionalDependencies?.[name] === undefined
    );
  }

  /** A relative import inside package `id`'s file `importer`. */
  async resolveRelative(id: string, importer: string, specifier: string): Promise<Resolved> {
    const index = await this.index(id);
    const path = joinPath(folderOf(importer), specifier);
    return this.#inPackage(id, path === undefined ? undefined : findFile(index, path), specifier);
  }

  #inPackage(id: string, target: PackageTarget | undefined, specifier: string): Resolved {
    if (target === undefined) {
      throw new InstallError(`${id} has no file for "${specifier}"`);
    }
    return "empty" in target ? target : { id, file: target.file };
  }

  /**
   * An import in the project's own code: the URL of its prebundled entry, or
   * of the file itself when it is not code (a stylesheet, a font, an image).
   */
  async importUrl(specifier: string): Promise<string> {
    const resolved = await this.resolve("", specifier, false);
    if ("empty" in resolved) {
      throw new InstallError(`"${specifier}" is empty in a browser`);
    }
    if ("missing" in resolved) {
      throw new InstallError(`"${resolved.missing}" is not installed`);
    }
    if (!isBundled(resolved.file)) return packageFileUrl(resolved.id, resolved.file);
    const subpath = parseSpecifier(specifier)?.subpath ?? ".";
    this.entries.set(`${resolved.id}\n${subpath}`, {
      id: resolved.id,
      subpath,
      file: resolved.file,
    });
    return entryUrl(resolved.id, subpath);
  }

  /**
   * The lock after this build: what it resolved, and what the old lock held
   * for dependencies this build did not reach and `package.json` still asks
   * for at a version it fills, so a project's lock does not shrink because
   * one of its imports is commented out for a moment.
   */
  lock(): string {
    const root: Record<string, string> = {};
    for (const [name, version] of Object.entries(this.#lock.dependencies)) {
      const range = this.rootRange(name);
      if (range !== undefined && fills(version, range)) root[name] = version;
    }
    for (const [name, version] of this.#edges.get("") ?? []) root[name] = version;
    const packages: Record<string, LockedPackage> = {};
    const queue = Object.entries(root).map(([name, version]) => `${name}@${version}`);
    while (queue.length > 0) {
      const id = queue.shift() as string;
      if (packages[id] !== undefined) continue;
      const old = this.#lock.packages[id];
      const source = this.#sources.get(id);
      if (source === undefined && old === undefined) continue;
      const dependencies: Record<string, string> = { ...old?.dependencies };
      for (const [name, version] of this.#edges.get(id) ?? []) dependencies[name] = version;
      const resolved = source?.resolved ?? old?.resolved;
      const integrity = source?.integrity ?? old?.integrity;
      packages[id] = {
        ...(resolved === undefined ? {} : { resolved }),
        ...(integrity === undefined ? {} : { integrity }),
        ...(Object.keys(dependencies).length === 0 ? {} : { dependencies }),
      };
      for (const [name, version] of Object.entries(dependencies)) queue.push(`${name}@${version}`);
    }
    return formatLock({ lockfileVersion: 1, dependencies: root, packages });
  }
}
