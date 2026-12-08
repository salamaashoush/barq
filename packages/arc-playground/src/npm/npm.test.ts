import { afterEach, describe, expect, test } from "bun:test";
import { type VirtualFs, type VirtualFsTree, virtualFs } from "@barqjs/arc-workbench";

import { type PreviewRequest } from "../preview/protocol.ts";
import { type PreviewServer, previewServer } from "../preview/server.ts";
import { type PackageCache, memoryPackageCache } from "./cache.ts";
import {
  FIXTURE_PACKAGES,
  type FixturePackage,
  type FixtureResponse,
  fixtureRegistry,
  packTarball,
} from "./fixtures/registry.ts";
import { LOCK_FILE, formatLock, parseLock } from "./lock.ts";
import { type NpmOptions, typesPackageName } from "./index.ts";
import { type Packument, pickVersion, registryClient } from "./registry.ts";
import { unpackTarball } from "./tar.ts";

const REGISTRY = "https://registry.test";

interface Network {
  fetch: NonNullable<NpmOptions["fetch"]>;
  /** Every URL asked for, in order. */
  requests: string[];
  /** Answers to give first for a path, before the registry's own. */
  failures: Map<string, (FixtureResponse | "offline")[]>;
  offline: boolean;
}

function network(): Network {
  const registry = fixtureRegistry(REGISTRY);
  const state: Network = {
    requests: [],
    failures: new Map(),
    offline: false,
    fetch: async (url) => {
      state.requests.push(url);
      const path = new URL(url).pathname;
      const queued = state.failures.get(path)?.shift();
      if (state.offline || queued === "offline") throw new TypeError("Failed to fetch");
      const answer = queued ?? registry(path);
      return new Response(answer.body.slice(), { status: answer.status, headers: answer.headers });
    },
  };
  return state;
}

function app(
  dependencies: Record<string, string>,
  main: string,
  extra: VirtualFsTree = {},
): VirtualFs {
  return virtualFs({
    "package.json": `${JSON.stringify({ name: "app", private: true, dependencies }, null, 2)}\n`,
    "index.html":
      '<!doctype html><html><head></head><body><script type="module" src="/src/main.ts"></script></body></html>',
    src: { "main.ts": main, ...extra },
  });
}

let servers: PreviewServer[] = [];

function serve(
  fs: VirtualFs,
  net: Network,
  cache: PackageCache = memoryPackageCache(),
): PreviewServer {
  const server = previewServer({
    fs,
    idleMs: 20,
    npm: { registry: REGISTRY, fetch: net.fetch, cache },
  });
  servers.push(server);
  return server;
}

afterEach(() => {
  for (const server of servers) server.dispose();
  servers = [];
});

function get(url: string, destination = "script"): PreviewRequest {
  return { url, method: "GET", destination, headers: {} };
}

async function text(server: PreviewServer, url: string, destination = "script"): Promise<string> {
  const response = await server.respond(get(url, destination));
  expect(response.status).toBe(200);
  return typeof response.body === "string"
    ? response.body
    : new TextDecoder().decode(response.body);
}

