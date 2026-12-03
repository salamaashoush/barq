import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";

import type { TransformResult } from "@barqjs/compiler";

export const DEFAULT_CSS_SOURCE = "@barqjs/css";

export function cssRegistration(
  id: string,
  css: string,
  cssSource: string = DEFAULT_CSS_SOURCE,
): string {
  return `\nimport { registerCss as _$registerCss } from ${JSON.stringify(cssSource)};\n_$registerCss(${JSON.stringify(id)}, ${JSON.stringify(css)});\n`;
}

export interface NativeCompiler {
  transform(code: string, options?: Record<string, unknown>): TransformResult;
  routeTree(
    root: string,
    dir: string,
    outFile?: string | null,
    writeIds?: boolean | null,
  ): import("@barqjs/compiler").RouteTreeResult;
  routeSplit(
    source: string,
    filename: string,
    specifier: string,
    forClient?: boolean | null,
    splitComponents?: boolean | null,
    coreSource?: string | null,
  ): import("@barqjs/compiler").RouteSplitResult;
  middlewareSplit(source: string, filename: string, startSource?: string | null): string;
  gatherAtoms(sheets: string[]): import("@barqjs/compiler").GatheredAtoms;
  layerOrder(sheets: string[]): string[];
  orderCss(css: string, layers?: string[] | null): string;
}

interface FoldedModule {
  /** Raw `cssExports` rows (including `from` re-export pointers). */
  readonly rows: readonly (readonly string[])[];
  readonly css: string;
  readonly carried: ReadonlyMap<string, string>;
  readonly stamps: ReadonlyMap<string, number>;
}

const NOTHING_FOLDED: FoldedModule = {
  rows: [],
  css: "",
  carried: new Map(),
  stamps: new Map(),
};

const SOURCE_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

function resolveRelativeFile(importer: string, specifier: string): string | null {
  if (!specifier.startsWith(".") && !specifier.startsWith("/")) return null;
  const base = specifier.startsWith("/") ? specifier : resolve(dirname(importer), specifier);
  if (existsSync(base) && statSync(base).isFile()) return base;
  if (extname(base) === "") {
    for (const ext of SOURCE_EXTENSIONS) {
      const candidate = base + ext;
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    }
    for (const ext of SOURCE_EXTENSIONS) {
      const candidate = join(base, `index${ext}`);
      if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    }
  }
  return null;
}

function stripQuery(id: string): string {
  const q = id.indexOf("?");
  return q === -1 ? id : id.slice(0, q);
}

