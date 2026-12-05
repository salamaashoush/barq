import { registerCss } from "@barqjs/css";
import {
  DERIVED_TOKENS,
  type ThemeSelection,
  type ThemeTokens,
  themeValues,
} from "@barqjs/ui/theme";

import {
  ARC_CONTRAST_DARK,
  ARC_CONTRAST_LIGHT,
  ARC_DARK,
  ARC_LIGHT,
  DENSITY,
  type Density,
  SCALE,
  type Scale,
} from "./tokens.ts";

export {
  ARC_CONTRAST_DARK,
  ARC_CONTRAST_LIGHT,
  ARC_DARK,
  ARC_LIGHT,
  DENSITIES,
  DENSITY,
  SCALE,
  SCALES,
  TONES,
  arc,
  tone,
  type Density,
  type Scale,
  type Tone,
} from "./tokens.ts";

export interface ArcThemeTokens {
  readonly light?: ThemeTokens;
  readonly dark?: ThemeTokens;
}

export interface ArcThemeSelection extends ThemeSelection {
  /**
   * Tokens over everything else, light and dark: arc's own (`success`,
   * `link`, `z-toast`), `@barqjs/ui`'s (`primary`, `radius`), or an app's
   * brand under names of its own (`brand`, `brand-ink`). The dark set falls
   * back to the light one for a token it does not name, which is what a
   * radius or a duration wants.
   */
  readonly tokens?: ArcThemeTokens;
  /**
   * The room the whole scope takes. A region of its own takes another with
   * `data-density="compact"` (or `comfortable`, `spacious`) on any element.
   * @default "comfortable"
   */
  readonly density?: Density;
  /**
   * The size of interface text: `ide` for an editor's chrome. A region of its
   * own takes another with `data-scale="ide"` (or `default`) on any element.
   * @default "default"
   */
  readonly scale?: Scale;
  /**
   * The high-contrast token set: always (`"high"`), or while the reader's
   * system asks for more contrast (`"system"`). Left out, neither.
   */
  readonly contrast?: "high" | "system";
}

export interface ArcThemeValues {
  light: ThemeTokens;
  dark: ThemeTokens;
}

/** Every token a selection comes to, light and dark: ui's, then arc's, then the app's. */
export function arcThemeValues(selection: ArcThemeSelection): ArcThemeValues {
  const base = themeValues(selection);
  const high = selection.contrast === "high";
  const light = {
    ...base.light,
    ...ARC_LIGHT,
    ...(selection.density === undefined ? {} : DENSITY[selection.density]),
    ...(selection.scale === undefined ? {} : SCALE[selection.scale]),
    ...(selection.radius === undefined ? {} : { radius: selection.radius }),
    ...selection.tokens?.light,
    ...(high ? ARC_CONTRAST_LIGHT : {}),
  };
  const dark = {
    ...base.dark,
    ...ARC_DARK,
    ...selection.tokens?.dark,
    ...(high ? ARC_CONTRAST_DARK : {}),
  };
  return { light, dark };
}

function block(tokens: ThemeTokens): string {
  return Object.entries(tokens)
    .map(([name, value]) => `  --${name}: ${value};`)
    .join("\n");
}

/**
 * The theme as CSS, in `@layer barq.theme`, so an app's own unlayered
 * declarations still win.
 *
 * A token the dark set does not name keeps its light value through the
 * cascade, so only the colours are written twice.
 */
/**
 * Applies `compose` to each selector of a list (`":host, .panel"`) and joins
 * the results, so a descendant or a compound built from a scope reaches every
 * selector in it, not only the first and the last.
 */
function eachSelector(list: string, compose: (selector: string) => string): string {
  const selectors: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const ch = list[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) {
      selectors.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  selectors.push(list.slice(start).trim());
  return selectors.map(compose).join(", ");
}

/** A rule per value of `attribute` for a region marked with it, under `scope`. */
function regionCss(
  attribute: string,
  table: Readonly<Record<string, ThemeTokens>>,
  scope: string,
): string {
  return Object.entries(table)
    .map(
      ([name, tokens]) =>
        `${scope === ":root" ? `[${attribute}="${name}"]` : eachSelector(scope, (one) => `${one} [${attribute}="${name}"]`)} {\n${block(tokens)}\n}`,
    )
    .join("\n");
}

/**
 * Density as CSS: the scope's own when one is chosen, and a rule per density
 * for a region marked `data-density`, in `@layer barq.theme`.
 */
export function arcDensityCss(density?: Density, scope = ":root"): string {
  const own = density === undefined ? "" : `${scope} {\n${block(DENSITY[density])}\n}\n`;
  return `${own}${regionCss("data-density", DENSITY, scope)}`;
}

export function arcThemeCss(selection: ArcThemeSelection): string {
  const scope = selection.scope ?? ":root";
  const darkAsked = selection.dark ?? ".dark";
  const { light, dark } = arcThemeValues(selection);
  const darkSelector =
    darkAsked === "media"
      ? undefined
      : scope === ":root"
        ? darkAsked
        : eachSelector(scope, (one) => `${darkAsked} ${one}, ${one}${darkAsked}`);
  function inDark(tokens: ThemeTokens): string {
    return darkSelector === undefined
      ? `@media (prefers-color-scheme: dark) {\n  ${scope} {\n${block(tokens)}\n  }\n}`
      : `${darkSelector} {\n${block(tokens)}\n}`;
  }
  const contrast =
    selection.contrast === "system"
      ? `\n@media (prefers-contrast: more) {\n${scope} {\n${block(ARC_CONTRAST_LIGHT)}\n}\n${inDark(ARC_CONTRAST_DARK)}\n}`
      : "";
  // Under a scope of its own, the tokens written in terms of the ones it sets.
  const own = scope === ":root" ? light : { ...DERIVED_TOKENS, ...light };
  return `@layer barq.theme {\n${scope} {\n${block(own)}\n}\n${inDark(dark)}\n${arcDensityCss(undefined, scope)}\n${regionCss("data-scale", SCALE, scope)}${contrast}\n}`;
}

/** Put the theme on the page, replacing one installed before for the same scope. */
export function installArcTheme(selection: ArcThemeSelection): void {
  const scope = selection.scope ?? ":root";
  registerCss(
    scope === ":root" ? "barq-arc:theme" : `barq-arc:theme:${scope}`,
    arcThemeCss(selection),
  );
}

/** Density alone, for a page whose theme is installed some other way. */
export function installArcDensity(density: Density): void {
  registerCss("barq-arc:density", `@layer barq.theme {\n${arcDensityCss(density)}\n}`);
}
