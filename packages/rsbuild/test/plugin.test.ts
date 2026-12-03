import { afterAll, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { createRsbuild } from "@rsbuild/core";

import { hashCssKey, shouldCompileFile } from "../src/compiler.ts";
import { pluginBarq } from "../src/index.ts";
import type { BuiltAssetManifest } from "../src/router.ts";

const WORKSPACE_NODE_MODULES = resolve(import.meta.dir, "../node_modules");
const tempDirs: string[] = [];

interface FetchHandler {
  readonly fetch: (req: Request) => Promise<Response>;
}

interface ServerEntryModule {
  readonly default: FetchHandler;
}

function makeFixture(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "barq-rsbuild-"));
  tempDirs.push(dir);
  symlinkSync(WORKSPACE_NODE_MODULES, join(dir, "node_modules"), "dir");
  for (const [rel, content] of Object.entries(files)) {
    const abs = join(dir, rel);
    mkdirSync(join(abs, ".."), { recursive: true });
    writeFileSync(abs, content, "utf8");
  }
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("@barqjs/rsbuild", () => {
  test("compiles Barq TSX and extracts ordered atoms CSS in a client SPA build", async () => {
    const root = makeFixture({
      "package.json": JSON.stringify({ name: "spa-fixture", type: "module" }),
      "index.html": '<!doctype html><html><body><div id="root"></div></body></html>',
      "src/tokens.ts": `export const accent = "rebeccapurple";\n`,
      "src/index.tsx": `
        import { createSignal } from "@barqjs/core";
        import { atoms } from "@barqjs/css";
        import { render } from "@barqjs/web";
        import { accent } from "./tokens.ts";

        const badge = atoms({ color: accent, padding: "8px" });

        function App() {
          const [count, setCount] = createSignal(0);
          return (
            <button class={badge} onClick={() => setCount((n) => n + 1)}>
              Count: {count()}
            </button>
          );
        }

        render(() => <App />, document.getElementById("root")!);
      `,
    });

    const rsbuild = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "error",
        source: { entry: { index: "./src/index.tsx" } },
        output: { minify: false },
        plugins: [pluginBarq({ conditions: ["bun"], compiler: { strictCss: true } })],
      },
    });

    await rsbuild.build();

    const distJsDir = join(root, "dist/static/js");
    const distCssDir = join(root, "dist/static/css");
    expect(existsSync(distJsDir)).toBe(true);
    expect(existsSync(distCssDir)).toBe(true);

    const jsFiles = Array.from(new Bun.Glob("*.js").scanSync(distJsDir));
    expect(jsFiles.length).toBeGreaterThan(0);
    const bundleText = jsFiles.map((f) => readFileSync(join(distJsDir, f), "utf8")).join("\n");
    expect(bundleText).toContain("<button");
    expect(bundleText).not.toContain("atoms({");

    const cssFiles = Array.from(new Bun.Glob("*.css").scanSync(distCssDir));
    const atomsFile = cssFiles.find((f) => f.startsWith("barq-atoms."));
    expect(atomsFile).toBeDefined();
    const atomsText = readFileSync(join(distCssDir, atomsFile!), "utf8");
    expect(atomsText).toMatch(/color:\s*(?:#639|rebeccapurple)/);
    expect(atomsText).toMatch(/padding-top:\s*8px/);
  });

  test("rejects server-only imports in client bundles", async () => {
    const root = makeFixture({
      "package.json": JSON.stringify({ name: "boundary-fixture", type: "module" }),
      "src/secret.ts": `import "server-only";\nexport const secret = "top-secret";\n`,
      "src/index.tsx": `import { secret } from "./secret.ts";\nconsole.log(secret);\n`,
    });

    const rsbuild = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "silent",
        source: { entry: { index: "./src/index.tsx" } },
        plugins: [pluginBarq({ conditions: ["bun"] })],
      },
    });

    await expect(rsbuild.build()).rejects.toThrow();
  });

  test("rejects client-only imports in SSR server bundles", async () => {
    const root = makeFixture({
      "package.json": JSON.stringify({ name: "client-only-fixture", type: "module" }),
      "src/browser.ts": `import "client-only";\nexport const ua = navigator.userAgent;\n`,
      "src/routes/__root.tsx": `
        import { Outlet, createRootRoute } from "@barqjs/router";
        import { ua } from "../browser.ts";
        export const Route = createRootRoute({
          component: () => <div>{ua}<Outlet /></div>,
        });
      `,
      "src/routes/index.tsx": `
        import { createFileRoute } from "@barqjs/router";
        export const Route = createFileRoute("/")({ component: () => <p>hi</p> });
      `,
    });

    const rsbuild = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "silent",
        plugins: [pluginBarq({ ssr: true, start: true, conditions: ["bun"] })],
      },
    });

    await expect(rsbuild.build()).rejects.toThrow();
  });

  test("compiles server functions into client stubs and serves RPC calls", async () => {
    const root = makeFixture({
      "package.json": JSON.stringify({ name: "serverfn-fixture", type: "module" }),
      "src/rpc.ts": `
        import { createServerFn } from "@barqjs/start";

        const SECRET_SALT = "barq-server-only-secret-value";

        export const greet = createServerFn({ method: "POST" })
          .inputValidator((name: string) => name)
          .handler(({ data }) => {
            return \`Hello \${data} (\${SECRET_SALT})\`;
          });
      `,
      "src/routes/__root.tsx": `
        import type { Child } from "@barqjs/core";
        import { HeadContent, Outlet, Scripts, createRootRoute } from "@barqjs/router";

        interface ShellProps {
          children: Child;
        }

        function Shell(props: ShellProps) {
          return (
            <html lang="en">
              <head><HeadContent /></head>
              <body>{props.children}<Scripts /></body>
            </html>
          );
        }

        export const Route = createRootRoute({
          shellComponent: Shell,
          component: () => <Outlet />,
        });
      `,
      "src/routes/index.tsx": `
        import { createFileRoute } from "@barqjs/router";
        import { greet } from "../rpc.ts";

        export const Route = createFileRoute("/")({
          loader: () => greet({ data: "Rsbuild" }),
          component: () => <main>{Route.useLoaderData()}</main>,
        });
      `,
    });

    const prod = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "error",
        output: { minify: false },
        plugins: [pluginBarq({ ssr: true, start: true, conditions: ["bun"] })],
      },
    });
    await prod.build();

    // Client bundle must NOT leak server-only implementation strings.
    const clientJsDir = join(root, "dist/client/static/js");
    const clientJs = Array.from(new Bun.Glob("*.js").scanSync(clientJsDir))
      .map((f) => readFileSync(join(clientJsDir, f), "utf8"))
      .join("\n");
    expect(clientJs).not.toContain("barq-server-only-secret-value");

    // Server handler renders SSR loader result using the real server fn.
    const serverMod = (await import(join(root, "dist/server/server.js"))) as ServerEntryModule;
    const res = await serverMod.default.fetch(new Request("http://localhost/"));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Hello Rsbuild (barq-server-only-secret-value)");
  }, 60000);

  test("builds and serves full-stack SSR with file-based routing (prod + dev)", async () => {
    const root = makeFixture({
      "package.json": JSON.stringify({ name: "ssr-fixture", type: "module" }),
      "src/routes/__root.tsx": `
        import type { Child } from "@barqjs/core";
        import { HeadContent, Outlet, Scripts, createRootRoute } from "@barqjs/router";

        interface ShellProps {
          children: Child;
        }

        function Shell(props: ShellProps) {
          return (
            <html lang="en">
              <head>
                <meta charset="utf-8" />
                <HeadContent />
              </head>
              <body>
                <div id="app">{props.children}</div>
                <Scripts />
              </body>
            </html>
          );
        }

        export const Route = createRootRoute({
          shellComponent: Shell,
          component: () => <Outlet />,
          head: { meta: [{ title: "Rsbuild SSR" }] },
        });
      `,
      "src/routes/index.tsx": `
        import { createSignal } from "@barqjs/core";
        import { atoms } from "@barqjs/css";
        import { createFileRoute } from "@barqjs/router";

        const heading = atoms({ color: "crimson", fontWeight: 700 });

        function Home() {
          const [n, setN] = createSignal(1);
          return (
            <main>
              <h1 class={heading}>Hello Rsbuild</h1>
              <button onClick={() => setN((v) => v + 1)}>{n()}</button>
            </main>
          );
        }

        export const Route = createFileRoute("/")({
          component: Home,
        });
      `,
    });

    // 1. Production dual-environment build (web + node)
    const prod = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "error",
        plugins: [
          pluginBarq({
            ssr: true,
            start: true,
            conditions: ["bun"],
            compiler: { strictCss: true },
          }),
        ],
      },
    });
    await prod.build();

    expect(existsSync(join(root, "src/routeTree.gen.ts"))).toBe(true);
    expect(existsSync(join(root, "dist/client/barq-client-assets.json"))).toBe(true);
    expect(existsSync(join(root, "dist/client/barq-assets.json"))).toBe(true);
    expect(existsSync(join(root, "dist/server/server.js"))).toBe(true);
    expect(existsSync(join(root, "dist/server/serve.js"))).toBe(true);

    const serverMod = (await import(join(root, "dist/server/server.js"))) as ServerEntryModule;
    const res = await serverMod.default.fetch(new Request("http://localhost/"));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Hello Rsbuild");
    expect(html).toContain("<title>Rsbuild SSR</title>");
    expect(html).toContain("/static/js/");
    expect(html).toContain("barq-atoms.");

    // 2. Dev server SSR middleware
    const dev = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "error",
        server: { port: 0 },
        plugins: [
          pluginBarq({
            ssr: true,
            start: true,
            conditions: ["bun"],
            compiler: { strictCss: true },
          }),
        ],
      },
    });
    const { server, urls } = await dev.startDevServer();
    try {
      const devUrl = urls[0];
      expect(devUrl).toBeDefined();
      const devRes = await fetch(devUrl);
      expect(devRes.status).toBe(200);
      const devHtml = await devRes.text();
      expect(devHtml).toContain("Hello Rsbuild");
      expect(devHtml).toContain("/static/js/");
    } finally {
      await server.close();
    }
  }, 60000);

  test("shouldCompileFile detects imported style layers in .ts files and skips framework imports", () => {
    const args = ["@barqjs/css", "@barqjs/start", "@barqjs/core", false, false] as const;

    expect(
      shouldCompileFile(
        "/app/src/style/target.ts",
        `import { arcLayer as arc } from "../layer.ts";\nexport const size = arc(fine.size, touch.target);`,
        ...args,
      ),
    ).toBe(true);

    expect(
      shouldCompileFile(
        "/app/src/style/mixed.ts",
        `import { arcLayer as arc } from "../layer.ts";\nexport const box = arc(cls().root, { padding: 4 });`,
        ...args,
      ),
    ).toBe(true);

    expect(
      shouldCompileFile(
        "/app/src/style/default.ts",
        `import arc from "../layer.ts";\nexport const box = arc({ color: "red" });`,
        ...args,
      ),
    ).toBe(true);

    expect(
      shouldCompileFile(
        "/app/src/style/ns.ts",
        `import * as layers from "../layer.ts";\nexport const box = layers.arcLayer.create({ root: { color: "red" } });`,
        ...args,
      ),
    ).toBe(true);

    expect(
      shouldCompileFile(
        "/app/src/non-css.ts",
        `import { createSignal } from "@barqjs/core";\nimport { createFileRoute } from "@barqjs/router";\nconst s = createSignal({ a: 1 });\nexport const r = createFileRoute("/")({ component: () => s() });`,
        ...args,
      ),
    ).toBe(false);

    expect(hashCssKey("/app/src/routes/about.tsx", "")).not.toBe(
      hashCssKey("/app/src/routes/about.tsx", "?barq-split"),
    );
  });

  test("orders stripped CSS chunks, folds imported layers with variants, and isolates lazy route CSS from clientAssets.css", async () => {
    const root = makeFixture({
      "package.json": JSON.stringify({ name: "layered-ssr-fixture", type: "module" }),
      "src/layer.ts": `
        import { globalCss, layer } from "@barqjs/css";
        globalCss\`@layer barq.reset, barq.base, barq.arc;\`;
        export const arcLayer = layer("barq.arc");
      `,
      "src/style.ts": `
        import { arcLayer as arc } from "./layer.ts";
        const fine = arc.create({ size: { minBlockSize: "24px" } });
        const bold = arc.create({ strong: { fontWeight: "700" } });
        export const box = arc(fine.size, bold.strong);
      `,
      "src/heavy.css": `.heavy-only-editor-rule { min-height: 999px; }\n`,
      "src/heavy-lazy.css": `.monaco-like-lazy-rule { min-height: 191px; }\n`,
      "src/heavy-lazy.ts": `
        import "./heavy-lazy.css";
        export const loaded = "monaco-like-lazy-rule";
      `,
      "src/heavy-panel.tsx": `
        import "./heavy.css";
        export function HeavyPanel() {
          void import("./heavy-lazy.ts");
          return <section class="heavy-only-editor-rule">Heavy</section>;
        }
      `,
      "src/routes/__root.tsx": `
        import type { Child } from "@barqjs/core";
        import { globalCss, layer } from "@barqjs/css";
        import { HeadContent, Outlet, Scripts, createRootRoute } from "@barqjs/router";

        globalCss\`@layer barq.reset { * { box-sizing: border-box; } }\`;
        const rootLayer = layer("barq.base");
        const shellClass = rootLayer({ display: "grid" });

        function Shell(props: { children: Child }) {
          return (
            <html lang="en">
              <head><HeadContent /></head>
              <body class={shellClass}>{props.children}<Scripts /></body>
            </html>
          );
        }

        export const Route = createRootRoute({
          shellComponent: Shell,
          component: () => <Outlet />,
        });
      `,
      "src/routes/index.tsx": `
        import { variants } from "@barqjs/css";
        import { createFileRoute } from "@barqjs/router";
        import { arcLayer as arc } from "../layer.ts";
        import { box } from "../style.ts";

        const homeStyles = variants({
          slots: {
            card: arc(box, { color: "navy" }),
          },
        });

        export const Route = createFileRoute("/")({
          component: () => <main class={homeStyles().card}>Home</main>,
        });
      `,
      "src/routes/heavy.tsx": `
        import { createFileRoute } from "@barqjs/router";
        import { HeavyPanel } from "../heavy-panel.tsx";

        export const Route = createFileRoute("/heavy")({
          component: () => <HeavyPanel />,
        });
      `,
    });

    const prod = await createRsbuild({
      cwd: root,
      rsbuildConfig: {
        root,
        logLevel: "error",
        output: { minify: false },
        plugins: [
          pluginBarq({
            ssr: true,
            start: true,
            conditions: ["bun"],
            compiler: { strictCss: true },
          }),
        ],
      },
    });
    await prod.build();

    const clientCssDir = join(root, "dist/client/static/css");
    const manifestPath = join(root, "dist/client/barq-client-assets.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as BuiltAssetManifest;

    // Heavy lazy route CSS (both route chunk and nested dynamic import) must
    // NEVER leak into clientAssets.css.
    const heavyCssHrefs = manifest.routeCss["/heavy"] ?? [];
    expect(heavyCssHrefs.length).toBeGreaterThan(0);
    for (const href of heavyCssHrefs) {
      expect(manifest.clientAssets.css).not.toContain(href);
    }

    // Every non-empty CSS chunk in dist/client/static/css must declare layer order.
    const allCssFiles = Array.from(new Bun.Glob("**/*.css").scanSync(clientCssDir));
    let sawReset = false;
    let sawHeavyLazy = false;
    for (const rel of allCssFiles) {
      const content = readFileSync(join(clientCssDir, rel), "utf8");
      if (content.trim() === "") continue;
      if (content.includes("@layer")) {
        expect(content).toMatch(/@layer\s+barq\.reset,\s*barq\.base,\s*barq\.arc;/);
      }
      if (content.includes("box-sizing")) sawReset = true;
      if (content.includes("monaco-like-lazy-rule")) {
        sawHeavyLazy = true;
        expect(manifest.clientAssets.css).not.toContain(`/static/css/${rel}`);
      }
    }
    expect(sawReset).toBe(true);
    expect(sawHeavyLazy).toBe(true);

    // Non-JSX style.ts and variants + imported arcLayer route must fold completely.
    const clientJsDir = join(root, "dist/client/static/js");
    const allJs = Array.from(new Bun.Glob("**/*.js").scanSync(clientJsDir))
      .map((f) => readFileSync(join(clientJsDir, f), "utf8"))
      .join("\n");
    expect(allJs).not.toContain("arc.create(");

    // SSR response for / must not include heavy-only CSS link.
    const serverMod = (await import(join(root, "dist/server/server.js"))) as ServerEntryModule;
    const res = await serverMod.default.fetch(new Request("http://localhost/"));
    expect(res.status).toBe(200);
    const html = await res.text();
    for (const href of heavyCssHrefs) {
      expect(html).not.toContain(href);
    }
  }, 60000);
});
