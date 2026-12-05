import { afterEach, describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { cleanup, render } from "@barqjs/testing";

import { BlockEditDialog } from "./block-edit.tsx";
import { settle } from "./test-arc.ts";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

describe("BlockEditDialog", () => {
  test("a preview given only sometimes draws its pane only while present", async () => {
    const [drawn, setDrawn] = createSignal(false);
    render(() => (
      <BlockEditDialog
        open
        onOpenChange={() => {}}
        heading="Chart"
        form={<input aria-label="Title" />}
        preview={drawn() ? <p>Revenue</p> : undefined}
        onSave={() => {}}
      />
    ));
    await settle();
    expect(document.querySelector('[data-slot="block-edit-form"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="block-edit-preview"]')).toBeNull();

    setDrawn(true);
    await settle();
    const preview = document.querySelector('[data-slot="block-edit-preview"]');
    expect(preview?.textContent).toContain("Revenue");
    expect(preview?.textContent).toContain("Preview");
  });
});
