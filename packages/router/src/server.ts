/**
 * The page handler: one request in, one `Response` out.
 *
 * Three rules, each of which exists because the code it sits on made it
 * necessary rather than because a framework elsewhere does it.
 *
 *  1. **The status is decided BEFORE the shell flushes.** No SSR entry point
 *     carries a status — `renderToString`, `renderToStringAsync`, `renderPage`
 *     and `renderToStream` all return markup only — and `renderToStream` emits
 *     the shell synchronously, so a 404 discovered mid-render would land after
 *     the headers. The match runs first, the status comes from it, and the
 *     render is entered afterwards.
 *  2. **The render runs inside the request's event**, which
 *     `createRequestEvent` builds and `provideRequestEvent` enters. Without it
 *     a loader's server function calling `getRequest()` throws *inside* the
 *     render. With it, a middleware that refuses throws a `Response` this
 *     handler returns as the page's own.
 *  3. **The router owns the document.** `renderPage` returns body markup;
 *     there is no `<head>`, no doctype and no title anywhere in the runtime,
 *     and `Portal` writes nothing on the server so it is not an escape hatch.
 */

import {
  type AssetManifest,
  HEAD_SNIPPET,
  commitEventResponse,
  commitResponseStub,
  createRequestEvent,
  branch as ssrBranch,
  clientOnly as ssrClientOnly,
  esc,
  escapeAttribute as escapeSsrAttribute,
  html as ssrHtml,
  renderPage,
  renderToStream,
  each as ssrEach,
  resolveDynamic,
  ssrErrored,
  ssrLoading,
} from "@barqjs/server";
import { HYDRATE, type Block, cell, isDev, provide, untrack } from "@barqjs/core";
import {
  type AnySerializationAdapter,
  encodeSeed,
  registerSerializationAdapters,
  sanitizeThrown,
} from "@barqjs/server/codec";
import { isbot } from "isbot";

import type { Middleware, ResponseDraft } from "@barqjs/start";
import {
  applyResponseDraft,
  createResponseDraft,
  draftedStatus,
  peekResponseDraft,
  runRequestMiddleware,
  serverTiming,
  setRequestMiddlewareContext,
  startOptions,
} from "@barqjs/start";
import { provideRequestEvent } from "@barqjs/server/storage";
import { crossOriginRefused, mountOnDemand, mounted, mountedFn } from "@barqjs/start/server";
import { PRERENDER_HEADER } from "@barqjs/start/protocol";
import type { AroundRequest } from "@barqjs/start/serve";

import { type Redirect, NotFound, errorFallbackFor, isNotFound, isRedirect } from "./errors.ts";
import { type LocationRewrite, rewriteHref } from "./rewrite.ts";
import { withRouterOverrides, wrapWith } from "./ssr.ts";
import { type RenderChannel, createRenderChannel } from "./ssr-server.ts";
import {
  type InlineCss,
  type ManagedTag,
  projectHead,
  resolveHead,
  tagKey,
  tagProps,
} from "./head.ts";
import {
  type Reachability,
  describe as describeViolations,
  describeUnbuilt,
  verifyClientChains,
  verifyRouteChains,
} from "./manifest.ts";
import { memoryHistory, normalizeBase, stripBase } from "./history.ts";
import { type Match, createMatcher } from "./matcher.ts";
import { settle } from "@barqjs/core";
import { setAsyncSession } from "@barqjs/core/internal";

import { isNavigable } from "./path.ts";
import { type ClientAssets, type TransformAssets, createAssetTransform } from "./assets.ts";
import {
  type EarlyHintsEvent,
  type ResponseLinkHeader,
  createEarlyHints,
  hintOfLink,
  staticHints,
} from "./early-hints.ts";
import type { TrailingSlash } from "./path.ts";
import {
  type AnyRouteDefinition,
  type Route,
  type RouteHandler,
  type RouteHandlers,
  type RouteMethod,
  type RouteServer,
  type ShellDeclaration,
  ROOT_ROUTE_ID,
  flattenRoutes,
  preloadMatched,
} from "./route.ts";
import {
  type BeforeLoadResult,
  type Guard,
  type RouteDefaults,
  type RouterConfig,
  type RouterState,
  type SsrMode,
  ROUTE_CONTEXT_GLOBAL,
  createRouter,
} from "./router.ts";
import {
  type HeadAssets,
  EMPTY_CHILDREN,
  HeadAssetsContext,
  LinkBackendContext,
  NOT_FOUND,
  RouteMatchContext,
  RouterContext,
  type ShellProps,
  entryScripts,
  linkAttrHref,
  routePropsFor,
} from "./components.ts";

/**
 * Render the matched chain through the STRING backend.
 *
 * `renderDepth` in `components.ts` is the DOM one — it calls `branch` and
 * `boundary`, which build nodes. The string backend has its own implementations
 * of the same constructs (`ssrLoading`), and one ABI means no fallback cliff:
 * every component is `(s, props) -> Out`, and `Out` is a string here.
 *
 * There is no `branch` on this side and none is needed. A string render has no
 * later frame to re-key into, so the chain is walked once, outermost first,
 * with each depth's `children` a Block the layout may place where it likes.
 */
type Invoked = (props: unknown) => unknown;

interface DefaultExport {
  default: unknown;
}

/**
 * `<Link>` and `<NavLink>`, as bytes.
 *
 * `components.ts` builds DOM — `template()` and `bindProp` — so before this
 * existed no SSR'd page could contain a link at all. It lives here rather than
 * there because it needs `@barqjs/server`, and `components.ts` is the
 * isomorphic entry: importing the server runtime from it would put the whole
 * thing in the browser bundle, which is the mistake `index.ts` already records
 * for `manifest.ts`.
 *
 * No `onClick`, and none is wanted. A server-rendered anchor is an ordinary
 * anchor; the client's own `<Link>` claims this element on hydration and binds
 * the interception then. What has to be right in the meantime is the `href`,
 * which is what makes the page work with no JavaScript at all.
 */
const linkBackend = {
  link: (
    href: string,
    className: string,
    children: unknown,
    extra?: Readonly<Record<string, string>>,
  ): unknown => {
    let attributes =
      `href="${escapeSsrAttribute(href)}"` +
      (className === "" ? "" : ` class="${escapeSsrAttribute(className)}"`);
    // The NAME is checked as well as the value: it comes from a prop key, and
    // an attribute name carrying a space or a quote would close the tag and
    // let the rest of the key be read as markup.
    for (const [name, value] of Object.entries(extra ?? {})) {
      if (!/^[a-zA-Z_:][\w:.-]*$/.test(name)) continue;
      attributes += ` ${name}="${escapeSsrAttribute(value)}"`;
    }
    return ssrHtml(`<a ${attributes}>${esc(children)}</a>`);
  },
  /** `<ClientOnly>`: the server half of the `clientOnly` the client builds. */
  clientOnly: (load: () => Promise<DefaultExport>, fallback: Block<unknown>): unknown =>
    ssrClientOnly(load)({ fallback }),
  /** `<MatchRoute>`: the arm the server matched, in the region the client claims. */
  branch: (arm: number, bodies: readonly Block<unknown>[]): unknown =>
    ssrBranch(null, null, () => arm, bodies, HYDRATE),
  /**
   * `<Await>`: the same loading boundary a route depth gets, one level down.
   *
   * The body reads an async `computed` and parks, which is what opens the seed
   * channel for the promise and makes the shell flush with the fallback in a
   * deferred range. Without a boundary here the park would walk out to the
   * route's own, and the whole depth would wait on the value the author
   * deliberately did not await.
   */
  awaited: (
    fallback: Block<unknown> | null,
    errorFallback: Block<unknown>,
    children: Block<unknown>,
  ): unknown =>
    ssrLoading(
      {
        fallback: fallback ?? undefined,
        children: () => ssrErrored({ fallback: errorFallback, children }, HYDRATE),
      },
      HYDRATE,
    ),
  /** `<CatchBoundary>`: the error boundary on its own, as the client builds it. */
  caught: (errorFallback: Block<unknown>, children: Block<unknown>): unknown =>
    ssrErrored({ fallback: errorFallback, children }, HYDRATE),
};

/** A not-found for an unmatched LOCATION has nothing to retry. */
function NOOP_RESET(): void {}

/**
 * The error a route's `notFoundComponent` is handed for an unmatched location.
 *
 * One instance: it carries no per-request detail — the path is on the state —
 * and a fresh object per render would be a change to anything comparing it.
 */
const NOT_FOUND_ERROR = new NotFound(NOT_FOUND);

