import { describe, expect, test } from "bun:test";
import { render } from "@barqjs/testing";
import type * as monaco from "monaco-editor";

import { CommandMenu, useCommands } from "@barqjs/arc";
import { monacoChord, yieldCommandKeys } from "./page-keys.ts";
import { settle } from "./test-arc.ts";

const KeyMod = { CtrlCmd: 2048, Shift: 1024, Alt: 512, WinCtrl: 256 };
const KeyCode = { KeyK: 41, KeyB: 32, KeyS: 49, F1: 59, F6: 64, Backquote: 91, Comma: 87 };

interface Rule {
  keybinding: number;
  command?: string | null;
}

interface Added {
  rules: readonly Rule[];
  disposed: boolean;
}

function fakeMonaco(added: Added[]): typeof monaco {
  return {
    KeyMod,
    KeyCode,
    editor: {
      addKeybindingRules(rules: Added["rules"]) {
        const entry: Added = { rules, disposed: false };
        added.push(entry);
        return {
          dispose: () => {
            entry.disposed = true;
          },
        };
      },
    },
  } as unknown as typeof monaco;
}

describe("monacoChord", () => {
  const m = fakeMonaco([]);

  test("mod is Command on Apple platforms and Control elsewhere, as Monaco's CtrlCmd is", () => {
    expect(monacoChord(m, "mod+k", true)).toBe(KeyMod.CtrlCmd | KeyCode.KeyK);
    expect(monacoChord(m, "mod+k", false)).toBe(KeyMod.CtrlCmd | KeyCode.KeyK);
    expect(monacoChord(m, "ctrl+k", true)).toBe(KeyMod.WinCtrl | KeyCode.KeyK);
    expect(monacoChord(m, "meta+k", false)).toBe(KeyMod.WinCtrl | KeyCode.KeyK);
    expect(monacoChord(m, "mod+shift+`", false)).toBe(
      KeyMod.CtrlCmd | KeyMod.Shift | KeyCode.Backquote,
    );
  });

  test("F1, the editor palette's key, though it has no Control or Command", () => {
    expect(monacoChord(m, "f1", false)).toBe(KeyCode.F1);
    expect(monacoChord(m, "f1", true)).toBe(KeyCode.F1);
  });

  test("only keys with Control or Command, the first of a sequence", () => {
    expect(monacoChord(m, "f6", false)).toBeUndefined();
    expect(monacoChord(m, "g p", false)).toBeUndefined();
    expect(monacoChord(m, "shift+f6", false)).toBeUndefined();
    expect(monacoChord(m, "mod+b g", false)).toBe(KeyMod.CtrlCmd | KeyCode.KeyB);
    expect(monacoChord(m, "mod+,", false)).toBe(KeyMod.CtrlCmd | KeyCode.Comma);
  });
});

describe("yieldCommandKeys", () => {
  test("Monaco gets a rule with no command for each key the palette answers, and loses it with the palette", async () => {
    const added: Added[] = [];
    function Host() {
      useCommands(() => [
        {
          heading: "View",
          actions: [
            { label: "Toggle side bar", keys: "mod+b", onSelect: () => {} },
            { label: "Focus next part", keys: "f6", onSelect: () => {} },
          ],
        },
      ]);
      return <CommandMenu bindKeys />;
    }
    const { unmount } = render(() => <Host />);
    yieldCommandKeys(fakeMonaco(added));
    await settle();
    const live = added.filter((entry) => !entry.disposed);
    expect(live.flatMap((entry) => entry.rules)).toEqual([
      { keybinding: KeyMod.CtrlCmd | KeyCode.KeyK, command: null },
      { keybinding: KeyCode.F1, command: null },
      { keybinding: KeyMod.CtrlCmd | KeyCode.KeyB, command: null },
    ]);
    unmount();
    await settle();
    expect(added.every((entry) => entry.disposed)).toBe(true);
  });
});
