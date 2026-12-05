import type { PreviewRequest, PreviewResponse } from "./protocol.ts";
import type { PreviewContext, PreviewSession } from "./session.ts";

/**
 * Requests the preview makes to its own origin below `prefix`, answered in
 * the playground rather than from the workspace: an in-browser node at
 * `/chainweb/`, the host's build output at `/contracts/`.
 */
export interface PreviewRoute {
  /** The path it answers below, from the origin's root: `/chainweb/`. */
  prefix: string;
  /** Gets the request at its address on the preview origin, method, headers and body as sent. */
  handle: (request: Request) => Promise<Response> | Response;
}

/** Which realm of which page load called a service. */
export interface PreviewCaller {
  session: PreviewSession;
  context: PreviewContext;
}

/**
 * One call a page or worker of the preview makes into the playground through
 * `PreviewBridge.call`. What it returns, or the error it throws, goes back by
 * structured clone.
 */
export type PreviewService = (args: unknown, caller: PreviewCaller) => unknown;

/**
 * What the preview's test runner gives every test file, as a runner's
 * config does: the files its plugin sets up, the values it provides, and
 * the environment its global setup leaves. Read when a run starts.
 */
export interface PreviewTestRunner {
  /**
   * Modules each test file's worker imports before the file, in order:
   * Vitest's and Rstest's `setupFiles`. Specifiers resolve as `providers`
   * do: an `env` module, a workspace file, or an npm or host package.
   * Reactive: the preview rebuilds when they change.
   */
  setupFiles?: () => readonly string[];
  /** What `inject(key)` answers in a test: Vitest's `provide`. Structured-cloned into the worker. */
  provide?: () => Readonly<Record<string, unknown>>;
  /** `process.env` in each test's worker, which Rstest's global setup hands its workers. */
  env?: () => Readonly<Record<string, string>>;
}

/**
 * What an app's playground adds to the preview, so that its domain SDK runs
 * inside the preview and reaches the playground's own runtime and wallet
 * through the preview's origin and its session, rather than through objects
 * shared with the playground's page.
 */
export interface PreviewAdapter {
  /** Paths of the preview origin the playground answers, tried in order before the workspace. */
  routes?: readonly PreviewRoute[];
  /** Calls a realm of the preview makes into the playground, by name. */
  services?: Readonly<Record<string, PreviewService>>;
  /**
   * Modules every page loads after its console hook and before any script of
   * its own, by specifier: an `env` module, a workspace file
   * (`/src/wallet.ts`), or an npm or host package. Wallet providers go here,
   * so they are on `window` before the app looks for them.
   */
  providers?: readonly string[];
  /**
   * Virtual modules by the specifier the app imports them as
   * (`virtual:moonproof/network`), as their TypeScript or JavaScript source.
   * They are served and updated as workspace modules, so a change to what
   * they read reaches the page as a hot update. Reactive: the preview
   * rebuilds when what it reads changes.
   */
  env?: () => Readonly<Record<string, string>>;
  /**
   * Variables `import.meta.env` gives every module over the workspace's
   * `.env` files, as the shell's environment overrides them under Vite: the
   * network the playground has chosen, as `VITE_NETWORK`. Reactive: the
   * preview rebuilds when they change.
   */
  importMetaEnv?: () => Readonly<Record<string, string>>;
  /** What the preview's tests get from their runner beside the file: setup files, `inject`, `process.env`. */
  tests?: PreviewTestRunner;
}

/** The route of `routes` that answers `url` (`/chainweb/0.0/...`), if any. */
export function routeOf(
  routes: readonly PreviewRoute[] | undefined,
  url: string,
): PreviewRoute | undefined {
  const path = url.replace(/[?#].*$/, "");
  return routes?.find((route) => path.startsWith(route.prefix));
}

const NO_BODY = new Set(["GET", "HEAD"]);

/** Answers a preview request through a route, as `fetch` would see it on `origin`. */
export async function answerRoute(
  route: PreviewRoute,
  origin: string,
  request: PreviewRequest,
): Promise<PreviewResponse> {
  const response = await route.handle(
    new Request(new URL(request.url, origin), {
      method: request.method,
      headers: request.headers,
      ...(NO_BODY.has(request.method) || request.body === undefined ? {} : { body: request.body }),
    }),
  );
  return {
    status: response.status,
    headers: Object.fromEntries(response.headers),
    body: await response.arrayBuffer(),
  };
}
