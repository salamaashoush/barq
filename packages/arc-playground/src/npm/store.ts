import type { PackageCache } from "./cache.ts";
import { type Manifest, type PackageFiles, parseManifest, readText } from "./package.ts";
import type { Registry } from "./registry.ts";
import { unpackTarball } from "./tar.ts";

/** Where one `name@version` comes from. */
export interface PackageSource {
  name: string;
  version: string;
  /** The tarball. */
  resolved?: string;
  integrity?: string;
  shasum?: string;
  /** A package the host provides rather than the registry. */
  files?: PackageFiles;
}

/**
 * What resolving inside a package needs without unpacking it: which paths it
 * has, and the text of each of its `package.json` files.
 */
export interface PackageIndex {
  manifest: Manifest;
  has(path: string): boolean;
  packageJson(path: string): string | undefined;
}

interface StoredIndex {
  paths: string[];
  packageJsons: Record<string, string>;
}

function indexOf(stored: StoredIndex): PackageIndex {
  const paths = new Set(stored.paths);
  const root = stored.packageJsons["package.json"];
  if (root === undefined) throw new Error("The package has no package.json");
  return {
    manifest: parseManifest(root),
    has: (path) => paths.has(path),
    packageJson: (path) => stored.packageJsons[path],
  };
}

function storedIndex(files: PackageFiles): StoredIndex {
  const packageJsons: Record<string, string> = {};
  for (const path of files.keys()) {
    if (path === "package.json" || path.endsWith("/package.json")) {
      packageJsons[path] = readText(files, path) ?? "";
    }
  }
  return { paths: [...files.keys()], packageJsons };
}

function isDeclarationFile(path: string): boolean {
  return path === "package.json" || path.endsWith("/package.json") || /\.d\.[mc]?ts$/.test(path);
}

function filterDeclarations(files: PackageFiles): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const [path, bytes] of files) {
    if (isDeclarationFile(path)) out.set(path, bytes);
  }
  return out;
}

/**
 * Packages by `name@version`: their index, from the cache when it has one, and
 * their files, unpacked from the cached tarball or fetched from the registry.
 * Both are kept for the page's life, since a version never changes.
 */
export class PackageStore {
  readonly #registry: Registry;
  readonly #cache: PackageCache;
  readonly #files = new Map<string, Promise<PackageFiles>>();
  readonly #declarations = new Map<string, Promise<PackageFiles>>();
  readonly #indexes = new Map<string, Promise<PackageIndex>>();
  /** The last source each `name@version` was asked for with, for files requested later by URL. */
  readonly sources = new Map<string, PackageSource>();

  constructor(registry: Registry, cache: PackageCache) {
    this.#registry = registry;
    this.#cache = cache;
  }

  #key(kind: string, source: PackageSource): string {
    return `${kind}:${source.resolved ?? `${source.name}@${source.version}`}`;
  }

  files(source: PackageSource): Promise<PackageFiles> {
    const id = `${source.name}@${source.version}`;
    this.sources.set(id, source);
    let found = this.#files.get(id);
    if (found === undefined) {
      found = this.#load(source);
      this.#files.set(id, found);
      found.catch(() => this.#files.delete(id));
    }
    return found;
  }

  /** Unpacks only `package.json` and `*.d.[mc]?ts` files for IntelliSense without polluting `sources`. */
  declarationFiles(source: PackageSource): Promise<PackageFiles> {
    if (source.files !== undefined) return Promise.resolve(filterDeclarations(source.files));
    const id = `${source.name}@${source.version}`;
    let found = this.#declarations.get(id);
    if (found === undefined) {
      found = this.#loadDeclarations(source);
      this.#declarations.set(id, found);
      found.catch(() => this.#declarations.delete(id));
    }
    return found;
  }

  index(source: PackageSource): Promise<PackageIndex> {
    const id = `${source.name}@${source.version}`;
    this.sources.set(id, source);
    let found = this.#indexes.get(id);
    if (found === undefined) {
      found = this.#loadIndex(source);
      this.#indexes.set(id, found);
      found.catch(() => this.#indexes.delete(id));
    }
    return found;
  }

  async #loadIndex(source: PackageSource): Promise<PackageIndex> {
    if (source.files !== undefined) return indexOf(storedIndex(source.files));
    const key = this.#key("index", source);
    const cached = (await this.#cache.get(key).catch(() => undefined)) as StoredIndex | undefined;
    if (cached !== undefined) return indexOf(cached);
    const stored = storedIndex(await this.files(source));
    await this.#cache.set(key, stored).catch(() => {});
    return indexOf(stored);
  }

  async #loadTarball(source: PackageSource): Promise<Uint8Array> {
    if (source.resolved === undefined) {
      throw new Error(`${source.name}@${source.version} has no tarball to fetch`);
    }
    const key = this.#key("tarball", source);
    let tarball = (await this.#cache.get(key).catch(() => undefined)) as Uint8Array | undefined;
    if (tarball === undefined) {
      tarball = await this.#registry.tarball(source.resolved, source.integrity, source.shasum);
      await this.#cache.set(key, tarball).catch(() => {});
    }
    return tarball;
  }

  async #load(source: PackageSource): Promise<PackageFiles> {
    if (source.files !== undefined) return source.files;
    const files = await unpackTarball(await this.#loadTarball(source));
    if (!files.has("package.json")) {
      throw new Error(`The tarball of ${source.name}@${source.version} has no package.json`);
    }
    return files;
  }

  async #loadDeclarations(source: PackageSource): Promise<PackageFiles> {
    const files = await unpackTarball(await this.#loadTarball(source), { includeTypes: true });
    return filterDeclarations(files);
  }
}
