/** The service worker, at the preview origin's root so its scope is the whole origin. */
export const PREVIEW_WORKER = "/preview-sw.js";
/** The page script every served HTML document loads first. */
export const PREVIEW_CLIENT = "/preview-client.js";
/** The script every worker the preview serves loads first: its console, for the host. */
export const PREVIEW_WORKER_CLIENT = "/preview-worker-client.js";
/** What the preview origin answers for any page while its worker has no host to ask. */
export const PREVIEW_BOOT = "/preview.html";
/**
 * esbuild's wasm binary, of the version this package builds with, which the
 * host loads across origins as `previewServer`'s `wasmURL`. Served from here
 * so that no bundler has to be taught to emit a `.wasm` file as a URL.
 */
export const PREVIEW_COMPILER = "/esbuild.wasm";
/**
 * React Fast Refresh's registration transform, Babel with React's own
 * plugin, as a classic worker script the host starts from a blob: what
 * `previewServer`'s `refreshURL` loads.
 */
export const PREVIEW_REFRESH = "/preview-refresh.js";
/**
 * The preview's test runner, an ES module: what a test imports as `vitest`
 * or `bun:test`, and what runs a test file in a worker and reports it.
 */
export const PREVIEW_TESTS = "/preview-tests.js";
/** The page `previewTests` frames, which starts a worker for each test file it runs. */
export const PREVIEW_TESTS_PAGE = "/@tests/runner.html";
/** The worker that page starts: it imports one test file and runs it. */
export const PREVIEW_TESTS_WORKER = "/@tests/worker.js";

/**
 * The global a page's hook keeps React Fast Refresh's runtime under, which a
 * refreshed module's first line reads: `Symbol.for(PREVIEW_REFRESH_KEY)`.
 */
export const PREVIEW_REFRESH_KEY = "barq-preview:refresh";
/** The global a realm's hook keeps `import.meta.hot`'s factory under. */
export const PREVIEW_HOT_KEY = "barq-preview:hot";
/**
 * The global a realm's hook keeps its `PreviewBridge` under, which code the
 * playground serves into the preview (a provider, a host package) reads:
 * `globalThis[Symbol.for(PREVIEW_BRIDGE_KEY)]`.
 */
export const PREVIEW_BRIDGE_KEY = "barq-preview:bridge";

/**
 * What a page or worker of the preview has of its playground: the adapter's
 * services, called over the realm's console port. A value crosses by
 * structured clone, so functions and class identities do not.
 */
export interface PreviewBridge {
  /** Calls a service of the playground's adapter; rejects with the error it threw. */
  call(service: string, args?: unknown): Promise<unknown>;
}

/** The origin's own files, which the worker leaves to the network. */
export const PREVIEW_RESERVED: readonly string[] = [
  PREVIEW_WORKER,
  PREVIEW_CLIENT,
  PREVIEW_WORKER_CLIENT,
  PREVIEW_BOOT,
  PREVIEW_COMPILER,
  PREVIEW_REFRESH,
  PREVIEW_TESTS,
];

/** One request the preview page or one of its workers made to its own origin. */
export interface PreviewRequest {
  /** Path and query: `/src/App.tsx?raw`. */
  url: string;
  method: string;
  /** `Request.destination`: `document`, `iframe`, `script`, `worker`, `style`, `image`, or `""` for `fetch`. */
  destination: string;
  /**
   * `Request.mode`. A module script is fetched as `cors` and a classic one as
   * `no-cors`, which is how a script's response knows whether it may use
   * `import.meta`; absent means a module.
   */
  mode?: string;
  headers: Readonly<Record<string, string>>;
  body?: ArrayBuffer;
}

export interface PreviewResponse {
  status: number;
  headers: Readonly<Record<string, string>>;
  body: string | ArrayBuffer;
}

/** Between the service worker and the host, over the port a preview page handed over. */
export interface RequestMessage {
  type: "request";
  id: number;
  request: PreviewRequest;
}
export interface ResponseMessage {
  type: "response";
  id: number;
  response: PreviewResponse;
}
/** The host is going: the worker stops sending on this port. */
export interface ClosedMessage {
  type: "closed";
}

