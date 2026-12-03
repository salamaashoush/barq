import { describe, expect, test } from "bun:test";
import { ariaViolations, render, screen } from "@barqjs/testing";

import { wears } from "../test-arc.ts";
import { tone } from "../style/index.ts";
import { STATUS_ICON_TONES, StatusIcon, type StatusIconKind } from "./status-icon.tsx";

const KINDS: StatusIconKind[] = [
  "success",
  "failure",
  "warning",
  "skipped",
  "running",
  "pending",
  "info",
];

describe("StatusIcon", () => {
  test("each kind is one glyph in its tone, hidden beside the words that say it", async () => {
    render(() => (
      <p>
        {KINDS.map((kind) => (
          <StatusIcon kind={kind} />
        ))}
      </p>
    ));
    const icons = [...document.querySelectorAll('[data-slot="status-icon"]')];
    expect(icons.map((icon) => icon.getAttribute("data-status"))).toEqual(KINDS);
    for (const [at, icon] of icons.entries()) {
      const kind = KINDS[at] as StatusIconKind;
      expect(icon.getAttribute("aria-hidden")).toBe("true");
      expect(wears(icon, tone[STATUS_ICON_TONES[kind]])).toBe(true);
      expect(icon.querySelector("svg, [data-slot='spinner']")).not.toBeNull();
    }
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("with a label it says itself, and the caller names its state and its slot", () => {
    render(() => (
      <StatusIcon kind="failure" label="Refused" status="refused" slot="deploy-status" />
    ));
    const icon = screen.getByRole("img", { name: "Refused" });
    expect(icon.getAttribute("data-status")).toBe("refused");
    expect(icon.getAttribute("data-slot")).toBe("deploy-status");
    expect(icon.hasAttribute("aria-hidden")).toBe(false);
  });
});
