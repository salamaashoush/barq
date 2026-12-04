/**
 * `boot` and `linked`, each hook called the way Vite calls it.
 */

import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { colorSchemeScript } from "@barqjs/primitives/color-scheme";
import type { HtmlTagDescriptor, Plugin, UserConfig } from "vite";

import { bootPlugin } from "../src/boot.ts";
import { linkedPackages, linkedPlugin } from "../src/linked.ts";

const made: string[] = [];
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

interface HtmlContext {
  path: string;
}

interface Transformed {
  html: string;
  tags: HtmlTagDescriptor[];
}

type TransformIndexHtml = (
  html: string,
  context: HtmlContext,
) => Promise<Transformed | HtmlTagDescriptor[] | undefined>;

async function booted(plugin: Plugin, html: string, path = "/index.html") {
  return (plugin.transformIndexHtml as TransformIndexHtml).call({}, html, { path });
}

const INDEX = `<!doctype html><html><head><title>Toy</title></head><body><div id="app"></div><script type="module" src="/src/main.tsx"></script></body></html>`;

describe("boot", () => {
  test("puts the colour scheme script first in the head, and the skeleton in the root", async () => {
    const result = await booted(bootPlugin({ workbench: "toy", label: "Loading <Toy>" }), INDEX);
    if (result === undefined || Array.isArray(result)) throw new Error("no skeleton drawn");
    expect(result.tags[0]).toEqual({
      tag: "script",
      children: colorSchemeScript(),
      injectTo: "head-prepend",
    });
    expect(result.tags[1]?.tag).toBe("style");
    expect(result.html).toContain(
      '<div id="app"><div class="barq-boot" role="status" aria-busy="true" aria-label="Loading &lt;Toy>">',
    );
    expect(result.html).toContain('"arc-workbench:toy:boot"');
    expect(result.html).toContain('</div></div><script type="module"');
  });

  test("a colour scheme kept under another cookie is read from it", async () => {
    const result = await booted(
      bootPlugin({ workbench: "toy", label: "Loading", colorSchemeKey: "toy-theme" }),
      INDEX,
    );
    if (result === undefined || Array.isArray(result)) throw new Error("no skeleton drawn");
    expect(result.tags[0]?.children).toBe(colorSchemeScript({ key: "toy-theme" }));
  });

  test("another document of the build is left alone", async () => {
    expect(
      await booted(bootPlugin({ workbench: "toy", label: "Loading" }), INDEX, "/wallet.html"),
    ).toBeUndefined();
  });

  test("a root that is not empty is left as written", async () => {
    const html = INDEX.replace('<div id="app"></div>', '<div id="app"><p>Mine</p></div>');
    const result = await booted(bootPlugin({ workbench: "toy", label: "Loading" }), html);
    expect(Array.isArray(result)).toBe(true);
  });

  test("the skeleton takes the record's sizes and the colours of the scheme in force", async () => {
    const result = await booted(bootPlugin({ workbench: "toy", label: "Loading" }), INDEX);
    if (result === undefined || Array.isArray(result)) throw new Error("no skeleton drawn");
    GlobalRegistrator.register({
      settings: {
        enableJavaScriptEvaluation: true,
        suppressInsecureJavaScriptEnvironmentWarning: true,
      },
    });
    document.documentElement.classList.add("dark");
    localStorage.setItem(
      "arc-workbench:toy:boot",
      JSON.stringify({
        bar: 41,
        activity: 48,
        side: 0,
        tabs: 36,
        panel: 200,
        aside: 0,
        status: 24,
        views: 3,
        colours: { dark: { background: "black", primary: "blue" }, light: { background: "white" } },
      }),
    );
    const body = /<body>([\s\S]*?)<script type="module"/.exec(result.html)?.[1] ?? "";
    document.body.innerHTML = body;
    const written = document.querySelector<HTMLScriptElement>(".barq-boot script");
    const boot = document.querySelector<HTMLElement>(".barq-boot");
    // A script set by innerHTML does not run; one put in the document does, as the parser's would.
    const running = document.createElement("script");
    running.textContent = written?.textContent ?? "";
    written?.replaceWith(running);
    expect(boot?.style.getPropertyValue("--boot-side")).toBe("0px");
    expect(boot?.style.getPropertyValue("--boot-panel")).toBe("200px");
    expect(boot?.style.getPropertyValue("--boot-background")).toBe("black");
    expect(boot?.style.getPropertyValue("--boot-primary")).toBe("blue");
    expect(document.querySelector(".barq-boot-activity")?.children).toHaveLength(3);
    await GlobalRegistrator.unregister();
  });
});

function manifest(dir: string, body: object): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify(body));
}

describe("linked", () => {
  test("names the checkout's packages the app uses, and what they share with it", () => {
    const base = mkdtempSync(join(tmpdir(), "barq-linked-"));
    made.push(base);
    const checkout = join(base, "barq");
    const app = join(base, "app");
    manifest(join(checkout, "packages", "arc"), {
      name: "@barqjs/arc",
      peerDependencies: { "@barqjs/core": "*" },
    });
    manifest(join(checkout, "packages", "arc-monaco"), {
      name: "@barqjs/arc-monaco",
      dependencies: { "monaco-editor": "*", "vscode-languageserver-protocol": "*" },
    });
    manifest(join(checkout, "packages", "core"), { name: "@barqjs/core" });
    manifest(join(base, "elsewhere", "wallet"), { name: "wallet" });
    manifest(app, {
      dependencies: {
        "@barqjs/arc": "link:../barq/packages/arc",
        "@barqjs/arc-monaco": "link:../barq/packages/arc-monaco",
        "@barqjs/core": "link:../barq/packages/core",
        "monaco-editor": "*",
        wallet: "link:../elsewhere/wallet",
      },
    });
    mkdirSync(join(app, "node_modules", "@barqjs"), { recursive: true });
    for (const name of ["arc", "arc-monaco", "core"]) {
      symlinkSync(join(checkout, "packages", name), join(app, "node_modules", "@barqjs", name));
    }
    manifest(join(app, "node_modules", "monaco-editor"), { name: "monaco-editor" });
    symlinkSync(join(base, "elsewhere", "wallet"), join(app, "node_modules", "wallet"));

    const found = linkedPackages(app, "../barq");
    expect(found.packages).toEqual(["@barqjs/arc", "@barqjs/arc-monaco", "@barqjs/core"]);
    expect(found.dedupe).toEqual([
      "@barqjs/arc",
      "@barqjs/arc-monaco",
      "@barqjs/core",
      "monaco-editor",
    ]);

    const config = (linkedPlugin("../barq").config as (user: UserConfig) => UserConfig)({
      root: app,
    });
    expect(config.resolve?.dedupe).toEqual([...found.dedupe]);
    expect(config.server?.fs?.allow).toContain(found.checkout);
    expect(config.server?.fs?.allow).toHaveLength(2);
  });
});