export function renderRoutes(state: RouterState): unknown {
  const chain = state.chain();

  // Before depth 0 is built, and from HERE rather than from the page handler:
  // this runs inside the render session, and a value first read outside one is
  // seeded into nobody. See `RouterState.prime`.
  state.prime(true);

  const modes = state.ssrModes();

  // One `branch` per depth, then a `loading`, then an `error` — the same three
  // ranges `renderDepth` claims, in the same order. The walk itself is still
  // one pass outermost-first, and there is still no re-keying on this side;
  // what the branch buys is that the two halves write and claim the same shape.
  // Without it the DOM side claimed a range the string side never wrote, and
  // the mismatch surfaced as `not-hydratable` on every page.
  function at(depth: number): unknown {
    return ssrBranch(
      null,
      null,
      () => chain[depth] ?? null,
      (): unknown => {
        if (depth !== 0) return bodyAt(depth);
        // `RouterContext`, provided ONCE at the outermost depth — which is what
        // `RouterProvider` does on the DOM side and what this side never did.
        // Without it every route component calling `useLocation`, `useParams`
        // or `useRouter` threw `NoOwnerError` INSIDE its own error boundary, so
        // the page rendered EMPTY and nothing said why. Found by the first
        // application whose layout has a nav in it.
        //
        // `getOwner()` rather than a scope parameter: this body is not a
        // `block()`, so `invokeBlock` reads it as a Cell and calls it with no
        // arguments. `activate` has already entered the scope, so the ambient
        // owner IS the one to provide on.
        return provide(RouterContext, cell(state), () =>
          provide(LinkBackendContext, cell(linkBackend), () => bodyAt(depth)),
        );
      },
      HYDRATE,
    );
  }

  // A depth past the end of the chain is still a RANGE, because `renderDepth`
  // builds one there too — a leaf's `children` Block is invoked by any layout
  // that places it, and on that side the empty answer comes from inside the
  // branch rather than instead of it.
  function bodyAt(depth: number): unknown {
    const route = chain[depth];
    if (route === undefined) {
      // AN UNMATCHED LOCATION, at depth 0, renders what the DOM path renders.
      //
      // `renderRoutes` used to return an empty string before it built any
      // region at all, while `renderDepth` built `config.notFound` — or a
      // `404 - Not Found` text node — inside the range structure every depth
      // writes. So every unmatched URL served an empty `#app` and then asked
      // the client to hydrate a tree that was not there. The client threw the
      // server's document away and rendered the whole page cold over it, which
      // on a real browser killed the tab.
      //
      // Reached through the ordinary depth walk rather than short-circuited, so
      // the ranges the client claims are the ranges the server wrote.
      if (!untrack(state.missed) || depth !== chain.length) return ssrHtml("");
      // THE SAME THREE ANSWERS THE DOM PATH GIVES, in the same order, because
      // hydration compares what the two produced: a route's own
      // `notFoundComponent` walking outward from the deepest layout owning a
      // prefix of the path, then `config.notFound`, then a `<p>` holding the
      // default text as STATIC content — no range, so the client claims it.
      const own = errorFallbackFor(
        chain,
        depth - 1,
        () => state.params(),
        state.config.defaults,
      )(() => NOT_FOUND_ERROR, NOOP_RESET);
      if (own !== null && own !== undefined) return own;
      const fallback = state.config.notFound;
      if (fallback === undefined) return ssrHtml(`<p>${esc(NOT_FOUND)}</p>`);
      return (fallback as unknown as (p: unknown) => unknown)(
        routePropsFor(state, 0, null, EMPTY_CHILDREN),
      );
    }

    const children = ((): unknown => at(depth + 1)) as never;
    const component = route.definition.component;
    const pendingComponent =
      route.definition.pendingComponent ?? state.config.defaults?.pendingComponent;
    // The same match the DOM path provides, so `<Outlet />` and the route-scoped
    // hooks work in a component that is rendered on BOTH sides — which is every
    // component. Without it a layout using `<Outlet />` rendered its own markup
    // and then nothing.
    function inMatch(fallback: Block<unknown>, body: () => unknown): unknown {
      const match = { state, depth, route, children: fallback, blocking: true };
      return provide(RouteMatchContext, cell(match), body);
    }
    function content(): unknown {
      // As on the DOM path: a refused parameter throws inside this depth's
      // error boundary rather than out of the render, and the path is checked
      // before the search.
      const refused = state.paramsErrorAt(depth) ?? state.searchErrorAt(depth);
      if (refused !== null) throw refused;
      // `ssr: false` and `"data-only"` both mean the COMPONENT does not render
      // here. The difference is upstream: `"data-only"` still ran its loader,
      // so its value is seeded and the client's first read consumes it rather
      // than refetching. What goes on the wire is this depth's `pendingComponent`
      // fallback, which is what the client will replace.
      if (modes[depth] !== true) {
        if (pendingComponent === undefined) return ssrHtml("");
        const empty = (() => ssrHtml("")) as unknown as Block<unknown>;
        return inMatch(empty, () =>
          (pendingComponent as unknown as Invoked)(routePropsFor(state, depth, route, empty, true)),
        );
      }
      if (component === undefined) return at(depth + 1);
      return inMatch(children, () =>
        (component as unknown as Invoked)(routePropsFor(state, depth, route, children, true)),
      );
    }

    // An error boundary INSIDE the loading one, and the nesting is the whole
    // point rather than a style choice.
    //
    // A loader that rejects after the shell has flushed throws on RESUME, and
    // the stream's round loop swallows only `NotReadyError`
    // (`packages/server/src/server.ts`) — anything else reaches
    // `controller.error` and tears the body mid-document. An error boundary
    // placed OUTSIDE the loading one cannot help: by resume time `ssrErrored`
    // has already returned, so its `try` is gone. What the stream re-invokes is
    // the loading boundary's own content Block, so the catch has to be in
    // there. `Errored` re-throws `NotReadyError` on both backends, so parking
    // still works through it.
    // `getOwner()`, not `null`. `requireScope(null)` answers `null`, and
    // `enter(null)` then builds a scope with NO PARENT — so every construct this
    // walk created was detached, and a context provided above it could never be
    // found below it. That is why `useLocation` in a route component threw on
    // the server and the page rendered empty inside its own error boundary.
    return ssrLoading(
      {
        fallback: () => {
          if (pendingComponent === undefined) return ssrHtml("");
          const empty = (() => ssrHtml("")) as unknown as Block<unknown>;
          return inMatch(empty, () =>
            (pendingComponent as unknown as Invoked)(
              routePropsFor(state, depth, route, empty, true),
            ),
          );
        },
        children: () =>
          ssrErrored(
            {
              // The string backend hands an error fallback `(error, reset)`
              // positionally, exactly as `flow.ts`'s does.
              fallback: (error: () => Error, reset: () => void) => {
                const shown = errorFallbackFor(
                  chain,
                  depth,
                  () => state.params(),
                  state.config.defaults,
                  state.config.thrownAnswer,
                )(error, reset);
                return shown === null || shown === undefined ? ssrHtml("") : shown;
              },
              children: content,
            },
            HYDRATE,
          ),
      },
      HYDRATE,
    );
  }

  const { Wrap, InnerWrap } = state.options;
  if (Wrap === undefined && InnerWrap === undefined) return at(0);
  // The order `RouterProvider` nests them in, so a wrapper that renders markup
  // writes it where the client's tree expects to claim it.
  return wrapWith(Wrap, () =>
    provide(RouterContext, cell(state), () =>
      provide(LinkBackendContext, cell(linkBackend), () => wrapWith(InnerWrap, () => at(0))),
    ),
  );
}

export {
  NOT_FOUND,
  NotFound,
  PathParamError,
  REDIRECT,
  Redirect,
  errorFallbackFor,
  isNotFound,
  isRedirect,
  notFound,
  redirect,
} from "./errors.ts";

export interface DocumentParts {
  /** The application's markup. */
  readonly body: string;
  /**
   * The hydration seed, as a `<script>`, for the caller to place.
   *
   * Non-empty only when `stream` is false. A streamed page emits its own seed
   * scripts inline as each boundary settles — including values that settle
   * AFTER the shell — so there is nothing here to place.
   */
  readonly seed: string;
  /** The matched chain, for a title or meta tags. `null` when nothing matched. */
  readonly chain: readonly Route[] | null;
  /**
   * `<link rel="modulepreload">` tags for the matched chain, ready to place in
   * the head.
   *
   * Empty unless `routeAssets` was supplied. This is the channel that stops a
   * code-split route flashing its `pending` fallback on first hydration: without
   * it the browser does not learn the route's chunk exists until the entry
   * module has parsed and asked for it, which is one round trip after the
   * markup it is already showing.
   *
   * A STRING rather than a list, because the document function places it and
   * the escaping is this module's job, not the application's.
   */
  readonly preload: string;
  /**
   * The route context the server built, as a `<script>`, for the caller to
   * place in the `<head>`.
   *
   * Empty when no route on the page declares a `beforeLoad`, so a document that
   * places it pays nothing for it.
   *
   * WHY IT BELONGS IN THE HEAD: the client router reads it when it mounts, and
   * a script after the body may not have arrived by then on a streamed page.
   * Placing it later is not wrong — the router falls back to running
   * `beforeLoad` itself — it just costs the duplicate run this exists to avoid.
   */
  readonly context: string;
  readonly url: URL;
}

/**
 * The router options that mean the same on the server and are handed straight
 * to the request's router: its search format and TanStack's `default*` names.
 */
type SharedRouterOptions = Pick<
  RouterConfig,
  | "origin"
  | "parseSearch"
  | "stringifySearch"
  | "defaultPendingMs"
  | "defaultPendingMinMs"
  | "defaultStaleTime"
  | "defaultPreloadStaleTime"
  | "defaultGcTime"
  | "defaultPreloadGcTime"
  | "defaultStaleReloadMode"
  | "defaultSsr"
  | "defaultPendingComponent"
  | "defaultErrorComponent"
  | "defaultNotFoundComponent"
  | "defaultOnCatch"
  | "dehydrate"
  | "hydrate"
  | "Wrap"
  | "InnerWrap"
>;

const SHARED_ROUTER_OPTIONS: readonly (keyof SharedRouterOptions)[] = [
  "origin",
  "parseSearch",
  "stringifySearch",
  "defaultPendingMs",
  "defaultPendingMinMs",
  "defaultStaleTime",
  "defaultPreloadStaleTime",
  "defaultGcTime",
  "defaultPreloadGcTime",
  "defaultStaleReloadMode",
  "defaultSsr",
  "defaultPendingComponent",
  "defaultErrorComponent",
  "defaultNotFoundComponent",
  "defaultOnCatch",
  "dehydrate",
  "hydrate",
  "Wrap",
  "InnerWrap",
];

/** What every route of one request starts from, or how to build it for that request. */
export type PageContext =
  | Record<string, unknown>
  | ((request: Request) => Record<string, unknown> | Promise<Record<string, unknown>>);

export interface PageHandlerOptions extends SharedRouterOptions {
  /** The route table, as `routeTree.gen.ts` exports it. */
  readonly routeTree: readonly AnyRouteDefinition[];
  /**
   * The router context, matching `RouterConfig`'s, or a function of the request
   * that builds one.
   *
   * The function runs once for each request, inside its request context, and
   * its result is laid over whatever the router's own configuration declares:
   * the place for a value two visitors must not share.
   */
  readonly context?: PageContext;
  /**
   * Builds the router for one request, in place of the handler building its own.
   *
   * A project's `src/router.ts` exports it when a router needs more than
   * configuration: a query client made for the request and tied to the router
   * it belongs to. It has to call `createRouter` before it first awaits, which
   * is where the handler hands over the request's location.
   */
  readonly getRouter?: () => RouterState | Promise<RouterState>;
  /**
   * The URL rewrite, matching `RouterConfig`'s.
   *
   * `input` runs on the request, after the base is stripped and before anything
   * matches. `output` runs on every href the render writes and on the
   * `Location` of an options-form redirect.
   */
  readonly rewrite?: LocationRewrite;
  /**
   * The path the application is mounted under, matching `RouterConfig`'s.
   *
   * Stripped from the request before anything matches, so every route pattern
   * and every route HANDLER is written in application space. The client half
   * has to be given the same value; `barqStart` passes one through to both.
   */
  readonly basepath?: string;
  /** The router's per-route defaults, matching `RouterConfig`'s. */
  readonly defaults?: RouteDefaults;
  /** Where an unmatched path renders its not-found, matching `RouterConfig`'s. */
  readonly notFoundMode?: "root" | "fuzzy";
  /** Literal-segment case matching, matching `RouterConfig`'s. */
  readonly caseSensitive?: boolean;
  /**
   * Custom types that cross the SSR boundary, matching `RouterConfig`'s.
   *
   * Registered with the codec here so the SEED a render writes carries them.
   * The client half registers the same list, which is what makes the two ends
   * agree on a key.
   */
  readonly serializationAdapters?: readonly AnySerializationAdapter[];
  /**
   * How a built path ends, matching `RouterConfig`'s.
   *
   * The server matches either spelling regardless, so this only reaches the
   * hrefs the SSR pass writes — and it has to reach them, or every `<Link>` in
   * the document changes shape on hydration.
   */
  readonly trailingSlash?: TrailingSlash;
  /**
   * The application, as the string backend wants it: returns `SsrHtml`.
   *
   * It is handed the request's router state and should render it with
   * `<RouterProvider state>` rather than building a second one. The handler owns
   * the state because it needs to give it an `onLoaderError` and read the answer
   * back — a loader's `throw redirect(...)` does not otherwise unwind out of the
   * render.
   */
  readonly app: (state: RouterState) => unknown;
  /**
   * Wraps the app's markup in a document. Given the matched chain so a route
   * can decide the title.
   *
   * SUPERSEDED by the root route's `shellComponent`, which renders `<html>` as
   * JSX and lets `<HeadContent />` and `<Scripts />` place themselves. This
   * remains for a table that declares no shell, and for `@barqjs/start`'s own
   * tests, which have no router.
   */
  readonly document?: (parts: DocumentParts) => string;
  /**
   * What the client build emitted, for `<Scripts />` and `<HeadContent />`.
   *
   * The framework's own tags — the entry module, its CSS — reach the document
   * through the same components a route's do, rather than through a template
   * the application has to assemble in the right order.
   */
  readonly clientAssets?: ClientAssets;
  /**
   * Answer a crawler with the WHOLE page instead of a stream.
   *
   * A streamed page's head is the head as of shell time, and a route whose
   * `head` reads `loaderData` has not run by then. TanStack answers this with a
   * user-agent check and nothing else — `renderRouterToStream` does
   * `if (isbot(...)) await waitForReadyOrAbort(...)` — and barq can do it in one
   * line rather than one transform, because `stream: false` is already a
   * different renderer that settles the graph before it emits a byte.
   *
   * Default: `isbot` on the `user-agent`. `false` disables it; a function
   * replaces it.
   */
  readonly bufferForCrawlers?: boolean | ((request: Request) => boolean);
  readonly beforeEach?: readonly Guard[];
  readonly base?: string;
  /**
   * Route id -> the client assets that route needs, from
   * `virtual:barq-route-assets`.
   *
   * The build produces it; nothing at runtime can. `lazy()` cannot report its
   * own module URL, so without this map the matched chain's chunks are
   * unknowable to the server.
   */
  readonly routeAssets?: Readonly<Record<string, readonly string[]>>;

