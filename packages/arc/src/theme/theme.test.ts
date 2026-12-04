import { describe, expect, test } from "bun:test";
import { neutralTheme } from "@barqjs/ui/theme";

import {
  ARC_CONTRAST_DARK,
  ARC_CONTRAST_LIGHT,
  DENSITIES,
  DENSITY,
  TONES,
  arcThemeCss,
  arcThemeValues,
} from "./index.ts";

describe("arc's theme", () => {
  test("adds every tone in three strengths to ui's tokens, light and dark", () => {
    const { light, dark } = arcThemeValues({ base: neutralTheme });
    expect(light.primary).toBeDefined();
    for (const name of TONES) {
      for (const token of [name, `${name}-foreground`, `${name}-subtle`]) {
        expect(light[token], token).toBeDefined();
        expect(dark[token], token).toBeDefined();
      }
    }
  });

  test("lets an app override any token and add its brand, light and dark", () => {
    const { light, dark } = arcThemeValues({
      base: neutralTheme,
      tokens: {
        light: { primary: "oklch(0.5 0.2 150)", brand: "oklch(0.6 0.1 40)", success: "green" },
        dark: { brand: "oklch(0.8 0.1 40)" },
      },
    });
    expect(light.primary).toBe("oklch(0.5 0.2 150)");
    expect(light.success).toBe("green");
    expect(light.brand).toBe("oklch(0.6 0.1 40)");
    expect(dark.brand).toBe("oklch(0.8 0.1 40)");
  });

  test("writes one layered block, dark under the class or the media query asked for", () => {
    const css = arcThemeCss({ base: neutralTheme });
    expect(css.startsWith("@layer barq.theme {")).toBe(true);
    expect(css).toContain(":root {");
    expect(css).toContain(".dark {");
    expect(css).toContain("--success-subtle:");
    expect(css).toContain("--z-toast: 60;");

    const media = arcThemeCss({ base: neutralTheme, dark: "media", scope: ".panel" });
    expect(media).toContain("@media (prefers-color-scheme: dark) {\n  .panel {");
  });

  test("composes dark and density rules per selector of a scope list", () => {
    const css = arcThemeCss({ base: neutralTheme, scope: ":host, .panel" });
    expect(css).toContain(".dark :host, :host.dark, .dark .panel, .panel.dark {");
    expect(css).toContain(':host [data-density="compact"], .panel [data-density="compact"] {');
    expect(css).not.toContain(".dark :host, .panel, :host");
  });
});

describe("density", () => {
  test("is the spacing token, per scope and per region", () => {
    expect(arcThemeValues({ base: neutralTheme, density: "compact" }).light.spacing).toBe(
      "0.225rem",
    );
    const css = arcThemeCss({ base: neutralTheme });
    for (const name of DENSITIES) {
      expect(css).toContain(`[data-density="${name}"] {\n  --spacing: ${DENSITY[name].spacing};`);
    }
    expect(arcThemeCss({ base: neutralTheme, scope: ".panel" })).toContain(
      '.panel [data-density="compact"] {',
    );
  });

  test("a region marked compact computes the compact spacing, and its neighbour does not", () => {
    // happy-dom resolves neither `@layer` nor an inherited custom property, so
    // the sheet goes in unlayered and each element read carries the rule it
    // matches itself; inheritance below it is the browser's.
    const css = arcThemeCss({ base: neutralTheme, density: "spacious" });
    const style = document.createElement("style");
    style.textContent = css.slice(css.indexOf("\n") + 1, css.lastIndexOf("}"));
    const page = document.createElement("div");
    page.innerHTML =
      '<section data-density="compact"></section><section data-density="spacious"></section>';
    document.head.append(style);
    document.body.append(page);
    try {
      const [compact, spacious] = [...page.children].map((element) =>
        getComputedStyle(element).getPropertyValue("--spacing").trim(),
      );
      expect(compact).toBe("0.225rem");
      expect(spacious).toBe("0.285rem");
    } finally {
      page.remove();
      style.remove();
    }
  });
});

describe("contrast", () => {
  test("high replaces every edge and quiet text colour, light and dark, even over brand tokens", () => {
    const { light, dark } = arcThemeValues({
      base: neutralTheme,
      contrast: "high",
      tokens: {
        light: { ring: "oklch(0.56 0.17 38)" },
        dark: { ring: "oklch(0.72 0.14 45)" },
      },
    });
    for (const [name, value] of Object.entries(ARC_CONTRAST_LIGHT)) expect(light[name]).toBe(value);
    for (const [name, value] of Object.entries(ARC_CONTRAST_DARK)) expect(dark[name]).toBe(value);
  });

  test("system applies the same set while the reader asks for more contrast", () => {
    const css = arcThemeCss({ base: neutralTheme, contrast: "system" });
    expect(css).toContain("@media (prefers-contrast: more) {\n:root {");
    expect(css).toContain(`--border: ${ARC_CONTRAST_LIGHT.border ?? ""};`);
    expect(arcThemeValues({ base: neutralTheme, contrast: "system" }).light.border).not.toBe(
      ARC_CONTRAST_LIGHT.border,
    );
  });
});

test("carries a second, emphasized curve beside the standard one", () => {
  const { light } = arcThemeValues({ base: neutralTheme });
  expect(light["ease-standard"]).toBeDefined();
  expect(light["ease-emphasized"]).toMatch(/^cubic-bezier\(/);
});
