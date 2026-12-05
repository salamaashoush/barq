# deskmate findings, triaged against main

deskmate runs barq and arc full screen in Chromium on a Raspberry Pi 5. Its
log (`deskmate/docs/barq-findings.md`) holds 26 findings made against the
published `0.2.0-next.4`. Each was checked here against local `main` at
`43eda4a2`, by reading the code and, where a claim could be tested, by a
minimal reproduction in a scratch directory. deskmate's shell now links the
local packages (`build(shell): build against local barq`, deskmate `07291bc`),
so its own build is a measurement of `main`.

Counts: 1 fixed already, 2 not a bug in barq's code (each leaves a docs gap),
23 still open. Phase 6 of `playground-preview-and-quality.md` covers none of
them: its scope is the IDE scale, `xs` controls, corner tokens, the census,
gallery baselines, BARQ036 to BARQ039 and lazy wallet parts. Seven open items
touch the files that pass is editing (`meter.tsx`, `button.tsx`, ui's tokens,
arc's `SCALE` and type roles), so they wait for it to land rather than race it.
One more open item came with the brief: the theme objects change has no
changeset.

## Packaging and entry points

### arc ships as one entry point: fixed

- Fixed by `1b2467b8` (hosts mount on first use, palettes imported by object,
  messages per component) and `8a86ee18` (picker filters, sheets and the QR
  encoder on demand). Both landed after `0.2.0-next.4`.
- Measured: the shell's JavaScript fell from 402 kB to 202 kB (205,664 bytes in
  `shell/dist`), and its atom sheet from 130 kB to 57 kB, with no change on
  deskmate's side.
- Per-component entries would not buy much more. A probe bundling one `Meter`
  through the barrel and straight from `components/meter.tsx` differs by 8 KB
  minified (39.1 against 30.9), and `Grid, Inline, Meter, Stack, Status` from
  the barrel is 49 KB minified, 15 KB gzip, before core, web and css. The 1,240
  modules are compiled on the build machine, not parsed on the Pi.
- Small residue, open: the barrel re-exports `./theme/index.ts`, which
  `sideEffects` marks as having effects, so any barrel import keeps ui's
  `theme/base.ts`, `install.ts` and arc's theme module (most of the 8 KB). Fix
  by dropping the theme re-exports from the barrel (they already have
  `@barqjs/arc/theme`) or by narrowing `sideEffects` to the files that register
  CSS. Packages: arc. Cost: a quarter day, with a probe in
  `tree-shaking.test.ts`.
- Recommendation: no per-component entries; one entry point stays the surface,
  and the tree-shaking suite is what holds it.

### npm dist-tags: open

- Confirmed on the registry: 13 packages carry only `latest: 0.2.0-next.4`
  (arc, arc-charts, arc-chat, arc-code, arc-editor, arc-monaco, arc-terminal,
  arc-workbench, ui, db, diagram, lexical, rsbuild). Each also has a
  `0.0.0-stage` placeholder. The older packages have `latest` at
  `0.2.0-next.0` (core and testing at `0.1.0`) and `next` at `0.2.0-next.4`.
- Root cause: `.github/scripts/publish.ts` sends a prerelease to `latest` when
  `npm view` reports no versions, and treats a 404 as no versions. The
  placeholders were published minutes before the release, the release still
  read a 404, and `next.4` went to `latest` with no `next` tag. From `next.5`
  on, these packages get `next` and keep `latest` at `next.4`, so
  `@barqjs/arc@next` will not resolve until then.
- Fix: when the script publishes a prerelease under `latest` because the
  package is new, also add the pre-mode tag (`npm dist-tag add name@version
  next`), so `@next` works for every package from its first release. Then, once,
  `npm dist-tag add @barqjs/<pkg>@0.2.0-next.4 next` for the 13. Packages:
  release script only. Cost: a quarter day. The tag commands are outward
  facing and are the user's to run.

### Linked barq packages bring a second copy of Vite's types: not a bug, docs gap

- Reproduced in a scratch app: `node_modules/@barqjs/vite` linked to
  `packages/vite`, a separate copy of Vite 8.3.8 for the app. `plugins:
  [barq()]` fails with TS2769 and TS2321 (excessive stack depth comparing the
  two `Plugin` types, whose `@types/node` peers differ). With
  `"preserveSymlinks": true` it type-checks clean.