/** A preview page asks the window that framed or opened it for a port to the host. */
export interface ConnectMessage {
  type: "barq-preview:connect";
}
/**
 * The host's answer to `ConnectMessage`, carrying the port; the page passes it
 * on to its worker with the workers it was told it started, whose requests go
 * through the same port.
 */
export interface PortMessage {
  type: "barq-preview:port";
  /** Client ids of the page's workers, from `WorkerClientMessage`s. */
  workers?: readonly string[];
}
/** The service worker took the page's port: the page's next load goes through it. */
export interface AdoptedMessage {
  type: "barq-preview:adopted";
}
/**
 * The service worker tells a page the client id of a worker it started, so the
 * page can name it when it hands over a port again after the service worker
 * restarted and forgot whose the worker is.
 */
export interface WorkerClientMessage {
  type: "barq-preview:worker";
  id: string;
}
/** A preview page's address changed. */
export interface LocationMessage {
  type: "barq-preview:location";
  url: string;
  kind: "load" | "push" | "replace" | "pop";
}
/** The host moves a preview page, as a browser's buttons and address bar do. */
export type NavigateMessage =
  | { type: "barq-preview:navigate"; action: "back" | "forward" | "reload" }
  | { type: "barq-preview:navigate"; action: "go"; url: string };
/** The worker lost a page's port, or never had it, and asks the page for another. */
export interface ReconnectMessage {
  type: "barq-preview:reconnect";
}

/** A preview page asks the window that framed or opened it for a port to send its console over. */
export interface HelloMessage {
  type: "barq-preview:hello";
  /** Where the page is: `/about?tab=1`. */
  url: string;
  /** The build the page was served from; absent on a page the build did not serve. */
  revision?: number;
}
/** The host's answer to `HelloMessage`, carrying the page's console port. */
export interface ConsolePortMessage {
  type: "barq-preview:console";
}
/** A worker's hook asks the page or worker that started it for a console port. */
export interface WorkerHelloMessage {
  type: "barq-preview:worker-hello";
}

/** One frame of a stack as the preview's realm wrote it, before source maps. */
export interface RawFrame {
  fn?: string;
  /** The script's URL as the browser has it: `http://127.0.0.1:4701/src/App.tsx`. */
  url: string;
  line: number;
  column: number;
}

export type RemoteSubtype =
  | "array"
  | "map"
  | "set"
  | "error"
  | "date"
  | "regexp"
  | "promise"
  | "function"
  | "node"
  | "typedarray"
  | "arraybuffer";

/** A run of a `%c` format, from `at` in its string: the CSS the page gave it. */
export interface RemoteStyle {
  at: number;
  css: string;
}

export interface RemoteString {
  kind: "string";
  text: string;
  /** A `%c` format's runs. */
  styles?: readonly RemoteStyle[];
}

export interface RemotePrimitive {
  kind: "number" | "boolean" | "bigint" | "undefined" | "null" | "symbol" | "accessor";
  text: string;
}

export interface RemoteObject {
  kind: "object";
  ref: number;
  className: string;
  subtype?: RemoteSubtype;
  /** `Array(3)`, `Map(2)`, `TypeError: x is undefined`, `<div id="root">`, `ƒ add(a, b)`. */
  description: string;
  preview?: RemotePreview;
  size?: number;
  /** An error's own stack. */
  stack?: readonly RawFrame[];
}

/**
 * A value of the preview's realm as the host sees it. An object is a handle
 * (`ref`) into a table the page keeps, with a preview one level deep; its
 * properties are read when the host asks, so what is opened is the value as
 * it is then, as in a browser's devtools. `ref` is 0 for an object seen only
 * inside another's preview.
 */
export type RemoteValue = RemoteString | RemotePrimitive | RemoteObject;

export interface RemotePreview {
  entries: readonly RemoteEntry[];
  /** More entries than the preview holds. */
  overflow: boolean;
}

export interface RemoteEntry {
  key: string;
  value: RemoteValue;
}

export type ConsoleLevel = "log" | "info" | "warn" | "error" | "debug";

export interface GroupAction {
  action: "start" | "startCollapsed" | "end";
}

