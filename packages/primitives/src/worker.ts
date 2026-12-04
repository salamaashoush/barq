import { type Accessor, createSignal, getOwner, onCleanup } from "@barqjs/core";

/** What a worker offers the page: functions by name, each taking and giving what can be cloned. */
export type SessionApi = Record<string, (...args: never[]) => unknown>;

/** What a function of a `SessionApi` has of the call it answers, as `this`. */
export interface SessionCallContext {
  /** Aborts when the caller's `signal` does. */
  readonly signal: AbortSignal;
  /** Sends a value to the caller's `progress` before the answer: a step of a deploy. */
  progress(value: unknown): void;
}

export type SessionStatus = "starting" | "ready" | "restarting" | "stopped";

export interface SessionCallOptions {
  /** Ends the call: it rejects with the signal's reason, and the worker's handler sees its own abort. */
  signal?: AbortSignal;
  progress?: (value: unknown) => void;
}

export interface WorkerSessionOptions<A extends SessionApi> {
  /** Crashes in a row before the session waits for the next call to start again. @default 3 */
  restartLimit?: number;
  /** Gives a worker started again what the last one had: the files, the settings. */
  replay?: (session: WorkerSession<A>) => Promise<void>;
}

export interface WorkerSession<A extends SessionApi> {
  call<M extends keyof A & string>(
    method: M,
    args: Parameters<A[M]>,
    options?: SessionCallOptions,
  ): Promise<Awaited<ReturnType<A[M]>>>;
  readonly status: Accessor<SessionStatus>;
  /** Ends what is running by starting the worker again; each call waiting rejects with `SessionStopped`. */
  stop(): void;
  /** Ends the worker for good. */
  dispose(): void;
}

/** Why a call has no answer: the worker trapped, was stopped, or the session was disposed. */
export class SessionStopped extends Error {
  override name = "SessionStopped";
}

type Request = { id: number; method: string; args: unknown[] } | { cancel: number };

/** An error as it crosses to the page: what `Error` can carry through a clone. */
interface SentError {
  name: string;
  message: string;
}

type Reply =
  | { ready: true }
  | { id: number; result: unknown }
  | { id: number; error: SentError }
  | { id: number; progress: unknown }
  | { stopped: string };

interface Waiting {
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
  progress?: (value: unknown) => void;
  release: () => void;
}

/**
 * The page's side of a worker that serves an API with `serveSession`: each
 * call a promise, typed by the API itself, so the worker's functions are
 * the one contract between the two.
 *
 * ```ts
 * import type { Api } from "./engine.worker.ts";
 *
 * const engine = workerSession<Api>(
 *   () => new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" }),
 *   { replay: (session) => session.call("load", [files()]) },
 * );
 * const result = await engine.call("run", ["main.toy"]);
 * ```
 *
 * A worker that traps (a WebAssembly module past the stack, say) is started
 * again, `replay` handing it what the last one held, and each call waiting
 * rejects with `SessionStopped`. After `restartLimit` crashes in a row the
 * session waits for the next call to try again. Inside an owner the worker
 * ends with it.
 */
export function workerSession<A extends SessionApi>(
  start: () => Worker,
  options: WorkerSessionOptions<A> = {},
): WorkerSession<A> {
  const limit = options.restartLimit ?? 3;
  const waiting = new Map<number, Waiting>();
  const [status, setStatus] = createSignal<SessionStatus>("starting", { ownedWrite: true });
  let worker: Worker | undefined;
  let next = 0;
  let crashes = 0;
  let disposed = false;

  function settle(id: number): Waiting | undefined {
    const found = waiting.get(id);
    if (found === undefined) return undefined;
    waiting.delete(id);
    found.release();
    return found;
  }

  function rejectAll(reason: string): void {
    for (const id of waiting.keys()) settle(id)?.reject(new SessionStopped(reason));
  }

  function spawn(restarted: boolean): void {
    const current = start();
    worker = current;
    setStatus(restarted ? "restarting" : "starting");
    current.addEventListener("message", (event: MessageEvent<Reply>) => {
      if (disposed || worker !== current) return;
      const reply = event.data;
      if ("ready" in reply) {
        setStatus("ready");
        return;
      }
      if ("stopped" in reply) {
        crash(reply.stopped);
        return;
      }
      if ("progress" in reply) {
        waiting.get(reply.id)?.progress?.(reply.progress);
        return;
      }
      const found = settle(reply.id);
      if (found === undefined) return;
      crashes = 0;
      if ("error" in reply) {
        const error = new Error(reply.error.message);
        error.name = reply.error.name;
        found.reject(error);
      } else {
        found.resolve(reply.result);
      }
    });
    current.addEventListener("error", (event: ErrorEvent) => {
      if (disposed || worker !== current) return;
      event.preventDefault();
      crash(event.message === "" ? "The worker failed." : event.message);
    });
    current.addEventListener("messageerror", () => {
      if (disposed || worker !== current) return;
      crash("The worker sent a message that could not be read.");
    });
    if (restarted && options.replay !== undefined) {
      void options.replay(session).catch(() => {});
    }
  }

  function end(reason: string): void {
    worker?.terminate();
    worker = undefined;
    rejectAll(reason);
  }

  function crash(reason: string): void {
    crashes++;
    end(reason);
    if (disposed) return;
    if (crashes < limit) spawn(true);
    else setStatus("stopped");
  }

  const session: WorkerSession<A> = {
    call(method, args, callOptions) {
      if (disposed) return Promise.reject(new SessionStopped("The session was disposed."));
      const signal = callOptions?.signal;
      if (signal?.aborted === true) return Promise.reject(signal.reason);
      if (worker === undefined) {
        crashes = 0;
        spawn(true);
      }
      const id = next++;
      const target = worker as Worker;
      return new Promise((resolve, reject) => {
        function abort(): void {
          const found = settle(id);
          if (found === undefined) return;
          const cancel: Request = { cancel: id };
          target.postMessage(cancel, []);
          found.reject(signal?.reason);
        }
        signal?.addEventListener("abort", abort, { once: true });
        waiting.set(id, {
          resolve: resolve as (value: unknown) => void,
          reject,
          progress: callOptions?.progress,
          release: () => signal?.removeEventListener("abort", abort),
        });
        const request: Request = { id, method, args };
        target.postMessage(request, []);
      });
    },
    status,
    stop() {
      if (disposed) return;
      crashes = 0;
      end("The session was stopped.");
      spawn(true);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      end("The session was disposed.");
      setStatus("stopped");
    },
  };

  spawn(false);
  if (getOwner() !== null) onCleanup(() => session.dispose());
  return session;
}

