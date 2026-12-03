import { createHash } from "node:crypto";
import { existsSync, watch, type FSWatcher } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, resolve } from "node:path";

import type { BoundaryEntry, IntrinsicEntry, JsDiagnostic, RendererEntry } from "@barqjs/compiler";
import type { RsbuildConfig, RsbuildPlugin } from "@rsbuild/core";
import { NodeRequest, sendNodeResponse } from "srvx/node";

import {
  type BarqCompilerOptions,
  type DiscoveredPackages,
  compileModule,
  discoverPackages,
  hashCssKey,
} from "./compiler.ts";
import { CssImportResolver, DEFAULT_CSS_SOURCE, type NativeCompiler } from "./css.ts";
import {
  CLIENT_ASSETS_FILE,
  CLIENT_ASSETS_SPEC,
  CLIENT_ENTRY_SPEC,
  MANIFEST_SPEC,
  ROUTER_ENTRY_SPEC,
  ROUTE_ASSETS_SPEC,
  SERVE_ENTRY_SPEC,
  SERVER_ENTRY_SPEC,
  START_ENTRY_SPEC,
  VIRTUAL_DIR,
  type ServerEntryOptions,
  type ServerFnRecord,
  clientAssetsDevModule,
  clientAssetsProdModule,
  defaultClientEntry,
  defaultRouterEntry,
  defaultServeEntry,
  defaultServerEntry,
  defaultStartEntry,
  probeUserFile,
  routeAssetsDevModule,
  routeAssetsProdModule,
  serverFnManifestModule,
  virtualPath,
} from "./entries.ts";
import {
  DEFAULT_ROUTES_DIR,
  DEFAULT_ROUTE_TREE,
  type ClientAssetsSnapshot,
  type RouteState,
  createRouteState,
  extractClientAssetsFromStats,
  syncRouteTree,
} from "./router.ts";

export type { BarqCompilerOptions, BoundaryEntry, IntrinsicEntry, RendererEntry };

export interface RouterOptions {
  /** Where route files live, relative to the project root. `src/routes` when omitted. */
  readonly routesDir?: string;
  /** Where the generated route tree is written. `false` writes none. */
  readonly routeTree?: string | false;
  /** Split each route's components into its own chunk. @default true */
  readonly codeSplitting?: boolean;
}

export interface StartOptions {
  /** Server runtime options for `dist/server/serve.js`. */
  readonly server?: ServerEntryOptions;
  /** SPA shell filename when rendering an SPA shell rather than SSR pages. */
  readonly spa?: boolean | string;
}

export interface RefreshOptions {
  readonly disabled?: boolean;
}

export interface BarqRsbuildOptions {
  /**
   * Enable server-side rendering: configures both `web` and `node` Rsbuild
   * environments and compiles hydratable markup on both halves.
   * @default false
   */
  readonly ssr?: boolean;
  /**
   * Full-stack server half: server functions, SSR dev middleware, and runnable
   * `dist/server/serve.js` output. `true` is `{}`.
   */
  readonly start?: boolean | StartOptions;
  /**
   * File-based routing (`src/routes` -> `src/routeTree.gen.ts`) with route code
   * splitting and `BARQ013` link verification. Auto-enabled when `src/routes`
   * exists unless set to `false`.
   */
  readonly router?: boolean | RouterOptions;
  /**
   * Resolve `"development"` export conditions and emit dev-only diagnostics
   * during `rsbuild dev`.
   * @default true
   */
  readonly dev?: boolean;
  /** Replacing edited components in place during `rsbuild dev`. */
  readonly refresh?: RefreshOptions;
  /**
   * Export conditions prepended to BOTH `web` and `node` environments (e.g.
   * `["bun"]` in a monorepo).
   */
  readonly conditions?: readonly string[];
  /** Options forwarded to `@barqjs/compiler`. */
  readonly compiler?: BarqCompilerOptions;
}

export const BARQ_CONDITION = "barq";

interface ServerFnArtifactExport {
  readonly id: string;
  readonly name: string;
  readonly serverFn?: boolean;
}