  /**
   * Route id -> the stylesheets that route's chunks import, from
   * `virtual:barq-route-assets`.
   *
   * A separate map from {@link routeAssets} because it produces a different
   * tag: `rel="stylesheet"`, which BLOCKS the first paint, against
   * `rel="modulepreload"`, which does not. Without it a code-split route's CSS
   * only arrives when `__vitePreload` inserts it ahead of the chunk, so the
   * server-rendered markup paints unstyled first — the exact flash a server
   * render exists to remove, and the one the goober `<style>` tag used to
   * cover.
   */
  readonly routeCss?: Readonly<Record<string, readonly string[]>>;
  /**
   * The `Link` values for what the matched page needs before its markup, in two
   * phases. `static`, before any loader runs: the entry, the chain's modules
   * and its stylesheets. `dynamic`, once the routes' `head` has run: the
   * preloads, preconnects and stylesheets it declared. Each call carries only
   * links an earlier one did not, and `event` says which phase it is. A `head`
   * written as a function joins the dynamic phase on a buffered page only: on a
   * streamed one its tags follow the shell, too late for a hint.
   *
   * The host answers with a `103 Early Hints` here. The default does so once,
   * on the first call, through Node's `writeEarlyHints` when the request
   * carries a Node response over HTTP/2, as srvx's does; a browser acts on the
   * first 103 alone.
   */
  readonly onEarlyHints?: (
    links: readonly string[],
    request: Request,
    event: EarlyHintsEvent,
  ) => void;
  /**
   * Whether the page's response repeats the hints as its `Link` header, which
   * a CDN turns into a 103 of its own. On by default; `{ filter }` keeps a link
   * that is not public and cache-safe out of it.
   */
  readonly responseLinkHeader?: ResponseLinkHeader;
  /**
   * What each `lazy()` module needs, from `virtual:barq-route-assets`. A lazy
   * component that renders puts its chunks and stylesheets in the page's head,
   * and one that renders after the shell streams them.
   */
  readonly moduleAssets?: AssetManifest;
  /**
   * Rewrites the URLs of the assets above at run time, for a CDN whose origin
   * is known only once the server starts or differs per request: a prefix, a
   * function of `{ url, kind }` answering an href or `{ href, crossOrigin }`,
   * `{ prefix, crossOrigin }`, or `{ transform | createTransform, cache, warmup }`.
   * TanStack Start's `transformAssets`. A transform runs once and is reused
   * unless `cache: false`; a link a route's `head` writes is left as written.
   */
  readonly transformAssets?: TransformAssets;

  /**
   * The framework's collected stylesheet, read PER REQUEST.
   *
   * A thunk rather than a string, and that is the whole point: in dev the
   * compiler hands each module its rules at evaluation, so the sheet grows as
   * modules load and a value captured when the handler was built is the sheet
   * as it stood before the first route was reached.
   *
   * Supplied by `@barqjs/start`'s server entry, which is what owns the
   * dependency on `@barqjs/css`. A production build leaves it unset and links
   * assets instead.
   */
  readonly inlineCss?: (routes: readonly string[]) => InlineCss | Promise<InlineCss>;

  /**
   * The rules THIS request's render registered, read at `<Scripts />`.
   *
   * Separate from {@link inlineCss} because the two have different lifetimes: a
   * module-scope rule belongs to every request and a rule a component body
   * registers belongs to one. Read after the body renders, which is the only
   * moment it is complete — `<head>` has long since flushed.
   */
  readonly requestCss?: () => string;

  /** Streamed by default. A crawler or a test may want the whole thing at once. */
  readonly stream?: boolean;
  /**
   * The CSP nonce every inline script and style this render writes carries.
   *
   * A function is called once per page request, inside it, so it can mint a
   * fresh nonce and set the `content-security-policy` header that names it
   * with `setResponseHeader`. A fixed string is the same for every response,
   * which a policy built on nonces cannot use.
   */
  readonly nonce?: string | ((request: Request) => string | undefined);
  /**
   * Last look at the bytes that go out BEFORE the app's markup.
   *
   * In stream mode that is the document up to the `body` marker — the head, the
   * opening `<body>`, and the mount element — flushed in one piece ahead of the
   * first loader. Otherwise it is the whole document, because there is no
   * earlier moment.
   *
   * It exists for the dev server, which has to get `/@vite/client` and every
   * `transformIndexHtml` plugin into a document Vite never sees a file for.
   * Reading one chunk off the returned stream and hoping the first enqueue is
   * the whole head is an undocumented invariant, not a contract; this is the
   * contract.
   */
  readonly transformShell?: (shell: string, url: URL) => string | Promise<string>;
  /**
   * Refuse `getRequest()` inside this render.
   *
   * A prerender has no request: the `Request` the handler is holding was minted
   * by a build, and a loader that reads a header or a cookie from it is reading
   * a build machine. SvelteKit guards exactly one thing here and lets cookies
   * and headers silently answer null, which its own issue tracker records as
   * days of debugging. This throws instead, naming what asked.
   */
  readonly refuseRequest?: string;
  /**
   * Render pages. On by default.
   *
   * Off leaves the route HANDLERS — an application whose pages are rendered in
   * the browser still has its API routes and its server functions here, and
   * only the document moves. A page GET then answers 404, which is what lets
   * `serveBarq`'s `spa` fall back to the built `index.html`.
   *
   * Without this, `barqStart({ pages: false })` still generated a page handler
   * and every page request died on "this route table declares no
   * `shellComponent`" — an SPA has no shell by construction, so the mode was
   * unreachable in a build however it was configured.
   */
  readonly pages?: boolean;
  /**
   * Render the SHELL: the root route, with every route under it left to the
   * browser as `ssr: false` leaves one.
   *
   * What an application that renders its pages in the browser serves for every
   * path. The build asks for it once and writes the answer to a file.
   */
  readonly shell?: boolean;
}

/**
 * Build the `fetch` half of a barq server.
 *
 * Pass it as `serveBarq({ fetch })`. Server functions are matched FIRST there,
 * which is deliberate: their URL is reserved, and a page handler that also
 * answered it would turn a mutation into an HTML response.
 */
/**
 * A route's own HTTP handlers — barq's API routes.
 *
 * Not a second route system: `server.handlers` is an option on an ordinary
 * route, so `/api/users` is a file under `src/routes` like any other and a
 * route may serve BOTH a page and an endpoint. TanStack's arrangement, and
 * their dispatch rules, which are worth having for the reasons each one states.
 */

/** The `Allow` header for a route, so a 405 says what it WOULD accept. */
function allowHeader(match: Match<Route> | null): string {
  const handlers = handlersOf(match);
  if (handlers === undefined) return "GET, HEAD";
  const named = Object.keys(handlers).filter((method) => method !== "ANY");
  // `ANY` accepts everything, so listing the named ones would understate it.
  if (handlers.ANY !== undefined) return [...new Set([...named, "GET", "HEAD"])].join(", ");
  const withHead = named.includes("GET") && !named.includes("HEAD") ? [...named, "HEAD"] : named;
  return withHead.length === 0 ? "GET, HEAD" : withHead.join(", ");
}

function handlersOf(match: Match<Route> | null): RouteHandlers | undefined {
  const declared = match?.route.chain.at(-1)?.definition.server?.handlers as
    | RouteServer["handlers"]
    | undefined;
  return typeof declared === "function"
    ? declared({ createHandlers: (handlers) => handlers })
    : declared;
}

/** What a route answers one request with, resolved before anything runs. */
interface Answering {
  readonly handler: RouteHandler;
  /** The handler's own middleware, which runs inside the route's. */
  readonly middleware: readonly Middleware[];
  /** A `HEAD` answered by the route's `GET`: the same headers, and no body. */
  readonly headFallback: boolean;
  /** A browser made this state-changing request from another origin. */
  readonly refused: boolean;
}

/**
 * The matched route's handler for this method, or `null` when it has none.
 *
 * Resolved first so the cross-origin refusal can be answered before any
 * middleware has run. A forged request must cost nothing and reach nothing, and
 * refusing after a middleware has already touched a database is a refusal that
 * still did work for the attacker.
 */
function answering(request: Request, match: Match<Route> | null): Answering | null {
  const handlers = handlersOf(match);
  if (handlers === undefined || match === null) return null;
  const method = request.method.toUpperCase() as RouteMethod;
  // RFC 9110 §9.3.2: HEAD must answer with the same header fields as GET, so a
  // route with a GET and no HEAD gets one for free, and its body is stripped
  // rather than sent. Theirs resolves it in the same order.
  const declared =
    method === "HEAD"
      ? (handlers.HEAD ?? handlers.GET ?? handlers.ANY)
      : (handlers[method] ?? handlers.ANY);
  if (declared === undefined) return null;
  const own = typeof declared === "function" ? { handler: declared } : declared;
  const server = match.route.chain.at(-1)?.definition.server;
  return {
    handler: own.handler,
    middleware: own.middleware ?? [],
    headFallback: method === "HEAD" && handlers.HEAD === undefined,
    refused: server?.csrf !== false && crossOriginRefused(request, server?.allowedOrigins),
  };
}

/**
 * Run the matched route's handler for this method, or answer `null`.
 *
 * `null` means "not mine" and the page render continues — which covers three
 * cases that must stay distinguishable: no route matched, the route declares no
 * handler for this method, and the handler ran and DECLINED by returning
 * `undefined`. The third is what lets one route answer JSON to a `fetch` and
 * render a page for a browser.
 *
 * Runs inside the request context the page handler entered, so the handler, its
 * middleware and the page that follows a decline share one draft.
 */
async function runRouteHandlers(
  request: Request,
  url: URL,
  match: Match<Route> | null,
  route: Answering | null,
  draft: ResponseDraft,
  /** What the request middleware has contributed, and where this chain adds to it. */
  context: Record<string, unknown>,
): Promise<Response | null> {
  if (route === null || match === null) return null;

  // INHERITED, outermost first: a middleware on `/api` covers everything under
  // it, which is the only way a rate limit or an auth check is declared once.
  // The handler's own comes last, nearest to it.
  const chain: Middleware[] = [];
  for (const each of match.route.chain) {
    const server: RouteServer | undefined = each.definition.server;
    for (const one of server?.middleware ?? []) chain.push(one);
  }
  for (const one of route.middleware) chain.push(one);

  let answered: Response | undefined;
  try {
    answered = await runRequestMiddleware(
      chain,
      { request, pathname: url.pathname, handlerType: "router", context },
      async () => route.handler({ request, params: match.params, pathname: url.pathname, context }),
    );
  } catch (error) {
    // A middleware refuses by throwing a `Response`, exactly as a server
    // function's does — one convention, because one closure guards both.
    const thrown = asResponse(error);
    if (thrown === null) throw error;
    return applyResponseDraft(thrown, draft);
  }

  // DECLINED. The handler ran, looked at the request and said "not me", so the
  // page render is still the answer.
  if (answered === undefined) return null;

  const merged = applyResponseDraft(answered, draft);
  if (!route.headFallback) return merged;
  // §9.3.2 again: the same headers, no body.
  return new Response(null, {
    status: merged.status,
    statusText: merged.statusText,
    headers: merged.headers,
  });
}

/** One request's options: the nonce settled for it. */
type PageOptions = Omit<PageHandlerOptions, "nonce"> & { readonly nonce?: string };

interface ProjectedRoute {
  route: Route;
  ssr: boolean;
}

