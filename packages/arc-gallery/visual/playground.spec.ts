import { expect, test } from "@ferridriver/test";

import { openPlayground, openSolo } from "./support.ts";

/** The gallery's playground parts, by group and example. */
const PARTS: readonly (readonly [string, string])[] = [
  ["workbench", "workbench-frame"],
  ["workbench", "workbench-parts"],
  ["workbench", "problems"],
  ["workbench", "test-results"],
  ["workbench", "check-results"],
  ["workbench", "status-bar"],
  ["workbench", "run-log"],
  ["workbench", "contract-surface"],
  ["workbench", "workspace-search"],
  ["workbench", "context-pickers"],
  ["workbench", "workbench-states"],
  ["code", "console-log"],
  ["patterns", "wallet"],
  ["patterns", "security-qr"],
];

for (const [group, id] of PARTS) {
  test(`${group}: ${id}`, async ({ page }) => {
    await openSolo(page, group, id);
    await expect(page.locator("[data-slot=gallery-solo] > *").first()).toHaveScreenshot(
      `${group}-${id}.png`,
    );
  });
}

test("the composed playground", async ({ page }) => {
  await openPlayground(page);
  await expect(page).toHaveScreenshot("composed-toy-playground.png");
});
