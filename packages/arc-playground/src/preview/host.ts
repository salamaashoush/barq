import { type PreviewService, answerRoute, routeOf } from "./adapter.ts";
import {
  type ClosedMessage,
  type ConnectMessage,
  type ConsolePortMessage,
  type HelloMessage,
  type LocationMessage,
  type NavigateMessage,
  type PortMessage,
  type PreviewResponse,
  type RequestMessage,
  type ResponseMessage,
  isMessage,
} from "./protocol.ts";
import type { PreviewServer } from "./server.ts";
import { type PreviewSession, previewSession } from "./session.ts";

/** One request a preview made to its own origin, and how the host answered it. */
export interface PreviewNetworkEvent {
  id: number;
  method: string;
  /** Path and query: `/@deps/react@19.2.0/index.js`. */
  url: string;
  /** `Request.destination`: `script`, `worker`, `style`, `image`, `document`, or `""` for `fetch`. */
  destination: string;
  status: number;
  /** When it was asked, in milliseconds since the epoch. */
  start: number;
  /** How long the host took to answer, in milliseconds. */
  duration: number;
  /** The body's length in bytes. */
  size: number;
  /**
   * `deps` for a prebundled npm module, `npm` for a package's file as
   * published, `route` for what one of the adapter's routes answered, and
   * `workspace` for the rest.
   */
  source: "deps" | "npm" | "route" | "workspace";
}

const encoder = new TextEncoder();

function sourceOf(url: string): PreviewNetworkEvent["source"] {
  if (url.startsWith("/@deps/")) return "deps";
  if (url.startsWith("/@npm/")) return "npm";
  return "workspace";
}

/**
 * A preview frame's `sandbox`. The frame is on its own origin, so
 * `allow-same-origin` gives it that origin and nothing of the playground's;
 * without `allow-top-navigation` it cannot take the playground's tab away.
 */
export const PREVIEW_SANDBOX = [
  "allow-scripts",
  "allow-same-origin",
  "allow-forms",
  "allow-modals",
  "allow-popups",
  "allow-popups-to-escape-sandbox",
  "allow-downloads",
].join(" ");

export interface PreviewHostOptions {
  server: PreviewServer;
  /** The preview origin: `http://127.0.0.1:4701`, or `https://preview.example.com`. */
  origin: string;
  /** A preview page's address changed: loaded, `pushState`, `replaceState`, back or forward. */
  onLocation?: (url: string, kind: "load" | "push" | "replace" | "pop", page: Window) => void;
  /**
   * A preview page loaded and asked for a console port: its console, its
   * workers' and its uncaught errors come over the session. Without it, the
   * page's console reaches only the browser's own devtools.
   */
  onSession?: (session: PreviewSession) => void;
  /** A request the preview made was answered. */
  onNetwork?: (event: PreviewNetworkEvent) => void;
  /**
   * The pages this host answers. Several hosts may serve one window, each
   * answering the pages it owns, such as a frame of its own; a page no host
   * owns goes to the first host given no `owns`. @default every page
   */
  owns?: (page: Window) => boolean;
  /** Services its pages and their workers call besides the adapter's, which they win over. */
  services?: Readonly<Record<string, PreviewService>>;
}

interface Registered {
  origin: string;
  owns: ((page: Window) => boolean) | undefined;
  hear: (event: MessageEvent<unknown>, page: Window) => void;
}

/** Every host of this window, in the order they started: one listener answers for all. */
const registered: Registered[] = [];

function dispatch(event: MessageEvent<unknown>): void {
  const page = event.source as Window | null;
  if (page === null) return;
  const mine = registered.filter((one) => one.origin === event.origin);
  const host =
    mine.find((one) => one.owns?.(page) === true) ?? mine.find((one) => one.owns === undefined);
  host?.hear(event, page);
}

function register(host: Registered): () => void {
  if (registered.length === 0) window.addEventListener("message", dispatch);
  registered.push(host);
  return () => {
    const at = registered.indexOf(host);
    if (at !== -1) registered.splice(at, 1);
    if (registered.length === 0) window.removeEventListener("message", dispatch);
  };
}

