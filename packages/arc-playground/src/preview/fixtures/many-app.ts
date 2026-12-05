import type { VirtualFsTree } from "@barqjs/arc-workbench";

/**
 * An app that says whose it is: its page logs its label and path, its worker
 * its own greeting and what it fetches, and the page takes a new label in
 * place.
 */
export function namedApp(name: string): VirtualFsTree {
  return {
    "index.html": `<!doctype html>
<html>
  <head><title>${name}</title></head>
  <body>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
`,
    src: {
      "main.ts": `import { label } from "./label";

const state = window as unknown as Record<string, unknown>;
state.label = label;
state.loadId = Math.random();
console.log("page " + label + " " + location.pathname);

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
state.worker = worker;
worker.onmessage = (event: MessageEvent<string>) => {
  state.workerSaid = event.data;
  console.log(event.data);
};

import.meta.hot?.accept("./label", (next) => {
  state.label = (next as { label: string }).label;
  console.log("updated " + String(state.label));
});
`,
      "label.ts": `export const label = "${name}";\n`,
      "worker.ts": `import { greet } from "./greet";

postMessage(greet());
onmessage = async (event: MessageEvent<string>) => {
  postMessage(await (await fetch(event.data)).text());
};
`,
      "greet.ts": `export const greet = (): string => "worker of ${name}";\n`,
    },
  };
}
