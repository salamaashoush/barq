import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import type { BoundaryEntry, IntrinsicEntry, JsDiagnostic, RendererEntry } from "@barqjs/compiler";

import {
  CssImportResolver,
  DEFAULT_CSS_SOURCE,
  type ModuleResolver,
  type NativeCompiler,
} from "./css.ts";
import { SPLIT_QUERY, type RouteState } from "./router.ts";

export interface BarqCompilerOptions {
  readonly moduleSource?: string;
  readonly target?: "dom" | "universal";
  readonly renderers?: readonly RendererEntry[];
  readonly boundaries?: readonly BoundaryEntry[];
  readonly intrinsics?: readonly IntrinsicEntry[];
  readonly coreSource?: string;
  readonly serverSource?: string;
  readonly startSource?: string;
  readonly clientSource?: string;
  readonly routerSource?: string;
  readonly cssSource?: string;
  readonly strictCss?: boolean;
  readonly compilePackages?: boolean;
  readonly resolveImports?: boolean;
  readonly routes?: readonly string[];
  readonly diagnostics?: boolean;
  readonly checks?: Record<string, "suppress" | "note" | "warning" | "error">;
  readonly defaultCategory?: "suppress" | "note" | "warning" | "error";
  readonly templates?: boolean;
  readonly optimize?: 0 | 1;
  readonly passes?: Record<string, boolean>;
  readonly sourceNames?: boolean;
}

export interface DiscoveredPackages {
  /** Package names that publish Barq source (under `"barq"` export condition) or workspace packages. */
  readonly barqPackages: readonly string[];
  readonly boundaries: readonly BoundaryEntry[];
  readonly intrinsics: readonly IntrinsicEntry[];
}

interface PackageBarqField {
  boundaries?: Omit<BoundaryEntry, "source">[];
  intrinsics?: IntrinsicEntry[];
}

interface PackageJsonShape {
  name?: string;
  exports?: unknown;
  barq?: PackageBarqField;
}

interface ScanAccumulator {
  barqPackages: Set<string>;
  boundaries: BoundaryEntry[];
  intrinsics: IntrinsicEntry[];
}

function hasBarqExportCondition(exportsField: unknown): boolean {
  if (exportsField === null || typeof exportsField !== "object") return false;
  for (const [key, value] of Object.entries(exportsField as Record<string, unknown>)) {
    if (key === "barq") return true;
    if (typeof value === "object" && value !== null && hasBarqExportCondition(value)) return true;
  }
  return false;
}

function scanNodeModulesDir(dir: string, out: ScanAccumulator): void {
  if (!existsSync(dir)) return;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name.startsWith(".")) continue;
    const full = join(dir, name);
    if (name.startsWith("@")) {
      scanNodeModulesDir(full, out);
      continue;
    }
    const pkgPath = join(full, "package.json");
    if (!existsSync(pkgPath)) continue;
    let pkg: PackageJsonShape;
    try {
      pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as PackageJsonShape;
    } catch {
      continue;
    }
    if (pkg.name === undefined) continue;
    if (hasBarqExportCondition(pkg.exports)) {
      out.barqPackages.add(pkg.name);
    }
    if (pkg.barq?.boundaries !== undefined) {
      for (const b of pkg.barq.boundaries) {
        out.boundaries.push({ ...b, source: pkg.name });
      }
    }
    if (pkg.barq?.intrinsics !== undefined) {
      for (const intr of pkg.barq.intrinsics) {
        out.intrinsics.push(intr);
      }
    }
  }
}

export function discoverPackages(root: string): DiscoveredPackages {
  const acc = {
    barqPackages: new Set<string>(),
    boundaries: [] as BoundaryEntry[],
    intrinsics: [] as IntrinsicEntry[],
  };
  let cur = root;
  for (let depth = 0; depth < 5; depth++) {
    scanNodeModulesDir(join(cur, "node_modules"), acc);
    const parent = join(cur, "..");
    if (parent === cur) break;
    cur = parent;
  }
  return {
    barqPackages: [...acc.barqPackages],
    boundaries: acc.boundaries,
    intrinsics: acc.intrinsics,
  };
}

