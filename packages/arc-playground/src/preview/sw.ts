import {
  PREVIEW_BOOT,
  PREVIEW_RESERVED,
  type AdoptedMessage,
  type ClosedMessage,
  type PortMessage,
  type PreviewRequest,
  type PreviewResponse,
  type ReconnectMessage,
  type RequestMessage,
  type ResponseMessage,
  type WorkerClientMessage,
  isMessage,
} from "./protocol.ts";

// The DOM library and the WebWorker one cannot share a program, so the few
// service worker types this file uses are written out.
interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  /** The client that made the request; for a page load, the page that started it. */
  readonly clientId: string;
  /** The page a page load makes, or the worker a worker script starts. */
  readonly resultingClientId: string;
  respondWith(response: Promise<Response>): void;
}
interface Client {
  readonly id: string;
  readonly type: "window" | "worker" | "sharedworker";
  postMessage(message: unknown, transfer: Transferable[]): void;
}
interface ExtendableMessageEvent extends ExtendableEvent {
  readonly data: unknown;
  readonly ports: readonly MessagePort[];
  readonly source: Client | null;
}
interface ClientQuery {
  type: "window" | "all";
  includeUncontrolled: boolean;
}
interface Clients {
  claim(): Promise<void>;
  get(id: string): Promise<Client | undefined>;
  matchAll(options: ClientQuery): Promise<Client[]>;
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

/**
 * Whose host answers a client: the port its page was handed, and that page,
 * which keeps the ids of its workers for when this worker restarts.
 */
interface Route {
  port: MessagePort;
  page: string;
  /** When the client was given it; one not yet created is kept this long. */
  at: number;
}

interface Pending {
  request: PreviewRequest;
  /** The client the request came from, whose route answers it. */
  client: string;
  /** The page a page load makes, or the worker a worker script starts, which takes the same route. */
  resulting: string;
  /** The port it went out on, if any yet. */
  port: MessagePort | undefined;
  /** A page load, which the boot page answers when no host is there to. */
  navigation: boolean;
  resolve: (response: PreviewResponse | undefined) => void;
}

/**
 * Every client, page or worker, to the host that answers it. Several
 * playgrounds, or several previews of one, can frame or open pages of this
 * origin at once, so each request goes through the port of the page it came
 * from: a page load started by a page takes that page's route, as does a
 * worker it starts, and a page that loads with no route boots and connects.
 */
const routes = new Map<string, Route>();
let nextId = 0;
const pending = new Map<number, Pending>();

function send(port: MessagePort, id: number, waiting: Pending): void {
  waiting.port = port;
  if (waiting.resulting !== "") {
    if (waiting.navigation) route(waiting.resulting, port, waiting.resulting);
    else {
      const page = routes.get(waiting.client)?.page ?? waiting.client;
      route(waiting.resulting, port, page);
      void tellPage(page, waiting.resulting);
    }
  }
  const message: RequestMessage = { type: "request", id, request: waiting.request };
  port.postMessage(message, []);
}

function hear(port: MessagePort): void {
  port.addEventListener("message", (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (isMessage<ClosedMessage>(data, "closed")) {
      lose(port);
      return;
    }
    if (!isMessage<ResponseMessage>(data, "response")) return;
    const waiting = pending.get(data.id);
    pending.delete(data.id);
    waiting?.resolve(data.response);
  });
  port.start();
}

function route(client: string, port: MessagePort, page: string): void {
  routes.set(client, { port, page, at: Date.now() });
}

/**
 * A page handed over a port to its host, for itself and the workers it names.
 * The port replaces the one the page's route had, for every client on it, and
 * requests waiting on the page go out on it. The browser can stop and start
 * this worker at any time, which loses every route; requests made meanwhile
 * wait here and go out once their page hands over a port again.
 */
function adopt(port: MessagePort, page: string, workers: readonly string[]): void {
  hear(port);
  const before = routes.get(page)?.port;
  if (before !== undefined && before !== port) {
    for (const [client, one] of routes) {
      if (one.port === before) route(client, port, one.page);
    }
    before.close();
  }
  route(page, port, page);
  for (const worker of workers) route(worker, port, page);
  for (const [id, waiting] of pending) {
    if (waiting.port !== port && routes.get(waiting.client)?.port === port) send(port, id, waiting);
  }
  void forget();
}

/** Drops the routes of clients that are gone, past the time a new one takes to appear. */
async function forget(): Promise<void> {
  const live = new Set(
    (await scope.clients.matchAll({ type: "all", includeUncontrolled: true })).map(
      (client) => client.id,
    ),
  );
  const now = Date.now();
  for (const [client, one] of routes) {
    if (!live.has(client) && now - one.at > ANSWER_WITHIN_MS) routes.delete(client);
  }
}

/**
 * A host closed, or stopped answering. Page loads waiting on it boot, which
 * reconnects; anything else waits for its page to hand over a new port.
 */
function lose(port: MessagePort): void {
  port.close();
  const pages = new Map<string, string>();
  for (const [client, one] of routes) {
    if (one.port !== port) continue;
    pages.set(client, one.page);
    routes.delete(client);
  }
  for (const [id, waiting] of pending) {
    if (waiting.port !== port) continue;
    waiting.port = undefined;
    if (waiting.navigation) {
      pending.delete(id);
      waiting.resolve(undefined);
    } else void reconnect(pages.get(waiting.client) ?? waiting.client);
  }
}

/**
 * Asks the page a client belongs to for a port. A worker this one no longer
 * knows is named by its page when the page hands over a port, so every page
 * is asked.
 */
async function reconnect(client: string): Promise<void> {
  const message: ReconnectMessage = { type: "barq-preview:reconnect" };
  const page = routes.get(client)?.page ?? client;
  const found = page === "" ? undefined : await scope.clients.get(page);
  if (found?.type === "window") {
    found.postMessage(message, []);
    return;
  }
  const pages = await scope.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const one of pages) one.postMessage(message, []);
}

