import type * as monaco from "monaco-editor";

let loaded: Promise<typeof monaco> | undefined;

/**
 * Loads `monaco-editor` once in the browser.
 *
 * Keeping the import lazy prevents `monaco-editor` from evaluating browser
 * globals (`window`, `navigator`) during SSR and keeps it out of initial bundles.
 */
export function loadMonaco(): Promise<typeof monaco> {
  loaded ??= import("monaco-editor");
  return loaded;
}