function settle(ms = 120): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe("versions", () => {
  const packument: Packument = {
    name: "date-fns",
    "dist-tags": { latest: "4.1.0", next: "5.0.0-beta.1" },
    versions: Object.fromEntries(
      ["3.5.0", "3.6.0", "3.7.0", "4.1.0", "5.0.0-beta.1"].map((version) => [
        version,
        {
          version,
          ...(version === "3.7.0" ? { deprecated: "broken" } : {}),
          dist: { tarball: `${REGISTRY}/date-fns/-/date-fns-${version}.tgz` },
        },
      ]),
    ),
  };

  test("picks as npm does: latest when in range, else the highest current in range", () => {
    expect(pickVersion(packument, "^4.0.0")).toBe("4.1.0");
    expect(pickVersion(packument, "^3.0.0")).toBe("3.6.0");
    expect(pickVersion(packument, "3.7.0")).toBe("3.7.0");
    expect(pickVersion(packument, ">=3.5.0 <3.6.0 || 3.6.0")).toBe("3.6.0");
    expect(pickVersion(packument, "~3.5")).toBe("3.5.0");
    expect(pickVersion(packument, "*")).toBe("4.1.0");
    expect(pickVersion(packument, "")).toBe("4.1.0");
    expect(pickVersion(packument, "next")).toBe("5.0.0-beta.1");
    expect(pickVersion(packument, "^5.0.0")).toBeUndefined();
    expect(pickVersion(packument, "^5.0.0-beta.0")).toBe("5.0.0-beta.1");
  });

  test("package.json ranges resolve to the versions they allow, pinned or not", async () => {
    const net = network();
    const fs = app(
      { "date-fns": "~3.6.0", "@tanstack/react-query": "5.59.0", react: "^19.0.0" },
      'import { format } from "date-fns";\nimport { useQuery } from "@tanstack/react-query";\nconsole.log(format(0), useQuery);\n',
    );
    const status = await serve(fs, net).build();
    expect(status.problems).toEqual([]);
    const lock = parseLock(fs.read(LOCK_FILE));
    expect(lock.dependencies).toEqual({
      "@tanstack/react-query": "5.59.0",
      "date-fns": "3.6.0",
      react: "19.2.0",
    });
    expect(lock.packages["@tanstack/react-query@5.59.0"]?.dependencies).toEqual({
      "@tanstack/query-core": "5.59.0",
      react: "19.2.0",
    });
    expect(Object.keys(lock.packages).toSorted()).toEqual([
      "@tanstack/query-core@5.59.0",
      "@tanstack/react-query@5.59.0",
      "date-fns@3.6.0",
      "react@19.2.0",
    ]);
  });
});

describe("lock file", () => {
  test("round trips through its text, sorted, and reads nonsense as empty", () => {
    const lock = parseLock(
      JSON.stringify({
        lockfileVersion: 1,
        dependencies: { b: "1.0.0", a: "2.0.0" },
        packages: {
          "b@1.0.0": {
            resolved: "https://r/b.tgz",
            integrity: "sha512-x",
            dependencies: { a: "2.0.0" },
          },
          "a@2.0.0": { resolved: "https://r/a.tgz" },
        },
      }),
    );
    const written = formatLock(lock);
    expect(formatLock(parseLock(written))).toBe(written);
    expect(Object.keys(parseLock(written).dependencies)).toEqual(["a", "b"]);
    expect(parseLock("{")).toEqual({ lockfileVersion: 1, dependencies: {}, packages: {} });
    expect(parseLock('{"lockfileVersion": 7}').packages).toEqual({});
  });

  test("a lock is honoured while it fills the range, then re-resolved, recompiling only its importers", async () => {
    const net = network();
    const fs = app(
      { "date-fns": "^3.0.0 || ^4.0.0", react: "19.2.0" },
      'import { format } from "date-fns";\nimport "./other";\nexport const day = format(0);\n',
      { "other.ts": 'import { useState } from "react";\nexport const state = useState;\n' },
    );
    fs.write(
      LOCK_FILE,
      formatLock({
        lockfileVersion: 1,
        dependencies: { "date-fns": "3.6.0" },
        packages: {
          "date-fns@3.6.0": {
            resolved: `${REGISTRY}/date-fns/-/date-fns-3.6.0.tgz`,
          },
        },
      }),
    );
    const server = serve(fs, net);
    expect((await server.build()).problems).toEqual([]);
    expect(await text(server, "/src/main.ts")).toContain("/@deps/date-fns@3.6.0/index.js");
    expect(net.requests.filter((url) => url.endsWith("/date-fns"))).toEqual([]);
    expect(parseLock(fs.read(LOCK_FILE)).dependencies["date-fns"]).toBe("3.6.0");

    const other = await text(server, "/src/other.ts");
    fs.write("package.json", fs.read("package.json")!.replace("^3.0.0 || ^4.0.0", "^4.0.0"));
    await settle();
    const status = await server.build();
    expect(status.problems).toEqual([]);
    expect(parseLock(fs.read(LOCK_FILE)).dependencies["date-fns"]).toBe("4.1.0");
    expect(await text(server, "/src/main.ts")).toContain("/@deps/date-fns@4.1.0/index.js");
    expect(await text(server, "/src/other.ts")).toBe(other);
    expect(await text(server, "/@deps/date-fns@4.1.0/index.js")).toContain('"4.1.0:"');
  });

  test("an import commented out for a moment keeps its package in the lock", async () => {
    const net = network();
    const fs = app(
      { "date-fns": "3.6.0", react: "19.2.0" },
      'import { format } from "date-fns";\nimport "react";\n',
    );
    const server = serve(fs, net);
    await server.build();
    const before = fs.read(LOCK_FILE);
    fs.write("src/main.ts", 'import "react";\n');
    await settle();
    await server.build();
    expect(fs.read(LOCK_FILE)).toBe(before);
  });
});

