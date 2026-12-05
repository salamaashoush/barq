import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import type { SourceLocation } from "@barqjs/arc";
import { layout, truncate } from "@barqjs/arc/style";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { type PipelineStep, PipelineSteps } from "./pipeline-steps.tsx";
import { settle, wears } from "./test-arc.ts";

function plan(gas: string): PipelineStep[] {
  return [
    {
      id: "coin.pact",
      name: "coin.pact",
      status: "success",
      outcome: "Installed",
      targets: [
        { id: "0", label: "Chain 0", status: "success", outcome: "Installed", cost: gas },
        { id: "1", label: "Chain 1", status: "success", outcome: "Installed", cost: gas },
      ],
    },
    {
      id: "token.pact",
      name: "token.pact",
      status: "failed",
      outcome: "Refused",
      targets: [
        { id: "0", label: "Chain 0", status: "success", outcome: "Installed" },
        {
          id: "1",
          label: "Chain 1",
          status: "failed",
          outcome: "Refused",
          detail: "Keyset failure",
          location: { uri: "token.pact", line: 4 },
        },
      ],
    },
  ];
}

function targets(): string[] {
  return [...document.querySelectorAll('[data-slot="pipeline-target"]')].map(
    (one) => one.textContent ?? "",
  );
}

describe("PipelineSteps with targets", () => {
  test("targets open only where they disagree, and the reader's choice and the row survive a run", async () => {
    const opened: SourceLocation[] = [];
    const [steps, setSteps] = createSignal(plan("812 gas"));
    render(() => <PipelineSteps steps={steps()} flush onOpenLocation={(at) => opened.push(at)} />);
    await settle();
    expect(targets()).toEqual(["Chain 0Installed", "Chain 1Keyset failuretoken.pact:4:1Refused"]);
    await user.click(screen.getByRole("button", { name: "token.pact:4:1" }));
    expect(opened).toEqual([{ uri: "token.pact", line: 4 }]);

    const first = document.querySelector('[data-slot="pipeline-step"]');
    await user.click(screen.getByRole("button", { name: /coin\.pact/ }));
    await settle();
    expect(targets()).toHaveLength(4);
    setSteps(plan("900 gas"));
    await settle();
    expect(document.querySelector('[data-slot="pipeline-step"]')).toBe(first);
    expect(targets()).toHaveLength(4);
    expect(targets()[0]).toContain("900 gas");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a running step looks busy only once it outlasts busyAfter", async () => {
    const [status, setStatus] = createSignal<PipelineStep["status"]>("running");
    render(() => (
      <PipelineSteps steps={[{ id: "a", name: "a.pact", status: status() }]} busyAfter={50} />
    ));
    await settle();
    expect(
      document.querySelector('[data-slot="pipeline-step"] [role="status"], [data-slot="spinner"]'),
    ).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 80));
    await settle();
    expect(document.querySelector('[data-slot="spinner"]')).not.toBeNull();
    setStatus("success");
    await settle();
    expect(document.querySelector('[data-slot="spinner"]')).toBeNull();
  });
});

describe("PipelineSteps in a narrow side bar", () => {
  test("a number keeps its width while the name and the detail give way", async () => {
    render(() => (
      <PipelineSteps
        flush
        steps={[
          {
            id: "ns",
            name: "namespace free",
            status: "success",
            outcome: "Defined",
            detail: "Defined on every chain of the network",
            cost: "2,431 gas",
            targets: [
              {
                id: "0",
                label: "Chain 0",
                status: "success",
                outcome: "Defined",
                cost: "1,215 gas",
              },
              {
                id: "1",
                label: "Chain 1",
                status: "failed",
                outcome: "Refused",
                detail: "Keyset failure (keys-all): free.admin",
                cost: "1,216 gas",
              },
            ],
          },
        ]}
      />
    ));
    await settle();
    const step = document.querySelector('[data-slot="pipeline-step"]');
    const cost = step?.querySelector('[data-slot="pipeline-step-cost"]');
    expect(cost?.textContent).toBe("2,431 gas");
    expect(wears(cost, layout.noShrink)).toBe(true);
    expect(wears(cost, truncate)).toBe(false);

    // The detail and the cost are a line of their own under the name, which
    // the row stacks once the list is narrower than its container step.
    const text = step?.querySelector('[data-slot="pipeline-step-text"]');
    const meta = text?.querySelector('[data-slot="pipeline-step-meta"]');
    expect(text?.firstElementChild?.textContent).toBe("namespace free");
    expect(meta?.textContent).toBe("Defined on every chain of the network2,431 gas");
    const list = step?.parentElement;
    expect(wears(list, layout.container)).toBe(true);

    for (const target of document.querySelectorAll('[data-slot="pipeline-target"]')) {
      const own = target.querySelector('[data-slot="pipeline-target-cost"]');
      expect(wears(own, layout.noShrink)).toBe(true);
      expect(wears(own, truncate)).toBe(false);
    }
    const refused = document.querySelectorAll('[data-slot="pipeline-target"]')[1];
    expect(refused?.querySelector('[data-slot="pipeline-target-note"]')?.textContent).toBe(
      "Keyset failure (keys-all): free.admin",
    );
  });
});
