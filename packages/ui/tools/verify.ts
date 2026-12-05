/**
 * Every rule shadcn's class lists produce, checked against what this package
 * ships.
 *
 * `transcribe.ts` turns a class list into CSS; this runs the same translation
 * over every entry in `specs/` and asserts each declaration it produces is
 * somewhere in the stylesheet the components register. A rule that was never
 * pasted, one lost to an edit, and one whose value drifted all look the same
 * from the outside — the component is simply missing part of the look — and
 * none of them fails a test that asserts on the rules it knows about.
 *
 * ```
 * bun run tools/verify.ts            # every spec
 * bun run tools/verify.ts button     # one
 * ```
 *
 * Deliberate divergences are listed in `ALLOWED`, each with the reason. That
 * list is the whole record of where this package does not match upstream.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { byCall, canonical, declarations } from "./sheet.ts";
import { createBuilder, parse, translate } from "./css.ts";

/** Where this package deliberately differs, and why. */
const ALLOWED: Record<string, string> = {
  "dialog:dialog-content:display":
    "a flex column rather than a grid, with a height limit, so a `DialogBody` " +
    "shrinks and scrolls between the header and the footer. Upstream's grid " +
    "has no limit, and a dialog taller than the screen put its footer out of " +
    "reach",
  "resizable:resizable-handle:cursor":
    "upstream's class list says `aria-disabled:cursor-default`, but " +
    "react-resizable-panels 4.24.1 writes `cursor: not-allowed` inline on a " +
    "disabled separator (unless its group sets `disableCursor`), and an inline " +
    "style beats every class, so a disabled handle shows `not-allowed` there",
  "card:card-action:grid-row":
    "upstream writes `row-span-2 row-start-1`, a `grid-row` shorthand and then " +
    "`grid-row-start`, and relies on Tailwind printing the first before the " +
    "second. An atom is printed where its first use stands, so here that order " +
    "is not fixed (BARQ032). The two longhands the pair computes to are written " +
    "instead: `grid-row-start: 1` and `grid-row-end: span 2`",
  "slider:slider-track:overflow":
    "the thumb is a CHILD of the track here, so `overflow: hidden` clipped a " +
    "12px thumb down to the track's 4px. Upstream's thumb is a SIBLING and the " +
    "rule is there to clip its `<SliderRange>` to the rounded ends; the fill " +
    "is a gradient the track paints here and needs no clipping",
  "sidebar:sidebar-container:height":
    "`inset-block: 0` already says as tall as my containing block, and for a " +
    "fixed element with no contained ancestor that IS the viewport — so the " +
    "two agree wherever `h-svh` was right. Inside anything establishing a " +
    "containing block for fixed descendants, a viewport unit is the one thing " +
    "containment cannot redirect, and the sidebar came out a window tall in a " +
    "shorter panel with its footer below the fold",
  "chart:chart:aspect-ratio":
    "the scene is drawn by TanStack Charts, not Recharts. Every rule in " +
    "upstream's class list past `flex text-xs` selects a `.recharts-*` class " +
    "that no element here carries, and the aspect ratio is the container's " +
    "own decision rather than the chart's",
  "chart:chart:justify-content": "as above",
  "chart:chart:fill": "as above",
  "chart:chart:stroke": "as above",
  "chart:chart:outline-style": "as above",
  "chart:chart:--ui-outline-style": "as above",
  "chart:chart-grid-line:stroke":
    "the scene is drawn by TanStack Charts and a node's paint arrives as a " +
    "presentation attribute rather than a class, so the token reaches the " +
    'element as `stroke="var(--foreground)"` (since TanStack Charts applies ' +
    "`strokeOpacity: 0.11`, using `--border` double-attenuated gridlines to " +
    "1.02:1 in dark mode)",
  "chart:chart-axis-label:fill": 'as above, as `fill="var(--muted-foreground)"`',
  "navigation-menu:navigation-menu-viewport:height":
    "`--radix-navigation-menu-viewport-height` is measured and written by " +
    "Radix's own script. This component measures the open panel itself and " +
    "publishes `--barq-viewport-height` and `--barq-viewport-width`, which is " +
    "the same two numbers under this package's names",
  "navigation-menu:navigation-menu-viewport:width": "as above",
  "scroll-area:scroll-area-viewport:width":
    "there is no viewport, no scrollbar and no thumb: this is the NATIVE " +
    "scroller with `scrollbar-color` on it, which did not exist when Radix's " +
    "component was written. The component states the trade — a native " +
    "scrollbar cannot overlay content or fade out — and `tools/styles.ts` " +
    "names the two scrollbar slots as deliberate for the same reason",
  "scroll-area:scroll-area-viewport:height": "as above",
  "scroll-area:scroll-area-viewport:border-radius": "as above",
  "scroll-area:scroll-area-scrollbar:padding": "as above",
  "scroll-area:scroll-area-scrollbar:transition-property": "as above",
  "scroll-area:scroll-area-scrollbar:-webkit-user-select": "as above",
  "scroll-area:scroll-area-scrollbar:user-select": "as above",
  "scroll-area:scroll-area-scrollbar:height": "as above",
  "scroll-area:scroll-area-scrollbar:border-top-color": "as above",
  "scroll-area:scroll-area-scrollbar:width": "as above",
  "scroll-area:scroll-area-scrollbar:border-left-color": "as above",
  "scroll-area:scroll-area-thumb:flex": "as above",
  "slider:slider-range:height":
    "there is no `<SliderRange>` element. `@barqjs/aria`'s track renders one " +
    "child per THUMB and nothing to be a range, and it does not need one: the " +
    "start and end are two custom properties, so the fill is a gradient the " +
    "TRACK paints. `slider.tsx` says so where the gradient is written",
  "slider:slider-range:width": "as above",
  "slider:slider-thumb:position":
    "the thumb is a CHILD of the track here rather than a sibling, so it is " +
    "absolutely positioned against the track — `position: relative` on it " +
    "would put every thumb at the track's start",
  "accordion:accordion-content:animation":
    "`animate-accordion-down` and `-up` read " +
    "`--radix-accordion-content-height`, which Radix's own JavaScript measures " +
    "and writes. This panel collapses with `grid-template-rows: 0fr` to `1fr`, " +
    "which needs no measurement and no script; `tools/base.ts` drops the two " +
    "keyframes for the same reason, since shipping them would ship a " +
    "reference to a library that is not installed",
  "combobox:combobox-content:max-width":
    "the combobox is the one component upstream ships from Base UI rather than " +
    "Radix, so its class list reads Base's `--available-width`, " +
    "`--anchor-width` and `--available-height`. `@barqjs/aria`'s positioner " +
    "writes the same three measurements as `--barq-available-width`, " +
    "`--barq-trigger-width` and `--barq-available-height`",
  "combobox:combobox-content:min-width": "as above, `--barq-trigger-width`",
  "combobox:combobox-list:max-height": "as above, `--barq-available-height`",
  "combobox:combobox-content:position":
    "the panel is a `<Popover>` here rather than a positioner of the " +
    "combobox's own, and the popover is already the containing block its " +
    "children are placed against",
  "combobox:combobox-content:margin":
    "the search row is `<Command>`'s input, not an `<InputGroup>` the combobox " +
    "places inside its panel, so the rules upstream writes ABOUT that group " +
    "belong to the input's own class",
  "combobox:combobox-content:margin-bottom": "as above",
  "combobox:combobox-content:height": "as above",
  "combobox:combobox-content:border-color": "as above",
  "combobox:combobox-content:background-color": "as above",
  "combobox:combobox-content:--ui-shadow": "as above",
  "combobox:input-group-button:display":
    "a rule ABOUT the input group's button, which this combobox does not " +
    "render: the clear control is the chip's own remove button",
  "combobox:combobox-chip-input:min-width":
    "the chips box opens its list from a `<Button>` rather than a bare input, " +
    "so the width belongs to `chipsTrigger`, which carries it",
  "select:select-scroll-up-button:z-index":
    "there are no scroll buttons. Radix needs them because its popper content " +
    "does not scroll; the list here is a real scroller with `overflow-y: auto`, " +
    "and a fake arrow over a native scrollbar is strictly worse than the " +
    "scrollbar. `PORTING.md` records it and `tools/styles.ts` names the two " +
    "slots as deliberate",
  "select:select-scroll-up-button:justify-content": "as above",
  "select:select-scroll-up-button:background-color": "as above",
  "select:select-scroll-down-button:z-index": "as above",
  "select:select-scroll-down-button:justify-content": "as above",
  "select:select-scroll-down-button:background-color": "as above",
  "dropdown-menu:dropdown-menu-content:max-height":
    "`--radix-dropdown-menu-content-available-height` is Radix's name for the " +
    "room the positioner measured; `@barqjs/aria` writes the same number as " +
    "`--barq-available-height`. Same measurement, this package's name",
  "dropdown-menu:dropdown-menu-content:width": "as above, `--barq-trigger-width`",
  "context-menu:context-menu-content:max-height": "as above",
  "menubar:menubar-content:max-height": "as above",
  "menubar:menubar-content:width": "as above",
  "select:select-content:max-height": "as above",
  "combobox:combobox-content:max-height": "as above",
  "combobox:combobox-content:width": "as above",
  "dropdown-menu:dropdown-menu-content:transform-origin":
    "as `popover-content` below, a rule per `data-placement`",
  "dropdown-menu:dropdown-menu-sub-content:transform-origin": "as above",
  "context-menu:context-menu-content:transform-origin": "as above",
  "context-menu:context-menu-sub-content:transform-origin": "as above",
  "menubar:menubar-content:transform-origin": "as above",
  "menubar:menubar-sub-content:transform-origin": "as above",
  "select:select-content:transform-origin": "as above",
  "bubble:bubble-reactions-align-start:left":
    "uses logical `inset-inline-start` instead of physical `left` so reactions align properly in RTL",
  "bubble:bubble-reactions-align-end:right":
    "uses logical `inset-inline-end` instead of physical `right` so reactions align properly in RTL",
  "marker:marker:text-align":
    "uses logical `text-align: start` instead of physical `left` so markers align properly in RTL",
  "marker:marker-variant-separator:margin-right":
    "uses logical `margin-inline-end` instead of physical `margin-right` for RTL support",
  "marker:marker-variant-separator:margin-left":
    "uses logical `margin-inline-start` instead of physical `margin-left` for RTL support",
  "select:select-trigger:padding-block":
    "uses `var(--spacing)` instead of `calc(var(--spacing) * 2)` so 20px line-height text inside a 32px trigger does not clip/truncate",
  "select:select-trigger:display":
    "uses standard `block` + `text-overflow: ellipsis` + `white-space: nowrap` instead of `-webkit-box` line-clamp which falsely truncated unconstrained fit-content labels",
  "select:select-trigger:-webkit-box-orient": "as above",
  "select:select-trigger:-webkit-line-clamp": "as above",
  "sidebar:sidebar-inset:margin-left":
    "uses logical `margin-inline-start` instead of physical `margin-left` so inset sidebars mirror cleanly in RTL",
  "combobox:combobox-content:transform-origin": "as above",
  "popover:popover-content:transform-origin":
    "`origin-(--radix-popover-content-transform-origin)` reads a variable " +
    "Radix's popper writes from its own measurement, and there is no popper " +
    "here to write it. An undefined `var()` is invalid at computed-value time " +
    "and the origin would fall back to `50% 50%`, which scales the panel out " +
    "of its own corner. The origin is a rule per `data-placement` instead, " +
    "which is the same four values Radix computes",
  "hover-card:hover-card-content:transform-origin": "as above, per placement",
  "tooltip:tooltip-content:transform-origin": "as above, per placement",
  "message-scroller:message-scroller-button:transition-duration":
    "`transition-[…]` and `duration-200` set the SAME property, and an atom " +
    "is one declaration: the literal wins and the `var()` form it replaces " +
    "cannot also be present",
  "progress:progress-value:font-variant-numeric":
    "`tabular-nums` composes five numeric features through `--ui-*` variables " +
    "so that two of them can be set by two classes. The value sets one and " +
    "nothing else sets another, so it is written as the literal it computes to",
  "progress:progress-value:--ui-numeric-spacing": "as above",
  "toast:toast-content:transition-duration":
    "as above: `transition-opacity` and `duration-250` set the same property",
  "toast:toast-content:transition-timing-function":
    "as above, for `transition-opacity` and the `ease-[…]` beside it",
  "calendar:calendar-months:gap":
    "uses `calc(var(--spacing) * 6)` (24px) instead of `calc(var(--spacing) * 4)` so multi-month side-by-side grids have clear visual separation",
  "button:button-size-sm:font-size":
    "uses `var(--text-xs)` instead of `0.8rem` to stay on the token scale, which a type scale such as arc's IDE one can then set; 12.8px was a sixth size on screens that use four",
  "toggle:toggle-size-sm:font-size": "as above",
  "calendar:calendar-weekday:font-size":
    "uses `var(--text-xs)` instead of `0.8rem` to stay on the token scale and align cleanly above centered day cells",
  "date-picker:date-range-picker-trigger:width":
    "uses `width: 100%` with `min-width: 15rem` instead of a fixed `300px` so range pickers fill fluid form columns without overflowing narrower containers",
  "slider:slider-thumb:opacity":
    "the slider root already dims at 50% opacity when disabled; dimming the thumb a second time made the white knob translucent and let the track bleed through it",
  "tabs:tabs-trigger:bottom":
    "uses `bottom: -3px` instead of `-5px` so the 2px active underline stays inside the 3px-padded `TabsList` and is never clipped to 1px when horizontal scrolling forces `overflow-y` clipping",
  "checkbox:checkbox:border-radius":
    "scales with `--radius` via `min(calc(var(--radius) * 0.45), 6px)` instead of a hardcoded `4px` so sharp and rounded themes match",
  "switch:switch-thumb:background-color":
    "uses `var(--background)` with a subtle ring/shadow in dark checked state instead of `var(--primary-foreground)`, which blended 1.00:1 into `--card`",
  "input-group:input-group-addon:opacity":
    "the enclosing `InputGroup` already dims once at 50% opacity when disabled; dimming addons again compounded opacity down to 12.5%",
  "popover:popover-content:padding":
    "uses `calc(var(--spacing) * 3.5)` instead of `calc(var(--spacing) * 2.5)` for breathing room around popover headers and controls",
  "tabs:tabs-trigger:background-color":
    "lifts the dark-mode active pill tab to `color-mix(in oklab, var(--foreground) 16%, var(--muted))` with a visible border instead of `var(--input)` at 30% so it clearly stands out from `--muted`",
  "avatar:avatar-badge:--ui-ring-color":
    "uses `var(--ui-surface, var(--arc-surface, var(--background)))` so badge and group cutout rings blend into cards and sunken surfaces as well as the page background",
  "avatar:avatar-group:--ui-ring-color": "as above",
  "avatar:avatar-group-count:--ui-ring-color": "as above",
  "button:button:background-clip":
    "omits `background-clip: padding-box` so solid and subtle fills extend cleanly to the outer border edge without a 1px subpixel hairline gap",
  "calendar:calendar:background-color":
    "uses `var(--card)` with a frame border when standalone and `transparent` inside cards and popovers so the calendar matches its enclosing surface",
  "combobox:combobox-content:transition-duration":
    "removes the stray `transition-duration: 100ms` (with no `transition-property`, which defaulted to `all` and caused `transform` rubber-banding during scroll); enter/exit animations still read `--ui-duration: 100ms`",
  "context-menu:context-menu-content:transition-duration": "as above",
  "context-menu:context-menu-sub-content:transition-duration": "as above",
  "dropdown-menu:dropdown-menu-content:transition-duration": "as above",
  "dropdown-menu:dropdown-menu-sub-content:transition-duration": "as above",
  "hover-card:hover-card-content:transition-duration": "as above",
  "menubar:menubar-content:transition-duration": "as above",
  "menubar:menubar-sub-content:transition-duration": "as above",
  "popover:popover-content:transition-duration": "as above",
  "select:select-content:transition-duration": "as above",
  "date-picker:date-picker-trigger:width":
    "uses `width: 100%` with `min-width: 15rem` instead of a fixed `240px` so date pickers fill fluid form columns without overflowing narrower containers",
  "input:input:background-color":
    "uses `var(--muted)` (mixed at 60% light / 50% dark) with muted text and border on `:disabled` instead of dimming the whole input to 50% opacity, keeping disabled values legible",
  "input:input:opacity": "as above",
  "input-group:input-group:background-color":
    "as `input` above, keeping disabled group backgrounds distinct and legible without double-dimming",
  "input-group:input-group:opacity": "as above",
  "input-otp:input-otp-slot:width":
    "uses `calc(var(--spacing) * 10)` (40px) squares at `var(--text-base)` with an inset focus ring so OTP digits are legible, comfortable to tap, and never clipped by adjacent slots",
  "input-otp:input-otp-slot:height": "as above",
  "input-otp:input-otp-slot:font-size": "as above",
  "input-otp:input-otp-slot:line-height": "as above",
  "input-otp:input-otp-slot:--ui-ring-shadow": "as above",
  "input-otp:input-otp-slot:--ui-ring-color": "as above",
  "navigation-menu:navigation-menu-list:gap":
    "uses `var(--spacing)` between navigation items instead of `0px` so adjacent triggers have breathing room",
  "sonner:toast-close:opacity":
    "keeps the toast dismiss button visible at rest instead of hiding it at `opacity: 0%` so touch and keyboard users can always see how to dismiss a toast",
  "switch:switch:height":
    "uses a 20px (`calc(var(--spacing) * 5)`) track with 2px padding and a 14px thumb instead of 18.4px/16px so the thumb sits optically centered with a crisp border",
  "switch:switch-thumb:width": "as above",
  "switch:switch-thumb:height": "as above",
  "button:button:transition-property":
    "names what a press changes (colours, border, shadow, opacity, translate) " +
    "rather than `transition-all`, which ran a paint transition on every " +
    "property that differed and cost every frame on a small board",
  "toggle:toggle:transition-property": "as above",
  "badge:badge:transition-property": "as above",
  "switch:switch:transition-property": "as above",
  "input-otp:input-otp-slot:transition-property": "as above",
  "accordion:accordion-trigger:transition-property": "as above",
  "tabs:tabs-trigger:transition-property": "as above",
  "navigation-menu:navigation-menu-link:transition-property": "as above",
  "sidebar:sidebar-rail:transition-property": "as above, its background and translate",
  "progress:progress-indicator:transition-property": "as above, `transform`, which moves the fill",
  "button:button:--ui-translate-y":
    "reads `var(--press-nudge, 1px)`, so a page or a key that draws its own " +
    "press sets the token to 0 rather than out-specifying `:active`",
};

