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
import { ResponsiveOverlay } from "./responsive-overlay.tsx";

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

  test("registers its stylesheet's @property rules with the document, once each", async () => {
    const styles = '@property --probe-style{syntax:"*";inherits:false;initial-value:solid}';
    const first = mountIsland(undefined, {}, () => <p>one</p>, { styles });
    const second = mountIsland(undefined, {}, () => <p>two</p>, { styles });
    await settle();
    const rules = [...document.head.querySelectorAll('style[data-arc-island="properties"]')]
      .map((sheet) => sheet.textContent ?? "")
      .join("\n");
    expect(rules.split("@property --probe-style").length - 1).toBe(1);
    expect(rules).toContain("initial-value:solid");
    first();
    second();
  });

  test("names its parts for ::part(), and exports them from inside another shadow root", async () => {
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
          <ResponsiveOverlay open heading="Connect" footer={<span>Terms</span>}>
            <p>Wallets</p>
          </ResponsiveOverlay>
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
