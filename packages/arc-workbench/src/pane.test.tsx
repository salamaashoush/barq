import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { collectCss } from "@barqjs/css";
import { EmptyState } from "@barqjs/arc";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { hydrates, settle } from "./test-arc.ts";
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

  test("an empty state in a section's body starts on the pane's inset, its heading, body and actions with it", async () => {
    render(() => (
      <PaneSection title="History">
        <EmptyState placement="section" heading="No transactions yet" />
      </PaneSection>
    ));
    await settle();
    const content = document.querySelector<HTMLElement>("[data-slot=pane-section-content]");
    expect(content?.querySelector(":scope > [data-slot=empty-state]")).not.toBeNull();
    const css = collectCss();
    function placed(selector: string, declaration: string): boolean {
      return [...(content?.classList ?? [])].some((one) =>
        css.includes(`.${one} > ${selector}{${declaration}}`),
      );
    }
    expect(placed('[data-slot="empty-state"]', "align-items:flex-start")).toBe(true);
    expect(placed('[data-slot="empty-state"]', "text-align:start")).toBe(true);
    expect(
      placed(
        '[data-slot="empty-state"]',
        "padding-inline-start:round(calc(var(--spacing) * 3), 1px)",
      ),
    ).toBe(true);
    expect(
      placed('[data-slot="empty-state"] > [data-slot="empty-header"]', "justify-items:start"),
    ).toBe(true);
    expect(
      placed(
        '[data-slot="empty-state"] > :is([data-slot="empty-state-body"], [data-slot="empty-content"])',
        "justify-content:flex-start",
      ),
    ).toBe(true);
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

  test("a title, actions, sticky strip or footer given only sometimes draws nothing while absent", async () => {
    const [account, setAccount] = createSignal<string | undefined>(undefined);
    render(() => (
      <Pane
        title={account() === undefined ? undefined : <span>{account()}</span>}
        actions={account() === undefined ? undefined : <button type="button">Send</button>}
        sticky={account() === undefined ? undefined : <p>Balance</p>}
        footer={account() === undefined ? undefined : <span>Synced</span>}
      >
        <p>Body</p>
      </Pane>
    ));
    await settle();
    expect(document.querySelector('[data-slot="pane-header"]')).toBeNull();
    expect(document.querySelector('[data-slot="pane-sticky"]')).toBeNull();
    expect(document.querySelector('[data-slot="pane-footer"]')).toBeNull();

    setAccount("alice");
    await settle();
    expect(document.querySelector('[data-slot="pane-title"]')?.textContent).toBe("alice");
    expect(document.querySelector('[data-slot="pane-header-actions"]')?.textContent).toBe("Send");
    expect(document.querySelector('[data-slot="pane-sticky"]')?.textContent).toBe("Balance");
    expect(document.querySelector('[data-slot="pane-footer"]')?.textContent).toBe("Synced");
  });

  test("PaneHeader renders standalone with title and optional actions", async () => {
    render(() => <PaneHeader title="Tests" actions={<button type="button">Run</button>} />);
    await settle();
    expect(document.querySelector('[data-slot="pane-title"]')?.textContent).toBe("Tests");
    expect(screen.getByRole("button", { name: "Run" })).toBeDefined();
    expect(await ariaViolations(document.body)).toEqual([]);
  });
});

describe("a pane hydrates", () => {
  test("its header, strip, rows and summary, each part given only sometimes", async () => {
    const result = await hydrates(`
      import { Pane, PaneRow, PaneSection, PaneSummary } from "<arc>";
      export function Page() {
        return (
          <Pane
            aria-label="Wallet"
            title={true ? <span>Wallet</span> : undefined}
            actions={true ? <button type="button">Add</button> : undefined}
            sticky={true ? <p>Balance</p> : undefined}
            footer={true ? <span>Synced</span> : undefined}
          >
            <PaneSummary
              title="alice"
              badge={true ? <span>Main</span> : undefined}
              subtitle={true ? <span>k:alice</span> : undefined}
              metric={true ? <span>12.5</span> : undefined}
              actions={true ? <button type="button">Send</button> : undefined}
            />
            <PaneSection title="Keys" actions={true ? <button type="button">New</button> : undefined}>
              <PaneRow
                title="primary"
                icon={true ? <b>K</b> : undefined}
                secondary={true ? <span>ed25519</span> : undefined}
                meta={true ? <span>1 of 1</span> : undefined}
                actions={true ? <button type="button">Copy</button> : undefined}
                expanded
                detail={true ? <p>Detail</p> : undefined}
              />
            </PaneSection>
          </Pane>
        );
      }
    `);
    const container = result.container;
    expect(container.querySelector('[data-slot="pane-header-actions"]')?.textContent).toBe("Add");
    expect(container.querySelector('[data-slot="pane-sticky"]')?.textContent).toBe("Balance");
    expect(container.querySelector('[data-slot="pane-footer"]')?.textContent).toBe("Synced");
    expect(container.querySelector('[data-slot="pane-section-actions"]')?.textContent).toBe("New");
    expect(container.querySelector('[data-slot="pane-row-icon"]')?.textContent).toBe("K");
    expect(container.querySelector('[data-slot="pane-row-meta"]')?.textContent).toBe("1 of 1");
    expect(container.querySelector('[data-slot="pane-row-actions"]')?.textContent).toBe("Copy");
    expect(container.querySelector('[data-slot="pane-row-detail"]')?.textContent).toBe("Detail");
    expect(container.textContent).toContain("12.5");
    result.unmount();
  });
});
