// FIRST. See `./register-dom.ts` for why the registration cannot live here.
import * as dom from "./register-dom.ts";

void dom;

import { dirname } from "node:path";
import { compilerLoader } from "@barqjs/vite/internal";
import { type BunPlugin, plugin } from "bun";

function escape(path: string): string {
  return path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
const ui = dirname(Bun.resolveSync("@barqjs/ui/package.json", import.meta.dir));
const arc = dirname(Bun.resolveSync("@barqjs/arc/package.json", import.meta.dir));
const workbench = dirname(Bun.resolveSync("@barqjs/arc-workbench/package.json", import.meta.dir));
const ownTs = new RegExp(
  `^(${escape(import.meta.dir)}|${escape(ui)}/src|${escape(arc)}/src|${escape(workbench)}/src)/.*\\.ts$`,
);

export const barqPlugin = compilerLoader({ transform: { strictCss: true }, ts: ownTs });

plugin(barqPlugin);

/**
 * esbuild-wasm's browser build, for a page a browser test bundles. Once any
 * test has imported esbuild-wasm, `Bun.build` in the same run resolves it to
 * the entry the runtime loaded, Node's, whatever its `target`, and the page
 * fails to build on its `require("child_process")`.
 */
export const browserEsbuild: BunPlugin = {
  name: "esbuild-wasm-browser",
  setup(build) {
    const browser = Bun.resolveSync("esbuild-wasm/lib/browser.js", import.meta.dir);
    build.onResolve({ filter: /^esbuild-wasm$/ }, () => ({ path: browser }));
  },
};
