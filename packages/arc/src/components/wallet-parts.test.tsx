import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { render, screen, user, waitFor } from "@barqjs/testing";

import { hydrates, settle } from "../test-arc.ts";
import { AccountAvatar, accountColours } from "./account-avatar.tsx";
import { AccountCard } from "./account-card.tsx";
import { type ApprovalGroup, ApprovalReview, requestApproval } from "./approval-review.tsx";
import { ContextPicker } from "./context-picker.tsx";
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

  test("an avatar or detail given only sometimes leaves the default and no empty line while absent", async () => {
    const [own, setOwn] = createSignal(false);
    const view = render(() => (
      <AccountCard
        name="alice"
        address="k:5b4c"
        avatar={own() ? <img alt="" data-own="" /> : undefined}
        detail={own() ? <span>Chain 0</span> : undefined}
      />
    ));
    await settle();
    expect(view.container.querySelector('[data-slot="account-avatar"]')).not.toBeNull();
    expect(view.container.querySelector("[data-own]")).toBeNull();
    expect(view.container.textContent).not.toContain("Chain 0");
    expect(view.container.querySelector("section > div + div")).toBeNull();
    setOwn(true);
    await settle();
    expect(view.container.querySelector("[data-own]")).not.toBeNull();
    expect(view.container.querySelector('[data-slot="account-avatar"]')).toBeNull();
    expect(view.container.textContent).toContain("Chain 0");
    view.unmount();
  });

  test("hydrates an avatar, status, detail and actions given as parts", async () => {
    const result = await hydrates(`
      import { AccountCard } from "<arc>";
      export function Page() {
        return (
          <AccountCard
            name="alice"
            address="k:5b4c"
            avatar={true ? <img alt="" data-own="" /> : undefined}
            status={true ? <span>Local</span> : undefined}
            balance="12"
            detail={true ? <span>Chain 0</span> : undefined}
            actions={true ? <button type="button">Send</button> : undefined}
          />
        );
      }
    `);
    const text = result.container.textContent ?? "";
    expect(text).toContain("Local");
    expect(text).toContain("Chain 0");
    expect(result.container.querySelector("[data-own]")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Send" })).toBeDefined();
    result.unmount();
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

  test("a provider with accounts lists them; one chosen connects, and Back returns to the list", async () => {
    const tried: [string, string | undefined][] = [];
    const made: string[] = [];
    const [open, setOpen] = createSignal(true);
    const vault: ProviderOption = {
      id: "vault",
      name: "In-app vault",
      available: true,
      newAccount: true,
      accounts: [
        { id: "a1", name: "Main", address: "mn_addr_test1qqq5b4c3a2e1f0d9", active: true },
        { id: "a2", name: "Savings", description: "Not opened yet" },
      ],
    };
    render(() => (
      <ProviderPicker
        open={open()}
        onOpenChange={setOpen}
        providers={[vault, ...FOUND]}
        connect={async (id, account) => {
          tried.push([id, account]);
          if (account === "a2") throw new Error("locked");
        }}
        createAccount={async (id) => {
          made.push(id);
        }}
      />
    ));
    await settle();
    await user.click(screen.getByText("In-app vault"));
    await settle();
    expect(screen.getByRole("grid", { name: "Accounts in In-app vault" })).toBeDefined();
    expect(screen.getByText("Connected")).toBeDefined();
    expect(screen.getByText("Not opened yet")).toBeDefined();
    expect(tried).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Go back" }));
    await settle();
    expect(screen.getByText("eckoWALLET")).toBeDefined();

    await user.click(screen.getByText("In-app vault"));
    await settle();
    await user.click(screen.getByText("Savings"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Locked"));
    expect(open()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(tried).toEqual([
        ["vault", "a2"],
        ["vault", "a2"],
      ]),
    );

    await user.click(screen.getByText("Main"));
    await waitFor(() => expect(open()).toBe(false));
    expect(tried.at(-1)).toEqual(["vault", "a1"]);

    setOpen(true);
    await settle();
    expect(screen.getByText("eckoWALLET")).toBeDefined();
    await user.click(screen.getByText("In-app vault"));
    await settle();
    await user.click(screen.getByText("New account"));
    await waitFor(() => expect(open()).toBe(false));
    expect(made).toEqual(["vault"]);
  });

  test("only a provider that asks for it offers a new account, in its own words", async () => {
    const providers: ProviderOption[] = [
      {
        id: "vault",
        name: "Vault",
        available: true,
        newAccount: "New in-app wallet",
        accounts: [],
      },
      { id: "keys", name: "Key file", available: true, accounts: [{ id: "k1", name: "Imported" }] },
    ];
    render(() => (
      <ProviderPicker
        open
        onOpenChange={() => {}}
        providers={providers}
        connect={async () => {}}
        createAccount={async () => {}}
      />
    ));
    await settle();
    await user.click(screen.getByText("Vault"));
    await settle();
    expect(screen.getByText("New in-app wallet")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Go back" }));
    await settle();
    await user.click(screen.getByText("Key file"));
    await settle();
    expect(screen.getByText("Imported")).toBeDefined();
    expect(screen.queryByText("New account")).toBeNull();
    expect(screen.queryByText("New in-app wallet")).toBeNull();
  });

  test("the row that is connecting stays enabled, so its Cancel can be pressed, and the others wait", async () => {
    const cancelled: string[] = [];
    const pending: ((error: Error) => void)[] = [];
    const first: ProviderOption = { id: "one", name: "First wallet", available: true };
    const second: ProviderOption = { id: "two", name: "Second wallet", available: true };
    render(() => (
      <ProviderPicker
        open
        onOpenChange={() => {}}
        providers={[first, second]}
        connect={() =>
          new Promise((_, reject) => {
            pending.push(reject);
          })
        }
        onCancel={(id) => {
          cancelled.push(id);
          pending.shift()?.(new Error("cancelled by the reader"));
        }}
      />
    ));
    await settle();
    await user.click(screen.getByText("First wallet"));
    const cancel = await screen.findByRole("button", { name: "Cancel" });
    expect(cancel.closest("[data-disabled], [aria-disabled=true]")).toBeNull();
    expect(
      screen.getByText("Second wallet").closest("[data-disabled], [aria-disabled=true]"),
    ).not.toBeNull();
    await user.click(cancel);
    await settle();
    expect(cancelled).toEqual(["one"]);
  });

  test("a pairing in progress says it waits, and Cancel or Back stop it without a failure", async () => {
    const cancelled: string[] = [];
    let backs = 0;
    const pending: ((error: Error) => void)[] = [];
    const [pairing, setPairing] = createSignal<string | undefined>(undefined);
    const pairs: ProviderOption = { id: "wc", name: "WalletConnect", available: true };
    render(() => (
      <ProviderPicker
        open
        onOpenChange={() => {}}
        providers={[pairs, ...FOUND]}
        connect={(id) =>
          new Promise((_, reject) => {
            if (id === "wc") setPairing("wc:abc");
            pending.push(reject);
          })
        }
        onCancel={(id) => {
          cancelled.push(id);
          pending.shift()?.(new Error("cancelled by the reader"));
        }}
        detail={pairing() === undefined ? undefined : <p>{`Scan ${pairing() ?? ""}`}</p>}
        onBack={() => {
          backs++;
          setPairing(undefined);
        }}
      />
    ));
    await settle();
    await user.click(screen.getByText("WalletConnect"));
    await waitFor(() => expect(screen.getByText("Scan wc:abc")).toBeDefined());
    expect(screen.getByText("Waiting for WalletConnect…").getAttribute("role")).toBe("status");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await settle();
    expect(cancelled).toEqual(["wc"]);
    expect(screen.queryByText("Waiting for WalletConnect…")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();

    setPairing(undefined);
    await settle();
    await user.click(screen.getByText("WalletConnect"));
    await waitFor(() => expect(screen.getByText("Waiting for WalletConnect…")).toBeDefined());
    await user.click(screen.getByRole("button", { name: "Go back" }));
    await settle();
    expect(backs).toBe(1);
    expect(cancelled).toEqual(["wc", "wc"]);
    expect(screen.getByText("eckoWALLET")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("a heading given only sometimes leaves the default while it is absent", async () => {
    const [own, setOwn] = createSignal(false);
    render(() => (
      <ProviderPicker
        open
        onOpenChange={() => {}}
        providers={FOUND}
        connect={async () => {}}
        heading={own() ? <span>Sign in to Acme</span> : undefined}
      />
    ));
    await settle();
    expect(screen.getByRole("dialog", { name: "Connect a wallet" })).toBeDefined();
    setOwn(true);
    await settle();
    expect(screen.getByRole("dialog", { name: "Sign in to Acme" })).toBeDefined();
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

  test("a summary, refusal, content or body given only sometimes draws no empty part while absent", async () => {
    const [shown, setShown] = createSignal(false);
    function groups(): ApprovalGroup[] {
      return [
        {
          id: "tx-0",
          title: "Chain 0",
          items: [],
          onSelectedChange: () => {},
          refusal: shown() ? <span>mainnet01 is never signed</span> : undefined,
          content: shown() ? <pre>(coin.details "a")</pre> : undefined,
        },
      ];
    }
    const view = render(() => (
      <ApprovalReview
        requester={{ name: "Acme" }}
        summary={shown() ? <span>Approve a transfer</span> : undefined}
        groups={groups()}
        onApprove={() => {}}
        onDeny={() => {}}
      >
        {shown() ? <p>Message data</p> : undefined}
      </ApprovalReview>
    ));
    await settle();
    expect(view.container.querySelector("header p")).toBeNull();
    expect(view.container.querySelector("[data-refused]")).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Chain 0" })).toBeDefined();
    expect(view.container.querySelector("pre")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    setShown(true);
    await settle();
    expect(view.container.querySelector("header p")?.textContent).toBe("Approve a transfer");
    expect(view.container.querySelector("[data-refused]")).not.toBeNull();
    expect(screen.queryByRole("checkbox", { name: "Chain 0" })).toBeNull();
    expect(view.container.querySelector("pre")?.textContent).toContain("coin.details");
    expect(screen.getByText("Message data")).toBeDefined();
    view.unmount();
  });

  test("hydrates a summary, a body and options given as parts", async () => {
    const result = await hydrates(`
      import { ApprovalReview } from "<arc>";
      export function Page() {
        return (
          <ApprovalReview
            requester={{ name: "Acme" }}
            summary={true ? <span>Approve a transfer</span> : undefined}
            options={true ? <span>Session</span> : undefined}
            onApprove={() => {}}
            onDeny={() => {}}
          >
            {true ? <p>Message data</p> : undefined}
          </ApprovalReview>
        );
      }
    `);
    const text = result.container.textContent ?? "";
    expect(text).toContain("Approve a transfer");
    expect(text).toContain("Message data");
    expect(text).toContain("Session");
    result.unmount();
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

  test("names the wallet parts for ::part(), and exports them from inside another shadow root", async () => {
    const outer = document.createElement("div");
    document.body.append(outer);
    const slot = document.createElement("div");
    outer.attachShadow({ mode: "open" }).append(slot);
    slot.setAttribute("exportparts", "brand");
    const island = mountIsland(
      slot,
      {},
      () => (
        <>
          <ContextPicker
            label="Account"
            groups={[
              { id: "accounts", label: "Accounts", options: [{ id: "alice", label: "alice" }] },
            ]}
            trigger={{ label: "alice" }}
            onSelect={() => {}}
          />
          <ProviderPicker
            open
            onOpenChange={() => {}}
            providers={FOUND}
            connect={async () => {}}
            footer={<span>Terms</span>}
          />
          <p data-slot="brand-line">Acme</p>
        </>
      ),
      { parts: { brand: '[data-slot="brand-line"]' } },
    );
    await settle();
    const root = slot.shadowRoot as ShadowRoot;
    function partOf(selector: string): string | null | undefined {
      return root.querySelector(selector)?.getAttribute("part");
    }
    expect(partOf('[data-slot="responsive-overlay"]')).toBe("dialog");
    expect(partOf('[data-slot="responsive-overlay"] [data-slot="dialog-footer"]')).toBe("footer");
    expect(partOf('[data-slot="context-picker"]')).toBe("trigger");
    expect(partOf('[data-slot="brand-line"]')).toBe("brand");
    (root.querySelector('[data-slot="context-picker"]') as HTMLElement).click();
    await waitFor(() => expect(partOf('[data-slot="context-picker-content"]')).toBe("popover"));
    expect(slot.getAttribute("exportparts")).toBe("brand, dialog, footer, trigger, popover");
    island();
    outer.remove();
  });
});
