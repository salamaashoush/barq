import { afterEach, describe, expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import { ArcProvider, type Settings, defineSettings, openCommandMenu } from "@barqjs/arc";
import { ariaViolations, render, screen, tick, user, waitFor, within } from "@barqjs/testing";

import { type Playground, createPlayground } from "./playground.tsx";
import { SETTINGS_DOCUMENT, SettingsEditor } from "./settings-editor.tsx";

const SPECS = {
  minimap: {
    label: "Minimap",
    description: "Beside the code.",
    group: "Editor",
    type: "boolean",
    default: false,
  },
  wrap: { label: "Word wrap", group: "Editor", type: "boolean", default: true },
  network: {
    label: "Network",
    group: "Network",
    type: "choice",
    default: "local",
    options: [
      { value: "local", label: "Local" },
      { value: "testnet", label: "Testnet" },
    ],
  },
  telemetry: { label: "Share usage", type: "boolean", default: false },
} as const;

const WORDS = {
  settings: "Settings",
  search: "Search settings",
  general: "General",
  contents: "Setting groups",
};

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

afterEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
});

function editor(): void {
  render(() => {
    const settings = defineSettings("settings-editor-test", SPECS);
    return <SettingsEditor settings={settings} words={WORDS} />;
  });
}

function headings(): string[] {
  return [...document.querySelectorAll("[data-settings-group] h3")].map(
    (one) => one.textContent ?? "",
  );
}

function contents(): HTMLElement {
  return screen.getByRole("treegrid", { name: "Setting groups" });
}

describe("SettingsEditor", () => {
  test("rows by group, in the order the specs name them, ungrouped ones under General", async () => {
    editor();
    await settle();
    expect(headings()).toEqual(["Editor", "Network", "General"]);
    const editorGroup = screen.getByRole("region", { name: "Editor" });
    expect(within(editorGroup).getByRole("switch", { name: "Minimap" })).toBeDefined();
    expect(within(editorGroup).getByRole("switch", { name: "Word wrap" })).toBeDefined();
    const rows = within(contents())
      .getAllByRole("row")
      .map((row) => row.textContent);
    expect(rows).toEqual(["Editor", "Network", "General"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("the search keeps what matches by name, description, group or choice", async () => {
    editor();
    await settle();
    const search = screen.getByRole("searchbox", { name: "Search settings" });
    user.type(search, "beside");
    await settle();
    expect(headings()).toEqual(["Editor"]);
    expect(screen.queryByRole("switch", { name: "Word wrap" })).toBeNull();
    user.clear(search);
    user.type(search, "testnet");
    await settle();
    expect(headings()).toEqual(["Network"]);
    user.clear(search);
    user.type(search, "nothing like it");
    await settle();
    expect(headings()).toEqual([]);
    user.click(screen.getByRole("button", { name: "Clear filters" }));
    await settle();
    expect(headings()).toEqual(["Editor", "Network", "General"]);
  });

  test("choosing a group in the contents scrolls its rows into view and marks it", async () => {
    editor();
    await settle();
    const scrolled: string[] = [];
    for (const section of document.querySelectorAll<HTMLElement>("[data-settings-group]")) {
      section.scrollIntoView = () => {
        scrolled.push(section.querySelector("h3")?.textContent ?? "");
      };
    }
    const row = within(contents()).getByRole("row", { name: "Network" });
    user.click(row);
    await settle();
    expect(scrolled).toEqual(["Network"]);
    expect(row.getAttribute("aria-selected")).toBe("true");
  });

  test("a change is kept as it is made", async () => {
    let held: Settings<typeof SPECS> | undefined;
    render(() => {
      const settings = defineSettings("settings-editor-test", SPECS);
      held = settings;
      return <SettingsEditor settings={settings} words={WORDS} />;
    });
    await settle();
    user.click(screen.getByRole("switch", { name: "Minimap" }));
    await settle();
    expect(held?.values().minimap).toBe(true);
  });
});

let id = 0;

async function mount(withSettings: boolean): Promise<Playground> {
  id += 1;
  let made: Playground | undefined;
  render(
    () => {
      const settings = withSettings ? defineSettings("settings-playground-test", SPECS) : undefined;
      const playground = createPlayground({
        id: `settings-test-${String(id)}`,
        ...(settings === undefined ? {} : { settings }),
      });
      made = playground;
      return (
        <playground.App brand={{ title: "Test" }} aria-label="Test playground" fill="parent" />
      );
    },
    { wrapper: (props) => <ArcProvider>{props.children}</ArcProvider> },
  );
  await waitFor(() => {
    if (made === undefined) throw new Error("not made");
  });
  await settle();
  return made as Playground;
}

function gear(): HTMLElement {
  return within(screen.getByRole("toolbar", { name: "Views" })).getByRole("button", {
    name: "Settings",
  });
}

describe("createPlayground's Settings", () => {
  test("the gear at the activity bar's foot opens Settings as an editor tab, not a view", async () => {
    const playground = await mount(true);
    expect(document.querySelector('[data-view="settings"]')).toBeNull();
    expect(gear().closest('[data-slot="activity-bar-end"]')).not.toBeNull();
    user.click(gear());
    await settle();
    expect(playground.documents.active()).toBe(SETTINGS_DOCUMENT);
    expect(screen.getByRole("tab", { name: /Settings/ })).toBeDefined();
    expect(screen.getByRole("searchbox", { name: "Search settings" })).toBeDefined();
    expect(gear().getAttribute("aria-pressed")).toBe("true");
  });

  test("the palette's Open Settings opens the same tab", async () => {
    const playground = await mount(true);
    openCommandMenu();
    await settle();
    user.click(await screen.findByRole("option", { name: /Open Settings/ }));
    await settle();
    expect(playground.documents.active()).toBe(SETTINGS_DOCUMENT);
    expect(playground.documents.list()).toEqual([SETTINGS_DOCUMENT]);
  });

  test("no settings, no gear", async () => {
    const playground = await mount(false);
    expect(document.querySelector('[data-slot="activity-bar-end"]')).toBeNull();
    playground.showSettings();
    await settle();
    expect(playground.documents.list()).toEqual([]);
  });
});
