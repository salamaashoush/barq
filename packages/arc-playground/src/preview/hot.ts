import {
  type HotEvent,
  PREVIEW_HOT_KEY,
  PREVIEW_REFRESH_KEY,
  type PreviewUpdate,
} from "./protocol.ts";

/**
 * `import.meta.hot` in every module the preview serves, and the update that
 * drives it: the API of Vite's, so app code written for Vite's dev server
 * runs unchanged.
 *
 * The host says which files a build changed and who imports each module above
 * them. The realm walks up from each changed module it has loaded to the
 * modules that accept it, imports those again at the build's version
 * (`?v=7`), and calls their callbacks, as Vite's client does; a module nothing
 * accepts on the way to the page means loading the page again. A worker
 * cannot take an update in place, so a change to a module a worker loaded
 * loads the page again too.
 */

/**
 * What the page uses of `react-refresh/runtime`, the version the project
 * installs from the registry.
 */
export interface RefreshRuntime {
  injectIntoGlobalHook(global: unknown): void;
  register(type: unknown, id: string): void;
  createSignatureFunctionForTransform(): unknown;
  isLikelyComponentType(type: unknown): boolean;
  performReactRefresh(): unknown;
}

type Data = Record<string, unknown>;
type Listener = (payload: unknown) => void;

/** `import.meta.hot`, as Vite's `ViteHotContext` has it. */
export interface HotContext {
  /** Kept from one version of the module to the next. */
  readonly data: Data;
  accept(callback?: (module: unknown) => void): void;
  accept(dep: string, callback?: (module: unknown) => void): void;
  accept(deps: readonly string[], callback?: (modules: readonly unknown[]) => void): void;
  dispose(callback: (data: Data) => void): void;
  prune(callback: (data: Data) => void): void;
  invalidate(message?: string): void;
  on(event: string, listener: Listener): void;
  off(event: string, listener: Listener): void;
}

interface Acceptor {
  /** Module paths, or a bare specifier, which never matches a workspace module. */
  deps: readonly string[];
  fn: (modules: readonly unknown[]) => void;
}

interface Boundary {
  /** The module whose callback takes the update. */
  path: string;
  /** The module it imports again: itself, or the dependency it accepted. */
  accepted: string;
}

export interface HotOptions {
  /** A worker loads the page again for any change to a module it loaded. */
  realm: "page" | "worker";
  send(event: HotEvent): void;
  /** Removes an in-page overlay after an update took. */
  clearOverlay?: () => void;
}

export interface HotRuntime {
  update(update: PreviewUpdate): void;
}

/** What a refreshed module's first line asks of the page for its URL. */
export interface RefreshModule {
  register(type: unknown, id: string): void;
  signature: RefreshRuntime["createSignatureFunctionForTransform"];
  /** Accepts the module's next version when all its exports are components, else hands it up. */
  accept(hot: HotContext | undefined): void;
}

interface RefreshGlobal {
  /** The page's preamble passes React's refresh runtime, before React DOM loads. */
  install(runtime: RefreshRuntime): void;
  module(url: string): RefreshModule | undefined;
}

type Scope = Record<symbol, unknown>;

/** How long React's refresh waits for the rest of an update's modules. */
const REFRESH_DEBOUNCE_MS = 16;
const UNREAD = Symbol("unread");

function pathOf(url: string): string | undefined {
  try {
    const parsed = new URL(url, globalThis.location.href);
    return parsed.origin === globalThis.location.origin ? parsed.pathname : undefined;
  } catch {
    return undefined;
  }
}

function withoutExtension(path: string): string {
  const slash = path.lastIndexOf("/");
  const dot = path.lastIndexOf(".");
  return dot > slash + 1 ? path.slice(0, dot) : path;
}

/**
 * Whether an accepted dependency names a module: `./Counter` and
 * `./Counter.js` both name `/src/Counter.tsx`, as their imports resolve.
 */