describe("prebundling", () => {
  test("one React under the app, its JSX runtime and a library that takes it as a peer", async () => {
    const net = network();
    const fs = app(
      { react: "19.2.0", "@tanstack/react-query": "^5.59.0" },
      [
        'import * as React from "react";',
        'import { jsx } from "react/jsx-runtime";',
        'import { useQuery, QueryClient } from "@tanstack/react-query";',
        "console.log(React, jsx, useQuery, QueryClient);",
        'new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });',
        "",
      ].join("\n"),
      { "worker.ts": 'import { version } from "react";\nself.postMessage(version);\n' },
    );
    const server = serve(fs, net);
    expect((await server.build()).problems).toEqual([]);
    expect(await text(server, "/src/worker.ts")).toContain('from "/@deps/react@19.2.0/index.js"');
    const main = await text(server, "/src/main.ts");
    expect(main).toContain('from "/@deps/react@19.2.0/index.js"');
    expect(main).toContain('from "/@deps/react@19.2.0/jsx-runtime/index.js"');
    expect(main).toContain('from "/@deps/@tanstack/react-query@5.60.0/index.js"');

    const lock = parseLock(fs.read(LOCK_FILE));
    expect(lock.packages["@tanstack/react-query@5.60.0"]?.dependencies?.react).toBe("19.2.0");
    expect(Object.keys(lock.packages).filter((id) => id.startsWith("react@"))).toEqual([
      "react@19.2.0",
    ]);

    const outputs = await Promise.all(
      Object.keys(await dependencyFiles(server)).map((url) => text(server, url)),
    );
    const copies = outputs.join("\n").match(/var instance = \{ copy/g) ?? [];
    expect(copies.length).toBe(1);

    const entry = await text(server, "/@deps/react@19.2.0/index.js");
    for (const name of ["useState", "version", "instance", "__CLIENT_INTERNALS"]) {
      expect(entry).toMatch(new RegExp(`as ${name}[,\\n]`));
    }
    expect(entry).toMatch(/_default as default[,\n]/);
    expect(entry).not.toContain("production");
  });

  test("a library of many modules is one request, plus the chunks it shares", async () => {
    const net = network();
    const fs = app(
      { "date-fns": "3.6.0" },
      'import { format } from "date-fns";\nconsole.log(format(0));\n',
    );
    const server = serve(fs, net);
    await server.build();
    const files = await dependencyFiles(server);
    const entry = await text(server, "/@deps/date-fns@3.6.0/index.js");
    expect(entry).toContain("function addDays");
    expect(entry).toContain("function toDate");
    const imports = [...entry.matchAll(/from "([^"]+)"|import "([^"]+)"/g)];
    expect(imports.length).toBeLessThanOrEqual(1);
    expect(Object.keys(files).length).toBeLessThanOrEqual(2);
  });

  test("exports conditions: import over require, browser over node, subpath patterns", async () => {
    const net = network();
    const fs = app(
      { "date-fns": "3.6.0", "iso-kit": "^2.0.0", react: "19.2.0" },
      [
        'import { addDays } from "date-fns/addDays";',
        'import iso from "iso-kit";',
        'import * as React from "react";',
        "console.log(addDays, iso, React);",
        "",
      ].join("\n"),
    );
    const server = serve(fs, net);
    expect((await server.build()).problems).toEqual([]);
    const subpath = await text(server, "/@deps/date-fns@3.6.0/addDays/index.js");
    expect(subpath).toContain("function addDays");
    expect(subpath).not.toContain("require condition");
    const iso = await text(server, "/@deps/iso-kit@2.0.0/index.js");
    expect(iso).toContain('where: "browser"');
    expect(iso).not.toContain("'node'");
    expect(await text(server, "/@deps/react@19.2.0/index.js")).not.toContain("react-server");
  });

  test("CSS from a package: imported by the app, by the package's own code, and its font", async () => {
    const net = network();
    const fs = app(
      { "styled-kit": "1.2.0" },
      'import "styled-kit/styles.css";\nimport { button } from "styled-kit";\nconsole.log(button);\n',
    );
    const server = serve(fs, net);
    expect((await server.build()).problems).toEqual([]);
    const main = await text(server, "/src/main.ts");
    expect(main).toContain('import "/@npm/styled-kit@1.2.0/dist/styles.css"');
    const asModule = await text(server, "/@npm/styled-kit@1.2.0/dist/styles.css");
    expect(asModule).toContain('document.createElement("style")');
    expect(asModule).toContain("/%40npm/styled-kit%401.2.0/dist/kit.woff2");
    const sheet = await server.respond(get("/@npm/styled-kit@1.2.0/dist/styles.css", "style"));
    expect(sheet.headers["content-type"]).toBe("text/css; charset=utf-8");
    expect(String(sheet.body)).toContain('url("./kit.woff2")');
    const font = await server.respond(get("/@npm/styled-kit@1.2.0/dist/kit.woff2", "font"));
    expect(font.headers["content-type"]).toBe("font/woff2");
    expect(new Uint8Array(font.body as ArrayBuffer).slice(0, 4)).toEqual(
      new Uint8Array([0x77, 0x4f, 0x46, 0x32]),
    );
    expect(await text(server, "/@deps/styled-kit@1.2.0/index.js")).toContain(".kit-button");
  });

  test("a package's own .wasm keeps its URL once bundled", async () => {
    const net = network();
    const fs = app({ "wasm-kit": "0.3.0" }, 'import { add } from "wasm-kit";\nconsole.log(add);\n');
    const server = serve(fs, net);
    expect((await server.build()).problems).toEqual([]);
    expect(await text(server, "/@deps/wasm-kit@0.3.0/index.js")).toContain(
      'new URL("/@npm/wasm-kit@0.3.0/add.wasm", import.meta.url)',
    );
    const wasm = await server.respond(get("/@npm/wasm-kit@0.3.0/add.wasm", ""));
    expect(wasm.headers["content-type"]).toBe("application/wasm");
    expect(new Uint8Array(wasm.body as ArrayBuffer).slice(0, 4)).toEqual(
      new Uint8Array([0, 0x61, 0x73, 0x6d]),
    );
  });

  test("a peer pinned outside the library's range warns and still builds", async () => {
    const net = network();
    const fs = app(
      { react: "19.3.0-canary.1", "@tanstack/react-query": "5.59.0" },
      'import { useQuery } from "@tanstack/react-query";\nconsole.log(useQuery);\n',
    );
    const status = await serve(fs, net).build();
    expect(status.state).toBe("ready");
    expect(status.problems).toEqual([
      {
        severity: "warning",
        message:
          '@tanstack/react-query@5.59.0 expects react "^18 || ^19" as a peer, and the project has 19.3.0-canary.1',
        location: { uri: "package.json", line: 5, column: 1 },
        source: "npm",
      },
    ]);
  });

  test("host packages stand in for the registry", async () => {
    const net = network();
    const fs = app(
      { "@acme/sdk": "*" },
      'import { hello } from "@acme/sdk";\nconsole.log(hello);\n',
    );
    const files = new Map<string, Uint8Array>([
      [
        "package.json",
        new TextEncoder().encode('{ "name": "@acme/sdk", "version": "0.0.1", "module": "sdk.js" }'),
      ],
      ["sdk.js", new TextEncoder().encode('export const hello = "from the host";\n')],
    ]);
    const server = previewServer({
      fs,
      idleMs: 20,
      npm: {
        registry: REGISTRY,
        fetch: net.fetch,
        cache: memoryPackageCache(),
        packages: { "@acme/sdk": files },
      },
    });
    servers.push(server);
    expect((await server.build()).problems).toEqual([]);
    expect(await text(server, "/@deps/@acme/sdk@0.0.1/index.js")).toContain("from the host");
    expect(net.requests).toEqual([]);
  });

  test("a project with no package.json gets no lock for the host's packages its adapter imports", async () => {
    const net = network();
    const fs = virtualFs({
      "index.html":
        '<!doctype html><html><body><script type="module" src="/src/main.ts"></script></body></html>',
      src: {
        "main.ts": 'import { greeting } from "virtual:host/greeting";\nconsole.log(greeting);\n',
      },
    });
    const sdk = new Map<string, Uint8Array>([
      [
        "package.json",
        new TextEncoder().encode('{ "name": "@acme/sdk", "version": "0.0.1", "module": "sdk.js" }'),
      ],
      ["sdk.js", new TextEncoder().encode('export const hello = "from the host";\n')],
    ]);
    const server = previewServer({
      fs,
      idleMs: 20,
      npm: {
        registry: REGISTRY,
        fetch: net.fetch,
        cache: memoryPackageCache(),
        packages: { "@acme/sdk": sdk },
      },
      adapter: {
        env: () => ({
          "virtual:host/greeting": 'export { hello as greeting } from "@acme/sdk";\n',
        }),
      },
    });
    servers.push(server);
    expect((await server.build()).problems).toEqual([]);
    expect(fs.exists(LOCK_FILE)).toBe(false);
    expect(net.requests).toEqual([]);
  });

  test("an optional peer nobody installs fails its import, so a fallback takes over", async () => {
    const encoder = new TextEncoder();
    const net = network();
    const fs = app(
      { "@acme/kit": "*", "@acme/web": "*" },
      'import { runtime } from "@acme/kit";\nruntime().then((one) => console.log(one.name));\n',
    );
    const kit = new Map<string, Uint8Array>([
      [
        "package.json",
        encoder.encode(
          JSON.stringify({
            name: "@acme/kit",
            version: "0.0.1",
            module: "kit.js",
            peerDependencies: { "@acme/node": "^1.0.0", "@acme/web": "^1.0.0" },
            peerDependenciesMeta: {
              "@acme/node": { optional: true },
              "@acme/web": { optional: true },
            },
          }),
        ),
      ],
      [
        "kit.js",
        encoder.encode(
          'export const runtime = () => import("@acme/node").catch(() => import("@acme/web"));\n',
        ),
      ],
    ]);
    const web = new Map<string, Uint8Array>([
      [
        "package.json",
        encoder.encode('{ "name": "@acme/web", "version": "1.0.0", "module": "web.js" }'),
      ],
      ["web.js", encoder.encode('export const name = "web";\n')],
    ]);
    const server = previewServer({
      fs,
      idleMs: 20,
      npm: {
        registry: REGISTRY,
        fetch: net.fetch,
        cache: memoryPackageCache(),
        packages: { "@acme/kit": kit, "@acme/web": web },
      },
    });
    servers.push(server);
    expect((await server.build()).problems).toEqual([]);
    expect(net.requests).toEqual([]);
    const entry = "/@deps/@acme/kit@0.0.1/index.js";
    const kitCode = await text(server, entry);
    const chunk = /import\("(\.\.\/\.\.\/chunks\/node-[^"]+)"\)/.exec(kitCode)?.[1] ?? "";
    expect(await text(server, new URL(chunk, `https://x${entry}`).pathname)).toContain(
      "Cannot find module '@acme/node'",
    );
  });
});

