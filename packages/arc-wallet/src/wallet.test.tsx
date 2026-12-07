import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { render, screen, user, waitFor } from "@barqjs/testing";
import { neutralTheme } from "@barqjs/ui/theme";

import { AccountMenu } from "./account-menu.tsx";
import { AddressChip } from "./address-chip.tsx";
import { ConnectButton } from "./connect-button.tsx";
import { ConnectDialog, type WalletOption } from "./connect-dialog.tsx";
import { shortAddress } from "./short-address.ts";
import { hydrates, settle } from "./test-arc.ts";
import { walletIsland, walletThemeSelection } from "./theme.ts";
import { TokenAmount } from "./token-amount.tsx";
import { TransferSummary } from "./transfer-summary.tsx";
import { WalletIcon } from "./wallet-icon.tsx";

const ALICE = "k:5b4c3a2e1f0d9c8b7a6f5e4d3c2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b";
const SHIELDED = "mn_shield-addr_preprod1q8f2m4k8s7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a79af2";

describe("shortAddress", () => {
  test("keeps a prefix whole, six characters after a short one and three after a long one", () => {
    expect(shortAddress(ALICE)).toBe("k:5b4c3a…5c4b");
    expect(shortAddress(SHIELDED)).toBe("mn_shield-addr_preprod1q8f…9af2");
    expect(shortAddress(SHIELDED, 6, 6)).toBe("mn_shield-addr_preprod1q8f2m4…a79af2");
    expect(shortAddress("0x52908400098527886E0F7030069857D2E4169EE7")).toBe("0x5290…9EE7");
  });

  test("leaves an address alone that the cut would not shorten", () => {
    expect(shortAddress("alice")).toBe("alice");
    expect(shortAddress("k:5b4c3a2e1f0")).toBe("k:5b4c3a2e1f0");
  });
});

describe("TokenAmount", () => {
  test("writes the digits past the point as a part of their own, and the exact amount as the title", () => {
    const view = render(() => <TokenAmount value="98765432.125" unit="KDA" />);
    const root = view.container.querySelector('[data-slot="token-amount"]') as HTMLElement;
    expect(root.textContent).toBe("98,765,432.125KDA");
    expect(root.title).toBe("98765432.125 KDA");
    const pieces = [...root.children].map((one) => one.textContent);
    expect(pieces.slice(-3)).toEqual([".", "125", "KDA"]);
    view.unmount();
  });

  test("a short one is read whole, a hidden one shows no digit, and an unknown one holds its place", async () => {
    const [value, setValue] = createSignal<string | undefined>(undefined);
    const [hidden, setHidden] = createSignal(false);
    const view = render(() => <TokenAmount value={value()} unit="KDA" compact hidden={hidden()} />);
    expect(view.container.querySelector('[data-slot="token-amount"]')?.textContent).toBe("");
    setValue("1250.5");
    await settle();
    expect(view.container.textContent).toBe("1.25KKDA");
    setHidden(true);
    await settle();
    expect(view.container.textContent).toBe("••••KDA");
    expect(view.container.querySelector("[title]")).toBeNull();
    view.unmount();
  });

  test("keeps the digits an amount read as money has", () => {
    const view = render(() => <TokenAmount value="20" minimumFractionDigits={2} />);
    expect(view.container.textContent).toBe("20.00");
    view.unmount();
  });
});

describe("WalletIcon", () => {
  test("draws the name's first letter where there is no logo, and the logo where there is", () => {
    const view = render(() => (
      <>
        <WalletIcon name="nimbus" />
        <WalletIcon name="Orbit" icon="https://example.com/orbit.png" />
      </>
    ));
    const [letter, logo] = view.container.querySelectorAll('[data-slot="wallet-icon"]');
    expect(letter?.textContent).toBe("N");
    expect(logo?.querySelector("img")?.getAttribute("src")).toBe("https://example.com/orbit.png");
    view.unmount();
  });
});

