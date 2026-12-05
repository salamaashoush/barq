import { describe, expect, test } from "bun:test";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { FindingDetail } from "./finding-detail.tsx";
import type { ResultItem } from "./result-tree.tsx";
import { sarifLog } from "./sarif.ts";
import { hydrates, settle } from "./test-arc.ts";
import type { TraceStep } from "./trace-view.tsx";

const FLOW: TraceStep[] = [
  {
    id: "source",
    kind: "source",
    text: "witness localCount",
    location: { uri: "registry.compact", line: 23 },
  },
  {
    id: "sink",
    kind: "sink",
    text: "exported return",
    location: { uri: "registry.compact", line: 28 },
  },
];

describe("FindingDetail", () => {
  test("its rule and code, the message with code, the flow, the fix, facts and actions", async () => {
    const went: string[] = [];
    const ran: string[] = [];
    render(() => (
      <FindingDetail
        status="error"
        title="Direct witness disclosure"
        code={{ value: "MP001", href: "https://example.com/MP001" }}
        message="Witness `localCount` reaches the exported return"
        flow={FLOW}
        onFlowSelect={(step) => went.push(step.id)}
        fix="Hash it with `persistentCommit` first."
        facts={[{ id: "severity", term: "Severity", details: "High" }]}
        actions={[{ id: "go", label: "Go to sink", onAction: () => ran.push("go") }]}
      />
    ));
    await settle();
    expect(screen.getByRole("heading").textContent).toBe("Direct witness disclosureMP001");
    expect(screen.getByRole("link", { name: "MP001" }).getAttribute("href")).toBe(
      "https://example.com/MP001",
    );
    expect(document.querySelector('[data-slot="finding-detail-message"] code')?.textContent).toBe(
      "localCount",
    );
    expect(screen.getByText("Flow")).toBeDefined();
    expect(screen.getByText("Fix")).toBeDefined();
    expect(screen.getByText("High")).toBeDefined();
    user.click(screen.getByText("exported return"));
    await settle();
    expect(went).toEqual(["sink"]);
    await user.click(screen.getByRole("button", { name: "Go to sink" }));
    expect(ran).toEqual(["go"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("hydrates with its parts given only sometimes", async () => {
    const result = await hydrates(`
      import { FindingDetail } from "<arc>";
      export function Page() {
        return (
          <FindingDetail
            status="warning"
            title="Implicit leak"
            message="Branch on \`secret\`"
            fix={true ? "Move the branch" : undefined}
          >
            {false ? <span>extra</span> : undefined}
          </FindingDetail>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="finding-detail-fix"]')).not.toBeNull();
    result.unmount();
  });
});

interface LoggedRun {
  version: string;
  runs: readonly RunOfLog[];
}

interface RunOfLog {
  tool: unknown;
  results: readonly Record<string, unknown>[];
}

describe("sarifLog", () => {
  test("rows with a status of their own become results, groups do not", () => {
    const items: ResultItem[] = [
      {
        id: "circuit",
        label: "incrementBy",
        children: [
          {
            id: "a",
            label: "Witness `x` leaks",
            status: "error",
            code: { value: "MP001" },
            location: { uri: "a.compact", line: 3, column: 2 },
            related: [{ message: "declared", location: { uri: "a.compact", line: 1 } }],
          },
          { id: "b", label: "Allowed", status: "warning", muted: true },
          { id: "c", label: "Odd", status: "vacuous" },
        ],
      },
    ];
    const log = sarifLog({ name: "audit", rules: [{ id: "MP001", name: "direct" }] }, items, {
      vacuous: "note",
    }) as unknown as LoggedRun;
    expect(log.version).toBe("2.1.0");
    expect(log.runs[0]?.tool).toEqual({
      driver: { name: "audit", rules: [{ id: "MP001", name: "direct" }] },
    });
    expect(log.runs[0]?.results).toEqual([
      {
        ruleId: "MP001",
        level: "error",
        message: { text: "Witness `x` leaks" },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: "a.compact" },
              region: { startLine: 3, startColumn: 2 },
            },
          },
        ],
        relatedLocations: [
          {
            id: 0,
            physicalLocation: { artifactLocation: { uri: "a.compact" }, region: { startLine: 1 } },
            message: { text: "declared" },
          },
        ],
      },
      {
        level: "warning",
        message: { text: "Allowed" },
        suppressions: [{ kind: "external" }],
      },
      { level: "note", message: { text: "Odd" } },
    ]);
  });
});
