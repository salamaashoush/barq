import { describe, expect, test } from "bun:test";

import { SERVER_STOPPED } from "./language.ts";
import {
  type LoadedWasmLanguageServer,
  type WasmLanguageServer,
  type WasmServerPort,
  serveWasmLanguageServer,
} from "./wasm-server.ts";

interface Port extends WasmServerPort {
  sent: unknown[];
  closed: boolean;
  receive(message: unknown): void;
}

function port(): Port {
  const listeners: ((event: MessageEvent) => void)[] = [];
  const self: Port = {
    sent: [],
    closed: false,
    postMessage: (message) => self.sent.push(JSON.parse(message)),
    addEventListener: (_type, listener) => listeners.push(listener),
    close: () => {
      self.closed = true;
    },
    receive: (message) => {
      for (const listener of listeners) listener({ data: message } as MessageEvent);
    },
  };
  return self;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

interface Request {
  id?: number;
  method: string;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

function echo(log: string[]): WasmLanguageServer {
  return {
    handle: (message) => {
      const { id, method } = JSON.parse(message) as Request;
      log.push(method);
      return id === undefined ? [] : [{ jsonrpc: "2.0", id, result: method }];
    },
    idle: () => {
      log.push("idle");
      return [{ jsonrpc: "2.0", method: "textDocument/publishDiagnostics", params: {} }];
    },
  };
}

describe("serveWasmLanguageServer", () => {
  test("messages that arrive while the module loads are answered in order once it has", async () => {
    const at = port();
    const log: string[] = [];
    const loaded = deferred<LoadedWasmLanguageServer>();
    serveWasmLanguageServer({ name: "Toy server", load: () => loaded.promise, port: at });
    at.receive(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }));
    at.receive({ jsonrpc: "2.0", method: "initialized" });
    expect(at.sent).toEqual([]);
    loaded.resolve({ server: echo(log) });
    await sleep(0);
    expect(log).toEqual(["initialize", "initialized"]);
    expect(at.sent).toEqual([{ jsonrpc: "2.0", id: 1, result: "initialize" }]);
  });

  test("held-back work runs once messages stop, or at once after a method that flushes", async () => {
    const at = port();
    const log: string[] = [];
    serveWasmLanguageServer({
      name: "Toy server",
      load: async () => ({ server: echo(log) }),
      port: at,
      quietMs: 20,
      flushOn: ["workspace/didChangeConfiguration"],
    });
    await sleep(0);
    at.receive(JSON.stringify({ jsonrpc: "2.0", method: "textDocument/didChange" }));
    at.receive(JSON.stringify({ jsonrpc: "2.0", method: "textDocument/didChange" }));
    expect(log).toEqual(["textDocument/didChange", "textDocument/didChange"]);
    await sleep(40);
    expect(log).toEqual(["textDocument/didChange", "textDocument/didChange", "idle"]);
    at.receive(JSON.stringify({ jsonrpc: "2.0", method: "workspace/didChangeConfiguration" }));
    expect(log.at(-1)).toBe("idle");
    expect(log).toHaveLength(5);
  });

  test("a trap says why, tells the client the server stopped, frees the instance and closes", async () => {
    const at = port();
    let freed = false;
    serveWasmLanguageServer({
      name: "Toy server",
      load: async () => ({
        server: {
          handle: () => {
            throw new Error("unreachable");
          },
          idle: () => [],
          free: () => {
            freed = true;
          },
        },
        panic: () => "index out of bounds",
      }),
      port: at,
    });
    await sleep(0);
    at.receive(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "textDocument/hover" }));
    at.receive(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "textDocument/hover" }));
    const message = "The Toy server stopped: index out of bounds";
    expect(at.sent).toEqual([
      { jsonrpc: "2.0", method: "window/showMessage", params: { type: 1, message } },
      { jsonrpc: "2.0", method: SERVER_STOPPED, params: { message } },
    ]);
    expect(freed).toBe(true);
    expect(at.closed).toBe(true);
  });

  test("a module that does not load is reported the same way", async () => {
    const at = port();
    serveWasmLanguageServer({
      name: "Toy server",
      load: () => Promise.reject(new Error("404")),
      port: at,
    });
    await sleep(0);
    expect(at.sent.at(-1)).toEqual({
      jsonrpc: "2.0",
      method: SERVER_STOPPED,
      params: { message: "The Toy server did not start: 404" },
    });
    expect(at.closed).toBe(true);
  });
});
