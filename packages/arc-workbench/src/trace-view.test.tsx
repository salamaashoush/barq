import { describe, expect, test } from "bun:test";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "./test-arc.ts";
import { type TraceStep, TraceView, traceViewStyles } from "./trace-view.tsx";

const STEPS: readonly TraceStep[] = [
  {
    id: "call",
    kind: "call",
    text: "counter.increment(1)",
    detail: "4 ms",
    location: { uri: "counter.compact", line: 7 },
    children: [
      { id: "witness", kind: "witness", text: "secret()", value: { kind: "integer", value: 42n } },
      {
        id: "assert",
        kind: "assert",
        text: "round < 10",
        failed: true,
        location: { uri: "counter.compact", line: 9 },
      },
    ],
  },
  {
    id: "event",
    kind: "event",
    text: "coin.TRANSFER",
    value: { kind: "list", items: [{ kind: "string", value: "alice" }] },
    detail: "120 gas",
  },
];

describe("TraceView", () => {
  test("steps nest under what called them, each with its kind, value and end, a failure marked", async () => {
    render(() => <TraceView steps={STEPS} kinds={{ call: { label: "call" } }} />);
    await settle();
    const rows = screen.getAllByRole("row").map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("callcounter.increment(1)");
    expect(rows[0]).toContain("4 ms");
    expect(rows[1]).toContain("witnesssecret()42");
    expect(rows[2]).toContain("assertround < 10");
    expect(
      screen
        .getAllByRole("row")[2]
        ?.querySelector("[data-slot=status-icon]")
        ?.getAttribute("aria-label"),
    ).toBe("Failed");
    expect(rows[3]).toContain('["alice"]');
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a kind is a muted word, named by `kinds`, and a failed step's in the danger colour", async () => {
    render(() => <TraceView steps={STEPS} kinds={{ witness: { label: "private" } }} />);
    await settle();
    const kinds = [...document.querySelectorAll("[data-slot=tree-view-icon] > span")];
    expect(kinds.map((one) => one.textContent)).toEqual(["call", "private", "assert", "event"]);
    const word = traceViewStyles().kind;
    expect(kinds.every((one) => one.getAttribute("class") === word)).toBe(true);
    expect(kinds.map((one) => one.hasAttribute("data-failed"))).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  test("choosing a step hands it over to go to its source", async () => {
    const chosen: TraceStep[] = [];
    render(() => <TraceView steps={STEPS} onSelect={(step) => chosen.push(step)} />);
    await settle();
    await user.click(screen.getByText("round < 10"));
    expect(chosen.map((step) => step.location?.line)).toEqual([9]);
  });

  test("an empty trace says so", async () => {
    render(() => <TraceView steps={[]} />);
    await settle();
    expect(screen.getByText("No steps.")).toBeDefined();
  });
});