async function dependencyFiles(server: PreviewServer): Promise<Record<string, true>> {
  const main = await text(server, "/");
  void main;
  const found: Record<string, true> = {};
  const queue = [...(await text(server, "/src/main.ts")).matchAll(/"(\/@deps\/[^"]+)"/g)].map(
    (m) => m[1] as string,
  );
  while (queue.length > 0) {
    const url = queue.shift() as string;
    if (found[url]) continue;
    found[url] = true;
    const code = await text(server, url);
    for (const match of code.matchAll(/(?:from|import) "(\.{1,2}\/[^"]+)"/g)) {
      queue.push(new URL(match[1] as string, `https://x${url}`).pathname);
    }
  }
  return found;
}

describe("the registry", () => {
  test("a package missing from it, or no version in range, is a problem where it is imported", async () => {
    const net = network();
    const fs = app(
      { "left-pad-nope": "1.0.0", "date-fns": "^9.0.0" },
      'import pad from "left-pad-nope";\nimport { format } from "date-fns";\nimport { x } from "undeclared";\nconsole.log(pad, format, x);\n',
    );
    const status = await serve(fs, net).build();
    expect(status.state).toBe("failed");
    expect(
      status.problems.map((one) => [one.location.uri, one.location.line, one.message]),
    ).toEqual([
      [
        "src/main.ts",
        1,
        `Could not resolve "left-pad-nope": left-pad-nope is not in the registry ${REGISTRY}`,
      ],
      ["src/main.ts", 2, 'Could not resolve "date-fns": No version of date-fns matches "^9.0.0"'],
      [
        "src/main.ts",
        3,
        'Could not resolve "undeclared": "undeclared" is not a dependency in package.json',
      ],
    ]);
  });

  test("a failure below the project's own dependencies is a problem on its package.json line", async () => {
    const net = network();
    const failure: FixtureResponse = { status: 500, headers: {}, body: "" };
    net.failures.set("/@tanstack/query-core/-/query-core-5.59.0.tgz", [failure, failure]);
    const fs = app(
      { react: "19.2.0", "@tanstack/react-query": "5.59.0" },
      'import { useQuery } from "@tanstack/react-query";\nconsole.log(useQuery);\n',
    );
    const status = await serve(fs, net).build();
    expect(status.state).toBe("failed");
    expect(status.problems).toHaveLength(1);
    expect(status.problems[0]?.location).toEqual({ uri: "package.json", line: 6, column: 1 });
    expect(status.problems[0]?.message).toContain(
      `The registry answered 500 for ${REGISTRY}/@tanstack/query-core/-/query-core-5.59.0.tgz`,
    );
    expect(status.problems[0]?.source).toBe("npm");
  });

  test("a throttled request waits for Retry-After and tries again; integrity is checked", async () => {
    const net = network();
    net.failures.set("/date-fns", [
      { status: 429, headers: { "retry-after": "0" }, body: "" },
      { status: 503, headers: { "retry-after": "0" }, body: "" },
    ]);
    const fs = app(
      { "date-fns": "3.6.0" },
      'import { format } from "date-fns";\nconsole.log(format);\n',
    );
    expect((await serve(fs, net).build()).problems).toEqual([]);
    expect(net.requests.filter((url) => url === `${REGISTRY}/date-fns`)).toHaveLength(3);

    const registry = registryClient({
      registry: REGISTRY,
      cache: memoryPackageCache(),
      fetch: net.fetch,
      concurrency: 2,
    });
    const url = `${REGISTRY}/date-fns/-/date-fns-3.6.0.tgz`;
    await expect(registry.tarball(url, "sha512-AAAA")).rejects.toThrow(
      "does not match its integrity sha512",
    );
    const tarball = await registry.tarball(url, undefined, undefined);
    const files = await unpackTarball(tarball);
    expect([...files.keys()].toSorted()).toContain("_lib/toDate.js");
  });

  test("requests go a few at a time", async () => {
    let running = 0;
    let most = 0;
    const net = network();
    const registry = registryClient({
      registry: REGISTRY,
      cache: memoryPackageCache(),
      concurrency: 2,
      fetch: async (url, init) => {
        running++;
        most = Math.max(most, running);
        await settle(10);
        running--;
        return net.fetch(url, init);
      },
    });
    await Promise.all(
      ["react", "date-fns", "iso-kit", "wasm-kit", "styled-kit"].map((name) =>
        registry.packument(name),
      ),
    );
    expect(most).toBe(2);
  });
});