function stampsUnchanged(stamps: ReadonlyMap<string, number>, root: [string, number]): boolean {
  for (const [file, at] of stamps) {
    if (file === root[0]) {
      if (at !== root[1]) return false;
      continue;
    }
    try {
      if (statSync(file).mtimeMs !== at) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export type ModuleResolver = (contextDir: string, specifier: string) => Promise<string | null>;

export interface FoldedTransform {
  readonly result: TransformResult;
  readonly carried: ReadonlyMap<string, string>;
}

/**
 * Multi-round recursive cross-file CSS resolver (`cssWanted` -> `cssImports`)
 * with mtime-stamp caching, in-flight deduplication, and barrel-aware carried
 * stylesheet tracking — matching `@barqjs/vite`'s folding semantics.
 */
export class CssImportResolver {
  private readonly cache = new Map<string, FoldedModule>();
  private readonly inFlight = new Map<string, Promise<FoldedModule>>();
  private readonly waiters = new Map<string, Set<string>>();
  private readonly resolvedSpecifiers = new Map<string, string | null>();
  private readonly pendingSpecifiers = new Map<string, Promise<string | null>>();
  private readonly native: NativeCompiler;
  private readonly cssSource: string;

  constructor(native: NativeCompiler, cssSource: string = DEFAULT_CSS_SOURCE) {
    this.native = native;
    this.cssSource = cssSource;
  }

  async transformWithImports(
    source: string,
    file: string,
    baseOptions: Record<string, unknown>,
    resolveImports: boolean,
    resolveModule: ModuleResolver,
    addDependency?: (file: string) => void,
  ): Promise<FoldedTransform> {
    const carried = new Map<string, string>();
    const result = await this.compileWithImports(
      source,
      file,
      baseOptions,
      resolveImports,
      6,
      new Set([file]),
      new Set(),
      carried,
      resolveModule,
      addDependency,
    );
    return { result, carried };
  }

  private async resolveSpecifier(
    importer: string,
    specifier: string,
    resolveModule: ModuleResolver,
  ): Promise<string | null> {
    const rel = resolveRelativeFile(importer, specifier);
    if (rel !== null) return rel;
    if (specifier.startsWith("node:")) return null;
    const key = `${dirname(importer)}\0${specifier}`;
    if (this.resolvedSpecifiers.has(key)) {
      const cached = this.resolvedSpecifiers.get(key) ?? null;
      if (cached === null || existsSync(cached)) return cached;
      this.resolvedSpecifiers.delete(key);
    }
    const inflight = this.pendingSpecifiers.get(key);
    if (inflight !== undefined) return inflight;
    const lookup = (async (): Promise<string | null> => {
      const resolved = await resolveModule(dirname(importer), specifier);
      const clean = resolved === null ? null : stripQuery(resolved);
      const finalPath = clean !== null && existsSync(clean) ? clean : null;
      if (finalPath !== null) this.resolvedSpecifiers.set(key, finalPath);
      return finalPath;
    })();
    this.pendingSpecifiers.set(key, lookup);
    try {
      return await lookup;
    } finally {
      if (this.pendingSpecifiers.get(key) === lookup) this.pendingSpecifiers.delete(key);
    }
  }

  private wouldDeadlock(target: string, activeFlights: ReadonlySet<string>): boolean {
    if (activeFlights.size === 0) return false;
    if (activeFlights.has(target)) return true;
    const visited = new Set<string>([target]);
    const queue = [target];
    while (queue.length > 0) {
      const next = queue.pop();
      if (next === undefined) continue;
      const deps = this.waiters.get(next);
      if (deps === undefined) continue;
      for (const dep of deps) {
        if (activeFlights.has(dep)) return true;
        if (!visited.has(dep)) {
          visited.add(dep);
          queue.push(dep);
        }
      }
    }
    return false;
  }

  private async awaitInFlight(
    flightKey: string,
    pending: Promise<FoldedModule>,
    activeFlights: ReadonlySet<string>,
  ): Promise<FoldedModule> {
    if (this.wouldDeadlock(flightKey, activeFlights)) return NOTHING_FOLDED;
    const added: string[] = [];
    for (const owner of activeFlights) {
      let deps = this.waiters.get(owner);
      if (deps === undefined) {
        deps = new Set();
        this.waiters.set(owner, deps);
      }
      if (!deps.has(flightKey)) {
        deps.add(flightKey);
        added.push(owner);
      }
    }
    try {
      return await pending;
    } finally {
      for (const owner of added) {
        const deps = this.waiters.get(owner);
        if (deps !== undefined) {
          deps.delete(flightKey);
          if (deps.size === 0) this.waiters.delete(owner);
        }
      }
    }
  }

  private async exportsOf(
    dependency: string,
    dev: boolean,
    depth: number,
    seen: Set<string>,
    activeFlights: Set<string>,
    resolveModule: ModuleResolver,
    addDependency: ((file: string) => void) | undefined,
  ): Promise<FoldedModule> {
    if (depth <= 0 || seen.has(dependency)) return NOTHING_FOLDED;
    seen.add(dependency);

    let modified: number;
    try {
      modified = statSync(dependency).mtimeMs;
    } catch {
      return NOTHING_FOLDED;
    }

    const cacheKey = `${dependency}\0${dev ? "1" : "0"}`;
    const hit = this.cache.get(cacheKey);
    if (hit !== undefined && stampsUnchanged(hit.stamps, [dependency, modified])) {
      return hit;
    }

    const flightKey = `${cacheKey}\0${modified}`;
    const pending = this.inFlight.get(flightKey);
    if (pending !== undefined) return this.awaitInFlight(flightKey, pending, activeFlights);

    const nextActive = new Set(activeFlights);
    nextActive.add(flightKey);

    const work = (async (): Promise<FoldedModule> => {
      let source: string;
      try {
        source = readFileSync(dependency, "utf8");
      } catch {
        return NOTHING_FOLDED;
      }

      let folded = NOTHING_FOLDED;
      try {
        const carried = new Map<string, string>();
        const stamps = new Map<string, number>([[dependency, modified]]);
        const out = await this.compileWithImports(
          source,
          dependency,
          {
            filename: dependency,
            cssSource: this.cssSource,
            cssExports: true,
            sourcemap: false,
            dev,
          },
          true,
          depth - 1,
          seen,
          nextActive,
          carried,
          resolveModule,
          addDependency,
          stamps,
        );
        folded = {
          rows: out.cssExports,
          css: out.css ?? "",
          carried,
          stamps,
        };
      } catch {
        folded = NOTHING_FOLDED;
      }
      this.cache.set(cacheKey, folded);
      return folded;
    })();

    this.inFlight.set(flightKey, work);
    try {
      return await work;
    } finally {
      if (this.inFlight.get(flightKey) === work) this.inFlight.delete(flightKey);
    }
  }

  private async carry(
    dependency: string,
    name: string,
    dev: boolean,
    depth: number,
    seen: Set<string>,
    activeFlights: Set<string>,
    into: Map<string, string>,
    resolveModule: ModuleResolver,
    addDependency: ((file: string) => void) | undefined,
    preloaded?: FoldedModule,
  ): Promise<void> {
    const folded =
      preloaded ??
      (await this.exportsOf(
        dependency,
        dev,
        depth,
        new Set(seen),
        activeFlights,
        resolveModule,
        addDependency,
      ));
    const names =
      name === "*"
        ? [...new Set(folded.rows.map((row) => row[0] ?? ""))].filter((one) => one !== "default")
        : [name];

    let own = false;
    for (const one of names) {
      const from = folded.rows.find((row) => row[0] === one && row[1] === "from");
      const origin =
        from === undefined || depth <= 1
          ? null
          : await this.resolveSpecifier(dependency, from[3] ?? "", resolveModule);
      if (from === undefined || origin === null) {
        own = true;
        continue;
      }
      await this.carry(
        origin,
        from[2] ?? "",
        dev,
        depth - 1,
        seen,
        activeFlights,
        into,
        resolveModule,
        addDependency,
      );
    }
    if (!own) return;
    if (folded.css !== "") into.set(dependency, folded.css);
    for (const [depFile, sheet] of folded.carried) into.set(depFile, sheet);
  }

  private async compileWithImports(
    source: string,
    file: string,
    baseOptions: Record<string, unknown>,
    resolveImports: boolean,
    depth: number,
    seen: Set<string>,
    activeFlights: Set<string>,
    carried: Map<string, string>,
    resolveModule: ModuleResolver,
    addDependency: ((file: string) => void) | undefined,
    stamps?: Map<string, number>,
  ): Promise<TransformResult> {
    let out = this.native.transform(source, baseOptions);
    if (!resolveImports || depth <= 0) return out;
    const dev = baseOptions.dev === true;

    const cssImports: string[][] = [];
    const asked = new Set<string>();

    for (let round = 0; round < 4; round++) {
      const wanted = out.cssWanted.filter((entry) => !asked.has(`${entry[0]}\0${entry[1]}`));
      if (wanted.length === 0) break;

      const resolvedWanted = await Promise.all(
        wanted.map(async ([specifier, name]) => {
          const spec = specifier ?? "";
          const exportName = name ?? "";
          asked.add(`${spec}\0${exportName}`);
          const dependency = await this.resolveSpecifier(file, spec, resolveModule);
          if (dependency === null) return null;
          addDependency?.(dependency);
          const folded = await this.exportsOf(
            dependency,
            dev,
            depth,
            new Set(seen),
            activeFlights,
            resolveModule,
            addDependency,
          );
          return { specifier: spec, name: exportName, dependency, folded };
        }),
      );

      let learned = false;
      for (const item of resolvedWanted) {
        if (item === null) continue;
        const { specifier, name, dependency, folded } = item;
        for (const [one, at] of folded.stamps) stamps?.set(one, at);
        let answered = false;
        for (const row of folded.rows) {
          if (row[1] === "from" || (name !== "*" && row[0] !== name)) continue;
          cssImports.push([specifier, ...row]);
          answered = true;
        }
        if (!answered) continue;
        learned = true;
        await this.carry(
          dependency,
          name,
          dev,
          depth,
          seen,
          activeFlights,
          carried,
          resolveModule,
          addDependency,
          folded,
        );
      }

      if (!learned) break;
      out = this.native.transform(source, { ...baseOptions, cssImports });
    }

    return out;
  }
}
