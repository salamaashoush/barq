import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

export const VIRTUAL_DIR = ".barq/rsbuild";

export const CLIENT_ENTRY_SPEC = "virtual:barq-entry-client";
export const SERVER_ENTRY_SPEC = "virtual:barq-entry-server";
export const SERVE_ENTRY_SPEC = "virtual:barq-entry-serve";
export const MANIFEST_SPEC = "virtual:barq-server-fns";
export const CLIENT_ASSETS_SPEC = "virtual:barq-client-assets";
export const ROUTE_ASSETS_SPEC = "virtual:barq-route-assets";
export const ROUTER_ENTRY_SPEC = "#barq-router-entry";
export const START_ENTRY_SPEC = "#barq-start-entry";

export const CLIENT_ASSETS_FILE = "barq-client-assets.json";

const ENTRY_EXTENSIONS = [".tsx", ".ts", ".jsx", ".js"];

export function probeUserFile(root: string, stem: string): string | null {
  for (const ext of ENTRY_EXTENSIONS) {
    const candidate = join(root, `${stem}${ext}`);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function virtualPath(root: string, name: string): string {
  return join(root, VIRTUAL_DIR, name);
}

export function defaultClientEntry(): string {
  return [
    `import { startClient } from "@barqjs/router/client";`,
    ``,
    `await startClient();`,
    ``,
  ].join("\n");
}

export function defaultServerEntry(pages: boolean): string {
  const shared =
    "inlineCss: async (routes) => collectCssParts(await devStylesheets(routes)), requestCss: collectRequestCss";
  const options = pages ? `{ ${shared} }` : `{ pages: false, ${shared} }`;
  return [
    `import { createStartHandler } from "@barqjs/router/server";`,
    `import { collectCssParts, setCssSink } from "@barqjs/css";`,
    `import { collectRequestCss, devStylesheets, installCssSink } from "@barqjs/start";`,
    ``,
    `installCssSink(setCssSink);`,
    ``,
    `export default createStartHandler(${options});`,
    ``,
  ].join("\n");
}

export interface ServerEntryOptions {
  readonly port?: number;
  readonly hostname?: string;
  readonly static?: boolean;
  readonly headers?: Record<string, string>;
  readonly maxBodySize?: number;
  readonly maxFormSize?: number;
  readonly trustProxy?: boolean | number | string;
  readonly allowedOrigins?: readonly string[];
  readonly setup?: readonly string[];
}

export function defaultServeEntry(
  server: ServerEntryOptions | undefined,
  spa: string | null,
  root: string,
): string {
  const assets = server?.static ?? true;
  const options: string[] = [`fetch: handler.fetch`, `around: handler.around`];
  const setups = (server?.setup ?? []).map((file) => resolve(root, file));
  if (setups.length > 0) {
    options.push(`setup: [${setups.map((_, at) => `setup${at}`).join(", ")}]`);
  }
  if (server?.headers !== undefined) options.push(`headers: ${JSON.stringify(server.headers)}`);
  if (assets) {
    options.push(
      `static: { dir: new URL(/* webpackIgnore: true */ "../client", import.meta.url) }`,
    );
  }
  if (spa !== null) {
    options.push(
      `spa: new URL(/* webpackIgnore: true */ ${JSON.stringify(`../client/${spa}`)}, import.meta.url)`,
    );
  }
  const port = server?.port ?? 3000;
  options.push(`port: Number(process.env.PORT ?? ${port})`);
  if (server?.hostname !== undefined) options.push(`hostname: ${JSON.stringify(server.hostname)}`);
  if (server?.maxBodySize !== undefined) options.push(`maxBodySize: ${server.maxBodySize}`);
  if (server?.maxFormSize !== undefined) options.push(`maxFormSize: ${server.maxFormSize}`);
  if (server?.trustProxy !== undefined) {
    options.push(`trustProxy: ${JSON.stringify(server.trustProxy)}`);
  }
  if (server?.allowedOrigins !== undefined) {
    options.push(`allowedOrigins: ${JSON.stringify(server.allowedOrigins)}`);
  }

  return [
    `import { serveBarq } from "@barqjs/start/serve";`,
    ``,
    `import handler from "${SERVER_ENTRY_SPEC}";`,
    ...setups.map((file, at) => `import setup${at} from ${JSON.stringify(file)};`),
    ``,
    `await serveBarq({ ${options.join(", ")} });`,
    ``,
  ].join("\n");
}

export function defaultRouterEntry(routeTreeAbsPath: string): string {
  return [
    `import { createRouter } from "@barqjs/router";`,
    `import { routeTree } from ${JSON.stringify(routeTreeAbsPath)};`,
    ``,
    `export function getRouter() {`,
    `  return createRouter({ routeTree });`,
    `}`,
    ``,
  ].join("\n");
}

export function defaultStartEntry(): string {
  return `export default undefined;\n`;
}

export interface ServerFnExport {
  readonly id: string;
  readonly name: string;
}

export interface ServerFnRecord {
  readonly file: string;
  readonly exports: readonly ServerFnExport[];
}

export function serverFnManifestModule(records: readonly ServerFnRecord[]): string {
  const lines: string[] = [`import { mount } from "@barqjs/start/server";`];
  records.forEach((record, index) => {
    lines.push(`import * as _m${index} from ${JSON.stringify(record.file)};`);
  });
  records.forEach((record, index) => {
    for (const entry of record.exports) {
      lines.push(`mount(${JSON.stringify(entry.id)}, _m${index}[${JSON.stringify(entry.name)}]);`);
    }
  });
  lines.push("");
  return lines.join("\n");
}

export function clientAssetsDevModule(): string {
  return [
    `const read = () => globalThis.__BARQ_RSBUILD_CLIENT_ASSETS__ ?? { scripts: [], css: [] };`,
    `export const clientAssets = {`,
    `  get scripts() { return read().scripts; },`,
    `  get css() { return read().css; },`,
    `  get atoms() { return read().atoms; },`,
    `  get preload() { return read().preload; },`,
    `};`,
    ``,
  ].join("\n");
}

export function clientAssetsProdModule(): string {
  return [
    `import { readFileSync } from "node:fs";`,
    `let loaded;`,
    `function read() {`,
    `  if (loaded === undefined) {`,
    `    try {`,
    `      const raw = readFileSync(new URL(/* webpackIgnore: true */ "../client/${CLIENT_ASSETS_FILE}", import.meta.url), "utf8");`,
    `      loaded = JSON.parse(raw).clientAssets ?? { scripts: [], css: [] };`,
    `    } catch {`,
    `      loaded = { scripts: [], css: [] };`,
    `    }`,
    `  }`,
    `  return loaded;`,
    `}`,
    `export const clientAssets = {`,
    `  get scripts() { return read().scripts; },`,
    `  get css() { return read().css; },`,
    `  get atoms() { return read().atoms; },`,
    `  get preload() { return read().preload; },`,
    `};`,
    ``,
  ].join("\n");
}

export function routeAssetsDevModule(): string {
  return [
    `export const routeAssets = {};`,
    `export const routeCss = {};`,
    `export const routeEntries = {};`,
    `export const atomsCss = undefined;`,
    ``,
  ].join("\n");
}

export function routeAssetsProdModule(): string {
  return [
    `import { readFileSync } from "node:fs";`,
    `let loaded;`,
    `function read() {`,
    `  if (loaded === undefined) {`,
    `    try {`,
    `      const raw = readFileSync(new URL(/* webpackIgnore: true */ "../client/${CLIENT_ASSETS_FILE}", import.meta.url), "utf8");`,
    `      loaded = JSON.parse(raw);`,
    `    } catch {`,
    `      loaded = { routeAssets: {}, routeCss: {}, routeEntries: {}, atomsCss: undefined };`,
    `    }`,
    `  }`,
    `  return loaded;`,
    `}`,
    `export const routeAssets = new Proxy({}, {`,
    `  get(_, key) { return read().routeAssets?.[key]; },`,
    `  ownKeys() { return Object.keys(read().routeAssets ?? {}); },`,
    `  getOwnPropertyDescriptor(_, key) {`,
    `    const obj = read().routeAssets ?? {};`,
    `    return key in obj ? { enumerable: true, configurable: true, value: obj[key] } : undefined;`,
    `  },`,
    `});`,
    `export const routeCss = new Proxy({}, {`,
    `  get(_, key) { return read().routeCss?.[key]; },`,
    `  ownKeys() { return Object.keys(read().routeCss ?? {}); },`,
    `  getOwnPropertyDescriptor(_, key) {`,
    `    const obj = read().routeCss ?? {};`,
    `    return key in obj ? { enumerable: true, configurable: true, value: obj[key] } : undefined;`,
    `  },`,
    `});`,
    `export const routeEntries = new Proxy({}, {`,
    `  get(_, key) { return read().routeEntries?.[key]; },`,
    `  ownKeys() { return Object.keys(read().routeEntries ?? {}); },`,
    `  getOwnPropertyDescriptor(_, key) {`,
    `    const obj = read().routeEntries ?? {};`,
    `    return key in obj ? { enumerable: true, configurable: true, value: obj[key] } : undefined;`,
    `  },`,
    `});`,
    `export const atomsCss = read().atomsCss;`,
    ``,
  ].join("\n");
}
