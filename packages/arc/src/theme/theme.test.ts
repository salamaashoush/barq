import { describe, expect, test } from "bun:test";
import { neutralTheme } from "@barqjs/ui/theme";

import {
  ARC_CONTRAST_DARK,
  ARC_CONTRAST_LIGHT,
  DENSITIES,
  DENSITY,
  SCALE,
  SCALES,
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

describe("scale", () => {
  test("ide sets 13px interface text on an 18px line, and leaves secondary text at 12px", () => {
    const { light } = arcThemeValues({ base: neutralTheme, scale: "ide" });
    expect(light["text-sm"]).toBe("0.8125rem");
    expect(light["text-sm--line-height"]).toBe("calc(1.125 / 0.8125)");
    expect(light["text-xs"]).toBeUndefined();
    expect(arcThemeValues({ base: neutralTheme }).light["text-sm"]).toBeUndefined();
  });

  test("ide sets a heading at 14px and a title at 16px, and takes the blur from behind a dialog", () => {
    const { light } = arcThemeValues({ base: neutralTheme, scale: "ide" });
    expect(light["text-lg"]).toBe("0.875rem");
    expect(light["text-xl"]).toBe("0.875rem");
    expect(light["text-2xl"]).toBe("1rem");
    expect(light["blur-xs"]).toBe("0px");
    expect(arcThemeValues({ base: neutralTheme }).light["blur-xs"]).not.toBe("0px");
  });

  test("a scoped theme's radius reaches the corners derived from it", () => {
    const css = arcThemeCss({ base: neutralTheme, scope: ".island", radius: "1rem" });
    expect(css).toContain("--radius: 1rem;");
    expect(css).toContain("--radius-xl: calc(var(--radius) * 1.4);");
    expect(arcThemeCss({ base: neutralTheme, radius: "1rem" })).not.toContain(
      "--radius-xl: calc(var(--radius) * 1.4);",
    );
    const ide = arcThemeCss({ base: neutralTheme, scope: ".island", scale: "ide" });
    expect(ide.indexOf("--radius-xl: calc(var(--radius) * 2);")).toBeGreaterThan(-1);
    expect(ide).not.toContain("--radius-xl: calc(var(--radius) * 1.4);");
  });

  test("ide makes a floating list's row six steps, and a region back at default eight", () => {
    expect(arcThemeValues({ base: neutralTheme, scale: "ide" }).light["list-row-steps"]).toBe("6");
    expect(SCALE.default["list-row-steps"]).toBe("8");
    expect(arcThemeCss({ base: neutralTheme })).toContain("--list-row-steps: 8;");
  });

  test("ide leaves the step to the density, and gives controls one corner and overlays another", () => {
    const { light } = arcThemeValues({ base: neutralTheme, density: "compact", scale: "ide" });
    expect(light.spacing).toBe(DENSITY.compact.spacing);
    expect(SCALE.ide.spacing).toBeUndefined();
    expect(light.radius).toBe("0.25rem");
    for (const step of ["radius-xs", "radius-sm", "radius-md"]) {
      expect(light[step]).toBe("var(--radius)");
    }
    for (const step of ["radius-xl", "radius-2xl", "radius-4xl"]) {
      expect(light[step]).toBe("calc(var(--radius) * 2)");
    }
  });

  test("touch raises the target, the interface text and the step, for a panel read at arm's length", () => {
    const { light } = arcThemeValues({ base: neutralTheme, density: "compact", scale: "touch" });
    expect(light["touch-target"]).toBe("3rem");
    expect(light["text-sm"]).toBe("1rem");
    expect(light.spacing).toBe("0.3rem");
    // A region at another scale inside a touch panel takes ui's 44px back.
    for (const name of SCALES.filter((one) => one !== "touch")) {
      expect(SCALE[name]["touch-target"]).toBe("2.75rem");
    }
  });

  test("ide keeps a corner the theme names", () => {
    const { light } = arcThemeValues({ base: neutralTheme, radius: "0.375rem", scale: "ide" });
    expect(light.radius).toBe("0.375rem");
  });

  test("gives way to a token the app names itself", () => {
    const { light } = arcThemeValues({
      base: neutralTheme,
      scale: "ide",
      tokens: { light: { "text-sm": "0.75rem" } },
    });
    expect(light["text-sm"]).toBe("0.75rem");
  });

  test("a region marked with a scale computes its text size, and its neighbour the other", () => {
    const css = arcThemeCss({ base: neutralTheme, scale: "ide" });
    for (const name of SCALES) {
      expect(css).toContain(`[data-scale="${name}"] {\n  --text-sm: ${SCALE[name]["text-sm"]};`);
    }
    expect(arcThemeCss({ base: neutralTheme, scope: ".panel" })).toContain(
      '.panel [data-scale="ide"] {',
    );
    const style = document.createElement("style");
    style.textContent = css.slice(css.indexOf("\n") + 1, css.lastIndexOf("}"));
    const page = document.createElement("div");
    page.innerHTML = '<section data-scale="default"></section><section data-scale="ide"></section>';
    document.head.append(style);
    document.body.append(page);
    try {
      const [plain, ide] = [...page.children].map((element) =>
        getComputedStyle(element).getPropertyValue("--text-sm").trim(),
      );
      expect(plain).toBe("0.875rem");
      expect(ide).toBe("0.8125rem");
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

test("carries the meter track, light and dark", () => {
  const { light, dark } = arcThemeValues({ base: neutralTheme });
  expect(light["meter-track"]).toBe("var(--border)");
  expect(dark["meter-track"]).toBe("color-mix(in oklab, var(--foreground) 18%, transparent)");
});

test("carries a second, emphasized curve beside the standard one", () => {
  const { light } = arcThemeValues({ base: neutralTheme });
  expect(light["ease-standard"]).toBeDefined();
  expect(light["ease-emphasized"]).toMatch(/^cubic-bezier\(/);
});
