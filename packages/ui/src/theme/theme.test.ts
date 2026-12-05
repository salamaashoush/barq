import { describe, expect, test } from "bun:test";
import { collectCss } from "@barqjs/css";

import { DERIVED_TOKENS } from "./derived.ts";
import { installTheme, themeCss, themeValues } from "./install.ts";
import {
  ACCENT_THEMES,
  amberTheme,
  BASE_THEMES,
  blueTheme,
  findTheme,
  neutralTheme,
  THEMES,
  zincTheme,
} from "./themes.ts";
import { tokens } from "./tokens.ts";

describe("themes", () => {
  test("every theme shadcn ships is here, split by what it declares", () => {
    expect(BASE_THEMES).toHaveLength(7);
    expect(ACCENT_THEMES).toHaveLength(17);
    expect(THEMES).toHaveLength(24);
    expect(BASE_THEMES.map((entry) => entry.name)).toContain("neutral");
    expect(ACCENT_THEMES.map((entry) => entry.name)).toContain("blue");
  });

  test("a base declares every token the components read, in both modes", () => {
    const needed = Object.values(tokens).map((reference) => reference.slice(4, -1).slice(2));
    for (const theme of BASE_THEMES) {
      for (const token of needed) {
        expect(theme.light[token]).toBeString();
        // `--radius` is a light-mode declaration; dark inherits it.
        if (token !== "radius") expect(theme.dark[token]).toBeString();
      }
    }
  });

  test("an accent declares primary and leaves the rest to its base", () => {
    for (const theme of ACCENT_THEMES) {
      expect(theme.light["primary"]).toBeString();
      expect(theme.light["background"]).toBeUndefined();
    }
  });

  test("findTheme is by name", () => {
    expect(findTheme("zinc")?.title).toBe("Zinc");
    expect(findTheme("nothing-like-this")).toBeUndefined();
  });
});

