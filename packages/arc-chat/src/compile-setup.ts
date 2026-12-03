// FIRST. See `./register-dom.ts` for why the registration cannot live here.
import * as dom from "./register-dom.ts";

void dom;

import { dirname } from "node:path";
import { compilerLoader } from "@barqjs/vite/internal";
import { plugin } from "bun";

function escape(path: string): string {
  return path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
const ui = dirname(Bun.resolveSync("@barqjs/ui/package.json", import.meta.dir));
const arc = dirname(Bun.resolveSync("@barqjs/arc/package.json", import.meta.dir));
const arcCode = dirname(Bun.resolveSync("@barqjs/arc-code/package.json", import.meta.dir));
const arcEditor = dirname(Bun.resolveSync("@barqjs/arc-editor/package.json", import.meta.dir));
const ownTs = new RegExp(
  `^(${escape(import.meta.dir)}|${escape(ui)}/src|${escape(arc)}/src|${escape(arcCode)}/src|${escape(arcEditor)}/src)/.*\\.ts$`,
);

export const barqPlugin = compilerLoader({ transform: { strictCss: true }, ts: ownTs });

plugin(barqPlugin);
