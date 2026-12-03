/**
 * How `barq()` turns its options into plugins, without running a build.
 *
 * Each hook is called the way Vite calls it, with only what it reads.
 */

import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

import { SERVER_ENTRY_ID, isProviderOwned } from "../src/start.ts";

import { boundaryModules } from "../src/boundary.ts";
import { type ScanFlag, consumerOf } from "../src/environment.ts";
import barq, { type BarqOptions } from "../src/index.ts";
import { cleanUp, project } from "./project.ts";

afterAll(cleanUp);

function named(plugins: readonly Plugin[], name: string): Plugin {
  const found = plugins.find((plugin) => plugin.name === name);
  if (found === undefined) throw new Error(`no plugin named ${name}`);
  return found;
}

type Hook = (...args: unknown[]) => unknown;

interface HandlerHook {
  handler: Hook;
}

interface ResolvedConditions {
  conditions?: string[];
  externalConditions?: string[];
}

interface ConditionsProbe {
  conditions?: string[];
}

interface EnvironmentProbe {
  consumer: string;
  resolve?: ConditionsProbe;
}

interface DedupeProbe {
  dedupe: string[];
}

interface ExperimentalProbe {
  bundledDev?: boolean;
}

interface ConfigOutput {
  resolve: DedupeProbe;
  experimental?: ExperimentalProbe;
}

function hook(plugin: Plugin, name: keyof Plugin): Hook {
  const value = plugin[name] as Hook | HandlerHook | undefined;
  if (value === undefined) throw new Error(`${plugin.name} has no ${name}`);
  return typeof value === "function" ? value : value.handler;
}

const logger = { warn: () => undefined, info: () => undefined };

/** `config` then `configResolved` on `barq:config`, against a project root. */
async function resolveIn(options: BarqOptions, root: string, command = "build"): Promise<Plugin[]> {
  const plugins = await barq(options);
  const config = named(plugins, "barq:config");
  hook(config, "config").call(config, { root }, { command, mode: "production" });
  hook(config, "configResolved").call(config, { root, logger });
  return plugins;
}

/** The conditions `configEnvironment` leaves an environment with. */
async function conditionsFor(
  options: BarqOptions,
  name: "client" | "ssr",
  command: "serve" | "build",
  own?: readonly string[],
): Promise<ResolvedConditions> {
  const plugins = await barq(options);
  const config = named(plugins, "barq:config");
  hook(config, "config").call(config, {}, { command, mode: "development" });
  const environment: EnvironmentProbe = {
    consumer: name === "client" ? "client" : "server",
    ...(own === undefined ? {} : { resolve: { conditions: [...own] } }),
  };
  hook(config, "configEnvironment").call(config, name, environment, {});
  return environment.resolve ?? {};
}

describe("what each shape composes", () => {
  test("`barq()` is the compiler, the markers and the config policy, and no server", async () => {
    const names = (await barq()).map((plugin) => plugin.name);
    expect(names).toContain("barq-compiler");
    expect(names).toContain("barq:boundary-modules");
    expect(names).toContain("barq:config");
    expect(names.some((name) => name.startsWith("barq-start:"))).toBe(false);
    expect(names).not.toContain("barq:env");
  });

  test("`start` adds the server half and typed env, with one compiler between them", async () => {
    const names = (await barq({ start: true })).map((plugin) => plugin.name);
    for (const name of [
      "barq-start:entries",
      "barq-start:manifest",
      "barq-start:dev",
      "barq:env",
    ]) {
      expect(names).toContain(name);
    }
    expect(names.filter((name) => name === "barq-compiler")).toHaveLength(1);
  });

  test("the router runs before the compiler, which lowers the JSX it splits", async () => {
    const names = (await barq({ start: true })).map((plugin) => plugin.name);
    expect(names.indexOf("barq-router")).toBeGreaterThan(-1);
    expect(names.indexOf("barq-router")).toBeLessThan(names.indexOf("barq-compiler"));
  });

  test("`router: false` leaves file routes out", async () => {
    const names = (await barq({ router: false })).map((plugin) => plugin.name);
    expect(names).not.toContain("barq-router");
  });

  test("every plugin is shared across environments, so they hold one closure", async () => {
    for (const plugin of await barq({ ssr: true, start: true })) {
      expect(plugin.sharedDuringBuild, plugin.name).toBe(true);
    }
  });
});

