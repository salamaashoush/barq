import { describe, expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import { Box } from "@barqjs/lucide/icons/box";
import { Play } from "@barqjs/lucide/icons/play";
import { ariaViolations, render, screen, user, within } from "@barqjs/testing";

import { hydrates, settle } from "./test-arc.ts";
import {
  type ResultGrouping,
  type ResultItem,
  ResultTree,
  type ResultTreeControls,
  resultTreeControls,
} from "./result-tree.tsx";

const FINDINGS: ResultItem[] = [
  {
    id: "f1",
    label: "Witness `localCount` reaches the exported return",
    status: "error",
    code: { value: "MP001", href: "https://example.com/rules/MP001" },
    location: { uri: "src/registry.compact", line: 28, column: 10 },
    related: [
      {
        message: "witness `localCount` is declared here",
        location: { uri: "src/registry.compact", line: 23, column: 3 },
      },
    ],
    keys: { circuit: "incrementBy", rule: "MP001" },
  },
  {
    id: "f2",
    label: "Witness `seed` is never constrained",
    status: "info",
    code: { value: "MP005" },
    location: { uri: "src/registry.compact", line: 31, column: 5 },
    keys: { circuit: "incrementBy", rule: "MP005" },
  },
  {
    id: "f3",
    label: "Witness `owner` is disclosed on purpose",
    status: "error",
    code: { value: "MP001" },
    muted: true,
    location: { uri: "src/registry.compact", line: 40 },
    keys: { circuit: "transfer", rule: "MP001" },
  },
];

const GROUPINGS: ResultGrouping[] = [
  {
    id: "circuit",
    label: "Circuit",
    group: (item) => [
      {
        id: `circuit:${item.keys?.["circuit"] ?? ""}`,
        label: item.keys?.["circuit"] ?? "",
        icon: Box,
        description: "k=7, 74 of 128 rows",
        meter: { value: 74, max: 128, label: "Rows used" },
      },
    ],
  },
  {
    id: "rule",
    label: "Rule",
    group: (item) => [
      { id: `rule:${item.keys?.["rule"] ?? ""}`, label: item.keys?.["rule"] ?? "" },
      {
        id: `rule:${item.keys?.["rule"] ?? ""}:${item.keys?.["circuit"] ?? ""}`,
        label: item.keys?.["circuit"] ?? "",
      },
    ],
  },
];

function slots(name: string, root: ParentNode = document): HTMLElement[] {
  return [...root.querySelectorAll(`[data-slot="${name}"]`)] as HTMLElement[];
}

function rowsAt(level: number): string[] {
  return [...document.querySelectorAll(`[role="row"][aria-level="${String(level)}"]`)].map(
    (one) => one.querySelector('[data-slot="result-tree-label"]')?.textContent ?? "",
  );
}

function row(text: string): HTMLElement {
  return screen.getByText(text, { exact: false }).closest('[role="row"]') as HTMLElement;
}

describe("ResultTree", () => {
  test("groups rows under the rows a grouping gives, counts them, and draws each part", async () => {
    render(() => (
      <ResultTree
        aria-label="Analysis"
        items={FINDINGS}
        groupings={GROUPINGS}
        mutedLabel="Allowed"
      />
    ));
    await settle();
    expect(rowsAt(1)).toEqual(["incrementBy"]);
    expect(rowsAt(2)).toEqual([
      "Witness localCount reaches the exported return",
      "Witness seed is never constrained",
    ]);
    const circuit = row("incrementBy");
    expect(slots("result-tree-count", circuit).map((one) => one.textContent)).toEqual(["2"]);
    expect(slots("meter", circuit)).toHaveLength(1);
    expect(circuit.textContent).toContain("k=7, 74 of 128 rows");
    const first = row("reaches the exported return");
    expect(first.textContent).toContain("Error");
    expect(first.querySelector("code")?.textContent).toBe("localCount");
    expect(within(first).getByRole("link", { name: "MP001" }).getAttribute("href")).toBe(
      "https://example.com/rules/MP001",
    );
    expect(slots("result-tree-place", first)[0]?.textContent).toBe(
      "registry.compact, Ln 28, Col 10",
    );
    expect(rowsAt(3)).toEqual(["witness localCount is declared here"]);
    expect(slots("result-tree-place", row("is declared here"))[0]?.textContent).toBe(
      "Ln 23, Col 3",
    );
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("the Group by menu rearranges the rows, two levels deep or none", async () => {
    const chosen: (string | null)[] = [];
    render(() => (
      <ResultTree
        aria-label="Analysis"
        items={FINDINGS}
        groupings={GROUPINGS}
        onGroupByChange={(id) => chosen.push(id)}
      />
    ));
    await settle();
    user.click(screen.getByRole("button", { name: "Group by" }));
    await settle();
    expect(screen.getAllByRole("menuitemradio").map((one) => one.textContent)).toEqual([
      "Circuit",
      "Rule",
      "None",
    ]);
    user.click(screen.getByRole("menuitemradio", { name: "Rule" }));
    await settle();
    expect(chosen).toEqual(["rule"]);
    expect(rowsAt(1)).toEqual(["MP001", "MP005"]);
    expect(rowsAt(2)).toEqual(["incrementBy", "transfer", "incrementBy"]);
    user.click(screen.getByRole("button", { name: "Group by" }));
    await settle();
    user.click(screen.getByRole("menuitemradio", { name: "None" }));
    await settle();
    expect(chosen.at(-1)).toBeNull();
    expect(rowsAt(1)).toHaveLength(3);
  });

  test("muted rows hide until their status item is ticked", async () => {
    render(() => (
      <ResultTree
        aria-label="Analysis"
        items={FINDINGS}
        groupings={GROUPINGS}
        mutedLabel="Allowed"
      />
    ));
    await settle();
    expect(screen.queryByText("is disclosed on purpose", { exact: false })).toBeNull();
    user.click(screen.getByRole("button", { name: "Show" }));
    await settle();
    expect(screen.getAllByRole("menuitemcheckbox").map((one) => one.textContent)).toEqual([
      "Error1",
      "Info1",
      "Allowed1",
    ]);
    user.click(screen.getByRole("menuitemcheckbox", { name: /^Allowed/ }));
    await settle();
    expect(rowsAt(1)).toEqual(["incrementBy", "transfer"]);
  });

  test("a press shows a row's place and keeps focus; Enter opens it; its actions run", async () => {
    const opened: [string, boolean, number | undefined][] = [];
    const ran: string[] = [];
    render(() => (
      <ResultTree
        aria-label="Analysis"
        items={FINDINGS}
        groupBy={null}
        onOpen={(item, how) => opened.push([item.id, how.preserveFocus, how.location?.line])}
        actions={(item) => [
          { id: "run", label: `Run ${item.id}`, icon: Play, onAction: () => ran.push(item.id) },
          {
            id: "allow",
            label: "Allow this disclosure",
            onAction: () => ran.push(`allow ${item.id}`),
          },
        ]}
      />
    ));
    await settle();
    user.click(row("reaches the exported return"));
    await settle();
    expect(opened).toEqual([["f1", true, 28]]);
    await user.keyboard("{Enter}");
    flush();
    expect(opened.at(-1)).toEqual(["f1", false, 28]);
    user.click(row("is declared here"));
    await settle();
    expect(opened.at(-1)).toEqual(["f1", true, 23]);
    await user.click(screen.getByRole("button", { name: "Run f2" }));
    expect(ran).toEqual(["f2"]);
  });

  test("the context menu holds a row's actions and Copy", async () => {
    const ran: string[] = [];
    render(() => (
      <ResultTree
        aria-label="Analysis"
        items={FINDINGS}
        groupBy={null}
        actions={(item) => [
          { id: "allow", label: "Allow this disclosure", onAction: () => ran.push(item.id) },
        ]}
      />
    ));
    await settle();
    row("is never constrained").dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 4, clientY: 4 }),
    );
    await settle();
    const menu = screen.getByRole("menu", { name: "Actions" });
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((one) => one.textContent),
    ).toEqual(["Allow this disclosure", "Copy"]);
    user.click(within(menu).getByRole("menuitem", { name: "Allow this disclosure" }));
    await settle();
    expect(ran).toEqual(["f2"]);
  });

  test("the chosen row's detail sits beside the tree, and the split moves by the keyboard", async () => {
    render(() => (
      <ResultTree
        aria-label="Analysis"
        items={FINDINGS}
        groupBy={null}
        detail={(item) => <p data-testid="detail">{item.id}</p>}
      />
    ));
    await settle();
    expect(screen.getByText("Choose a row to see it here.")).toBeDefined();
    user.click(row("is never constrained"));
    await settle();
    expect(screen.getByTestId("detail").textContent).toBe("f2");
    expect(screen.getByRole("region", { name: "Witness seed is never constrained" })).toBeDefined();
    const sash = screen.getByRole("separator");
    expect(sash.getAttribute("aria-valuenow")).toBe("55");
    sash.focus();
    await user.keyboard("{ArrowRight}{End}");
    flush();
    expect(sash.getAttribute("aria-valuenow")).toBe("80");
  });

  test("controls drawn elsewhere hold the filter and its menus", async () => {
    let controls: ResultTreeControls | undefined;
    render(() => {
      controls = resultTreeControls({ defaultGroupBy: null });
      const Controls = controls.Controls;
      return (
        <>
          <div data-testid="bar">
            <Controls />
          </div>
          <ResultTree aria-label="Analysis" items={FINDINGS} controls={controls} />
        </>
      );
    });
    await settle();
    expect(slots("result-tree-toolbar")).toHaveLength(0);
    const bar = screen.getByTestId("bar");
    await user.type(within(bar).getByRole("searchbox", { name: "Filter" }), "mp005");
    flush();
    expect(rowsAt(1)).toEqual(["Witness seed is never constrained"]);
    controls?.setQuery("");
    controls?.setShownStatuses(["info"]);
    flush();
    expect(rowsAt(1)).toEqual(["Witness seed is never constrained"]);
  });
});

