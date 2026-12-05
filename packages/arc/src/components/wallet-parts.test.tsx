import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { render, screen, user, waitFor } from "@barqjs/testing";

import { settle } from "../test-arc.ts";
import { AccountAvatar, accountColours } from "./account-avatar.tsx";
import { AccountCard } from "./account-card.tsx";
import { type ApprovalGroup, ApprovalReview, requestApproval } from "./approval-review.tsx";
import { mountIsland } from "./island.tsx";
import { ModalHost } from "./modals.tsx";
import { type ProviderOption, ProviderPicker } from "./provider-picker.tsx";

describe("AccountAvatar", () => {
  test("one seed draws one avatar, and two seeds a character apart draw two", () => {
    expect(accountColours("k:5b4c")).toEqual(accountColours("k:5b4c"));
    expect(accountColours("k:5b4c")).not.toEqual(accountColours("k:5b4d"));
    const screen_ = render(() => <AccountAvatar seed="k:5b4c" />);
    const avatar = screen_.container.querySelector('[data-slot="account-avatar"]') as HTMLElement;
    expect(avatar.textContent).toBe("");
    expect(avatar.style.getPropertyValue("--account-hue-a")).toBe(
      String(accountColours("k:5b4c").hues[0]),
    );
    screen_.unmount();
  });
});

describe("AccountCard", () => {
  test("names the account, shortens its address with a copy, and shows its balance short and exact", () => {
    const view = render(() => (
      <AccountCard
        name="alice"
        address="k:5b4c3a2e1f0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b"
        status="Local"
        balance="12345.678901"
        unit="KDA"
        detail="Chain 0: 20 KDA"
      />
    ));
    const text = view.container.textContent ?? "";
    expect(text).toContain("alice");
    expect(text).toContain("Local");
    expect(text).toContain("12.35K");
    expect(text).toContain("Chain 0: 20 KDA");
    expect(view.container.querySelector('[title="12345.678901 KDA"]')).not.toBeNull();
    expect(screen.getByRole("button", { name: "Copy address" })).toBeDefined();
    view.unmount();
  });
});

const FOUND: ProviderOption[] = [
  { id: "dev", name: "Development wallet", description: "In this page", available: true },
  { id: "ecko", name: "eckoWALLET", available: true, readyLabel: "Installed" },
  {
    id: "chainweaver",
    name: "Chainweaver",
    available: false,
    installUrl: "https://example.com/get",
  },
];