/** The host's answer, or `undefined` when a page load should boot instead. */
function ask(
  request: PreviewRequest,
  client: string,
  resulting: string,
  navigation: boolean,
): Promise<PreviewResponse | undefined> {
  return new Promise((resolve) => {
    const id = ++nextId;
    const waiting: Pending = { request, client, resulting, port: undefined, navigation, resolve };
    pending.set(id, waiting);
    const port = routes.get(client)?.port;
    if (port === undefined) void reconnect(client);
    else send(port, id, waiting);
    setTimeout(() => {
      if (!pending.delete(id)) return;
      if (waiting.port !== undefined) lose(waiting.port);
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

/** Tells a page the id of a worker it started, which it names when it hands over a port. */
async function tellPage(page: string, worker: string): Promise<void> {
  const message: WorkerClientMessage = { type: "barq-preview:worker", id: worker };
  (await scope.clients.get(page))?.postMessage(message, []);
}

async function boot(): Promise<Response> {
  const page = await fetch(PREVIEW_BOOT, { cache: "no-store" });
  return new Response(page.body, {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

const NO_BODY = new Set([101, 204, 205, 304]);

async function serve(event: FetchEvent, url: URL): Promise<Response> {
  const request = event.request;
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
    event.clientId,
    event.resultingClientId,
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
  const page = event.source;
  const data = event.data;
  if (!isMessage<PortMessage>(data, "barq-preview:port") || port === undefined || page === null) {
    return;
  }
  adopt(port, page.id, data.workers ?? []);
  const adopted: AdoptedMessage = { type: "barq-preview:adopted" };
  page.postMessage(adopted, []);
});

scope.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== scope.location.origin || PREVIEW_RESERVED.includes(url.pathname)) return;
  if (event.request.mode === "navigate" && !routes.has(event.clientId)) {
    event.respondWith(boot());
    return;
  }
  event.respondWith(serve(event, url));
});
