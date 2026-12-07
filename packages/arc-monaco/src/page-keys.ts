import { commandKeys } from "@barqjs/arc";
import { isAppleDevice } from "@barqjs/aria/platform";
import { createEffect, createRoot } from "@barqjs/core";
import type * as monaco from "monaco-editor";

type KeyName = keyof typeof monaco.KeyCode;

const NAMED: Readonly<Record<string, KeyName>> = {
  enter: "Enter",
  escape: "Escape",
  tab: "Tab",
  space: "Space",
  " ": "Space",
  backspace: "Backspace",
  delete: "Delete",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pagedown: "PageDown",
  arrowup: "UpArrow",
  arrowdown: "DownArrow",
  arrowleft: "LeftArrow",
  arrowright: "RightArrow",
  "`": "Backquote",
  ",": "Comma",
  ".": "Period",
  "/": "Slash",
  ";": "Semicolon",
  "'": "Quote",
  "[": "BracketLeft",
  "]": "BracketRight",
  "\\": "Backslash",
  "-": "Minus",
  "=": "Equal",
};

function keyCode(m: typeof monaco, key: string): number | undefined {
  let name: string | undefined = NAMED[key];
  if (/^[a-z]$/.test(key)) name = `Key${key.toUpperCase()}`;
  else if (/^[0-9]$/.test(key)) name = `Digit${key}`;
  else if (/^f([1-9]|1[0-9])$/.test(key)) name = key.toUpperCase();
  return name === undefined ? undefined : (m.KeyCode as unknown as Record<string, number>)[name];
}

/**
 * The first chord of a combo as `shortcut` writes it (`"mod+k"`, `"g p"`),
 * as Monaco's keybinding, when it holds Control or Command: the keys that
 * name a command rather than edit text. F1 too, which Monaco binds to a
 * palette of its own where the page's palette is the one to open.
 */
export function monacoChord(m: typeof monaco, combo: string, apple: boolean): number | undefined {
  const first =
    combo
      .replace(/\s*\+\s*/g, "+")
      .trim()
      .split(/\s+/)[0] ?? "";
  let modifiers = 0;
  let command = false;
  let key = "";
  for (const part of first.toLowerCase().split("+")) {
    if (part === "mod") {
      modifiers |= m.KeyMod.CtrlCmd;
      command = true;
    } else if (part === "ctrl" || part === "control") {
      modifiers |= apple ? m.KeyMod.WinCtrl : m.KeyMod.CtrlCmd;
      command = true;
    } else if (part === "meta" || part === "cmd" || part === "command") {
      modifiers |= apple ? m.KeyMod.CtrlCmd : m.KeyMod.WinCtrl;
      command = true;
    } else if (part === "shift") modifiers |= m.KeyMod.Shift;
    else if (part === "alt" || part === "option") modifiers |= m.KeyMod.Alt;
    else if (part !== "") key = part;
  }
  if (!command && !(key === "f1" && modifiers === 0)) return undefined;
  const code = keyCode(m, key);
  return code === undefined ? undefined : modifiers | code;
}

const yielded = new WeakSet<typeof monaco>();

/**
 * Leaves the page's command keys to the page inside every Monaco editor.
 *
 * Monaco keeps a keydown it has a binding for, and Mod+K starts its chords
 * (Mod+K Mod+C and the rest), so the palette's key never left the editor. A
 * rule with no command for the same first chord, added after Monaco's own,
 * is the one its resolver finds; it runs nothing and lets the event go on to
 * the page, as vscode.dev's one keybinding service does for its palette.
 * The rules follow `commandKeys()` as menus and their bound commands come
 * and go.
 */
export function yieldCommandKeys(m: typeof monaco): void {
  if (yielded.has(m)) return;
  yielded.add(m);
  createRoot(() => {
    createEffect(commandKeys, (combos) => {
      const apple = isAppleDevice();
      const chords = new Set<number>();
      for (const combo of combos) {
        const chord = monacoChord(m, combo, apple);
        if (chord !== undefined) chords.add(chord);
      }
      if (chords.size === 0) return undefined;
      const added = m.editor.addKeybindingRules(
        [...chords].map((keybinding) => ({ keybinding, command: null })),
      );
      return () => added.dispose();
    });
  });
}