export interface ConsoleEvent {
  type: "console";
  time: number;
  level: ConsoleLevel;
  /** The console method: `log`, `table`, `assert`, `trace`, `group`, `count`, ... */
  method: string;
  args: readonly RemoteValue[];
  /** How many leading `args` a format string made: drawn together, with no space between. */
  joined?: number;
  group?: GroupAction;
  /** The caller's frames, the hook's own left out. */
  stack?: readonly RawFrame[];
  table?: RemoteTable;
}

export interface ExceptionEvent {
  type: "exception";
  time: number;
  kind: "error" | "unhandledrejection" | "resource";
  value: RemoteValue;
  stack?: readonly RawFrame[];
}

/** A worker this realm started, whose console comes over the port sent with it. */
export interface WorkerContextEvent {
  type: "context";
  kind: "worker";
  url: string;
  name?: string;
}

/**
 * The answer to a request over a console port, either way: to the host's
 * `properties` or `evaluate`, or to a realm's `call`.
 */
export interface Reply {
  type: "reply";
  id: number;
  value?: unknown;
  error?: string;
}

/** A realm calls a service of the playground's adapter. */
export interface CallEvent {
  type: "call";
  id: number;
  service: string;
  args?: unknown;
}

export interface ClearEvent {
  type: "clear";
}

/**
 * How a realm took a hot update: applied in place, or it needs the page
 * loaded again, which the host does so that it knows the load was a reload
 * for a change. A worker cannot take an update in place.
 */
export type HotEvent =
  | { type: "hot"; status: "updated"; revision: number; modules: readonly string[] }
  | { type: "hot"; status: "failed"; revision: number; message: string }
  | { type: "hot"; status: "reload"; revision: number; reason: string };

/** What a page or worker's realm sends the host, over its console port. */
export type ContextEvent =
  | ConsoleEvent
  | ExceptionEvent
  | ClearEvent
  | WorkerContextEvent
  | Reply
  | CallEvent
  | HotEvent;

export interface RemoteTableRow {
  key: string;
  cells: Readonly<Record<string, RemoteValue>>;
}

export interface RemoteTable {
  columns: readonly string[];
  rows: readonly RemoteTableRow[];
}

/** Own properties of a handle, the most `PROPERTY_LIMIT` of them. */
export interface RemoteProperties {
  entries: readonly RemoteEntry[];
  /** How many more there were. */
  overflow: number;
}

export interface EvaluatedValue {
  value: RemoteValue;
  thrown?: undefined;
}

export interface EvaluateThrew {
  thrown: RemoteValue;
  stack?: readonly RawFrame[];
}

export type EvaluateResult = EvaluatedValue | EvaluateThrew;

/** A minimal overlay a preview in a tab of its own draws, as no playground is drawn over it. */
export interface OverlayContent {
  title: string;
  message: string;
  frames: readonly string[];
}

/** What the host asks of a page or worker's realm over its console port. */
export interface PropertiesCommand {
  type: "properties";
  id: number;
  ref: number;
}

export interface EvaluateCommand {
  type: "evaluate";
  id: number;
  expression: string;
}

/** Forget handles; every one when `refs` is absent. */
export interface ReleaseCommand {
  type: "release";
  refs?: readonly number[];
}

export interface OverlayCommand {
  type: "overlay";
  content: OverlayContent | undefined;
}

/**
 * A build the page did not load: the files it changed, by URL path
 * (`/src/App.tsx`), and who imports each module above them, so a realm finds
 * the modules that accept the change. `reload` says why only loading the page
 * again can take it: its HTML or its dependencies changed.
 */
export interface PreviewUpdate {
  revision: number;
  files: readonly string[];
  /** Every module importing a changed one, directly or not, and the modules importing it. */
  importers: Readonly<Record<string, readonly string[]>>;
  /** Modules nothing imports any more. */
  pruned: readonly string[];
  reload?: string;
}

export interface UpdateCommand {
  type: "update";
  update: PreviewUpdate;
}

export type ContextCommand =
  | PropertiesCommand
  | EvaluateCommand
  | ReleaseCommand
  | OverlayCommand
  | UpdateCommand
  | Reply;

export interface Typed {
  type: string;
}

export function isMessage<T extends Typed>(data: unknown, type: T["type"]): data is T {
  return typeof data === "object" && data !== null && (data as Partial<Typed>).type === type;
}