describe("the cache", () => {
  test("a project reopened with its lock and cache asks the network for nothing", async () => {
    const net = network();
    const cache = memoryPackageCache();
    const fs = app(
      { react: "19.2.0", "@tanstack/react-query": "5.59.0", "styled-kit": "1.2.0" },
      'import { useQuery } from "@tanstack/react-query";\nimport "styled-kit/styles.css";\nconsole.log(useQuery);\n',
    );
    const first = serve(fs, net, cache);
    await first.build();
    const entry = await text(first, "/@deps/@tanstack/react-query@5.59.0/index.js");
    first.dispose();
    const online = net.requests.length;
    expect(online).toBeGreaterThan(0);

    net.offline = true;
    const again = serve(fs, net, cache);
    expect((await again.build()).problems).toEqual([]);
    expect(await text(again, "/@deps/@tanstack/react-query@5.59.0/index.js")).toBe(entry);
    expect(await text(again, "/@npm/styled-kit@1.2.0/dist/styles.css")).toContain("kit.woff2");
    expect(net.requests.length).toBe(online);
  });

  test("offline without a lock, registry metadata comes from the cache", async () => {
    const net = network();
    const cache = memoryPackageCache();
    const fs = app(
      { "date-fns": "^3.0.0" },
      'import { format } from "date-fns";\nconsole.log(format);\n',
    );
    await serve(fs, net, cache).build();
    fs.remove(LOCK_FILE);
    net.offline = true;
    const status = await serve(fs, net, cache).build();
    expect(status.problems).toEqual([]);
    expect(parseLock(fs.read(LOCK_FILE)).dependencies["date-fns"]).toBe("3.6.0");
  });
});

