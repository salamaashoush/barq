import { describe, expect, test } from "bun:test";
import { fireEvent, render } from "@barqjs/testing";

import { AssertionList } from "./assertion-list.tsx";
import { PipelineSteps } from "./pipeline-steps.tsx";
import { StackTrace } from "./stack-trace.tsx";
import { hydrates, settle } from "./test-arc.ts";

describe("AssertionList", () => {
  test("renders passed and failed assertions with expected, actual, and miss delta", () => {
    const screen = render(() => (
      <AssertionList
        assertions={[
          {
            id: "status",
            source: "Status code",
            comparison: "equals",
            expected: "200",
            actual: "200",
            passed: true,
          },
          {
            id: "latency",
            source: "Response time",
            property: "p95",
            comparison: "less than",
            expected: "250 ms",
            actual: "410 ms",
            passed: false,
            delta: "160 ms over",
          },
        ]}
      />
    ));
    const rows = [...screen.container.querySelectorAll('[data-slot="assertion-row"]')];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.hasAttribute("data-passed")).toBe(true);
    expect(rows[1]?.hasAttribute("data-passed")).toBe(false);
    expect(screen.container.textContent).toContain("160 ms over");
    screen.unmount();
  });

  test("PipelineSteps and StackTrace expand logs and source frames cleanly", async () => {
    const screen = render(() => (
      <div>
        <PipelineSteps
          title="Build & test"
          stream="live"
          steps={[
            {
              id: "s1",
              name: "Checkout",
              status: "success",
              duration: "1.2s",
              logs: ["git checkout main"],
            },
            {
              id: "s2",
              name: "Cargo test",
              status: "failed",
              duration: "14.8s",
              logs: ["test failed at line 42"],
            },
          ]}
        />
        <StackTrace
          frames={[
            {
              fn: "verifyProof",
              filename: "src/prover.ts",
              lineno: 42,
              colno: 11,
              inApp: true,
              symbolicated: true,
              preContext: ["const ok = check(input);"],
              contextLine: "if (!ok) throw new Error('Invalid proof');",
              postContext: ["return ok;"],
            },
            { fn: "run", filename: "node:internal/process", lineno: 10, inApp: false },
          ]}
        />
      </div>
    ));
    // Failed step auto-expands its log pane
    expect(screen.container.textContent).toContain("test failed at line 42");
    expect(screen.container.textContent).toContain("Invalid proof");
    // Toggle in-app frames filter
    fireEvent.click(screen.getByRole("button", { name: "App frames only" }));
    await settle();
    expect(screen.container.querySelectorAll('[data-slot="stack-frame"]').length).toBe(1);
    screen.unmount();
  });

  test("hydrates without mismatches", async () => {
    const result = await hydrates(`
      import { AssertionList, PipelineSteps, StackTrace } from "<arc>";
      export function Page() {
        return (
          <div>
            <AssertionList
              assertions={[
                { id: "1", source: "Status code", comparison: "equals", expected: "200", actual: "200", passed: true },
              ]}
            />
            <PipelineSteps steps={[{ id: "s1", name: "Build", status: "success", logs: ["ok"] }]} />
            <StackTrace frames={[{ fn: "main", filename: "index.ts", lineno: 1, contextLine: "main();" }]} />
          </div>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="assertion-list"]')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="pipeline-steps"]')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="stack-trace"]')).not.toBeNull();
    result.unmount();
  });
});
