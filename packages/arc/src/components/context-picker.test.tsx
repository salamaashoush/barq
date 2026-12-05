import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "../test-arc.ts";
import { type ContextGroup, ContextPicker, QuickPickHost, quickPick } from "./context-picker.tsx";

const NETWORKS: readonly ContextGroup[] = [
  {
    id: "browser",
    label: "In the browser",
    options: [{ id: "dev", label: "development", description: "2 chains", tone: "success" }],
  },
  {
    id: "public",
    label: "Public networks",
    options: [
      {
        id: "testnet06",
        label: "testnet06",
        tone: "warning",
        tags: ["Testnet"],
        meta: "20 chains",
      },
      { id: "mainnet01", label: "mainnet01", tone: "info", disabled: "No wallet can sign here." },
    ],
  },
  {
    id: "chains",
    label: "Chain",
    layout: "grid",
    options: [
      { id: "chain:0", label: "0" },
      { id: "chain:1", label: "1" },
    ],
  },
];

function options(): string[] {
  return screen.getAllByRole("option").map((one) => one.textContent ?? "");
}

describe("ContextPicker", () => {
  // First in the file, so the options' module is still on its way when the
  // popover opens and focus lands on the popover itself.
  test("the filter takes focus once the options arrive", async () => {
    render(() => (
      <ContextPicker
        label="Network"
        groups={NETWORKS}
        trigger={{ label: "development" }}
        onSelect={() => {}}
      />
    ));
    await user.click(screen.getByRole("button", { name: "Network: development" }));
    await screen.findAllByRole("option");
    await settle();
    expect(document.activeElement).toBe(screen.getByRole("combobox"));
  });

  test("the button shows the choice; its options are grouped, the chosen one ticked, a disabled one says why", async () => {
    const chosen: string[] = [];
    render(() => (
      <ContextPicker
        label="Network"
        value="dev"
        groups={NETWORKS}
        trigger={{ label: "development", tone: "success", meta: "Ch 0" }}
        header={<p>Signing as alice</p>}
        footer={<button type="button">A node by its URL</button>}
        onSelect={(id) => chosen.push(id)}
      />
    ));
    const trigger = screen.getByRole("button", { name: "Network: development" });
    expect(trigger.textContent).toContain("Ch 0");
    await user.click(trigger);
    await screen.findAllByRole("option");
    expect(screen.getByText("Signing as alice")).toBeDefined();
    expect(screen.getByRole("button", { name: "A node by its URL" })).toBeDefined();
    expect(options()).toEqual([
      "development2 chainsCurrent",
      "testnet06Testnet20 chains",
      "mainnet01No wallet can sign here.",
      "0",
      "1",
    ]);
    const mainnet = screen.getByRole("option", { name: /mainnet01/ });
    expect(mainnet.getAttribute("aria-disabled")).toBe("true");
    expect(await ariaViolations(document.body)).toEqual([]);
    await user.click(screen.getByRole("option", { name: /testnet06/ }));
    await settle();
    expect(chosen).toEqual(["testnet06"]);
    expect(screen.queryByRole("option")).toBeNull();
  });

  test("a header or footer given only sometimes draws no strip while it is absent", async () => {
    const [signer, setSigner] = createSignal<string | undefined>(undefined);
    render(() => (
      <ContextPicker
        label="Network"
        groups={NETWORKS}
        trigger={{ label: "development" }}
        header={signer() === undefined ? undefined : <p>Signing as {signer()}</p>}
        footer={signer() === undefined ? undefined : <button type="button">Sign out</button>}
        onSelect={() => {}}
      />
    ));
    await user.click(screen.getByRole("button", { name: "Network: development" }));
    await settle();
    expect(document.querySelector("[data-slot=context-picker-header]")).toBeNull();
    expect(document.querySelector("[data-slot=context-picker-footer]")).toBeNull();

    setSigner("alice");
    await settle();
    expect(document.querySelector("[data-slot=context-picker-header]")?.textContent).toBe(
      "Signing as alice",
    );
    expect(document.querySelector("[data-slot=context-picker-footer]")).not.toBeNull();
  });

  test("typing in the filter narrows the options", async () => {
    const many: ContextGroup[] = [
      {
        id: "accounts",
        label: "Accounts",
        options: Array.from({ length: 10 }, (_, i) => ({
          id: `a${String(i)}`,
          label: `sender0${String(i)}`,
        })),
      },
    ];
    render(() => (
      <ContextPicker
        label="Account"
        groups={many}
        trigger={{ label: "sender00" }}
        onSelect={() => {}}
      />
    ));
    await user.click(screen.getByRole("button", { name: "Account: sender00" }));
    await settle();
    await user.type(screen.getByRole("combobox"), "sender07");
    await settle();
    expect(options()).toEqual(["sender07"]);
  });
});

describe("quickPick", () => {
  test("asks in the palette's dialog with the same groups, and resolves what was chosen", async () => {
    render(() => <QuickPickHost />);
    const answer = quickPick({ title: "Choose network", groups: NETWORKS, value: "dev" });
    expect(await screen.findByRole("dialog", { name: "Choose network" })).toBeDefined();
    expect(options()[0]).toBe("development2 chainsCurrent");
    await user.click(screen.getByRole("option", { name: /testnet06/ }));
    expect(await answer).toBe("testnet06");
  });

  test("a second question answers the first with nothing, and Escape dismisses", async () => {
    render(() => <QuickPickHost />);
    const first = quickPick({ title: "Choose chain", groups: NETWORKS });
    const second = quickPick({ title: "Choose account", groups: NETWORKS });
    expect(await first).toBeUndefined();
    await screen.findByRole("dialog", { name: "Choose account" });
    await user.keyboard("{Escape}");
    expect(await second).toBeUndefined();
  });

  test("a value per group marks the chosen network and its chain, the chain in a grid", async () => {
    render(() => (
      <ContextPicker
        label="Network"
        value={["dev", "chain:1"]}
        groups={NETWORKS}
        trigger={{ label: "development" }}
        onSelect={() => {}}
      />
    ));
    await user.click(screen.getByRole("button", { name: "Network: development" }));
    await settle();
    const current = [...document.querySelectorAll("[data-slot=context-option][data-current]")].map(
      (one) => one.getAttribute("data-value"),
    );
    expect(current).toEqual(["development dev", "1 chain:1"]);
    const chains = screen.getAllByRole("group").find((one) => one.textContent === "01Current");
    expect(chains?.style.display).toBe("grid");
  });
});