describe("`ssr` has one meaning", () => {
  async function serverEntry(options: BarqOptions): Promise<string> {
    const entries = named(await barq(options), "barq-start:entries");
    const resolved = hook(entries, "resolveId").call(entries, SERVER_ENTRY_ID) as string;
    return hook(entries, "load").call(entries, resolved) as string;
  }

  test("with it, the server renders pages", async () => {
    expect(await serverEntry({ ssr: true, start: true })).not.toContain("pages: false");
  });

  test("without it, the server answers functions and routes and renders no page", async () => {
    expect(await serverEntry({ start: true })).toContain("pages: false");
  });

  test("`start.spa` renders a shell on the server and hydrates it, so it needs `ssr`", async () => {
    const config = named(await barq({ start: { spa: { enabled: true } } }), "barq:config");
    expect(() =>
      hook(config, "config").call(config, {}, { command: "build", mode: "production" }),
    ).toThrow("needs `ssr: true`");
  });
});

describe("resolution", () => {
  test("under `vite dev`, both halves resolve the development builds", async () => {
    const client = await conditionsFor({}, "client", "serve");
    const server = await conditionsFor({}, "ssr", "serve");
    expect(client.conditions?.slice(0, 2)).toEqual(["barq", "development"]);
    expect(server.conditions?.slice(0, 2)).toEqual(["barq", "development"]);
    expect(client.conditions).toContain("browser");
    expect(server.conditions).toContain("node");
    // What Node loads by itself for the server, too.
    expect(server.externalConditions?.[0]).toBe("development");
    expect(client.externalConditions).toBeUndefined();
  });

  test("a build names no `development`", async () => {
    const server = await conditionsFor({}, "ssr", "build");
    expect(server.conditions).not.toContain("development");
    expect(server.externalConditions).toBeUndefined();
  });

  test("`dev: false` serves the production builds under `vite dev`", async () => {
    const client = await conditionsFor({ dev: false }, "client", "serve");
    expect(client.conditions).not.toContain("development");
    expect(client.conditions).not.toContain("development|production");
    expect(client.conditions).toContain("production");
  });

  test("`conditions` reaches the server environment, which a top-level list does not", async () => {
    const server = await conditionsFor({ conditions: ["bun"] }, "ssr", "build");
    expect(server.conditions?.slice(0, 2)).toEqual(["barq", "bun"]);
  });

  /**
   * Vite applies its default conditions only where none were given, so a list
   * holding `barq` alone would remove `module`, `browser` or `node`, and
   * `development|production`, from every environment. The last of those is
   * what selects a dependency's development build under `vite dev`.
   */
  test("the barq condition goes in front of Vite's defaults, which it keeps", async () => {
    const client = await conditionsFor({}, "client", "build");
    expect(client.conditions?.[0]).toBe("barq");
    expect(client.conditions).toContain("browser");
    expect(client.conditions).toContain("development|production");

    const server = await conditionsFor({}, "ssr", "build");
    expect(server.conditions?.[0]).toBe("barq");
    expect(server.conditions).toContain("node");
    expect(server.conditions).not.toContain("browser");
    expect(server.conditions).toContain("development|production");

    // A list the application wrote is the application's: only `barq` is added.
    const own = await conditionsFor({}, "client", "build", ["custom"]);
    expect(own.conditions).toEqual(["barq", "custom"]);
  });

  test("`compilePackages: false` names no barq condition", async () => {
    const client = await conditionsFor({ compiler: { compilePackages: false } }, "client", "build");
    expect(client.conditions).not.toContain("barq");
  });

  test("the runtime is deduped to the copy the project can reach", async () => {
    const root = project("minimal");
    const config = named(await barq(), "barq:config");
    const out = hook(config, "config").call(
      config,
      { root },
      { command: "build", mode: "production" },
    ) as ConfigOutput;
    expect(out.resolve.dedupe).toContain("@barqjs/core");
  });
});