function names(dep: string, path: string): boolean {
  if (dep === path) return true;
  const bare = withoutExtension(path);
  return dep === bare || withoutExtension(dep) === bare || `${dep}/index` === bare;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function installHot(options: HotOptions): HotRuntime {
  const scope = globalThis as unknown as Scope;
  const loaded = new Set<string>();
  /** What each module was loaded with besides its version: `raw` for `?raw`. */
  const queries = new Map<string, string>();
  const acceptors = new Map<string, Acceptor[]>();
  const disposers = new Map<string, (data: Data) => void>();
  const pruners = new Map<string, (data: Data) => void>();
  const data = new Map<string, Data>();
  const listeners = new Map<string, Set<Listener>>();
  const ownListeners = new Map<string, Map<string, Listener[]>>();
  let queue: Promise<void> = Promise.resolve();
  /** The update being applied, for `invalidate`. */
  let current: PreviewUpdate | undefined;
  let invalidated: string[] = [];

  function notify(event: string, payload: unknown): void {
    for (const listener of listeners.get(event) ?? []) {
      try {
        listener(payload);
      } catch (error) {
        reportError(error);
      }
    }
  }

  function context(url: string): HotContext {
    const parsed = new URL(url);
    const path = parsed.pathname;
    parsed.searchParams.delete("v");
    const query = parsed.searchParams.toString();
    loaded.add(path);
    if (query === "") queries.delete(path);
    else queries.set(path, query);
    if (!data.has(path)) data.set(path, {});
    // A new version of the module registers its own callbacks and listeners.
    acceptors.set(path, []);
    for (const [event, stale] of ownListeners.get(path) ?? []) {
      const all = listeners.get(event);
      for (const listener of stale) all?.delete(listener);
    }
    const own = new Map<string, Listener[]>();
    ownListeners.set(path, own);

    function acceptDeps(deps: readonly string[], fn: (modules: readonly unknown[]) => void): void {
      acceptors.get(path)?.push({
        deps: deps.map((dep) =>
          dep.startsWith(".") || dep.startsWith("/")
            ? (pathOf(new URL(dep, url).href) ?? dep)
            : dep,
        ),
        fn,
      });
    }

    function accept(
      deps?: string | readonly string[] | ((module: unknown) => void),
      callback?: ((module: unknown) => void) | ((modules: readonly unknown[]) => void),
    ): void {
      if (deps === undefined || typeof deps === "function") {
        acceptDeps([path], ([module]) => deps?.(module));
      } else if (typeof deps === "string") {
        const one = callback as ((module: unknown) => void) | undefined;
        acceptDeps([deps], ([module]) => one?.(module));
      } else if (Array.isArray(deps)) {
        acceptDeps(deps, (modules) => callback?.(modules));
      } else {
        throw new TypeError("import.meta.hot.accept() takes a callback, a path or paths");
      }
    }

    return {
      get data() {
        return data.get(path) ?? {};
      },
      accept,
      dispose: (callback) => disposers.set(path, callback),
      prune: (callback) => pruners.set(path, callback),
      invalidate(message) {
        notify("vite:invalidate", { path, message });
        console.debug(`[hmr] invalidate ${path}${message === undefined ? "" : `: ${message}`}`);
        if (current === undefined) {
          reload(`${path} invalidated itself`, 0);
          return;
        }
        invalidated.push(path);
      },
      on(event, listener) {
        let all = listeners.get(event);
        if (all === undefined) listeners.set(event, (all = new Set()));
        all.add(listener);
        own.set(event, [...(own.get(event) ?? []), listener]);
      },
      off(event, listener) {
        listeners.get(event)?.delete(listener);
        own.set(
          event,
          (own.get(event) ?? []).filter((one) => one !== listener),
        );
      },
    };
  }

  scope[Symbol.for(PREVIEW_HOT_KEY)] = context;

  function selfAccepts(path: string): boolean {
    return (acceptors.get(path) ?? []).some((one) => one.deps.includes(path));
  }

  function acceptsDep(importer: string, dep: string): boolean {
    return (acceptors.get(importer) ?? []).some((one) => one.deps.some((name) => names(name, dep)));
  }

  /**
   * Vite's propagation, over the importers the host sent: walks up from a
   * changed module to the modules that accept it. True when a path reaches a
   * module nothing loaded imports, which only loading the page again updates.
   */
  function propagate(
    path: string,
    update: PreviewUpdate,
    seen: Set<string>,
    boundaries: Boundary[],
    chain: readonly string[],
    skipSelf: boolean,
  ): boolean {
    if (seen.has(path)) return false;
    seen.add(path);
    if (!loaded.has(path)) return false;
    if (!skipSelf && selfAccepts(path)) {
      boundaries.push({ path, accepted: path });
      return false;
    }
    const importers = (update.importers[path] ?? []).filter((one) => loaded.has(one));
    if (importers.length === 0) return true;
    for (const importer of importers) {
      if (acceptsDep(importer, path)) {
        boundaries.push({ path: importer, accepted: path });
        continue;
      }
      if (
        !chain.includes(importer) &&
        propagate(importer, update, seen, boundaries, [...chain, importer], false)
      ) {
        return true;
      }
    }
    return false;
  }

  function reload(reason: string, revision: number): void {
    notify("vite:beforeFullReload", { type: "full-reload", path: reason });
    console.debug(`[hmr] reloading: ${reason}`);
    options.send({ type: "hot", status: "reload", revision, reason });
  }

  function fetchedByPage(path: string): boolean {
    if (typeof performance === "undefined") return false;
    return performance.getEntriesByType("resource").some((entry) => pathOf(entry.name) === path);
  }

  /** A linked stylesheet swapped for its new version, the old one removed once the new one loads. */
  function swapStylesheets(path: string, revision: number): boolean {
    if (typeof document === "undefined") return false;
    let swapped = false;
    for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]')) {
      if (pathOf(link.href) !== path) continue;
      const next = link.cloneNode() as HTMLLinkElement;
      const url = new URL(link.href);
      url.searchParams.set("v", String(revision));
      next.href = url.href;
      function remove(): void {
        link.remove();
      }
      next.addEventListener("load", remove, { once: true });
      next.addEventListener("error", remove, { once: true });
      link.after(next);
      swapped = true;
    }
    return swapped;
  }

  /**
   * Imports a boundary's accepted module again and returns the call of its
   * callbacks, which run once every module of the update has loaded, in order.
   */
  async function fetchUpdate(
    boundary: Boundary,
    revision: number,
    imported: Set<string>,
  ): Promise<(() => void) | undefined> {
    const { path, accepted } = boundary;
    const isSelf = path === accepted;
    const callbacks = (acceptors.get(path) ?? []).filter((one) =>
      one.deps.some((name) => names(name, accepted)),
    );
    if (!isSelf && callbacks.length === 0) return undefined;
    const query = queries.get(accepted);
    const url = `${accepted}?${query === undefined ? "" : `${query}&`}v=${String(revision)}`;
    if (imported.has(url)) return undefined;
    imported.add(url);
    let module: unknown;
    try {
      disposers.get(accepted)?.(data.get(accepted) ?? {});
      module = await import(url);
    } catch (error) {
      notify("vite:error", { type: "error", err: { message: errorText(error) } });
      reportError(error);
      console.error(
        `[hmr] Failed to reload ${accepted}. This could be due to syntax errors or importing non-existent modules.`,
      );
      throw error;
    }
    return () => {
      for (const { deps, fn } of callbacks) {
        try {
          fn(deps.map((name) => (names(name, accepted) ? module : undefined)));
        } catch (error) {
          reportError(error);
          throw error;
        }
      }
      console.debug(`[hmr] hot updated: ${isSelf ? path : `${accepted} via ${path}`}`);
    };
  }

  async function applyBoundaries(
    boundaries: readonly Boundary[],
    update: PreviewUpdate,
    imported: Set<string>,
  ): Promise<void> {
    const payload = {
      type: "update",
      updates: boundaries.map((one) => ({
        type: "js-update",
        path: one.path,
        acceptedPath: one.accepted,
        timestamp: update.revision,
      })),
    };
    notify("vite:beforeUpdate", payload);
    const runs = await Promise.all(
      boundaries.map((boundary) => fetchUpdate(boundary, update.revision, imported)),
    );
    for (const run of runs) run?.();
    notify("vite:afterUpdate", payload);
  }

  async function apply(update: PreviewUpdate): Promise<void> {
    const { revision } = update;
    if (update.reload !== undefined) {
      if (options.realm === "page") reload(update.reload, revision);
      return;
    }
    if (options.realm === "worker") {
      const hit = update.files.find((file) => loaded.has(file));
      if (hit !== undefined) reload(`${hit} changed, which a worker loaded`, revision);
      return;
    }
    const boundaries: Boundary[] = [];
    const seen = new Set<string>();
    let styles = false;
    for (const file of update.files) {
      const swapped = swapStylesheets(file, revision);
      styles ||= swapped;
      if (loaded.has(file)) {
        if (propagate(file, update, seen, boundaries, [file], false)) {
          reload(`${file} changed, and no module above it accepts the change`, revision);
          return;
        }
      } else if (!swapped && fetchedByPage(file)) {
        reload(`${file} changed`, revision);
        return;
      }
    }
    const pruned = update.pruned.filter((path) => loaded.has(path));
    if (pruned.length > 0) {
      notify("vite:beforePrune", { type: "prune", paths: pruned });
      for (const path of pruned) {
        pruners.get(path)?.(data.get(path) ?? {});
        loaded.delete(path);
      }
    }
    if (boundaries.length === 0 && !styles) return;
    current = update;
    const imported = new Set<string>();
    try {
      await applyBoundaries(boundaries, update, imported);
      while (invalidated.length > 0) {
        const paths = invalidated;
        invalidated = [];
        const next: Boundary[] = [];
        const again = new Set<string>();
        for (const path of paths) {
          if (propagate(path, update, again, next, [path], true)) {
            reload(`${path} changed, and no module above it accepts the change`, revision);
            return;
          }
        }
        await applyBoundaries(next, update, imported);
      }
    } catch (error) {
      options.send({ type: "hot", status: "failed", revision, message: errorText(error) });
      return;
    } finally {
      current = undefined;
      invalidated = [];
    }
    options.clearOverlay?.();
    options.send({
      type: "hot",
      status: "updated",
      revision,
      modules: [...new Set(boundaries.map((one) => one.accepted))],
    });
  }

  return {
    update(update) {
      queue = queue.then(
        () => apply(update),
        () => apply(update),
      );
    },
  };
}

