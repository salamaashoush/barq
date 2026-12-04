import {
  type ClosedMessage,
  type ConnectMessage,
  type LocationMessage,
  type PortMessage,
  type PreviewResponse,
  type RequestMessage,
  type ResponseMessage,
  isMessage,
} from "./protocol.ts";
import type { PreviewServer } from "./server.ts";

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
}

/**
 * Lets preview pages framed or opened by this window reach `server`. A page of
 * the preview origin asks its parent, or the window that opened it, for a
 * port; it hands the port to its service worker, which sends every request
 * the page makes to its own origin through it. Only messages from `origin`
 * are heard. Returns the way to stop, which closes every port.
 */
export function hostPreview(options: PreviewHostOptions): () => void {
  const origin = new URL(options.origin).origin;
  const ports = new Map<Window, MessagePort>();

  function serve(port: MessagePort): void {
    port.addEventListener("message", (event: MessageEvent<unknown>) => {
      const data = event.data;
      if (!isMessage<RequestMessage>(data, "request")) return;
      const id = data.id;
      function send(response: PreviewResponse): void {
        const message: ResponseMessage = { type: "response", id, response };
        port.postMessage(message, typeof response.body === "string" ? [] : [response.body]);
      }
      options.server.respond(data.request).then(send, (error: unknown) =>
        send({
          status: 500,
          headers: { "content-type": "text/plain; charset=utf-8" },
          body: error instanceof Error ? error.message : String(error),
        }),
      );
    });
    port.start();
  }

  function onMessage(event: MessageEvent<unknown>): void {
    if (event.origin !== origin) return;
    const page = event.source as Window | null;
    if (page === null) return;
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
  }

  window.addEventListener("message", onMessage);
  window.addEventListener("pagehide", closeAll);
  return () => {
    window.removeEventListener("message", onMessage);
    window.removeEventListener("pagehide", closeAll);
    closeAll();
  };
}
