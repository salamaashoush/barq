/**
 * The client's copy of the framework's inline sheet.
 *
 * `<HeadContent />` claims the server's `<style id="barq-css">` with the text
 * it is given. A module evaluated after the router was imported (a route chunk
 * whose compiled CSS registers in dev) has already painted its rules into that
 * element by the time the head hydrates, and claiming it with the import-time
 * text wrote those rules back out: a scene label in packages/three-demo
 * rendered unstyled with its class in the markup.
 */

import { afterEach, expect, spyOn, test } from "bun:test";
import { DEV, createRoot, flush, untrack } from "@barqjs/core";
import { element, hydrate } from "@barqjs/web";

import { clientHeadAssets } from "./components.ts";
import { resolveHead } from "./head.ts";
import { memoryHistory } from "./history.ts";
import { type RouterState, createRouter } from "./router.ts";

const state = {
  match: () => undefined,
  chain: () => [],
  location: () => ({ pathname: "/" }),
  contexts: () => ({}),
} as unknown as RouterState;

afterEach(() => {
  document.getElementById("barq-css")?.remove();
  document.getElementById("barq-css-atoms")?.remove();
});

test("is the text the document holds when the head renders, not when the router loaded", () => {
  const style = document.createElement("style");
  style.id = "barq-css";
  style.textContent = ".page_a1{display:grid}";
  document.head.append(style);
  createRoot((dispose) => {
    const assets = clientHeadAssets(state);
    style.textContent += ".label_b2{color:red}";
    expect(assets.inlineCss).toEqual({
      blocks: ".page_a1{display:grid}.label_b2{color:red}",
      atoms: "",
    });
    dispose();
  });
});

test("keeps the atoms element @barqjs/css emptied in dev, so the claim still meets it", () => {
  const atoms = document.createElement("style");
  atoms.id = "barq-css-atoms";
  document.head.append(atoms);
  createRoot((dispose) => {
    const assets = clientHeadAssets(state);
    const tags = resolveHead([], { inlineCss: assets.inlineCss });
    expect(tags.map((tag) => tag.identity)).toContain("style:barq-css-atoms");
    const renderTree = assets.tagTree!(() => tags) as () => Element[];
    expect(renderTree()).toContain(atoms);
    dispose();
  });
});

test("claims the server's sheets where they stand while hydrating, so the next tag meets its own", () => {
  const root = document.createElement("div");
  root.innerHTML =
    '<section><style id="barq-css">.a{color:red}</style><style id="barq-css-atoms"></style><meta name="boot"></section>';
  document.body.append(root);
  const served = [...root.querySelectorAll("section > *")];
  const capture = DEV.diagnostics.capture();
  const dispose = hydrate(() => {
    const assets = clientHeadAssets(state);
    return element("section", {
      children: () => [
        () =>
          untrack(() => assets.tagTree!(() => resolveHead([], { inlineCss: assets.inlineCss }))),
        () => element("meta", { name: "boot" }),
      ],
    });
  }, root);
  try {
    expect(capture.stop().map((event) => event.message)).toEqual([]);
    expect([...root.querySelectorAll("section > *")]).toEqual(served);
  } finally {
    dispose();
    root.remove();
  }
});

test("an explicit sheet still wins over the document's", () => {
  const style = document.createElement("style");
  style.id = "barq-css";
  style.textContent = ".page_a1{display:grid}";
  document.head.append(style);
  createRoot((dispose) => {
    const given = { blocks: ".given{color:blue}", atoms: "" };
    expect(clientHeadAssets(state, { inlineCss: given }).inlineCss).toBe(given);
    dispose();
  });
});

/**
 * The head follows a navigation, and reads the match where it subscribes to it.
 * Read in the effect's apply half instead, every client navigation logged two
 * STRICT_READ_UNTRACKED warnings under the development build.
 */
test("a navigation resolves the next route's head without an untracked read", async () => {
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  const router = createRouter({
    routeTree: [
      { path: "/", component: () => null, head: { meta: [{ title: "Orrery" }] } },
      { path: "/catalogue", component: () => null, head: { meta: [{ title: "Catalogue" }] } },
    ],
    history: memoryHistory({ initial: ["/"] }),
  });
  try {
    await router.navigate({ to: "/" });
    let assets: ReturnType<typeof clientHeadAssets> | undefined;
    const dispose = createRoot((disposeRoot) => {
      assets = clientHeadAssets(router);
      return disposeRoot;
    });
    flush();
    await router.navigate({ to: "/catalogue" });
    flush();
    await new Promise((resolve) => setTimeout(resolve, 0));
    flush();
    expect(assets!.matches.flatMap((match) => match.meta ?? [])).toContainEqual({
      title: "Catalogue",
    });
    const untracked = warn.mock.calls.filter((call) =>
      String(call[0]).includes("STRICT_READ_UNTRACKED"),
    );
    expect(untracked).toEqual([]);
    dispose();
  } finally {
    router.dispose();
    warn.mockRestore();
  }
});

test("reuses the #barq-css <style> node in place when its rules change across navigations", () => {
  const style = document.createElement("style");
  style.id = "barq-css";
  style.textContent = ":root{--spacing:0.25rem}";
  document.head.append(style);
  createRoot((dispose) => {
    const assets = clientHeadAssets(state);
    function list() {
      return [
        {
          tag: "style" as const,
          attrs: { id: "barq-css" },
          children: assets.inlineCss?.blocks ?? "",
          identity: "style:barq-css",
        },
      ];
    }
    const renderTree = assets.tagTree!(list) as () => Element[];
    const first = renderTree();
    style.textContent = ":root{--spacing:0.225rem}";
    const second = renderTree();
    expect(second[0]).toBe(first[0]);
    expect(second[0]?.textContent).toBe(":root{--spacing:0.225rem}");
    dispose();
  });
});

test("claims a dynamically inserted #barq-css <style> on later navigation without duplicating it", () => {
  createRoot((dispose) => {
    const assets = clientHeadAssets(state);
    let hasSheet = false;
    function list() {
      return hasSheet
        ? [
            {
              tag: "style" as const,
              attrs: { id: "barq-css" },
              children: assets.inlineCss?.blocks ?? "",
              identity: "style:barq-css",
            },
          ]
        : [];
    }
    const renderTree = assets.tagTree!(list) as () => Element[];
    expect(renderTree()).toEqual([]);

    const live = document.createElement("style");
    live.id = "barq-css";
    live.textContent = '@layer barq.theme{[data-slot="preview"]{--primary:red}}';
    document.head.append(live);
    hasSheet = true;

    const afterNav = renderTree();
    expect(afterNav).toHaveLength(1);
    expect(afterNav[0]).toBe(live);
    expect(document.querySelectorAll("#barq-css")).toHaveLength(1);
    dispose();
  });
});
