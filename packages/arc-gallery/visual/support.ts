import { type Page, expect } from "@ferridriver/test";

/** One example alone, `?solo=`, once it has hydrated and its fonts have loaded. */
export async function openSolo(page: Page, group: string, id: string): Promise<void> {
  // Examples say "3 days ago" of fixtures dated from now; a fixed now keeps it.
  await page.context().clock.setFixedTime("2026-12-05T10:00:00Z");
  await page.goto(`/${group}?solo=${id}`);
  await expect(page.locator("[data-slot=gallery-solo]")).toBeVisible();
  await page.evaluate("document.fonts.ready.then(() => true)");
  await settled(page);
}

/**
 * Until two readings of every element's place and size, a quarter second
 * apart, agree: tables and logs measure their columns after they mount, and a
 * capture taken during that pass differs from the next one.
 */
async function settled(page: Page): Promise<void> {
  // Layout boxes, not painted ones: a spinner's or a progress bar's transform
  // moves its painted box forever, and the capture freezes those itself.
  const LAYOUT = `[...document.querySelectorAll("[data-slot=gallery-solo] *")]
    .filter((one) => one instanceof HTMLElement)
    .map((one) => [one.offsetLeft, one.offsetTop, one.offsetWidth, one.offsetHeight].join(","))
    .join(";")`;
  let before = "";
  for (let attempt = 0; attempt < 40; attempt++) {
    const now = (await page.evaluate(LAYOUT)) as string;
    if (now === before) return;
    before = now;
    await page.waitForTimeout(250);
  }
  throw new Error("the page kept moving for ten seconds");
}

/** The composed playground with its editor and its preview running. */
export async function openPlayground(page: Page): Promise<void> {
  await openSolo(page, "composed", "toy-playground");
  await expect(page.locator(".monaco-editor .view-lines")).toBeVisible({ timeout: 60000 });
  await expect(page.getByText("Running", { exact: true })).toBeVisible({ timeout: 120000 });
}
