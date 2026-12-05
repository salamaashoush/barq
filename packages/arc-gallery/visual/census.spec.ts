import { expect, test } from "@ferridriver/test";

import { BUDGET, type Census, census } from "./census.ts";
import { openPlayground } from "./support.ts";

test("the composed playground stays within the design budget", async ({ page }) => {
  await openPlayground(page);
  const found = (await page.evaluate(
    `(${census.toString()})(${JSON.stringify("[aria-label='Calc playground']")})`,
  )) as Census;
  const where = JSON.stringify(found.seen, null, 2);
  expect(
    found.fontSizes.length,
    `text sizes ${found.fontSizes.join(", ")}\n${where}`,
  ).toBeLessThanOrEqual(BUDGET.fontSizes);
  expect(found.radii.length, `corners ${found.radii.join(", ")}\n${where}`).toBeLessThanOrEqual(
    BUDGET.radii,
  );
  expect(
    found.controlHeights.length,
    `control heights ${found.controlHeights.join(", ")}\n${where}`,
  ).toBeLessThanOrEqual(BUDGET.controlHeights);
});
