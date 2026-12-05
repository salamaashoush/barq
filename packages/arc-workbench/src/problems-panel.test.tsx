import { describe, expect, test } from "bun:test";
import { type ParentProps, createSignal, flush } from "@barqjs/core";
import { collectCss } from "@barqjs/css";
import { provideLocale } from "@barqjs/aria/i18n";
import { ariaViolations, render, screen, user, within } from "@barqjs/testing";

import type { SourceLocation } from "@barqjs/arc";
import { hydrates, settle } from "./test-arc.ts";
import { type ResultTreeControls, resultTreeControls } from "./result-tree.tsx";
import {
  type Problem,
  ProblemsPanel,
  type ProblemSeverity,
  problemCounts,
} from "./problems-panel.tsx";

const PROBLEMS: Problem[] = [
  {
    id: "p1",
    severity: "warning",
    message: "`count` is never read",
    location: { uri: "file:///work/src/main.toy", line: 8, column: 5 },
    source: "toyc",
    code: "W0101",
  },
  {
    id: "p2",
    severity: "error",
    message: "Unknown name `totl`",
    location: { uri: "file:///work/src/main.toy", line: 3, column: 7 },
    source: "toyc",
    code: "E0425",
    related: [
      {
        message: "A similar name, `total`, is declared here",
        location: { uri: "file:///work/src/main.toy", line: 1, column: 5 },
      },
    ],
  },
  {
    id: "p3",
    severity: "info",
    message: "This loop can be a `map`",
    location: { uri: "file:///work/lib/list.toy", line: 12 },
  },
  {
    id: "p4",
    severity: "hint",
    message: "Prefer `let` here",
    location: { uri: "file:///work/lib/list.toy", line: 2, column: 1 },
  },
];

function slots(name: string): HTMLElement[] {
  return [...document.querySelectorAll(`[data-slot="${name}"]`)] as HTMLElement[];
}

function messages(): string[] {
  return slots("result-tree-label")
    .filter((one) => one.closest('[role="row"]')?.getAttribute("aria-level") !== "1")
    .map((one) => one.textContent ?? "");
}

function names(): string[] {
  return [...document.querySelectorAll('[role="row"][aria-level="1"]')].map(
    (row) => row.querySelector('[data-slot="result-tree-label"]')?.textContent ?? "",
  );
}

function Arabic(props: ParentProps) {
  provideLocale("ar-EG");
  return <div dir="rtl">{props.children}</div>;
}

async function showSeverity(name: string): Promise<void> {
  user.click(screen.getByRole("button", { name: "Severities" }));
  await settle();
  user.click(screen.getByRole("menuitemcheckbox", { name: new RegExp(`^${name}`) }));
  await settle();
}

describe("problemCounts", () => {
  test("counts each severity", () => {
    expect(problemCounts(PROBLEMS)).toEqual({ error: 1, warning: 1, info: 1, hint: 1 });
    expect(problemCounts([])).toEqual({ error: 0, warning: 0, info: 0, hint: 0 });
  });
});

