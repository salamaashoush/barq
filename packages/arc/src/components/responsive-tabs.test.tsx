import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { DEV, createSignal, type ParentProps } from "@barqjs/core";
import { provideLocale } from "@barqjs/aria/i18n";
import { collectCss } from "@barqjs/css";
import { Link } from "@barqjs/router";
import { ariaViolations, render, screen, user, waitFor, within } from "@barqjs/testing";
import { renderRoute } from "@barqjs/testing/router";

import { hydrates, settle, wears } from "../test-arc.ts";
import { Indicator, indicatorStyles } from "./indicator.tsx";
import { provideArcMessages } from "./messages.ts";
import { ResponsiveTabs, type TabItem, responsiveTabsStyles } from "./responsive-tabs.tsx";

function slot(name: string): HTMLElement {
  return document.querySelector(`[data-slot="${name}"]`) as HTMLElement;
}

function all(name: string): HTMLElement[] {
  return [...document.querySelectorAll(`[data-slot="${name}"]`)] as HTMLElement[];
}

function Rtl(props: ParentProps) {
  provideLocale("ar-EG");
  return <div dir="rtl">{props.children}</div>;
}

const ITEMS: TabItem[] = [
  { id: "overview", label: "Overview" },
  { id: "checks", label: "Checks", count: 12 },
  { id: "runs", label: "Runs" },
  { id: "alerts", label: "Alerts" },
  { id: "settings", label: "Settings" },
];

