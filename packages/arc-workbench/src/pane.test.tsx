import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "./test-arc.ts";
import { Pane, PaneHeader, PaneRow, PaneSection, PaneSummary } from "./pane.tsx";

describe("Pane primitives", () => {
  test("Pane composes header, sticky summary, sections, and footer cleanly", async () => {
    render(() => (
      <Pane
        aria-label="Wallet sidebar"
        title="Wallet"
        actions={<button type="button">+ Key</button>}
        sticky={
          <PaneSummary
            title="alice"
            badge="development"
            subtitle="k:3138b74e…6756b4"
            metric="10.02K KDA"
            metricMeta="Chain 0: 1.02K KDA"
            actions={
              <>
                <button type="button">Send</button>
                <button type="button">+20 KDA</button>
              </>
            }
          />
        }
        footer={<span>Synced</span>}
      >
        <PaneSection title="Accounts" count={2}>
          <PaneRow title="alice" meta="10.02K KDA" active />
          <PaneRow title="bob" meta="10K KDA" />
        </PaneSection>
      </Pane>
    ));
    await settle();

    expect(screen.getByRole("region", { name: "Wallet sidebar" })).toBeDefined();
    expect(document.querySelector('[data-slot="pane-header"]')?.textContent).toContain("Wallet");
    expect(document.querySelector('[data-slot="pane-summary"]')?.textContent).toContain(
      "10.02K KDA",
    );
    expect(document.querySelector('[data-slot="pane-row"][data-active]')?.textContent).toContain(
      "alice",
    );
    expect(document.querySelector('[data-slot="pane-footer"]')?.textContent).toBe("Synced");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("PaneSection toggles collapsed state and keeps sibling actions separate", async () => {
    let cleared = 0;
    render(() => (
      <PaneSection
        title="Signing history"
        count={3}
        defaultOpen
        actions={
          <button
            type="button"
            onClick={() => {
              cleared += 1;
            }}
          >
            Clear
          </button>
        }
      >
        <div data-testid="history-item">tx-1</div>
      </PaneSection>
    ));
    await settle();

    expect(screen.getByTestId("history-item")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    await settle();
    expect(cleared).toBe(1);
    expect(screen.getByTestId("history-item")).toBeDefined();

    const trigger = screen.getByRole("button", { name: /Signing history/ });
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await user.click(trigger);
    await settle();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("PaneRow supports bare disclosure chevron, press handler, and overlay actions", async () => {
    const [expanded, setExpanded] = createSignal(false);
    let pressed = 0;
    let funded = 0;
    render(() => (
      <PaneRow
        title="sender00"
        secondary="k:3688…c752"
        meta="999.98M KDA"
        expanded={expanded()}
        onToggleExpand={() => setExpanded((v) => !v)}
        expandLabel="Toggle sender00 chains"
        onPress={() => {
          pressed += 1;
        }}
        actions={
          <button
            type="button"
            onClick={() => {
              funded += 1;
            }}
          >
            Fund
          </button>
        }
        detail={<div data-testid="chain-detail">Chain 0: 1,000,000 KDA</div>}
      />
    ));
    await settle();

    expect(screen.queryByTestId("chain-detail")).toBeNull();

    const chevron = screen.getByRole("button", { name: "Toggle sender00 chains" });
    await user.click(chevron);
    await settle();
    expect(expanded()).toBe(true);
    expect(pressed).toBe(0);
    expect(screen.getByTestId("chain-detail")).toBeDefined();

    await user.click(screen.getByRole("button", { name: /^sender00/ }));
    expect(pressed).toBe(1);

    await user.click(screen.getByRole("button", { name: "Fund" }));
    expect(funded).toBe(1);

    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("PaneHeader renders standalone with title and optional actions", async () => {
    render(() => <PaneHeader title="Tests" actions={<button type="button">Run</button>} />);
    await settle();
    expect(document.querySelector('[data-slot="pane-title"]')?.textContent).toBe("Tests");
    expect(screen.getByRole("button", { name: "Run" })).toBeDefined();
    expect(await ariaViolations(document.body)).toEqual([]);
  });
});