describe("ProblemsPanel", () => {
  test("a tree of documents in order, each one's problems in the order they appear", async () => {
    render(() => <ProblemsPanel problems={PROBLEMS} />);
    await settle();
    const tree = screen.getByRole("treegrid", { name: "Problems" });
    expect(names()).toEqual(["list.toy", "main.toy"]);
    expect(
      [...document.querySelectorAll('[aria-level="1"] [data-slot="result-tree-description"]')].map(
        (one) => one.textContent,
      ),
    ).toEqual(["work/lib", "work/src"]);
    expect(messages()).toEqual([
      "Prefer let here",
      "This loop can be a map",
      "Unknown name totl",
      "A similar name, total, is declared here",
      "count is never read",
    ]);
    expect(document.querySelectorAll('[data-slot="result-tree-label"] code')).toHaveLength(5);
    expect(slots("result-tree-place").map((one) => one.textContent)).toEqual([
      "Ln 2, Col 1",
      "Ln 12, Col 1",
      "Ln 3, Col 7",
      "Ln 1, Col 5",
      "Ln 8, Col 5",
    ]);
    expect(slots("result-tree-count").map((one) => one.textContent)).toEqual(["2", "2"]);
    const rows = within(tree).getAllByRole("row");
    expect(rows[0]?.getAttribute("aria-level")).toBe("1");
    expect(rows[1]?.getAttribute("aria-level")).toBe("2");
    expect(rows[5]?.getAttribute("aria-level")).toBe("3");
    expect(rows[4]?.textContent).toContain("Error");
    expect(rows[4]?.textContent).toContain("toyc(E0425)");
    expect(slots("result-tree-glyph")[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a press on a problem, or a place related to one, shows it; Enter goes there", async () => {
    const went: [SourceLocation, string, boolean][] = [];
    render(() => (
      <ProblemsPanel
        problems={PROBLEMS}
        toolbar={false}
        onSelect={(location, problem, how) =>
          went.push([location, problem.id ?? "", how.preserveFocus])
        }
      />
    ));
    await settle();
    user.tab();
    expect(document.activeElement?.textContent).toContain("list.toy");
    await user.keyboard("{ArrowDown}{Enter}");
    flush();
    expect(went).toEqual([[PROBLEMS[3]?.location as SourceLocation, "p4", false]]);

    await user.click(screen.getByText("A similar name,", { exact: false }));
    flush();
    expect(went.at(-1)).toEqual([
      { uri: "file:///work/src/main.toy", line: 1, column: 5 },
      "p2",
      true,
    ]);
  });

  test("folds a document by the keyboard, by Enter on it, and by its chevron, and reports it", async () => {
    const folds: string[][] = [];
    render(() => (
      <ProblemsPanel
        problems={PROBLEMS}
        toolbar={false}
        onCollapsedChange={(next) => folds.push(next)}
      />
    ));
    await settle();
    user.tab();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(folds.at(-1)).toEqual(["file:///work/lib/list.toy"]);
    expect(messages()).toHaveLength(3);
    await user.keyboard("{Enter}");
    flush();
    expect(folds.at(-1)).toEqual([]);
    expect(messages()).toHaveLength(5);

    await user.click(slots("tree-view-expand")[0] as HTMLElement);
    flush();
    expect(folds.at(-1)).toEqual(["file:///work/lib/list.toy"]);
  });

  test("filters by severity and by text, says how many match, and clears", async () => {
    const severities: ProblemSeverity[][] = [];
    render(() => (
      <ProblemsPanel problems={PROBLEMS} onSeveritiesChange={(next) => severities.push(next)} />
    ));
    await settle();
    user.click(screen.getByRole("button", { name: "Severities" }));
    await settle();
    expect(screen.getAllByRole("menuitemcheckbox").map((one) => one.textContent)).toEqual([
      "Error1",
      "Warning1",
      "Info1",
      "Hint1",
    ]);
    user.keyboard("{Escape}");
    await settle();
    await showSeverity("Hint");
    await showSeverity("Info");
    expect(severities.at(-1)).toEqual(["error", "warning"]);
    expect(names()).toEqual(["main.toy"]);

    await user.type(screen.getByRole("searchbox", { name: "Filter problems" }), "e0425");
    flush();
    expect(messages()).toEqual(["Unknown name totl", "A similar name, total, is declared here"]);
    expect(slots("result-tree-status")[0]?.textContent).toBe("1 problem matches");

    await user.type(screen.getByRole("searchbox", { name: "Filter problems" }), "zzz");
    flush();
    expect(screen.getByText("No problems match")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    flush();
    expect(messages()).toHaveLength(5);
    expect(severities.at(-1)).toEqual(["error", "warning", "info", "hint"]);
  });

  test("controlled: the caller's severities, query and folds, and what changes them", async () => {
    const [query, setQuery] = createSignal("never");
    const [collapsed, setCollapsed] = createSignal<string[]>([]);
    render(() => (
      <ProblemsPanel
        problems={PROBLEMS}
        severities={["warning", "error"]}
        query={query()}
        onQueryChange={setQuery}
        collapsed={collapsed()}
        onCollapsedChange={setCollapsed}
      />
    ));
    await settle();
    expect(messages()).toEqual(["count is never read"]);
    setQuery("");
    flush();
    expect(messages()).toHaveLength(3);
    setCollapsed(["file:///work/src/main.toy"]);
    flush();
    expect(messages()).toHaveLength(0);
    expect(names()).toEqual(["main.toy"]);
  });

  test("controls drawn elsewhere filter the panel, which then draws no filter row", async () => {
    let controls: ResultTreeControls | undefined;
    render(() => {
      controls = resultTreeControls();
      const Controls = controls.Controls;
      return (
        <>
          <div data-testid="bar">
            <Controls />
          </div>
          <ProblemsPanel problems={PROBLEMS} controls={controls} />
        </>
      );
    });
    await settle();
    expect(slots("result-tree-toolbar")).toHaveLength(0);
    const bar = screen.getByTestId("bar");
    await user.type(within(bar).getByRole("searchbox", { name: "Filter problems" }), "map");
    flush();
    expect(messages()).toEqual(["This loop can be a map"]);
    expect(controls?.query()).toBe("map");
    user.click(within(bar).getByRole("button", { name: "Collapse all" }));
    await settle();
    expect(messages()).toHaveLength(0);
  });

  test("empty, loading and failed", async () => {
    const [state, setState] = createSignal<"loading" | "empty" | "failed">("loading");
    render(() => (
      <ProblemsPanel
        problems={[]}
        isLoading={state() === "loading"}
        errorMessage={state() === "failed" ? "The checker stopped" : undefined}
      />
    ));
    await settle();
    expect(screen.getByRole("region", { name: "Problems" }).getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Checking...")).toBeDefined();
    expect(
      document.querySelectorAll('[data-slot="result-tree-loading"] [data-slot="skeleton"]'),
    ).toHaveLength(3);
    setState("empty");
    flush();
    expect(screen.getByText("No problems")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Severities" })).toBeNull();
    setState("failed");
    flush();
    expect(screen.getByRole("alert").textContent).toBe("The checker stopped");
  });

  test("a long message truncates with its whole text as a title, and right to left reads", async () => {
    const message = "اسم غير معروف ".repeat(40);
    render(() => (
      <Arabic>
        <ProblemsPanel
          problems={[{ severity: "error", message, location: { uri: "src/رئيسي.toy", line: 1 } }]}
        />
      </Arabic>
    ));
    await settle();
    expect(names()).toEqual(["رئيسي.toy"]);
    const label = slots("result-tree-label")[1];
    expect(label?.getAttribute("dir")).toBe("auto");
    expect(label?.getAttribute("title")).toBe(message);
    expect(slots("result-tree-place")[0]?.getAttribute("dir")).toBe("ltr");
    const css = collectCss();
    expect(css).toContain("text-overflow:ellipsis");
    expect(css).toContain("padding-inline-start:");
  });

  test("a class per part", async () => {
    render(() => (
      <ProblemsPanel problems={PROBLEMS} class="mine" classes={{ root: "r", label: "m" }} />
    ));
    await settle();
    expect(slots("problems-panel")[0]?.classList.contains("mine")).toBe(true);
    expect(slots("problems-panel")[0]?.classList.contains("r")).toBe(true);
    expect(slots("result-tree-label")[0]?.classList.contains("m")).toBe(true);
  });
});

describe("a problems panel hydrates", () => {
  test("what the server wrote", async () => {
    const result = await hydrates(`
      import { ProblemsPanel } from "<arc>";
      export function Page() {
        return (
          <ProblemsPanel
            problems={[
              { severity: "error", message: "Unknown name", location: { uri: "src/main.toy", line: 3, column: 7 }, related: [{ message: "declared here", location: { uri: "src/main.toy", line: 1 } }] },
              { severity: "warning", message: "Unused", location: { uri: "lib/list.toy", line: 2 } },
            ]}
          />
        );
      }
    `);
    expect(result.container.querySelectorAll('[data-slot="result-tree-label"]')).toHaveLength(5);
    result.unmount();
  });

  test("a caller's empty heading, given only sometimes", async () => {
    const result = await hydrates(`
      import { ProblemsPanel } from "<arc>";
      export function Page() {
        return <ProblemsPanel problems={[]} empty={true ? <span>All clear</span> : undefined} />;
      }
    `);
    expect(
      result.container.querySelector('[data-slot="result-tree-empty"]')?.textContent,
    ).toContain("All clear");
    result.unmount();
  });
});
