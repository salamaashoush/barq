/** What the host asks the refresh worker, and what it answers. */
export interface RefreshRequest {
  id: number;
  /** The workspace path, which names the module in Babel's messages. */
  path: string;
  /** esbuild's output for the module, its inline source map included. */
  code: string;
}

export type RefreshReply =
  | { id: number; code: string | undefined; error?: undefined }
  | { id: number; error: string };

export type RefreshTransform = (path: string, code: string) => Promise<string | undefined>;

const transforms = new Map<string, RefreshTransform>();

/**
 * React Fast Refresh's registration, run by Babel and React's own Babel plugin
 * in a worker the preview origin serves at `PREVIEW_REFRESH`, started once per
 * page on first use. A module that declares no component comes back as
 * `undefined`. When the worker cannot start, every module comes back as
 * `undefined`: the preview still runs, and an edit to a component reloads its
 * module rather than refreshing it.
 */
export function refreshTransform(url: string | URL): RefreshTransform {
  const href = new URL(url, globalThis.location?.href).href;
  const known = transforms.get(href);
  if (known !== undefined) return known;
  const waiting = new Map<number, (reply: RefreshReply) => void>();
  let next = 0;
  let worker: Worker | undefined;
  let broken = false;

  function fail(message: string): void {
    broken = true;
    worker?.terminate();
    for (const [id, answer] of waiting) answer({ id, code: undefined });
    waiting.clear();
    console.warn(`React Fast Refresh is off: ${message}`);
  }

  /**
   * The script is on another origin, which a worker cannot be started from,
   * so the worker starts from a blob that imports it.
   */
  function connect(): Worker | undefined {
    if (worker !== undefined || broken) return broken ? undefined : worker;
    try {
      const blob = new Blob([`importScripts(${JSON.stringify(href)});`], {
        type: "text/javascript",
      });
      worker = new Worker(URL.createObjectURL(blob));
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      return undefined;
    }
    worker.addEventListener("message", (event: MessageEvent<RefreshReply>) => {
      const answer = waiting.get(event.data.id);
      waiting.delete(event.data.id);
      answer?.(event.data);
    });
    worker.addEventListener("error", (event) => {
      event.preventDefault();
      fail(`${href} did not load`);
    });
    return worker;
  }

  const transform: RefreshTransform = (path, code) => {
    const target = connect();
    if (target === undefined) return Promise.resolve(undefined);
    const id = ++next;
    return new Promise((resolve, reject) => {
      waiting.set(id, (reply) => {
        if (reply.error === undefined) resolve(reply.code);
        else reject(new Error(reply.error));
      });
      const request: RefreshRequest = { id, path, code };
      target.postMessage(request, []);
    });
  };
  transforms.set(href, transform);
  return transform;
}
