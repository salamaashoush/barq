import { type Page, expect } from "@ferridriver/test";

/** One example alone, `?solo=`, once it has hydrated and its fonts have loaded. */
export async function openSolo(page: Page, group: string, id: string): Promise<void> {
  await page.goto(`/${group}?solo=${id}`);
  await expect(page.locator("[data-slot=gallery-solo]")).toBeVisible();
  await page.evaluate("document.fonts.ready.then(() => true)");
}

/** The composed playground with its editor and its preview running. */
export async function openPlayground(page: Page): Promise<void> {
  await openSolo(page, "composed", "toy-playground");
  await expect(page.locator(".monaco-editor .view-lines")).toBeVisible({ timeout: 60000 });
  await expect(page.getByText("Running", { exact: true })).toBeVisible({ timeout: 120000 });
}
