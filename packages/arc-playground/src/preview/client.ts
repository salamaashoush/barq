import { drawOverlay } from "./page-overlay.ts";
import { installHook, isConsolePort } from "./hook.ts";
import { installHot, installRefresh } from "./hot.ts";
import {
  PREVIEW_WORKER,
  type AdoptedMessage,
  type ConnectMessage,
  type HelloMessage,
  type LocationMessage,
  type NavigateMessage,
  type PortMessage,
  type ReconnectMessage,
  type WorkerClientMessage,
  isMessage,
} from "./protocol.ts";

/**
 * The first script of every page on the preview origin. It connects the
 * page's service worker to the playground that framed or opened the page,
 * tells that playground where the page is, sends it the page's console, and
 * follows its back, forward, reload and address commands. It gives every
 * module `import.meta.hot`, takes the playground's hot updates, and holds
 * React Fast Refresh's runtime for a React app. On the boot page,
 * which the origin answers while its worker has no playground to ask, it
 * registers the worker, connects it, and reloads into the app.
 */

const host: Window | null =
  window.parent === window ? (window.opener as Window | null) : window.parent;
const booting = document.documentElement.hasAttribute("data-preview-boot");
/** The build that served the page, which the server writes on this script's tag. */
const revision = Number((document.currentScript as HTMLScriptElement | null)?.dataset.revision);
const CONNECT_WITHIN_MS = 10_000;
const BOOTS_KEY = "barq-preview:boots";

let connecting: Promise<void> | undefined;
/** The client ids of the workers this page started, which the service worker told it of. */
const workers = new Set<string>();

function tell(message: ConnectMessage | HelloMessage | LocationMessage): void {
  host?.postMessage(message, "*");
}

/**
 * Gives the service worker the port, and waits until it has taken it, so that
 * a load the boot page starts next goes through it. A service worker that does
 * not say so (one from before it did, until the browser updates it) is given
 * as long as a connection.
 */
async function handOver(port: MessagePort): Promise<void> {
  const registration = await navigator.serviceWorker.ready;
  const worker = registration.active;
  if (worker === null) return;
  const container = navigator.serviceWorker;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(done, CONNECT_WITHIN_MS);
    function done(): void {
      clearTimeout(timer);
      container.removeEventListener("message", onMessage);
      resolve();
    }
    function onMessage(event: MessageEvent<unknown>): void {
      if (isMessage<AdoptedMessage>(event.data, "barq-preview:adopted")) done();
    }
    container.addEventListener("message", onMessage);
    container.startMessages();
    const message: PortMessage = { type: "barq-preview:port", workers: [...workers] };
    worker.postMessage(message, [port]);
  });
}

function connect(): Promise<void> {
  connecting ??= new Promise<void>((resolve, reject) => {
    if (host === null) {
      reject(new Error("Open this preview from its playground."));
      return;
    }
    const timer = setTimeout(() => {
      window.removeEventListener("message", onMessage);
      reject(new Error("The playground did not answer."));
    }, CONNECT_WITHIN_MS);
    function onMessage(event: MessageEvent<unknown>): void {
      const port = event.ports[0];
      if (event.source !== host || port === undefined) return;
      if (!isMessage<PortMessage>(event.data, "barq-preview:port")) return;
      clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      handOver(port).then(resolve, reject);
    }
    window.addEventListener("message", onMessage);
    tell({ type: "barq-preview:connect" });
  }).finally(() => {
    connecting = undefined;
  });
  return connecting;
}

function where(): string {
  return location.pathname + location.search + location.hash;
}

function followHost(): void {
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    const data = event.data;
    if (event.source !== host || !isMessage<NavigateMessage>(data, "barq-preview:navigate")) return;
    if (data.action === "go") {
      const target = new URL(data.url, location.origin);
      if (target.origin === location.origin) location.assign(target.href);
    } else if (data.action === "back") history.back();
    else if (data.action === "forward") history.forward();
    else location.reload();
  });
}

function reportLocation(): void {
  for (const [method, kind] of [
    ["pushState", "push"],
    ["replaceState", "replace"],
  ] as const) {
    const original = history[method];
    history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
      original.apply(this, args);
      tell({ type: "barq-preview:location", url: where(), kind });
    };
  }
  window.addEventListener("popstate", () =>
    tell({ type: "barq-preview:location", url: where(), kind: "pop" }),
  );
  tell({ type: "barq-preview:location", url: where(), kind: "load" });
}

/**
 * A boot that ends in a reload which boots again means the worker lost the
 * port in between; three in ten seconds with no page of the app between them
 * stops rather than loops. A page of the app clears the count, so a host that
 * mounts its frame again and again is not mistaken for a loop.
 */
function tooManyBoots(): boolean {
  const now = Date.now();
  let recent: number[] = [];
  try {
    recent = (JSON.parse(sessionStorage.getItem(BOOTS_KEY) ?? "[]") as number[]).filter(
      (at) => now - at < 10_000,
    );
    sessionStorage.setItem(BOOTS_KEY, JSON.stringify([...recent, now]));
  } catch {
    return false;
  }
  return recent.length >= 3;
}

function boot(): void {
  function say(text: string): void {
    function show(): void {
      const status = document.getElementById("status");
      if (status !== null) status.textContent = text;
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", show);
    else show();
  }
  if (!("serviceWorker" in navigator)) {
    say("This browser cannot run the preview: it has no service workers here.");
    return;
  }
  if (host === null) {
    say("Open this preview from its playground.");
    return;
  }
  if (tooManyBoots()) {
    say("The preview could not stay connected to its playground. Reload to try again.");
    return;
  }
  navigator.serviceWorker
    .register(PREVIEW_WORKER, { scope: "/" })
    .then(() => connect())
    .then(() => location.reload())
    .catch((error: unknown) => say(error instanceof Error ? error.message : String(error)));
}

/**
 * Asks the playground for a port to send this page's console over, which its
 * hot updates come back on.
 */
function sendConsole(): void {
  const hook = installHook({ overlay: drawOverlay, update: (update) => hot?.update(update) });
  if (hook === undefined) return;
  const hot = installHot({
    realm: "page",
    send: (event) => hook.send(event),
    clearOverlay: () => drawOverlay(undefined),
  });
  installRefresh();
  if (host === null) return;
  window.addEventListener("message", (event: MessageEvent<unknown>) => {
    const port = event.ports[0];
    if (event.source === host && port !== undefined && isConsolePort(event.data)) {
      hook.connect(port);
    }
  });
  tell({
    type: "barq-preview:hello",
    url: where(),
    ...(Number.isInteger(revision) ? { revision } : {}),
  });
}

if (booting) boot();
else {
  sendConsole();
  try {
    sessionStorage.removeItem(BOOTS_KEY);
  } catch {
    // Storage can be blocked for the origin; the count is then never kept either.
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (isMessage<ReconnectMessage>(data, "barq-preview:reconnect")) {
        void connect().catch(() => {});
      } else if (isMessage<WorkerClientMessage>(data, "barq-preview:worker")) workers.add(data.id);
    });
    navigator.serviceWorker.startMessages();
  }
  followHost();
  reportLocation();
}
