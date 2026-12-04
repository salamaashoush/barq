import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { type CatalogNode, CatalogView } from "./catalog-view.tsx";
import { settle } from "./test-arc.ts";

const MODULES: Record<string, CatalogNode[]> = {
  chain: [
    {
      id: "ns:",
      label: "root namespace",
      group: true,
      children: [
        { id: "coin", label: "coin", hasChildren: true },
        { id: "ns", label: "ns", hasChildren: true },
      ],
    },
  ],
  all: [
    {
      id: "ns:",
      label: "root namespace",
      group: true,
      children: [{ id: "coin", label: "coin", description: "every chain", hasChildren: true }],
    },
  ],
};

const MEMBERS: Record<string, CatalogNode[]> = {
  coin: [
    { id: "coin#transfer", label: "transfer", description: "Functions" },
    { id: "coin#details", label: "details", description: "Functions" },
  ],
  ns: [{ id: "ns#validate", label: "validate", description: "Functions" }],
};

function labels(): string[] {
  return [...document.querySelectorAll('[data-slot="tree-view-label"]')].map(
    (one) => one.textContent ?? "",
  );
}

function row(label: string): HTMLElement {
  return screen.getAllByRole("row").find((one) => one.textContent?.includes(label)) as HTMLElement;
}

async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
  await settle();
}

describe("CatalogView", () => {
  test("loads by scope, previews on a press, opens on Enter, and folds a group", async () => {
    const opened: [string, boolean][] = [];
    const loads: string[] = [];
    const [revision, setRevision] = createSignal(0);
    render(() => (
      <CatalogView
        title="Modules"
        scopes={[
          { id: "chain", label: "Chain 0" },
          { id: "all", label: "All chains" },
        ]}
        revision={revision()}
        load={(scope) => {
          loads.push(scope);
          return Promise.resolve(MODULES[scope] ?? []);
        }}
        loadChildren={(id) => Promise.resolve(MEMBERS[id] ?? [])}
        onOpen={(id, how) => opened.push([id, how.preview === true])}
      />
    ));
    await settle();
    expect(labels()).toEqual(["root namespace", "coin", "ns"]);
    await user.click(row("coin"));
    await settle();
    expect(opened).toEqual([["coin", true]]);
    await user.keyboard("{Enter}");
    expect(opened).toEqual([
      ["coin", true],
      ["coin", false],
    ]);
    row("root namespace").focus();
    await user.keyboard("{Enter}");
    await settle();
    expect(labels()).toEqual(["root namespace"]);
    expect(opened).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: "All chains" }));
    await settle();
    expect(loads).toEqual(["chain", "all"]);
    setRevision(1);
    await settle();
    expect(loads).toEqual(["chain", "all", "all"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a search finds a member by name, reading what holds it", async () => {
    const read: string[] = [];
    render(() => (
      <CatalogView
        title="Modules"
        load={() => Promise.resolve(MODULES["chain"] ?? [])}
        loadChildren={(id) => {
          read.push(id);
          return Promise.resolve(MEMBERS[id] ?? []);
        }}
        onOpen={() => {}}
      />
    ));
    await settle();
    await user.type(screen.getByRole("searchbox", { name: "Find by name" }), "valid");
    await wait(350);
    expect(read.toSorted()).toEqual(["coin", "ns"]);
    expect(labels()).toEqual(["root namespace", "ns", "validate"]);
    await user.clear(screen.getByRole("searchbox", { name: "Find by name" }));
    await user.type(screen.getByRole("searchbox", { name: "Find by name" }), "zzz");
    await settle();
    expect(document.body.textContent).toContain("Nothing has that name");
  });

  test("says why it did not load", async () => {
    render(() => (
      <CatalogView
        title="Modules"
        load={() => Promise.reject(new Error("The node is down"))}
        onOpen={() => {}}
      />
    ));
    await settle();
    expect(document.body.textContent).toContain("It did not load");
    expect(document.body.textContent).toContain("The node is down");
  });
});