interface ServerFnArtifact {
  readonly exports?: readonly ServerFnArtifactExport[];
}

interface StartHandler {
  readonly fetch?: (request: Request) => Promise<Response> | Response;
  readonly around?: (
    request: Request,
    next: (request: Request) => Promise<Response> | Response,
  ) => Promise<Response> | Response;
}

interface StartHandlerModule {
  readonly default?: StartHandler;
}

interface ExternalRequestData {
  readonly request?: string;
}

interface VirtualModuleWriter {
  writeModule(filePath: string, content: string): void;
}

declare global {
  var __BARQ_RSBUILD_CLIENT_ASSETS__: ClientAssetsSnapshot | undefined;
}

function loadNativeCompiler(): NativeCompiler {
  const require = createRequire(import.meta.url);
  return require("@barqjs/compiler") as NativeCompiler;
}

function parseServerFnRecords(map: Map<string, string>): ServerFnRecord[] {
  const out: ServerFnRecord[] = [];
  for (const [file, raw] of map) {
    try {
      const parsed = JSON.parse(raw) as ServerFnArtifact;
      const fns = (parsed.exports ?? [])
        .filter((e) => e.serverFn === true)
        .map((e) => ({ id: e.id, name: e.name }));
      if (fns.length > 0) out.push({ file, exports: fns });
    } catch {
      // ignore malformed artifact
    }
  }
  return out;
}

function formatDiagnostic(d: JsDiagnostic): string {
  const code = d.code === undefined ? "" : `${d.code} `;
  const loc = `${d.file}:${d.line}:${d.column}`;
  const docs = d.docs === undefined ? "" : `\n  docs: ${d.docs}`;
  return `[barq] ${code}${d.severity}: ${d.message}\n  at ${loc}${docs}`;
}

function isNodeBuiltin(request: string): boolean {
  return request.startsWith("node:") || NODE_BUILTINS.has(request);
}

const NODE_BUILTINS = new Set([
  "assert",
  "async_hooks",
  "buffer",
  "child_process",
  "cluster",
  "console",
  "constants",
  "crypto",
  "dgram",
  "diagnostics_channel",
  "dns",
  "domain",
  "events",
  "fs",
  "fs/promises",
  "http",
  "http2",
  "https",
  "inspector",
  "module",
  "net",
  "os",
  "path",
  "path/posix",
  "path/win32",
  "perf_hooks",
  "process",
  "punycode",
  "querystring",
  "readline",
  "repl",
  "stream",
  "stream/consumers",
  "stream/promises",
  "stream/web",
  "string_decoder",
  "sys",
  "timers",
  "timers/promises",
  "tls",
  "trace_events",
  "tty",
  "url",
  "util",
  "v8",
  "vm",
  "wasi",
  "worker_threads",
  "zlib",
]);

/**
 * First-class Rsbuild plugin for Barq.
 *
 * Compiles `.tsx`/`.jsx` and `@barqjs/css` via Barq's native Rust compiler,
 * sets up file-based routing with code splitting, enforces `server-only` and
 * `client-only` boundaries, and wires full-stack dual-environment SSR (`web` +
 * `node`) with dev middleware and production builds on Rspack.
 */