describe("tarballs", () => {
  test("unpack without their top folder and without files a preview never loads", async () => {
    const fixture = FIXTURE_PACKAGES.find((one) => one.name === "@tanstack/react-query")!;
    const files = await unpackTarball(packTarball(fixture));
    expect([...files.keys()].toSorted()).toEqual([
      "build/legacy/index.cjs",
      "build/modern/index.js",
      "build/modern/useQuery.js",
      "package.json",
    ]);
  });
});

function customNetwork(extra: readonly FixturePackage[]): Network {
  const registry = fixtureRegistry(REGISTRY, [...FIXTURE_PACKAGES, ...extra]);
  const state: Network = {
    requests: [],
    failures: new Map(),
    offline: false,
    fetch: async (url) => {
      state.requests.push(url);
      const path = new URL(url).pathname;
      const queued = state.failures.get(path)?.shift();
      if (state.offline || queued === "offline") throw new TypeError("Failed to fetch");
      const answer = queued ?? registry(path);
      return new Response(answer.body.slice(), { status: answer.status, headers: answer.headers });
    },
  };
  return state;
}

describe("declarations and @types auto-fetch", () => {
  test("mangles scoped and unscoped package names to @types/*", () => {
    expect(typesPackageName("lodash")).toBe("@types/lodash");
    expect(typesPackageName("@scope/pkg")).toBe("@types/scope__pkg");
  });

  test("auto-fetches @types/* for untyped packages, skips typed/hosted ones, and caches 404 misses", async () => {
    const extra: FixturePackage[] = [
      {
        name: "plain-lib",
        version: "1.0.0",
        files: {
          "package.json": JSON.stringify({
            name: "plain-lib",
            version: "1.0.0",
            type: "module",
            main: "index.js",
          }),
          "index.js": "export const answer = 42;\n",
        },
      },
      {
        name: "@types/plain-lib",
        version: "1.0.2",
        files: {
          "package.json": JSON.stringify({
            name: "@types/plain-lib",
            version: "1.0.2",
            types: "index.d.ts",
          }),
          "index.d.ts": "export declare const answer: number;\n",
        },
      },
      {
        name: "@acme/untyped",
        version: "2.0.0",
        files: {
          "package.json": JSON.stringify({
            name: "@acme/untyped",
            version: "2.0.0",
            type: "module",
            main: "index.js",
          }),
          "index.js": "export const greet = (x) => x;\n",
        },
      },
      {
        name: "@types/acme__untyped",
        version: "2.0.1",
        files: {
          "package.json": JSON.stringify({
            name: "@types/acme__untyped",
            version: "2.0.1",
            types: "index.d.ts",
          }),
          "index.d.ts": "export declare function greet(x: string): string;\n",
        },
      },
      {
        name: "no-types-anywhere",
        version: "1.0.0",
        files: {
          "package.json": JSON.stringify({
            name: "no-types-anywhere",
            version: "1.0.0",
            type: "module",
            main: "index.js",
          }),
          "index.js": "export const z = 0;\n",
        },
      },
    ];
    const net = customNetwork(extra);
    const fs = app(
      {
        "plain-lib": "1.0.0",
        "@acme/untyped": "2.0.0",
        "no-types-anywhere": "1.0.0",
        "@tanstack/react-query": "5.59.0",
        react: "19.2.0",
        "@host/sdk": "*",
      },
      [
        'import { answer } from "plain-lib";',
        'import { greet } from "@acme/untyped";',
        'import { z } from "no-types-anywhere";',
        'import { useQuery } from "@tanstack/react-query";',
        'import { sdk } from "@host/sdk";',
        "console.log(answer, greet, z, useQuery, sdk);",
        "",
      ].join("\n"),
    );
    const encoder = new TextEncoder();
    const hostSdk = new Map<string, Uint8Array>([
      [
        "package.json",
        encoder.encode('{ "name": "@host/sdk", "version": "0.1.0", "module": "index.js" }'),
      ],
      ["index.js", encoder.encode("export const sdk = 1;\n")],
    ]);
    const server = previewServer({
      fs,
      idleMs: 20,
      npm: {
        registry: REGISTRY,
        fetch: net.fetch,
        cache: memoryPackageCache(),
        packages: { "@host/sdk": hostSdk },
      },
    });
    servers.push(server);
    expect((await server.build()).problems).toEqual([]);

    const decls = await server.declarations();
    // Own declarations from tarball are preserved
    expect(decls["node_modules/@tanstack/react-query/build/modern/index.d.ts"]).toContain(
      "export {};",
    );
    // Auto-fetched @types/* for unscoped and scoped untyped packages
    expect(decls["node_modules/@types/plain-lib/index.d.ts"]).toContain(
      "export declare const answer: number;",
    );
    expect(decls["node_modules/@types/plain-lib/package.json"]).toContain("@types/plain-lib");
    expect(decls["node_modules/@types/acme__untyped/index.d.ts"]).toContain(
      "export declare function greet(x: string): string;",
    );
    // Did NOT look up @types for a package that already ships .d.ts or for a host package
    expect(
      net.requests.some(
        (url) => url.includes("tanstack__react-query") || url.includes("host__sdk"),
      ),
    ).toBe(false);

    // 404 miss for @types/no-types-anywhere was requested once, and cached for subsequent calls
    const missesBefore = net.requests.filter((url) => url.includes("no-types-anywhere")).length;
    const reqCountBefore = net.requests.length;
    const declsAgain = await server.declarations();
    expect(declsAgain["node_modules/@types/plain-lib/index.d.ts"]).toContain(
      "export declare const answer: number;",
    );
    expect(net.requests.filter((url) => url.includes("no-types-anywhere")).length).toBe(
      missesBefore,
    );
    expect(net.requests.length).toBe(reqCountBefore);
  });
});