describe("Indicator", () => {
  test("a count in the locale's digits, capped, and nothing at zero", () => {
    render(() => (
      <>
        <Indicator count={3} />
        <Indicator count={250} />
        <Indicator count={0} />
        <Indicator count={0} showZero />
      </>
    ));
    expect(all("indicator-badge").map((one) => one.textContent)).toEqual(["3", "99+", "0"]);
  });

  test("pinned to something, it carries words a screen reader hears", async () => {
    render(() => (
      <>
        <Indicator count={4} tone="danger">
          <button type="button" aria-label="Notifications" />
        </Indicator>
        <Indicator dot tone="success">
          <span>AB</span>
        </Indicator>
      </>
    ));
    const [count, dot] = all("indicator");
    expect(count?.querySelector('[data-slot="indicator-label"]')?.textContent).toBe("4 new");
    expect(count?.querySelector('[data-slot="indicator-badge"]')?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    expect(dot?.querySelector('[data-slot="indicator-label"]')?.textContent).toBe("New");
    expect(
      wears(
        count?.querySelector('[data-slot="indicator-badge"]'),
        indicatorStyles({ tone: "danger", anchored: true }).badge,
      ),
    ).toBe(true);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("its words and digits follow the locale, and its parts take classes", () => {
    function Arabic(props: ParentProps) {
      provideLocale("ar-EG");
      provideArcMessages(() => ({ newCount: (count) => `${count} جديد` }));
      return <div dir="rtl">{props.children}</div>;
    }
    render(() => (
      <Arabic>
        <Indicator count={5} classes={{ root: "r", badge: "b", label: "l" }}>
          <span>x</span>
        </Indicator>
      </Arabic>
    ));
    expect(slot("indicator-badge").textContent).toBe("٥");
    expect(slot("indicator-label").textContent).toBe("٥ جديد");
    expect(slot("indicator").classList.contains("r")).toBe(true);
    expect(slot("indicator-badge").classList.contains("b")).toBe(true);
    expect(slot("indicator-label").classList.contains("l")).toBe(true);
  });
});

describe("ResponsiveTabs", () => {
  test("with fill it takes its parent's height, the selected panel below the tabs and the kept ones hidden", async () => {
    render(() => (
      <div style={{ height: "300px" }}>
        <ResponsiveTabs aria-label="Panels" items={ITEMS.slice(0, 2)} keepMounted fill>
          {(item) => <p>{item.label} panel</p>}
        </ResponsiveTabs>
      </div>
    ));
    await settle();
    expect(slot("responsive-tabs").hasAttribute("data-fill")).toBe(true);
    const panels = all("responsive-tabs-panel");
    expect(panels).toHaveLength(2);
    expect(panels.filter((panel) => panel.hasAttribute("hidden"))).toHaveLength(1);
    const sheet = collectCss();
    expect(sheet).toMatch(/\[data-fill\] > [^{]*:not\(\[hidden\]\)\{flex:1 1 0\}/);
    expect(sheet).not.toMatch(/\[data-fill\] > [^{]*\.[\w-]+\{display:flex\}/);
  });
  test("actions sit at the row's end, outside the tab list", async () => {
    render(() => (
      <ResponsiveTabs
        aria-label="Panels"
        items={ITEMS.slice(0, 2)}
        actions={<button type="button">Close panel</button>}
        fill
      >
        {(item) => <p>{item.label} panel</p>}
      </ResponsiveTabs>
    ));
    await settle();
    const actions = slot("responsive-tabs-actions");
    expect(slot("responsive-tabs-bar").lastElementChild).toBe(actions);
    expect(within(actions).getByRole("button", { name: "Close panel" })).toBeTruthy();
    expect(screen.getByRole("tablist").contains(actions)).toBe(false);
    expect(await ariaViolations(document.body)).toEqual([]);
  });
  test("without actions there is no actions slot", async () => {
    render(() => <ResponsiveTabs aria-label="Panels" items={ITEMS.slice(0, 2)} />);
    await settle();
    expect(slot("responsive-tabs-actions")).toBeNull();
  });
  test("a tab list with the selected tab's panel, and counts", async () => {
    render(() => (
      <ResponsiveTabs aria-label="Project" items={ITEMS}>
        {(tab) => <p>{tab.label} panel</p>}
      </ResponsiveTabs>
    ));
    const list = screen.getByRole("tablist", { name: "Project" });
    expect(within(list).getAllByRole("tab")).toHaveLength(5);
    expect(screen.getByRole("tab", { name: "Overview" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("tabpanel").textContent).toBe("Overview panel");
    expect(screen.getByRole("tab", { name: "Checks 12" })).toBeDefined();
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("the arrows move in the reading direction and open the tab", async () => {
    const changes: string[] = [];
    render(() => (
      <Rtl>
        <ResponsiveTabs
          aria-label="Project"
          items={ITEMS}
          onSelectionChange={(id) => changes.push(id)}
        >
          {(tab) => <p>{tab.label}</p>}
        </ResponsiveTabs>
      </Rtl>
    ));
    user.tab();
    expect(document.activeElement?.textContent).toBe("Overview");
    await user.keyboard("{ArrowLeft}");
    await settle();
    expect(document.activeElement?.textContent).toContain("Checks");
    expect(changes).toEqual(["checks"]);
  });

  test("a tap selects, and a controlled selection follows the caller", async () => {
    const [selected, setSelected] = createSignal("runs");
    render(() => (
      <ResponsiveTabs
        aria-label="Project"
        items={ITEMS}
        selectedKey={selected()}
        onSelectionChange={setSelected}
      >
        {(tab) => <p>{tab.label}</p>}
      </ResponsiveTabs>
    ));
    expect(screen.getByRole("tabpanel").textContent).toBe("Runs");
    user.tap(screen.getByRole("tab", { name: "Alerts" }));
    await settle();
    expect(selected()).toBe("alerts");
    setSelected("overview");
    await settle();
    expect(screen.getByRole("tabpanel").textContent).toBe("Overview");
  });

  describe("in a narrow row", () => {
    let restore: (() => void) | null = null;
    beforeEach(() => {
      const spy = spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
        this: Element,
      ) {
        const part = this.getAttribute("data-slot");
        const width =
          part === "responsive-tabs-bar" ? 300 : part === "responsive-tabs-more" ? 60 : 80;
        return {
          width,
          height: 32,
          top: 0,
          left: 0,
          bottom: 32,
          right: width,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        };
      });
      restore = () => spy.mockRestore();
    });
    afterEach(() => {
      restore?.();
      restore = null;
    });

    test("the tabs that do not fit go into a More menu, the selected one kept", async () => {
      render(() => (
        <ResponsiveTabs aria-label="Project" items={ITEMS} defaultSelectedKey="settings">
          {(tab) => <p>{tab.label}</p>}
        </ResponsiveTabs>
      ));
      await settle();
      await settle();
      const tabs = screen.getAllByRole("tab").map((one) => one.textContent);
      expect(tabs).toEqual(["Overview", "Checks12", "Settings"]);
      const more = screen.getByRole("button", { name: "More" });
      user.click(more);
      await settle();
      const menu = screen.getByRole("menu", { name: "More" });
      const items = within(menu).getAllByRole("menuitem");
      expect(items.map((one) => one.textContent)).toEqual(["Runs", "Alerts"]);
      user.click(items[0] as HTMLElement);
      await settle();
      await settle();
      expect(screen.getByRole("tabpanel").textContent).toBe("Runs");
      expect(screen.getByRole("tab", { name: "Runs" }).getAttribute("aria-selected")).toBe("true");
    });

    test("with overflow=scroll the row scrolls instead, its buttons hidden from the tab order", async () => {
      render(() => (
        <ResponsiveTabs aria-label="Project" items={ITEMS} overflow="scroll">
          {(tab) => <p>{tab.label}</p>}
        </ResponsiveTabs>
      ));
      await settle();
      expect(screen.getAllByRole("tab")).toHaveLength(5);
      expect(screen.queryByRole("button", { name: "More" })).toBeNull();
      const buttons = all("responsive-tabs-scroll");
      expect(buttons.map((one) => one.getAttribute("data-direction"))).toEqual(["back", "forward"]);
      for (const one of buttons) {
        expect(one.getAttribute("tabindex")).toBe("-1");
        expect(one.getAttribute("aria-hidden")).toBe("true");
      }
    });
  });

  test("a scrolling row measures and follows the selection reading only what its effects track", async () => {
    const capture = DEV.diagnostics.capture();
    const [tab, setTab] = createSignal("overview");
    render(() => (
      <ResponsiveTabs
        aria-label="Project"
        items={ITEMS}
        overflow="scroll"
        selectedKey={tab()}
        onSelectionChange={setTab}
      >
        {(item) => <p>{item.label}</p>}
      </ResponsiveTabs>
    ));
    await settle();
    setTab(ITEMS[2]?.id ?? "overview");
    await settle();
    const strict = capture.stop().filter((event) => event.code === "STRICT_READ_UNTRACKED");
    expect(strict).toEqual([]);
  });

  test("its words come from arc's dictionary, and each part takes a class", () => {
    render(() => (
      <ResponsiveTabs
        aria-label="Project"
        items={[{ id: "a", label: "A", icon: <svg />, count: 1 }]}
        class="mine"
        classes={{
          root: "r",
          bar: "b",
          viewport: "v",
          list: "l",
          tab: "t",
          icon: "i",
          count: "c",
          panel: "p",
        }}
      >
        {() => <p>A</p>}
      </ResponsiveTabs>
    ));
    const pairs = [
      ["responsive-tabs", "r"],
      ["responsive-tabs-bar", "b"],
      ["responsive-tabs-viewport", "v"],
      ["responsive-tabs-list", "l"],
      ["responsive-tabs-tab", "t"],
      ["responsive-tabs-icon", "i"],
      ["responsive-tabs-panel", "p"],
    ] as const;
    for (const [name, cls] of pairs) expect(slot(name).classList.contains(cls)).toBe(true);
    expect(slot("responsive-tabs").classList.contains("mine")).toBe(true);
    expect(slot("indicator").classList.contains("c")).toBe(true);
  });

  test("a server's tab row with its actions given conditionally is hydrated in place", async () => {
    const result = await hydrates(`
      import { ResponsiveTabs } from "<arc>";
      const items = [{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }];
      const shown = true;
      export function Page() {
        return (
          <ResponsiveTabs
            aria-label="Sections"
            items={items}
            actions={shown ? <button type="button">Close panel</button> : undefined}
          >
            {(tab) => <p>{tab.label} body</p>}
          </ResponsiveTabs>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="responsive-tabs-actions"]')).not.toBeNull();
    result.unmount();
  });

  test("hydrates what the server wrote, every tab in the row", async () => {
    const result = await hydrates(`
      import { ResponsiveTabs, Indicator } from "<arc>";
      const items = [{ id: "a", label: "Alpha", count: 2 }, { id: "b", label: "Beta" }];
      export function Page() {
        return (
          <div>
            <Indicator count={3} />
            <ResponsiveTabs aria-label="Sections" items={items}>
              {(tab) => <p>{tab.label} body</p>}
            </ResponsiveTabs>
          </div>
        );
      }
    `);
    expect(result.container.querySelectorAll('[role="tab"]')).toHaveLength(2);
    expect(result.container.querySelector('[role="tabpanel"]')?.textContent).toBe("Alpha body");
    result.unmount();
  });
});

describe("ResponsiveTabs in the address", () => {
  test("a search parameter holds the tab, the first tab leaves it out, and a link opens one", async () => {
    function Person() {
      return (
        <>
          <Link to="/people/7" search={{ tab: "billing" }}>
            Billing
          </Link>
          <ResponsiveTabs
            aria-label="Person"
            param="tab"
            items={[
              { id: "overview", label: "Overview" },
              { id: "classes", label: "Classes" },
              { id: "billing", label: "Billing" },
            ]}
          >
            {(tab) => <p>{tab.label} panel</p>}
          </ResponsiveTabs>
        </>
      );
    }
    const view = await renderRoute({
      routeTree: [{ path: "/people/$id", component: Person }] as never,
      path: "/people/7?tab=classes",
    });
    await settle();
    expect(screen.getByRole("tabpanel").textContent).toBe("Classes panel");
    await user.click(screen.getByRole("tab", { name: "Overview" }));
    await settle();
    await waitFor(() => expect(view.state.search().has("tab")).toBe(false));
    expect(screen.getByRole("tabpanel").textContent).toBe("Overview panel");
    await user.click(screen.getByRole("link", { name: "Billing" }));
    await settle();
    await waitFor(() => expect(screen.getByRole("tabpanel").textContent).toBe("Billing panel"));
    expect(screen.getByRole("tab", { name: "Billing" }).getAttribute("aria-selected")).toBe("true");
    view.unmount();
  });

  test("a parameter naming no tab falls back to the first", async () => {
    function Page() {
      return (
        <ResponsiveTabs aria-label="Person" param="tab" items={ITEMS}>
          {(tab) => <p>{tab.label}</p>}
        </ResponsiveTabs>
      );
    }
    const view = await renderRoute({
      routeTree: [{ path: "/", component: Page }] as never,
      path: "/?tab=nope",
    });
    await settle();
    expect(screen.getByRole("tabpanel").textContent).toBe("Overview");
    view.unmount();
  });

  test("tabs that are routes: the page's path picks the tab, and each tab's search comes back", async () => {
    function Check() {
      return (
        <ResponsiveTabs
          aria-label="Check"
          shared={["window"]}
          items={[
            { id: "runs", label: "Runs", href: "/checks/1" },
            { id: "alerts", label: "Alerts", href: "/checks/1/alerts" },
            { id: "values", label: "Values", href: "/checks/1/values", hidden: true },
          ]}
        />
      );
    }
    const view = await renderRoute({
      routeTree: [
        { path: "/checks/1", component: Check },
        { path: "/checks/1/alerts", component: Check },
      ] as never,
      path: "/checks/1?status=failed&window=7d",
    });
    await settle();
    expect(screen.queryByRole("tab", { name: "Values" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Runs" }).getAttribute("aria-selected")).toBe("true");
    const alerts = screen.getByRole("tab", { name: "Alerts" });
    expect(alerts.getAttribute("href")).toBe("/checks/1/alerts?window=7d");

    await view.state.navigate("/checks/1/alerts?window=7d&q=muted");
    await settle();
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Alerts" }).getAttribute("aria-selected")).toBe(
        "true",
      ),
    );
    expect(screen.getByRole("tab", { name: "Runs" }).getAttribute("href")).toBe(
      "/checks/1?status=failed&window=7d",
    );
    view.unmount();
  });

  test("keepMounted keeps a panel's state while another tab shows", async () => {
    render(() => (
      <ResponsiveTabs aria-label="Sections" items={ITEMS.slice(0, 2)} keepMounted>
        {(tab) => <input aria-label={`${tab.label} note`} />}
      </ResponsiveTabs>
    ));
    await settle();
    await user.type(screen.getByRole("textbox", { name: "Overview note" }), "kept");
    await user.click(screen.getByRole("tab", { name: /Checks/ }));
    await settle();
    await user.click(screen.getByRole("tab", { name: "Overview" }));
    await settle();
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Overview note" }).value).toBe(
      "kept",
    );
  });
});

describe("ResponsiveTabs as an editor's tabs", () => {
  test("flat boxes on a sunken strip, the open one on the page with an accent along its top", async () => {
    render(() => (
      <ResponsiveTabs
        aria-label="Open files"
        variant="editor"
        items={[
          { id: "main.toy", label: "main.toy" },
          { id: "util.toy", label: "util.toy", dirty: true },
        ]}
        selectedKey="main.toy"
        onClose={() => {}}
      >
        {(tab) => <p>{tab.label}</p>}
      </ResponsiveTabs>
    ));
    await settle();
    const look = responsiveTabsStyles({ variant: "editor" });
    expect(slot("responsive-tabs").getAttribute("data-variant")).toBe("editor");
    expect(wears(slot("responsive-tabs-bar"), look.bar)).toBe(true);
    expect(wears(screen.getByRole("tab", { name: "main.toy" }), look.tab)).toBe(true);
    expect(screen.getByRole("tablist").getAttribute("data-variant")).toBe("line");
    const css = collectCss();
    expect(css).toContain("box-shadow:inset 0 2px 0 var(--primary)");
    expect(css).toContain("visibility:hidden");
    expect(wears(all("responsive-tabs-close")[0], look.close)).toBe(true);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a preview tab is in italics, says so, and is kept by a double press", async () => {
    const kept: string[] = [];
    render(() => (
      <ResponsiveTabs
        aria-label="Open files"
        variant="editor"
        items={[
          { id: "main.toy", label: "main.toy" },
          { id: "util.toy", label: "util.toy", preview: true },
        ]}
        selectedKey="util.toy"
        onClose={() => {}}
        onKeep={(id) => kept.push(id)}
      >
        {(tab) => <p>{tab.label}</p>}
      </ResponsiveTabs>
    ));
    await settle();
    const preview = screen.getByRole("tab", { name: "util.toy, Preview" });
    expect(preview.hasAttribute("data-preview")).toBe(true);
    expect(collectCss()).toContain("font-style:italic");
    await user.dblClick(screen.getByRole("tab", { name: "main.toy" }));
    expect(kept).toEqual([]);
    await user.dblClick(preview);
    expect(kept).toEqual(["util.toy"]);
  });

  test("a kept panel keeps its state when its tab's name or marks change", async () => {
    const [items, setItems] = createSignal<TabItem[]>([
      { id: "main.toy", label: "main.toy", preview: true },
      { id: "util.toy", label: "util.toy" },
    ]);
    let built = 0;
    render(() => (
      <ResponsiveTabs
        aria-label="Open files"
        variant="editor"
        keepMounted
        items={items()}
        selectedKey="main.toy"
        onClose={() => {}}
      >
        {(tab) => {
          built++;
          const id = tab.id;
          return <textarea aria-label={`Text of ${id}`} />;
        }}
      </ResponsiveTabs>
    ));
    await settle();
    const before = built;
    const text = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Text of main.toy" });
    text.value = "typed";
    setItems([
      { id: "main.toy", label: "main.toy", dirty: true },
      { id: "util.toy", label: "util.toy (2)" },
    ]);
    await settle();
    expect(built).toBe(before);
    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Text of main.toy" })).toBe(
      text,
    );
    expect(text.value).toBe("typed");
    expect(screen.getByRole("tab", { name: /util\.toy \(2\)/ })).toBeDefined();
    expect(screen.getByRole("tab", { name: /main\.toy/ }).hasAttribute("data-preview")).toBe(false);
  });

  test("the line variant draws none of it", async () => {
    render(() => (
      <ResponsiveTabs aria-label="Panel" items={ITEMS}>
        {(tab) => <p>{tab.label}</p>}
      </ResponsiveTabs>
    ));
    await settle();
    expect(slot("responsive-tabs").getAttribute("data-variant")).toBe("line");
    expect(
      wears(
        screen.getByRole("tab", { name: "Overview" }),
        responsiveTabsStyles({ variant: "editor" }).tab,
      ),
    ).toBe(false);
  });
});
