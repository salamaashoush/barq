import type * as BabelStandalone from "@babel/standalone";
import refreshPlugin from "react-refresh/babel";

import { PREVIEW_REFRESH_KEY } from "./protocol.ts";
import type { RefreshReply, RefreshRequest } from "./refresh.ts";

/**
 * The worker behind `PREVIEW_REFRESH`: React's own Babel plugin registers a
 * module's components and signs their hooks, on esbuild's output for the
 * module. The origin serves Babel's standalone build ahead of this script,
 * which leaves `Babel` on the worker's global scope.
 */

declare const Babel: typeof BabelStandalone;

interface WorkerScope {
  addEventListener(type: "message", listener: (event: MessageEvent<RefreshRequest>) => void): void;
  postMessage(message: RefreshReply, transfer: Transferable[]): void;
}

type Options = NonNullable<Parameters<typeof Babel.transform>[1]>;
type InputMap = Exclude<Options["inputSourceMap"], boolean | undefined>;

interface SourceMap {
  mappings: string;
}

const scope = globalThis as unknown as WorkerScope;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const INLINE_MAP =
  /\n?\/\/# sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)\s*$/;
/** What the plugin leaves in a module that declares a component: Vite's test for wrapping one. */
const REGISTERS = /\$Refresh(?:Reg|Sig)\$\(/;

/**
 * The module's first line. The plugin calls `$RefreshReg$` and `$RefreshSig$`,
 * which are this module's own bindings rather than globals swapped around its
 * body, so modules that evaluate in any order register under their own URL.
 * In a worker, which has no refresh runtime, they do nothing.
 */
const HEADER = `const $RefreshModule$ = globalThis[Symbol.for(${JSON.stringify(PREVIEW_REFRESH_KEY)})]?.module(import.meta.url), $RefreshReg$ = $RefreshModule$?.register ?? (() => {}), $RefreshSig$ = $RefreshModule$?.signature ?? (() => (type) => type);`;
const FOOTER = "$RefreshModule$?.accept(import.meta.hot);";

function base64(text: string): string {
  let binary = "";
  for (const byte of encoder.encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function unbase64(text: string): string {
  return decoder.decode(Uint8Array.from(atob(text), (char) => char.charCodeAt(0)));
}

function transform(path: string, input: string): string | undefined {
  const found = INLINE_MAP.exec(input);
  const code = found === null ? input : input.slice(0, found.index);
  const inputMap =
    found?.[1] === undefined ? undefined : (JSON.parse(unbase64(found[1])) as InputMap);
  const result = Babel.transform(code, {
    filename: path,
    babelrc: false,
    configFile: false,
    sourceType: "module",
    sourceMaps: true,
    ...(inputMap === undefined ? {} : { inputSourceMap: inputMap }),
    // Full signatures rather than hashes: the hash needs Node's `crypto`.
    plugins: [[refreshPlugin, { skipEnvCheck: true, emitFullSignatures: true }]],
  });
  const output = result?.code;
  if (output === undefined || output === null || !REGISTERS.test(output)) return undefined;
  const map = result?.map as SourceMap | null | undefined;
  const body = `${HEADER}\n${output}\n${FOOTER}\n`;
  if (map === undefined || map === null) return body;
  // The header is one more line above Babel's output.
  const shifted = { ...map, mappings: `;${map.mappings}` };
  return `${body}//# sourceMappingURL=data:application/json;base64,${base64(JSON.stringify(shifted))}\n`;
}

scope.addEventListener("message", (event) => {
  const { id, path, code } = event.data;
  try {
    scope.postMessage({ id, code: transform(path, code) }, []);
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : String(error) }, []);
  }
});