describe("ProviderPicker", () => {
  test("lists what is found, says why a connection failed, and tries again or another", async () => {
    const tried: string[] = [];
    const [open, setOpen] = createSignal(true);
    render(() => (
      <ProviderPicker
        open={open()}
        onOpenChange={setOpen}
        providers={FOUND}
        connect={async (id) => {
          tried.push(id);
          if (id === "ecko") throw new Error("network invalid");
        }}
        failure={(_, provider) => ({
          title: `Wrong network in ${provider.name}`,
          detail: "Switch networks inside it and try again.",
          alternative: "dev",
        })}
      />
    ));
    await settle();
    expect(screen.getByRole("dialog", { name: "Connect a wallet" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Get Chainweaver" }).getAttribute("href")).toBe(
      "https://example.com/get",
    );
    await user.click(screen.getByText("eckoWALLET"));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain("Wrong network in eckoWALLET"),
    );
    expect(open()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Use Development wallet" }));
    await waitFor(() => expect(open()).toBe(false));
    expect(tried).toEqual(["ecko", "dev"]);
  });

  test("a detail written conditionally stands in for the list only while it draws", async () => {
    const [pairing, setPairing] = createSignal<string | undefined>(undefined);
    render(() => (
      <ProviderPicker
        open
        onOpenChange={() => {}}
        providers={FOUND}
        connect={async () => {}}
        detail={pairing() === undefined ? undefined : <p>{`Pair with ${pairing() ?? ""}`}</p>}
        onBack={() => setPairing(undefined)}
        footer={pairing() === undefined ? undefined : <span>Paired</span>}
      />
    ));
    await settle();
    expect(screen.getByText("Development wallet")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Go back" })).toBeNull();
    expect(
      document.querySelector(
        '[data-slot="responsive-overlay-footer"], [data-slot="dialog-footer"]',
      ),
    ).toBeNull();
    setPairing("wc:abc");
    await settle();
    expect(screen.getByText("Pair with wc:abc")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Go back" }));
    await settle();
    expect(screen.getByText("Development wallet")).toBeDefined();
  });

  test("says it is looking while nothing is found yet", async () => {
    render(() => (
      <ProviderPicker open onOpenChange={() => {}} providers={undefined} connect={async () => {}} />
    ));
    await settle();
    expect(screen.getByText("Looking for wallets…").getAttribute("role")).toBe("status");
  });
});

describe("ApprovalReview's choices", () => {
  test("a group or an item with a box is a choice, and a refused group offers none", async () => {
    const [chosen, setChosen] = createSignal(true);
    function groups(): ApprovalGroup[] {
      return [
        {
          id: "tx-0",
          title: "Chain 0",
          facts: [{ id: "fee", term: "Most it can cost", details: "0.0001 KDA" }],
          items: [{ id: "cap", label: '(coin.TRANSFER "a" "b" 1.0)', mono: true, detail: "alice" }],
          selected: chosen(),
          onSelectedChange: setChosen,
          content: <pre>(coin.transfer "a" "b" 1.0)</pre>,
        },
        { id: "tx-1", title: "Chain 1", items: [], refusal: "mainnet01 is never signed" },
      ];
    }
    render(() => (
      <ApprovalReview
        requester={{ name: "Acme" }}
        groups={groups()}
        options={<span>Session</span>}
        onApprove={() => {}}
        onDeny={() => {}}
      />
    ));
    await settle();
    const box = screen.getByRole("checkbox", { name: "Chain 0" });
    await user.click(box);
    await waitFor(() => expect(chosen()).toBe(false));
    expect(screen.queryByRole("checkbox", { name: "Chain 1" })).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("mainnet01 is never signed");
    expect(screen.getByText("Session")).toBeDefined();
  });

  test("requestApproval resolves with the answer, and a second request answers the first false", async () => {
    render(() => <ModalHost />);
    const first = requestApproval({ title: "Sign one", requester: { name: "Acme" } });
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Sign one" })).toBeDefined());
    const second = requestApproval({
      title: "Sign two",
      requester: { name: "Acme" },
      approveLabel: "Sign",
    });
    expect(await first).toBe(false);
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Sign two" })).toBeDefined());
    await user.click(screen.getByRole("button", { name: "Sign" }));
    expect(await second).toBe(true);
  });
});

describe("requestApproval's live parts", () => {
  test("a request's getters keep reading, so a choice ticked inside it shows", async () => {
    render(() => <ModalHost />);
    const [shared, setShared] = createSignal(true);
    const answer = requestApproval({
      title: "Connection request",
      requester: { name: "Acme" },
      get groups(): ApprovalGroup[] {
        return [
          {
            id: "accounts",
            title: "Accounts to share",
            subtitle: shared() ? "1 of 1" : "0 of 1",
            items: [
              { id: "alice", label: "alice", selected: shared(), onSelectedChange: setShared },
            ],
          },
        ];
      },
      get approveDisabled() {
        return !shared();
      },
      approveLabel: "Connect",
    });
    await waitFor(() => expect(screen.getByText("1 of 1")).toBeDefined());
    await user.click(screen.getByRole("checkbox", { name: "alice" }));
    await waitFor(() => expect(screen.getByText("0 of 1")).toBeDefined());
    expect(screen.getByRole("button", { name: "Connect" }).hasAttribute("disabled")).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: "alice" }));
    await user.click(screen.getByRole("button", { name: "Connect" }));
    expect(await answer).toBe(true);
  });
});

describe("mountIsland", () => {
  test("draws in a shadow root with its own theme, follows the page's scheme, and updates its props", async () => {
    const slot = document.createElement("div");
    document.body.append(slot);
    const island = mountIsland(
      slot,
      { name: "alice" },
      (props) => <p>{`Hello ${props().name}`}</p>,
      { styles: ":root{--probe:1}" },
    );
    await settle();
    const root = slot.shadowRoot as ShadowRoot;
    expect(root.textContent).toContain("Hello alice");
    expect(
      [...root.querySelectorAll("style")].some((sheet) =>
        sheet.textContent?.includes(":host{--probe:1}"),
      ),
    ).toBe(true);
    const shell = root.querySelector(".arc-island") as HTMLElement;
    expect(shell.classList.contains("dark")).toBe(false);
    document.documentElement.classList.add("dark");
    await waitFor(() => expect(shell.classList.contains("dark")).toBe(true));
    document.documentElement.classList.remove("dark");
    island.update({ name: "bob" });
    await settle();
    expect(root.textContent).toContain("Hello bob");
    island();
    expect(root.querySelector(".arc-island")).toBeNull();
    slot.remove();
  });
});
