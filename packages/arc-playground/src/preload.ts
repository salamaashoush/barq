/**
 * A `bun test` preload for an app built on the playground: happy-dom as the
 * page, and the barq compiler for the app's `.tsx` and for the arc packages'
 * own sources, whose `.ts` files hold compiled styles.
 *
 * ```toml
 * # bunfig.toml
 * [test]
 * preload = ["@barqjs/arc-playground/preload"]
 * ```
 *
 * It needs `@barqjs/testing`, `@barqjs/vite` and
 * `@happy-dom/global-registrator` installed beside the app.
 */

// FIRST. `@barqjs/core` reads `typeof document` once as it loads, so the page
// has to exist before anything imports it; `./register-dom.ts` says why that
// cannot be a statement here.
import * as dom from "./register-dom.ts";

void dom;

import { dirname } from "node:path";
import { compilerLoader } from "@barqjs/vite/internal";
import { plugin } from "bun";

const ARC = ["ui", "arc", "arc-code", "arc-monaco", "arc-workbench", "arc-playground"];

function escape(path: string): string {
  return path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sourcesOf(name: string): string | undefined {
  try {
    return `${dirname(Bun.resolveSync(`@barqjs/${name}/package.json`, process.cwd()))}/src`;
  } catch {
    return undefined;
  }
}

const sources = ARC.map(sourcesOf).filter((one): one is string => one !== undefined);

plugin(
  compilerLoader({
    ts: new RegExp(`^(${sources.map(escape).join("|")})/.*\\.ts$`),
  }),
);

// Here rather than in each test file: it registers `afterEach(cleanup)` once
// for the whole run, as `@barqjs/testing`'s own preload explains.
import * as testing from "@barqjs/testing";

void testing;
