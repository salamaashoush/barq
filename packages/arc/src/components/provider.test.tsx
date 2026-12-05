import { afterEach, describe, expect, test } from "bun:test";
import { createSignal, flush } from "@barqjs/core";
import { collectCss } from "@barqjs/css";
import { useDirection } from "@barqjs/aria/i18n";
import { router } from "@barqjs/aria/interactions";
import { useColorScheme } from "@barqjs/primitives/color-scheme";
import { render, screen, tick, user, waitFor } from "@barqjs/testing";
import { renderRoute } from "@barqjs/testing/router";
import { Outlet } from "@barqjs/router";
import { Dialog, DialogContent, DialogTitle } from "@barqjs/ui/dialog";
import { toast } from "@barqjs/ui/sonner";
import { neutralTheme } from "@barqjs/ui/theme";

import { render as mount } from "@barqjs/web";

import { CommandMenu, openCommandMenu } from "./command-menu.tsx";
import { confirm } from "./confirm.tsx";
import { quickPick } from "./context-picker.tsx";
import { type ModalOwnProps, defineModal, openModal } from "./modals.tsx";
import { ArcProvider } from "./provider.tsx";
import { settle } from "../test-arc.ts";

describe("ArcProvider", () => {
  test("installs the theme and provides the scheme and the locale's direction", () => {
    let direction = "";
    let scheme: ReturnType<typeof useColorScheme> | undefined;
    function Probe() {
      direction = useDirection()();
      scheme = useColorScheme();
      return <span>probe</span>;
    }
    render(() => (
      <ArcProvider
        theme={{ base: neutralTheme, tokens: { light: { brand: "oklch(0.6 0.1 40)" } } }}
        locale="ar-EG"
      >
        <Probe />
      </ArcProvider>
    ));
    expect(collectCss()).toContain("--brand: oklch(0.6 0.1 40);");
    expect(collectCss()).toContain("--success-subtle:");
    expect(direction).toBe("rtl");
    expect(scheme?.choice()).toBe("system");
  });

  test("installs the theme again when its props change", () => {
    const [brand, setBrand] = createSignal("oklch(0.6 0.1 40)");
    const [density, setDensity] = createSignal<"compact" | "spacious">("compact");
    render(() => (
      <ArcProvider
        theme={{ base: neutralTheme, tokens: { light: { brand: brand() } } }}
        density={density()}
        contrast="high"
        colorScheme={false}
        toaster={false}
      >
        <span>app</span>
      </ArcProvider>
    ));
    expect(collectCss()).toContain("--brand: oklch(0.6 0.1 40);");
    setBrand("oklch(0.5 0.2 250)");
    setDensity("spacious");
    flush();
    const css = collectCss();
    expect(css).toContain("--brand: oklch(0.5 0.2 250);");
    expect(css).not.toContain("--brand: oklch(0.6 0.1 40);");
    expect(css).toMatch(/:root \{[^}]*--spacing: 0\.285rem;/);
  });

  test("hands aria's links the app's router, so an href does not reload the page", async () => {
    let links: ReturnType<typeof router> | undefined;
    function Probe() {
      links = router();
      return <p>probe</p>;
    }
    const tree = [
      {
        path: "/",
        component: () => (
          <ArcProvider colorScheme={false} toaster={false}>
            <Outlet />
          </ArcProvider>
        ),
        children: [
          { path: "", component: Probe },
          { path: "billing", component: () => <h1>Billing</h1> },
        ],
      },
    ];
    const view = await renderRoute({ routeTree: tree, path: "/" });
    expect(links?.isNative).toBe(false);
    links?.open(document.createElement("a"), {}, "/billing");
    await waitFor(() => expect(view.state.location().pathname).toBe("/billing"));
    expect(screen.getByRole("heading", { name: "Billing" })).toBeDefined();
    view.unmount();
  });

  test("mounts the toast stack with the first toast, as it was set", async () => {
    render(() => (
      <ArcProvider colorScheme={false} toaster={{ position: "top-center" }}>
        <span>app</span>
      </ArcProvider>
    ));
    toast("Saved");
    await waitFor(() => {
      expect(document.querySelector('[data-slot="toast"]')?.textContent).toBe("Saved");
    });
    const list = document.querySelector('[data-slot="toaster-list"]');
    expect(list?.getAttribute("data-y-position")).toBe("top");
    expect(list?.getAttribute("data-x-position")).toBe("center");
    toast.clear();
  });

  test("mounts no toast stack when it was turned off", async () => {
    render(() => (
      <ArcProvider colorScheme={false} toaster={false}>
        <span>app</span>
      </ArcProvider>
    ));
    toast("Saved");
    flush();
    await tick();
    flush();
    expect(document.querySelector('[data-slot="toaster"]')).toBeNull();
    toast.clear();
  });

  test("mounts the host openModal() draws in", async () => {
    function Pick(props: ModalOwnProps<string>) {
      return (
        <Dialog isOpen={props.modal.isOpen()} onOpenChange={props.modal.onOpenChange}>
          <DialogContent>
            <DialogTitle>Pick one</DialogTitle>
          </DialogContent>
        </Dialog>
      );
    }
    const pick = defineModal("provider-pick", async () => Pick);
    render(() => (
      <ArcProvider colorScheme={false} toaster={false}>
        <span>app</span>
      </ArcProvider>
    ));
    const answer = openModal(pick, {});
    expect(await screen.findByRole("dialog", { name: "Pick one" })).toBeDefined();
    await user.keyboard("{Escape}");
    expect(await answer).toBeUndefined();
  });

  test("renders the host confirm() draws in", async () => {
    render(() => (
      <ArcProvider toaster={false}>
        <span>app</span>
      </ArcProvider>
    ));
    const answer = confirm({ title: "Sure?" });
    flush();
    await tick();
    flush();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await answer).toBe(true);
  });
});

