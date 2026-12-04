/** The service worker, at the preview origin's root so its scope is the whole origin. */
export const PREVIEW_WORKER = "/preview-sw.js";
/** The page script every served HTML document loads first. */
export const PREVIEW_CLIENT = "/preview-client.js";
/** What the preview origin answers for any page while its worker has no host to ask. */
export const PREVIEW_BOOT = "/preview.html";
/**
 * esbuild's wasm binary, of the version this package builds with, which the
 * host loads across origins as `previewServer`'s `wasmURL`. Served from here
 * so that no bundler has to be taught to emit a `.wasm` file as a URL.
 */
export const PREVIEW_COMPILER = "/esbuild.wasm";

/** The origin's own files, which the worker leaves to the network. */
export const PREVIEW_RESERVED: readonly string[] = [
  PREVIEW_WORKER,
  PREVIEW_CLIENT,
  PREVIEW_BOOT,
  PREVIEW_COMPILER,
];

/** One request the preview page or one of its workers made to its own origin. */
export interface PreviewRequest {
  /** Path and query: `/src/App.tsx?raw`. */
  url: string;
  method: string;
  /** `Request.destination`: `document`, `iframe`, `script`, `worker`, `style`, `image`, or `""` for `fetch`. */
  destination: string;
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
/** The host's answer to `ConnectMessage`, carrying the port; the page passes it on to its worker. */
export interface PortMessage {
  type: "barq-preview:port";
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
/** The worker lost its port and asks its pages for another. */
export interface ReconnectMessage {
  type: "barq-preview:reconnect";
}

export interface Typed {
  type: string;
}

export function isMessage<T extends Typed>(data: unknown, type: T["type"]): data is T {
  return typeof data === "object" && data !== null && (data as Partial<Typed>).type === type;
}
