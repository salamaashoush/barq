import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";

import type { RouteEntry, RouteTreeResult } from "@barqjs/compiler";
import type { Rspack } from "@rsbuild/core";

import type { NativeCompiler } from "./css.ts";

export const DEFAULT_ROUTES_DIR = "src/routes";
export const DEFAULT_ROUTE_TREE = "src/routeTree.gen.ts";
export const SPLIT_QUERY = "barq-split";

export interface RouteState {
  readonly routesDir: string;
  readonly routeTreeOut: string | false;
  readonly codeSplitting: boolean;
  patterns: string[];
  entries: RouteEntry[];
  routeFiles: Set<string>;
}

export function createRouteState(
  root: string,
  routesDir: string = DEFAULT_ROUTES_DIR,
  routeTreeOut: string | false = DEFAULT_ROUTE_TREE,
  codeSplitting: boolean = true,
): RouteState {
  return {
    routesDir: isAbsolute(routesDir) ? routesDir : join(root, routesDir),
    routeTreeOut,
    codeSplitting,
    patterns: [],
    entries: [],
    routeFiles: new Set(),
  };
}

/**
 * Runs `@barqjs/compiler`'s `routeTree` and writes `src/routeTree.gen.ts` only
 * when its content changed so file watchers do not loop.
 */
export function syncRouteTree(
  native: NativeCompiler,
  root: string,
  state: RouteState,
  writeIds: boolean,
): RouteTreeResult | null {
  if (!existsSync(state.routesDir)) return null;
  const relDir = relative(root, state.routesDir) || ".";
  const outRel = state.routeTreeOut === false ? DEFAULT_ROUTE_TREE : state.routeTreeOut;
  const result = native.routeTree(root, relDir, outRel, writeIds);
  state.patterns = [...result.patterns];
  state.entries = [...result.entries];
  state.routeFiles = new Set(
    result.entries.map((entry) => (isAbsolute(entry.file) ? entry.file : join(root, entry.file))),
  );

  if (state.routeTreeOut !== false) {
    const absOut = isAbsolute(state.routeTreeOut)
      ? state.routeTreeOut
      : join(root, state.routeTreeOut);
    const prev = existsSync(absOut) ? readFileSync(absOut, "utf8") : null;
    if (prev !== result.source) {
      mkdirSync(dirname(absOut), { recursive: true });
      writeFileSync(absOut, result.source, "utf8");
    }
  }
  return result;
}

export interface ClientAssetsSnapshot {
  readonly scripts: string[];
  readonly css: string[];
  readonly atoms?: string;
  readonly preload?: string[];
}

export interface BuiltAssetManifest {
  readonly clientAssets: ClientAssetsSnapshot;
  readonly routeAssets: Record<string, string[]>;
  readonly routeCss: Record<string, string[]>;
  readonly routeEntries: Record<string, string[]>;
  readonly atomsCss?: string;
}

function prefixAsset(base: string, file: string): string {
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const cleanFile = file.startsWith("/") ? file.slice(1) : file;
  return `${normalizedBase}${cleanFile}`;
}

/**
 * Extracts entry scripts, entry stylesheets, and per-route preloads/CSS from
 * Rspack compilation stats for both dev SSR and production builds.
 */
