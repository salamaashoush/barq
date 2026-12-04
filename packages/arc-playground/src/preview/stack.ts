import { TraceMap, originalPositionFor, sourceContentFor } from "@jridgewell/trace-mapping";
import type { StackFrame } from "@barqjs/arc-workbench";

import { splitUrl } from "./files.ts";
import { PREVIEW_RESERVED, type RawFrame } from "./protocol.ts";

/** Lines of the source shown around a mapped frame's own. */
const CONTEXT_LINES = 3;
const MAPS_KEPT = 64;

const INLINE_MAP =
  /\/\/# sourceMappingURL=data:application\/json;(?:charset=utf-8;)?base64,([A-Za-z0-9+/=]+)\s*$/;

/** Where library code is served: prebundled npm modules and packages' own files. */
export const LIBRARY_PREFIXES: readonly string[] = ["/@deps/", "/@npm/"];

const decoder = new TextDecoder();

function decodeBase64(text: string): string {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return decoder.decode(bytes);
}

export interface StackMapper {
  /** A frame traced to the workspace; `undefined` for the preview's own scripts. */
  frame(raw: RawFrame): StackFrame | undefined;
  frames(raw: readonly RawFrame[]): StackFrame[];
}

/**
 * Traces frames of a preview's stacks back to the workspace through the
 * inline source map of each module the preview was served. A frame in a
 * workspace module becomes its file, line and column, with the lines around
 * it; a frame in an npm module (`/@deps/`, `/@npm/`) is a library frame,
 * `inApp: false`; a frame of the preview's own hook is left out.
 */
export function stackMapper(
  origin: string,
  source: (url: string) => string | undefined,
): StackMapper {
  const own = new URL(origin).origin;
  const maps = new Map<string, TraceMap | null>();

  function traceMap(code: string, url: string): TraceMap | undefined {
    const hit = maps.get(code);
    if (hit !== undefined) return hit ?? undefined;
    const found = INLINE_MAP.exec(code);
    let map: TraceMap | null = null;
    if (found?.[1] !== undefined) {
      try {
        map = new TraceMap(decodeBase64(found[1]), url);
      } catch {
        map = null;
      }
    }
    if (maps.size >= MAPS_KEPT) {
      const oldest = maps.keys().next().value;
      if (oldest !== undefined) maps.delete(oldest);
    }
    maps.set(code, map);
    return map ?? undefined;
  }

  function frame(raw: RawFrame): StackFrame | undefined {
    let url: URL;
    try {
      url = new URL(raw.url);
    } catch {
      return {
        ...(raw.fn === undefined ? {} : { fn: raw.fn }),
        filename: raw.url,
        lineno: raw.line,
        colno: raw.column,
      };
    }
    const base = {
      ...(raw.fn === undefined ? {} : { fn: raw.fn }),
      lineno: raw.line,
      colno: raw.column,
    };
    if (url.protocol === "blob:") return { ...base, filename: raw.url };
    if (url.origin !== own) return { ...base, filename: raw.url, inApp: false };
    if (PREVIEW_RESERVED.includes(url.pathname)) return undefined;
    if (LIBRARY_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
      return { ...base, filename: decodeURIComponent(url.pathname.slice(1)), inApp: false };
    }
    const path = splitUrl(url.pathname).path;
    const code = source(url.pathname + url.search);
    const map = code === undefined ? undefined : traceMap(code, own + url.pathname);
    if (map === undefined) return { ...base, filename: path, inApp: true };
    const position = originalPositionFor(map, {
      line: raw.line,
      column: Math.max(0, raw.column - 1),
    });
    if (position.source === null || position.line === null) {
      return { ...base, filename: path, inApp: true };
    }
    const file = splitUrl(new URL(position.source, own + url.pathname).pathname).path;
    const text = sourceContentFor(map, position.source);
    const lines = text === null ? undefined : text.split("\n");
    const at = position.line - 1;
    return {
      ...(raw.fn === undefined ? {} : { fn: raw.fn }),
      filename: file,
      lineno: position.line,
      colno: (position.column ?? 0) + 1,
      inApp: true,
      symbolicated: true,
      ...(lines === undefined || lines[at] === undefined
        ? {}
        : {
            contextLine: lines[at],
            preContext: lines.slice(Math.max(0, at - CONTEXT_LINES), at),
            postContext: lines.slice(at + 1, at + 1 + CONTEXT_LINES),
          }),
    };
  }

  return {
    frame,
    frames: (raw) => raw.flatMap((one) => frame(one) ?? []),
  };
}