describe("themeCss", () => {
  test("the light half is :root and the dark half is .dark", () => {
    const css = themeCss({ base: neutralTheme });
    expect(css).toContain("@layer barq.theme {");
    expect(css).toContain(":root {");
    expect(css).toContain(".dark {");
    expect(css).toContain("--background: oklch(1 0 0);");
  });

  test("an accent overlays the base rather than replacing it", () => {
    const neutral = findTheme("neutral");
    const blue = findTheme("blue");
    const css = themeCss({ base: neutralTheme, accent: blueTheme });
    expect(css).toContain(`--primary: ${blue?.light["primary"]};`);
    expect(css).toContain(`--background: ${neutral?.light["background"]};`);
    expect(css).not.toContain(`--primary: ${neutral?.light["primary"]};`);
  });

  test("radius overrides the base's own rather than following it", () => {
    const css = themeCss({ base: neutralTheme, radius: "0" });
    expect(css).toContain("--radius: 0;");
    // Every base declares `radius` among its tokens, so appending wrote it
    // twice. The cascade took the second and the page was right, but this is
    // also the text a configurator offers someone to copy out.
    expect(css.match(/--radius:/g)).toHaveLength(1);
  });

  test("themeValues is what themeCss is built from, so the two cannot disagree", () => {
    // A configurator shows the values and offers the CSS. Resolving the accent
    // overlay a second time in the caller is how those drift, which is the
    // shape shadcn's own customiser has.
    const selection = { base: zincTheme, accent: blueTheme, radius: "0.45rem" } as const;
    const { light, dark } = themeValues(selection);
    const css = themeCss(selection);

    for (const [token, value] of Object.entries(light)) {
      expect(css, `--${token} is not in the CSS`).toContain(`--${token}: ${value};`);
    }
    for (const [token, value] of Object.entries(dark)) {
      expect(css, `--${token} is not in the dark rule`).toContain(`--${token}: ${value};`);
    }
  });

  test("an accent overlays its base rather than replacing the set", () => {
    const { light } = themeValues({ base: zincTheme, accent: blueTheme });
    const zinc = findTheme("zinc");
    const blue = findTheme("blue");
    expect(light["primary"]).toBe(blue?.light["primary"] as string);
    expect(light["background"]).toBe(zinc?.light["background"] as string);
  });

  test("a chosen radius keeps the token's place rather than being appended", () => {
    // Spreading a key that already exists updates the value and leaves the
    // position, so `--radius` stays where the base declared it.
    const base = Object.keys(themeValues({ base: neutralTheme }).light);
    const chosen = Object.keys(themeValues({ base: neutralTheme, radius: "0" }).light);
    expect(chosen).toEqual(base);
  });

  test("a chart ramp comes from its own theme, over the accent's", () => {
    // A blue primary with a warm ramp is a combination someone reaches for, and
    // folding the two decisions into one loses it.
    const { light } = themeValues({ base: neutralTheme, accent: blueTheme, chart: amberTheme });
    const blue = findTheme("blue");
    const amber = findTheme("amber");
    expect(light["primary"]).toBe(blue?.light["primary"] as string);
    expect(light["chart-1"]).toBe(amber?.light["chart-1"] as string);
    expect(light["chart-1"]).not.toBe(blue?.light["chart-1"] as string);
  });

  test("a font stack replaces the token every component reads", () => {
    const css = themeCss({ base: neutralTheme, fonts: { sans: "Georgia, serif" } });
    expect(css).toContain("--font-sans: Georgia, serif;");
    // `--font-mono` was not asked for, so the base's own survives untouched.
    expect(css).not.toContain("--font-mono:");
  });

  test("a scoped theme is dark by an ancestor OR by itself", () => {
    const css = themeCss({ base: neutralTheme, scope: ".panel" });
    expect(css).toContain(".panel {");
    expect(css).toContain(".dark .panel, .panel.dark {");
  });

  test("a scoped theme declares again the tokens written in terms of the ones it sets", () => {
    const css = themeCss({ base: neutralTheme, scope: ".panel", radius: "1rem" });
    const radius = css.indexOf("--radius: 1rem;");
    expect(radius).toBeGreaterThan(-1);
    expect(css).toContain("--radius-xl: calc(var(--radius) * 1.4);");
    expect(css).toContain("--default-font-family: var(--font-sans);");
    expect(themeCss({ base: neutralTheme, radius: "1rem" })).not.toContain("--radius-xl:");
  });

  test("the derived tokens are the ones the base declares, word for word", async () => {
    const base = await Bun.file(new URL("./base.ts", import.meta.url)).text();
    for (const [name, value] of Object.entries(DERIVED_TOKENS)) {
      expect(base).toContain(`--${name}: ${value};`);
    }
    const derived = [...base.matchAll(/^\s*--([a-z0-9-]+):.*var\(--/gm)].map((match) => match[1]);
    function byName(a: string | undefined, b: string | undefined): number {
      return (a ?? "").localeCompare(b ?? "");
    }
    expect(derived.toSorted(byName)).toEqual(Object.keys(DERIVED_TOKENS).toSorted(byName));
  });

  test("dark: media asks the operating system instead", () => {
    const css = themeCss({ base: neutralTheme, dark: "media" });
    expect(css).toContain("@media (prefers-color-scheme: dark) {");
    expect(css).not.toContain(".dark {");
  });
});

describe("installTheme", () => {
  test("a second install replaces the first", () => {
    installTheme({ base: neutralTheme });
    const first = collectCss();
    expect(first).toContain("--background: oklch(1 0 0);");

    installTheme({ base: zincTheme });
    const second = collectCss();
    const zinc = findTheme("zinc");
    expect(second).toContain(`--background: ${zinc?.light["background"]};`);
    expect(second.split(":root {").length).toBe(first.split(":root {").length);
  });

  test("a scoped theme lives beside the root one", () => {
    installTheme({ base: neutralTheme });
    installTheme({ base: blueTheme, scope: ".promo" });
    expect(collectCss()).toContain(".promo {");
    expect(collectCss()).toContain(":root {");
  });
});

describe("the base stylesheet", () => {
  test("the layer order is declared, and the scale is inside it", async () => {
    await import("./base.ts");
    expect(collectCss()).toContain(
      "@layer barq.reset, barq.base, barq.theme, barq.ui, barq.style, barq.arc;",
    );
    expect(collectCss()).toContain("--spacing: 0.25rem");
  });

  test("the reset is opt-in", async () => {
    expect(collectCss()).not.toContain("box-sizing: border-box");
    await import("./reset.ts");
    expect(collectCss()).toContain("box-sizing: border-box");
  });

  // The customizer's popup is written in shadcn's raw palette rather than in
  // the semantic tokens, deliberately: it is chrome, and chrome that changes
  // colour with the theme it is configuring stops being a fixed point. None of
  // these reached `:root` while `tools/base.ts` read only the components and
  // the styles, so `background-color: color-mix(in oklab, var(--color-neutral-950) …)`
  // was invalid at computed-value time and the popup painted as bare text.
  test("the palette the /create page reads is declared", async () => {
    await import("./base.ts");
    const sheet = collectCss();
    for (const token of [
      "--color-neutral-100",
      "--color-neutral-400",
      "--color-neutral-600",
      "--color-neutral-700",
      "--color-neutral-800",
      "--color-neutral-950",
      "--blur-xl",
    ]) {
      expect(sheet).toContain(`${token}:`);
    }
  });

  test("body sets background and foreground tokens inside barq.base for dark mode inheritance", async () => {
    await import("./base.ts");
    const sheet = collectCss();
    expect(sheet).toMatch(
      /@layer barq\.base\s*\{[\s\S]*body\s*\{[^}]*background-color:\s*var\(--background\);[^}]*color:\s*var\(--foreground\)/,
    );
    expect(sheet).toContain("--radius-xs: min(calc(var(--radius) * 0.3), 4px);");
  });

  test("dark base themes separate chart-1..5 across an accessible lightness ramp", () => {
    for (const theme of BASE_THEMES) {
      const steps = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"].map((token) => {
        const match = /^oklch\(([\d.]+)/.exec(theme.dark[token] ?? "");
        return Number(match?.[1] ?? "0");
      });
      expect(steps[0], `${theme.name}.chart-1`).toBe(0.92);
      expect(steps[4], `${theme.name}.chart-5`).toBe(0.5);
      for (const lightness of steps) {
        expect(lightness, `${theme.name} lightness`).toBeGreaterThanOrEqual(0.5);
        expect(lightness, `${theme.name} lightness`).toBeLessThanOrEqual(0.92);
      }
      for (let index = 1; index < steps.length; index++) {
        const delta = (steps[index - 1] ?? 0) - (steps[index] ?? 0);
        expect(delta, `${theme.name} step ${String(index)}`).toBeGreaterThanOrEqual(0.089);
      }
    }
  });

  test("light base themes separate chart-1..5 across a clear lightness ramp", () => {
    for (const theme of BASE_THEMES) {
      const steps = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"].map((token) => {
        const match = /^oklch\(([\d.]+)/.exec(theme.light[token] ?? "");
        return Number(match?.[1] ?? "0");
      });
      expect(steps[0], `${theme.name}.chart-1`).toBe(0.25);
      expect(steps[4], `${theme.name}.chart-5`).toBe(0.84);
      for (let index = 1; index < steps.length; index++) {
        const delta = (steps[index] ?? 0) - (steps[index - 1] ?? 0);
        expect(delta, `${theme.name} step ${String(index)}`).toBeGreaterThanOrEqual(0.099);
      }
    }
  });
});