export function createPageHandler(
  configured: PageHandlerOptions,
): (request: Request) => Promise<Response> {
  const assetsFor = createAssetTransform(configured.transformAssets, configured);
  // AT CONSTRUCTION, not per request: adapters are configuration and fixed for
  // the life of the process, and re-registering per request would rebuild the
  // plugin list on every page.
  if (configured.serializationAdapters !== undefined) {
    registerSerializationAdapters(configured.serializationAdapters);
  }
  const matcher = createMatcher(flattenRoutes(configured.routeTree), {
    caseSensitive: configured.caseSensitive,
  });

  const base = configured.basepath === undefined ? "" : normalizeBase(configured.basepath);

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    // APPLICATION SPACE from here down. Everything after this line — the
    // matcher, the route handlers, the router state the render is given — sees
    // the path as if the application owned the origin, which is what lets a
    // route file be written without knowing where it was deployed.
    //
    // A request OUTSIDE the base is not this application's: answering it would
    // mean `/other/about` rendering the page `/about` does, from a path the
    // deployment never claimed.
    const inside = base === "" || url.pathname === base || url.pathname.startsWith(`${base}/`);
    if (!inside) return new Response("not found", { status: 404 });
    if (base !== "") url.pathname = stripBase(url.pathname, base);
    if (configured.rewrite?.input !== undefined) {
      const rewritten = new URL(
        rewriteHref(configured.rewrite.input, url.pathname + url.search, url.origin),
        url,
      );
      url.pathname = rewritten.pathname;
      url.search = rewritten.search;
    }
    const pathname = url.pathname;
    const match = matcher.match(pathname);

    // A ROUTE'S OWN HANDLER ANSWERS FIRST, and before the method gate, because
    // the whole point of one is to answer a `POST` that a page never could.
    const handling = answering(request, match);
    if (handling?.refused === true) return new Response("forbidden", { status: 403 });

    // ONE draft and one request context for everything this request runs: the
    // global request middleware, the route's handler and the page. Whatever any
    // of them writes with `setCookie` or `setResponseHeader` leaves on the one
    // response.
    const draft = createResponseDraft();
    const context: Record<string, unknown> = {};

    async function answerPage(): Promise<Response> {
      // AFTER the handlers, so an API route still answers, and before the method
      // gate, so a POST to a path with no handler is a 404 rather than a 405 for
      // a page that does not exist here.
      if (configured.pages === false) return new Response("not found", { status: 404 });
      const transformed = assetsFor === undefined ? undefined : await assetsFor(request);
      const options: PageOptions = {
        ...(transformed === undefined ? configured : { ...configured, ...transformed }),
        nonce:
          typeof configured.nonce === "function" ? configured.nonce(request) : configured.nonce,
      };
      const crossOrigin = transformed?.crossOrigin;
      if (crossOrigin !== undefined) ASSET_CROSS_ORIGIN.set(options, crossOrigin);

      // A page is a GET. Nothing upstream filters the method — Vite's dev
      // middlewares check none of them and `serveBarq` matches server functions
      // and then falls through — so without this a `POST /users/7` ran every
      // `beforeLoad`, every loader and every server function a loader calls, and
      // answered with an HTML document.
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("method not allowed", {
          status: 405,
          headers: { allow: allowHeader(match) },
        });
      }

      // Rule 1. Everything that can decide a status happens here, before any
      // byte of the shell exists.
      if (options.beforeEach !== undefined) {
        const location = {
          pathname: url.pathname,
          search: url.search,
          hash: "",
          state: null,
          key: "",
        };
        for (const guard of options.beforeEach) {
          let verdict: boolean | string;
          try {
            verdict = await guard({ from: location, to: location, params: match?.params ?? {} });
          } catch (error) {
            const answer = asResponse(error);
            if (answer !== null) return answer;
            throw error;
          }
          if (verdict === false) return new Response("forbidden", { status: 403 });
          if (typeof verdict === "string") return redirectResponse(verdict, 302);
        }
      }

      const status = match === null ? 404 : 200;

      // What the matched route says about being written to disk, for a
      // PRERENDERER to read off the response.
      //
      // A header rather than a second entry point: the prerenderer lives in
      // `@barqjs/start`, which must not depend on the router, and "is this path
      // prerenderable" is a fact about the route table. It is emitted only for the
      // handler a prerender built — a live response carries nothing extra.
      const prerenderable =
        options.refuseRequest === undefined
          ? null
          : (match?.route.chain ?? []).at(-1)?.definition.prerender === true
            ? "1"
            : "0";

      // Request-scoped, so the answer a loader throws cannot reach another
      // request. A module-level "current answer" hands one request's to the next.
      let answer: Response | null = null;
      // Read through a call: `answer` is written by the router's callbacks, which
      // the checker cannot see from here.
      function answered(): Response | null {
        return answer;
      }
      // `notFound()` is an ANSWER, not a failure: the page still renders (its
      // `notFoundComponent` does), and what changes is the status. Tracked
      // separately from `answer` for that reason — turning it into a `Response`
      // here would discard the markup the render just produced.
      let missing = false;
      let missingHeaders: HeadersInit | undefined;
      // The request's router, for the redirects that need one to be resolved.
      let router: RouterState | null = null;
      function answerFor(error: unknown): Response | null {
        return asResponse(error, (redirect) =>
          router === null || redirect.options === undefined
            ? redirect.to
            : linkAttrHref(router, router.buildLocation(redirect.options).href),
        );
      }
      const shared: Partial<Record<keyof SharedRouterOptions, unknown>> = {};
      for (const key of SHARED_ROUTER_OPTIONS) {
        if (options[key] !== undefined) shared[key] = options[key];
      }
      // `createStart({ defaultSsr })` is the application's, and wins over the
      // router's own, as TanStack's does.
      const startSsr = startOptions().defaultSsr;
      if (startSsr !== undefined) shared.defaultSsr = startSsr;
      const config: RouterConfig = {
        ...(shared as SharedRouterOptions),
        // The request was rewritten on the way in, above; what is left for the
        // router is the way out, on the hrefs it writes.
        rewrite:
          options.rewrite?.output === undefined ? undefined : { output: options.rewrite.output },
        routeTree: options.routeTree,
        beforeEach: options.beforeEach,
        basepath: options.basepath,
        defaults: options.defaults,
        notFoundMode: options.notFoundMode,
        caseSensitive: options.caseSensitive,
        trailingSlash: options.trailingSlash,
        history: memoryHistory({ initial: [pathname + url.search] }),
        onLoaderError(error) {
          if (isNotFound(error)) {
            missing = true;
            missingHeaders ??= error.headers;
          }
          answer ??= answerFor(error);
        },
        thrownAnswer: (error) => answer !== null && sanitizeThrown(answer) === error,
      };

      // Rule 2. The whole render, including every loader and every server
      // function a loader calls, runs with this request ambient.
      // The draft a loader, a `beforeLoad` or a route handler writes to through
      // `setCookie` / `setResponseHeader`. Held here, outside the render, because
      // the response is built after all of them have run — and because a STREAMED
      // response is handed back before its body exists, so the draft has to be
      // read at the moment the `Response` is constructed and not later.
      const channel = createRenderChannel(options.nonce);
      return (async () => {
        const decisions = new Map<string, SsrMode>();
        const forRequest: RouterConfig = {
          ...config,
          ssrDecisions: decisions,
          context:
            typeof options.context === "function"
              ? await options.context(request)
              : options.context,
        };
        const state =
          options.getRouter === undefined
            ? createRouter(forRequest)
            : await withRouterOverrides(
                // The request was rewritten on the way in, so the router's
                // own rewrite keeps only its way out.
                (own) => ({
                  ...forRequest,
                  rewrite: { output: forRequest.rewrite?.output ?? own.rewrite?.output },
                }),
                options.getRouter,
              );
        state.serverSsr = channel.serverSsr;
        await decideSsr(state, decisions, options.shell === true);
        router = state;
        // HOISTED, and the hoist is the fix rather than a tidy-up.
        //
        // This used to be declared just above the render, which left
        // everything between here and there — `runBeforeLoad`,
        // `preloadMatched`, `projectHead`, `contextScript`, `preloadTags` —
        // outside any guard. `projectHead` swallows a PER-ROUTE failure
        // (correct, and what `projectLane` does), but a rejection from the
        // `Promise.all` itself escaped, and so did a `lazy()` chunk that
        // failed to import. The request's whole router state leaked with it:
        // its history subscription, its loader cache, every in-flight cell.
        let disposed = false;
        function dispose(): void {
          if (disposed) return;
          disposed = true;
          state.dispose();
        }
        // `beforeLoad` runs BEFORE the shell, which is the whole reason it is a
        // separate phase from the loader: here the status is still open, so a
        // `throw redirect(...)` becomes a real 302 and a `throw notFound()` a
        // real 404. The same throw from a LOADER cannot — see `redirectScript`.
        const timing = isDev ? serverTiming() : undefined;
        let before: BeforeLoadResult;
        try {
          before = await state.runBeforeLoad(
            {
              pathname: url.pathname,
              search: url.search,
              hash: url.hash,
              state: null,
              key: "",
            },
            match,
            { server: true },
          );
        } catch (error) {
          dispose();
          if (isNotFound(error)) {
            return html("not found", 404, headerRecord(error.headers));
          }
          const early = answerFor(error);
          // THE DRAFT RIDES THE EARLY RETURN, and this is the login shape:
          // a `beforeLoad` that authenticates seats the session cookie and
          // THEN redirects. Returning the redirect bare dropped the cookie and
          // sent a user who is somehow still signed out — with the redirect
          // making it look as though it had worked.
          if (early !== null) return applyResponseDraft(early, draft);
          throw error;
        }
        timing?.phase("barq-before-load", "beforeLoad");
        // THE GUARD STARTS HERE, not at the render. Everything from this
        // point to the handover — the chunk imports, the head projection, the
        // asset tags — can throw, and a throw that skips `dispose` leaks the
        // request's whole router state.
        // THE GUARD STARTS HERE, not at the render. Everything from this
        // point to the handover — the chunk imports, the head projection, the
        // asset tags — can throw, and a throw that skips `dispose` leaks the
        // request's whole router state.
        try {
          state.setContexts(before.contexts);
          // The matched chain's MODULES, before the render.
          //
          // Every route a file-based table generates is `lazy()`, and a cold
          // cell throws `NotReadyError` — which the depth's boundary parks on.
          // Parking resumes once the import lands, and only THEN is the next
          // depth constructed, so a chain of N costs N import round trips one
          // after another. Awaiting here costs the same imports in ONE round.
          //
          // THE REASON THIS COMMENT USED TO GIVE IS STALE, and the measurement
          // it carried belongs to it: the non-streamed arm rendered exactly
          // TWICE, so a two-deep chain resolved its layout on the second pass
          // and its leaf on a third that never came — measured on the reference
          // application as a prerendered page with a nav and no content. That
          // pass is gone (`@barqjs/server`'s `renderPage` parks and resumes
          // like the stream), so the cost is now latency rather than a
          // truncated page. Preloading is right either way.
          //
          // `state.chain()`, not the match's: an unmatched location renders the
          // root (or the deepest layout owning a prefix of the path) standing
          // in, and the client builds its head, its preloads and its sheets
          // from that chain. Projecting the match instead wrote a 404 with no
          // `<title>` at all, which hydration then found a `<style>` in place of.
          const rendered = untrack(state.chain);
          let wrote = false;
          const hints = createEarlyHints({
            responseLinkHeader: options.responseLinkHeader,
            onEarlyHints: (event) => {
              if (options.onEarlyHints !== undefined) {
                options.onEarlyHints(event.links, request, event);
              } else if (!wrote) {
                wrote = true;
                writeEarlyHints(event.links, request);
              }
            },
          });
          const preloads = [
            ...new Set([
              ...(options.clientAssets?.preload ?? []),
              ...chainFiles(rendered, options.routeAssets),
            ]),
          ];
          const css = [
            ...new Set([
              ...(options.clientAssets?.css ?? []),
              ...chainFiles(rendered, options.routeCss),
            ]),
          ];
          hints.collect(
            "static",
            staticHints(
              [...(options.clientAssets?.scripts ?? []), ...preloads],
              [
                ...css,
                ...(options.clientAssets?.atoms === undefined ? [] : [options.clientAssets.atoms]),
              ],
              crossOrigin,
            ),
          );
          await preloadMatched(rendered);
          // Decided BEFORE the head is projected, because it is what decides
          // whether `head` sees `loaderData` at all.
          const buffered = options.stream === false || isCrawler(request, options);
          const shell = shellComponentOf(options.routeTree);
          // `projectLane`, in the same pre-shell phase. Every route's `head` and
          // `scripts` run here with the params, the context and whatever
          // `loaderData` has already settled — which on a streamed page is
          // nothing, and on a buffered one is everything. `preloadMatched` has
          // just imported every module they live in.
          const chain = rendered;
          // `state.params()`, not the matcher's raw record: a `head` reads the
          // same parameter its component does, and `dataFor` memoises on this
          // value's identity — so settling a loader here fills the entry the
          // render is about to read rather than a second one beside it.
          const params = state.params();
          // THE LANE BREAKS AT `ssr: false`, and it is theirs rather than an
          // invention: `projectLane` runs the match's own `head` and THEN
          // `if (match.ssr === false || …) break`
          // (`router-core/src/load-server.ts:651-653`). So a route that opts out
          // still contributes its own tags — with whatever context and
          // `loaderData` exist, which for it is none, since its `beforeLoad` and
          // its loader were both skipped — and nothing BELOW it contributes any,
          // because the server rendered none of those routes.
          //
          // Mapping the whole chain, which is what this did, shipped a head
          // describing markup the document does not contain.
          // ONE session for the whole request, minted here rather than inside
          // the renderer, so that a loader awaited to give `head` its
          // `loaderData` is attributed to the SAME bucket the render seeds
          // from. A value first read under a different session is seeded into
          // nobody — measured previously as `__BARQ_DATA__=({})` with the
          // client refetching everything the server had already fetched.
          const session = Symbol("page-session");
          const modes = untrack(state.ssrModes);
          const projected: ProjectedRoute[] = [];
          for (const [depth, route] of chain.entries()) {
            // `ssr: false` means NOTHING of this route runs on the server, so
            // its head runs (theirs does too) but its loader must not be
            // awaited for one — awaiting it is the single fetch `ssr: false`
            // exists to prevent, and it would seed a value the client is
            // supposed to fetch for itself. Caught by falsifying the fast-path
            // gate, which turned three `ssr` tests red at the same time.
            projected.push({ route, ssr: modes[depth] !== false });
            if (modes[depth] === false) break;
          }
          const assets = await projectHead(
            await Promise.all(
              projected.map(async ({ route, ssr }) => ({
                params,
                // A FUNCTION head is the signal that this route's loader must
                // settle before the head is serialized — and the ONLY signal,
                // because a `head` written as a plain object cannot read data
                // and so must never cost a wait.
                //
                // MEASURED, on a 300 ms loader: an object head streams its
                // first byte at 5 ms, a function head at 301 ms. Theirs waits
                // for the whole matched chain on every page, so a static
                // title pays there and does not here.
                //
                // On a STREAMED page that wait is not made at all: the head is
                // projected without the function, and its title follows the
                // shell as a patch once the loader has settled.
                loaderData:
                  ssr && buffered && typeof route.definition.head === "function"
                    ? await settleLoader(state, route, params, session)
                    : undefined,
                definition: (ssr && !buffered && typeof route.definition.head === "function"
                  ? { ...route.definition, head: undefined }
                  : route.definition) as never,
              })),
            ),
            // `console.error` and a rendered page, which is what `projectLane`
            // does with the same failure: a broken `head` costs that route its
            // tags, never the document.
            { nonce: options.nonce, onError: (error) => console.error(error) },
          );
          timing?.phase("barq-head", "head and the loaders it waits for");
          // Given the matched routes, so a dev server can hand back the rules
          // of the modules this page reaches rather than of every module any
          // request has reached, once it has loaded the ones the page loads
          // lazily.
          const inlineCss = await options.inlineCss?.(rendered.map((route) => route.id));
          const context = contextScript(url, before.produced, options.nonce);
          const preload = preloadTags(rendered, options.routeAssets, crossOrigin);
          hints.collect(
            "dynamic",
            assets.flatMap((declared) =>
              (declared.links ?? []).flatMap((link) => hintOfLink(link) ?? []),
            ),
          );
          const links = hints.headerLinks();
          if (links.length > 0) draft.headers.append("link", links.join(", "));
          const headAssets: HeadAssets = {
            matches: assets,
            nonce: options.nonce,
            crossOrigin,
            // The entry's stylesheets plus the matched chain's. The entry
            // carries only what its own static graph imports, which for a
            // route-split application is usually nothing at all.
            clientAssets: {
              ...options.clientAssets,
              css,
            },
            inlineCss,
            // This request's own rules, and no other request's. Read at
            // `<Scripts />`, after the body — the only moment it is complete.
            lateCss: () => options.requestCss?.() ?? "",
            preloads,
            preload,
            entryAfterShell: !buffered && shell !== undefined,
            // The string backend's own renderer, handed over the way
            // `LinkBackend` is: `HeadContent` and `Scripts` live in the
            // ISOMORPHIC entry because the ROOT ROUTE MODULE — which is where a
            // shell is declared — ships to the browser. Importing
            // `@barqjs/router/server` from it drags `node:async_hooks` into the
            // client bundle, and Vite answers that with "Module has been
            // externalized for browser compatibility" and an empty page.
            raw: (markup: string) => ssrHtml(markup),
            // The string backend's list primitive, handed over the same way
            // `raw` is. Keyed, so the two backends reconcile the same way and a
            // navigation reuses the tag it already has rather than replacing it.
            // NO range comments. The DOM side builds these with `element()`,
            // which claims the next node by TAG rather than by a delimited
            // range — so the wire carries the tags and nothing else, and the
            // enclosing `<head>` claim walks straight through them.
            tagTree: (list) =>
              ssrEach(
                null,
                null,
                list as never,
                (tag: ManagedTag, index: number) => tagKey(tag, index),
                (tag: () => ManagedTag, index: () => number) =>
                  resolveDynamic(tag().tag, tagProps(tag(), index())),
              ),
          };
          // The whole document when a shell is declared, the app's markup when
          // it is not — and the `document()` template then wraps it.
          function root(): unknown {
            return shell === undefined ? options.app(state) : renderShell(state, shell, headAssets);
          }
          // A streamed response is not finished when this function returns it:
          // `renderToStream` hands back its `readable` before a byte of the body
          // exists, and the boundaries resume against this state afterwards.
          // Disposing in a `finally` therefore cleared the loader cache and
          // unsubscribed history MID-RENDER, and every entry was re-minted on
          // resume — masked today only because a re-minted cell for a settled key
          // answers from the session bucket instead of refetching.
          if (buffered) {
            // `renderPage`, not `renderToString`: the sync one does not await an
            // async value, so every loader on the page would render as its
            // fallback and the seed would be empty. Measured on exactly that
            // mistake — a server function's result stringified as
            // "[object Promise]" and its handler ran detached from the render.
            const page = await renderPage(() => root() as never, {
              nonce: options.nonce,
              session,
              manifest: options.moduleAssets,
            });
            // A loader that threw a `Response` or a `Redirect` decided this
            // page, even though the render completed around it.
            channel.renderFinished();
            if (answer === null) channel.dehydrate(state);
            await channel.written();
            const carried = channel.drain();
            dispose();
            if (answer !== null) return answer;
            if (timing !== undefined) {
              timing.phase("barq-render", "render (buffered)");
              draft.headers.append("server-timing", timing.header());
            }
            return html(
              await shellOf(
                options,
                shell === undefined
                  ? documentOf(options, {
                      body: page.html,
                      seed: page.script + carried,
                      chain: match?.route.chain ?? null,
                      preload,
                      context,
                      url,
                    })
                  : DOCTYPE + withSeed(page.html, context + page.script + carried),
                url,
              ),
              // A rendered 404 rather than a bare one. In STREAM mode the status
              // is already on the wire by the time a loader can say this, so a
              // `notFound()` that must set the status belongs where the status
              // is still open — the same rule redirects follow.
              missing ? 404 : status,
              {
                ...(missing ? headerRecord(missingHeaders) : undefined),
                ...(prerenderable === null ? undefined : { [PRERENDER_HEADER]: prerenderable }),
              },
            );
          }
          let flushed!: () => void;
          const shellFlushed = new Promise<void>((resolve) => {
            flushed = resolve;
          });
          // `async`, and in the head when the shell has one: it is fetched with
          // the preloads and runs while the parser is still in the body, and
          // the boot waits for the shell's marker before it reads a seed, so a
          // shell with no head can carry it at its end.
          const entry = entryScripts(
            options.clientAssets?.scripts,
            options.nonce,
            true,
            crossOrigin,
          );
          function placeEntry(document: string): string {
            const at = document.indexOf("</head>");
            return at === -1
              ? document + entry
              : document.slice(0, at) + entry + document.slice(at);
          }
          const rendering = renderToStream(() => root() as never, {
            signal: request.signal,
            nonce: options.nonce,
            session,
            manifest: options.moduleAssets,
            onCompleteShell: () => flushed(),
          });
          const stream = rendering.readable;
          const body =
            shell === undefined
              ? wrapStream(
                  stream,
                  options,
                  match?.route.chain ?? null,
                  url,
                  dispose,
                  () => answer,
                  context,
                  channel,
                )
              : shellStream(
                  stream,
                  options,
                  url,
                  dispose,
                  () => answer,
                  channel,
                  (head) => placeEntry(head) + context,
                );
          // THE HEAD IS DECIDED AT SHELL FLUSH, not when the render starts: a
          // loader that answered while the shell was being written has said
          // whether this page is a 404, a redirect or a refusal, and a
          // declaration the shell made with `httpStatus` is in the draft.
          await Promise.race([shellFlushed, rendering]);
          const early = answered();
          if (early !== null) {
            await body.cancel();
            return applyResponseDraft(early, draft);
          }
          // The shell has gone and the loaders it started have not settled.
          channel.dehydrate(state, state.settled());
          const awaited = projected.filter(
            ({ route, ssr }) => ssr && typeof route.definition.head === "function",
          );
          if (awaited.length > 0) {
            channel.hold(
              lateTitle(state, projected, params, session, options.nonce).then((patch) => {
                if (patch !== "") channel.serverSsr.injectScript(patch);
              }),
            );
          }
          if (timing !== undefined) {
            timing.phase("barq-render", "shell (the rest streams after it)");
            draft.headers.append("server-timing", timing.header());
          }
          return applyResponseDraft(
            new Response(body, {
              ...draftedStatus(draft, missing ? 404 : status),
              headers: {
                "content-type": "text/html; charset=utf-8",
                ...(missing ? headerRecord(missingHeaders) : undefined),
              },
            }),
            draft,
          );
        } catch (error) {
          // The stream was never handed over, so nothing else will dispose it.
          dispose();
          throw error;
        }
      })();
    }

    // The PRERENDER REFUSAL reaches a handler too. A build mints the
    // `Request`, so `getRequest()` inside one would answer with the build
    // machine's headers and a cookie jar that is empty for everyone.
    const event = createRequestEvent(request, {
      refuse: configured.refuseRequest,
      response: draft,
    });
    try {
      const response = await provideRequestEvent(event, () => {
        setRequestMiddlewareContext(context);
        return runRequestMiddleware(
          startOptions().requestMiddleware ?? [],
          { request, pathname, handlerType: "router", context },
          async () =>
            (await runRouteHandlers(request, url, match, handling, draft, context)) ??
            (await answerPage()),
        );
      });
      // THE HEAD COMMITS HERE, at the edge, once the request middleware has
      // unwound, and not at the shell flush: a middleware may still set a
      // cookie after `next()`, and nothing has reached the wire until this
      // handler returns.
      return commitEventResponse(response, event);
    } catch (error) {
      const thrown = asResponse(error);
      // A `beforeLoad` that sets a cookie and THEN redirects keeps the cookie —
      // which is the whole shape of a login: authenticate, seat the session,
      // send the browser on. Dropping it would redirect a user who is somehow
      // still signed out.
      if (thrown !== null) return commitEventResponse(thrown, event);
      throw error;
    } finally {
      // What streams on after the shell writes into a head nobody reads.
      commitResponseStub(draft, { event });
    }
  };
}

