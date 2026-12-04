import { installHook, isConsolePort } from "./hook.ts";
import { installHot } from "./hot.ts";
import type { WorkerHelloMessage } from "./protocol.ts";

/**
 * The first script of every worker the preview serves. It asks the page or
 * worker that started it for a console port, which that realm's hook asks the
 * host for, and sends the worker's console over it. Its modules get
 * `import.meta.hot`; a change to one loads the page again.
 */

interface WorkerScope {
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
  postMessage(message: unknown, transfer: Transferable[]): void;
}

const scope = globalThis as unknown as WorkerScope;
const hook = installHook({ update: (update) => hot?.update(update) });
const hot =
  hook === undefined
    ? undefined
    : installHot({ realm: "worker", send: (event) => hook.send(event) });

if (hook !== undefined) {
  scope.addEventListener("message", (event) => {
    const port = event.ports[0];
    if (port === undefined || !isConsolePort(event.data)) return;
    event.stopImmediatePropagation();
    hook.connect(port);
  });
  const hello: WorkerHelloMessage = { type: "barq-preview:worker-hello" };
  scope.postMessage(hello, []);
}
