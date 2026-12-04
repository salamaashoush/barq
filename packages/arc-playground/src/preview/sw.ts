import {
  PREVIEW_BOOT,
  PREVIEW_RESERVED,
  type ClosedMessage,
  type PortMessage,
  type PreviewRequest,
  type PreviewResponse,
  type ReconnectMessage,
  type RequestMessage,
  type ResponseMessage,
  isMessage,
} from "./protocol.ts";

// The DOM library and the WebWorker one cannot share a program, so the few
// service worker types this file uses are written out.
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Promise<Response>): void;
}
interface ExtendableMessageEvent extends ExtendableEvent {
  readonly data: unknown;
  readonly ports: readonly MessagePort[];
}
interface WindowClient {
  postMessage(message: unknown, transfer: Transferable[]): void;
}
interface ClientQuery {
  type: "window";
  includeUncontrolled: boolean;
}
interface Clients {
  claim(): Promise<void>;
  matchAll(options: ClientQuery): Promise<WindowClient[]>;
}
interface ServiceWorkerScope {
  readonly location: Location;
  readonly clients: Clients;
  skipWaiting(): Promise<void>;
  addEventListener(type: "install" | "activate", listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: "fetch", listener: (event: FetchEvent) => void): void;
  addEventListener(type: "message", listener: (event: ExtendableMessageEvent) => void): void;
}

const scope = globalThis as unknown as ServiceWorkerScope;

/** Long enough for a first build, which loads esbuild. */
const ANSWER_WITHIN_MS = 30_000;

interface Pending {
  request: PreviewRequest;
  /** A page load, which the boot page answers when no host is there to. */
  navigation: boolean;
  resolve: (response: PreviewResponse | undefined) => void;
}

let host: MessagePort | undefined;
let nextId = 0;
const pending = new Map<number, Pending>();

function send(id: number, request: PreviewRequest): void {
  const message: RequestMessage = { type: "request", id, request };
  host?.postMessage(message, []);
}

/**
 * The latest port wins. The worker can be stopped and started by the browser
 * at any time, which loses the port; requests made meanwhile wait here and go
 * out on the next one.
 */
function adopt(port: MessagePort): void {
  host?.close();
  host = port;
  port.addEventListener("message", (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (isMessage<ClosedMessage>(data, "closed")) {
      if (host === port) lose();
      return;
    }
    if (!isMessage<ResponseMessage>(data, "response")) return;
    const waiting = pending.get(data.id);
    pending.delete(data.id);
    waiting?.resolve(data.response);
  });
  port.start();
  for (const [id, waiting] of pending) send(id, waiting.request);
}

/**
 * The host closed. Page loads waiting on it boot, which reconnects; anything
 * else waits for a page to hand over a new port.
 */
function lose(): void {
  host?.close();
  host = undefined;
  for (const [id, waiting] of pending) {
    if (!waiting.navigation) continue;
    pending.delete(id);
    waiting.resolve(undefined);
  }
  if (pending.size > 0) void askPagesToReconnect();
}

async function askPagesToReconnect(): Promise<void> {
  const pages = await scope.clients.matchAll({ type: "window", includeUncontrolled: true });
  const message: ReconnectMessage = { type: "barq-preview:reconnect" };
  for (const page of pages) page.postMessage(message, []);
}

/** The host's answer, or `undefined` when a page load should boot instead. */
function ask(request: PreviewRequest, navigation: boolean): Promise<PreviewResponse | undefined> {
  return new Promise((resolve) => {
    const id = ++nextId;
    pending.set(id, { request, navigation, resolve });
    if (host === undefined) void askPagesToReconnect();
    else send(id, request);
    setTimeout(() => {
      if (!pending.delete(id)) return;
      host = undefined;
      if (navigation) {
        resolve(undefined);
        return;
      }
      resolve({
        status: 504,
        headers: { "content-type": "text/plain; charset=utf-8" },
        body: "The playground serving this preview did not answer. Open the preview from the playground again.",
      });
    }, ANSWER_WITHIN_MS);
  });
}

async function boot(): Promise<Response> {
  const page = await fetch(PREVIEW_BOOT, { cache: "no-store" });
  return new Response(page.body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

const NO_BODY = new Set([101, 204, 205, 304]);

async function serve(request: Request, url: URL): Promise<Response> {
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const answer = await ask(
    {
      url: url.pathname + url.search,
      method: request.method,
      destination: request.destination,
      mode: request.mode,
      headers: Object.fromEntries(request.headers),
      ...(hasBody ? { body: await request.arrayBuffer() } : {}),
    },
    request.mode === "navigate",
  );
  if (answer === undefined) return boot();
  return new Response(NO_BODY.has(answer.status) ? null : answer.body, {
    status: answer.status,
    headers: answer.headers,
  });
}

scope.addEventListener("install", (event) => event.waitUntil(scope.skipWaiting()));
scope.addEventListener("activate", (event) => event.waitUntil(scope.clients.claim()));

scope.addEventListener("message", (event) => {
  const port = event.ports[0];
  if (isMessage<PortMessage>(event.data, "barq-preview:port") && port !== undefined) adopt(port);
});

scope.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== scope.location.origin || PREVIEW_RESERVED.includes(url.pathname)) return;
  if (event.request.mode === "navigate" && host === undefined) {
    event.respondWith(boot());
    return;
  }
  event.respondWith(serve(event.request, url));
});