describe("a result tree hydrates", () => {
  test("grouped rows with a meter, a count, code and a related place", async () => {
    const result = await hydrates(`
      import { ResultTree } from "<arc>";
      export function Page() {
        return (
          <ResultTree
            aria-label="Analysis"
            items={[
              { id: "a", label: "Witness \`x\` leaks", status: "error", code: { value: "MP001" }, location: { uri: "a.compact", line: 3 }, keys: { c: "inc" }, related: [{ message: "declared", location: { uri: "a.compact", line: 1 } }] },
              { id: "b", label: "Fine", status: "info", keys: { c: "inc" } },
            ]}
            groupings={[{ id: "c", label: "Circuit", group: (item) => [{ id: item.keys.c, label: item.keys.c, meter: { value: 1, max: 2, label: "Rows" } }] }]}
            detail={(item) => <p>{item.id}</p>}
            defaultSelected="a"
          />
        );
      }
    `);
    expect(result.container.querySelectorAll('[data-slot="result-tree-label"]')).toHaveLength(4);
    expect(result.container.querySelector('[data-slot="result-tree-detail"]')?.textContent).toBe(
      "a",
    );
    result.unmount();
  });

  test("a caller's empty heading, given only sometimes", async () => {
    const result = await hydrates(`
      import { ResultTree } from "<arc>";
      export function Page() {
        return <ResultTree items={[]} empty={true ? <span>Nothing analysed</span> : undefined} />;
      }
    `);
    expect(
      result.container.querySelector('[data-slot="result-tree-empty"]')?.textContent,
    ).toContain("Nothing analysed");
    result.unmount();
  });
});