/**
 * A middleware refuses by throwing a `Response`; a loader redirects by throwing
 * a `Redirect`. Both are answers, not failures, and both become this page's
 * response rather than a 500.
 */
function asResponse(
  error: unknown,
  /** Where an options-form redirect goes, which only a router can say. */
  locate?: (redirect: Redirect) => string,
): Response | null {
  if (error instanceof Response) return error;
  if (isRedirect(error)) {
    return redirectResponse(locate?.(error) ?? error.to, error.status, error.headers);
  }
  return null;
}

/** `HeadersInit` as the plain record the response helpers take. */
function headerRecord(headers: HeadersInit | undefined): Record<string, string> | undefined {
  return headers === undefined ? undefined : Object.fromEntries(new Headers(headers));
}

function redirectResponse(to: string, status: number, extra?: HeadersInit): Response {
  if (!isNavigable(to)) {
    // Inert in a 302, but this is the one place both arms can share a rule, and
    // a `Location: javascript:…` on the wire is a smell whatever the browser
    // does with it. See `isNavigable`.
    reportRefusedRedirect(to);
    return new Response("bad redirect", { status: 500 });
  }
  const headers = new Headers(extra);
  headers.set("location", to);
  return new Response(null, { status, headers });
}

/**
 * A redirect target barq will not send a browser to.
 *
 * Reported rather than swallowed: it means an application forwarded something
 * into `redirect()` that it did not check, and silence there is how it stays
 * unchecked.
 */
