import { type CDPSession, type Locator, type Page, expect, test } from "@ferridriver/test";

/**
 * Drags, swipes and flicks with a real mouse and real touch input: the pan's
 * slop, its capture and the click after it, and the spring a release hands
 * its speed to, which happy-dom can only approximate.
 */

async function open(page: Page, group: string, id: string): Promise<void> {
  await page.goto(`/${group}?solo=${id}`);
  await expect(page.locator("[data-slot=gallery-solo]")).toBeVisible();
  // The touch-action stylesheet goes in when the first pan is created, which
  // is hydration: before it, nothing would answer a pointer.
  await page.waitForFunction(
    () => document.getElementById("barq-aria-touch-action-style") !== null,
  );
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

async function boxOf(locator: Locator): Promise<Box> {
  const found: unknown = await locator.boundingBox();
  if (typeof found !== "object" || found === null) throw new Error("not on the page");
  const { x, y, width, height } = found as Record<string, unknown>;
  if ([x, y, width, height].some((value) => typeof value !== "number")) {
    throw new Error("a box without numbers");
  }
  return { x, y, width, height } as Box;
}

async function touchscreen(page: Page): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  return cdp;
}

interface Stroke {
  dx?: number;
  dy?: number;
  steps: number;
  /** Between two moves, in ms. */
  gap: number;
  /** Held still before letting go, in ms. */
  rest?: number;
}

async function mouseStroke(page: Page, x: number, y: number, stroke: Stroke): Promise<void> {
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= stroke.steps; i++) {
    const t = i / stroke.steps;
    await page.mouse.move(x + (stroke.dx ?? 0) * t, y + (stroke.dy ?? 0) * t);
    await page.waitForTimeout(stroke.gap);
  }
  if (stroke.rest !== undefined) await page.waitForTimeout(stroke.rest);
  await page.mouse.up();
}

async function touchStroke(
  page: Page,
  cdp: CDPSession,
  x: number,
  y: number,
  stroke: Stroke,
): Promise<void> {
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= stroke.steps; i++) {
    const t = i / stroke.steps;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x + (stroke.dx ?? 0) * t, y: y + (stroke.dy ?? 0) * t }],
    });
    await page.waitForTimeout(stroke.gap);
  }
  if (stroke.rest !== undefined) await page.waitForTimeout(stroke.rest);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

test.describe("a pager carried by a spring", () => {
  test("a slow short drag springs back, a flick of the same length turns the page", async ({
    page,
  }) => {
    await open(page, "navigation", "swipe-pager");
    const pager = page.getByTestId("swipe-pager");
    const label = page.getByTestId("swipe-pager-page");
    const box = await boxOf(pager);
    const x = box.x + box.width * 0.75;
    const y = box.y + box.height / 2;

    await mouseStroke(page, x, y, { dx: -100, steps: 10, gap: 80, rest: 150 });
    await expect(label).toHaveText("1 of 4");

    await mouseStroke(page, x, y, { dx: -100, steps: 4, gap: 8 });
    await expect(label).toHaveText("2 of 4");

    const cdp = await touchscreen(page);
    await touchStroke(page, cdp, x, y, { dx: -9, steps: 3, gap: 30 });
    await expect(label).toHaveText("2 of 4");
    await touchStroke(page, cdp, x, y, { dx: -90, steps: 6, gap: 8 });
    await expect(label).toHaveText("3 of 4");

    await pager.focus();
    await page.keyboard.press("ArrowLeft");
    await expect(label).toHaveText("2 of 4");
  });
});

test.describe("a drawer on pan", () => {
  test("a drag from a button inside moves it, settles back on a spring, and is not a press", async ({
    page,
  }) => {
    await open(page, "overlays", "sheets");
    await page.getByRole("button", { name: "Daily goal" }).click();
    const drawer = page.locator("[data-slot=drawer-content]");
    await expect(drawer).toBeVisible();
    await page.waitForTimeout(600);
    const goal = await drawer.getByText(/kcal/).textContent();
    const raise = await boxOf(page.getByRole("button", { name: "Raise" }));
    const cdp = await touchscreen(page);

    await touchStroke(page, cdp, raise.x + raise.width / 2, raise.y + raise.height / 2, {
      dy: 40,
      steps: 5,
      gap: 60,
      rest: 150,
    });
    const settle = await drawer.evaluate((element) =>
      (element as HTMLElement).style.getPropertyValue("--drawer-settle-duration"),
    );
    expect(settle).toMatch(/^\d+ms$/);
    await expect(drawer).toHaveAttribute("data-state", "open");
    await expect(drawer.getByText(/kcal/)).toHaveText(goal ?? "");

    await page.getByRole("button", { name: "Raise" }).click();
    await expect(drawer.getByText(/kcal/)).not.toHaveText(goal ?? "");

    // A flick a sixth of its height long, well short of the threshold: only
    // the speed it was let go at can close it.
    const box = await boxOf(drawer);
    await mouseStroke(page, box.x + box.width / 2, box.y + 30, { dy: 36, steps: 4, gap: 4 });
    await expect(drawer).toHaveCount(0);
  });
});

test.describe("a toast on pan", () => {
  test("a touch flick throws it, a short pull settles back on a spring", async ({ page }) => {
    await open(page, "overlays", "toasts");
    const toast = page.locator("[data-slot=toast]");
    const cdp = await touchscreen(page);

    await page.getByRole("button", { name: "Default" }).click();
    await expect(toast).toHaveCount(1);
    await page.waitForTimeout(500);
    let box = await boxOf(toast);
    await touchStroke(page, cdp, box.x + box.width / 2, box.y + box.height / 2, {
      dy: 30,
      steps: 4,
      gap: 8,
    });
    await expect(toast).toHaveCount(0);

    await page.getByRole("button", { name: "Default" }).click();
    await expect(toast).toHaveCount(1);
    await page.waitForTimeout(500);
    box = await boxOf(toast);
    await mouseStroke(page, box.x + box.width / 2, box.y + box.height / 2, {
      dy: 20,
      steps: 4,
      gap: 80,
      rest: 150,
    });
    await expect(toast).toHaveCount(1);
    const settle = await toast.evaluate((element) =>
      (element as HTMLElement).style.getPropertyValue("--toast-settle-duration"),
    );
    expect(settle).toMatch(/^\d+ms$/);
  });
});
