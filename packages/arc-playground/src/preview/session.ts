import type { PreviewService } from "./adapter.ts";
import type {
  CallEvent,
  ContextCommand,
  EvaluateCommand,
  PropertiesCommand,
  ContextEvent,
  EvaluateResult,
  OverlayContent,
  PreviewUpdate,
  RemoteProperties,
} from "./protocol.ts";

/** A realm of a preview page: the page itself, or a worker it or one of its workers started. */
export interface PreviewContext {
  /** `page`, `worker-1`, ... */
  id: string;
  kind: "page" | "worker";
  /** The page's address or the worker script's URL. */
  url: string;
  /** What a console calls it: `page`, or a worker's name or file. */
  label: string;
}

export type PreviewSessionListener = (event: ContextEvent, context: PreviewContext) => void;

/**
 * One load of one preview page, from the host's side: the console of the page
 * and of every worker it starts, and the handles each holds. A reload is a new
 * session; a hot update is not.
 */
export interface PreviewSession {
  readonly id: number;
  /** The page's window: the preview frame's, or a tab the playground opened. */
  readonly page: Window;
  /** Where the page loaded: `/about?tab=1`. */
  readonly url: string;
  /** The page loaded again because an update could not be taken in place. */
  readonly reloaded: boolean;
  contexts(): readonly PreviewContext[];
  /** Hears every event from now on; returns the way to stop. */
  listen(listener: PreviewSessionListener): () => void;
  /** A handle's own properties, as they are now. Rejects once the realm has let the handle go. */
  properties(context: string, ref: number): Promise<RemoteProperties>;
  /** Runs `expression` in a realm's global scope, awaiting it when it uses `await`. */
  evaluate(context: string, expression: string): Promise<EvaluateResult>;
  /** Lets the realm forget handles; all of them when `refs` is absent. */
  release(context: string, refs?: readonly number[]): void;
  /** Draws an overlay in the page itself, or removes it. */
  overlay(content: OverlayContent | undefined): void;
  /** Hands a build the page did not load to the page and each of its workers. */
  update(update: PreviewUpdate): void;
  close(): void;
}

const ANSWER_WITHIN_MS = 10_000;

let sessions = 0;

interface Waiting {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function fileOf(url: string): string {
  if (url.startsWith("blob:")) return "blob";
  const path = url.replace(/[?#].*$/, "");
  return path.slice(path.lastIndexOf("/") + 1) || url;
}

export interface PreviewSessionOptions {
  /** The page loaded again because an update could not be taken in place. */
  reloaded?: boolean;
  /** What a realm's `PreviewBridge.call` reaches. */
  services?: Readonly<Record<string, PreviewService>>;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The host's side of a page's console port, and of each worker port that arrives over it. */
export function previewSession(
  port: MessagePort,
  page: Window,
  url: string,
  options: PreviewSessionOptions = {},
): PreviewSession {
  const id = ++sessions;
  const reloaded = options.reloaded ?? false;
  const ports = new Map<string, MessagePort>();
  const contexts: PreviewContext[] = [];
  const listeners = new Set<PreviewSessionListener>();
  const waiting = new Map<number, Waiting>();
  let nextRequest = 0;
  let workers = 0;
  let closed = false;

  function answer(contextPort: MessagePort, call: CallEvent, context: PreviewContext): void {
    function reply(value: unknown, error?: unknown): void {
      if (closed) return;
      try {
        contextPort.postMessage(
          error === undefined
            ? ({ type: "reply", id: call.id, value } satisfies ContextCommand)
            : ({ type: "reply", id: call.id, error: messageOf(error) } satisfies ContextCommand),
          [],
        );
      } catch (cloning) {
        contextPort.postMessage(
          {
            type: "reply",
            id: call.id,
            error: `${call.service} answered with what cannot be sent: ${messageOf(cloning)}`,
          } satisfies ContextCommand,
          [],
        );
      }
    }
    const service = options.services?.[call.service];
    if (service === undefined) {
      reply(undefined, `This playground has no service "${call.service}".`);
      return;
    }
    new Promise<unknown>((resolve) => resolve(service(call.args, { session, context }))).then(
      (value) => reply(value),
      (error: unknown) => reply(undefined, error ?? "failed"),
    );
  }

  function adopt(contextPort: MessagePort, context: PreviewContext, announce?: ContextEvent): void {
    ports.set(context.id, contextPort);
    contexts.push(context);
    contextPort.addEventListener("message", (event: MessageEvent<ContextEvent>) => {
      const data = event.data;
      if (data.type === "reply") {
        const one = waiting.get(data.id);
        if (one === undefined) return;
        waiting.delete(data.id);
        clearTimeout(one.timer);
        if (data.error === undefined) one.resolve(data.value);
        else one.reject(new Error(data.error));
        return;
      }
      if (data.type === "call") {
        answer(contextPort, data, context);
        return;
      }
      if (data.type === "context") {
        const child = event.ports[0];
        if (child === undefined) return;
        adopt(
          child,
          {
            id: `worker-${String(++workers)}`,
            kind: "worker",
            url: data.url,
            label: data.name ?? fileOf(data.url),
          },
          data,
        );
        return;
      }
      for (const listener of listeners) listener(data, context);
    });
    contextPort.start();
    if (announce !== undefined) for (const listener of listeners) listener(announce, context);
  }

  function request<T>(
    context: string,
    command: (id: number) => PropertiesCommand | EvaluateCommand,
  ): Promise<T> {
    const target = ports.get(context);
    if (closed || target === undefined) {
      return Promise.reject(new Error("The preview is gone."));
    }
    const asked = ++nextRequest;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(asked);
        reject(new Error("The preview did not answer."));
      }, ANSWER_WITHIN_MS);
      waiting.set(asked, { resolve: resolve as (value: unknown) => void, reject, timer });
      target.postMessage(command(asked), []);
    });
  }

  const session: PreviewSession = {
    id,
    page,
    url,
    reloaded,
    contexts: () => contexts,
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    properties(context, ref) {
      return request<RemoteProperties>(context, (one) => ({ type: "properties", id: one, ref }));
    },
    evaluate(context, expression) {
      return request<EvaluateResult>(context, (one) => ({
        type: "evaluate",
        id: one,
        expression,
      }));
    },
    release(context, refs) {
      if (closed) return;
      ports.get(context)?.postMessage({
        type: "release",
        ...(refs === undefined ? {} : { refs }),
      } satisfies ContextCommand);
    },
    overlay(content) {
      if (closed) return;
      ports.get("page")?.postMessage({ type: "overlay", content } satisfies ContextCommand);
    },
    update(update) {
      if (closed) return;
      for (const one of ports.values()) {
        one.postMessage({ type: "update", update } satisfies ContextCommand, []);
      }
    },
    close() {
      if (closed) return;
      closed = true;
      for (const one of ports.values()) one.close();
      for (const one of waiting.values()) {
        clearTimeout(one.timer);
        one.reject(new Error("The preview is gone."));
      }
      waiting.clear();
      listeners.clear();
    },
  };
  adopt(port, { id: "page", kind: "page", url, label: "page" });
  return session;
}
