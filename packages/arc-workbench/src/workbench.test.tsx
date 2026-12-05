import { afterEach, describe, expect, test } from "bun:test";
import { type ParentProps, createSignal } from "@barqjs/core";
import { Files } from "@barqjs/lucide/icons/files";
import { Search } from "@barqjs/lucide/icons/search";
import { openCommandMenu } from "@barqjs/arc";
import { collectCss } from "@barqjs/css";
import { provideLocale } from "@barqjs/aria/i18n";
import { ariaViolations, render, screen, user, within } from "@barqjs/testing";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";

import { edge } from "@barqjs/arc/style";
import { hydrates, settle, wears } from "./test-arc.ts";
import { consoleLogStyles, ConsoleLogView } from "./console-log.tsx";
import { emptyStateVariants } from "@barqjs/arc";
import { StatusBar } from "./status-bar.tsx";
import {
  ActivityBar,
  Workbench,
  type WorkbenchHandle,
  type WorkbenchPanel,
  type WorkbenchProps,
  type WorkbenchView,
  activityBarStyles,
  workbenchStyles,
} from "./workbench.tsx";

function slot(name: string): HTMLElement | null {
  return document.querySelector(`[data-slot="${name}"]`);
}

function Arabic(props: ParentProps) {
  provideLocale("ar-EG");
  return <div dir="rtl">{props.children}</div>;
}

