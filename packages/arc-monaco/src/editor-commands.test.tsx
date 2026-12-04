import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { render, screen, user } from "@barqjs/testing";
import type * as monaco from "monaco-editor";

import { CommandMenu, openCommandMenu } from "@barqjs/arc";
import { editorCommands } from "./editor-commands.ts";
import { settle } from "./test-arc.ts";

function editor(known: readonly string[], ran: string[]): monaco.editor.ICodeEditor {
  return {
    focus: () => ran.push("focus"),
    getAction: (id: string) =>
      known.includes(id)
        ? {
            run: async () => {
              ran.push(id);
            },
          }
        : null,
  } as unknown as monaco.editor.ICodeEditor;
}

function pressModS(): void {
  const apple = /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "s",
      ctrlKey: !apple,
      metaKey: apple,
      bubbles: true,
      cancelable: true,
    }),
  );
}

describe("editorCommands", () => {
  test("the editor in front's actions are in the palette, those it lacks disabled", async () => {
    const ran: string[] = [];
    const front = editor(["editor.action.formatDocument", "editor.action.rename"], ran);
    function Host() {
      editorCommands(() => front);
      return <CommandMenu bindKeys />;
    }
    render(() => <Host />);
    await settle();
    openCommandMenu();
    await settle();
    const rename = screen.getByRole("option", { name: /Rename symbol/ });
    expect(rename.getAttribute("aria-disabled")).not.toBe("true");
    expect(
      screen.getByRole("option", { name: /Peek references/ }).getAttribute("aria-disabled"),
    ).toBe("true");
    await user.click(rename);
    await settle();
    expect(ran).toEqual(["focus", "editor.action.rename"]);
  });

  test("Mod+S formats the editor in front, and does nothing with none", async () => {
    const ran: string[] = [];
    const [front, setFront] = createSignal<monaco.editor.ICodeEditor | undefined>(undefined);
    function Host() {
      editorCommands(front);
      return <CommandMenu bindKeys />;
    }
    render(() => <Host />);
    await settle();
    pressModS();
    await settle();
    expect(ran).toEqual([]);
    setFront(editor(["editor.action.formatDocument"], ran));
    await settle();
    pressModS();
    await settle();
    expect(ran).toEqual(["focus", "editor.action.formatDocument"]);
  });
});
