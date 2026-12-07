/**
 * An island's parts in Chrome: the page's `::part()` rules reach the wallet
 * parts inside the island's shadow root, and through `exportparts` inside an
 * island nested in another shadow root. happy-dom matches no `::part()`.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { withChrome } from "../../../compiler/test/chrome.ts";
import { barqPlugin } from "../compile-setup.ts";

const STYLES = `
#wallet::part(dialog), #outer::part(dialog) { outline: 3px solid rgb(1, 2, 3); transition: none; }
#wallet::part(footer), #outer::part(footer) { outline: 3px solid rgb(4, 5, 6); transition: none; }
#wallet::part(trigger), #outer::part(trigger) { outline: 3px solid rgb(7, 8, 9); transition: none; }
#wallet::part(popover), #outer::part(popover) { outline: 3px solid rgb(10, 11, 12); transition: none; }
`;

let dir = "";

beforeAll(async () => {
  const built = await Bun.build({
    entrypoints: [fileURLToPath(new URL("./fixtures/island-parts-page.tsx", import.meta.url))],
    target: "browser",
    format: "esm",
    conditions: ["bun"],
    plugins: [barqPlugin],
  });
  if (!built.success) throw new AggregateError(built.logs, "the island page did not build");
  const script = (await built.outputs[0].text()).replace(/<\/script/gi, "<\\/script");
  dir = mkdtempSync(join(tmpdir(), "arc-island-parts-"));
  writeFileSync(
    join(dir, "page.html"),
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${STYLES}</style><script type="module">\n${script}\n</script>`,
  );
}, 30_000);

afterAll(() => {
  if (dir !== "") rmSync(dir, { recursive: true, force: true });
});

const OUTLINES = `(async () => {
  const outline = (root, selector) => {
    const element = root?.querySelector(selector);
    return element === null || element === undefined ? "missing" : getComputedStyle(element).outlineColor;
  };
  const read = (host) => {
    const root = host.shadowRoot;
    return {
      presented: root?.querySelector('[data-slot="responsive-overlay"]')?.getAttribute("data-presentation"),
      dialog: outline(root, '[data-slot="responsive-overlay"]'),
      footer: outline(root, '[data-slot="responsive-overlay"] :is([data-slot$="-footer"])'),
      trigger: outline(root, '[data-slot="context-picker"]'),
      popover: outline(root, '[data-slot="context-picker-content"]'),
    };
  };
  const hosts = [document.getElementById("wallet"), document.getElementById("outer").shadowRoot.firstElementChild];
  for (const host of hosts) host.shadowRoot.querySelector('[data-slot="context-picker"]').click();
  for (let attempt = 0; attempt < 100; attempt++) {
    const all = hosts.map(read);
    if (all.every((one) => !Object.values(one).includes("missing"))) return all;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return hosts.map(read);
})()`;

describe("island parts in Chrome", () => {
  test("the page's ::part() styles the wallet parts, nested or not, as a dialog and as a sheet", async () => {
    const seen = await withChrome(async (page) => {
      const out: Record<string, string>[][] = [];
      for (const width of [1280, 390]) {
        await page.open("about:blank");
        await page.send("Emulation.setDeviceMetricsOverride", {
          width,
          height: 844,
          deviceScaleFactor: 1,
          mobile: width < 600,
        });
        await page.send("Page.navigate", { url: `file://${join(dir, "page.html")}` });
        for (let attempt = 0; attempt < 200; attempt++) {
          if (await page.evaluate<boolean>("window.__ready === true").catch(() => false)) break;
          await Bun.sleep(50);
        }
        out.push(await page.evaluate<Record<string, string>[]>(OUTLINES));
      }
      return out;
    });
    const styled = {
      dialog: "rgb(1, 2, 3)",
      footer: "rgb(4, 5, 6)",
      trigger: "rgb(7, 8, 9)",
      popover: "rgb(10, 11, 12)",
    };
    expect(seen).toEqual([
      [
        { presented: "dialog", ...styled },
        { presented: "dialog", ...styled },
      ],
      [
        { presented: "sheet", ...styled },
        { presented: "sheet", ...styled },
      ],
    ]);
  }, 30_000);
});
