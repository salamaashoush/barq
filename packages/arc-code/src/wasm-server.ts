import { SERVER_STOPPED } from "./language.ts";

/**
 * A language server compiled to WebAssembly that answers each message with
 * the messages it has to send, and does its slower work (analysis,
 * diagnostics) when asked to by `idle`.
 */
export interface WasmLanguageServer {
  /** One JSON-RPC message in; what to send back, as messages or their text. */
  handle(message: string): readonly unknown[];
  /** The work held back while messages arrived: diagnostics, refreshes. */
  idle(): readonly unknown[];
  /** Lets the instance's memory go. */
  free?(): void;
}

/** The instance, and how to learn why it trapped. */
export interface LoadedWasmLanguageServer {
  server: WasmLanguageServer;
  /** The message of the panic that made the last call trap, taken once. */
  panic?: () => string | null | undefined;
}

/** What `serveWasmLanguageServer` needs of where it runs: a worker's `self`. */
export interface WasmServerPort {
  postMessage(message: string): void;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  close(): void;
}

export interface WasmLanguageServerOptions {
  /** Names the server in the message shown when it does not start: "Pact language server". */
  name: string;
  /** Instantiates the module, imported here so the worker starts before it has. */
  load: () => Promise<LoadedWasmLanguageServer>;
  /** Milliseconds without a message before `idle` runs. @default 150 */
  quietMs?: number;
  /** Methods after which `idle` runs at once: a change of settings shows at once. */
  flushOn?: readonly string[];
  /** @default the worker's `self` */
  port?: WasmServerPort;
}

interface Incoming {
  method?: unknown;
}

function methodOf(text: string): string | undefined {
  try {
    const message = JSON.parse(text) as Incoming;
    return typeof message.method === "string" ? message.method : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Serves a language server compiled to WebAssembly from a worker, one
 * JSON-RPC message per `postMessage` as `portTransport` expects.
 *
 * ```ts
 * // lsp.worker.ts
 * import { serveWasmLanguageServer } from "@barqjs/arc-code/worker";
 *
 * serveWasmLanguageServer({
 *   name: "Toy language server",
 *   load: async () => {
 *     const { LanguageServer, takePanic } = await import("toy-wasm");
 *     return { server: new LanguageServer(), panic: takePanic };
 *   },
 * });
 * ```
 *
 * Messages that arrive while the module instantiates wait for it, in order.
 * Diagnostics and other held-back work run once messages stop for
 * `quietMs`, or at once after a method in `flushOn`. A call that traps
 * leaves the instance unusable: the server says why, sends
 * `SERVER_STOPPED`, frees what it can and closes the worker, and the client
 * starts another. A module that fails to load is reported the same way.
 */
export function serveWasmLanguageServer(options: WasmLanguageServerOptions): void {
  const port: WasmServerPort = options.port ?? globalThis;
  const quietMs = options.quietMs ?? 150;
  const flushOn = new Set(options.flushOn ?? []);
  const queued: string[] = [];
  let dispatch: ((text: string) => void) | undefined;
  let closed = false;

  function post(message: unknown): void {
    port.postMessage(typeof message === "string" ? message : JSON.stringify(message));
  }

  function stop(message: string): void {
    if (closed) return;
    closed = true;
    queued.length = 0;
    post({ jsonrpc: "2.0", method: "window/showMessage", params: { type: 1, message } });
    post({ jsonrpc: "2.0", method: SERVER_STOPPED, params: { message } });
    port.close();
  }

  port.addEventListener("message", (event: MessageEvent) => {
    if (closed) return;
    const data: unknown = event.data;
    const text = typeof data === "string" ? data : JSON.stringify(data);
    if (dispatch === undefined) queued.push(text);
    else dispatch(text);
  });

  void options.load().then(
    ({ server, panic }) => {
      if (closed) return;
      let timer: ReturnType<typeof setTimeout> | undefined;

      function run(step: () => readonly unknown[]): void {
        if (closed) return;
        try {
          for (const message of step()) post(message);
        } catch (error) {
          clearTimeout(timer);
          const reason = panic?.() ?? (error instanceof Error ? error.message : String(error));
          try {
            server.free?.();
          } catch {
            // A trapped instance may refuse even this; the worker closes either way.
          }
          stop(`The ${options.name} stopped: ${reason}`);
        }
      }

      function idle(): void {
        timer = undefined;
        run(() => server.idle());
      }

      dispatch = (text) => {
        run(() => server.handle(text));
        if (closed) return;
        clearTimeout(timer);
        const method = flushOn.size === 0 ? undefined : methodOf(text);
        if (method !== undefined && flushOn.has(method)) idle();
        else timer = setTimeout(idle, quietMs);
      };
      for (const text of queued.splice(0)) {
        if (closed) break;
        dispatch(text);
      }
    },
    (error: unknown) => {
      stop(
        `The ${options.name} did not start: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
  );
}