- Why not a code bug: a published install has one Vite. The split exists only
  where TypeScript follows a link into barq's own `node_modules`, which is the
  same duplication `linked` already removes at run time for the page.
- Fix: say it where `linked` is documented (`packages/vite/README.md` and the
  option's doc comment in `src/index.ts`): an app on linked packages sets
  `preserveSymlinks` so types resolve from the app as modules do. Not taken:
  hiding Vite's `Plugin` type behind a structural one, which degrades the
  plugin's types for every published user to fix a linked setup. kadena-rs
  `playground/vite.config.ts` can then drop `as unknown as PluginOption`
  (moonproof's config uses `linked` too). Cost: under an hour.

### installArcTheme takes only ThemeDefinition objects: open (no changeset)

- `1b2467b8` removed the string forms of `base`, `accent` and `chart` from
  ui's `ThemeSelection` (so from `installTheme`, `installArcTheme`,
  `ArcProvider`'s `theme` and `ThemePicker`) and dropped the `THEMES` export.
  `findTheme(name)` is still exported and is the migration.
- No changeset in `.changeset/` mentions it; the six present are playground
  and workbench ones. Fix: a changeset for `@barqjs/ui` and `@barqjs/arc`
  naming the break and the migration (`{ base: neutralTheme }`, or
  `findTheme("neutral")` for a name held as data). Cost: minutes.

## Motion and gestures

### spring cannot follow a finger, and no spring easing for CSS: open

- Confirmed. `spring()` in `primitives/src/animation.ts` follows a source
  accessor, keeps `velocity` private, and has no jump or seeded velocity.
  deskmate's shell carries its own (`shell/src/motion/spring.ts`, 77 lines) and
  living-companion a step-response sampler for `linear()` easing.
- A detail the proposal misses: barq's integrator is per frame and
  dimensionless (`stiffness` 0.15, `damping` 0.8, stepped at 16.667 ms),
  where deskmate's is physical (per second squared and per second, 240 Hz
  substeps). A release velocity in pixels per second only means something in
  the physical model, so one integrator means picking that model.
- Fix: one integrator in `animation.ts`, physical units, exposed as
  `createSpring(initial, options)` with `value`, `velocity`, `jump(x)` and
  `to(target, velocity?)`; `spring()` becomes the signal-following wrapper
  over it, and `springEasing(options)` returns `{ easing, durationMs }`
  sampled from the same step function. Reduced motion stays a jump in all
  three. `spring()` has no caller in the repository outside its tests and the
  server probe, so the unit change costs only a changeset.
- Packages: primitives. Cost: 1.5 days with tests. A short design note first
  (units, settle rule, substep) per the design-before-build rule.

### No gesture primitive: open

- Confirmed nothing general exists, and found three partial ones:
  `aria/src/drawer.ts` (`drawerDrag`, threshold and velocity), the toast swipe
  in `aria/src/toast.ts` (axis lock and velocity), and embla inside
  `ui/src/ui/carousel.tsx`. aria's `interactions` already has `press`,
  `longPress` and `move`, but `move` has no slop, no velocity, and does not
  capture on recognition or suppress the click after a drag.
- Fix: extend aria's interactions rather than open `@barqjs/primitives/gesture`.
  A `pan` interaction beside `press` and `longPress` (slop, axis, release
  velocity, pointer capture only once recognised, click suppressed after a
  pan, one pointer), composable with them on one element so tap, long press
  and pan come from one source. Then rebuild `drawerDrag` and the toast swipe
  on it, so barq has one recogniser.
- Packages: aria, then ui (drawer, sonner). Cost: 2 days for `pan` and its
  tests, 1.5 more for drawer and toast. Moving the carousel off embla is a
  separate 3 to 5 days (decision 4).

### raf(cb, rate) wakes every vsync: open

- Confirmed in `primitives/src/raf.ts`: `frame` requests the next frame first
  and returns early under budget, so a 20 fps loop wakes 60 times a second.
- Fix: when a rate is set and the budget has not elapsed, wait with
  `setTimeout` for the remainder, then request one frame, keeping the carried
  remainder so the long-run rate stays honest. `stop` clears both handles.
- Packages: primitives. Cost: half a day.

### ui components transition all properties: open

- Confirmed: `transitionProperty: "all"` with `box.transition`'s 150 ms in
  button, badge, toggle, tabs, switch, progress, accordion, sidebar,
  navigation-menu and input-otp, from shadcn's `transition-all`.
- Fix: name the properties each component actually animates (colour,
  background, border colour, box shadow, opacity, translate, plus `transform`
  for progress and switch's thumb). A token for the list was considered and
  not recommended: the right list differs per component, and a global
  override cannot know it.
- Packages: ui. Cost: half a day. Overlaps the design pass (button.tsx, the
  checklist's motion line), so after it.

### Button's press nudge cannot be opted out: open

- Confirmed: `":active:not([aria-haspopup])"` sets `--ui-translate-y: 1px` in
  the same rule that applies it, so only a more specific `:active` rule undoes
  it.
- Fix: read the distance from a theme token with `1px` as its fallback, so a
  kiosk or one key sets it to 0 by class or theme, rather than a `press` prop
  on every Button. Packages: ui. Cost: a quarter day. Same file as the design
  pass.

### Reduced motion follows only the media query: open

- Confirmed: `reducedMotion` in `ui/src/lib/conditions.ts` is the media query
  alone (about ten style sites), and `prefersReducedMotion()` in
  `primitives/src/media.ts`, which `tween` and `spring` read, is the same query.
- Fix: one override that both read. A root attribute
  (`data-motion="reduced"`) joins the condition in ui, and
  `prefersReducedMotion()` reads the attribute or the query, so CSS and
  JavaScript motion agree. A kiosk sets the attribute from its own setting.
- Packages: ui, primitives. Cost: 1 day.

## Tokens, themes and type

### Meter track colour is not a token: open, and the root cause is wider

- Confirmed: `meterTrack` in `arc/src/style/colour.ts` is `--border` with an
  `:is(.dark *)` branch.
- The wider bug: about 130 component styles in ui and arc branch on
  `:is(.dark *)` (ui's `conditions.dark`, from shadcn's `dark:` variants),
  while `installTheme` and `installArcTheme` let an app put dark tokens under
  any selector or `"media"`. With `dark: "media"` or `[data-theme=dark]`, the
  tokens switch and those 130 branches do not. The Meter track is one case.
- Fix, small: a `meter-track` token in `ARC_LIGHT` and `ARC_DARK` with today's
  values, read by `meterTrack`. Fix, root: move each dark branch's value into a
  token both palettes set, so no component style names a scheme. Packages: arc
  (small), ui and arc (root). Cost: a quarter day; 2 to 3 days for the root
  fix, with gallery baselines to re-accept. Decision 5.

### arc theme selection knows only light and dark: open

- Confirmed: `ArcThemeTokens` has `light` and `dark`; ui's `ThemeSelection`
  has one `dark` selector.
- Fix: named token sets keyed by selector on ui's `ThemeSelection` (arc's
  extends it), each falling back to light as dark does today, emitted by
  `themeCss`. Only sound once components stop branching on `.dark` (above),
  or a third palette inherits light-mode component branches.
- Packages: ui, arc. Cost: 1.5 days after the dark-branch work.

### Theme fonts cannot carry axes: open

- Confirmed: `fonts` is three stacks; arc's `type` roles in
  `arc/src/style/type.ts` mix ui's `--text-*` with literals (`letterSpacing:
  "0.04em"`).
- Fix: role tokens (size, line height, weight, tracking, stretch, optical
  size) that `type` reads, set per scale through the existing `SCALE` record,
  so a theme or scale changes a role without classes. Packages: arc, ui.
  Cost: 2 days. Overlaps the design pass's IDE type scale (`25e0de71`,
  `1cbd474c`); best done by that pass or right after it.

### Touch target is a hard-coded 44px, and no Button size for touch: open

- Confirmed: `2.75rem` literals in `ui/src/lib/shared-touch.ts`, and arc's
  `DENSITY` doc says the target stays 44px at every density by design.
  Button's largest sizes are 9 steps (36px).
- Fix: `--touch-target` with `2.75rem` as fallback in `shared-touch.ts`, and a
  third arc scale beside `default` and `ide`, `touch` (a panel read at arm's
  length): target 3rem or more, larger text roles and step. Every control
  carrying `touch.target` grows under a coarse pointer, Button included, so no
  `xl` sizes are needed for the kiosk case. A 56px media key is that app's own
  size.
- Packages: ui, arc. Cost: 1 to 1.5 days. Overlaps the design pass (scale
  record, control heights). Decision 6.

### installArcTheme accepts any token name: open

- Confirmed: `ThemeTokens` is `{ [token: string]: string }`.
- Fix: derive the name union from ui's base theme and `ARC_LIGHT` (declared
  `as const satisfies ThemeTokens`), type `ArcThemeTokens` against it, and
  allow the app's own names under one declared prefix. A dev warning was the
  alternative; a type catches it at the call. Packages: ui, arc. Cost: half a
  day to 1 day. Decision 9.

## Components

### arc Meter fill changes layout, not transform: open

- Confirmed: `meter-fill` is sized by `style={{ "inline-size": ... }}`.
- Fix: as ui's `Progress` does, a full-width fill moved by
  `translateX(-hidden%)`, mirrored right to left. Not `scaleX` as proposed:
  the fill is `rounded.full`, and scaling would squash its end. The transition
  names `transform` only.
- Packages: arc. Cost: half a day, gallery meter baselines re-accepted. Same
  file as the design pass's `xs` meter (`e20e096d`).

### lucide icons cannot be filled: open

- Confirmed: `iconProps` writes `fill: "none"` and `IconProps` has no `fill`.
- Fix: `fill?: string` beside `color`, defaulting to `"none"`. Packages:
  lucide. Cost: a quarter day.

### arc IconButton drops unknown props silently: open, and systemic

- Confirmed: `IconButton` passes a fixed list to `Button`. `data-tone`
  type-checks because TypeScript does not check hyphenated JSX attribute
  names against props.
- No arc component uses aria's `filterDOMProps`, which already passes `data-*`
  and `id`, so the same is true across arc.
- Fix: forward `filterDOMProps(props)` to each root, through `Customisable`
  so it is one rule, with a test across the catalogue. Packages: arc. Cost: a
  quarter day for IconButton; 1.5 to 2 days for all roots. Decision 8.

### arc has no instrument primitives: open

- Confirmed: `Meter`, `SignalMeter` and `SegmentedBar` only; no scale, gauge
  or dial.
- Fix as proposed (a `Scale` with linear and arc geometry, ticks, end-anchored
  numerals, a band and a needle, then `Meter variant="segments"`) is a new
  component family. Cost: 4 to 6 days. Decision 10.

### Navigation indicators cannot follow a fractional position: open

- Confirmed: `BottomNavigation` marks the current item by `aria-current` and a
  fill; no indicator moves anywhere in ui or arc.
- Fix: an optional accessor of a fractional item index driving a
  transform-only indicator, `aria-current` still from the settled item. It
  cannot be called `position`: `BottomNavigation` already has
  `position` (`fixed`, `sticky`, `static`). Packages: arc. Cost: 1 day, best
  after the spring and `pan` work so the gallery shows it driven by a drag.

## Compiler and types

### Interpolating a css class into another block gives a parser error: open

- Reproduced with `barq check`: `${base};` inside a `css` block reports
  `BARQ014 ... expect token ':', but found ';'`.
- Fix: the compiler already knows the interpolated binding is a `css` result;
  in declaration position BARQ014 says so and points to class concatenation or
  `atoms`, with a section in `docs/BARQ014.md`. A sharper message, not a new
  code. Packages: compiler. Cost: half a day.

### JSX style rejects undefined for custom properties: open (types only)

- Confirmed: `` [key: `--${string}`]: FunctionMaybe<string | number> `` in
  `web/src/jsx-runtime.ts`. The runtime already removes a property whose value
  is `undefined` (`dom.ts`, `removeProperty`).
- Fix: add `undefined` to the custom-property value. Packages: web. Cost: an
  hour with a type test.

### Numeric SVG presentation attributes reject numbers: open, narrower than reported

- `stroke-dashoffset`, `stroke-width`, `cx` and `r` already take numbers.
  `stroke-dasharray` (and its camelCase twin) is `Attr<string>`, which is the
  actual case.
- Fix: `Attr<number | string>` on both spellings. Packages: web. Cost: an hour.

### aria StyleProps.class is string only: open

- Confirmed: `StyleProps.class?: string`, while elements take `ClassValue`.
  Widening the type alone is wrong: components merge `props.class` with
  `arc()` or `ui()` (331 sites), which read an object as a style object, not a
  class map.
- Fix: the compiler normalises a component's `class` attribute with the
  `classToString` it already uses for elements, and `JSX.Outgoing` widens a
  component's declared `class: string` to `ClassValue` at the call site.
  Component bodies keep receiving a string; nothing changes in 331 places.
- Packages: compiler, web. Cost: 1.5 to 2 days. Decision 7.

## Dev server

### A second HTML page is not served in bundled dev: not a bug in barq, docs gap

- Read in Vite 8.3.8: in bundled dev the HTML middleware serves pages from the
  bundle's memory files, and only the build's inputs are bundled. With no
  input, barq sets `{ index: index.html, diagnostics }`, which is Vite's own
  default input plus the overlay client. Without the plugin the result is the
  same, and `vite build` leaves `specimen/index.html` out for the same reason.
- Fix: document under `bundledDev` that each page is a
  `build.rolldownOptions.input` entry, in dev as in build. Optionally a dev
  warning when a requested `.html` exists on disk but is not an input. One gap
  found while reading: an `input` given as a string or array gets no
  diagnostics entry, since only the object form is extended. Packages: vite.
  Cost: a quarter day for docs, half a day with the warning and the array case.

## Proposed order

1. Release hygiene: the theme objects changeset; the publish script's
   `next` tag on first release, then the 13 `dist-tag` commands (user);
   `preserveSymlinks` under `linked`; multi-page under `bundledDev`. Half a
   day.
2. Types and diagnostics: custom properties with `undefined`,
   `stroke-dasharray`, lucide `fill`, BARQ014's message for an interpolated
   block, IconButton forwarding `data-*`. 1.5 days.
3. Pi performance with no design overlap: `raf` sleeping between frames, the
   barrel's theme re-export. Three quarters of a day.
4. After the design pass lands: `transition-all`, the press nudge token, Meter
   by transform, `--touch-target` and the `touch` scale, reduced motion by
   attribute, `meter-track`. 3.5 to 4 days.
5. Motion: a design note, then `createSpring`, `spring()` on it and
   `springEasing`; then aria's `pan`, with drawer and toast rebuilt on it. 5
   days.
6. Themes and types: dark branches into tokens, named token sets, typed token
   names, type role tokens with axes. 6 to 7 days.
7. Compiler `class` normalisation and arc-wide `data-*` forwarding. 3 to 4
   days.
8. Features: the navigation indicator. 1 day. Instruments only if decision 10
   says so.

Total for 1 to 8 without instruments or the carousel: about 21 to 24 days.
Steps 1 to 4 alone, which clear what deskmate hits most on the device, are
about 6.5 days.

## Decisions

1. Per-component arc entries. Recommend no: the barrel shakes to within 8 KB
   of direct imports, and the bundle work already halved the shell.
2. The 13 dist-tags. Recommend running the `npm dist-tag add ... next`
   commands now and fixing the script so new packages get both tags.
3. Spring units. Recommend switching `spring()` to physical stiffness and
   damping so one integrator serves signal, finger and CSS easing; it has no
   callers to migrate, only a changeset.
4. Where gestures live, and the carousel. Recommend `pan` in aria's
   interactions beside `press` and `longPress`, drawer and toast rebuilt on
   it, and embla kept in the carousel until a carousel needs tap and long
   press from the same source.
5. Dark branches. Recommend moving component `.dark` branches into tokens
   (2 to 3 days), since `dark: "media"` is broken for components today and
   named sets depend on it; the `meter-track` token alone is the quarter-day
   fallback.
6. Touch sizing. Recommend `--touch-target` plus a `touch` scale over new
   `xl` Button sizes, which the census's three control heights would reject
   in IDE screens anyway.
7. `class` on components. Recommend compiler normalisation with call-site
   widening over changing `StyleProps` and 331 merge sites.
8. `data-*` on arc components. Recommend forwarding on every root through
   `Customisable` over a `barq check` warning, which would report a gap
   rather than close it.
9. Token names. Recommend a typed union with one prefix for an app's own
   tokens; which prefix (the finding suggests `brand-*`, which arc's doc
   already uses for brand colours) is the open choice.
10. Instruments. Recommend keeping them in deskmate until a second app needs
    a scale or gauge, then extracting from the working code.
