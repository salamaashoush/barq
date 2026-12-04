/**
 * The design system being configured, in the URL.
 *
 * shadcn's `/create` keeps its choices in the query string, and the reason is
 * not tidiness: it is what makes a configuration a LINK. Somebody picks a base,
 * a theme and a radius, copies the address bar, and the person who opens it
 * sees the same page. State in a signal alone cannot be sent to anyone.
 *
 * `replaceState` rather than `pushState`, because every picker would otherwise
 * put an entry in the history and Back would walk one token at a time.
 *
 * THE STYLE AND THE THEME ARE SCOPED TO THE PREVIEW, which is the one decision
 * here that is not upstream's spelling of it. Upstream renders the preview in
 * an `<iframe>` and the customizer outside it, so the configurator is never
 * touched by what is being configured. This gallery renders in place, and
 * putting `style-<name>` on `<html>` made the configurator restyle ITSELF: the
 * style changes a menu item's font size, the item resizes under the pointer,
 * the pointer is now over a different item, that item's style applies, and the
 * two swap forever. A feedback loop, not a slow update. The style class and the
 * chosen theme go on the preview element; the page and the customizer keep a
 * fixed theme of their own, which is what the iframe was buying.
 */

import {
  createContext,
  createEffect,
  createSignal,
  onCleanup,
  useContext,
  type Accessor,
} from "@barqjs/core";
import { useLocation } from "@barqjs/router";
import {
  findTheme,
  installTheme,
  neutralTheme,
  blueTheme,
  type ThemeDefinition,
  type ThemeSelection,
} from "@barqjs/ui";

import {
  BASE_COLORS,
  CHART_COLORS,
  FONTS,
  HEADING_FONTS,
  MONO,
  RADII,
  STYLES,
  THEMES,
  type Option,
} from "./options.ts";
import { previewOverride } from "./preview-override.ts";

export interface Params {
  readonly style: string;
  readonly baseColor: string;
  readonly theme: string;
  readonly chartColor: string;
  readonly radius: string;
  readonly font: string;
  readonly fontHeading: string;
  readonly mono: string;
  readonly dark: boolean;
  /** The preview's direction. The page around it stays left to right. */
  readonly rtl: boolean;
  /**
   * Which composition the preview shows, by upstream's registry name.
   *
   * `item` in their `search-params.ts`, and `shallow: true` there: it belongs
   * in the URL, so "look at this in this theme" is a link, but it is not the
   * page. A block is a page — `/blocks/dashboard-01` — and this is the flip
   * between two whole-application previews while you configure one.
   */
  readonly item: string;
}

/**
 * shadcn's own `DEFAULT_CONFIG`, in this package's spelling.
 *
 * `registry/config.ts` upstream: style `nova`, base and theme `neutral`, the
 * chart ramp the theme's own, radius default. Opening this site with no search
 * string therefore shows what opening theirs shows, which is the point of a
 * replacement rather than a gallery.
 *
 * The chart ramp is `blue`, which is what their SITE draws with:
 * `app/globals.css` overrides `--chart-1` to `--color-blue-300` through
 * `--color-blue-800`, and the greyscale ramp `registry/base-colors.ts` gives
 * `neutral` is what a consumer's own app starts from. This is the site.
 *
 * `font` is Geist, which is what `lib/fonts.ts` loads for the site itself.
 * Bundled rather than fetched, so it works offline and cannot half-load.
 */
export const DEFAULTS: Params = {
  style: "nova",
  baseColor: "neutral",
  theme: "none",
  chartColor: "none",
  radius: "none",
  font: "geist",
  fontHeading: "inherit",
  mono: "geist-mono",
  dark: false,
  rtl: false,
  item: "preview-02",
};

/** `"none"` is a choice, so it needs a key; the selection turns it back into absence. */
export const NONE = "none";

/** The heading font that is whatever the body font is, which is shadcn's default. */
export const INHERIT = "inherit";