/** The literal whose declarations cover most of what the spec asks for. */
function bestMatch(sheet: Map<string, Set<string>>, wanted: readonly string[]): Set<string> {
  let best = new Set<string>();
  let score = -1;
  for (const held of sheet.values()) {
    let overlap = 0;
    for (const decl of wanted) if (held.has(decl)) overlap++;
    if (overlap > score) {
      score = overlap;
      best = held;
    }
  }
  return best;
}

async function main(): Promise<void> {
  const only = process.argv[2];
  const specs = join(import.meta.dir, "../specs");
  const build = await createBuilder();

  const sheet = byCall();

  let checked = 0;
  let missing = 0;

  for (const file of readdirSync(specs).toSorted()) {
    if (!file.endsWith(".json")) continue;
    const name = file.replace(/\.json$/, "");
    if (only !== undefined && only !== name) continue;

    const spec = JSON.parse(readFileSync(join(specs, file), "utf8")) as Record<string, string>;
    for (const [slot, classes] of Object.entries(spec)) {
      const result = await translate(build, classes);
      const wanted = declarations(parse(result.css)).map(canonical);
      const held = bestMatch(sheet, wanted);
      const absent = wanted.filter((decl) => !held.has(decl));
      checked += wanted.length;
      if (absent.length === 0) continue;

      const real = absent.filter((decl) => {
        const property = decl.slice(0, decl.indexOf(":")).trim();
        return ALLOWED[`${name}:${slot}:${property}`] === undefined;
      });
      if (real.length === 0) continue;

      missing += real.length;
      process.stdout.write(`\n${name} / ${slot}\n`);
      for (const decl of real) process.stdout.write(`  missing: ${decl}\n`);
    }
  }

  process.stdout.write(
    `\n${String(checked)} declarations from shadcn's class lists, ${String(missing)} not in the stylesheet\n`,
  );
  if (missing > 0) process.exitCode = 1;
}

await main();