describe("AddressChip", () => {
  test("shows the address short and is one button that copies the whole one", () => {
    const view = render(() => <AddressChip address={ALICE} />);
    const button = screen.getByRole("button", { name: `Copy address: ${ALICE}` });
    expect(button.textContent).toBe("k:5b4c3a…5c4b");
    expect(view.container.querySelector(`[title="${ALICE}"]`)).not.toBeNull();
    view.unmount();
  });
});

const FOUND: WalletOption[] = [
  { id: "builtin", name: "Built-in wallet", description: "In this page", available: true },
  { id: "orbit", name: "Orbit", available: true, tag: "Installed" },
  { id: "summit", name: "Summit", available: true, recent: true },
  { id: "spark", name: "Spark", available: false, installUrl: "https://example.com/get" },
];

function rowNames(): (string | null)[] {
  return [...document.querySelectorAll('[data-slot="list-row"]')].map((row) =>
    row.getAttribute("data-key"),
  );
}

describe("ConnectDialog", () => {
  test("lists the wallet used before first, and one that is not here with where to get it", async () => {
    const view = render(() => (
      <ConnectDialog open onOpenChange={() => {}} wallets={FOUND} connect={async () => {}} />
    ));
    await settle();
    expect(screen.getByRole("dialog", { name: "Connect a wallet" })).toBeDefined();
    expect(document.querySelector('[data-slot="dialog-footer"]')).toBeNull();
    expect(rowNames()).toEqual(["summit", "builtin", "orbit"]);
    expect(screen.getByText("Recent")).toBeDefined();
    expect(screen.getByText("Installed")).toBeDefined();
    expect(screen.getByRole("link", { name: "Get Spark" }).getAttribute("href")).toBe(
      "https://example.com/get",
    );
    view.unmount();
  });

  test("holds a place while it looks, and says so when it finds nothing", async () => {
    const [found, setFound] = createSignal<WalletOption[] | undefined>(undefined);
    const view = render(() => (
      <ConnectDialog open onOpenChange={() => {}} wallets={found()} connect={async () => {}} />
    ));
    await settle();
    expect(screen.getByRole("status", { name: "Looking for wallets…" })).toBeDefined();
    setFound([]);
    await settle();
    expect(screen.getByText("No wallets found")).toBeDefined();
    view.unmount();
  });

  test("opens the wallet chosen, says it connected, then closes", async () => {
    const tried: string[] = [];
    const [open, setOpen] = createSignal(true);
    let answer: (() => void) | undefined;
    const view = render(() => (
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        wallets={FOUND}
        successHold={0}
        connect={(id) => {
          tried.push(id);
          return new Promise<void>((resolve) => {
            answer = resolve;
          });
        }}
      />
    ));
    await settle();
    await user.click(screen.getByText("Orbit"));
    await waitFor(() => expect(screen.getByText("Opening Orbit…")).toBeDefined());
    expect(screen.getByText("Confirm the connection in Orbit.")).toBeDefined();
    expect(screen.getByRole("dialog", { name: "Orbit" })).toBeDefined();
    answer?.();
    await waitFor(() => expect(open()).toBe(false));
    expect(tried).toEqual(["orbit"]);
    view.unmount();
  });

  test("stays on the wallet it is opening while the caller's props change around it", async () => {
    interface Held {
      open: boolean;
      note: string;
    }
    const [held, setHeld] = createSignal<Held>({ open: true, note: "first" });
    const view = render(() => (
      <ConnectDialog
        open={held().open}
        onOpenChange={() => {}}
        description={held().note}
        wallets={FOUND}
        connect={() => new Promise<void>(() => {})}
      />
    ));
    await settle();
    await user.click(screen.getByText("Orbit"));
    await waitFor(() => expect(screen.getByText("Opening Orbit…")).toBeDefined());
    setHeld({ open: true, note: "second" });
    await settle();
    expect(screen.getByText("Opening Orbit…")).toBeDefined();
    expect(rowNames()).toEqual([]);
    view.unmount();
  });

  test("a declined request is said without alarm, and Try again asks the same wallet", async () => {
    const tried: string[] = [];
    const [open, setOpen] = createSignal(true);
    const view = render(() => (
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        wallets={FOUND}
        successHold={0}
        connect={async (id) => {
          tried.push(id);
          if (tried.length === 1) throw new Error("User rejected");
        }}
        failure={() => ({ kind: "rejected" })}
      />
    ));
    await settle();
    await user.click(screen.getByText("Orbit"));
    await waitFor(() => expect(screen.getByText("Request cancelled")).toBeDefined());
    expect(screen.getByText("The request was declined in Orbit.")).toBeDefined();
    expect(
      document.querySelector('[data-slot="connect-dialog-stage"]')?.getAttribute("data-state"),
    ).toBe("rejected");
    expect(open()).toBe(true);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(open()).toBe(false));
    expect(tried).toEqual(["orbit", "orbit"]);
    view.unmount();
  });

  test("a fault names its kind, shows the error's words, and offers the wallet the app names", async () => {
    const tried: string[] = [];
    const [open, setOpen] = createSignal(true);
    const view = render(() => (
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        wallets={FOUND}
        successHold={0}
        connect={async (id) => {
          tried.push(id);
          if (id === "orbit") throw new Error("It is on mainnet.");
        }}
        failure={() => ({ kind: "network", alternative: "builtin" })}
      />
    ));
    await settle();
    await user.click(screen.getByText("Orbit"));
    await waitFor(() => expect(screen.getByText("Wrong network in Orbit")).toBeDefined());
    expect(screen.getByText("It is on mainnet.")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Use Built-in wallet" }));
    await waitFor(() => expect(open()).toBe(false));
    expect(tried).toEqual(["orbit", "builtin"]);
    view.unmount();
  });

  test("a wallet with accounts lists them first, connects the one chosen, and makes a new one", async () => {
    const tried: [string, string | undefined][] = [];
    const made: string[] = [];
    const [open, setOpen] = createSignal(true);
    const vault: WalletOption = {
      id: "vault",
      name: "In-app vault",
      available: true,
      newAccount: "New vault account",
      accounts: [
        { id: "a1", name: "Main", address: ALICE, active: true },
        { id: "a2", name: "Savings", description: "Not opened yet" },
      ],
    };
    const view = render(() => (
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        wallets={[vault, ...FOUND]}
        successHold={0}
        connect={async (id, account) => {
          tried.push([id, account]);
          if (account === "a2") throw new Error("locked");
        }}
        createAccount={async (id) => {
          made.push(id);
        }}
        failure={() => ({ kind: "locked" })}
      />
    ));
    await settle();
    await user.click(screen.getByText("In-app vault"));
    await waitFor(() => expect(screen.getByText("Choose an account")).toBeDefined());
    expect(rowNames()).toEqual(["account:a1", "account:a2", "new"]);
    expect(screen.getByText("k:5b4c3a…5c4b")).toBeDefined();
    expect(screen.getByText("Not opened yet")).toBeDefined();
    await user.click(screen.getByText("Savings"));
    await waitFor(() => expect(screen.getByText("In-app vault is locked")).toBeDefined());
    await user.click(screen.getByRole("button", { name: "Go back" }));
    await waitFor(() => expect(screen.getByText("Choose an account")).toBeDefined());
    await user.click(screen.getByRole("button", { name: "Go back" }));
    await waitFor(() => expect(rowNames()).toContain("orbit"));
    await user.click(screen.getByText("In-app vault"));
    await waitFor(() => expect(screen.getByText("New vault account")).toBeDefined());
    await user.click(screen.getByText("New vault account"));
    await waitFor(() => expect(open()).toBe(false));
    expect(tried).toEqual([["vault", "a2"]]);
    expect(made).toEqual(["vault"]);
    view.unmount();
  });

  test("shows a code to scan while a wallet pairs, and Back stops the connection without a failure", async () => {
    const stopped: string[] = [];
    let backs = 0;
    let refuse: ((error: Error) => void) | undefined;
    const [pairing, setPairing] = createSignal<string | undefined>(undefined);
    const view = render(() => (
      <ConnectDialog
        open
        onOpenChange={() => {}}
        wallets={FOUND}
        connect={() => {
          setPairing("acme://pair?code=7Q4");
          return new Promise<void>((_, reject) => {
            refuse = reject;
          });
        }}
        onCancel={(id) => {
          stopped.push(id);
          refuse?.(new Error("stopped"));
        }}
        pairing={pairing() === undefined ? undefined : { uri: pairing() ?? "" }}
        onBack={() => {
          backs += 1;
          setPairing(undefined);
        }}
      />
    ));
    await settle();
    await user.click(screen.getByText("Orbit"));
    await waitFor(() => expect(screen.getByText("Scan with Orbit")).toBeDefined());
    expect(screen.getByRole("img", { name: "Scan with Orbit" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Open Orbit" }).getAttribute("href")).toBe(
      "acme://pair?code=7Q4",
    );
    expect(screen.getByText("Waiting for Orbit…")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Go back" }));
    await settle();
    expect(stopped).toEqual(["orbit"]);
    expect(backs).toBe(1);
    expect(rowNames()).toContain("orbit");
    expect(screen.queryByText("Could not connect to Orbit")).toBeNull();
    view.unmount();
  });
});

describe("ConnectButton", () => {
  test("says Connect wallet, and while one is on its way says so and cannot be pressed", async () => {
    const [pending, setPending] = createSignal(false);
    let pressed = 0;
    const view = render(() => (
      <ConnectButton
        pending={pending()}
        onPress={() => {
          pressed += 1;
        }}
      />
    ));
    await user.click(screen.getByRole("button", { name: "Connect wallet" }));
    expect(pressed).toBe(1);
    setPending(true);
    await settle();
    const button = screen.getByRole("button", { name: "Connecting…" });
    expect(button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true").toBe(
      true,
    );
    view.unmount();
  });
});

describe("AccountMenu", () => {
  test("the button carries the account and its leading balance, and the menu what it holds", async () => {
    const chosen: string[] = [];
    let left = 0;
    const view = render(() => (
      <AccountMenu
        account={{ id: "alice", name: "alice", address: ALICE }}
        wallet={{ name: "Orbit" }}
        network="Testnet"
        balances={[
          { id: "night", label: "NIGHT", value: "1250.5" },
          { id: "dust", label: "DUST", value: "5", cap: "10", detail: "Refilling" },
        ]}
        addresses={[{ id: "shielded", label: "Shielded", address: SHIELDED }]}
        accounts={[
          { id: "alice", name: "alice", address: ALICE },
          { id: "bob", name: "bob" },
        ]}
        onSelectAccount={(id) => chosen.push(id)}
        onDisconnect={() => {
          left += 1;
        }}
      />
    ));
    const trigger = screen.getByRole("button", { name: "Wallet: alice" });
    expect(trigger.textContent).toContain("1.25K");
    await user.click(trigger);
    await waitFor(() =>
      expect(document.querySelector('[data-slot="account-menu"]')).not.toBeNull(),
    );
    const menu = document.querySelector('[data-slot="account-menu"]') as HTMLElement;
    expect(menu.querySelector('[data-slot="account-menu-hero"]')?.textContent).toContain(
      "1,250.50",
    );
    expect(menu.textContent).toContain("Testnet · Orbit");
    expect(menu.textContent).toContain("Refilling");
    expect(screen.getByRole("button", { name: "Copy address: Shielded" })).toBeDefined();
    expect(
      menu.querySelector('[data-slot="account-menu-account"][aria-current="true"]')?.textContent,
    ).toContain("alice");
    await user.click(screen.getByText("bob"));
    await settle();
    expect(chosen).toEqual(["bob"]);
    await user.click(screen.getByRole("button", { name: "Wallet: alice" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Disconnect" })).toBeDefined());
    await user.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(left).toBe(1);
    view.unmount();
  });

  test("on another network than the app's, the button and the menu both say so", async () => {
    const view = render(() => (
      <AccountMenu
        account={{ id: "alice", name: "alice" }}
        wallet={{ name: "Orbit" }}
        network="Mainnet"
        expectedNetwork="Testnet"
        balances={[{ id: "kda", label: "KDA", value: "20" }]}
      />
    ));
    const trigger = screen.getByRole("button", { name: "Wallet: alice" });
    expect(trigger.textContent).toContain("Wrong network");
    expect(trigger.hasAttribute("data-mismatch")).toBe(true);
    await user.click(trigger);
    await waitFor(() =>
      expect(document.querySelector('[data-slot="account-menu"]')?.textContent).toContain(
        "Orbit is on Mainnet. This app uses Testnet",
      ),
    );
    view.unmount();
  });

  test("hides every amount at once, the button's too", async () => {
    const view = render(() => (
      <AccountMenu
        account={{ id: "alice", name: "alice" }}
        balances={[{ id: "kda", label: "KDA", value: "1250.5" }]}
      />
    ));
    await user.click(screen.getByRole("button", { name: "Wallet: alice" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Hide balances" })).toBeDefined(),
    );
    await user.click(screen.getByRole("button", { name: "Hide balances" }));
    await settle();
    expect(document.querySelector('[data-slot="account-menu-hero"]')?.textContent).toContain(
      "••••",
    );
    expect(screen.getByRole("button", { name: "Show balances" })).toBeDefined();
    view.unmount();
  });
});

describe("TransferSummary", () => {
  test("writes the amount large and names who receives it", () => {
    const view = render(() => (
      <TransferSummary amount="1.5" unit="KDA" to={{ name: "bob", address: ALICE }} />
    ));
    expect(view.container.textContent).toContain("1.50");
    expect(view.container.textContent).toContain("bob");
    expect(view.container.textContent).toContain("k:5b4c3a…5c4b");
    view.unmount();
  });
});

interface Scheme {
  dark: boolean;
}

describe("the wallet theme", () => {
  test("comes to an arc theme: the accent as primary and ring, a named corner as a length", () => {
    const selection = walletThemeSelection({
      accentColor: "#10b981",
      accentForeground: "#ffffff",
      radius: "full",
      numericFontFamily: "Georgia",
      tokens: { dark: { background: "#000000" } },
    });
    expect(selection.base).toBe(neutralTheme);
    expect(selection.radius).toBe("1rem");
    expect(selection.tokens?.light).toEqual({
      primary: "#10b981",
      ring: "#10b981",
      "primary-foreground": "#ffffff",
      "font-numeric": "Georgia",
    });
    expect(selection.tokens?.dark?.background).toBe("#000000");
    expect(walletThemeSelection({ radius: "0.3rem" }).radius).toBe("0.3rem");
  });

  test("an island follows the page unless the theme names a scheme", () => {
    const island = walletIsland<Scheme>({
      theme: (props) => (props.dark ? { mode: "dark" } : undefined),
    });
    expect(island.scheme?.({ dark: true })).toBe("dark");
    expect(island.scheme?.({ dark: false })).toBe("host");
    expect(Object.keys(island.parts ?? {})).toEqual(["trigger", "popover"]);
  });
});

describe("on a server", () => {
  test("the connect button and the account button hydrate with nothing rebuilt", async () => {
    const result = await hydrates(`
      import { AccountMenu, ConnectButton } from "<arc>";
      export function Page() {
        return (
          <div>
            <ConnectButton onPress={() => {}} />
            <AccountMenu
              account={{ id: "alice", name: "alice", address: "k:5b4c3a2e1f0d9c8b7a6f5e4d3c2b1a0f" }}
              balances={[{ id: "kda", label: "KDA", value: "1250.5" }]}
            />
          </div>
        );
      }
    `);
    expect(result.container.textContent).toContain("Connect wallet");
    expect(result.container.textContent).toContain("1.25K");
    result.unmount();
  });
});
