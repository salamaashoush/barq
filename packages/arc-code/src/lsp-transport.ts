import type { Transport } from "./language.ts";

/** What `portTransport` needs: a `Worker`, a `MessagePort`, a `BroadcastChannel`. */
export interface MessagePortLike {
  postMessage(message: string): void;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  removeEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  start?(): void;
  /** A `Worker`'s: `close` on the transport ends the worker. */
  terminate?(): void;
  /** A `MessagePort`'s or a `BroadcastChannel`'s. */
  close?(): void;
}

type Listener = (value: string) => void;

/**
 * A language server's connection over `postMessage`, one JSON-RPC message
 * per post: a server in a `Worker`, or behind a `MessagePort`.
 *
 * ```ts
 * const transport = portTransport(new Worker(new URL("./server.ts", import.meta.url), { type: "module" }));
 * ```
 *
 * A message the server posts as an object rather than a string is taken
 * as it is. `close` terminates a worker and closes a port. A server
 * speaking over stdio is `streamTransport`'s.
 */
export function portTransport(port: MessagePortLike): Transport {
  const listeners = new Map<Listener, (event: MessageEvent) => void>();
  let started = false;
  return {
    send: (message) => port.postMessage(message),
    subscribe: (handler) => {
      function receive(event: MessageEvent): void {
        const data: unknown = event.data;
        handler(typeof data === "string" ? data : JSON.stringify(data));
      }
      listeners.set(handler, receive);
      port.addEventListener("message", receive);
      if (!started) {
        started = true;
        port.start?.();
      }
    },
    unsubscribe: (handler) => {
      const receive = listeners.get(handler);
      if (receive === undefined) return;
      listeners.delete(handler);
      port.removeEventListener("message", receive);
    },
    close: () => {
      if (port.terminate !== undefined) port.terminate();
      else port.close?.();
    },
  };
}

/** A process's standard streams, as a language server started with `--stdio` has them. */
export interface StdioStreams {
  /** What the server writes: its stdout. */
  readable: ReadableStream<Uint8Array>;
  /** What the server reads: its stdin. */
  writable: WritableStream<Uint8Array>;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CR = 13;
const LF = 10;

/** Where the blank line after a header ends, or -1 while it has not arrived. */
function headerEnd(buffer: Uint8Array): number {
  for (let at = 3; at < buffer.length; at++) {
    if (
      buffer[at] === LF &&
      buffer[at - 1] === CR &&
      buffer[at - 2] === LF &&
      buffer[at - 3] === CR
    ) {
      return at + 1;
    }
  }
  return -1;
}

/**
 * A language server's connection over its standard streams, framed as the
 * protocol's base layer frames it: a `Content-Length` header counting the
 * body's bytes, a blank line, then the JSON-RPC message. A server run as a
 * process (`moonproof lsp`, `rust-analyzer`) in a WebAssembly machine, or
 * behind a stream a socket gives, plugs in without a worker in between.
 *
 * ```ts
 * const process = await machine.spawn("moonproof", ["lsp"]);
 * const transport = streamTransport({ readable: process.stdout, writable: process.stdin });
 * ```
 *
 * stdout is read from the first `subscribe`. `close` ends stdin and stops
 * reading stdout.
 */
export function streamTransport(streams: StdioStreams): Transport {
  const listeners = new Set<Listener>();
  const writer = streams.writable.getWriter();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let closed = false;
  // Writes go one after another, so a frame is never split by the next.
  let writing: Promise<void> = Promise.resolve();

  async function read(from: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
    let buffer = new Uint8Array(0);
    for (;;) {
      const { value, done } = await from.read();
      if (done || closed) return;
      const joined = new Uint8Array(buffer.length + value.length);
      joined.set(buffer);
      joined.set(value, buffer.length);
      buffer = joined;
      for (;;) {
        const start = headerEnd(buffer);
        if (start < 0) break;
        const length = /content-length:\s*(\d+)/i.exec(decoder.decode(buffer.subarray(0, start)));
        if (length === null) {
          buffer = buffer.slice(start);
          continue;
        }
        const end = start + Number(length[1]);
        if (buffer.length < end) break;
        const message = decoder.decode(buffer.subarray(start, end));
        buffer = buffer.slice(end);
        for (const listener of listeners) listener(message);
      }
    }
  }

  return {
    send: (message) => {
      const body = encoder.encode(message);
      const head = encoder.encode(`Content-Length: ${String(body.length)}\r\n\r\n`);
      const framed = new Uint8Array(head.length + body.length);
      framed.set(head);
      framed.set(body, head.length);
      writing = writing.then(() => (closed ? undefined : writer.write(framed))).catch(() => {});
    },
    subscribe: (handler) => {
      listeners.add(handler);
      if (reader !== undefined || closed) return;
      reader = streams.readable.getReader();
      void read(reader).catch(() => {});
    },
    unsubscribe: (handler) => {
      listeners.delete(handler);
    },
    close: () => {
      if (closed) return;
      closed = true;
      listeners.clear();
      void writing.then(() => writer.close()).catch(() => {});
      void (reader === undefined ? streams.readable.cancel() : reader.cancel()).catch(() => {});
    },
  };
}