/**
 * Lets preview pages framed or opened by this window reach `server`. A page of
 * the preview origin asks its parent, or the window that opened it, for a
 * port; it hands the port to its service worker, which sends every request
 * the page makes to its own origin through it. Each page load also asks for a
 * console port, which becomes a `PreviewSession`. Only messages from `origin`
 * are heard. Returns the way to stop, which closes every port.
 *
 * The server's adapter answers the paths its routes name, before the
 * workspace, and the service calls each page and worker makes.
 *
 * Each build the server serves after a page loaded goes to that page as a hot
 * update. When the page, or one of its workers, cannot take it in place, the
 * page is loaded again, and its next session is marked `reloaded`; so is a
 * page that loaded from a build older than the latest.
 */
export function hostPreview(options: PreviewHostOptions): () => void {
  const origin = new URL(options.origin).origin;
  const ports = new Map<Window, MessagePort>();
  const sessions = new Map<Window, PreviewSession>();
  /** Pages this host loaded again for an update, whose next session is a reload. */
  const reloading = new Set<Window>();
  let requests = 0;

  function reload(page: Window): void {
    reloading.add(page);
    const message: NavigateMessage = { type: "barq-preview:navigate", action: "reload" };
    page.postMessage(message, origin);
  }

  function serve(port: MessagePort): void {
    port.addEventListener("message", (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (!isMessage<RequestMessage>(data, "request")) return;
      const id = data.id;
      const request = data.request;
      const start = Date.now();
      const route = routeOf(options.server.adapter?.routes, request.url);
      function send(response: PreviewResponse): void {
        const size =
          typeof response.body === "string"
            ? encoder.encode(response.body).byteLength
            : response.body.byteLength;
        const message: ResponseMessage = { type: "response", id, response };
        port.postMessage(message, typeof response.body === "string" ? [] : [response.body]);
        options.onNetwork?.({
          id: ++requests,
          method: request.method,
          url: request.url,
          destination: request.destination,
          status: response.status,
          start,
          duration: Date.now() - start,
          size,
          source: route === undefined ? sourceOf(request.url) : "route",
        });
      }
      const answered =
        route === undefined ? options.server.respond(request) : answerRoute(route, origin, request);
      answered.then(send, (error: unknown) =>
        send({
          status: 500,
          headers: { "content-type": "text/plain; charset=utf-8" },
          body: error instanceof Error ? error.message : String(error),
        }),
      );
    });
    port.start();
  }

  function hear(event: MessageEvent<unknown>, page: Window): void {
    if (isMessage<ConnectMessage>(event.data, "barq-preview:connect")) {
      for (const [one, port] of ports) {
        if (one === page || one.closed) {
          port.close();
          ports.delete(one);
        }
      }
      const channel = new MessageChannel();
      serve(channel.port1);
      ports.set(page, channel.port1);
      const reply: PortMessage = { type: "barq-preview:port" };
      page.postMessage(reply, origin, [channel.port2]);
      return;
    }
    const data = event.data;
    if (isMessage<HelloMessage>(data, "barq-preview:hello")) {
      for (const [one, session] of sessions) {
        if (one === page || one.closed) {
          session.close();
          sessions.delete(one);
        }
      }
      const channel = new MessageChannel();
      const services =
        options.services === undefined
          ? options.server.adapter?.services
          : { ...options.server.adapter?.services, ...options.services };
      const session = previewSession(channel.port1, page, data.url, {
        reloaded: reloading.delete(page),
        ...(services === undefined ? {} : { services }),
      });
      sessions.set(page, session);
      session.listen((sent) => {
        if (sent.type === "hot" && sent.status === "reload") reload(page);
      });
      options.onSession?.(session);
      const reply: ConsolePortMessage = { type: "barq-preview:console" };
      page.postMessage(reply, origin, [channel.port2]);
      if (data.revision !== undefined && data.revision < options.server.status().revision) {
        reload(page);
      }
      return;
    }
    if (isMessage<LocationMessage>(data, "barq-preview:location")) {
      options.onLocation?.(data.url, data.kind, page);
    }
  }

  /** Tells each worker the host is going, so a page loading meanwhile boots rather than waits. */
  function closeAll(): void {
    const closed: ClosedMessage = { type: "closed" };
    for (const port of ports.values()) {
      port.postMessage(closed, []);
      port.close();
    }
    ports.clear();
    for (const session of sessions.values()) session.close();
    sessions.clear();
  }

  const stopUpdates = options.server.onUpdate((update) => {
    for (const session of sessions.values()) session.update(update);
  });
  const unregister = register({ origin, owns: options.owns, hear });
  window.addEventListener("pagehide", closeAll);
  return () => {
    stopUpdates();
    unregister();
    window.removeEventListener("pagehide", closeAll);
    closeAll();
  };
}