/**
 * React Fast Refresh in the page, as `@vitejs/plugin-react` drives it: the
 * preamble passes React's runtime before React DOM loads, and each module the
 * refresh transform wrapped registers its components and accepts its next
 * version while every export is a component or unchanged. An update then
 * re-renders the components in place, their state kept, once the modules it
 * touched have all loaded.
 */
export function installRefresh(): void {
  const scope = globalThis as unknown as Scope;
  let runtime: RefreshRuntime | undefined;
  let pending: ReturnType<typeof setTimeout> | undefined;

  function enqueue(): void {
    if (pending !== undefined) clearTimeout(pending);
    pending = setTimeout(() => {
      pending = undefined;
      runtime?.performReactRefresh();
    }, REFRESH_DEBOUNCE_MS);
  }

  /** A module's exports; one still in its temporal dead zone reads as `UNREAD`. */
  function exportsOf(namespace: unknown): [string, unknown][] {
    return Object.keys(namespace as object).map((key) => {
      try {
        return [key, (namespace as Record<string, unknown>)[key]];
      } catch {
        return [key, UNREAD];
      }
    });
  }

  /** Why the next version cannot refresh in place, or `undefined` when it has been queued to. */
  function refresh(previous: unknown, next: unknown): string | undefined {
    const before = exportsOf(previous);
    const after = exportsOf(next);
    const had = new Set(before.map(([key]) => key));
    const has = new Set(after.map(([key]) => key));
    if (before.some(([key]) => !has.has(key))) return "Could not Fast Refresh (export removed)";
    if (after.some(([key]) => !had.has(key))) return "Could not Fast Refresh (new export)";
    if (after.length === 0) return "Could not Fast Refresh (no exports)";
    const old = new Map(before);
    const incompatible = after.find(
      ([key, value]) =>
        value === UNREAD || (!runtime?.isLikelyComponentType(value) && old.get(key) !== value),
    );
    if (incompatible !== undefined) {
      return `Could not Fast Refresh ("${incompatible[0]}" export is incompatible)`;
    }
    enqueue();
    return undefined;
  }

  const api: RefreshGlobal = {
    install(next) {
      runtime = next;
      next.injectIntoGlobalHook(globalThis);
    },
    module(url) {
      const active = runtime;
      if (active === undefined) return undefined;
      const path = new URL(url).pathname;
      return {
        register: (type, id) => active.register(type, `${path} ${id}`),
        signature: () => active.createSignatureFunctionForTransform(),
        accept(hot) {
          if (hot === undefined) return;
          // The module's own namespace, once it has finished evaluating. One
          // that threw has been reported where it threw, and has no exports to
          // register.
          import(url).then(
            (exports: unknown) => {
              for (const [key, value] of exportsOf(exports)) {
                if (active.isLikelyComponentType(value)) {
                  active.register(value, `${path} export ${key}`);
                }
              }
              hot.accept((next) => {
                if (next === undefined) return;
                const why = refresh(exports, next);
                if (why !== undefined) hot.invalidate(why);
              });
            },
            () => {},
          );
        },
      };
    },
  };
  scope[Symbol.for(PREVIEW_REFRESH_KEY)] = api;
}
