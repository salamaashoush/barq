import { afterEach, describe, expect, test } from "bun:test";
import { createRoot } from "@barqjs/core";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "../test-arc.ts";
import { SettingsView, defineSettings } from "./define-settings.tsx";

const SPECS = {
  references: {
    label: "Reference counts",
    description: "Above each definition.",
    group: "Editor",
    type: "boolean",
    default: true,
    commands: { on: "Show reference counts", off: "Hide reference counts" },
  },
  hints: { label: "Parameter names", type: "boolean", default: false },
  target: {
    label: "Target",
    type: "choice",
    default: "web",
    options: [
      { value: "web", label: "Web" },
      { value: "node", label: "Node" },
    ],
  },
} as const;

function made() {
  return createRoot((dispose) => ({ settings: defineSettings("toy", SPECS), dispose }));
}

describe("defineSettings", () => {
  afterEach(() => localStorage.clear());

  test("defaults until set, and only what differs from its default is stored", async () => {
    const { settings, dispose } = made();
    expect(settings.values()).toEqual({ references: true, hints: false, target: "web" });
    settings.set("hints", true);
    settings.set("target", "node");
    settings.set("references", true);
    await settle();
    expect(settings.values()).toEqual({ references: true, hints: true, target: "node" });
    expect(JSON.parse(localStorage.getItem("arc-settings:toy") ?? "{}")).toEqual({
      hints: true,
      target: "node",
    });
    settings.reset("target");
    await settle();
    expect(settings.values().target).toBe("web");
    settings.reset();
    await settle();
    expect(localStorage.getItem("arc-settings:toy")).toBe("{}");
    dispose();
  });

  test("a group names where a setting is listed and is no value of it", () => {
    const { settings, dispose } = made();
    expect(settings.specs.references.group).toBe("Editor");
    expect(settings.specs.hints).not.toHaveProperty("group");
    expect(Object.keys(settings.values())).toEqual(["references", "hints", "target"]);
    dispose();
  });

  test("a stored value the specs no longer allow falls back, and a new visit reads the rest", () => {
    localStorage.setItem(
      "arc-settings:toy",
      JSON.stringify({ target: "deno", references: false, gone: 1 }),
    );
    const { settings, dispose } = made();
    expect(settings.values()).toEqual({ references: false, hints: false, target: "web" });
    dispose();
  });

  test("the palette turns a switch the other way and picks the choices it is not on", async () => {
    const { settings, dispose } = made();
    expect(settings.commands().map((one) => one.label)).toEqual([
      "Hide reference counts",
      "Target: Node",
    ]);
    settings.commands()[0]?.onSelect?.();
    settings.commands()[1]?.onSelect?.();
    await settle();
    expect(settings.values()).toEqual({ references: false, hints: false, target: "node" });
    expect(settings.commands().map((one) => one.label)).toEqual([
      "Show reference counts",
      "Target: Web",
    ]);
    dispose();
  });
});

describe("SettingsView", () => {
  afterEach(() => localStorage.clear());

  test("a switch per setting that is on or off, segments for a choice, each change kept", async () => {
    const { settings, dispose } = made();
    render(() => <SettingsView settings={settings} />);
    await settle();
    const references = screen.getByRole("switch", { name: "Reference counts" });
    expect((references as HTMLInputElement).checked).toBe(true);
    await user.click(references);
    await user.click(screen.getByRole("button", { name: "Node" }));
    await settle();
    expect(settings.values()).toEqual({ references: false, hints: false, target: "node" });
    expect(await ariaViolations(document.body)).toEqual([]);
    dispose();
  });
});