export function extractClientAssetsFromStats(
  stats: Rspack.Stats,
  entries: readonly RouteEntry[],
  root: string,
  assetPrefix: string = "/",
  atomsAssetName?: string,
  nonEmptyCssFiles?: ReadonlySet<string>,
): BuiltAssetManifest {
  const json = stats.toJson({
    all: false,
    ids: true,
    entrypoints: true,
    chunkGroups: true,
    chunkRelations: true,
    chunks: true,
    chunkModules: true,
    nestedModules: true,
    assets: true,
  });

  function isLiveCss(name: string): boolean {
    if (!name.endsWith(".css") || name === atomsAssetName) return false;
    return nonEmptyCssFiles === undefined ? true : nonEmptyCssFiles.has(name);
  }

  const scripts: string[] = [];
  const cssSet = new Set<string>();
  const indexEntry = json.entrypoints?.index;
  for (const asset of indexEntry?.assets ?? []) {
    const name = typeof asset === "string" ? asset : asset.name;
    if (name.endsWith(".js") && !name.includes(".hot-update.")) {
      scripts.push(prefixAsset(assetPrefix, name));
    } else if (isLiveCss(name)) {
      cssSet.add(prefixAsset(assetPrefix, name));
    }
  }

  const chunks = json.chunks ?? [];
  const chunkById = new Map<string | number, (typeof chunks)[number]>();
  for (const chunk of chunks) {
    if (chunk.id !== undefined) chunkById.set(chunk.id, chunk);
  }

  // Build chunkId -> sibling chunk IDs in the same chunk group(s), so shared
  // vendor/reset CSS chunks pulled in by a route or router entry are linked.
  const siblingsByChunk = new Map<string | number, Set<string | number>>();
  const allGroups = [
    ...Object.values(json.entrypoints ?? {}),
    ...Object.values(json.namedChunkGroups ?? {}),
  ];
  for (const group of allGroups) {
    const ids = (group.chunks ?? []).filter((id): id is string | number => id !== undefined);
    for (const id of ids) {
      let set = siblingsByChunk.get(id);
      if (set === undefined) {
        set = new Set();
        siblingsByChunk.set(id, set);
      }
      for (const sibling of ids) set.add(sibling);
    }
  }
  // Also index anonymous chunk groups via each chunk's `parents`/`siblings`.
  for (const chunk of chunks) {
    if (chunk.id === undefined) continue;
    let set = siblingsByChunk.get(chunk.id);
    if (set === undefined) {
      set = new Set([chunk.id]);
      siblingsByChunk.set(chunk.id, set);
    } else {
      set.add(chunk.id);
    }
    for (const sib of chunk.siblings ?? []) set.add(sib);
  }

  const atoms = atomsAssetName === undefined ? undefined : prefixAsset(assetPrefix, atomsAssetName);
  const routeAssets: Record<string, string[]> = {};
  const routeCss: Record<string, string[]> = {};
  const routeEntries: Record<string, string[]> = {};

  function collectForChunks(
    matchedChunkIds: readonly (string | number)[],
    jsFiles: Set<string>,
    cssFiles: Set<string>,
  ): void {
    const visited = new Set<string | number>();
    for (const id of matchedChunkIds) {
      const groupIds = siblingsByChunk.get(id);
      if (groupIds !== undefined) {
        for (const sibId of groupIds) visited.add(sibId);
      } else {
        visited.add(id);
      }
    }
    for (const id of visited) {
      const chunk = chunkById.get(id);
      if (chunk === undefined) continue;
      for (const file of chunk.files ?? []) {
        if (file.endsWith(".js") && !file.includes(".hot-update.")) {
          jsFiles.add(prefixAsset(assetPrefix, file));
        } else if (isLiveCss(file)) {
          cssFiles.add(prefixAsset(assetPrefix, file));
        }
      }
    }
  }

  interface StatsModuleLike {
    readonly nameForCondition?: string;
    readonly name?: string;
    readonly modules?: readonly StatsModuleLike[];
  }

  function normalizePath(file: string): string {
    return file.replace(/\\/g, "/");
  }

  interface RouteTarget {
    readonly abs: string;
    readonly rel: string;
  }

  function routeTargets(file: string): RouteTarget {
    const abs = normalizePath(isAbsolute(file) ? file : join(root, file));
    return { abs, rel: `/${normalizePath(file)}` };
  }

  function moduleMatches(mod: StatsModuleLike, abs: string, relSuffix: string): boolean {
    const raw = mod.nameForCondition ?? mod.name ?? "";
    const clean = normalizePath(raw.split("?")[0] ?? raw);
    if (clean !== "" && ((abs !== "" && clean === abs) || clean.endsWith(relSuffix))) {
      return true;
    }
    if (mod.modules !== undefined) {
      return mod.modules.some((sub) => moduleMatches(sub, abs, relSuffix));
    }
    return false;
  }

  // Collect non-atom CSS from the router entry and `__root` route chunk groups
  // (in production `startClient()` dynamically imports `#barq-router-entry`, so
  // `@layer barq.reset` / `@layer barq.base` / global keyframes live in that
  // chunk group rather than the initial `index` entry chunk).
  const rootEntry = entries.find((entry) => entry.id === "__root__");
  const rootTarget = rootEntry === undefined ? null : routeTargets(rootEntry.file);
  const rootChunkIds: (string | number)[] = [];
  for (const chunk of chunks) {
    if (chunk.id === undefined) continue;
    const isRootChunk = (chunk.modules ?? []).some(
      (mod) =>
        (rootTarget !== null &&
          moduleMatches(mod as StatsModuleLike, rootTarget.abs, rootTarget.rel)) ||
        moduleMatches(mod as StatsModuleLike, "", "/routes/__root.tsx") ||
        moduleMatches(mod as StatsModuleLike, "", "/routes/__root.ts") ||
        moduleMatches(mod as StatsModuleLike, "", "/routes/__root.jsx") ||
        moduleMatches(mod as StatsModuleLike, "", "/routes/__root.js") ||
        moduleMatches(mod as StatsModuleLike, "", "/src/router.ts") ||
        moduleMatches(mod as StatsModuleLike, "", "/src/router.tsx") ||
        moduleMatches(mod as StatsModuleLike, "", "/router-entry.ts"),
    );
    if (isRootChunk) rootChunkIds.push(chunk.id);
  }
  if (rootChunkIds.length > 0) {
    const rootJs = new Set<string>();
    const rootCss = new Set<string>();
    collectForChunks(rootChunkIds, rootJs, rootCss);
    for (const href of rootCss) cssSet.add(href);
  }

  for (const entry of entries) {
    const { abs, rel: relSuffix } = routeTargets(entry.file);
    const matchedIds: (string | number)[] = [];
    for (const chunk of chunks) {
      if (chunk.id === undefined) continue;
      const hasModule = (chunk.modules ?? []).some((mod) =>
        moduleMatches(mod as StatsModuleLike, abs, relSuffix),
      );
      if (hasModule) matchedIds.push(chunk.id);
    }
    const jsFiles = new Set<string>();
    const cssFiles = new Set<string>();
    collectForChunks(matchedIds, jsFiles, cssFiles);
    // Root route's non-atom CSS (e.g. `@layer barq.reset`, `@layer barq.base`,
    // global keyframes) must always be linked in `<head>` for every page.
    if (entry.id === "__root__") {
      for (const href of cssFiles) cssSet.add(href);
    }
    if (jsFiles.size > 0) routeAssets[entry.id] = [...jsFiles];
    if (cssFiles.size > 0) routeCss[entry.id] = [...cssFiles];
    if (jsFiles.size > 0) routeEntries[entry.id] = [...jsFiles];
  }

  return {
    clientAssets: {
      scripts,
      css: [...cssSet],
      ...(atoms === undefined ? {} : { atoms }),
    },
    routeAssets,
    routeCss,
    routeEntries,
    ...(atoms === undefined ? {} : { atomsCss: atoms }),
  };
}
