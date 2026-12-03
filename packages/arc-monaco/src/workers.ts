/**
 * Ensures `self.MonacoEnvironment` is defined in browser environments so
 * Monaco never throws when creating its fallback editor worker under Vite
 * or custom bundlers without requiring a heavy bundler plugin.
 */
interface MonacoEnvironmentLike {
  getWorker?: (workerId: string, label: string) => Worker;
}

interface MonacoGlobal {
  MonacoEnvironment?: MonacoEnvironmentLike;
}

let configured = false;
let fallbackWorkerUrl: string | undefined;

export function ensureMonacoWorkers(): void {
  if (configured || typeof globalThis === "undefined" || typeof Worker === "undefined") {
    return;
  }
  configured = true;
  const g = globalThis as typeof globalThis & MonacoGlobal;
  if (g.MonacoEnvironment?.getWorker !== undefined) {
    return;
  }
  g.MonacoEnvironment = {
    ...g.MonacoEnvironment,
    getWorker() {
      if (fallbackWorkerUrl === undefined) {
        const blob = new Blob(["self.onmessage = () => {};"], { type: "text/javascript" });
        fallbackWorkerUrl = URL.createObjectURL(blob);
      }
      return new Worker(fallbackWorkerUrl, { type: "classic" });
    },
  };
}
