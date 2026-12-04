const TYPES: Readonly<Record<string, string>> = {
  html: "text/html; charset=utf-8",
  htm: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8",
  cjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  map: "application/json; charset=utf-8",
  webmanifest: "application/manifest+json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  ts: "text/plain; charset=utf-8",
  tsx: "text/plain; charset=utf-8",
  jsx: "text/plain; charset=utf-8",
  mts: "text/plain; charset=utf-8",
  cts: "text/plain; charset=utf-8",
  xml: "application/xml; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  bmp: "image/bmp",
  wasm: "application/wasm",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  webm: "video/webm",
  pdf: "application/pdf",
};

export function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** The `Content-Type` a file is served with as itself. */
export function contentType(path: string): string {
  return TYPES[extensionOf(path)] ?? "application/octet-stream";
}

export type CodeLoader = "ts" | "tsx" | "js" | "jsx";

const LOADERS: Readonly<Record<string, CodeLoader>> = {
  ts: "ts",
  mts: "ts",
  cts: "ts",
  tsx: "tsx",
  js: "js",
  mjs: "js",
  cjs: "js",
  jsx: "jsx",
};

/** How esbuild reads a code file, `undefined` for anything else. */
export function codeLoader(path: string): CodeLoader | undefined {
  return LOADERS[extensionOf(path)];
}

/** What an import of a path without an extension tries, in order, as Vite does. */
export const RESOLVE_EXTENSIONS: readonly string[] = [
  ".tsx",
  ".ts",
  ".jsx",
  ".js",
  ".mjs",
  ".mts",
  ".json",
];

export function isCssModule(path: string): boolean {
  return path.endsWith(".module.css");
}

export interface SplitUrl {
  path: string;
  query: string;
}

/**
 * A workspace path, no leading slash, from what follows the origin in a URL:
 * `/src/a%20b.ts?raw` is `src/a b.ts` and the query `raw`.
 */
export function splitUrl(url: string): SplitUrl {
  const hash = url.indexOf("#");
  const bare = hash === -1 ? url : url.slice(0, hash);
  const at = bare.indexOf("?");
  const pathname = at === -1 ? bare : bare.slice(0, at);
  const query = at === -1 ? "" : bare.slice(at + 1);
  let path: string;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    path = pathname;
  }
  return { path: path.replace(/^\/+/, ""), query };
}

/** A workspace path joined to a relative specifier, `..` and `.` applied. */
export function resolveSpecifier(importer: string, specifier: string): string {
  const base = specifier.startsWith("/") ? "file:///" : `file:///${importer}`;
  const url = new URL(specifier.startsWith("/") ? specifier.slice(1) : specifier, base);
  return decodeURIComponent(url.pathname.slice(1));
}

/** A workspace path as a URL path on the preview origin. */
export function urlOf(path: string): string {
  return `/${path.split("/").map(encodeURIComponent).join("/")}`;
}