export function pluginBarq(options: BarqRsbuildOptions = {}): RsbuildPlugin {
  return {
    name: "barq:rsbuild",

    setup(api) {
      const native = loadNativeCompiler();
      const compilerOptions = options.compiler ?? {};
      const cssSource = compilerOptions.cssSource ?? DEFAULT_CSS_SOURCE;
      const cssResolver = new CssImportResolver(native, cssSource);

      const startOpts: StartOptions | undefined =
        options.start === true ? {} : options.start === false ? undefined : options.start;
      const hasStart = startOpts !== undefined;
      const spaOpt = startOpts?.spa;
      const spaFile = spaOpt === true ? "index.html" : typeof spaOpt === "string" ? spaOpt : null;
      const useSsr = options.ssr === true || spaFile !== null;
      const hasServerEnv = useSsr || hasStart;
      const hmrEnabled = options.refresh?.disabled !== true;
      const devFlag = options.dev ?? true;

      let root = api.context.rootPath;
      let isDev = api.context.action === "dev";
      let routeState: RouteState | null = null;
      let discovered: DiscoveredPackages = { barqPackages: [], boundaries: [], intrinsics: [] };
      const serverFnArtifacts = new Map<string, string>();
      const rawCssModules = new Map<string, string>();
      let webVmp: VirtualModuleWriter | null = null;
      let nodeVmp: VirtualModuleWriter | null = null;
      let routesWatcher: FSWatcher | null = null;

      function initProjectState(projectRoot: string, devMode: boolean): void {
        root = projectRoot;
        isDev = devMode;
        discovered = discoverPackages(root);

        const routerOpt = options.router;
        if (routerOpt !== false) {
          const opts = typeof routerOpt === "object" ? routerOpt : {};
          const routesDir = opts.routesDir ?? DEFAULT_ROUTES_DIR;
          const absRoutesDir = isAbsolute(routesDir) ? routesDir : join(root, routesDir);
          if (existsSync(absRoutesDir)) {
            routeState = createRouteState(
              root,
              routesDir,
              opts.routeTree ?? DEFAULT_ROUTE_TREE,
              opts.codeSplitting ?? true,
            );
            syncRouteTree(native, root, routeState, isDev);
          } else if (routerOpt === true) {
            throw new Error(
              `[barq] router: true was set, but no routes directory exists at ${absRoutesDir}`,
            );
          }
        }
      }

      function virtualEntries(): Record<string, string> {
        const routeTreeRel =
          routeState === null || routeState.routeTreeOut === false
            ? DEFAULT_ROUTE_TREE
            : routeState.routeTreeOut;
        const routeTreeAbs = isAbsolute(routeTreeRel) ? routeTreeRel : join(root, routeTreeRel);
        const pages = useSsr && spaFile === null;
        return {
          [virtualPath(root, "entry-client.ts")]: defaultClientEntry(),
          [virtualPath(root, "entry-server.ts")]: defaultServerEntry(pages),
          [virtualPath(root, "entry-serve.ts")]: defaultServeEntry(
            startOpts?.server,
            spaFile,
            root,
          ),
          [virtualPath(root, "router-entry.ts")]: defaultRouterEntry(routeTreeAbs),
          [virtualPath(root, "start-entry.ts")]: defaultStartEntry(),
          [virtualPath(root, "server-fns.ts")]: serverFnManifestModule(
            parseServerFnRecords(serverFnArtifacts),
          ),
          [virtualPath(root, "client-assets.ts")]: isDev
            ? clientAssetsDevModule()
            : clientAssetsProdModule(),
          [virtualPath(root, "route-assets.ts")]: isDev
            ? routeAssetsDevModule()
            : routeAssetsProdModule(),
          [virtualPath(root, "boundary-marker.ts")]: "export {};\n",
        };
      }

      api.modifyRsbuildConfig((config, { mergeRsbuildConfig }) => {
        const projectRoot = config.root ? resolve(config.root) : api.context.rootPath;
        const devMode = api.context.action === "dev";
        initProjectState(projectRoot, devMode);

        const hasIndexHtml = existsSync(join(root, "index.html"));
        const userClientEntry = probeUserFile(root, "src/entry-client");
        const userServerEntry = probeUserFile(root, "src/entry-server");
        const clientEntry = userClientEntry ?? virtualPath(root, "entry-client.ts");
        const serverEntry = userServerEntry ?? virtualPath(root, "entry-server.ts");
        const serveEntry = virtualPath(root, "entry-serve.ts");

        // Include Barq source packages so Rspack's SWC strips TS types on them.
        const includePatterns: (RegExp | string)[] = [
          /[/\\]@barqjs[/\\]/,
          ...discovered.barqPackages.map(
            (name) => new RegExp(`[/\\\\]${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[/\\\\]`),
          ),
        ];

        const basePatch: RsbuildConfig = {
          ...(hmrEnabled ? {} : { dev: { hmr: false } }),
          source: {
            include: includePatterns,
          },
          resolve: {
            extensions: [".tsx", ".ts", ".jsx", ".js", ".mjs", ".json"],
          },
        };

        if (!hasServerEnv) {
          return mergeRsbuildConfig(basePatch, config);
        }

        const webEnv: NonNullable<RsbuildConfig["environments"]>[string] = {
          source: {
            entry: {
              index: clientEntry,
            },
          },
          output: {
            target: "web",
            ...(hasStart ? { distPath: { root: "dist/client" } } : {}),
          },
          ...(useSsr && !hasIndexHtml ? { tools: { htmlPlugin: false } } : {}),
        };

        const nodeEnv: NonNullable<RsbuildConfig["environments"]>[string] = {
          source: {
            entry: devMode ? { server: serverEntry } : { server: serverEntry, serve: serveEntry },
          },
          dev: {
            // Keep the server graph eagerly compiled in dev so route chunks
            // share a single `@barqjs/css` registry without mid-session
            // lazy-compilation re-hashes dropping previously registered CSS.
            lazyCompilation: false,
          },
          output: {
            target: "node",
            // Dev `loadBundle` runs in Node's vm runner (CJS by default, no
            // `--experimental-vm-modules` flag needed); prod emits clean ESM.
            module: !devMode,
            autoExternal: false,
            distPath: { root: "dist/server" },
            filename: { js: "[name].js" },
            minify: false,
          },
          tools: {
            htmlPlugin: false,
          },
        };

        const envPatch: RsbuildConfig = {
          ...basePatch,
          environments: {
            web: webEnv,
            node: nodeEnv,
          },
        };

        return mergeRsbuildConfig(envPatch, config);
      });

      api.modifyRspackConfig((config, { environment, rspack }) => {
        const isServer = environment.config.output.target === "node";
        const useDevCondition = isDev && devFlag;

        // Export conditions: `barq` first (for source packages), user conditions,
        // `development` in dev, then Rspack defaults (`"..."`).
        const conditions: string[] = [];
        if (compilerOptions.compilePackages !== false) conditions.push(BARQ_CONDITION);
        if (options.conditions !== undefined) conditions.push(...options.conditions);
        if (useDevCondition) conditions.push("development");
        conditions.push("...");

        config.resolve ??= {};
        config.resolve.conditionNames = conditions;

        // Dedupe core Barq runtime packages so only one reactive graph loads.
        const existingAlias =
          config.resolve.alias !== undefined &&
          typeof config.resolve.alias === "object" &&
          !Array.isArray(config.resolve.alias)
            ? config.resolve.alias
            : {};

        const alias: Record<string, string | false | (string | false)[]> = { ...existingAlias };

        // Virtual module aliases
        const userRouter = probeUserFile(root, "src/router");
        const userStart = probeUserFile(root, "src/start");
        const userClient = probeUserFile(root, "src/entry-client");
        const userServer = probeUserFile(root, "src/entry-server");

        alias[ROUTER_ENTRY_SPEC] = userRouter ?? virtualPath(root, "router-entry.ts");
        alias[START_ENTRY_SPEC] = userStart ?? virtualPath(root, "start-entry.ts");
        alias[CLIENT_ENTRY_SPEC] = userClient ?? virtualPath(root, "entry-client.ts");
        alias[SERVER_ENTRY_SPEC] = userServer ?? virtualPath(root, "entry-server.ts");
        alias[SERVE_ENTRY_SPEC] = virtualPath(root, "entry-serve.ts");
        alias[MANIFEST_SPEC] = virtualPath(root, "server-fns.ts");
        alias[CLIENT_ASSETS_SPEC] = virtualPath(root, "client-assets.ts");
        alias[ROUTE_ASSETS_SPEC] = virtualPath(root, "route-assets.ts");
        alias["server-only"] = isServer ? virtualPath(root, "boundary-marker.ts") : false;
        alias["client-only"] = !isServer ? virtualPath(root, "boundary-marker.ts") : false;

        config.resolve.alias = alias;

        // Attach VirtualModulesPlugin per environment
        const vmp = new rspack.experiments.VirtualModulesPlugin(virtualEntries());
        if (isServer) {
          nodeVmp = vmp;
        } else {
          webVmp = vmp;
        }
        config.plugins ??= [];
        config.plugins.push(vmp);

        // Support Vite-compatible `?raw` imports for any file extension (e.g. `.excalidraw?raw`, `.tsx?raw`).
        config.module ??= {};
        config.module.rules ??= [];
        config.module.rules.unshift({
          resourceQuery: /[?&]raw(?:&|$)/,
          type: "asset/source",
        });

        // On node SSR bundles, externalize Node builtins (and keep Barq source
        // packages bundled so their `.tsx`/CSS compiles cleanly for SSR).
        if (isServer) {
          const prevExternals = config.externals;
          function externalFn(
            data: ExternalRequestData,
            callback: (err?: Error | null, result?: string) => void,
          ): void {
            const req = data.request;
            if (req !== undefined && isNodeBuiltin(req)) {
              const normalized = req.startsWith("node:") ? req : `node:${req}`;
              callback(null, `${isDev ? "commonjs" : "module"} ${normalized}`);
              return;
            }
            callback();
          }
          if (Array.isArray(prevExternals)) {
            config.externals = [...prevExternals, externalFn];
          } else if (prevExternals !== undefined) {
            config.externals = [prevExternals, externalFn];
          } else {
            config.externals = [externalFn];
          }
        }
      });

      // Virtual specifier & boundary module resolution (`virtual:barq-*`, `server-only`, `client-only`)
      api.resolve(({ resolveData, environment }) => {
        const req = resolveData.request;
        const isServer = environment.config.output.target === "node";

        if (req === "server-only" || req === "client-only") {
          const importer = resolveData.contextInfo.issuer || "a module";
          if (req === "server-only" && !isServer) {
            throw new Error(
              `[barq] \`${importer}\` imports "server-only" and is in the browser bundle. ` +
                "Import it only from server code: a server function, a route's `server` handlers, or a module only they reach.",
            );
          }
          if (req === "client-only" && isServer) {
            throw new Error(
              `[barq] \`${importer}\` imports "client-only" and is in the server bundle. ` +
                "Import it only from code that runs in the browser, such as inside `<ClientOnly>` or `createClientOnlyFn`.",
            );
          }
          resolveData.request = virtualPath(root, "boundary-marker.ts");
          return;
        }

        // Rewrite `virtual:barq-*` before Rspack's URI scheme handler runs.
        switch (req) {
          case CLIENT_ENTRY_SPEC:
            resolveData.request =
              probeUserFile(root, "src/entry-client") ?? virtualPath(root, "entry-client.ts");
            break;
          case SERVER_ENTRY_SPEC:
            resolveData.request =
              probeUserFile(root, "src/entry-server") ?? virtualPath(root, "entry-server.ts");
            break;
          case SERVE_ENTRY_SPEC:
            resolveData.request = virtualPath(root, "entry-serve.ts");
            break;
          case MANIFEST_SPEC:
            resolveData.request = virtualPath(root, "server-fns.ts");
            break;
          case CLIENT_ASSETS_SPEC:
            resolveData.request = virtualPath(root, "client-assets.ts");
            break;
          case ROUTE_ASSETS_SPEC:
            resolveData.request = virtualPath(root, "route-assets.ts");
            break;
          case ROUTER_ENTRY_SPEC:
            resolveData.request =
              probeUserFile(root, "src/router") ?? virtualPath(root, "router-entry.ts");
            break;
          case START_ENTRY_SPEC:
            resolveData.request =
              probeUserFile(root, "src/start") ?? virtualPath(root, "start-entry.ts");
            break;
          default:
            break;
        }
      });

      // Native Barq Rust compiler transform (runs before Rspack's SWC loader)
      api.transform(
        {
          test: /\.[cm]?[jt]sx?$/,
          resourceQuery: { not: /[?&](raw|url|inline)(?:&|$)/ },
          order: "pre",
        },
        async ({
          code,
          resourcePath,
          resourceQuery,
          environment,
          resolve: rspackResolve,
          addDependency,
        }) => {
          // Skip virtual entry modules we generated ourselves and raw/url asset queries
          if (
            resourcePath.includes(`/${VIRTUAL_DIR}/`) ||
            resourcePath.includes(`\\${VIRTUAL_DIR}\\`) ||
            /[?&](raw|url|inline)(?:&|$)/.test(resourceQuery)
          ) {
            return code;
          }
          const isServer = environment.config.output.target === "node";

          function resolveModule(contextDir: string, specifier: string): Promise<string | null> {
            return new Promise((resolveDone) => {
              rspackResolve(contextDir, specifier, (err, result) => {
                if (err !== null && err !== undefined) {
                  resolveDone(null);
                  return;
                }
                resolveDone(typeof result === "string" ? result : null);
              });
            });
          }

          const compiled = await compileModule({
            native,
            cssResolver,
            root,
            resourcePath,
            resourceQuery,
            code,
            isServer,
            isDev,
            hydratable: useSsr,
            hasStart,
            routeState,
            compilerOptions,
            discovered,
            resolveModule,
            addDependency,
            onServerFns: (file, artifact) => {
              const prev = serverFnArtifacts.get(file);
              if (prev !== artifact) {
                serverFnArtifacts.set(file, artifact);
                nodeVmp?.writeModule(
                  virtualPath(root, "server-fns.ts"),
                  serverFnManifestModule(parseServerFnRecords(serverFnArtifacts)),
                );
              }
            },
            onCssModule: (file, css) => {
              rawCssModules.set(file, css);
              if (webVmp === null) return null;
              const cssVirtual = virtualPath(root, `css/${hashCssKey(file)}.css`);
              webVmp.writeModule(cssVirtual, css);
              return cssVirtual;
            },
            onDiagnostics: (diagnostics) => {
              for (const d of diagnostics) {
                if (d.severity === "error") {
                  throw new Error(formatDiagnostic(d));
                }
                api.logger.warn(formatDiagnostic(d));
              }
            },
          });

          if (compiled === null) return code;
          return {
            code: compiled.code,
            map: compiled.map ?? undefined,
          };
        },
      );

      // Production CSS atom gathering & client asset manifest emission on `web`
      api.processAssets(
        { stage: "optimize-size", environments: ["web"] },
        ({ assets, compilation, sources }) => {
          if (isDev) return;

          const cssNames = Object.keys(assets).filter((name) => name.endsWith(".css"));
          const nonEmptyCss = new Set<string>();
          let atomsAssetName: string | undefined;

          if (cssNames.length > 0) {
            const sheets = cssNames.map((name) => {
              const raw = assets[name]?.source();
              return typeof raw === "string" ? raw : (raw?.toString("utf8") ?? "");
            });
            const layers = native.layerOrder([...rawCssModules.values(), ...sheets]);
            const gathered = native.gatherAtoms(sheets);
            for (let i = 0; i < cssNames.length; i++) {
              const name = cssNames[i];
              if (name === undefined) continue;
              const stripped = gathered.sheets[i] ?? "";
              if (stripped.trim() !== "") {
                const orderedSheet = native.orderCss(stripped, layers);
                compilation.updateAsset(name, new sources.RawSource(orderedSheet));
                nonEmptyCss.add(name);
              } else {
                compilation.updateAsset(name, new sources.RawSource(stripped));
              }
            }
            if (gathered.atoms !== "") {
              const ordered = native.orderCss(gathered.atoms, layers);
              const hash = createHash("sha256").update(ordered).digest("hex").slice(0, 8);
              atomsAssetName = `static/css/barq-atoms.${hash}.css`;
              compilation.emitAsset(atomsAssetName, new sources.RawSource(ordered));
            }
          }

          if (hasServerEnv) {
            const stats = compilation.getStats();
            const assetPrefix = api.getNormalizedConfig({ environment: "web" }).output.assetPrefix;
            const prefix =
              typeof assetPrefix === "string" && assetPrefix !== "auto" ? assetPrefix : "/";
            const manifest = extractClientAssetsFromStats(
              stats,
              routeState?.entries ?? [],
              root,
              prefix,
              atomsAssetName,
              nonEmptyCss,
            );
            compilation.emitAsset(
              CLIENT_ASSETS_FILE,
              new sources.RawSource(JSON.stringify(manifest, null, 2)),
            );

            // Emit `barq-assets.json` for `@barqjs/start/serve`'s static asset
            // middleware (O(1) negative lookup + immutable cache headers on hashed
            // chunks).
            const staticFiles: string[] = [];
            const hashedFiles: string[] = [];
            for (const assetName of Object.keys(compilation.assets)) {
              if (
                assetName === CLIENT_ASSETS_FILE ||
                assetName === "barq-assets.json" ||
                assetName.endsWith(".map")
              ) {
                continue;
              }
              const reqPath = assetName.startsWith("/") ? assetName : `/${assetName}`;
              staticFiles.push(reqPath);
              if (reqPath.startsWith("/static/")) hashedFiles.push(reqPath);
            }
            const assetManifest = {
              pages: {},
              files: staticFiles,
              hashed: hashedFiles,
            };
            compilation.emitAsset(
              "barq-assets.json",
              new sources.RawSource(JSON.stringify(assetManifest, null, 2)),
            );
          }
        },
      );

      // Re-sync route tree right before compiler runs
      api.onBeforeCreateCompiler(() => {
        if (routeState !== null) {
          syncRouteTree(native, root, routeState, isDev);
        }
      });

      // Dev server: watch `src/routes` + mount SSR & server-function middleware
      api.onBeforeStartDevServer(({ server }) => {
        if (routeState !== null && existsSync(routeState.routesDir)) {
          const activeRouteState = routeState;
          let timer: ReturnType<typeof setTimeout> | null = null;
          routesWatcher = watch(activeRouteState.routesDir, { recursive: true }, () => {
            if (timer !== null) clearTimeout(timer);
            timer = setTimeout(() => {
              syncRouteTree(native, root, activeRouteState, true);
            }, 40);
          });
        }

        if (!hasServerEnv) return undefined;

        // Post-middleware: runs after Rsbuild's static & HMR middlewares
        return () => {
          let cachedWebHash: string | null | undefined;
          let cachedNodeHash: string | null | undefined;
          let cachedServerMod: StartHandlerModule | null = null;

          server.middlewares.use(async (req, res, next) => {
            const url = req.url ?? "/";
            // Skip internal Rsbuild / HMR / static asset URLs
            if (
              url.startsWith("/rsbuild-hmr") ||
              url.startsWith("/__rsbuild") ||
              url.startsWith("/static/")
            ) {
              next();
              return;
            }
            try {
              const webEnvApi = server.environments.web;
              const nodeEnvApi = server.environments.node;
              if (webEnvApi === undefined || nodeEnvApi === undefined) {
                next();
                return;
              }
              const webStats = await webEnvApi.getStats();
              if (
                webStats.hash !== cachedWebHash ||
                globalThis.__BARQ_RSBUILD_CLIENT_ASSETS__ === undefined
              ) {
                const manifest = extractClientAssetsFromStats(
                  webStats,
                  routeState?.entries ?? [],
                  root,
                  "/",
                );
                globalThis.__BARQ_RSBUILD_CLIENT_ASSETS__ = manifest.clientAssets;
                cachedWebHash = webStats.hash;
              }

              const nodeStats = await nodeEnvApi.getStats();
              if (cachedServerMod === null || nodeStats.hash !== cachedNodeHash) {
                cachedServerMod = await nodeEnvApi.loadBundle<StartHandlerModule>("server");
                cachedNodeHash = nodeStats.hash;
              }
              const handler = cachedServerMod?.default;
              if (handler?.fetch === undefined) {
                next();
                return;
              }
              const webReq = new NodeRequest({ req, res }) as unknown as Request;
              const response =
                handler.around === undefined
                  ? await handler.fetch(webReq)
                  : await handler.around(webReq, handler.fetch);
              await sendNodeResponse(res, response);
            } catch (error) {
              next(error);
            }
          });
        };
      });

      api.onCloseDevServer(() => {
        routesWatcher?.close();
        routesWatcher = null;
      });
    },
  };
}

export default pluginBarq;
