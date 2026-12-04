import { describe, expect, test } from "bun:test";
import { createRoot, flush } from "@barqjs/core";

import {
  type SessionApi,
  type SessionCallContext,
  type SessionPort,
  SessionStopped,
  serveSession,
  workerSession,
} from "./worker.ts";

interface Started {
  workers: number;
  terminated: number;
}

/**
 * A worker served in this thread over a `MessageChannel`, so both halves run
 * as they do across a real one, a structured clone each way.
 */
function startedWith(serve: (port: SessionPort) => void, count: Started): () => Worker {
  return () => {
    const channel = new MessageChannel();
    count.workers++;
    const fake = {
      addEventListener: (type: string, listener: (event: MessageEvent) => void) => {
        if (type === "message") channel.port1.addEventListener("message", listener);
      },
      postMessage: (message: unknown) => channel.port1.postMessage(message),
      terminate: () => {
        count.terminated++;
        channel.port1.close();
      },
    };
    channel.port1.start();
    serve({
      postMessage: (message) => channel.port2.postMessage(message),
      addEventListener: (_type, listener) => {
        channel.port2.addEventListener("message", listener);
        channel.port2.start();
      },
      close: () => channel.port2.close(),
    });
    return fake as unknown as Worker;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

const api = {
  add(a: number, b: number) {
    return a + b;
  },
  async slow(ms: number) {
    await sleep(ms);
    return "done";
  },
  steps(this: SessionCallContext, count: number) {
    for (let at = 1; at <= count; at++) this.progress(at);
    return count;
  },
  refuse() {
    throw new RangeError("not that");
  },
  trap(): never {
    throw new Error("unreachable executed");
  },
  waits(this: SessionCallContext) {
    return new Promise((done) => this.signal.addEventListener("abort", () => done("aborted")));
  },
} satisfies SessionApi;

type Api = typeof api;

function fatalTrap(error: unknown): string | undefined {
  return error instanceof Error && error.message.includes("unreachable")
    ? error.message
    : undefined;
}

describe("workerSession and serveSession", () => {
  test("a call is typed by the worker's API and answered with its result", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = workerSession<Api>(startedWith((port) => serveSession(api, { port }), count));
    expect(session.status()).toBe("starting");
    expect(await session.call("add", [2, 3])).toBe(5);
    flush();
    expect(session.status()).toBe("ready");
    session.dispose();
  });

  test("progress arrives before the answer, and a thrown error rejects only its call", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = workerSession<Api>(startedWith((port) => serveSession(api, { port }), count));
    const heard: unknown[] = [];
    expect(await session.call("steps", [3], { progress: (value) => heard.push(value) })).toBe(3);
    expect(heard).toEqual([1, 2, 3]);
    const refused = await session.call("refuse", []).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(Error);
    expect([(refused as Error).name, (refused as Error).message]).toEqual([
      "RangeError",
      "not that",
    ]);
    expect(await session.call("add", [1, 1])).toBe(2);
    expect(count.workers).toBe(1);
    session.dispose();
  });

  test("an API that loads answers the calls that came first, in order", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = workerSession<Api>(
      startedWith(
        (port) =>
          serveSession(
            async () => {
              await sleep(5);
              return api;
            },
            { port },
          ),
        count,
      ),
    );
    const answers = await Promise.all([session.call("add", [1, 2]), session.call("add", [3, 4])]);
    expect(answers).toEqual([3, 7]);
    session.dispose();
  });

  test("a trap rejects what waits with SessionStopped, and a new worker gets the replay", async () => {
    const count = { workers: 0, terminated: 0 };
    const replayed: number[] = [];
    const session = workerSession<Api>(
      startedWith((port) => serveSession(api, { port, fatal: fatalTrap }), count),
      {
        replay: async (again) => {
          replayed.push(await again.call("add", [10, 1]));
        },
      },
    );
    const [slow, trapped] = await Promise.all([
      session.call("slow", [50]).catch((error: unknown) => error),
      session.call("trap", []).catch((error: unknown) => error),
    ]);
    expect(trapped).toBeInstanceOf(SessionStopped);
    expect(slow).toBeInstanceOf(SessionStopped);
    expect((slow as Error).message).toBe("unreachable executed");
    expect(await session.call("add", [1, 2])).toBe(3);
    expect(replayed).toEqual([11]);
    expect(count).toEqual({ workers: 2, terminated: 1 });
    session.dispose();
  });

  test("after the restart limit it waits for the next call, which starts it again", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = workerSession<Api>(
      startedWith((port) => serveSession(api, { port, fatal: fatalTrap }), count),
      { restartLimit: 2 },
    );
    await session.call("trap", []).catch(() => {});
    await session.call("trap", []).catch(() => {});
    flush();
    expect(session.status()).toBe("stopped");
    expect(count.workers).toBe(2);
    expect(await session.call("add", [2, 2])).toBe(4);
    expect(count.workers).toBe(3);
    session.dispose();
  });

  test("stop ends what runs and starts again; an aborted call rejects with the signal's reason", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = workerSession<Api>(startedWith((port) => serveSession(api, { port }), count));
    const running = session.call("slow", [50]).catch((error: unknown) => error);
    session.stop();
    expect(await running).toBeInstanceOf(SessionStopped);
    expect(count).toEqual({ workers: 2, terminated: 1 });
    const controller = new AbortController();
    const waiting = session
      .call("waits", [], { signal: controller.signal })
      .catch((error: unknown) => error);
    controller.abort(new Error("enough"));
    expect(((await waiting) as Error).message).toBe("enough");
    expect(await session.call("add", [5, 5])).toBe(10);
    session.dispose();
  });

  test("disposed with its owner, after which a call rejects at once", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = createRoot((dispose) => {
      const made = workerSession<Api>(startedWith((port) => serveSession(api, { port }), count));
      dispose();
      return made;
    });
    expect(count.terminated).toBe(1);
    expect(await session.call("add", [1, 2]).catch((error: unknown) => error)).toBeInstanceOf(
      SessionStopped,
    );
  });

  test("a call to a name the API lacks is refused, not fatal", async () => {
    const count = { workers: 0, terminated: 0 };
    const session = workerSession<SessionApi>(
      startedWith((port) => serveSession(api, { port }), count),
    );
    const refused = await session.call("nothing", []).catch((error: unknown) => error);
    expect((refused as Error).message).toBe("The session has no nothing.");
    session.dispose();
  });
});