/** What `serveSession` needs of where it runs: a worker's `self`. */
export interface SessionPort {
  postMessage(message: unknown): void;
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
  close(): void;
}

export interface ServeSessionOptions {
  /**
   * Why an error left the worker unusable, or `undefined` when it did not and
   * only the call fails: the worker then answers `SessionStopped` and closes.
   * @default a `WebAssembly.RuntimeError`, a trap, is fatal
   */
  fatal?: (error: unknown) => string | undefined;
  /** @default the worker's `self` */
  port?: SessionPort;
}

function trapped(error: unknown): string | undefined {
  return typeof WebAssembly !== "undefined" && error instanceof WebAssembly.RuntimeError
    ? error.message
    : undefined;
}

/**
 * Serves an API to a `workerSession` from inside the worker: each function
 * answers the call of its name, its result or the error it threw going
 * back, and `this` is the call's `SessionCallContext`.
 *
 * ```ts
 * // engine.worker.ts
 * import { serveSession } from "@barqjs/primitives/worker";
 *
 * const api = {
 *   load(files: Files) { engine.load(files); },
 *   run(path: string) { return engine.run(path); },
 * };
 * export type Api = typeof api;
 * serveSession(api);
 * ```
 *
 * Given a function, the API is loaded on the worker's start and calls that
 * arrive before it has wait, in order. An error `fatal` names (by default a
 * WebAssembly trap, after which the module is unusable) stops the worker:
 * every call waiting rejects with `SessionStopped` and the page starts
 * another.
 */
export function serveSession<A extends SessionApi>(
  api: A | (() => Promise<A>),
  options: ServeSessionOptions = {},
): void {
  const port: SessionPort = options.port ?? globalThis;
  const fatal = options.fatal ?? trapped;
  const queued: Request[] = [];
  const running = new Map<number, AbortController>();
  let served: A | undefined;
  let closed = false;

  function post(reply: Reply): void {
    port.postMessage(reply);
  }

  function stop(reason: string): void {
    if (closed) return;
    closed = true;
    queued.length = 0;
    post({ stopped: reason });
    port.close();
  }

  function fail(id: number, error: unknown): void {
    const reason = fatal(error);
    if (reason !== undefined) {
      stop(reason);
      return;
    }
    const known = error instanceof Error;
    post({
      id,
      error: { name: known ? error.name : "Error", message: known ? error.message : String(error) },
    });
  }

  function answer(request: Request, functions: A): void {
    if ("cancel" in request) {
      running.get(request.cancel)?.abort();
      return;
    }
    const { id, method, args } = request;
    const handler = functions[method];
    if (typeof handler !== "function") {
      post({ id, error: { name: "TypeError", message: `The session has no ${method}.` } });
      return;
    }
    const controller = new AbortController();
    const context: SessionCallContext = {
      signal: controller.signal,
      progress: (value) => post({ id, progress: value }),
    };
    running.set(id, controller);
    let result: unknown;
    try {
      result = (handler as (...given: unknown[]) => unknown).apply(context, args);
    } catch (error) {
      running.delete(id);
      fail(id, error);
      return;
    }
    Promise.resolve(result).then(
      (value) => {
        running.delete(id);
        if (!closed) post({ id, result: value });
      },
      (error: unknown) => {
        running.delete(id);
        if (!closed) fail(id, error);
      },
    );
  }

  port.addEventListener("message", (event: MessageEvent<Request>) => {
    if (closed) return;
    if (served === undefined) queued.push(event.data);
    else answer(event.data, served);
  });

  void (typeof api === "function" ? api() : Promise.resolve(api)).then(
    (loaded) => {
      if (closed) return;
      served = loaded;
      post({ ready: true });
      for (const request of queued.splice(0)) {
        if (closed) break;
        answer(request, loaded);
      }
    },
    (error: unknown) => {
      stop(`The session did not start: ${error instanceof Error ? error.message : String(error)}`);
    },
  );
}