function reportRefusedRedirect(to: string): void {
  console.error(
    `[barq-router] A redirect to ${JSON.stringify(to)} was refused, because only a path or an \`http(s)\` URL is a valid target. ` +
      "A target such as `javascript:` or `data:` can run as script in the browser, which is cross-site scripting. " +
      "Validate the value passed to `redirect()` before using it, especially when it comes from the request.",
  );
}

function reportLateAnswer(status: number): void {
  console.error(
    `[barq-router] A loader threw a Response with status ${status} after this streamed page had sent its status line, so the page went out with its own status and not ${status}. ` +
      "The route that read the loader shows its error fallback in its place. " +
      "Throw the Response where the status is still open: from `beforeLoad`, from a request middleware, or on a page rendered with `stream: false`.",
  );
}

/**
 * A redirect a LOADER threw, once the shell is already on the wire.
 *
 * Rule 1 says the status is decided before the shell flushes, and
 * `renderToStream` emits the shell synchronously — so this redirect cannot be a
 * 302 and pretending otherwise would mean awaiting the whole chain before the
 * first byte, which is streaming that does not stream. It becomes a client-side
 * redirect instead, with a `<noscript>` fallback so a scripting-disabled client
 * still arrives.
 *
 * A redirect that MUST be a 302 belongs in `beforeEach`, which runs before the
 * render and gets one. A non-redirect answer — a middleware's `throw new
 * Response(401)` — cannot be honoured here at all: the status line has gone
 * and the route's error boundary has already replaced the content with its
 * fallback. Saying so is the whole of what a stream can do about it.
 */
function redirectScript(answer: Response | null, nonce: string | undefined): string {
  if (answer === null) return "";
  if (answer.status < 300 || answer.status >= 400) {
    reportLateAnswer(answer.status);
    return "";
  }
  const to = answer.headers.get("location");
  if (to === null || to === "") return "";
  // THE ESCALATION THIS PREVENTS: a 302 to `javascript:…` is inert, and
  // `location.replace("javascript:…")` executes — measured in Chrome. A
  // streamed redirect has to be the second one, so it has to check.
  if (!isNavigable(to)) {
    reportRefusedRedirect(to);
    return "";
  }
  // `JSON.stringify` handles quotes and backslashes; `<` is escaped separately
  // because `</script>` inside a string literal still ends the element.
  const js = JSON.stringify(to).replaceAll("<", "\\u003c");
  const attr = to.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  const attribute = nonce === undefined ? "" : ` nonce="${escapeAttribute(nonce)}"`;
  return (
    `<script${attribute}>location.replace(${js})</script>` +
    `<noscript><meta http-equiv="refresh" content="0;url=${attr}"></noscript>`
  );
}

interface RuntimeRequest {
  runtime?: RequestRuntime;
}

interface RequestRuntime {
  node?: NodeRuntime;
}

interface NodeRuntime {
  req?: NodeRequest;
  res?: NodeResponse;
}

interface NodeRequest {
  httpVersionMajor?: number;
}

interface NodeResponse {
  writeEarlyHints?: (hints: EarlyHintsHeaders) => void;
}

interface EarlyHintsHeaders {
  link: string[];
}

/**
 * Node's 103, for a request that carries its Node response over HTTP/2 or
 * later; nothing elsewhere. Browsers act on a 103 only on those versions, and
 * an HTTP/1.1 client that does not expect an interim response may read it as
 * the answer.
 */
function writeEarlyHints(links: readonly string[], request: Request): void {
  const node = (request as RuntimeRequest).runtime?.node;
  if ((node?.req?.httpVersionMajor ?? 1) < 2) return;
  try {
    node?.res?.writeEarlyHints?.({ link: [...links] });
  } catch (error) {
    // A response that has started can no longer take a 103; the `Link` header
    // still carries the hints.
    console.error(error);
  }
}

/**
 * One matched chain's files, from a per-route map, deduplicated in chain order.
 *
 * Outermost first, because that is the order the browser will need them in: a
 * layout's chunk is parsed before the route it wraps. Duplicates are dropped
 * rather than emitted twice — a shared chunk appears in several routes' asset
 * lists by construction.
 *
 * Both per-route maps the build produces have this shape, so both go through
 * here: `routeAssets` for the modulepreloads and `routeCss` for the
 * stylesheets. It was `preloadFiles` while there was only one.
 */
export function chainFiles(
  chain: readonly Route[] | null,
  assets: Readonly<Record<string, readonly string[]>> | undefined,
): string[] {
  if (chain === null || assets === undefined) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const route of chain) {
    for (const file of assets[route.id] ?? []) {
      if (seen.has(file)) continue;
      seen.add(file);
      out.push(file);
    }
  }
  return out;
}

/**
 * The same set, rendered.
 *
 * Still a string for the `document()` template, which is markup rather than a
 * tree and has nowhere to put a tag list. A declared `shellComponent` goes
 * through `<HeadContent />` instead, where the preloads are ordinary members of
 * the one managed list.
 */
export function preloadTags(
  chain: readonly Route[] | null,
  assets: Readonly<Record<string, readonly string[]>> | undefined,
  crossOrigin?: (href: string) => string | undefined,
): string {
  let out = "";
  for (const file of chainFiles(chain, assets)) {
    const cross = crossOrigin?.(file);
    const fetched = cross === undefined ? "" : ` crossorigin="${escapeAttribute(cross)}"`;
    out += `<link rel="modulepreload"${fetched} href="${escapeAttribute(file)}">`;
  }
  return out;
}

/** The `crossorigin` a request's rewritten assets carry, for the helpers handed its options. */
const ASSET_CROSS_ORIGIN = new WeakMap<PageHandlerOptions, (href: string) => string | undefined>();

/** Enough for a URL in an attribute: the four that can end it or open a tag. */
function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/**
 * The hydration handoff for the route context.
 *
 * Only the `beforeLoad` RETURNS travel. The synchronous `context()`s re-run on
 * the client, because they take no I/O and re-running one is cheaper than
 * serializing it — which is TanStack's split too: they carry `__beforeLoadContext`
 * under the wire key `b` and recompute `_ctx` beside it.
 *
 * `encodeSeed` rather than `JSON.stringify`, so the context carries what the
 * hydration seed carries — a `Date`, a `Map`, a cycle — and escapes its own
 * script-breaking content.
 */
export function contextScript(
  url: URL,
  produced: readonly (Record<string, unknown> | undefined)[],
  nonce?: string,
): string {
  if (!produced.some((entry) => entry !== undefined)) return "";
  const payload = encodeSeed({
    href: url.pathname + url.search + url.hash,
    produced,
  });
  const attr = nonce === undefined || nonce === "" ? "" : ` nonce="${escapeAttribute(nonce)}"`;
  return `<script${attr}>window.${ROUTE_CONTEXT_GLOBAL}=${payload}</script>`;
}

/**
 * `transformShell`, or the bytes unchanged.
 *
 * The URL is a PARAMETER rather than something the caller reads off an ambient
 * request, because the dev server needs it and two requests are in flight at
 * once on any real server. A module-level "current request" hands one request's
 * URL to another, for the sake of one string.
 */
async function shellOf(options: PageHandlerOptions, shell: string, url: URL): Promise<string> {
  return options.transformShell === undefined ? shell : await options.transformShell(shell, url);
}

/**
 * A page response, carrying whatever the request drafted.
 *
 * ONE place, because every page answer this handler builds goes through it —
 * the rendered document, the 404, the buffered arm. A merge at each of those
 * would be three places to forget.
 *
 * `status` here is a FALLBACK: `setResponseStatus(403)` from a `beforeLoad` on
 * a page that renders fine is the deliberate case, and the caller's `missing
 * ? 404 : status` still wins when nothing drafted one.
 */
function html(body: string, status: number, extra?: Record<string, string>): Response {
  const draft = peekResponseDraft();
  const response = new Response(body, {
    ...draftedStatus(draft, status),
    headers: { "content-type": "text/html; charset=utf-8", ...extra },
  });
  return applyResponseDraft(response, draft);
}

/**
 * The header a prerenderer reads to decide whether to keep a crawled page.
 *
 * Re-exported rather than declared: `@barqjs/start/protocol` owns it, because
 * the prerenderer is the party that READS it and a second literal here is the
 * shape where the two halves drift apart in silence.
 */
export { PRERENDER_HEADER };

/** Re-exported so a server entry need not reach into the isomorphic one. */
export { HeadContent, Scripts } from "./components.ts";
export {
  type EarlyHint,
  type EarlyHintsEvent,
  type EarlyHintsPhase,
  type LinkHeaderEntry,
  type ResponseLinkHeader,
  serializeEarlyHint,
} from "./early-hints.ts";
export type {
  AssetCrossOrigin,
  CreateTransformAssetsFn,
  TransformAssets,
  TransformAssetsContext,
  TransformAssetsFn,
} from "./assets.ts";

/**
 * What a server entry is, once the build has supplied the parts.
 *
 * All three hang off ONE object because a default export is the only thing a
 * one-line entry can provide, and the build needs all three: `createFetch` for
 * the prerenderer's non-streaming twin, `verifyChains` for the route-action
 * check. As named module exports they had to be written out by hand, which is
 * what made a hand-written entry a transcription of the generated one.
 */
export interface StartHandler {
  readonly fetch: (request: Request) => Promise<Response>;
  readonly createFetch: (
    extra?: Partial<PageHandlerOptions>,
  ) => (request: Request) => Promise<Response>;
  readonly verifyChains: (reachability: Reachability) => Promise<string>;
  /** Code around every request, server functions included: see `createServerEntry`. */
  readonly around?: AroundRequest;
}

/**
 * A server entry that wraps every request the server answers, server
 * functions and WebSocket upgrades as well as pages.
 *
 * For what has to see the request before the router does: routing by host,
 * running the request inside an `AsyncLocalStorage`, a locale middleware that
 * reads the URL and the cookie, a request with cookies stripped, or a change
 * to the response on its way out. The dev server, `serve.js` and a host's
 * `index` entry all apply it the same way.
 *
 * ```ts
 * // src/entry-server.ts
 * import { createServerEntry, createStartHandler } from "@barqjs/router/server";
 *
 * export default createServerEntry(createStartHandler(), (request, next) =>
 *   paraglideMiddleware(request, () => next(request)),
 * );
 * ```
 */
export function createServerEntry(handler: StartHandler, around: AroundRequest): StartHandler {
  return { ...handler, around };
}