describe("file routes", () => {
  test("a project with no routes directory gets no table", async () => {
    const root = project("minimal");
    const plugins = await resolveIn({}, root);
    const router = named(plugins, "barq-router");
    hook(router, "configResolved").call(router, { root, base: "/", command: "build", logger });
    expect(existsSync(join(root, "src", "routeTree.gen.ts"))).toBe(false);
  });

  test("`router: true` without a routes directory is an error, not an empty table", async () => {
    await expect(resolveIn({ router: true }, project("minimal"))).rejects.toThrow(
      "no `src/routes` directory",
    );
  });

  test("`start.verify` without file routes is an error, not a check of nothing", async () => {
    await expect(resolveIn({ start: { verify: true } }, project("minimal"))).rejects.toThrow(
      "no file routes",
    );
  });

  test("with a routes directory both resolve", async () => {
    await resolveIn({ ssr: true, router: true, start: { verify: true } }, project("full-stack"));
  });
});

describe("environments, by consumer", () => {
  test("the consumer decides, and a context with none falls back to the `ssr` flag", () => {
    expect(consumerOf({ name: "worker", config: { consumer: "client" } })).toBe("client");
    expect(consumerOf({ name: "client", config: { consumer: "server" } })).toBe("server");
    expect(consumerOf(undefined, { ssr: true })).toBe("server");
    expect(consumerOf(undefined)).toBe("client");
  });

  test("a server environment with no runner here, or one that dispatches itself, is a host's", () => {
    expect(isProviderOwned({})).toBe(true);
    expect(isProviderOwned({ runner: {}, dispatchFetch: () => undefined })).toBe(true);
    expect(isProviderOwned({ runner: {} })).toBe(false);
  });
});

describe("`server-only` and `client-only`", () => {
  function resolveMarker(
    id: string,
    consumer: "client" | "server",
    options: ScanFlag = {},
  ): unknown {
    const plugin = boundaryModules();
    const context = {
      environment: { config: { consumer } },
      error(message: string): never {
        throw new Error(message);
      },
    };
    return hook(plugin, "resolveId").call(context, id, "/app/src/db.ts", options);
  }

  test("`server-only` in the browser bundle fails, naming the importer", () => {
    expect(() => resolveMarker("server-only", "client")).toThrow("/app/src/db.ts");
    expect(resolveMarker("server-only", "server")).toBeString();
  });

  test("`client-only` in the server bundle fails", () => {
    expect(() => resolveMarker("client-only", "server")).toThrow('imports "client-only"');
    expect(resolveMarker("client-only", "client")).toBeString();
  });

  test("the dependency scanner reads the raw graph, so it is never refused", () => {
    expect(resolveMarker("server-only", "client", { scan: true })).toBeString();
  });

  test("anything else is not the plugin's", () => {
    expect(resolveMarker("server-only-ish", "client")).toBeNull();
  });
});

describe("bundled dev mode (Rolldown)", () => {
  async function configResult(
    options: BarqOptions,
    user: Record<string, unknown>,
    command: "serve" | "build",
  ): Promise<ConfigOutput> {
    const plugins = await barq(options);
    const config = named(plugins, "barq:config");
    return hook(config, "config").call(config, user, {
      command,
      mode: command === "serve" ? "development" : "production",
    }) as ConfigOutput;
  }

  test("enables Rolldown bundledDev by default during serve, not build", async () => {
    const serveOut = await configResult({}, {}, "serve");
    expect(serveOut.experimental?.bundledDev).toBe(true);

    const buildOut = await configResult({}, {}, "build");
    expect(buildOut.experimental).toBeUndefined();
  });

  test("respects bundledDev: false opt-out and user experimental.bundledDev: false", async () => {
    const pluginOptOut = await configResult({ bundledDev: false }, {}, "serve");
    expect(pluginOptOut.experimental).toBeUndefined();

    const userOptOut = await configResult({}, { experimental: { bundledDev: false } }, "serve");
    expect(userOptOut.experimental).toBeUndefined();
  });
});