const SCRIPT_MODULE = /\.[cm]?[jt]sx?$/;

const IMPORT_DECL =
  /(?:^|[;\n])\s*import\s+(?!type(?:\s+[{*A-Za-z_$]))(?:(\*\s+as\s+[A-Za-z_$][\w$]*)|(?:([A-Za-z_$][\w$]*)\s*(?:,\s*)?)?(?:\{([^}]*)\})?)\s+from\s+["']([^"']+)["']/g;

function isPackageSource(source: string, pkg: string): boolean {
  return source === pkg || source.startsWith(`${pkg}/`);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function callArgsHaveStyle(code: string, openParenAt: number): boolean {
  let depth = 1;
  let quote: string | null = null;
  for (let i = openParenAt + 1; i < code.length; i++) {
    const ch = code[i];
    if (quote !== null) {
      if (ch === "\\") {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i + 2);
      if (nl === -1) break;
      i = nl;
      continue;
    }
    if (ch === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (ch === "(") {
      depth++;
      continue;
    }
    if (ch === ")") {
      depth--;
      if (depth === 0) return false;
      continue;
    }
    if (depth === 1 && (ch === "{" || ch === "." || ch === "[")) {
      return true;
    }
  }
  return false;
}

function callsThroughImport(code: string, excludedSources: readonly string[]): boolean {
  const imported = new Set<string>();
  const namespaces = new Set<string>();
  for (const match of code.matchAll(IMPORT_DECL)) {
    const [, nsClause, defaultName, namedBlock, source] = match;
    if (source === undefined || source.startsWith("node:")) continue;
    if (excludedSources.some((pkg) => pkg !== "" && isPackageSource(source, pkg))) continue;
    if (nsClause !== undefined) {
      const nsName = nsClause.replace(/^\*\s+as\s+/, "").trim();
      if (/^[A-Za-z_$][\w$]*$/.test(nsName)) namespaces.add(nsName);
      continue;
    }
    if (defaultName !== undefined && /^[A-Za-z_$][\w$]*$/.test(defaultName)) {
      imported.add(defaultName);
    }
    if (namedBlock !== undefined) {
      for (const entry of namedBlock.split(",")) {
        const trimmed = entry.trim();
        if (trimmed === "" || /^type\s+/.test(trimmed)) continue;
        const local = trimmed
          .split(/\s+as\s+/)
          .pop()
          ?.trim();
        if (local !== undefined && /^[A-Za-z_$][\w$]*$/.test(local)) {
          imported.add(local);
        }
      }
    }
  }

  for (const local of imported) {
    const pattern = new RegExp(
      `(?<![\\w$.])${escapeRegExp(local)}(?:\\.(dynamic|props|create))?\\s*\\(`,
      "g",
    );
    for (const hit of code.matchAll(pattern)) {
      const method = hit[1];
      if (method === "dynamic" || method === "props" || method === "create") return true;
      if (callArgsHaveStyle(code, hit.index + hit[0].length - 1)) return true;
    }
  }
  for (const ns of namespaces) {
    const pattern = new RegExp(
      `(?<![\\w$.])${escapeRegExp(ns)}\\.[A-Za-z_$][\\w$]*(?:\\.(dynamic|props|create))?\\s*\\(`,
      "g",
    );
    for (const hit of code.matchAll(pattern)) {
      const method = hit[1];
      if (method === "dynamic" || method === "props" || method === "create") return true;
      if (callArgsHaveStyle(code, hit.index + hit[0].length - 1)) return true;
    }
  }
  return false;
}

export function shouldCompileFile(
  resourcePath: string,
  code: string,
  cssSource: string,
  startSource: string,
  coreSource: string,
  isRouteFile: boolean,
  sourceNames: boolean,
  extraExcludedSources: readonly string[] = [
    "@barqjs/router",
    "@barqjs/web",
    "@barqjs/server",
    "@barqjs/start/client",
  ],
): boolean {
  if (isRouteFile) return true;
  if (resourcePath.endsWith(".tsx") || resourcePath.endsWith(".jsx")) return true;
  if (
    code.includes(cssSource) ||
    code.includes(startSource) ||
    (sourceNames && code.includes(coreSource))
  ) {
    return true;
  }
  if (SCRIPT_MODULE.test(resourcePath)) {
    return callsThroughImport(code, [cssSource, startSource, coreSource, ...extraExcludedSources]);
  }
  return false;
}

export interface CompileFileInput {
  readonly native: NativeCompiler;
  readonly cssResolver: CssImportResolver;
  readonly root: string;
  readonly resourcePath: string;
  readonly resourceQuery: string;
  readonly code: string;
  readonly isServer: boolean;
  readonly isDev: boolean;
  readonly hydratable: boolean;
  readonly hasStart: boolean;
  readonly routeState: RouteState | null;
  readonly compilerOptions: BarqCompilerOptions;
  readonly discovered: DiscoveredPackages;
  readonly resolveModule: ModuleResolver;
  readonly addDependency?: (file: string) => void;
  readonly onServerFns?: (file: string, artifact: string) => void;
  readonly onCssModule?: (file: string, css: string) => string | null;
  readonly onDiagnostics?: (diagnostics: readonly JsDiagnostic[]) => void;
}

export interface CompiledFileOutput {
  readonly code: string;
  readonly map?: string | null;
}

export function hashCssKey(file: string, query: string = ""): string {
  return createHash("sha256").update(`${file}${query}`).digest("hex").slice(0, 12);
}

export async function compileModule(input: CompileFileInput): Promise<CompiledFileOutput | null> {
  const {
    native,
    cssResolver,
    root,
    resourcePath,
    resourceQuery,
    isServer,
    isDev,
    hydratable,
    hasStart,
    routeState,
    compilerOptions,
    discovered,
    resolveModule,
    addDependency,
    onServerFns,
    onCssModule,
    onDiagnostics,
  } = input;

  const cssSource = compilerOptions.cssSource ?? DEFAULT_CSS_SOURCE;
  const startSource = compilerOptions.startSource ?? "@barqjs/start";
  const coreSource = compilerOptions.coreSource ?? "@barqjs/core";
  const isRoute = routeState?.routeFiles.has(resourcePath) === true;
  const isSplitQuery = resourceQuery.includes(SPLIT_QUERY);
  const sourceNames = compilerOptions.sourceNames ?? isDev;

  const excludedSources = [
    compilerOptions.routerSource ?? "@barqjs/router",
    compilerOptions.moduleSource ?? "@barqjs/web",
    compilerOptions.serverSource ?? "@barqjs/server",
    compilerOptions.clientSource ?? "@barqjs/start/client",
  ];

  if (
    !isSplitQuery &&
    !shouldCompileFile(
      resourcePath,
      input.code,
      cssSource,
      startSource,
      coreSource,
      isRoute,
      sourceNames,
      excludedSources,
    )
  ) {
    return null;
  }

  let source = input.code;

  // Route splitting (both reference and `?barq-split` halves)
  if (isRoute && routeState !== null) {
    const specifier = `${resourcePath}?${SPLIT_QUERY}`;
    const split = native.routeSplit(
      source,
      resourcePath,
      specifier,
      !isServer,
      routeState.codeSplitting,
      coreSource,
    );
    source = isSplitQuery ? split.split : split.reference;
  }

  // Strip server-only middleware bodies on client bundles
  if (!isServer && hasStart && source.includes(startSource)) {
    source = native.middlewareSplit(source, resourcePath, startSource);
  }

  const allRoutes = [...(routeState?.patterns ?? []), ...(compilerOptions.routes ?? [])];

  const mergedBoundaries = [...discovered.boundaries, ...(compilerOptions.boundaries ?? [])];
  const mergedIntrinsics = [...discovered.intrinsics, ...(compilerOptions.intrinsics ?? [])];

  const baseOptions: Record<string, unknown> = {
    filename: resourcePath,
    sourcemap: true,
    ssr: isServer,
    hydratable,
    dev: isDev,
    sourceNames,
    env: isServer ? "server" : "client",
    root,
    serverFns: hasStart,
    cssSource,
    startSource,
    coreSource,
    strictCss: compilerOptions.strictCss ?? false,
    diagnostics: compilerOptions.diagnostics ?? isDev,
    ...(compilerOptions.moduleSource === undefined
      ? {}
      : { moduleSource: compilerOptions.moduleSource }),
    ...(compilerOptions.target === undefined ? {} : { target: compilerOptions.target }),
    ...(compilerOptions.serverSource === undefined
      ? {}
      : { serverSource: compilerOptions.serverSource }),
    ...(compilerOptions.clientSource === undefined
      ? {}
      : { clientSource: compilerOptions.clientSource }),
    ...(compilerOptions.routerSource === undefined
      ? {}
      : { routerSource: compilerOptions.routerSource }),
    ...(compilerOptions.checks === undefined
      ? {}
      : { checks: Object.entries(compilerOptions.checks) }),
    ...(compilerOptions.defaultCategory === undefined
      ? {}
      : { defaultCategory: compilerOptions.defaultCategory }),
    ...(compilerOptions.templates === undefined ? {} : { templates: compilerOptions.templates }),
    ...(compilerOptions.optimize === undefined ? {} : { optimize: compilerOptions.optimize }),
    ...(compilerOptions.passes === undefined
      ? {}
      : {
          passes: Object.entries(compilerOptions.passes).map(([k, v]) => [k, v ? "on" : "off"]),
        }),
    ...(compilerOptions.renderers === undefined ? {} : { renderers: compilerOptions.renderers }),
    ...(mergedBoundaries.length === 0 ? {} : { boundaries: mergedBoundaries }),
    ...(mergedIntrinsics.length === 0 ? {} : { intrinsics: mergedIntrinsics }),
    ...(allRoutes.length === 0 ? {} : { routes: allRoutes }),
  };

  const { result, carried } = await cssResolver.transformWithImports(
    source,
    resourcePath,
    baseOptions,
    compilerOptions.resolveImports !== false,
    resolveModule,
    addDependency,
  );

  if (result.diagnostics !== undefined && result.diagnostics.length > 0) {
    onDiagnostics?.(result.diagnostics);
  }

  if (hasStart && isServer && result.serverFns !== undefined && result.serverFns !== "") {
    onServerFns?.(resourcePath, result.serverFns);
  }

  let emitted = result.code;
  const registerCalls: string[] = [];
  function attachSheet(sheetId: string, css: string): void {
    if (css === "") return;
    if (isDev) {
      registerCalls.push(
        `_$registerCss(${JSON.stringify(sheetId)}, ${JSON.stringify(css)}, true);`,
      );
    } else if (!isServer) {
      const cssImportPath = onCssModule?.(sheetId, css);
      if (cssImportPath !== null && cssImportPath !== undefined) {
        emitted = `import ${JSON.stringify(cssImportPath)};\n${emitted}`;
      } else {
        registerCalls.push(
          `_$registerCss(${JSON.stringify(sheetId)}, ${JSON.stringify(css)}, true);`,
        );
      }
    }
  }

  const ownSheetId = `${resourcePath}${resourceQuery}`;
  if (result.css !== undefined && result.css !== "") {
    attachSheet(ownSheetId, result.css);
  }
  for (const [depFile, depCss] of carried) {
    if (depFile !== resourcePath) attachSheet(depFile, depCss);
  }
  if (registerCalls.length > 0) {
    emitted += `\nimport { registerCss as _$registerCss } from ${JSON.stringify(cssSource)};\n${registerCalls.join("\n")}\n`;
  }

  return {
    code: emitted,
    map: result.map ?? null,
  };
}
