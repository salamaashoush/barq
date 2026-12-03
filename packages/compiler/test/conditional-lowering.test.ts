import { describe, expect, test } from "bun:test";

import { compileSource, compileSourceRaw, loadModule } from "./harness.ts";
import { census, compileText, host, reuse, shape, wire } from "./hydration.ts";

interface HrefModule {
  default: () => unknown;
  setHref: (v: string | undefined) => void;
  setLabel: (v: string) => void;
}

interface ItemsModule {
  default: () => unknown;
  setItems: (v: string[]) => void;
}

interface ChainedModule {
  setStep: (n: number) => void;
  setNote: (s: string) => void;
}

interface CountModule {
  default: () => unknown;
  setCount: (n: number) => void;
}

interface DiagEntry {
  code?: string;
  severity?: string;
}

interface RawCompileResult {
  code: string;
  diagnostics: DiagEntry[];
}

/**
 * Reactive JSX conditionals — ternaries, chained ternaries, and boolean-valued
 * `&&` expressions — lower directly to `branch` with a memoized integer key so
 * the active DOM subtree stays mounted and updates in place whenever signals in
 * the condition move without changing which arm won.
 */
describe("reactive JSX conditionals lower to memoized branch", () => {
  test("ternary preserves <a> DOM node identity across href updates and swaps to <button> when undefined", async () => {
    const source = `
      import { createSignal } from "@barqjs/core";
      export const [href, setHref] = createSignal<string | undefined>("/a");
      export const [label, setLabel] = createSignal("Home");
      function NavItem(props: { href?: string; label: string }) {
        return (
          <li>
            {props.href === undefined ? (
              <button type="button">{props.label}</button>
            ) : (
              <a href={props.href}>{props.label}</a>
            )}
          </li>
        );
      }
      export default function Page() {
        return <ul><NavItem href={href()} label={label()} /></ul>;
      }
    `;
    const compiled = compileSource(source, "cond-href.tsx");
    expect(compiled).toContain("_$branch(");

    const core = await import("@barqjs/core");
    const web = await import("@barqjs/web");
    const mod = (await loadModule(compiled, "cond-href")) as unknown as HrefModule;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const dispose = web.render(() => mod.default() as never, container);
    try {
      const anchor = container.querySelector("a");
      expect(anchor?.getAttribute("href")).toBe("/a");
      expect(anchor?.textContent).toBe("Home");

      // Changing href from "/a" to "/b" keeps props.href === undefined false,
      // so the exact same <a> element must be updated in place.
      mod.setHref("/b");
      mod.setLabel("Docs");
      core.flush();
      const anchorAfter = container.querySelector("a");
      expect(anchorAfter).toBe(anchor);
      expect(anchorAfter?.getAttribute("href")).toBe("/b");
      expect(anchorAfter?.textContent).toBe("Docs");

      // Switching to undefined flips the key and mounts <button>.
      mod.setHref(undefined);
      core.flush();
      expect(container.querySelector("a")).toBeNull();
      const button = container.querySelector("button");
      expect(button?.textContent).toBe("Docs");

      // Switching back mounts a fresh <a>.
      mod.setHref("/c");
      core.flush();
      expect(container.querySelector("button")).toBeNull();
      const fresh = container.querySelector("a");
      expect(fresh).not.toBe(anchor);
      expect(fresh?.getAttribute("href")).toBe("/c");
    } finally {
      dispose();
      container.remove();
    }
  });

  test("boolean && preserves DOM node identity when a numeric length stays > 0", async () => {
    const source = `
      import { createSignal } from "@barqjs/core";
      export const [items, setItems] = createSignal(["a"]);
      export default function Page() {
        return (
          <section>
            {items().length > 0 && <ul data-count={items().length}>{items().join(",")}</ul>}
          </section>
        );
      }
    `;
    const compiled = compileSource(source, "cond-bool-and.tsx");
    expect(compiled).toContain("_$branch(");

    const core = await import("@barqjs/core");
    const web = await import("@barqjs/web");
    const mod = (await loadModule(compiled, "cond-bool-and")) as unknown as ItemsModule;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const dispose = web.render(() => mod.default() as never, container);
    try {
      const list = container.querySelector("ul");
      expect(list?.getAttribute("data-count")).toBe("1");
      expect(list?.textContent).toBe("a");

      mod.setItems(["a", "b", "c"]);
      core.flush();
      expect(container.querySelector("ul")).toBe(list);
      expect(list?.getAttribute("data-count")).toBe("3");
      expect(list?.textContent).toBe("a,b,c");

      mod.setItems([]);
      core.flush();
      expect(container.querySelector("ul")).toBeNull();
    } finally {
      dispose();
      container.remove();
    }
  });

  test("chained ternary hydrates cleanly and reuses server nodes", async () => {
    const source = `
      import { createSignal } from "@barqjs/core";
      export const [step, setStep] = createSignal(1);
      export const [note, setNote] = createSignal("first");
      export default function Page() {
        return (
          <main>
            {step() === 1 ? (
              <p class="one">{note()}</p>
            ) : step() === 2 ? (
              <p class="two">{note()}</p>
            ) : (
              <p class="other">{note()}</p>
            )}
          </main>
        );
      }
    `;
    const compiled = await compileText(source, "cond-chained-hydrate", true);
    const core = await import("@barqjs/core");
    const web = await import("@barqjs/web");
    const container = host(wire(compiled.ssr));
    const before = census(container);
    const served = shape(container);
    const dispose = web.hydrate(compiled.dom.default as never, container);
    try {
      expect(web.hydrate.report.mismatches).toEqual([]);
      expect(web.hydrate.report.recovered).toBe(false);
      expect(shape(container)).toBe(served);
      expect(reuse(before, container).percent).toBe(100);

      const p1 = container.querySelector("p.one");
      const dom = compiled.dom as unknown as ChainedModule;
      dom.setNote("updated");
      core.flush();
      expect(container.querySelector("p.one")).toBe(p1);
      expect(p1?.textContent).toBe("updated");

      dom.setStep(2);
      core.flush();
      expect(container.querySelector("p.two")?.textContent).toBe("updated");
    } finally {
      dispose();
      container.remove();
    }
  });

  test("non-boolean && preserves JS 0-rendering semantics and reports BARQ035, while boolean signal && stays quiet", async () => {
    const nonBool = `
      import { createSignal } from "@barqjs/core";
      export const [count, setCount] = createSignal(0);
      export default function Page() {
        return <div>{count() && <b>{count()}</b>}</div>;
      }
    `;
    const raw = compileSourceRaw(nonBool, "cond-nonbool.tsx", {
      dev: true,
    }) as unknown as RawCompileResult;
    expect(raw.diagnostics.map((d) => d.code)).toContain("BARQ035");
    expect(raw.diagnostics.find((d) => d.code === "BARQ035")?.severity).toBe("note");

    const core = await import("@barqjs/core");
    const web = await import("@barqjs/web");
    const mod = (await loadModule(raw.code, "cond-nonbool")) as unknown as CountModule;
    const container = document.createElement("div");
    document.body.appendChild(container);
    const dispose = web.render(() => mod.default() as never, container);
    try {
      expect(container.querySelector("div")?.textContent).toBe("0");
      mod.setCount(2);
      core.flush();
      expect(container.querySelector("b")?.textContent).toBe("2");
    } finally {
      dispose();
      container.remove();
    }

    const boolSignal = `
      import { createSignal } from "@barqjs/core";
      const [open] = createSignal(false);
      export default function Page() {
        return <div>{open() && <b>open</b>}</div>;
      }
    `;
    const quiet = compileSourceRaw(boolSignal, "cond-bool-sig.tsx", {
      dev: true,
    }) as unknown as RawCompileResult;
    expect(quiet.diagnostics).toEqual([]);
  });
});