/**
 * The whole server entry, as one call.
 *
 * `export default createStartHandler()` is the entire file, generated or
 * hand-written. That is TanStack's shape, whose own default entry names no
 * manifest, no assets and no route tree, and it is why THIS function holds the
 * build artefacts.
 *
 * WHAT IS AND IS NOT A VIRTUAL MODULE HERE. `virtual:barq-route-assets`,
 * `virtual:barq-client-assets` and `virtual:barq-server-fns` are things the
 * build synthesises and no author could write, so they are virtual and they are
 * imported here rather than by an application. `#barq-router-entry` is an ALIAS
 * to the project's own `src/router.ts` — a real file, importing
 * `./routeTree.gen` by a plain relative path. The route table is not hidden
 * behind a specifier only the bundler can resolve; that is theirs too.
 *
 * The imports are DYNAMIC and the handler is built on first request. Two
 * reasons, both load-bearing: this package's own suite imports this module with
 * no Vite plugin anywhere, so a static import would fail to resolve at load; and
 * `clientAssets` is only final after the client build, so reading it at module
 * scope reads the dev placeholder in a production bundle.
 *
 * `chainVerifier`'s own note explains why the check has to run from inside the
 * ssr bundle rather than from a Vite plugin. It still does: `resolve.noExternal`
 * compiles `@barqjs/*` into that bundle, so this module and the registry it asks
 * are the same copy. Being in APPLICATION source was never what made that work.
 */
export function createStartHandler(extra: Partial<PageHandlerOptions> = {}): StartHandler {
  let parts: Promise<PageHandlerOptions> | undefined;
  // MOUNTS every server function the build found. Importing it is what gives
  // each one a URL — without it `/_barq/fn/<id>` 404s for all of them, and
  // `verifyChains` has an empty registry to ask.
  //
  // Offered to the function endpoint as well as awaited below: a call can
  // arrive before any page has been rendered, and it must not find the
  // registry empty because nothing had asked for a page yet.
  let manifest: Promise<unknown> | undefined;
  function mountManifest(): Promise<unknown> {
    // With the project's `src/start.ts`, whose import is what registers the
    // application's global middleware for a call as well as for a page.
    return (manifest ??= Promise.all([
      import("virtual:barq-server-fns"),
      import("#barq-start-entry"),
    ]));
  }
  mountOnDemand(mountManifest);
  function app(): Promise<PageHandlerOptions> {
    parts ??= (async (): Promise<PageHandlerOptions> => {
      const [entry, { routeAssets, routeCss, moduleAssets }, { clientAssets }] = await Promise.all([
        import("#barq-router-entry"),
        import("virtual:barq-route-assets"),
        import("virtual:barq-client-assets"),
      ]);
      await mountManifest();
      return {
        ...(await entryOptions(entry)),
        routeAssets,
        routeCss,
        moduleAssets,
        clientAssets,
        app: (state: RouterState): unknown => renderRoutes(state),
      };
    })();
    return parts;
  }

  function createFetch(
    more: Partial<PageHandlerOptions> = {},
  ): (request: Request) => Promise<Response> {
    let handler: ((request: Request) => Promise<Response>) | undefined;
    return async (request: Request): Promise<Response> => {
      if (handler === undefined) {
        const own = await app();
        handler = createPageHandler({
          ...own,
          ...extra,
          ...more,
          context: layered(own.context, extra.context, more.context),
        });
      }
      return handler(request);
    };
  }

  return {
    fetch: createFetch(),
    createFetch,
    verifyChains: async (reachability) => chainVerifier((await app()).routeTree)(reachability),
  };
}

/**
 * Ask each matched route's functional `ssr` what it wants for this request.
 *
 * Before `beforeLoad`, which is the first thing the answer decides. A route
 * that answers nothing is left to the router's default.
 */
async function decideSsr(
  state: RouterState,
  decisions: Map<string, SsrMode>,
  shell: boolean,
): Promise<void> {
  for (const [depth, route] of untrack(state.chain).entries()) {
    // A shell is the root route and nothing under it: the document every path
    // of a client-rendered application starts from, whichever one was asked for.
    if (shell && route.id !== ROOT_ROUTE_ID) {
      decisions.set(route.id, false);
      continue;
    }
    const decide = route.definition.ssr;
    if (typeof decide !== "function") continue;
    const paramsError = state.paramsErrorAt(depth);
    const searchError = state.searchErrorAt(depth);
    const decided = await decide({
      params:
        paramsError === null
          ? { status: "success", value: untrack(state.params) }
          : { status: "error", error: paramsError },
      search:
        searchError === null
          ? { status: "success", value: untrack(state.validSearch) }
          : { status: "error", error: searchError },
      location: untrack(state.location),
    });
    if (decided !== undefined) decisions.set(route.id, decided);
  }
}

interface RouterEntry {
  readonly config?: RouterConfig;
  readonly getRouter?: () => RouterState | Promise<RouterState>;
}

/**
 * What a project's `src/router.ts` says, as the handler's options.
 *
 * `config` is the whole of it for a project that exports one. A project that
 * exports `getRouter` alone is asked for one router, to read the configuration
 * every request is matched with; that router serves nothing, and what belongs
 * to it alone stays behind.
 */
async function entryOptions(
  entry: RouterEntry,
): Promise<Pick<PageHandlerOptions, "routeTree" | "getRouter" | "context">> {
  if (entry.getRouter === undefined) {
    if (entry.config === undefined) {
      throw new Error(
        "[barq-router] `src/router.ts` exports neither `config` nor `getRouter`, so there is no router to start. " +
          "Export one of them: `export const config = { routeTree }` or `export function getRouter() { return createRouter({ routeTree }); }`.",
      );
    }
    return entry.config;
  }
  if (entry.config !== undefined) return { ...entry.config, getRouter: entry.getRouter };
  const probe = await entry.getRouter();
  const {
    context: _context,
    history: _history,
    dehydrate: _dehydrate,
    hydrate: _hydrate,
    Wrap: _wrap,
    InnerWrap: _innerWrap,
    ...config
  } = probe.config;
  probe.dispose();
  return { ...config, getRouter: entry.getRouter };
}

/** Several contexts as one, each laid over the ones before it. */
function layered(...contexts: readonly (PageContext | undefined)[]): PageContext | undefined {
  const given = contexts.filter((context) => context !== undefined);
  if (given.length < 2) return given[0];
  if (given.every((context) => typeof context !== "function")) return Object.assign({}, ...given);
  return async (request) => {
    const merged: Record<string, unknown> = {};
    for (const context of given) {
      Object.assign(merged, typeof context === "function" ? await context(request) : context);
    }
    return merged;
  };
}

/**
 * Read a render to its end, handing over each chunk as it arrives and whatever
 * was injected between two of them.
 *
 * Nothing is injected ahead of the first chunk: that one is the shell, and a
 * script in front of it would be the first child of the element the client
 * hydrates.
 */
async function relay(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  channel: RenderChannel,
  emit: (chunk: Uint8Array) => void | Promise<void>,
  inject: (markup: string) => void,
): Promise<void> {
  let next = reader.read();
  let injected: Promise<void> | null = null;
  for (;;) {
    const turn = injected === null ? await next : await Promise.race([next, injected]);
    if (turn === undefined) {
      inject(channel.drain());
      injected = channel.waiting();
      continue;
    }
    if (turn.done) return;
    await emit(turn.value);
    inject(channel.drain());
    injected = channel.waiting();
    next = reader.read();
  }
}

/**
 * Split the document around the app's markup and stream the middle.
 *
 * The document function is called once, with an empty body, and the result is
 * cut at the marker — so the head reaches the browser before the first loader
 * has settled, which is the entire point of streaming.
 */
const BODY_MARKER = "<!--barq-body-->";

/**
 * Stop an inner stream, whether or not this wrapper is holding its lock.
 *
 * `ReadableStream.cancel` on a LOCKED stream throws a `TypeError`
 * synchronously, and the window in which the lock is held is the whole body —
 * exactly when a client disconnects. Cancelling through the reader is allowed
 * there; cancelling the stream is right before the reader exists and after it
 * has been released.
 *
 * Both are wrapped anyway. This runs from a host's disconnect handler, and a
 * throw out of one is a throw with nothing above it to catch it: srvx's guard
 * is `.catch()`, which sees a rejected promise and not a synchronous throw.
 */
function cancelStream(
  reader: ReadableStreamDefaultReader<Uint8Array> | null,
  stream: ReadableStream<Uint8Array>,
  reason: unknown,
): void {
  try {
    void (reader === null ? stream.cancel(reason) : reader.cancel(reason))?.catch(() => {});
  } catch {
    /* already cancelled, already errored, or locked by somebody else */
  }
}

/**
 * A JSX shell cannot emit a doctype — it is not an element — so the handler
 * prepends it. TanStack does the same thing for the same reason:
 * `renderRouterToStream` puts `Solid.ssr('<!DOCTYPE html>')` ahead of the tree.
 */
const DOCTYPE = "<!doctype html>";

async function finishStream(
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder,
  channel: RenderChannel,
  answer: () => Response | null,
  nonce: string | undefined,
  tail: string,
  isCancelled: () => boolean,
): Promise<void> {
  if (isCancelled()) return;
  channel.renderFinished();
  await channel.written();
  if (isCancelled()) return;
  const drained = channel.drain();
  if (drained !== "") controller.enqueue(encoder.encode(drained));
  const late = redirectScript(answer(), nonce);
  if (late !== "") controller.enqueue(encoder.encode(late));
  if (tail !== "") controller.enqueue(encoder.encode(tail));
  controller.close();
}

function wrapStream(
  stream: ReadableStream<Uint8Array>,
  options: PageOptions,
  chain: readonly Route[] | null,
  url: URL,
  /** Runs when the body is finished or abandoned — never before. */
  done: () => void,
  /** What a loader threw, read AFTER the render — see `redirectScript`. */
  answer: () => Response | null,
  /** The route-context handoff, which goes in the head like the preloads. */
  context: string,
  channel: RenderChannel,
): ReadableStream<Uint8Array> {
  const document = documentOf(options, {
    body: BODY_MARKER,
    seed: "",
    chain,
    // Before the shell flushes, which is the only moment it is worth anything:
    // the tags have to reach the browser ahead of the markup that needs them.
    preload: preloadTags(chain, options.routeAssets, ASSET_CROSS_ORIGIN.get(options)),
    context,
    url,
  });
  const cut = document.indexOf(BODY_MARKER);
  if (cut === -1) {
    throw new Error(
      "[barq-router] The `document` function did not put its `body` argument in the markup it returned, so the page would be sent without the application. " +
        "Include `parts.body` in the string that `document(parts)` returns.",
    );
  }
  const head = document.slice(0, cut);
  const tail = document.slice(cut + BODY_MARKER.length);

  const encoder = new TextEncoder();
  // HELD FOR `cancel`, which is the whole of the fix below.
  let reading: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let cancelled = false;
  let completed = false;
  function doneOnce(): void {
    if (completed) return;
    completed = true;
    channel.renderFinished();
    done();
  }
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      function inject(markup: string): void {
        if (!cancelled && markup !== "") controller.enqueue(encoder.encode(markup));
      }
      try {
        const shell = await shellOf(options, head, url);
        if (cancelled) return;
        controller.enqueue(encoder.encode(shell));
        const reader = stream.getReader();
        reading = reader;
        try {
          await relay(
            reader,
            channel,
            (chunk) => {
              if (!cancelled) controller.enqueue(chunk);
            },
            inject,
          );
        } finally {
          reading = null;
          reader.releaseLock();
        }
        await finishStream(
          controller,
          encoder,
          channel,
          answer,
          options.nonce,
          tail,
          () => cancelled,
        );
      } finally {
        doneOnce();
      }
    },
    cancel(reason) {
      // The client went away. Cancelling the inner stream is what stops the
      // render doing work nobody will read — on Lambda a stream that is not
      // cancelled is billed for its full duration.
      //
      // THE READER, NOT THE STREAM, and the difference killed the dev server.
      // `start` takes a reader and holds it for the whole body, so the inner
      // stream is LOCKED for exactly the window a disconnect happens in — and
      // `ReadableStream.cancel` on a locked stream throws a `TypeError`
      // SYNCHRONOUSLY. srvx calls this from `nodeRes.on("close")` and guards it
      // with `.catch()`, which sees a rejected promise and not a sync throw, so
      // the error reached the top and took the process with it:
      // `ERR_INVALID_STATE` out of `ServerResponse.emit`, twice in one session.
      // Cancelling through the reader is allowed while it holds the lock.
      cancelled = true;
      cancelStream(reading, stream, reason);
      doneOnce();
    },
  });
}