/**
 * The element the style and the chosen theme are scoped to.
 *
 * A selector rather than a class, because `installTheme` takes one and the
 * element already carries the name for its own sake.
 */
export const PREVIEW_SCOPE = '[data-slot="preview"]';

/**
 * The front page's card panel, which upstream marks `theme-neutral`.
 *
 * Its charts are the greyscale ramp `base-colors.ts` gives `neutral`, not the
 * blue the site around it draws with. A wall of cards is showing SHAPE — the
 * radius, the spacing, the type — and five accent colours competing across
 * twenty cards is noise over the thing being shown.
 */
export const DEMO_SCOPE = '[data-slot="demo"]';

const DARK_STORAGE_KEY = "barq-ui-dark";

function storedDark(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    return localStorage.getItem(DARK_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function persistDark(dark: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(DARK_STORAGE_KEY, dark ? "1" : "0");
  } catch {
    // Ignore storage errors in restricted contexts.
  }
}

function initialParams(search: string): Params {
  const effectiveSearch =
    search !== "" ? search : typeof location !== "undefined" ? location.search : "";
  const parsed = read(effectiveSearch);
  if (typeof window === "undefined") return parsed;
  const rawDark = new URLSearchParams(effectiveSearch).get("dark");
  if (rawDark === null && storedDark()) {
    return { ...parsed, dark: true };
  }
  return parsed;
}

function oneOf(options: readonly Option[], value: string | null, fallback: string): string {
  if (value === null) return fallback;
  return options.some((option) => option.value === value) ? value : fallback;
}

/**
 * A URL is somebody else's input, so nothing in it is trusted. An unknown base
 * falls back rather than throwing: a link with a typo should still open.
 */
export function read(search: string): Params {
  const query = new URLSearchParams(search);
  return {
    style: oneOf(STYLES, query.get("style"), DEFAULTS.style),
    baseColor: oneOf(BASE_COLORS, query.get("baseColor"), DEFAULTS.baseColor),
    theme: oneOf(THEMES, query.get("theme"), DEFAULTS.theme),
    chartColor: oneOf(CHART_COLORS, query.get("chartColor"), DEFAULTS.chartColor),
    radius: oneOf(RADII, query.get("radius"), DEFAULTS.radius),
    font: oneOf(FONTS, query.get("font"), DEFAULTS.font),
    fontHeading: oneOf(HEADING_FONTS, query.get("fontHeading"), DEFAULTS.fontHeading),
    mono: oneOf(MONO, query.get("mono"), DEFAULTS.mono),
    dark: query.get("dark") === "1",
    rtl: query.get("rtl") === "1",
    item: query.get("item") ?? DEFAULTS.item,
  };
}

const KEYS = [
  "style",
  "baseColor",
  "theme",
  "chartColor",
  "radius",
  "font",
  "fontHeading",
  "mono",
] as const;

/** Only what differs from the default, so a shared link is short and readable. */
export function write(params: Params): string {
  const query = new URLSearchParams();
  for (const key of KEYS) {
    if (params[key] !== DEFAULTS[key]) query.set(key, params[key]);
  }
  if (params.dark) query.set("dark", "1");
  if (params.rtl) query.set("rtl", "1");
  if (params.item !== DEFAULTS.item) query.set("item", params.item);
  const text = query.toString();
  return text === "" ? "" : `?${text}`;
}

function stackOf(options: readonly Option[], value: string): string | undefined {
  return options.find((option) => option.value === value)?.css;
}

/**
 * The radius a style has already decided, which is `lyra` and only `lyra`.
 *
 * Upstream's `effectiveRadius` is `style === "lyra" ? "none" : radius`, while
 * its picker locks for `sera` too — the control says None there and the token
 * keeps whatever it had, because sera's own stylesheet overrules it anyway.
 * Copied as it is rather than tidied: matching the inconsistency is what makes
 * the two pages the same page.
 */
function radiusFor(params: Params): string {
  return params.style === "lyra" ? "0" : params.radius;
}

/** The selection `installTheme` and the copy-out both read. */

/** A theme the configurator offers, by the name its query parameter holds. It offers every one, so it bundles every one. */
function named(name: string): ThemeDefinition {
  const found = findTheme(name);
  if (found === undefined) throw new Error(`no theme named "${name}"`);
  return found;
}

export function selectionOf(params: Params): ThemeSelection {
  const sans = stackOf(FONTS, params.font);
  const mono = stackOf(MONO, params.mono);
  // `inherit` is the absence of a heading font rather than a font called
  // inherit, so it contributes nothing and `--font-heading` falls back to sans.
  const heading =
    params.fontHeading === INHERIT ? undefined : stackOf(HEADING_FONTS, params.fontHeading);
  const fonts = {
    ...(sans === undefined ? {} : { sans }),
    ...(mono === undefined ? {} : { mono }),
    ...(heading === undefined ? {} : { heading }),
  };
  // When Chart Color is left on "Theme's own" (`none`):
  // - if an accent Theme is chosen, let that Theme's own chart ramp shine;
  // - if both Theme and Chart Color are `none` with default neutral base,
  //   use the site's clean blue chart ramp.
  const chart =
    params.chartColor !== NONE
      ? named(params.chartColor)
      : params.theme === NONE && params.baseColor === DEFAULTS.baseColor
        ? blueTheme
        : undefined;
  return {
    base: named(params.baseColor),
    ...(params.theme === NONE ? {} : { accent: named(params.theme) }),
    ...(chart === undefined ? {} : { chart }),
    ...(radiusFor(params) === NONE ? {} : { radius: radiusFor(params) }),
    ...(Object.keys(fonts).length === 0 ? {} : { fonts }),
  };
}

/**
 * The `barq-ui init` that reproduces what is on the screen.
 *
 * A configurator that only shows colours leaves the reader to translate them,
 * and the translation is the part that goes wrong. Only what differs from the
 * default is named, so the command is as short as the choice was.
 */
export function commandFor(params: Params): string {
  const flags: string[] = [];
  for (const [flag, key] of [
    ["--style", "style"],
    ["--theme", "baseColor"],
    ["--accent", "theme"],
    ["--radius", "radius"],
  ] as const) {
    const value = params[key];
    if (value !== DEFAULTS[key] && value !== NONE) flags.push(`${flag} ${value}`);
  }
  return `bunx @barqjs/ui-cli init${flags.length === 0 ? "" : " "}${flags.join(" ")}`;
}

export interface Design {
  /** What is committed: what the URL holds and what a copied link reproduces. */
  readonly params: Accessor<Params>;
  /** The committed choice with whatever is being hovered on top, which is what the preview wears. */
  readonly previewed: Accessor<Params>;
  /** The committed choice, which goes in the URL. */
  set(next: Partial<Params>): void;
  /**
   * A choice being HOVERED, applied to the preview and not to the URL.
   *
   * shadcn previews on hover for a reason worth keeping: choosing a colour
   * scheme is comparing, and a list you have to click through and undo is a
   * different task from one you sweep.
   */
  preview(next: Partial<Params>): void;
  /** Instantly, because reverting must not lag. */
  clearPreview(): void;
  reset(): void;
  /** The element the style and the theme are scoped to. */
  wear(element: HTMLElement | null): void;
  /** Which composition the preview shows, and the flip between them. */
  readonly item: Accessor<string>;
  setItem(next: string): void;
}

/**
 * The eight stylesheets, one chunk each, fetched on demand.
 *
 * `import.meta.glob` gives Vite a chunk per file, so opening the page costs one
 * style rather than eight. Module scope rather than inside `design()`, because
 * the SITE loads them too now and two `loaded` sets would fetch each sheet
 * twice.
 */
const SHEETS = import.meta.glob("../../ui/styles/*.css");
// `nova.css` is statically imported from `__root.tsx` so `/create` arrives
// already styled on frame 1 without an async stylesheet jolt.
const LOADED = new Set<string>(["nova"]);

export function markLoadedStyle(name: string): void {
  LOADED.add(name);
}

/** `style-<name>` on one element, and every other style's class off it. */
function markStyle(element: HTMLElement, name: string): void {
  for (const each of STYLES) {
    if (each.value === NONE) continue;
    element.classList.toggle(`style-${each.value}`, each.value === name);
  }
}

/**
 * Put a style on an element, fetching its sheet first if this is the first ask.
 *
 * `still` is what stops a race applying a stale choice: the sheet is in flight
 * for a beat, and the pointer may have moved on to another style by the time it
 * lands. `none` names no stylesheet, so it takes the class OFF rather than
 * adding a `style-none` that selects nothing and reads as a real choice in
 * devtools.
 */
export function wearStyleOn(element: HTMLElement | null, name: string, still: () => boolean): void {
  if (element === null) return;
  if (
    name !== NONE &&
    !LOADED.has(name) &&
    typeof document !== "undefined" &&
    document.querySelector(`link[data-barq-boot-style="${name}"]`) !== null
  ) {
    LOADED.add(name);
  }
  if (name === NONE || LOADED.has(name)) {
    markStyle(element, name);
    return;
  }
  const load = SHEETS[`../../ui/styles/${name}.css`];
  if (load === undefined) return;
  void load().then(() => {
    LOADED.add(name);
    if (still()) markStyle(element, name);
  });
}

function clearBootTheme(): void {
  if (typeof document === "undefined") return;
  document.getElementById("barq-boot-theme")?.remove();
}

export interface SiteParams {
  params: Accessor<Params>;
  set(next: Partial<Params>): void;
  reset(): void;
}

export const SiteContext = createContext<SiteParams | null>(null);

/** Read the single shared site params installed by `SiteLayout`. */
export function useSite(): SiteParams {
  const ctx = useContext(SiteContext)();
  if (ctx !== null) return ctx;
  return installSite();
}

export function installSite(): SiteParams {
  const here = useLocation();
  const [current, setCurrent] = createSignal<Params>(initialParams(here().search));

  function isCustomized(now: Params): boolean {
    return (
      now.baseColor !== DEFAULTS.baseColor ||
      now.theme !== DEFAULTS.theme ||
      now.chartColor !== DEFAULTS.chartColor ||
      now.radius !== DEFAULTS.radius ||
      now.font !== DEFAULTS.font ||
      now.fontHeading !== DEFAULTS.fontHeading ||
      now.mono !== DEFAULTS.mono
    );
  }

  let hadCustomRoot = false;

  function apply(now: Params): void {
    if (typeof document === "undefined") return;
    const onCreate = here().pathname === "/create";
    // Outside `/create`, the gallery wears whatever theme/colors the user
    // configured. At defaults, `src/theme.ts` is already compiled into `<head>`
    // so avoid rewriting `:root` during hydration.
    if (onCreate) {
      if (hadCustomRoot) {
        installTheme({ base: neutralTheme, chart: blueTheme });
        installTheme({ base: neutralTheme, scope: DEMO_SCOPE });
        hadCustomRoot = false;
      }
    } else if (isCustomized(now)) {
      installTheme(selectionOf(now));
      installTheme({ ...selectionOf(now), scope: DEMO_SCOPE });
      clearBootTheme();
      hadCustomRoot = true;
    } else if (hadCustomRoot) {
      installTheme({ base: neutralTheme, chart: blueTheme });
      installTheme({ base: neutralTheme, scope: DEMO_SCOPE });
      clearBootTheme();
      hadCustomRoot = false;
    } else {
      clearBootTheme();
    }
    document.documentElement.classList.toggle("dark", now.dark);
    document.documentElement.style.colorScheme = now.dark ? "dark" : "light";
    const main = document.querySelector<HTMLElement>("main");
    if (main !== null) {
      const targetStyle = onCreate || now.style === DEFAULTS.style ? NONE : now.style;
      wearStyleOn(main, targetStyle, () => current().style === now.style);
    }
  }

  function writeUrl(now: Params): void {
    if (typeof history !== "undefined") {
      history.replaceState(null, "", `${location.pathname}${write(now)}`);
    }
  }

  createEffect(
    () => [current(), here().pathname] as const,
    ([now]) => apply(now),
  );

  // Sync on real route navigations: if the incoming URL explicitly carries
  // query params (e.g. a shared link or Back/Forward), adopt them; otherwise
  // preserve the user's current theme/dark state into the new route's URL.
  let lastPath = here().pathname;
  let lastSearch = here().search;
  createEffect(
    () => [here().pathname, here().search] as const,
    ([path, search]) => {
      if (path === lastPath && search === lastSearch) return;
      const searchChanged = search !== lastSearch;
      lastPath = path;
      lastSearch = search;
      if (searchChanged && search !== "") {
        const next = read(search);
        setCurrent((prev) => (write(next) === write(prev) ? prev : next));
      } else {
        const desired = write(current());
        if (desired !== "" && typeof location !== "undefined" && location.search !== desired) {
          writeUrl(current());
        }
      }
    },
  );

  if (typeof window !== "undefined") {
    function onPopState(): void {
      setCurrent(initialParams(location.search));
    }
    window.addEventListener("popstate", onPopState);
    onCleanup(() => window.removeEventListener("popstate", onPopState));
  }

  return {
    params: current,
    set(next) {
      const now = setCurrent((prev) => ({ ...prev, ...next }));
      if (next.dark !== undefined) persistDark(now.dark);
      writeUrl(now);
    },
    reset() {
      const now = setCurrent((prev) => ({ ...DEFAULTS, dark: prev.dark }));
      writeUrl(now);
    },
  };
}

export function design(): Design {
  const shared = useContext(SiteContext)();
  const local =
    shared === null
      ? createSignal<Params>(initialParams(typeof location === "undefined" ? "" : location.search))
      : null;

  function committed(): Params {
    return shared !== null ? shared.params() : local![0]();
  }

  const hovered = previewOverride<Params>();
  function previewed(): Params {
    return { ...committed(), ...hovered.value() };
  }

  let host: HTMLElement | null = null;

  function wearStyle(name: string): void {
    wearStyleOn(host, name, () => previewed().style === name);
  }

  function themePreview(now: Params): void {
    if (typeof document === "undefined") return;
    installTheme({ ...selectionOf(now), scope: PREVIEW_SCOPE });
    clearBootTheme();
  }

  function apply(now: Params): void {
    themePreview(now);
    host?.classList.toggle("dark", now.dark);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", now.dark);
      document.documentElement.style.colorScheme = now.dark ? "dark" : "light";
    }
    wearStyle(now.style);
  }

  themePreview(previewed());
  createEffect(previewed, apply);

  function writeUrl(now: Params): void {
    if (typeof history === "undefined") return;
    history.replaceState(null, "", `${location.pathname}${write(now)}`);
  }

  if (shared === null && typeof window !== "undefined") {
    function onPopState(): void {
      local![1](read(location.search));
    }
    window.addEventListener("popstate", onPopState);
    onCleanup(() => window.removeEventListener("popstate", onPopState));
  }

  return {
    params: committed,
    previewed,
    set(next) {
      hovered.clear();
      if (shared !== null) {
        shared.set(next);
      } else {
        const now = local![1]((prev) => ({ ...prev, ...next }));
        writeUrl(now);
      }
    },
    preview(next) {
      hovered.set(next);
    },
    clearPreview() {
      hovered.clear();
    },
    item: () => committed().item,
    setItem(next) {
      if (shared !== null) {
        shared.set({ item: next });
      } else {
        writeUrl(local![1]((prev) => ({ ...prev, item: next })));
      }
    },
    reset() {
      hovered.clear();
      if (shared !== null) {
        shared.reset();
      } else {
        local![1](DEFAULTS);
        if (typeof history !== "undefined") history.replaceState(null, "", location.pathname);
      }
    },
    wear(element) {
      host = element;
      apply(previewed());
    },
  };
}
