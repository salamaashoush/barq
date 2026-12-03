import { afterEach, describe, expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import { cleanup, render, tick, waitFor } from "@barqjs/testing";
import { RichTextEditor } from "@barqjs/arc-editor";
import { $createParagraphNode, $createTextNode, $getRoot, type LexicalEditor } from "lexical";

import type { CompactEmoji } from "./emoji-data.ts";
import { EmojiShortcuts } from "./emoji-shortcuts.tsx";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

const EMOJI: CompactEmoji[] = [
  { unicode: "👍", label: "thumbs up", hexcode: "1F44D", group: 1, order: 1, tags: ["yes"] },
  { unicode: "😄", label: "grinning face", hexcode: "1F604", group: 0, order: 2, tags: ["smile"] },
];

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

function listbox(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="listbox"]');
}

function options(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')].map(
    (one) => one.textContent ?? "",
  );
}

function root(): HTMLElement {
  return document.querySelector<HTMLElement>('[data-slot="rich-text-editor-content"]')!;
}

describe("EmojiShortcuts", () => {
  test("a colon and two letters offer emoji by name, inserted as the character", async () => {
    let editor: LexicalEditor | undefined;
    render(() => (
      <RichTextEditor
        label="Message"
        toolbar={false}
        onEditor={(instance) => {
          editor = instance;
        }}
      >
        <EmojiShortcuts source={Promise.resolve(EMOJI)} />
      </RichTextEditor>
    ));
    await settle();
    root().focus();
    const instance = editor!;
    instance.update(
      () => {
        const current = $getRoot();
        current.clear();
        const paragraph = $createParagraphNode();
        const text = $createTextNode("nice :th");
        paragraph.append(text);
        current.append(paragraph);
        text.select(text.getTextContentSize(), text.getTextContentSize());
      },
      { discrete: true },
    );
    await settle();
    await waitFor(() => expect(options()).toEqual(["👍thumbs up"]));
    expect(listbox()?.getAttribute("aria-label")).toBe("Emoji");
    root().dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
    await settle();
    expect(instance.getEditorState().read(() => $getRoot().getTextContent())).toBe("nice 👍");
  });
});