describe("a page with a second provider in a shadow root", () => {
  // A widget that brings its own ArcProvider into a shadow root, as an
  // embeddable wallet button does.
  function widget(): () => void {
    const host = document.createElement("div");
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    const into = document.createElement("div");
    root.append(into);
    const dispose = mount(
      () => (
        <ArcProvider colorScheme={false} toaster={false}>
          <span>widget</span>
        </ArcProvider>
      ),
      into,
    );
    return () => {
      dispose();
      host.remove();
    };
  }

  function page(): HTMLElement {
    render(() => (
      <ArcProvider colorScheme={false} toaster={false}>
        <button type="button">Ask</button>
      </ArcProvider>
    ));
    const ask = screen.getByRole("button", { name: "Ask" });
    ask.focus();
    return ask;
  }

  function frame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  function locked(dialog: Element): boolean {
    return document.body.inert || dialog.closest("[inert]") !== null;
  }

  test("quickPick asks once, keeps the page live, and Escape closes it and returns focus", async () => {
    const ask = page();
    const remove = widget();
    const answer = quickPick({
      title: "Choose network",
      groups: [{ id: "all", label: "Networks", options: [{ id: "dev", label: "development" }] }],
    });
    // The dialog's module arrives on the first question, so wait for it.
    const dialogs = await screen.findAllByRole("dialog", { name: "Choose network" });
    expect(dialogs).toHaveLength(1);
    expect(locked(dialogs[0] as Element)).toBe(false);
    await user.keyboard("{Escape}");
    expect(await answer).toBeUndefined();
    await settle();
    await frame();
    await frame();
    expect(document.activeElement).toBe(ask);
    expect(document.body.inert).toBe(false);
    remove();
  });

  test("confirm asks once, keeps the page live, and Escape closes it and returns focus", async () => {
    const ask = page();
    const remove = widget();
    const answer = confirm({ title: "Discard the changes?" });
    flush();
    await tick();
    flush();
    const dialogs = screen.getAllByRole("alertdialog", { name: "Discard the changes?" });
    expect(dialogs).toHaveLength(1);
    expect(locked(dialogs[0] as Element)).toBe(false);
    await user.keyboard("{Escape}");
    expect(await answer).toBe(false);
    await settle();
    await frame();
    await frame();
    expect(document.activeElement).toBe(ask);
    expect(document.body.inert).toBe(false);
    remove();
  });

  test("openModal opens once and keeps the page live", async () => {
    function Pick(props: ModalOwnProps<string>) {
      return (
        <Dialog isOpen={props.modal.isOpen()} onOpenChange={props.modal.onOpenChange}>
          <DialogContent>
            <DialogTitle>Pick a colour</DialogTitle>
          </DialogContent>
        </Dialog>
      );
    }
    const ask = page();
    const remove = widget();
    const answer = openModal(
      defineModal("shadow-pick", async () => Pick),
      {},
    );
    const dialog = await screen.findByRole("dialog", { name: "Pick a colour" });
    expect(screen.getAllByRole("dialog", { name: "Pick a colour" })).toHaveLength(1);
    expect(locked(dialog)).toBe(false);
    await user.keyboard("{Escape}");
    expect(await answer).toBeUndefined();
    await settle();
    await frame();
    await frame();
    expect(document.activeElement).toBe(ask);
    remove();
  });
});