describe("Workbench", () => {
  test("a header, the page's main and a footer, filling the screen", async () => {
    render(() => (
      <Workbench bar={<h1>Playground</h1>} status={<StatusBar language="Toy" />}>
        <p>Editor</p>
      </Workbench>
    ));
    expect(screen.getByRole("banner").textContent).toBe("Playground");
    expect(screen.getByRole("main").textContent).toBe("Editor");
    expect(screen.getByRole("contentinfo").textContent).toContain("Toy");
    expect(slot("workbench")?.getAttribute("data-fill")).toBe("viewport");
    expect(wears(slot("workbench"), workbenchStyles({ fill: "viewport" }).root)).toBe(true);
    const css = collectCss();
    expect(css).toContain("height:100dvh");
    expect(css).toContain("grid-template-rows:auto minmax(0, 1fr) auto");
    expect(css).toContain("min-height:0px");
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("embedded, it fills its parent and is not the page's main", async () => {
    render(() => (
      <main>
        <div style={{ height: "30rem" }}>
          <Workbench fill="parent" aria-label="Playground">
            <p>Editor</p>
          </Workbench>
        </div>
      </main>
    ));
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Playground" }).textContent).toBe("Editor");
    expect(wears(slot("workbench"), workbenchStyles({ fill: "parent" }).root)).toBe(true);
    expect(collectCss()).toContain("height:100%");
    expect(slot("workbench-bar")).toBeNull();
    expect(slot("workbench-status")).toBeNull();
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("landmark can be asked for, or turned off, whatever it fills", () => {
    render(() => (
      <Workbench fill="parent" landmark>
        <p>Editor</p>
      </Workbench>
    ));
    expect(slot("workbench-main")?.tagName).toBe("MAIN");
  });

  test("right to left, and a class per part", () => {
    render(() => (
      <Arabic>
        <Workbench
          bar={<span>شريط</span>}
          class="mine"
          classes={{ bar: "b", main: "m", status: "s" }}
          status={<span>حالة</span>}
          landmark={false}
        >
          <p>محرر</p>
        </Workbench>
      </Arabic>
    ));
    expect(slot("workbench")?.classList.contains("mine")).toBe(true);
    expect(slot("workbench-bar")?.classList.contains("b")).toBe(true);
    expect(slot("workbench-main")?.tagName).toBe("DIV");
    expect(slot("workbench-main")?.classList.contains("m")).toBe(true);
    expect(slot("workbench-status")?.classList.contains("s")).toBe(true);
  });
});

describe("a console log in a workbench's panel", () => {
  test("height 100% sizes the whole log from its panel, the lines taking what the toolbar leaves", async () => {
    render(() => (
      <div style={{ height: "30rem" }}>
        <Workbench fill="parent">
          <ResizablePanelGroup orientation="vertical">
            <ResizablePanel id="top" defaultSize={50}>
              <p>Editor</p>
            </ResizablePanel>
            <ResizableHandle />
            <ResizablePanel id="log" defaultSize={50}>
              <ConsoleLogView entries={[{ text: "ready" }]} height="100%" aria-label="Output" />
            </ResizablePanel>
          </ResizablePanelGroup>
        </Workbench>
      </div>
    ));
    await settle();
    const sized = consoleLogStyles({ sized: true });
    const log = slot("console-log") as HTMLElement;
    expect(log.style.getPropertyValue("--log-height")).toBe("100%");
    expect(wears(log, sized.root)).toBe(true);
    expect(wears(slot("console-log-viewport"), sized.viewport)).toBe(true);
    expect(wears(slot("console-log-viewport"), consoleLogStyles({ sized: false }).viewport)).toBe(
      false,
    );
    expect(wears(slot("console-log-viewport")?.parentElement, sized.frame)).toBe(true);
    expect(wears(slot("workbench-main"), workbenchStyles().main)).toBe(true);
    const css = collectCss();
    expect(css).toContain("height:var(--log-height)");
    expect(css).toContain("flex-basis:0px");
  });

  test("with no height the lines keep their 24rem, and an empty log is a quiet empty state", async () => {
    render(() => <ConsoleLogView entries={[]} aria-label="Output" />);
    await settle();
    expect(wears(slot("console-log"), consoleLogStyles({ sized: true }).root)).toBe(false);
    const empty = slot("empty-state");
    expect(empty?.getAttribute("data-variant")).toBe("plain");
    expect(wears(empty, emptyStateVariants({ variant: "plain" }).root)).toBe(true);
    expect(wears(empty, edge.none)).toBe(true);
    expect(collectCss()).toContain("height:24rem");
  });
});

describe("a workbench hydrates", () => {
  test("what the server wrote", async () => {
    const result = await hydrates(`
      import { StatusBar, Workbench } from "<arc>";
      export function Page() {
        return (
          <Workbench bar={<strong>Playground</strong>} status={<StatusBar language="Toy" cursor={{ line: 1, column: 1 }} />}>
            <pre>print 1</pre>
          </Workbench>
        );
      }
    `);
    expect(result.container.querySelector("main")?.textContent).toBe("print 1");
    result.unmount();
  });

  test("with its views, panels and title bar", async () => {
    const result = await hydrates(`
      import { DocumentArea, Workbench, openDocuments, virtualFs } from "<arc>";
      export function Page() {
        const fs = virtualFs({ "main.toy": "print 1" });
        const docs = openDocuments({ fs, initial: ["main.toy"] });
        return (
          <Workbench
            brand={{ title: "Toy" }}
            project={{ label: "Counter", onPress: () => {} }}
            views={[{ id: "files", label: "Explorer", icon: <b>F</b>, content: () => <p>Files</p> }]}
            panels={[{ id: "output", label: "Output", content: () => <p>Output lines</p> }]}
          >
            <DocumentArea
              aria-label="Open files"
              documents={docs}
              editors={[{ id: "file", matches: () => true, render: (doc) => <code>{fs.read(doc.id)}</code> }]}
            />
          </Workbench>
        );
      }
    `);
    expect(result.container.querySelector("h1")?.textContent).toBe("Toy");
    expect(result.container.querySelector("code")?.textContent).toBe("print 1");
    expect(result.container.textContent).toContain("Output lines");
    result.unmount();
  });

  test("an activity bar's end, given only sometimes", async () => {
    const result = await hydrates(`
      import { Workbench } from "<arc>";
      export function Page() {
        return (
          <Workbench
            views={[{ id: "files", label: "Explorer", icon: <b>F</b>, content: () => <p>Files</p> }]}
            activityEnd={true ? <button type="button">Settings</button> : undefined}
          >
            <pre>print 1</pre>
          </Workbench>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="activity-bar-end"]')?.textContent).toBe(
      "Settings",
    );
    result.unmount();
  });

  test("a title bar's mark and ends and a status, given only sometimes", async () => {
    const result = await hydrates(`
      import { Workbench } from "<arc>";
      export function Page() {
        return (
          <Workbench
            brand={{ mark: true ? <b>T</b> : undefined, title: "Toy" }}
            barStart={true ? <button type="button">Target</button> : undefined}
            barEnd={true ? <button type="button">Run</button> : undefined}
            status={true ? <span>Ready</span> : undefined}
          >
            <pre>print 1</pre>
          </Workbench>
        );
      }
    `);
    const container = result.container;
    expect(container.querySelector('[data-slot="workbench-brand-mark"]')?.textContent).toBe("T");
    expect(container.querySelector('[data-slot="workbench-bar-start-items"]')?.textContent).toBe(
      "Target",
    );
    expect(container.querySelector('[data-slot="workbench-bar-end-items"]')?.textContent).toBe(
      "Run",
    );
    expect(container.querySelector('[data-slot="workbench-status"]')?.textContent).toBe("Ready");
    result.unmount();
  });
});

const VIEWS: WorkbenchView[] = [
  {
    id: "files",
    label: "Explorer",
    icon: <Files />,
    keys: "mod+shift+e",
    content: () => <p>Files</p>,
  },
  {
    id: "search",
    label: "Search",
    icon: <Search />,
    badge: 3,
    content: () => <input aria-label="Find" />,
  },
];

const PANELS: WorkbenchPanel[] = [
  {
    id: "output",
    label: "Output",
    keys: "g o",
    actions: () => <button type="button">Clear output</button>,
    content: () => <p>Output lines</p>,
  },
  { id: "problems", label: "Problems", count: 2, content: () => <p>No problems</p> },
];

function sideBar(): HTMLElement {
  return slot("workbench-side-bar") as HTMLElement;
}

function shownView(): string | null | undefined {
  return [...document.querySelectorAll('[data-slot="workbench-view"]')]
    .find((one) => !one.hasAttribute("hidden"))
    ?.getAttribute("aria-label");
}

function activity(name: string): HTMLElement {
  return within(screen.getByRole("toolbar", { name: "Views" })).getByRole("button", {
    name: name,
  });
}

interface Held {
  handle: () => WorkbenchHandle;
}

interface BootRecord extends Record<string, unknown> {
  views: number;
  colours: Record<string, Record<string, string>>;
}

function parts(props: Partial<WorkbenchProps> = {}): Held {
  let held: WorkbenchHandle | undefined;
  render(() => (
    <div style={{ height: "40rem" }}>
      <Workbench
        fill="parent"
        aria-label="Playground"
        views={VIEWS}
        panels={PANELS}
        handle={(given) => {
          held = given;
        }}
        {...props}
      >
        <textarea aria-label="Editor" />
      </Workbench>
    </div>
  ));
  return {
    handle: () => {
      if (held === undefined) throw new Error("no handle");
      return held;
    },
  };
}

describe("Workbench parts", () => {
  afterEach(() => localStorage.clear());

  test("the title bar's and the panel's own controls are the bars' 24px size", async () => {
    parts({
      brand: { title: "Calc" },
      project: { label: "Rates", onPress: () => {} },
      palette: true,
    });
    await settle();
    const controls = [
      ...document.querySelectorAll(
        "[data-slot=workbench-bar] button, [data-slot=workbench-panel] [data-slot=responsive-tabs-bar] button[data-size]",
      ),
    ].filter((one) => one.getAttribute("role") !== "tab");
    expect(controls.length).toBeGreaterThan(2);
    for (const one of controls) {
      expect([one.getAttribute("data-slot"), one.getAttribute("data-size")]).toEqual([
        one.getAttribute("data-slot"),
        one.getAttribute("data-size")?.startsWith("icon") === true ? "icon-xs" : "xs",
      ]);
    }
  });

  test("an activity bar of views, the first shown in the side bar and the rest not mounted yet", async () => {
    parts();
    await settle();
    expect(activity("Explorer").getAttribute("aria-pressed")).toBe("true");
    expect(activity("Search").getAttribute("aria-pressed")).toBe("false");
    expect(shownView()).toBe("Explorer");
    expect(screen.getByText("Files")).toBeDefined();
    expect(screen.queryByRole("textbox", { name: "Find" })).toBeNull();
    expect(screen.getByRole("complementary", { name: "Side bar" })).toBeDefined();
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("pressing a view shows it and keeps the one before; pressing it again folds the side bar", async () => {
    parts();
    await settle();
    user.click(activity("Search"));
    await settle();
    expect(shownView()).toBe("Search");
    expect(screen.getByRole("textbox", { name: "Find" })).toBeDefined();
    expect(document.querySelector('[data-view="files"]')?.textContent).toBe("Files");
    user.click(activity("Search"));
    await settle();
    expect(activity("Search").getAttribute("aria-pressed")).toBe("false");
    expect(sideBar().hasAttribute("inert")).toBe(true);
    user.click(activity("Explorer"));
    await settle();
    expect(sideBar().hasAttribute("inert")).toBe(false);
    expect(shownView()).toBe("Explorer");
  });

  test("a view's badge is counted on its button, and its keys are in its tooltip's words", async () => {
    parts();
    await settle();
    const bar = screen.getByRole("toolbar", { name: "Views" });
    expect(bar.textContent).toContain("3");
    expect(wears(activity("Explorer"), activityBarStyles().item)).toBe(true);
  });

  test("the activity bar's end sits under the views, in the same Tab stop", async () => {
    let pressed = 0;
    parts({
      activityEnd: (
        <button type="button" onClick={() => (pressed += 1)}>
          Settings
        </button>
      ),
    });
    await settle();
    const end = slot("activity-bar-end") as HTMLElement;
    expect(wears(end, activityBarStyles().end)).toBe(true);
    expect(end.parentElement).toBe(screen.getByRole("toolbar", { name: "Views" }));
    expect(end.previousElementSibling?.contains(activity("Search"))).toBe(true);
    activity("Search").focus();
    user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(activity("Settings"));
    user.click(activity("Settings"));
    expect(pressed).toBe(1);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("no end, no end group", async () => {
    parts();
    await settle();
    expect(slot("activity-bar-end")).toBeNull();
  });

  test("a panel's content is built once, though the panels are listed again with new counts", async () => {
    const [count, setCount] = createSignal(0);
    let built = 0;
    function Console() {
      built += 1;
      return <input aria-label="Code" />;
    }
    render(() => (
      <Workbench
        panels={[
          { id: "console", label: "Console", content: () => <Console /> },
          { id: "problems", label: "Problems", count: count(), content: () => <p>None</p> },
        ]}
      >
        <p>Editor</p>
      </Workbench>
    ));
    await settle();
    const field = screen.getByRole<HTMLInputElement>("textbox", { name: "Code" });
    field.value = "(+ 1";
    setCount(3);
    await settle();
    expect(built).toBe(1);
    expect(screen.getByRole<HTMLInputElement>("textbox", { name: "Code" })).toBe(field);
    expect(field.value).toBe("(+ 1");
  });

  test("panels are tabs with their counts, the shown one's actions, then maximise and close", async () => {
    parts();
    await settle();
    const strip = screen.getByRole("tablist", { name: "Panel" });
    expect(within(strip).getByRole("tab", { selected: true }).textContent).toBe("Output");
    expect(strip.textContent).toContain("2");
    const actions = document.querySelector('[data-slot="responsive-tabs-actions"]');
    expect(
      [...(actions?.querySelectorAll("button") ?? [])].map(
        (one) => one.getAttribute("aria-label") ?? one.textContent,
      ),
    ).toEqual(["Clear output", "Maximise panel", "Close panel"]);
    user.click(within(strip).getByRole("tab", { name: /Problems/ }));
    await settle();
    expect(screen.queryByRole("button", { name: "Clear output" })).toBeNull();
  });

  test("close, maximise and restore move the panel, and the handle says where it is", async () => {
    const { handle } = parts();
    await settle();
    expect(handle().panelOpen()).toBe(true);
    user.click(screen.getByRole("button", { name: "Maximise panel" }));
    await settle();
    expect(handle().panelMaximised()).toBe(true);
    expect(screen.getByRole("button", { name: "Restore panel" })).toBeDefined();
    handle().toggleMaximisedPanel();
    await settle();
    expect(handle().panelMaximised()).toBe(false);
    user.click(screen.getByRole("button", { name: "Close panel" }));
    await settle();
    expect(handle().panelOpen()).toBe(false);
    expect(slot("workbench-panel")?.hasAttribute("inert")).toBe(true);
    handle().showPanel("problems");
    await settle();
    expect(handle().panelOpen()).toBe(true);
    expect(screen.getByRole("tab", { selected: true }).textContent).toContain("Problems");
  });

  test("the side bar folds and unfolds from the handle, and showing a view unfolds it", async () => {
    const { handle } = parts();
    await settle();
    handle().toggleSideBar();
    await settle();
    expect(handle().sideBarOpen()).toBe(false);
    handle().showView("search");
    await settle();
    expect(handle().sideBarOpen()).toBe(true);
    expect(shownView()).toBe("Search");
    handle().pressView("search");
    await settle();
    expect(handle().sideBarOpen()).toBe(false);
  });

  test("a shown panel that goes away hands the panel to the first", async () => {
    const [list, setList] = createSignal<WorkbenchPanel[]>(PANELS);
    render(() => (
      <div style={{ height: "40rem" }}>
        <Workbench fill="parent" panels={list()} panel="problems">
          <p>Editor</p>
        </Workbench>
      </div>
    ));
    await settle();
    expect(screen.getByRole("tab", { selected: true }).textContent).toContain("Problems");
    setList(PANELS.slice(0, 1));
    await settle();
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Output");
  });

  test("the aside opens and closes beside the editor without rebuilding it", async () => {
    let built = 0;
    function Editor() {
      built += 1;
      return <textarea aria-label="Editor" />;
    }
    let held: WorkbenchHandle | undefined;
    render(() => (
      <div style={{ height: "40rem" }}>
        <Workbench
          fill="parent"
          panels={PANELS}
          aside={{ label: "Preview", content: () => <p>Preview frame</p> }}
          handle={(given) => {
            held = given;
          }}
        >
          <Editor />
        </Workbench>
      </div>
    ));
    await settle();
    expect(screen.queryByRole("complementary", { name: "Preview" })).toBeNull();
    held?.toggleAside(true);
    await settle();
    expect(held?.asideOpen()).toBe(true);
    expect(screen.getByRole("complementary", { name: "Preview" }).textContent).toBe(
      "Preview frame",
    );
    held?.toggleAside();
    await settle();
    expect(screen.queryByRole("complementary", { name: "Preview" })).toBeNull();
    expect(built).toBe(1);
  });

  test("F6 and Shift+F6 move between the shown parts, back to where focus was in each", async () => {
    const { handle } = parts();
    await settle();
    handle().focusPart(1);
    expect(document.activeElement?.closest('[data-slot="workbench-side-bar"]')).not.toBeNull();
    handle().focusPart(1);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Editor");
    handle().focusPart(1);
    expect(document.activeElement?.closest('[data-slot="workbench-panel"]')).not.toBeNull();
    handle().focusPart(-1);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Editor");
    handle().togglePanel();
    await settle();
    handle().focusPart(1);
    expect(document.activeElement?.closest('[data-slot="workbench-side-bar"]')).not.toBeNull();
  });

  test("the View commands join the palette, with the views' and panels' keys", async () => {
    parts({ palette: { placeholder: "Search the playground" } });
    await settle();
    openCommandMenu();
    await settle();
    const options = screen.getAllByRole("option").map((one) => one.textContent ?? "");
    for (const label of [
      "Show Explorer",
      "Show Search",
      "Show Output",
      "Show Problems",
      "Toggle side bar",
      "Toggle panel",
      "Maximise panel",
      "Focus next part",
      "Focus previous part",
    ]) {
      expect(options.some((one) => one.startsWith(label))).toBe(true);
    }
    expect(options.find((one) => one.startsWith("Show Explorer"))).toContain("Shift");
    expect(screen.getByPlaceholderText("Search the playground")).toBeDefined();
    await user.keyboard("{Escape}");
  });

  test("a pointer on the palette's trigger hands focus back, so closing the palette returns to the editor", async () => {
    parts({ palette: true });
    await settle();
    const editor = screen.getByRole("textbox", { name: "Editor" });
    await user.click(editor);
    expect(document.activeElement).toBe(editor);
    await user.click(slot("workbench-palette") as HTMLElement);
    await settle();
    expect(document.querySelector("[data-slot=command-input]")).not.toBeNull();
    await user.keyboard("{Escape}");
    await settle();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.querySelector("[data-slot=command-input]")).toBeNull();
    expect(document.activeElement).toBe(editor);
  });

  test("showing a view by its command moves focus into it, as an editor's Show Search does", async () => {
    parts({ palette: true });
    await settle();
    const editor = screen.getByRole("textbox", { name: "Editor" });
    editor.focus();
    openCommandMenu();
    await settle();
    await user.click(screen.getByRole("option", { name: /^Show Search/ }));
    await settle();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(shownView()).toBe("Search");
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Find" }));

    openCommandMenu();
    await settle();
    await user.click(screen.getByRole("option", { name: /^Show Explorer/ }));
    await settle();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(shownView()).toBe("Explorer");
    expect(document.activeElement).toBe(sideBar());

    openCommandMenu();
    await settle();
    await user.click(screen.getByRole("option", { name: /^Show Output/ }));
    await settle();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.activeElement?.closest('[data-slot="workbench-panel"]')).not.toBeNull();
  });

  test("with commands off, it registers none", async () => {
    parts({ commands: false, palette: true });
    await settle();
    openCommandMenu();
    await settle();
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    await user.keyboard("{Escape}");
  });

  test("storageKey keeps the shown view and panel for the next visit", async () => {
    parts({ storageKey: "toy" });
    await settle();
    user.click(activity("Search"));
    user.click(screen.getByRole("tab", { name: /Problems/ }));
    await settle();
    expect(localStorage.getItem("arc-workbench:toy:view")).toBe('"search"');
    expect(localStorage.getItem("arc-workbench:toy:panel")).toBe('"problems"');
  });

  test("leaving the page keeps a record of its parts and colours, once it is laid out", async () => {
    parts({ storageKey: "toy" });
    await settle();
    const root = slot("workbench") as HTMLElement;
    window.dispatchEvent(new Event("pagehide"));
    expect(localStorage.getItem("arc-workbench:toy:boot")).toBeNull();
    root.getBoundingClientRect = () => new DOMRect(0, 0, 1024, 640);
    document.documentElement.classList.add("dark");
    window.dispatchEvent(new Event("pagehide"));
    document.documentElement.classList.remove("dark");
    window.dispatchEvent(new Event("pagehide"));
    const record = JSON.parse(
      localStorage.getItem("arc-workbench:toy:boot") ?? "null",
    ) as BootRecord;
    expect(record.views).toBe(VIEWS.length);
    for (const part of ["bar", "activity", "side", "tabs", "panel", "aside", "status"]) {
      expect(typeof record[part]).toBe("number");
    }
    expect(Object.keys(record.colours).toSorted()).toEqual(["dark", "light"]);
    expect(Object.keys(record.colours.light ?? {})).toEqual([
      "background",
      "sunken",
      "border",
      "primary",
    ]);
  });
});

describe("Workbench title bar", () => {
  test("the brand, the project, the palette's trigger in the middle, and the two ends", async () => {
    const pressed: string[] = [];
    render(() => (
      <Workbench
        brand={{ mark: <svg aria-hidden="true" />, title: "Toy" }}
        project={{ label: "Counter", onPress: () => pressed.push("project") }}
        palette
        barStart={<button type="button">Target</button>}
        barEnd={<button type="button">Run</button>}
      >
        <p>Editor</p>
      </Workbench>
    ));
    await settle();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Toy");
    expect(wears(slot("workbench-bar"), workbenchStyles().titleBar)).toBe(true);
    const start = slot("workbench-bar-start");
    expect(start?.textContent).toContain("Counter");
    expect(start?.textContent).toContain("Target");
    expect(slot("workbench-bar-end")?.textContent).toBe("Run");
    expect(slot("workbench-palette")?.parentElement).toBe(slot("workbench-bar"));
    user.click(screen.getByRole("button", { name: /Counter/ }));
    expect(pressed).toEqual(["project"]);
    user.click(screen.getByRole("button", { name: /Search commands/ }));
    await settle();
    expect(screen.getByRole("dialog")).toBeDefined();
    await user.keyboard("{Escape}");
    await settle();
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("embedded, the brand is not the page's heading, and a bar of the app's own wins", async () => {
    render(() => (
      <main>
        <Workbench fill="parent" brand={{ title: "Toy" }} bar={<strong>Own bar</strong>}>
          <p>Editor</p>
        </Workbench>
        <Workbench fill="parent" brand={{ title: "Other" }}>
          <p>Editor</p>
        </Workbench>
      </main>
    ));
    await settle();
    expect(screen.getByText("Own bar")).toBeDefined();
    expect(screen.queryByText("Toy")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Other").tagName).toBe("SPAN");
  });

  test("a bar, its ends or a status given only sometimes draw nothing while absent", async () => {
    const [shown, setShown] = createSignal(false);
    render(() => (
      <main>
        <Workbench
          fill="parent"
          bar={shown() ? <strong>Own bar</strong> : undefined}
          status={shown() ? <span>Ready</span> : undefined}
        >
          <p>Editor</p>
        </Workbench>
        <Workbench
          fill="parent"
          barStart={shown() ? <button type="button">Target</button> : undefined}
          barEnd={shown() ? <button type="button">Run</button> : undefined}
        >
          <p>Editor</p>
        </Workbench>
      </main>
    ));
    await settle();
    expect(document.querySelectorAll('[data-slot="workbench-bar"]')).toHaveLength(0);
    expect(slot("workbench-status")).toBeNull();

    setShown(true);
    await settle();
    const bars = document.querySelectorAll('[data-slot="workbench-bar"]');
    expect(bars).toHaveLength(2);
    expect(bars[0]?.textContent).toBe("Own bar");
    expect(slot("workbench-bar-end")?.textContent).toBe("Run");
    expect(slot("workbench-status")?.textContent).toBe("Ready");
  });
});

describe("ActivityBar", () => {
  test("one Tab stop whose arrows move between the views, the shown one pressed", async () => {
    const pressed: string[] = [];
    render(() => <ActivityBar views={VIEWS} active="search" onPress={(id) => pressed.push(id)} />);
    await settle();
    expect(activity("Search").getAttribute("aria-pressed")).toBe("true");
    user.tab();
    expect(document.activeElement).toBe(activity("Explorer"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(activity("Search"));
    await user.keyboard("{Enter}");
    expect(pressed).toEqual(["search"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });
});

/** A width at each end of the title bar. */
interface Ends {
  start: number;
  end: number;
}

describe("Workbench title bar at narrow widths", () => {
  /**
   * Lays the bar out as a browser would: happy-dom measures nothing. A group
   * stretches to its column, so its own `scrollWidth` is the column's, which
   * the bar must not read back as what it needs.
   */
  function lay(width: number, own: Ends, items: Ends) {
    const header = slot("workbench-bar") as HTMLElement;
    Object.defineProperty(header, "clientWidth", { configurable: true, get: () => width });
    for (const where of ["start", "end"] as const) {
      const shown = slot(`workbench-bar-${where}-items`) as HTMLElement;
      const group = slot(`workbench-bar-${where}`) as HTMLElement;
      function collapsed(): boolean {
        return shown.hasAttribute("data-collapsed");
      }
      Object.defineProperty(shown, "scrollWidth", {
        configurable: true,
        get: () => (collapsed() ? 0 : items[where]),
      });
      Object.defineProperty(group, "scrollWidth", { configurable: true, get: () => width });
      const measured = [...group.children].filter(
        (child) => child !== shown && child.getAttribute("data-slot") !== "workbench-bar-more",
      );
      measured.forEach((part, at) => {
        const share = at === 0 ? own[where] : 0;
        part.getBoundingClientRect = () => new DOMRect(0, 0, share, 28);
      });
    }
    window.dispatchEvent(new Event("resize"));
  }

  test("the palette narrows first, then the end's items and then the start's go behind More", async () => {
    render(() => (
      <Workbench
        brand={{ title: "Toy" }}
        palette
        barStart={<button type="button">Target</button>}
        barEnd={
          <>
            <button type="button">Preview</button>
            <button type="button">Deploy</button>
          </>
        }
      >
        <p>Editor</p>
      </Workbench>
    ));
    await settle();
    const palette = slot("workbench-palette") as HTMLElement;
    const own = { start: 200, end: 0 };
    const items = { start: 100, end: 716 };

    lay(1440, own, items);
    await settle();
    expect(palette.hasAttribute("data-compact")).toBe(false);
    expect(slot("workbench-bar")?.getAttribute("style")).toContain("--palette-size");
    expect(slot("workbench-bar-end-items")?.hasAttribute("data-collapsed")).toBe(false);

    lay(1100, own, items);
    await settle();
    expect(palette.hasAttribute("data-compact")).toBe(true);
    expect(palette.getAttribute("aria-label")).toBe("Search commands");
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();

    lay(900, own, items);
    await settle();
    expect(slot("workbench-bar-end-items")?.hasAttribute("data-collapsed")).toBe(true);
    expect(slot("workbench-bar-start-items")?.hasAttribute("data-collapsed")).toBe(false);
    const more = screen.getByRole("button", { name: "More actions" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    user.click(more);
    await settle();
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(slot("workbench-bar-end-items")?.hasAttribute("data-open")).toBe(true);
    await user.keyboard("{Escape}");
    await settle();
    expect(slot("workbench-bar-end-items")?.hasAttribute("data-open")).toBe(false);

    lay(300, own, items);
    await settle();
    expect(slot("workbench-bar-start-items")?.hasAttribute("data-collapsed")).toBe(true);
    expect(screen.getAllByRole("button", { name: "More actions" })).toHaveLength(2);

    lay(1440, own, items);
    await settle();
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
    expect(palette.hasAttribute("data-compact")).toBe(false);
    expect(slot("workbench-bar")?.getAttribute("style")).toContain("--bar-end: 716px");
    expect(slot("workbench-bar")?.getAttribute("style")).toContain("--bar-start: 300px");
  });

  test("widening again after shrinking gives the columns back their own widths", async () => {
    render(() => (
      <Workbench
        brand={{ title: "Toy" }}
        palette
        barEnd={
          <>
            <button type="button">Preview</button>
            <button type="button">Deploy</button>
            <button type="button">Share</button>
          </>
        }
      >
        <p>Editor</p>
      </Workbench>
    ));
    await settle();
    const own = { start: 120, end: 0 };
    const items = { start: 0, end: 456 };
    for (const width of [1440, 1100, 820, 640, 820, 1100, 1440]) {
      lay(width, own, items);
      await settle();
    }
    const style = slot("workbench-bar")?.getAttribute("style") ?? "";
    expect(style).toContain("--bar-end: 456px");
    expect(style).toContain("--bar-start: 120px");
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
  });
});
