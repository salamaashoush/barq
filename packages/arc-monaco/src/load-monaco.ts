import type * as monaco from "monaco-editor";

import { registerToml } from "./toml.ts";

let loaded: Promise<typeof monaco> | undefined;

/**
 * Loads `monaco-editor` once in the browser.
 *
 * The languages arc-monaco adds to Monaco's, TOML, are registered with it.
 * Keeping the import lazy prevents `monaco-editor` from evaluating browser
 * globals (`window`, `navigator`) during SSR and keeps it out of initial bundles.
 */
export function loadMonaco(): Promise<typeof monaco> {
  loaded ??= import("monaco-editor").then((m) => {
    registerToml(m);
    return m;
  });
  return loaded;
}