describe("a question asked from the palette", () => {
  function frame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  function later(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  const realComputedStyle = globalThis.getComputedStyle;
  afterEach(() => {
    globalThis.getComputedStyle = realComputedStyle;
  });

  // An exit animation keeps the palette's scope alive until after the question
  // has taken focus; without one the palette is gone before the question opens.
  // Each order lost focus to <body> in its own way.
  function exits(animated: boolean): void {
    if (!animated) return;
    globalThis.getComputedStyle = (element: Element, pseudo?: string | null): CSSStyleDeclaration =>
      new Proxy(realComputedStyle(element, pseudo ?? undefined), {
        get(target, key: string | symbol): unknown {
          if (key === "animationDuration") {
            return element.hasAttribute("data-closed") ? "50ms" : "0s";
          }
          const value = Reflect.get(target, key) as unknown;
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
  }

  async function ask(animated: boolean, onSelect: () => void): Promise<HTMLElement> {
    exits(animated);
    render(() => (
      <ArcProvider colorScheme={false} toaster={false}>
        <button type="button">Editor</button>
        <CommandMenu
          registered={false}
          groups={[{ heading: "File", actions: [{ label: "Revert", onSelect }] }]}
        />
      </ArcProvider>
    ));
    const editor = screen.getByRole("button", { name: "Editor" });
    editor.focus();
    openCommandMenu();
    await settle();
    await user.type(await screen.findByRole("combobox"), "Revert");
    await user.keyboard("{Enter}");
    await settle();
    await later(100);
    await settle();
    return editor;
  }

  async function dismiss(): Promise<void> {
    await user.keyboard("{Escape}");
    await settle();
    await later(100);
    await settle();
    await frame();
    await frame();
  }

  for (const animated of [true, false]) {
    const how = animated ? "with an exit animation" : "without an exit animation";

    test(`confirm returns focus to what opened the palette, ${how}`, async () => {
      let answer: Promise<boolean> | undefined;
      const editor = await ask(animated, () => {
        answer = confirm({ title: "Revert the file?" });
      });
      expect(await screen.findByRole("alertdialog", { name: "Revert the file?" })).toBeDefined();
      await dismiss();
      expect(await answer).toBe(false);
      expect(document.activeElement).toBe(editor);
    });

    test(`quickPick returns focus to what opened the palette, ${how}`, async () => {
      let answer: Promise<string | undefined> | undefined;
      const editor = await ask(animated, () => {
        answer = quickPick({
          title: "Choose network",
          groups: [
            { id: "all", label: "Networks", options: [{ id: "dev", label: "development" }] },
          ],
        });
      });
      expect(await screen.findByRole("dialog", { name: "Choose network" })).toBeDefined();
      await dismiss();
      expect(await answer).toBeUndefined();
      expect(document.activeElement).toBe(editor);
    });
  }
});