/**
 * The route→action chain check, as the SERVER ENTRY exposes it to the build.
 *
 * WHY IT LIVES ON THE ENTRY. The check needs two things at once: the route
 * definitions with their `middleware` CLOSURES, and the registry those reachable
 * ids resolve against. Both exist only inside the built ssr bundle —
 * `resolve.noExternal` compiles `@barqjs/*` into it, so a Vite plugin importing
 * `@barqjs/start/server` would be asking a second, empty registry — and
 * `environment.runner` is a DEV environment's API, so `buildEnd` cannot run app
 * code either. What the build CAN do is import the bundle it just wrote, which
 * is what the prerenderer already does. So the entry exports this, and the build
 * calls it with the module-graph fact only the build has.
 *
 * Returns a report, or `""` when every reachable action carries its route's
 * chain. The caller decides whether that fails the build.
 */
export function chainVerifier(
  routeTree: readonly AnyRouteDefinition[],
): (reachability: Reachability) => Promise<string> {
  return async (reachability) => {
    const reports: string[] = [];
    const violations = await verifyRouteChains({ routeTree, reachability, lookup: mountedFn });
    if (violations.length > 0) reports.push(describeViolations(violations));
    // A SECOND question, over every mounted function rather than the reachable
    // ones: the compiler carries a chain into every exported function's client
    // stub, so a bare closure leaks whether or not a route can reach it.
    const unbuilt = verifyClientChains(mounted(), mountedFn);
    if (unbuilt.length > 0) reports.push(describeUnbuilt(unbuilt));
    return reports.join("\n\n");
  };
}

/**
 * Render the document: the root route's `shellComponent` around the matched chain.
 *
 * The shell is a component and the document is JSX, which is TanStack's
 * `shellComponent` and which replaces the string `document()` this had before.
 * What that buys is not tidiness: a template with six parts to place in the
 * right order had already grown one ordering trap — a document that shipped its
 * own `<title>` ahead of the route's made every route's title inert, because
 * `document.title` is the first title in tree order.
 */
export function renderShell(
  state: RouterState,
  shell: ((props: ShellProps) => unknown) | undefined,
  assets: HeadAssets,
): unknown {
  function body(): unknown {
    return renderRoutes(state);
  }
  if (shell === undefined) return body();
  // THE CHILDREN ARE BUILT FIRST, and the shell is wrapped around the result.
  //
  // `<head>` comes before `<body>` in the shell's own markup, so a shell that
  // built its head first serialised it before the routes had rendered — and
  // anything the routes REGISTER while rendering was therefore missing from it.
  // Measured on the reference application: `<style id="_goober">` shipped one
  // of the twenty-one classes the body used and none of the global rules, so
  // the first paint was unstyled and the page flashed white until the client
  // regenerated the sheet. A runtime CSS-in-JS sheet is the case that makes
  // this visible; it is true of anything a route registers during construction.
  //
  // React's server integrations invert the same way and for the same reason:
  // render the app, then build the document around what it produced.
  //
  // WHAT THIS COSTS is the one thing worth naming: a context the SHELL provides
  // no longer wraps the routes, because they are constructed before it runs.
  // `<HeadContent />` is unaffected, and so is `useLocation()`: both contexts
  // are provided HERE, outside the shell, rather than by it. A shell that wants
  // to provide something to the routes has to do it in the ROOT ROUTE's
  // component, which is where a layout's providers belong anyway.
  //
  // `RouterContext` is outside the shell because the shell renders `<html>`,
  // and `lang` and `dir` are the attributes every localised application has to
  // set there. It reads the same state `renderRoutes` provides at depth 0, so
  // the two cannot disagree.
  const build: () => unknown = () => {
    const rendered = body();
    return shell({ children: () => rendered });
  };
  return provide(HeadAssetsContext, cell(assets), () => provide(RouterContext, cell(state), build));
}

/**
 * The title a streamed page's function heads give it once their loaders have
 * settled, as the patch that sets it, or `""`.
 *
 * The title alone: `<head>` is hydrated, and a tag the patch added would stand
 * where the client's head expects none. The client's own head brings the rest
 * when it renders with the same data.
 */
async function lateTitle(
  state: RouterState,
  projected: readonly ProjectedRoute[],
  params: Readonly<Record<string, string>>,
  session: symbol,
  nonce: string | undefined,
): Promise<string> {
  const matches = await Promise.all(
    projected.map(async ({ route, ssr }) => ({
      params,
      loaderData:
        ssr && typeof route.definition.head === "function"
          ? await settleLoader(state, route, params, session)
          : undefined,
      definition: route.definition as never,
    })),
  );
  const assets = await projectHead(matches, { nonce, onError: (error) => console.error(error) });
  const title = resolveHead(assets, { nonce }).find((tag) => tag.tag === "title");
  if (title === undefined) return "";
  const ops = [{ k: "title", t: "title", a: {}, c: title.children ?? "" }];
  return `${HEAD_SNIPPET}window.__BARQ_HEAD__(${JSON.stringify(ops).replaceAll("<", "\\u003c")})`;
}

/**
 * Settle one route's loader, inside the session the render will use.
 *
 * `settle(session)` is the primitive and the session argument is the whole
 * reason this works: it waits for the fetches attributed to THIS request and
 * not for whatever else the process has in flight. A poll loop was the first
 * spelling and it was wrong twice over — it burns wall clock in 5 ms steps, and
 * it cannot tell "still loading" from "settled to undefined".
 *
 * The read is BLOCKING (`dataFor(…, true)`): on the string backend a `latest()`
 * read of a cold cell answers `undefined` rather than parking, so a non-blocking
 * read would start nothing and settle nothing.
 */
async function settleLoader(
  state: RouterState,
  route: Route,
  params: Readonly<Record<string, string>>,
  session: symbol,
): Promise<unknown> {
  // Named for exactly as long as the read takes. The wait below yields to
  // every other request in the process, and a session still named across it
  // is the one their declarations would be filed under.
  const restore = setAsyncSession(session);
  let loaded: () => unknown;
  try {
    loaded = state.dataFor(route, params, true);
    try {
      loaded();
    } catch {
      // `NotReadyError` is the point: the read STARTED the fetch. Anything else a
      // cold cell throws is the loader's own failure, which the render will throw
      // again with a boundary to catch it — swallowing it here is what keeps this
      // from turning a route error into a request error.
    }
  } finally {
    setAsyncSession(restore);
  }
  await settle(session);
  try {
    return loaded();
  } catch {
    // Still not ready, or failed. The head goes without it rather than the
    // request failing over a title.
    return undefined;
  }
}

/**
 * The root route's `shellComponent`, or `undefined` for a table with no shell.
 *
 * Only the root's is looked at, and the generator only emits one there:
 * `shellComponent` renders `<html>`, so a nested route declaring one would be a
 * second document inside the first.
 */
function shellComponentOf(
  routes: readonly AnyRouteDefinition[],
): ((props: ShellProps) => unknown) | undefined {
  const declared = (routes[0] as ShellDeclaration | undefined)?.shellComponent;
  return typeof declared === "function" ? (declared as (props: ShellProps) => unknown) : undefined;
}

/** `document()`, refused rather than defaulted when a table declares neither. */
function documentOf(options: PageHandlerOptions, parts: DocumentParts): string {
  if (options.document !== undefined) return options.document(parts);
  throw new Error(
    "[barq-router] The root route declares no `shellComponent` and no `document` option was passed, so there is no HTML document to render the page into. " +
      "Add a shell to `__root.tsx`: `createRootRoute({ shellComponent: (props) => <html><head><HeadContent /></head><body>{props.children}<Scripts /></body></html> })`.",
  );
}

/**
 * The hydration seed, placed just before `</body>`.
 *
 * The ONE splice left, and it is in framework code rather than in a contract an
 * application has to satisfy. It cannot be a component: `renderPage` produces
 * the seed BY rendering, so nothing rendered during that render can emit it.
 * TanStack has the same seam and answers it the same way — their stream
 * transform holds everything from `</body>` so router scripts land before it.
 */
function withSeed(document: string, seed: string): string {
  if (seed === "") return document;
  const at = document.lastIndexOf("</body>");
  return at === -1 ? document + seed : document.slice(0, at) + seed + document.slice(at);
}

/**
 * Is this a crawler? `isbot`, which is what TanStack uses for the same decision.
 *
 * A bot gets the buffered arm: the whole page, with every loader settled, so a
 * route whose `head` reads `loaderData` produces the title the crawler indexes.
 */
function isCrawler(request: Request, options: PageHandlerOptions): boolean {
  const decide = options.bufferForCrawlers ?? true;
  if (decide === false) return false;
  if (typeof decide === "function") return decide(request);
  return isbot(request.headers.get("user-agent"));
}

/**
 * A streamed document that the SHELL produced, so there is nothing to wrap.
 *
 * `wrapStream`'s whole job was to cut a `document()` template in two and put the
 * body between the halves. A shell renders the document itself, so the stream is
 * already the response — this only appends what has to come after it.
 *
 * KNOWN LIMIT, and it is the one thing TanStack does that this does not: their
 * transform holds every byte from `</body>` so a boundary's swap script lands
 * inside the body. Here a swap that resolves after the render has walked past
 * `</body>` is emitted after `</html>`. Every browser tolerates it — React,
 * Solid and SvelteKit all ship it — and it is a transform's worth of work to
 * fix, so it is stated rather than hidden.
 */
function shellStream(
  stream: ReadableStream<Uint8Array>,
  options: PageOptions,
  url: URL,
  done: () => void,
  answer: () => Response | null,
  channel: RenderChannel,
  /** The shell up to `</body>`, given the entry and the route context it carries. */
  finishShell: (shell: string) => string,
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  let first = true;
  // Everything from `</body>` onward, HELD until the stream is finished.
  //
  // The shell is one chunk and it is a whole document, so piping it straight
  // through put every `<template>`, every swap script and every seed AFTER
  // `</html>`. Browsers reparent that into the body and it renders, which is why
  // it survived — but it is not a document, and it is the one thing `wrapStream`
  // has always got right for the `document()` path: it splits at its body marker
  // and emits the tail last. This is the same rule for the JSX shell.
  //
  // TanStack does it too, and says why:
  // `router-core/src/ssr/transformStreamWithRouter.ts` — "captured bytes from
  // `</body>` onward; must stay behind router scripts", and "router HTML would
  // put scripts after `</body>` or drop them silently".
  //
  // Not a growing buffer: what is held is a SUFFIX of the shell — `</body></html>`
  // and whatever the shell put between them — captured once and never appended to.
  let tail = "";
  let reading: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let cancelled = false;
  let completed = false;
  function doneOnce(): void {
    if (completed) return;
    completed = true;
    channel.renderFinished();
    done();
  }
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      function inject(markup: string): void {
        if (!cancelled && markup !== "") controller.enqueue(encoder.encode(markup));
      }
      async function forward(value: Uint8Array): Promise<void> {
        if (cancelled) return;
        if (!first) {
          controller.enqueue(value);
          return;
        }
        first = false;
        let head = DOCTYPE + new TextDecoder().decode(value);
        if (options.transformShell !== undefined) {
          head = await options.transformShell(head, url);
          if (cancelled) return;
        }
        // The LAST one: a `</body>` inside the page's own text is escaped,
        // but a shell is free to contain more than one element that ends in
        // one, and the document's is the final.
        const cut = head.lastIndexOf("</body>");
        if (cut !== -1) {
          tail = head.slice(cut);
          head = head.slice(0, cut);
        }
        controller.enqueue(encoder.encode(finishShell(head)));
      }
      try {
        if (cancelled) return;
        const reader = stream.getReader();
        reading = reader;
        try {
          await relay(reader, channel, forward, inject);
        } finally {
          reading = null;
          reader.releaseLock();
        }
        await finishStream(
          controller,
          encoder,
          channel,
          answer,
          options.nonce,
          tail,
          () => cancelled,
        );
      } finally {
        doneOnce();
      }
    },
    cancel(reason) {
      cancelled = true;
      // Through the READER while one holds the lock — see `wrapStream`.
      cancelStream(reading, stream, reason);
      doneOnce();
    },
  });
}
