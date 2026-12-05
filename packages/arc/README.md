# @barqjs/arc

barq's design system: a theme with the tokens products add to shadcn's, and the
patterns every product rebuilds, on [`@barqjs/ui`](https://github.com/salamaashoush/barq/tree/main/packages/ui#readme)'s accessible
components. An app imports it; a fix to a base component lands in `@barqjs/ui`
once and reaches arc and every copy `barq-ui` makes.

## Install

```bash
bun add @barqjs/arc @barqjs/ui @barqjs/aria @barqjs/core @barqjs/css @barqjs/form @barqjs/lucide @barqjs/primitives @barqjs/router @barqjs/server @barqjs/table @barqjs/web
```

Like every barq component package it ships source, and the app's build compiles
it: `@barqjs/vite` and `@barqjs/rsbuild` find it through the `barq` export condition.

## The theme

```ts
import { installArcTheme } from "@barqjs/arc/theme";
import { blueTheme, neutralTheme } from "@barqjs/ui/theme";

installArcTheme({
  base: neutralTheme,
  accent: blueTheme,
  tokens: {
    light: { brand: "oklch(0.55 0.15 40)", "brand-ink": "white" },
    dark: { brand: "oklch(0.75 0.12 40)" },
  },
});
```

Everything `@barqjs/ui`'s themes declare, plus what products keep adding on
top:

- five tones, `success`, `warning`, `danger`, `info` and `neutral`, each as the
  tone, a `-foreground` for text and a `-subtle` fill;
- `sunken`, `link`, `faint-foreground`, `border-strong`, `meter-track`,
  `selection`, `overlay` and two shadow colours;
- code colours (`code-keyword`, `code-string`, ...);
- motion (`duration-fast`, `duration-base`, `duration-slow`, `ease-standard`)
  and stacking (`z-sticky`, `z-header`, `z-popover`, `z-overlay`, `z-toast`).

`tokens` overrides any of them, light and dark, and adds a brand under names of
its own. The rules sit in `@layer barq.theme`, and arc's components in
`barq.arc`, after `@barqjs/ui`'s, so an app's own unlayered CSS beats both.

The motion tokens carry two curves: `ease-standard` for something that moves
within the page, and `ease-emphasized`, which decelerates into place, for
something that arrives.

### Density

```ts
installArcTheme({ base: neutralTheme, density: "compact" });
```

```html
<section data-density="compact">…</section>
```

A density is `compact`, `comfortable` (the default) or `spacious`, and it is
one token: `--spacing`. Every control height, padding and gap in ui and arc is
a multiple of it (a button is `9` steps tall, a cell is padded `3`), so all of
them tighten together and no component branches on the density in JavaScript.
`density` sets the scope's own; `data-density` on any element sets a region's,
so one table can be compact on a comfortable page. A touch target is the
exception by design: it stays 44px under a coarse pointer at every density,
and only the `touch` scale raises it.

### Type scale

```ts
installArcTheme({ base: neutralTheme, density: "compact", scale: "ide" });
```

`scale: "ide"` sets interface text to 13px on an 18px line, an editor's
chrome, where the page's default is 14px on 20px; secondary text stays 12px.
`data-scale="ide"` (or `default`) on any element sets a region's, so a
workbench embedded in a page can take the editor's scale alone.

`scale: "touch"` is for a panel read at arm's length, a kiosk or a wall
display: 16px interface text on a 24px line, a larger step, and a 48px
`--touch-target`, so every control that grows under a coarse pointer grows to
48px, Button included, with no size of its own for it.

### High contrast

`contrast: "high"` swaps in a token set that pulls every edge and every quiet
text colour toward the foreground, light and dark; `contrast: "system"` does
it only while the reader's system asks for more contrast. Under a
forced-colours mode ui's controls draw their focus, edges, chosen and disabled
states in the system's colours whatever the theme, through `@barqjs/ui`'s
`contrast` group.

## The provider

```tsx
import { ArcProvider } from "@barqjs/arc";

<ArcProvider theme={{ base: neutralTheme, accent: blueTheme }} locale="ar">
  <App />
</ArcProvider>;
```

It installs the theme and `@barqjs/ui`'s reset, which every component is drawn
against (in `@layer barq.reset`, so an app's own unlayered reset still wins),
sets up `colorScheme` (light, dark and system, right on the first paint),
provides the locale the components lay out by, and mounts the toast stack, the
host `confirm()` draws in and the one `openModal()` draws in, each the first
time it is needed, so a page that never toasts carries none of the stack.
Every base component of
`@barqjs/ui` is exported from here too, so an app imports from one place.

`density` and `contrast` go into the theme it installs (density alone is
installed even with no `theme`), and `confirm` takes the `classes` of the
dialog `confirm()` draws.

`clock` is how the reader reads times: their own `zone` or `"utc"` (or an
IANA name), a 12- or 24-hour clock (`hours`) and the first day of a week
(`weekStart`). It is written into the locale's Unicode extension
(`en-US-u-fw-mon-hc-h23`), so every date, time and calendar below follows
it, and `FormattedDate` and `RelativeTime` write in its zone. `localZone` is
the reader's zone as the server knows it, from a cookie, so the first paint
is already in it. `provideReaderClock` does the same for a subtree,
`useReaderClock` reads it, and `serializeReaderClock`/`parseReaderClock`
keep it in one cookie-safe string.

### arc's words

```tsx
<ArcProvider locale="de" messages={{ copy: "Kopieren", copied: "Kopiert" }}>
```

Every word an arc component prints when the caller gave it none (a copy
button's "Copied", a trail's "Show the full path", a table's "Page 2 of 5")
comes from one dictionary, `ArcMessages`. `ENGLISH` is the default, and
`messages` lays an app's translation over it for everything below the
provider, read again when it changes. A component's own prop, such as
`<CopyButton copiedLabel>`, still wins for that one instance.

## Composing a look: `@barqjs/arc/style`

```tsx
import { bg, edge, gap, layout, rounded, space, surface, type } from "@barqjs/arc/style";
import { on } from "@barqjs/ui/conditions";
import { layer } from "@barqjs/css";

const app = layer("app");

const banner = app(layout.row, layout.wrap, gap[3], surface.card, {
  padding: { default: space.x3, [on.md]: space.x6 },
});
```

The treatments every arc component is built from, and what an app builds a
one-off pattern from, so the pattern a single product needs still looks like
arc. Each is a class string the compiler folds, through the import, at build
time: composing one costs what writing its declarations would, and the
declaration lands on the class arc's own components already use.

- `layout`: `row`, `inlineRow`, `column`, `centre`, `between`, `end`, `wrap`,
  `grow`, `growAuto`, `noShrink`, `pushEnd`, `minZero`, `minZeroBlock`,
  `fill`, `clip`, `nowrap`, `clamp2`, `clamp3`, `flush` (no margin),
  `container` (a query container), `relative`, `sticky`, `centred`; and
  `truncate`, one line with an ellipsis.
- `gap[0]` to `gap[12]`, and `space.x0` to `space.x16` for any other length
  on the same scale.
- `type`: `title`, `heading`, `subheading`, `body`, `label`, `meta`,
  `caption`, `stat`, `numeric`, `mono`, `sans`, `written` (text as it was
  typed, its line breaks kept), and the sizes and weights on their own. They start from ui's `text.sm`, `text.medium` and
  `text.heading`, so a label is one class in ui and in arc.
- Colour by role: `fg` (`default`, `muted`, `faint`, `link`, `danger`,
  `tone`, ...), `bg` (`page`, `card`, `popover`, `sunken`, `muted`, `tone`,
  ...), and `tone.success` to `tone.neutral`, which set the three custom
  properties `fg.tone`, `fg.toneBase` and `bg.tone` read below them.
- Surfaces: `surface.card`, `sunken`, `bordered`, `elevated`, `overlay`
  and `onMedia` (a dark scrim with white text over a picture or video),
  built from `edge` (`all`, `frame`, `input`, `top`, `bottom`, `start`),
  `rounded` (`xs` to `xl`, `full`) and `elevation.raised`.
- State: `focus.visible` and `focus.slot` are ui's rings, `focus.inset` the
  same ring inside a cell, `focus.within` for a box made of parts, and
  `focus.outline` for a scrolling region; `interaction` covers hover, focus
  within, selected, invalid, a pressable cursor, a part a finger drags
  and a column edge dragged to resize (`interaction.resize`).
- `place`: a layer over its parent (`cover`, `passive` for one the pointer
  passes through), `middle`, `fill`, `block`, `screen`, the insets a
  cell and a thin strip keep from their edges (`padded`, `paddedStrip`),
  `endCorner` (a step in from the bottom corner at the line's end) and
  `floating` (fixed on the overlay's layer).
- `motion.colours`, `motion.transform` and `motion.enter`, whose duration goes
  to nothing under reduced motion so a state still lands.
- `target.size`: 24px under a fine pointer and 44px under a coarse one, for a
  part that is not one of ui's controls (those grow by themselves).
- Tokens: `space`, `radius`, `motionTokens` and `zIndex`, as values. A colour
  or a corner ui already names is ui's `tokens`, from
  `@barqjs/ui/theme/tokens`, rather than a second spelling here.

Each family is a module of its own (`layout`, `gap`, `type`, `colour`,
`surface`, `focus`, `interaction`, `motion`, `target` and `tokens`, in
`src/style/`), and `@barqjs/arc/style` re-exports them. A treatment read
through it folds exactly as one read from its own module, and the stylesheet
`@barqjs/vite` carries with the fold is that family's, so an app that uses
`layout` and `gap` ships those two families and none of the rest. ui's groups
(`text`, `box`, `ring`, `ringSlot`, `icon`, `when`, `touch`, `contrast`) and
the conditions stay in ui's own modules, `@barqjs/ui/shared-text` and the
rest, and are composed here, never written again.

### One set of conditions

Every breakpoint and container step in ui and arc is a key of `on`, from
`@barqjs/ui/conditions`: `on.sm` to `on["2xl"]` from a width up, `on.cqSm` to
`on.cqXl` for the nearest query container, ranges such as `on.mdOnly` for a
value per step, and `coarse`, `fine`, `hover`, `reducedMotion`,
`moreContrast`, `forcedColors`, `print`, `dark` and `rtl`. The widths are the
`breakpoints` and `containers` tokens, and `breakpointQuery("md")` is the same
width as a media query for `mediaQuery` in JavaScript, which is what
`DataTable`'s `hideBelow` and ui's `useIsMobile` read.

## Layout

```tsx
import { Container, Grid, Inline, Stack } from "@barqjs/arc";

<Container size="lg">
  <Stack gap={{ base: 4, md: 6 }}>
    <PageHeader heading="Invoices" />
    <Inline justify="between" stackBelow="md">
      <DataToolbar … />
    </Inline>
    <Grid columns={{ base: 1, cqMd: 2, cqLg: 4 }}>{stats}</Grid>
  </Stack>
</Container>;
```

Five components built from those treatments alone, so a page is laid out
once rather than in each app's own flex rules.

- `Stack`: children one under the other, `gap` apart, with `align` and
  `justify`.
- `Inline`: children side by side, wrapping; `stackBelow` stacks them under a
  step.
- `Grid`: equal `columns` per step, or as many as fit with `minItemWidth`.
- `Container`: the page's column, no wider than a viewport step's width, with
  room at its sides, and a query container for what is inside.
- `Center`: centred both ways.

A responsive prop is a value or a value per step, mobile first:
`{ base: 2, md: 4 }` from the viewport, or `{ base: 1, cqMd: 3 }` from the
nearest query container, one scale per prop. The element carries a custom
property per step it changes at, inline (`--arc-gap-base`, `--arc-gap-md`,
`--arc-gap-cq-md`), and a fixed rule per step reads it, so the stylesheet is
the same whatever the values, a server writes everything a step needs into the
element's own markup, and a nested stack never reads its parent's steps. The
rules are ranges that never overlap, so two steps never tie on the cascade's
hash order. A value is one of the system's tokens: a step of the spacing scale,
an alignment keyword, a column count, a viewport step's width; anything else
is refused with a `TypeError` naming it. `render` puts
another element in the component's place: `render={(part, children) => <ul
{...part.props} ref={part.ref}>{children}</ul>}`.

### Page and record layouts

```tsx
import {
  Chip,
  PageHeader,
  RecordLayout,
  RecordPager,
  RecordSection,
  ResponsiveTabs,
  Status,
} from "@barqjs/arc";

<PageHeader
  heading="INV-1043"
  mark={<Status tone="danger" />}
  badges={<Chip size="sm">Overdue</Chip>}
  facts={[{ label: "Customer", value: "Umbrella Labs" }]}
  alerts={[{ label: "Overdue by 12 days", tone: "danger" }]}
  actions={<RecordPager position={4} count={32} onPrevious={back} onNext={on} />}
/>
<ResponsiveTabs aria-label="Invoice" param="tab" items={tabs}>
  {(tab) => (
    <RecordLayout rail={<RecordSection heading="Details">…</RecordSection>}>
      <RecordSection heading="Lines" onEdit={editLines}>…</RecordSection>
    </RecordLayout>
  )}
</ResponsiveTabs>;
```

- `PageHeader` is a record's header too: `media` (an avatar) at the start, a
  `mark` right before the title (a status dot, the kind's icon), `badges`
  right after it, `facts` in one wrapping row under it as a `<dl>` whose
  terms only a screen reader hears, and `alerts` as toned chips that wrap a
  long note inside their own chip. `align="start"` holds the actions beside
  the title rather than at the foot of the text.
- `PanelToolbar`: the row that opens a tab panel or a section under the
  page's header, a heading (an `<h2>`, or what `renders` draws), a line about
  what it holds and its own filters or actions at the end, wrapping under the
  text on a narrow screen.
- `RecordLayout`: the story in a main column and the record's facts in a
  named rail beside it from `lg`, under it below; `railWidth` is a fixed
  column or a third, and `stickyRail` keeps a short rail in view below
  `--arc-sticky-top`.
- `RecordSection`: one titled part of a record, a `<section>` named by its
  heading and a query container, so a `DescriptionList` inside lays out by the
  section's width. `onEdit` adds a ghost Edit named by `editLabel`; `variant`
  frames it as a card, rules it off from the one above, or draws nothing.
- `RecordPager`: the previous and next record of a list, as handlers or
  links, a side with neither disabled, and "4 of 32" as a status. With
  `shortcuts` K and J step from anywhere but a text field.
- `ListDetailLayout`: a list beside the record open from it, the edge between
  them a resizable handle remembered under `storageKey`. Below `breakpoint`
  one pane fills the space at a time, the record with a Back that returns
  focus to the list; which one shows is the stylesheet's, so the server draws
  a phone's page as the phone shows it. With `param` the open record is a
  search parameter, so it has a link and a phone's Back returns to the list.
- `MasterDetailList`: a list read beside a viewer. The arrows open each row
  they reach (`current`, `onCurrentChange`), the open row is the list's
  selected row, marked at its start edge and kept in view, and `checkboxes`
  tick rows for a bulk action without moving the open one; `isCheckable`
  disables a row's box.

## Customising a component

Every arc component takes the same five things.

- `class` (and `className`) on its root, merged after the component's own
  classes, so an atom of the caller's replaces arc's for that property.
- `classes`, a class per part, typed by the component's slots:
  `<PageHeader classes={{ title: atoms({ fontSize: "var(--text-xl)" }) }} />`.
- A `data-slot` on every part (`page-header-title`, `data-table-row`), which
  is what a stylesheet of the app's own selects.
- The styles, exported as a `variants({ slots })` function
  (`pageHeaderStyles`, `dataTableStyles`, `statusVariants`, ...), for an app
  that draws the look itself: `const { root, dot } = statusVariants({ tone:
  "danger" })`.
- `renders`, where a part is an element arc draws around content the caller
  gave it: `<PageHeader renders={{ title: (part, heading) => <h2
  {...part.props}>{heading}</h2> }} />` for a page inside a page.

## Nothing written twice

`src/duplication.test.ts` fails the suite when a declaration group is written
in two places. It compiles every arc module as a build does, takes out what
each call composed from a treatment, and fails on two places that write two
or more of the same declarations, on a place that writes out a ui group or an
arc treatment it could compose, and on a colour, spacing step or radius
spelled out twice outside the treatment and token modules. The message names
both places and what to compose instead. An allow-list takes a repetition
that truly belongs to one component, with the reason.

## Components

```tsx
import { AppShell, PageHeader, Status, confirm } from "@barqjs/arc";

<AppShell
  header={<WorkspaceSwitcher />}
  footer={<AccountMenu />}
  actions={<ThemeToggle />}
  navigation={[
    { items: [{ label: "Overview", to: "/", exact: true, icon: House }] },
    { label: "Projects", items: [{ label: "All projects", to: "/projects", icon: Folder }] },
  ]}
>
  <Outlet />
</AppShell>;

<PageHeader
  heading="Checks"
  description="Everything this project watches."
  actions={<Button onPress={create}>New check</Button>}
/>;

<Status tone="success">Operational</Status>;

if (await confirm({ title: "Delete the check?", tone: "danger", confirmLabel: "Delete" })) {
  await remove(id);
}
```

- `AppShell`: the sidebar and the page beside it, with a top bar holding the
  trigger, the trail and the actions. The navigation is data, each item a
  router link marked current while the location is under it. The sidebar
  collapses to its icons, opens as it was left (the server reads the same
  cookie), and is a sheet on a narrow screen. `sidebar` holds what is the
  reader's own rather than a page to go to, below the navigation (for example,
  a `ConversationList` from `@barqjs/arc-chat`).
- `ThemeToggle`: light, dark or system from a menu on one button, on the
  provider's `colorScheme`. Its icon shows the choice, which the server knows
  from the cookie, so the page hydrates without a flicker.
- `CopyButton`: puts a value on the clipboard, turns to a check for a moment
  and tells a screen reader through a live region.
- `DetailSheet`: a record's detail in a sheet from the reading direction's
  end, in four widths. Its open state is the caller's, its own, or a search
  parameter's, so the detail has a link and closing takes the parameter out.
  Opened from a list, `steps` puts a `RecordPager` beside the heading, K and J
  step through the rows while it is open, and focus starts on the record.
- `EmptyState`: a list with nothing in it yet, as an icon, a heading, a line
  and the actions that fill it, on `@barqjs/ui`'s `Empty`. A `kind` says why
  in its own icon and words (see Feedback and states below), and
  `placement="section"` makes it a quiet line inside a card.
- `PageHeader`: the page's `<h1>`, a line about it, what sits above it and the
  actions beside it.
- `StatCard`: one number, what it counts, how it moved in a tone, and an
  optional `Sparkline` with its numbers in words for a screen reader. A
  `meter` draws how full the number is against its limit as a `Meter` named
  by the label; `descriptionTone` puts a dot in a tone before the line under
  it; `valueTone` tones the number only when it is wrong, and `rating` says
  how it rates in a word (a `MetricRating`) and tones it when fair or poor.
  `aside` sits beside the number from the `sm` breakpoint. With `href` or
  `onPress` the label is a link or a button stretched over the whole card,
  and `loading` puts shapes in place of the number.
- `Status`: a state in a word and a tone, as a dot, a tinted pill or a filled
  one, with an optional pulse that stops under reduced motion.
- `confirm()`: a promise for the reader's answer, drawn by one `<ConfirmHost />`
  on the page; it also asks with a field, a typed name, a check of what
  depends on the thing, and an action run inside the question (see Feedback
  and states below).
- `DataTable`: records as a grid, from TanStack column definitions through
  `@barqjs/table`, read by `@barqjs/aria`'s table. The arrows move a cell at a
  time and a header sorts when pressed. Sorting, selection, column visibility
  and the page are each the caller's when given and the table's own when not.
  It selects one row or many, with a checkbox per row and one for all, and a
  `SelectionBar` of `selectionActions` while any are selected. Columns resize
  through aria's handles, leave the grid below their `hideBelow` breakpoint,
  and align numbers at the end. `rowHref` makes the whole row a link the
  router follows, while a button in a cell stays a button. It draws skeleton
  rows while loading, an `EmptyState` when empty, pages or loads more as the
  end comes into view, keeps its header stuck, and renders only the rows on
  screen with `virtualRowHeight`. `getSubRows` makes it a tree grid: a parent
  opens and closes on the button in its `treeColumn` cell or with the arrows
  in the reading direction, each level indented, and `expandedKeys` holds
  which are open.

  ```tsx
  <DataTable
    label="Invoices"
    data={invoices()}
    getRowId={(invoice) => invoice.id}
    columns={[
      { accessorKey: "number", header: "Number" },
      { accessorKey: "customer", header: "Customer", hideBelow: "md" },
      { accessorKey: "total", header: "Total", align: "end" },
    ]}
    selectionMode="multiple"
    selectionActions={[{ label: "Archive", tone: "danger", onAction: archive }]}
    rowHref={(invoice) => `/invoices/${invoice.id}`}
  />
  ```

- `DataGrid`: records to edit like a spreadsheet, on `@barqjs/table`'s cell
  selection, as a `grid`. Each column has a `type` (`text`, `number`,
  `select` with `options`, `date`, `checkbox`) that picks its editor and how
  a pasted value is read, and may `validate`, stay `frozen` at the reading
  start, sit under a group's shared header, and `total` in the footer and in
  each group's row (`groupBy`), which folds. The arrows move a cell in the reading
  direction, Shift with them or a drag grows the range, Home and End go to a
  row's ends and Mod with them to the grid's; Enter or F2 edits (a typed
  character replaces), Enter saves and goes down, Tab saves and goes on,
  Escape lets the edit go, a refused value keeps the editor open with the
  reason; Space ticks a checkbox, Delete clears the range, Mod+C copies it
  as tab-separated text and a paste fills from the focused cell. Every
  change reaches `onCellsChange` as one batch, `dirtyCells` are marked in a
  corner, `onAddRow` adds a row at the end, and `virtualRowHeight` draws
  only the rows on screen.

- `DataToolbar`: the row above a list, a search landmark holding the search
  field, a chip per filter, a Clear once any is set, the view options that
  show and hide columns, and the caller's actions. The search and each filter
  are the caller's, the toolbar's own, or a search parameter's, so a filtered
  list has a link. While rows are selected their count and actions take the
  filters' place.

  ```tsx
  <DataToolbar
    search={{ label: "Search invoices", param: "q" }}
    filters={[{ id: "status", label: "Status", param: "status", options: STATUSES }]}
    columns={[{ id: "customer", label: "Customer" }]}
    columnVisibility={visibility()}
    onColumnVisibilityChange={setVisibility}
  />
  ```

- `DataViews` and `ViewSwitcher`: the same records as a list, a board, a
  table or a calendar, as the reader chooses. The switcher is a pressed
  button per view on ui's toggle group, one Tab stop with the arrows in the
  reading direction, icons alone with `iconOnly`; `DataViews` draws it beside
  a `toolbar` and draws only the chosen view's `content`, over the data and
  filters the caller holds, so switching keeps the search and the filters.
  The view is the caller's, the switcher's own, or with `param` a search
  parameter's, so a view has a link; an unknown one falls back to the first.

  ```tsx
  <DataViews
    aria-label="Tasks"
    param="view"
    toolbar={<DataToolbar search={{ label: "Search tasks", param: "q" }} />}
    views={[
      { id: "list", label: "List", icon: List, content: () => <TaskList tasks={tasks()} /> },
      { id: "board", label: "Board", icon: Kanban, content: () => <TaskBoard tasks={tasks()} /> },
    ]}
  />
  ```

- `SelectionBar`: how many rows are selected, in a live region, the actions
  for them, and a button that lets go. An action may ask first, with its
  `confirm` answering as `confirm()` does (`confirm: () => confirm({ ... })`),
  and holds the bar pending while it runs.
- Forms, on `@barqjs/form`: `useArcForm` is `createFormHook` bound to arc's
  fields, and `createArcForm` adds an app's own beside them. Each field is
  `ui`'s `Field` with its label naming the control, its description and its
  error wired by `aria-describedby`, and the error shown once the field is
  touched. `TextField`, `PasswordField` with a button that shows what was
  typed, `NumberField` held as a number, `TextareaField`, `SwitchField`,
  `CheckboxField`, `SelectField`, `ComboboxField`, `DateField` and
  `DateTimeField` (aria's segments, a date and time held as a
  `ZonedDateTime` and shown in `timeZone`), and `TimeZoneField`, found by
  typing a city. `form.SubmitButton` is pending while the form submits and
  disabled while it holds an error, and `form.FormError` shows what is wrong
  with the whole form. `setServerErrors` puts a failed submission's errors on
  the fields they name and the rest on the form; editing a field retires its
  error.

  ```tsx
  const form = useArcForm(() => ({
    defaultValues: { email: "", zone: "UTC" },
    onSubmit: async ({ value, formApi }) => {
      const result = await save(value);
      if (!result.ok) setServerErrors(formApi, { fields: result.errors });
    },
  }));

  <form.AppForm>
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <form.FormError />
      <form.AppField name="email">
        {(field) => <field.TextField label="Email" type="email" />}
      </form.AppField>
      <form.AppField name="zone">
        {(field) => <field.TimeZoneField label="Time zone" />}
      </form.AppField>
      <form.SubmitButton>Save</form.SubmitButton>
    </form>
  </form.AppForm>;
  ```

- `FormSheet`: an arc form in a `DetailSheet`, its fields in the body and
  Cancel and Save at the foot. Closing it with unsaved changes, by Cancel,
  Escape or its close button, asks first, and so does leaving the page while
  it is open. It stays open while it submits and closes once a submission
  succeeds; one that fails moves focus to the first field it marked.
  `status` is a polite line in the foot about the draft ("Draft kept on
  this device", a `SaveStatus`), and `loading` and `loadError` stand in for
  the fields while the record it edits is fetched.
- `FormDialog`: the same form in a `ResponsiveOverlay`, a dialog on a wide
  screen and a sheet from the bottom on a phone, opened by its `trigger`,
  `open` or a `param`. With `result` a successful submit shows what it
  draws in place of the fields, a key shown once or a link to what was
  made, and Done closes it.
- `RecordFormPage`: a page that creates or edits one record, its fields in
  one column, a `FormActionBar` held at the bottom of the screen and a
  `danger` zone under it. A failed submit on a long form (past
  `summaryAfter` fields) opens with an `ErrorSummary` that takes focus and
  links each field; on a short one focus goes to the first field marked. A
  `secondary` submit ("Save and add another") reaches `onSubmit` as
  `meta.intent`. Leaving with unsaved changes asks, except while a save
  that navigates is under way.
- `FormActionBar`: a form's own sticky bar, reading the form around it:
  "Unsaved changes" once a field changed, Cancel (`onCancel`) or Discard,
  an optional second submit, and Save pending while it submits.
- `ErrorSummary`: what a failed submit has to fix, each problem a link that
  focuses its control with the label in view.
- `useAutosave`: saves a draft (`value`) once changes pause, one save at a
  time, a change made during a save saved after it; Mod+S saves at once;
  offline it holds the draft and saves it on reconnecting; `blockedBy`
  holds a draft that cannot be stored yet, with the reason. Leaving the
  page saves first and asks before dropping a draft whose save failed.
- `SaveStatus`: where a draft stands: Saving…, Saved, Not saved with the
  reason and a Retry, Offline, or why it is held. Given `autosave`, it reads
  the hook; `compact` keeps only the icon on a phone.
- `UnsavedChangesGuard`: asks through `confirm()` before a page with unsaved
  changes is left by a link or the back button, and has the browser ask
  before the tab closes. It guards while `when` is true and stops when it
  unmounts.
- `CommandMenu`: the palette `Mod+K` opens, of places to go and things to do.
  A page adds its own actions with `useCommands` for as long as it is open,
  and `registerCommands` adds them from outside any component. `sources`
  search as the reader types, each once the typing pauses (`debounce`) and
  past `minLength`, the search it replaced aborted through its `signal`. Each
  source's results are a group of their own below the commands, the words
  that matched marked in the label and the snippet, with its own searching,
  nothing-found and failed rows and a Show more while it returns a `next`
  cursor. `recent` keeps the results chosen and offers them before anything
  is typed, and a status line tells a screen reader how many were found.
  An action's `keys` (`"mod+s"`, or `"g p"` for G then P) are shown as the
  reader's keyboard writes them, and with `bindKeys` they run the action from
  anywhere on the page through `@barqjs/primitives`' `shortcut`, registered
  actions included, for as long as the menu is mounted. `commandKeys()` lists
  the keys the mounted menus answer, which `@barqjs/arc-monaco` leaves to the
  page inside its editors, so Mod+K opens the palette from an editor too.
- `ContextPicker`: a context chosen in a title bar or toolbar (a network and
  its chain, an account, a compile target): a button showing the choice, and
  its options grouped, each with a tone dot or an icon, a description, tags
  and an end value, the chosen one ticked (`value` takes one per group), a
  disabled one saying why, under a filter the arrows walk. `layout: "grid"`
  lays short options out in a grid; `header` and `footer` hold a summary and
  the actions around them. `quickPick({ title, groups })` asks for one of the
  same groups from the palette's dialog and resolves the chosen id.

  ```tsx
  <CommandMenu
    groups={PAGES}
    recent={{ key: "palette-recent" }}
    sources={[
      {
        id: "invoices",
        heading: "Invoices",
        search: async (query, { signal, cursor }) => {
          const page = await api.invoices.search({ query, cursor }, { signal });
          return { results: page.items.map(toResult), next: page.cursor };
        },
      },
    ]}
  />
  ```

- `HighlightMatches`: a text with what a search matched marked, each word of
  `query` matched in the locale's own way ("resume" marks "Résumé"), or the
  `ranges` a search service found.
- `Breadcrumbs`: where the page sits, read from the matched routes'
  `staticData.crumb` or given as items. A narrow trail folds its middle steps
  behind a button that shows them.

## Typography

```tsx
import { Heading, Link, Prose, Text, Truncate } from "@barqjs/arc";

<Heading level={2}>Billing</Heading>;
<Text size="xs" color="muted" numeric>
  Updated 12:04
</Text>;
<Truncate lines={3}>{comment.body}</Truncate>;
<Prose html={rendered} />;
```

- `Heading`: `level` is the element, `<h1>` to `<h6>`, and `size` (`xs` to
  `3xl`) the look, defaulting to the level's own, so the outline stays right
  whatever the design asks for. `3xl` steps down a size on a phone.
- `Text`: running text on arc's scale, a `<p>` unless `as` says otherwise, in
  a `size`, a `weight` and a `color` that is a role (`muted`, `faint`, `link`)
  or a tone's foreground. `lines` cuts it with an ellipsis, `numeric` lines up
  its figures and `mono` sets it in the code face.
- `Code`: a name, a path or a command inside a sentence. A block to read and
  copy is `CodeBlock` from `@barqjs/arc-code`.
- `Prose`: long-form text styled from its own elements, as markdown or a CMS
  writes them, from children or from `html` already made safe. Its rules are
  logical, so a quote's rule and a list's indent sit at the start of the line
  either way; a code block reads left to right and a wide table scrolls in its
  own box.
- `Link`: a link in running text on `@barqjs/aria`'s link. An absolute URL
  opens a new tab with `rel="noopener noreferrer"`, draws an arrow after its
  words and tells a screen reader it opens a new tab, in arc's words.
  `color` and `underline` (`always`, `hover`, `none`) set its look.
- `Truncate`: text cut to `lines`, with Show more and Show less once it is
  measured as cut, a press rather than a hover so a touch screen reads the
  rest too. `expandable={false}` puts the whole text in the title instead.
- `Shortcut`: keys pressed together as the reader's keyboard writes them,
  each a ui `Kbd`: `Mod+K` is ⌘K on an Apple device and Ctrl+K elsewhere. The
  server writes the PC names, which an Apple device swaps after hydrating.
  `keysText("mod+shift+e")` is the same as one string for a tooltip, and
  writes a sequence (`"g p"`) as its steps.

## Dates, times and numbers

```tsx
import { Currency, Duration, FormattedDate, RelativeTime } from "@barqjs/arc";

<RelativeTime value={comment.createdAt} />;
<FormattedDate value={invoice.dueAt} options={{ dateStyle: "long" }} />;
<Currency value={1234.5} currency="USD" />;
<Duration value={run.elapsed} />;
```

Each is written by `Intl` in the locale in scope, with its figures lined up,
and agrees between the server and the hydrating page.

- `RelativeTime`: "3 minutes ago" or "in 2 days" in a `<time>` with the ISO
  moment in `datetime` and the absolute date in its title, kept current (each
  second under a minute, less often after) until it unmounts. `now` is the
  moment both halves measure from, the request's time; without it they write
  the absolute date and the browser turns it relative after hydrating.
  `wording="always"` writes "1 day ago" for "yesterday". With `exact` it is a
  button that opens the exact moment and its time zone in a popover, which a
  keyboard and a finger reach where a title reaches neither.
- `FormattedDate`: a date, a time or both, from `options`, in `timeZone`.
  Without one, the server and the hydrating page write UTC and the reader's
  own zone follows.
- `FormattedNumber`: anything `Intl.NumberFormat` takes, a percent, a unit or
  compact notation.
- `Currency`: an amount in its `currency`, `compact`, with a `sign`, or in
  brackets with `accounting`.
- `Bytes`: `2.4 MB`, the same reading an upload list uses.
- `Duration`: milliseconds as `1 hr, 5 min` in its two largest `units`, or
  `1:05:09` with `length="digital"`, by `Intl.DurationFormat`.
- `Interval`: how often something runs, "Every 5 minutes", "Hourly",
  "Daily"; `intervalText` is the same words for an app's own text.

`FormattedDate` writes a date-only value (`"2026-11-26"`) as that calendar
day in every zone, and `FormattedNumber` with `truncate` cuts rather than
rounds, so an uptime of 99.996% never reads 100%. All of them follow the
provider's reader `clock`, and `ClockPreference` is the control that sets
it: cards for the zone, the hour cycle and the week start, each with an
example in the reader's locale.

`relativeTimeFormatter` and `relativeUnit` in `@barqjs/aria/i18n` are the same
reading for an app's own text.

## Navigation

```tsx
import { ResponsiveTabs } from "@barqjs/arc";

<ResponsiveTabs aria-label="Project" items={[{ id: "checks", label: "Checks", count: 12 }]}>
  {(tab) => <ProjectPanel id={tab.id} />}
</ResponsiveTabs>;
```

- `ResponsiveTabs`: tabs from data that stay usable as the room narrows, on
  ui's tabs and `@barqjs/aria`'s tab list. With `overflow="menu"` the tabs
  that do not fit go into a More menu, the last first, the selected one
  always kept in the row; with `"scroll"` the row scrolls under a finger with
  a button at each end while there is more that way. An item takes an `icon`,
  a `count`, `isDisabled` and an `href`, and `hidden` leaves out a tab that
  does not apply; `children` draws the selected tab's panel, and
  `keepMounted` keeps every panel's state while another shows. The server
  writes every tab; the browser folds after hydrating. `param` keeps the
  selected tab in a search parameter, the first tab leaving it out. Under a
  router, tabs with `href` are routes of their own: the one whose path the
  page is on is selected, a tab comes back with the search it was left with,
  and `shared` names the parameters every tab carries on, such as a window.
  `fill` takes the parent's height and gives the selected panel what is left
  below the tabs: the bottom panel of a `Workbench` (`@barqjs/arc-workbench`).
  `variant="editor"` draws an editor's own tabs: flat boxes edge to edge on a
  sunken strip, the open one on the page with an accent along its top, and a
  close button on the open tab and the one under the pointer only.
  Tabs that are open documents: `onClose` puts a close button on each, and a
  middle click or Delete closes the focused one, its neighbour selected
  first; `onReorder` moves tabs by dragging, by Ctrl+Shift+Page Up and Page
  Down (or Alt+Shift and an arrow, in the reading direction) and from the
  menu, announcing the new place; `onPinnedChange` pins them, pinned tabs
  staying first and out of the closes that take several. A right-click, a
  held touch or Shift+F10 opens a tab's menu: Close, Close others, Close the
  ones after, Close all, Pin, Move earlier and Move later. An item's `dirty`
  draws a dot and adds "Unsaved changes" to its name, and `title` is the
  tooltip, a file's path.
- `BottomNavigation`: a phone's tab bar of three to five destinations, a
  navigation landmark along the bottom clear of the home indicator. Each item
  is a router link (`to`, current while the location is under it), a plain
  `href`, or a button held by `selectedKey`; its `count` or `dot` is an
  `Indicator` on the icon and part of its name ("Inbox, 3 new"). It hides from
  `hideFrom` up (`md`), where `AppShell`'s sidebar takes over.
- `Stepper`: where a reader is in a task of several steps, on `@barqjs/aria`'s
  step list. Each step is a link named by its number, its state in words and
  its label, reachable once the step before it is done (`lastCompletedStep`),
  each its own Tab stop and the arrows moving between them. A done step shows
  a check; an `invalid` one an alert in the danger tone and "Has errors"; an
  `optional` one says so. Horizontal or vertical; across a narrow container
  a horizontal one keeps the markers and the current step's label.
- `Wizard`: a task in several steps over one arc form, `Stepper` above,
  the step's fields from `children(step)`, and Back, Skip for an
  `optional` step and Next below. Next checks the step's `fields` first and
  marks the step "Has errors" if they fail; the last step submits the form.
  A `summary` step lists what the steps before it hold, each with Edit. With
  `param` the step is a search parameter, so it has a link and the
  browser's Back goes back a step; with `resume` the values and the step are
  kept as the reader goes and restored on return, until the form is
  submitted; `onStepLeave` hears each step left, for a draft of the app's
  own. Moving to a step focuses its heading and announces "Step 2 of 3".
- `Pager`: the way through a list too long for one page, as a navigation
  landmark. `pages` (the default) lists the first, the last and the
  neighbours of the current page with gaps between, folding to "Page 2 of 9"
  across a narrow container; `compact` is that line between the arrows, and
  `simple` the arrows alone. `total` and `pageSize` add "21–40 of 312",
  `pageSizes` a Rows per page select, `showEdges` first and last, and
  `getHref` makes every page a link. `DataTable` pages with it.
  `pageWindow` is the list it draws.
- `TableOfContents`: the sections of a long page as `#id` links in a
  navigation landmark, nested by level, the one being read marked
  `aria-current="location"` as the page scrolls. The section that counts is
  the last whose top has passed `offset` (a sticky header's height);
  `activeId` holds the mark instead, and `sticky` keeps the list in view
  beside the content. The links are plain anchors, so the browser scrolls,
  keeps the address and moves focus itself.
- `SideNav`: a page's own navigation outside `AppShell`, a settings area's or
  a record's sections, from the same `NavGroup` data, so a section moves
  between the two unchanged. A named landmark of grouped router links, the
  current one `aria-current="page"`, a badge read as its description, one
  level of links below an item. Across a narrow container the groups run as
  one row that scrolls sideways (`collapse="never"` keeps the column).

## Settings

```tsx
import { DangerZone, SettingsLayout, SettingsSection } from "@barqjs/arc";

<SettingsLayout navigation={SECTIONS} selected={section() !== undefined} back={{ to: "/settings" }}>
  <SettingsSection heading="Profile" description="How others see you." form={form}>
    <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
  </SettingsSection>
  <DangerZone
    actions={[
      {
        id: "delete",
        title: "Delete the workspace",
        label: "Delete workspace",
        confirm: { title: "Delete the workspace?", confirmLabel: "Delete" },
        onAction: remove,
      },
    ]}
  />
</SettingsLayout>;
```

- `SettingsLayout`: a settings area's sections in a `SideNav` beside the open
  one across a wide container; across a narrow one the list of sections
  first and, once one is `selected`, that section alone with a link `back`
  to the list.
- `SettingsSection`: one block of settings with its heading, a line about it,
  its fields and a bar at its foot. Given its own `form`, Save waits for a
  change, a moment of "Saved" follows a save, and leaving with unsaved
  changes asks through `UnsavedChangesGuard`; without one, `footer` holds
  the bar's actions.
  `values` is the record as the server has it now: a form with no unsaved
  change follows it when it is fetched again. `readOnly` disables the
  fields and puts its reason in Save's place, and `list` holds rows edge to
  edge under the header. Inside a `SettingsLayout` every section reports its
  changes to the layout, which asks once before the area is left; with
  `narrow="row"` the sections run as a row above the open one on a narrow
  container.
- `DangerZone`: the actions that cannot be undone, in the danger tone, each
  with a line about it and a button that asks through `confirm()` first.
- `SettingRow`: one setting, its label and line at the start and its
  control at the end. The switch applies at once (`onCheckedChange`), held
  while the save runs and flipped back with the server's reason when it
  fails; `control` takes any other control, handed the row's label and
  description ids, with its `status`. `locked` makes it read only with a
  reason, a plan `badge` and an `action` to lift it.
- `FeatureToggles`: a workspace's features as setting rows, held as the ids
  that are on. Turning one on turns on what it `requires`, turning one off
  turns off what needs it, and a feature whose need is locked off is locked
  too. It is a field inside `form.AppField`.
- `PlanGate`: a feature's editor, or an info notice in its place saying
  which plan has it and how to get it.
- `PreferenceMatrix`: how a reader hears of each kind of notice, a table of
  kinds by channels with a checkbox per cell or a choice where a channel has
  `options`. A group's first row sets every kind in it, mixed while they
  differ; a channel that is `unavailable` says why and only turns off; a
  `locked` kind says why it is fixed. Kinds stack on a narrow container.
- `CalendarFeed`: a private calendar feed to copy and open in Google
  Calendar, Apple Calendar or Outlook, and `onReset` to make a new one,
  asking first while an old one exists. `shownOnce` names when the current
  feed was made and last read instead of its address.
- `defineSettings` and `SettingsView`: a reader's own settings as data,
  switches and choices, kept in `localStorage` under a namespace and the
  same in every tab, only what differs from its default stored.
  `settings.values()` follows them, `settings.commands()` is a palette action
  per switch turning it the other way and per choice it is not on, and
  `SettingsView` draws them as rows for a side bar.

  ```ts
  const settings = defineSettings("toy-playground", {
    references: {
      label: "Reference counts",
      type: "boolean",
      default: true,
      commands: { on: "Show reference counts", off: "Hide reference counts" },
    },
  });
  ```

- `useThemeAccountSync`: keeps the `ThemeToggle` choice on the reader's
  account too. The cookie paints the first frame, the account's choice wins
  once it loads, and a choice made here is saved to it; a failed save keeps
  the choice on this device and says so.

## Keys and secrets

```tsx
import {
  ApiKeyManager,
  OneTimeSecret,
  PermissionScopePicker,
  StoredSecretField,
} from "@barqjs/arc";

<ApiKeyManager
  keys={keys.data}
  scopeGroups={SCOPES}
  onCreate={(draft) => api.createKey(draft)}
  onRevoke={(key) => api.revokeKey(key.id)}
/>;

<form.AppField name="token">
  {(field) => (
    <field.StoredSecretField label="Token" stored={store.token} forgettable mustReenter={moved()} />
  )}
</form.AppField>;
```

The fields are `field.*` inside `form.AppField` and hold their own value
with `value`, `defaultValue` and `onChange` outside one.

- `SecretField`: a secret typed in, hidden with a button that shows it, kept
  from autofill and the spelling check. `multiline` makes it a text area drawn
  as dots for a key or a certificate; `"choose"` adds a switch for it, which a
  paste of several lines turns on.
- `StoredSecretField`: a secret the server keeps and never shows. Held as what
  to send: `""` keeps it, a string replaces it and `null` forgets it. Its
  placeholder and line say it is kept, how it ends and since when;
  `forgettable` offers Forget with Keep it to undo, and `mustReenter`, once
  where it is sent has changed, refuses a blank field with why.
- `SecretReferenceField`: a stored secret picked by name and held as a
  reference to it, `{{NAME}}` (`secretReference`, `referencedSecret`). A
  reference to a secret no longer stored stays chosen, named missing and
  invalid.
- `FileOrPasteField`: text pasted in or read from a file chosen or dropped on
  it, a certificate, JSON or a CSV, the file named beside the button; a file
  `accept` or `maxSize` refuses is not read and says why.
- `CopyableField`: a read-only value with a copy button inside its edge, an
  identifier or an address, selected whole when focused.
- `MaskedValue`: a value masked but for its end, a button that shows it (and
  `reveal` fetches it only then), a copy button once known, and `hideAfter`.
- `OneTimeSecret`: a secret shown once after it was made, its copy button,
  when it stops working, and with `onDone` a box to tick before Done. In a
  `FormDialog`'s `result` it is the key a dialog made. `handOffSecret` and
  `takeSecret` carry one to the next page in this tab's memory, never in the
  address.
- `RedactedSecret` and `RedactedText`: where a secret was taken out of text, a
  marker naming it and why, read as "Secret TOKEN"; `pattern` says what a
  redaction looks like.
- `PermissionScopePicker`: scopes to grant, grouped, a checkbox each with what
  it allows (`audience="agent"` reads an agent's words); those beyond
  `allowed` show disabled with why. `scopeSummary` says a set briefly, a scope
  another implies left unsaid.
- `CredentialBindingList`: where each secret something needs comes from, the
  captured value saved, a stored secret or a value typed, with where it is
  saved and what a row still lacks. `credentialBindings` fills in the
  defaults.
- `ApiKeyManager`: keys with what tells them apart, scopes, last use and
  expiry, an expired one marked; Create with a free name, an expiry, scopes
  and the secret shown once; Revoke asked first, with a box such as "Also
  remove the runners" from `revokeOption`.
- `ActiveSessionsList`: everywhere a person is signed in, this device marked,
  Sign out on each and Sign out everywhere else, asked first.
- `ConnectedAppsList`: applications acting for people, each one's access,
  connection, last use and Disconnect asked first, one a policy blocks marked
  with why; `policy` adds the switch that allows them and `endpoint` the
  address they connect at.
- `ConnectionTestDialog`: a dialog that tests a configured connection, with
  one thing to read as well (`probe`), and keeps the outcome in a status line
  for another try, never what it read.

## Data display

- `Indicator`: a count or a dot in a tone, on its own or pinned to the top
  corner at the reading direction's end of what it wraps. The count is in the
  locale's digits and capped at `max` (`99+`); pinned, it carries words for a
  screen reader, `label` or arc's "3 new".
- `AvatarStack`: the people on something, overlapped, on ui's avatar group:
  a photo or initials each, in a list named by the names as the locale joins
  them. A `presence` (`online`, `away`, `busy`, `offline`) is a dot in a tone
  and in words, and the people past `max` are one "+3" read as "3 more".
- `Timeline`: what happened to something, in order, as an ordered list down a
  rail: each event's `title`, `description`, `actor`, an `action` after the
  title, and a marker that is its `icon` or a dot in its `tone`. Its `time` is
  a `RelativeTime` measured from `now` (or a `FormattedDate` with
  `timeFormat="absolute"`). `kinds` describes each kind of event once (its
  label, icon, tone and `verb`, `quiet` to fold the detail into the verb,
  `comment` to draw it as a card), and an unknown kind reads as its own name.
  `groupByDay` puts the events under a heading per day in `timeZone`,
  `filterable` adds a toggle per kind present (`kindFilter` to hold it),
  `onKeyChange` gives each event a star that marks it as a key event, and
  `onLoadMore` adds Show more for a history read a page at a time.
- `ChangeLog` and `FieldChanges`: who changed what, and when. Each entry is
  its actor (a person's avatar, a robot for the system), what they did and to
  what, why, and the fields it moved, each old value struck through to its
  new one, every value a `<bdi>` so a value in another script keeps its own
  direction (`ltr` for a phone number). Entries group by day, and a
  `DataToolbar` over them filters by Who and When, here or, with
  `manualFiltering`, on the server; `params` keeps both in the address and
  `matchesChangeLogFilter` is the test it applies.
- `PropertyList`: a record's properties edited where they are read, drawn
  from a schema of fields: `text` through `InlineEdit`, `choice` through
  `InlineSelect` with each option's icon or a dot in its tone, `people`
  through `EntityPicker`, `date` on a calendar in a popover, and `value` read
  only. Each saves on its own through `onSave(id, value)`, holds while the
  save is out and says why one failed.
- `DescriptionList`: a record's facts as terms and values in a `<dl>`, each
  pair in a `<div>`, with an `action` beside a value. The term sits beside its
  value from the container's `sm` step and above it below that (`layout`
  fixes either), `columns` puts pairs side by side across a wide container,
  and `renders` gives a term or a value another element.
- `StatGroup`: `StatCard`s read together, two across a narrow container,
  three across a middling one and `columns` across a wide one, the cards of
  a short last row growing to fill it; `joined` draws them as one strip with
  a rule between each, `separate` as cards apart, and `loading` loads every
  card at once.
- `ProfileCard`: a person at a glance, a region named by them: their avatar
  with a presence dot, name, title, `PresenceStatus`, actions, contact rows,
  the time where they are (written once the page hydrates, or for `now`),
  and what they wrote about themselves; `variant="panel"` centres a larger
  avatar for a side panel, with `loading` and `missing` states.
- `LinkPreview`: what a link is before it is opened, its site, title, a line
  and a picture. The title is one link stretched over the card that says it
  opens a new tab; the picture and the site's icon are decorative, and
  `onDismiss` adds a remove button of its own. `loading` shows shapes.
- `TemplateGallery`: where something new starts. Category chips filter the
  templates, the cards are `RadioCards` (a blank start first with `blank`),
  and a pane beside them (under them in a narrow box) shows the chosen one
  large and starts from it. `SaveTemplateDialog` keeps something as a
  template, its name, a line and its category, in a `FormDialog`.
- `Tile`: a card for one thing in a collection, with an `eyebrow`, a title, a
  `description`, a `footer`, `actions` and `media` on top or at the start,
  full bleed. With `href` or `onPress` its title is the link or the button,
  stretched over the whole tile so a screen reader hears one name while the
  `actions` stay controls of their own; with `selected` a checkbox named by
  the title holds the choice and a press anywhere on the tile toggles it.
  (ui's `Card` is the plain container.)
- `List` and `ListItem`: rows of things to scan, open and select, on
  `@barqjs/aria`'s grid list: one Tab stop, the arrows between rows and into
  a row's controls, type-ahead, `selectionMode`, and Enter for `onAction`.
  A `ListItem` is ui's `Item` with `media`, a `title`, a `description`, quiet
  `meta` at the end, `actions`, and a `footer` across the row under them
  that takes no room while empty. `virtual` draws only the rows on screen;
  `onLoadMore` asks for more as the end comes into view, with a loading row
  while `isLoadingMore`, and `empty` is what an empty list shows.
  `selectionBehavior="replace"` makes selection follow focus, and
  `disallowEmptySelection` keeps one row chosen. With `reorder`, from
  `listReorder(onReorder)`, each row gets a drag handle (drag and drop is
  bundled only through `listReorder`): a pointer or a finger drags from it, the list scrolling
  near its edges, and the keyboard picks the row up with Enter on the handle;
  `moveButtons` adds buttons that move a row up and down, quiet at the ends,
  and `reorderItems` applies the event. `keyboardNavigationBehavior="tab"`
  keeps every key typed into a field in a row for that field.
- `ChecklistEditor`: a checklist edited in place, a task's subtasks: each
  line a checkbox, its text an `InlineEdit` and a remove button, a field
  under it adding a line on Enter, lines reordering by their handles, and how
  many are done in words and as a bar.
- `SearchResults`: a search across kinds, All and each kind as
  `ResponsiveTabs` with counts. All shows each kind's first few with Show all,
  a kind's tab all of it with Show more; each result links where it opens,
  the query's words marked in its title and snippet, with loading, failed,
  nothing-found and nothing-typed states.
- `TreeView`: a hierarchy to browse and choose from, on `@barqjs/aria`'s
  tree: one Tab stop, Up and Down between rows, Right to open or go in and
  Left to close or go out in the reading direction, type-ahead, and a
  checkbox per row when several can be chosen. A node with `hasChildren` and
  no `children` calls `onLoadChildren` as it opens and shows a loading line
  while its id is in `loadingKeys`; `hasMore` puts a row at the end of a
  level that asks `onLoadMore` for the rest. With `dragAndDropHooks` from
  aria's `dragAndDrop()`, rows drag to reorder or into another, by pointer,
  touch or a drag button the keyboard reaches. `onRename` edits a label in
  place: F2 on a row (or `renamingKey`) opens a field over it, Enter or
  leaving it saves, Escape puts it back, `validateLabel` keeps it open with
  the reason, and focus returns to the row. A node's `end` sits at the row's
  end: a status, unsaved changes. `openOn="enter"` reads as an explorer: a
  press or the arrows select, Enter or a double press runs `onAction`, and
  `onPreview` hears the single press that shows a row without keeping it.
- `KanbanBoard`: columns of cards that move between them, tasks by status
  or leads by stage, each column `@barqjs/aria`'s grid list with its drag
  and drop. A card drags by pointer or touch, or from its drag button by
  keyboard: Enter picks it up, Tab and the arrows choose where, in its
  column or another, and Enter drops it, announced as it goes. `onMove`
  says which cards went where and `applyKanbanMove` applies it to the
  columns. A column counts its cards against its `limit` and turns to a
  warning past it (`strictLimits` refuses a drop into a full one), folds to
  a strip, takes new cards with `onAddCard`, and with `virtual` draws only
  the cards on screen. A card is any content, a `ListItem` usually; the
  columns scroll sideways, snapping one at a time on a phone.

## Table and list views

A list page keeps its state in the address, so a filtered list has a link,
survives a reload and comes back with the back button.

```tsx
const state = useSearchParam("state", { defaultValue: "open", parse: oneOf(STATES) });

<SegmentedControl aria-label="State" param="state" items={STATE_SEGMENTS} />
<DataToolbar
  search={{ label: "Search incidents", param: "q" }}
  filters={[
    { id: "kind", label: "Kind", param: "kind", options: KINDS },
    { kind: "toggle", id: "mine", label: "Started by me", param: "mine" },
    { kind: "date-range", id: "when", label: "Date", param: "when" },
  ]}
  actions={<SavedViews param="view" views={views()} onCreate={saveView} />}
/>
<DataTable
  label="Incidents"
  columns={COLUMNS}
  data={incidents()}
  getRowId={(incident) => incident.id}
  error={failure()}
  onRetry={refetch}
  activeKey={openId()}
  card={{ title: (incident) => incident.title, status: (incident) => <Status … /> }}
  rowActions={(incident) => [{ label: "Acknowledge", inline: true, onAction: … }]}
  footer={<DataTableCount shown={incidents().length} hasMore={hasMore()} onLoadMore={more} />}
/>
```

- `useSearchParam`: any control's value in one search parameter. The default
  is left out of the address, a value `parse` refuses falls back to it,
  writes replace the history entry and keep every other parameter, and
  `debounce` shows each keystroke at once while the address waits for the
  typing to pause; a change from elsewhere (Clear, a saved view, Back)
  replaces what was being typed. `oneOf` is the `parse` for a fixed list.
- `SegmentedControl` and `MultiSegmentedControl`: one held of a few, or
  several with at least one, on ui's toggle group. A segment may carry a
  count and a tone dot, `""` is a segment of its own (a default), the value
  keeps the items' order whatever order they were pressed in, `param` keeps
  it in the address, `name` posts it, and a narrow container scrolls it
  sideways. `SegmentedField` and `MultiSegmentedField` add the label,
  description and error, standalone or as an arc form's field.
- `TimeRangePicker`: the last hour, day, week or month as segments, a
  Custom dialog (a sheet on a phone) of two date and time fields that refuse
  an end before the start, and Live while a preset is chosen.
  `resolveTimeRange` turns a range into its two instants; `param` keeps it
  as `24h` or an ISO interval.
- `DataToolbar` filters come in three kinds: a facet of options (with icons,
  counts and groups; past seven options it takes a field to type into), an
  on-or-off `toggle`, and a `date-range` of presets and two months. `chips`
  are `key: value` filters carried in from elsewhere, each removable, and
  `period` holds the dates a list covers, which Clear leaves alone. Below
  the `md` step the filters fold into one Filters button, counting the ones
  set, that opens them in a sheet.
- `SavedViews`: a list's filters, sort and columns under a name, the
  reader's own or shared, from a menu at the end of the toolbar. With
  `param` a view is the list's search parameters, a link opens it, the
  trigger says "(edited)" once the list moves away from it with Update on
  offer, the reader's default opens when the address names nothing, and
  Rename, Copy link and Delete (asked first) follow what the reader may do.
- `DataTable` states: `error` says in place of the rows that the load failed,
  with the server's words, the request id and Try again while `onRetry`
  runs; `footer` holds a `DataTableNote` or a `DataTableCount` ("Showing 25
  of 120", Load more); `activeKey` marks the row whose sheet is open
  `aria-current`; `density` is the table's own. `card` draws the rows as a
  card list below `md` (`layout="cards"` at every width), `totals` adds
  summing rows (as cards on a phone), and `rowActions` puts one action
  beside the row and the rest in a menu named after it. A selected row a
  filter or a page takes off the screen leaves the selection.
- `SelectionBar` actions: `appliesTo` acts only on the selected rows it fits,
  says how many, and is disabled for none. `onEach` runs one call per row
  (`concurrency` at once), counts them as they settle, and when some are
  refused keeps those selected with the first reason and Retry failed.
- `CellWithNote`: a cell's value with a muted note under it, cut to a line,
  whole in its title and to a screen reader. `OverflowList`: the first items
  then "+3", or the sentence "a, b, c and 2 more", the tail a button opening
  the whole list as a popover, or a sheet under a finger.
- `List` takes `section` and draws a heading over each run of rows that
  share one; the keyboard walks across sections and never stops on a
  heading. `useDateSections` groups by day ("Today", "Yesterday") or month in
  a time zone, and `loadMore="button"` asks for more with Show more rather
  than on scroll.
- `InheritedScopeList`: a scope's own items with a parent's beside them,
  read-only, each in a section named "From Acme organization" that links to
  where they are edited, "None." when empty, and a note under them all.

## Signing in

```tsx
import { AuthLayout, SignInForm } from "@barqjs/arc";

<AuthLayout brand={<Logo />} aside={<Showcase />} footer={<LegalLinks />}>
  <SignInForm
    providers={
      <Button variant="outline" onPress={github}>
        Continue with GitHub
      </Button>
    }
    forgotHref="/forgot"
    onMagicLink={(email) => api.sendLink(email)}
    onPasskey={() => webauthn.get()}
    onSubmit={(values) => api.signIn(values)}
    footer={<Link href="/sign-up">Create an account</Link>}
  />
</AuthLayout>;
```

The screens a signed-out reader meets, each composed from arc's form fields
and from slots, so a product adds its own providers, links and words rather
than forking one. A form's `onSubmit` answers with `ServerErrors`, which land
on the fields they name and above the form.

- `AuthLayout`: the brand above a column holding the form, an `aside` beside
  it on a wide screen and gone on a narrow one, and a `footer`; `wide` for a
  consent screen or a long flow.
- `SignInForm`: an email and a password, `providers` above with "or"
  between, "Remember me", a `forgotHref` link, `onMagicLink` (the password
  gives way to "Send link", then "Check your inbox") and `onPasskey`, the
  WebAuthn call left to the app.
- `SignUpForm`: a name, an email, a password held to its `rules` with a
  `PasswordStrength` under it and a confirmation, and `terms` to agree to; with
  `verifyEmail` it says where the confirmation went.
- `ForgotPasswordForm`, answered the same whether or not the account exists,
  and `ResetPasswordForm`, a new password held to the rules and confirmed,
  then a link to sign in.
- `TwoFactorForm`: a one-time code on ui's `InputOTP`, sent as soon as it is
  whole, with `autocomplete="one-time-code"`; a recovery code instead, a new
  code with `onResend`, and a passkey with `onPasskey`.
- `RecoveryCodes`: the codes left to right, copied together or downloaded as
  a file, and `onConfirm` once the reader says they are saved.
- `PasskeyPrompt`: what a passkey is, one button that runs `onAuthenticate`,
  Retry when it fails, and `onFallback` for another way.
- `PasswordStrength`, `passwordStrength` and `defaultPasswordRules` on their
  own, for a password field of an app's own.

## Collaboration

```tsx
import { CommentThreadList } from "@barqjs/arc";

<CommentThreadList
  threads={threads()}
  currentUser={me}
  mentionables={members()}
  onCreate={(draft) => api.comment(draft)}
  onReply={(thread, draft) => api.reply(thread, draft)}
  onResolve={(thread, resolved) => api.resolve(thread, resolved)}
  onAnchorPress={(thread) => scrollTo(thread.anchor)}
/>;
```

- `CommentThreadList`, `CommentThread` and `CommentComposer`: the comments on
  a document or a record. A thread is an article holding the comment that
  started it and its replies, each with the author's avatar, a `RelativeTime`,
  "(edited)", a dot while unread and its reactions as toggle chips. The quote
  it was started on sits above it as a button to `onAnchorPress`, or says the
  passage has changed once `detached`. Its author edits a comment in place
  (Mod+Enter saves, Escape cancels) and deletes it after `confirm()`; a thread
  resolves and reopens, dimmed while resolved. The list filters open, resolved
  and all with their counts, narrows to one `anchor` behind a chip that lets
  it go, and starts a thread with `onCreate`. The composer sends on Mod+Enter
  and offers `mentionables` after an `@`, chosen with the arrows and Enter,
  each drawn as a mention in the comment. Every change shows at once: a
  handler that returns a promise holds the comment pending until it settles,
  a reply that fails stays with Retry and Discard, and an edit, a delete, a
  reaction or a resolve that fails is taken back and said so. `composer`
  swaps the text box for another: `RichCommentComposer` from
  `@barqjs/arc-chat` writes comments with formatting and mention nodes,
  hands back the same draft, and keeps the editor out of a page that does
  not ask for it.
- `VersionHistory`: the saved states of something, newest first, on arc's
  `List`: each with its author's avatar, a `label` or the author's name, a
  `summary`, a `RelativeTime` and Current on the one in use. The chosen one
  is previewed with `renderPreview`, or compared against the current version
  or the one before it, two previews side by side unless `renderCompare`
  draws the compare (`CodeDiff` from `@barqjs/arc-code` for text). Restore
  asks through `confirm()`, stays pending while the caller's promise runs and
  says so if it fails. Loading rows, an empty state and `onLoadMore` come
  from the list, and the detail sits beside it across a wide container and
  under it across a narrow one.
- `PersonAvatar`: one person's photo, or their initials while it loads or when
  it fails, which `AvatarStack` and the comments draw.
- `ReactionBar`: the reactions on a comment or a message, a pressed chip per
  emoji with its count and who reacted in words, and an add button whose
  menu of `quick` emoji a `picker` replaces (such as `EmojiPicker` from
  `@barqjs/arc-chat`).
- `PresenceDot` and `PresenceStatus`: whether someone is online, away, not
  to be disturbed or offline, in a tone and a shape so colour is never the
  only sign, `anchored` over an avatar's corner or beside a name in words;
  the status they set, an emoji and a line, until it lapses at `expiresAt`
  by itself. `PresenceProvider` keeps everyone's presence and who is typing
  where from one socket (`websocket` in `@barqjs/primitives`), read with
  `usePresence(userId)` and `useTyping(conversationId)`; each typing report
  lapses when the next does not come, and going offline stops it.
- `MemberInvite`, `PendingInvites` and `InviteLinks`: bringing people in.
  `MemberInvite` is an arc form: addresses typed or pasted as `TagInput`
  chips, each checked as it is added (`validateEmail` adds rules of the
  app's own), a role from `roles`, and Send; the addresses the server
  refuses stay in the field with the reason and the rest are cleared.
  `PendingInvites` lists the invitations not yet accepted with their role,
  who sent them and when, an expired one said so, Resend pending while it
  runs and Revoke asked through `confirm()`. `InviteLinks` lists links to
  join by, each with a copy button, its uses and its expiry and Deactivate
  asked first; `onCreate` adds a form for a new one by role, uses and days.

## Notifications

```tsx
import { NotificationCenter, useNotifications } from "@barqjs/arc";

const feed = useNotifications({ initial: notices(), stream: { url: "/api/notifications" } });

<NotificationCenter
  items={feed.items()}
  onMarkRead={(ids, read) => feed.markRead(ids, read)}
  onMarkAllRead={feed.markAllRead}
  allHref="/notifications"
  preferencesHref="/settings/notifications"
/>;
```

- `NotificationCenter`: the bell in an app's top bar, named with its unread
  count, opening the feed in a popover beside it or a sheet from the bottom
  under a finger, with View all and the reader's settings at its foot.
- `NotificationFeed`: the notifications themselves, on a page or in the
  bell's panel. They are grouped under today, yesterday and the dates before
  (`groupBy` takes `"source"` or `"none"`, and an item's own `group` wins),
  each with its actor's avatar or a toned icon, what happened as a link,
  a line of it, where and when, and its own `actions`. An unread one is
  marked in a dot and in words, opening one marks it read, each toggles read
  and unread, Mark all as read reads them all, and All and Unread filter
  them with their counts. It draws placeholders while `isLoading`, Load more
  with `onLoadMore`, and an empty state, "You're all caught up" for unread.
  `now` and `timeZone` let a server and a hydrating page agree on the day.
- `useNotifications`: the list that new ones are added to as they arrive,
  from an event stream (`eventSource`) or a socket (`websocket`) through
  `@barqjs/primitives`, every message in order, with `markRead`,
  `markAllRead`, `remove` and `replace` for the server's own list.

## Media

- `Image`: a picture that holds its place, loads when it is near and fails
  visibly. The box takes `aspectRatio` from the start, so nothing moves when
  the image arrives; it loads lazily unless `priority`, fades in over a
  blurred `placeholder` (a tiny data URL or a colour), and if it cannot load
  shows `fallback`, an icon and "Image unavailable" in arc's words, keeping
  the image's name. One the browser already had when the page hydrated shows
  at once.
- `Gallery` and `Lightbox`: pictures in a grid as many across as fit
  (`minItemWidth`), each thumbnail a button named by its image that opens the
  lightbox at itself. The lightbox is a modal dialog over the whole screen:
  the arrows and the buttons at either side step through in the reading
  direction, Home and End go to the ends, a swipe does the same under a
  finger, `+` and `-`, the zoom buttons or a double press zoom, a zoomed
  image drags to pan, and "Image 2 of 5" is announced as it changes.

- `MediaPlayer`: audio or video on the browser's own element, with
  controls every reader can use. The seek bar is a slider said as "1 minute,
  5 seconds of 3 minutes, 20 seconds"; volume, speed, captions (each of the
  `tracks`, or off) and `chapters` are menus beside it, with the current
  chapter named, and `transcript` lines under the media follow it, the
  spoken one marked and kept in view until the reader scrolls, each a button
  that seeks to itself. Picture in picture and full screen appear where the
  browser has them. With focus inside, Space or K plays and pauses, J and L
  jump ten seconds, the arrows seek five and change the volume, M mutes, C
  turns captions on and off, F goes full screen, Home and End go to the ends
  and a digit to a tenth of the way. A tap on the picture plays or pauses and
  two on either side jump. The controls run left to right on a right-to-left
  page, as a timeline does, while their menus follow the page, and the
  volume slider gives way to the mute button under a finger.
  `durationText` is the time as `Duration` writes it, for a label of an
  app's own.

- `ClipRecorder`: an audio or video clip recorded in the page. Nothing is
  asked of the browser until the reader presses the button that turns the
  microphone or the camera on; a refusal says how to allow it and offers to
  try again, and a missing device says so. Then a device to choose, the
  camera live or a level meter, an optional `countdown`, and a timer against
  `maxDuration`, where it stops by itself. The clip plays back in a
  `MediaPlayer` with Record again and, with `onAttach`, Use, pending until
  the caller's promise settles. The tracks stop as soon as a recording ends
  and when the recorder unmounts, and a status line tells a screen reader
  when recording starts and how long the clip is.

ui's `Carousel` swipes under a finger, steps with the arrows in the reading
direction and has `CarouselPrevious` and `CarouselNext`; `CarouselDots` adds
the slide picker, a button per slide with the current one marked.

## Inputs and pickers

```tsx
import { Chip } from "@barqjs/arc";

<Chip selected={remote()} onSelectedChange={setRemote}>
  Remote
</Chip>;
<Chip onRemove={() => drop("design")}>Design</Chip>;
```

- `Chip`: a compact label that is plain, an action (`onPress`), held on or
  off as a filter (`selected`), or removable (`onRemove`). A filter chip is a
  toggle button that draws a check as well as its fill, so its state never
  rests on colour; the remove button is its own stop, named "Remove" and the
  chip's words. `tone`, `variant` (`outline` or `subtle`) and `size`
  (`sm` or `md`), and `chipVariants` is the shape every tag in arc wears.
- `EntityPicker`: one or several things a server finds as the reader types,
  people, projects, records, on ui's combobox with its list kept as the
  server answers. Each option has its avatar, a `description` and the words
  that matched marked; the chosen ones stay at the top of the list until a
  search is typed, and with `multiple` they are chips the remove button or
  Backspace takes off. The search waits for the typing to pause and aborts
  the request it replaces; a page with a `next` cursor adds Show more,
  `onCreate` adds Create "…" for text no option has, and past `max` the rest
  are held back with the reason. Searching, nothing found and a failed
  search each say so, and `name` submits the chosen ids. `remoteSearch` is
  the same debounced, aborting, paging search for a control of an app's own,
  and what `CommandMenu`'s sources run on.
- `TagGroup`: tags in a row that wraps, on `@barqjs/aria`'s tag group: one
  Tab stop, the arrows moving in the reading direction, Delete removing the
  focused or selected tags, and focus kept on the group when the last one
  goes. `onRemove` gives each tag a remove button, `selectionMode` makes them
  selectable, `maxVisible` shows a few with a button for the rest,
  `onClearAll` adds Clear all, and `label`, `description` and
  `errorMessage` frame it as a field.
- `TagInput`: tags typed one at a time, each ended by Enter or a comma, and
  a pasted list split into a tag per entry. A repeat, a tag past `maxTags` or
  one `validate` refuses stays in the input with the reason under it, so
  nothing typed is lost. Backspace in the empty input moves to the last tag,
  where a second removes it. It is `field.TagInput` in a form, holds its own
  value with `defaultValue`, and with `name` submits a hidden input per tag.
- `TimeField`: a time of day typed segment by segment in the locale's order
  and digits, held as a `Time`. `TimePicker` adds a button that lists a time
  every `step` minutes between `minValue` and `maxValue` (or the `times`
  given), written in the locale's own clock, so a phone picks one with a tap.
  Both are `field.TimeField` and `field.TimePicker` in a form, and stand
  alone with `value` or `defaultValue`. Segments grow to a finger's height
  under a coarse pointer, `DateField`'s as well.
- `DateRangeField`: a start and an end day from two months of calendar, on
  `@barqjs/ui`'s `DateRangePicker`, with `presets` above it, or `"common"`
  for today and the last 7, 30 and 90 days in arc's words. Its trigger is
  named by the label and then the range it shows, and with `name` a plain
  form posts an ISO interval, `2026-03-01/2026-03-07`.
- Colour, on `@barqjs/aria`'s colour behaviours, held as a hex string
  (`#7f00ff`, or `#7f00ff80` with alpha):
  - `ColorPicker`: a button showing the colour, named by the label and the
    colour, opening a `ColorEditor`;
  - `ColorField`: hex typed, committed on Enter or blur and stepped by the
    arrows, with the colour drawn at its start;
  - `ColorSwatches`: a set of swatches as a listbox, each named by its colour
    in the locale's words unless given a label, the chosen one ringed;
  - `ColorEditor`: an area, a hue slider, an alpha slider with `alpha`, a hex
    field, the browser's eye dropper where there is one, and `swatches`, all
    one colour;
  - `ColorArea` and `ColorSlider` on their own, their thumbs a finger's size
    under a coarse pointer.

  The three fields are `field.ColorPicker`, `field.ColorField` and
  `field.ColorSwatches` in a form.

- `CurrencyField`, `PercentField` and `UnitField`: a number written and read
  in the locale, on `@barqjs/aria`'s number field: `$1,234.50` in a
  `currency`, `25%` held as `0.25`, `12 kg` in a `unit` as
  `Intl.NumberFormat` names it. Typed with the locale's separators and
  digits, stepped by the arrows and by − and + buttons a finger can reach
  (`hideSteppers` leaves them out), and `field.CurrencyField` and the rest in
  a form.
- `PhoneField`: a region, listed by its name in the locale with its calling
  code, and the number as it is dialled there, held in E.164
  (`+201001234567`). A number typed or pasted with a `+` picks its own
  region; the input brings up the dial pad and the browser's autofill, and a
  number too short or too long to dial says so when the field is left.
  `parsePhone` and `formatPhone` are the same reading and writing on their
  own.
- `Rating`: a score in stars, as a radio group with each star named ("3
  stars"), the arrows choosing in the reading direction and the stars under
  the pointer filling as a preview; `allowClear` takes a score back.
  `isReadOnly` shows a score, a fraction included, as one image read "Rated
  3.5 out of 5".
- `RangeSlider`: a low and a high value on one track, the two thumbs named
  "Minimum" and "Maximum" before the label, the range written beside it in
  the locale with `formatOptions`, and the ends kept from crossing.
- `RadioCards` and `CheckboxCards`: a few options, each a card with a title,
  a line about it and an icon, the whole card the press target. One Tab stop
  for the radios with the arrows choosing, a checkbox per card for the
  other; the cards drop to fewer columns as the room narrows, to one on a
  phone (`minCardWidth`).
- Files:
  - `FileDropZone`: files dropped, pasted or picked, with a button that opens
    the picker, which is the way in on a touch screen. Each is held to
    `accept`, `maxSize` and `maxFiles`, and the rest are listed under the
    zone with why and announced.
  - `useUploadQueue`: files sent `concurrency` at a time through the caller's
    `upload(file, { onProgress, signal })`, cancelled (the request aborted),
    retried or removed one by one.
  - `UploadQueue`: that queue as ui attachments, a thumbnail for an image, a
    bar while it uploads, the size in the locale, and cancel, retry and
    remove named after the file.
  - `FileUpload`: the zone and the queue together.

- `ImageField`: a picture chosen, cropped and uploaded, an avatar (`shape`
  `"avatar"`, round) or a logo or cover (`"image"`). Empty, it is the
  `FileDropZone`, its button the way in on a touch screen, and the type and
  `maxSize` (5 MB) are checked before anything is sent. A picture opens in a
  crop dialog, a sheet on a phone: it is dragged, moved by the arrow keys and
  zoomed by `+`, `-`, the wheel or a slider under a frame of one of
  `aspects`, round for an avatar, and the frame stays covered. The crop goes
  through arc's upload queue to the caller's `upload`, its progress shown,
  cancelled or retried, and the URL it resolves with is the value. Once set,
  Change and Remove sit beside it, and `onChooseFromLibrary` adds a picture
  already uploaded. `crop={false}` sends the file as it is. `ImageCropper` is
  the crop on its own, and `cropArea` and `cropImage` the arithmetic and the
  canvas behind it.

## Form fields

```tsx
import { CheckboxGroupField, RepeaterField, SlugField, fieldRules } from "@barqjs/arc";

<form.AppField name="slug">
  {(field) => <field.SlugField label="Address" source={name()} prefix="acme.app/" />}
</form.AppField>;
```

Each is `field.*` inside `form.AppField` and holds its own value with
`value`, `defaultValue` and `onChange` outside one.
`labelPlacement="start"` puts a field's label in a column beside its
control, `--arc-field-label-width` wide, for a dense form read as a
property sheet.

- `TextField` and `TextareaField` take the direction of what is typed, so
  Arabic reads right to left in an English form; an empty one keeps the
  page's. `textDirection` is the rule, the first strong letter's.
- `IdentifierField`: a name rewritten to a `convention` as it is typed
  (`upper-snake`, `snake`, `kebab`, `filename`), the caret kept and the rule
  said under it. `TagInput` takes `line` for a short list typed as one
  comma-separated line, normalised and checked when left.
- `SlugField`: follows `source` until typed over, steps past `taken`
  (`acme-2`), asks `checkAvailability` once typing pauses, shows a URL
  `prefix`, and with `collapsed` reads as "Its address is …" with Change.
  `slugify` and `freeSlug` are the rules.
- `SuggestionField`: free text with values in use offered under it; a new
  one is as good as a listed one.
- `InlineEdit` and `InlineSelect`: a value edited where it is read. Enter or
  leaving saves, Escape puts it back, a promise holds it pending and a
  rejection keeps the reason; the select keeps a value that left its
  options and offers `noneLabel`.
- `SelectField` options take a `hint` the trigger leaves out and a `group`;
  `noneLabel` adds an option holding `null`, and a saved value no longer
  listed stays one.
- `CheckboxGroupField` and `RadioGroupField`: options as rows with a line and
  a `caveat`, in a column, a wrapping row or a grid. The checkboxes hold the
  options' order, keep a held value the list lacks, take `shortcuts`, can be
  switches, and with `isRequired` ask for one once touched or submitted.
  `RadioCards` and `CheckboxCards` take a full-bleed `media` per option.
- `ChecklistField`: a bordered list of checkbox rows with what each carries
  at its end, a search past `searchable` rows that counts what it leaves, a
  free entry with `onAdd`, and a summary or a warning under it.
- `ThemePicker`: light, dark and system as cards drawing each theme small,
  or `segmented`; it sets the provider's scheme and tells `onChange`.
- `OptionalLimitField`: a limit inside a sentence, switched off to `null`
  (or blank meaning none with `mode="blank"`), its number restored when
  switched back on. `PairedNumberField`: two numbers held as one pair, `null`
  when both are empty, one error line when only one is filled.
- `ColorField` and `ColorPicker` take `contrastWith`, colours the choice
  must read against, warning with the WCAG ratio; `contrastRatio` is it.
- `OptionGroup`: options folded under a title and a summary of what they
  are set to, its fields mounted while shut, opening and saying so when one
  named in `fields` takes an error.
- `fieldRules` and `FieldRule`: fields shown, disabled with a reason or
  bounded by the others, declared once; `prune` drops what the rules hide
  before it is saved.
- `RepeaterField`: rows of the same fields on a form array, added, removed
  and moved through the array field so errors move with them, every button
  named after its row and focus following. `StepSequenceEditor`: steps in an
  order that matters as cards that fold, each header its number, `title` and
  `summary` and buttons that move, duplicate and remove it, a new step
  opening and taking focus. `OrderedMemberList`: people in an order, a
  rotation's turns, numbered, moved by buttons or a drag, removed, and added
  from a search that leaves out those already listed. `CollectionField`: a table of
  sub-records, cards on a phone, each added and edited in a sheet with a form
  of its own.
- `AddressFields`: an address laid out as its country writes it, its region
  and postal code named as there, each input with its autofill token and a
  `section` keeping two addresses apart.
- `FileField`: files sent as they are picked, held as what the server
  stored; the form cannot submit while one is on its way and says why.

## Actions

```tsx
import { ActionBar, IconButton, SplitButton, Toolbar } from "@barqjs/arc";

<IconButton label="Delete" onPress={remove}>
  <Trash2 />
</IconButton>;
<SplitButton onPress={send} actions={[{ id: "later", label: "Send later", onAction: schedule }]}>
  Send
</SplitButton>;
```

- `IconButton`: a button that is an icon, its `label` required: the label
  names it and shows as a tooltip on hover and keyboard focus, with a
  `shortcut` beside it. The tooltip only repeats the name, so a touch screen
  loses nothing.
- `SplitButton`: a default action and its alternatives in one control, two
  buttons welded by ui's `ButtonGroup`, each its own stop; the arrow opens a
  menu of `actions`, a destructive one drawn as such. `type="submit"` makes
  the default action its form's submit, so Enter in a field runs it.
- `ActionBar`: a page's or a record's actions in a row that keeps the most
  important in view as it narrows, moving the rest into a More menu by
  `priority`, on `@barqjs/aria`'s action group: one Tab stop, the arrows in
  the reading direction, and ui's menu for what collapsed.
- `Toolbar`: controls that Tab enters once, on `@barqjs/aria`'s toolbar, the
  arrows moving between them and coming back to the last one used.
  `floating` is a pill over the content; `docked` is a bar along a pane's
  bottom that holds to the bottom of a compact screen, clear of the home
  indicator. `ToolbarSeparator` divides it.

ui's `ToggleGroup` is the toggle button group: single or multiple, on
`@barqjs/aria`'s toggle group, with the arrows in the reading direction.

## Overlays

- `Tearsheet`: a large task in a layer over the page, the whole screen on a
  phone and nearly all of it on a wide one, rising from the bottom so the
  page it came from shows above it. A heading, a body that scrolls, an
  `influencer` panel at the start for steps or filters (hidden on a compact
  window), and actions at the foot clear of the home indicator. A press
  outside does not close it unless `isDismissable`, and like `DetailSheet`
  its open state can be a search parameter's.
- `ResponsiveOverlay`: one overlay that is what the screen suits: a dialog,
  or with `desktop="popover"` a popover beside its trigger, on a wide screen
  with a mouse, and a sheet from the bottom, dragged down to close, below
  `breakpoint` or under a finger at any width. The same heading, body,
  footer and open state in each; a server and a hydrating page draw the wide
  one. `useCompactOverlay` is the same question for an app's own overlay.
- `DockedPanels` and `DockedPanelToggle`: a page with one panel docked
  beside it at a time (details, comments, an assistant), which the page
  makes room for rather than sitting under. The panel is a named landmark,
  not a dialog, so the page stays in reach; its edge is ui's resizable
  handle, which the arrows move and Enter folds, and its width is
  remembered under `storageKey`. A toggle is pressed while its panel is
  open and carries its `count`; the close button or Escape inside the panel
  closes it and gives focus back to its toggle. A panel's `footer` stays
  pinned under its content. Below `breakpoint` (`lg`) or under a finger the
  panel is a sheet over the page instead.
- `InlineAlert` and `Banner`: a message in a tone with its icon, a `title`,
  `actions` and, with `onDismiss`, a button that hides it. `InlineAlert`
  sits in the content with an edge and a corner; `Banner` runs across the
  top of a page, its actions beside the message on a wide screen and under
  it on a narrow one. A danger interrupts a screen reader and the other
  tones wait their turn, which `live` overrides. (ui's `Alert` has the
  default and destructive looks alone.)
- `Tour`, `Coachmark` and `Spotlight`: a guided sequence of notes, each
  pointing at a part of the page (`target`, a selector or a function) with
  the page dimmed around it. A coachmark is a dialog beside its target named
  by its title: focus moves in and goes back after, Next, Back and Skip are
  buttons, Escape skips the rest, and a press elsewhere does not end it. Each
  target is scrolled into view, at once under reduced motion, and a step
  whose target is not on the page is passed by. `useTourProgress(key)`
  remembers in `localStorage` whether a tour was seen and where it was left,
  so it shows once and a reload resumes it.

## Feedback and states

```tsx
import { ActionMenu, EmptyState, StatusPage, confirm, openModal, useAction } from "@barqjs/arc";

const answer = await confirm({
  title: "Delete the role?",
  tone: "danger",
  confirmLabel: "Delete role",
  field: { kind: "select", label: "Move its holders to", options: roles },
  action: (role) => api.deleteRole(id, { moveTo: role }),
});

<EmptyState kind="filtered" onClearFilters={clear} />;

export const Route = createFileRoute("/checks/$id")({
  errorComponent: (props) => <ErrorPage error={props.error} reset={props.reset} />,
  pendingComponent: () => <PageSkeleton template="record" />,
});
```

- `confirm()` with `field` resolves `{ value }` or `null`: a checkbox ("Also
  delete its runners"), a choice ("Move its holders to") or words (`kind:
  "text"`, the reason for an audited change, required unless `optional`).
  `typeToConfirm` holds the button until a name is typed, the name set apart
  in the label wherever the language puts it. `details` draws what is lost.
  `action` runs inside the dialog: the buttons pend, Escape waits, and a
  failure stays in the question as the server's words made a sentence.
  `dependents` loads what depends on the thing as the dialog opens ("Checking
  what depends on it…"); blockers refuse the action in a list of links with
  an "and N more" tail, and otherwise the affected and the `fallback` they
  read are named.
- `ActionMenu`: the `•••` menu of a row or a record, its regular actions
  first and its destructive ones after a separator, each of those confirmed
  naming what it removes and run inside the question. A regular action's
  failure is a toast; its items are 40px on a phone.
- `defineModal`, `openModal`, `preloadModal` and `ModalHost`: a modal named
  once with how its component is fetched, opened by that definition from
  anywhere, resolving with what it `resolve`s or `undefined` when dismissed.
  The component draws its own overlay from `modal.isOpen()` and
  `modal.onOpenChange`. Opening the modal on top again joins it, a slow fetch
  shows a busy dialog and a failed one a Retry, a change of path dismisses
  all but `keepOnNavigation` ones, and the host lets one go after its exit.
  `ArcProvider` mounts the host when the first modal opens.
- `ResponsiveOverlay` and `Tearsheet` take `param`, so a link to `?create`
  opens them, their trigger still opens them, and closing takes the
  parameter and `clearParams` out of the URL with a replace. `useOpenParam`
  gives any dialog the same. `Tearsheet size="full"` covers the screen for an
  editor, its `actions` in a bar across the top whose close button comes
  first, where focus starts.
- `useAction` and `ActionError`: a mutation's pending state, its success
  toast and its failure, a toast or, with `inline`, an alert where it
  happened. `serverProblem`, `serverMessage`, `serverErrors` (for
  `setServerErrors`), `serverErrorKind` and `routeError` (a 404 as the
  router's not-found) read an API's error, whatever shape it threw.
- `EmptyState` kinds: `filtered` ("No matches", with Clear filters from
  `onClearFilters`), `restricted` (naming who grants access from
  `grantedBy`, joined in the locale), `done`, and the plain `empty`.
- `SuccessState`: the end of a flow that worked, a tick in the success tone,
  numbered next steps, actions and a help line, announced politely.
- `StatusPage`, `ErrorPage` and `NotFoundPage`: a whole page for not found,
  forbidden, gone, signed out, offline, unreachable and failed, with the code,
  a first heading and the way out the kind allows: home and back, signing
  in, or Try again. `ErrorPage` reads the kind off the error a route threw,
  and keeps an unforeseen failure's code and message behind Details.
- `PageSkeleton`: a list, record, form, dashboard, settings or review page
  while it loads, a busy status named "Loading".
- `Value`: a value that may legitimately be absent, the absence in arc's
  words (`never`, `none`, `notSet`, `noLimit`, `nobody`) or the caller's
  (`absentText`), "Not recorded" otherwise, and a dash read "Not applicable".
- `Countdown`: time left to `to`, or elapsed since `from`, a `timer` that
  tones at `warnAt` and `dangerAt`, tells a screen reader how long is left
  once a minute and as each threshold passes, says time is up and calls
  `onExpire` once. `now` lets the server and the hydrating page agree.
- `SessionExpiryWarning`: within `warnWithin` of the end, a warning with the
  live countdown and Keep alive (idle) or Extend (at the limit); once ended, a
  danger alert.
- `LifecycleNotice` and `RestoreButton`: the strip on an archived or deleted
  item (who, when, when it is purged, and Restore), and a Restore button
  named for its row. Archiving and deleting ask through `confirm()`.
- `useDocumentWorkflow` and `DocumentWorkflowBar`: a document reviewed in
  stages (draft, in review, completed), Start while there is none, Publish
  held while anything is unsaved, and completed locking the editor that reads
  `locked()` until it is set back.

## Metrics and meters

```tsx
import {
  LegendFilter,
  Meter,
  SegmentedBar,
  Sparkline,
  TallyProgress,
  UptimeBar,
  UsageList,
} from "@barqjs/arc";

<UsageList
  aria-label="This month"
  items={[
    { key: "minutes", label: "Browser minutes", used: 412, limit: 500 },
    { key: "checks", label: "Checks", used: 38, limit: null },
  ]}
/>;

<TallyProgress
  label="Tests finished"
  total={50}
  segments={[
    { key: "passed", label: "Passed", value: 40, tone: "success" },
    { key: "failed", label: "Failed", value: 3, tone: "danger" },
  ]}
/>;

<UptimeBar label="API" cells={days} startLabel="90 days ago" endLabel="Today" />;
```

Small readings that sit in a card, a row or a header, each said in words
so neither a bar's length nor its tone is the only way to tell it.

- `Meter`: a reading against its range as a bar, the `Gauge`'s linear
  sibling: a meter on `@barqjs/aria` named by its label, its reading written
  beside it and read as written ("412 of 500"), its tone changing at each
  of `thresholds` (`gaugeTone`).
- `UsageList`: what is used against what is allowed, a `Meter` each. An item
  turns to a warning from `warnAt` of its limit and to danger at it, and
  says so in words ("Near the limit", "Over the limit"); a `null` limit says
  "no limit" and draws no bar. `usageState` is the rule on its own.
- `SegmentedBar`: a whole split into shares in tones, a request's phases or
  storage by kind, with a legend counting each (or giving its share); a
  larger `total` leaves the rest of the track empty. Without its legend it
  is an image whose name says every share.
- `TallyProgress`: progress through a batch split by how each finished: a
  progress bar reading "43 of 50 finished" (or "All 50 finished"), filled
  by outcome over the empty track of those to come, with a count each.
- `UptimeBar`: how something held up, a cell a day or a run in a tone, with
  the share up beside its name and an optional key. The cells are one Tab
  stop: the arrows (in the reading direction), Home and End walk them, and
  the cell under the pointer, a finger or the focus shows its day, state,
  share and notes in a tip, which each cell's name also says.
  `uptimeState` and `thresholds` place a share.
- `SignalMeter`: a connection's quality as four bars, a meter reading its
  level in words ("Fair"), the level beside it with `showLabel`.
- `MetricRating`: how a measure reads, a `Status` saying "Good", "Needs
  improvement" or "Poor" in its tone; `rateMetric` places a value between
  bounds, lower or higher better as they run.
- `StagePath`: where a record stands along its stages, behind it ticked and
  said completed, its own filled and current, those ahead plain, the
  chevrons pointing the reading direction's way; an `outcome` shows where
  and how it left the path. It only reads (`Stepper` is the path a person
  walks) and scrolls sideways where the stages do not fit.
- `CountUp`: a figure that counts up as it scrolls into view. The server
  and the hydrating page write the final figure, reduced motion keeps it,
  and a screen reader reads the final figure once.

- `Sparkline`: a trend with no axes, as a line, an area or bars, its numbers
  in words; `domain` keeps a column of them on one scale. `StatCard` draws
  its trend with one.
- `LegendFilter`: a legend that is also a filter, a toggle chip per series
  or kind, pressed while shown, with a check as well as its swatch. In a
  narrow box the chips fold into one button whose menu holds the same
  choices as checkboxes, says how many are shown and shows all again.

For full-size visualisations (`ComboChart`, `DonutChart`, `FunnelChart`,
`Gauge`, `Heatmap`, `ScatterChart`, `ChartDataTable`), install
[`@barqjs/arc-charts`](https://www.npmjs.com/package/@barqjs/arc-charts).

## Structured data and sharing

```tsx
import {
  InvokeForm,
  JsonSchemaFields,
  SchemaValueField,
  ShareDialog,
  SnippetValuesProvider,
  TemplateTokenField,
  ValueInspector,
} from "@barqjs/arc";

<ValueInspector value={payload()} />;
<ShareDialog state={workspace()} trigger={<Button>Share</Button>} />;
```

- `ValueInspector`: a structured value (`InspectedValue`: objects with an
  optional tag, lists, strings, `bigint` integers, decimals, times, booleans,
  null) as a foldable tree, one Tab stop, each leaf coloured in the code
  palette. Long strings truncate at `truncateAt`; `Mod+C` copies the focused
  value (`inspectedJson`) and `Mod+Shift+C` copies its path (`inspectedPath`).
  `bytes` show as shortened hex with their length and open to what they
  decode to; `inspectJson(value)` reads a JavaScript or parsed JSON value and
  `inspectJsonText(text)` JSON text with its integers and decimals exact;
  `compare={before}` marks what was added, removed and changed, says what a
  changed leaf was and opens what holds a change. JavaScript's own values
  have kinds of their own (`undefined`, `symbol`, `function`, `error`, `map`
  and `set` with values as keys, a document's `node`), and a `remote` value
  is read as its row opens, each opening a level deeper, so another realm's
  object opens as far as the reader goes. `inline` draws the one-line form
  a console writes (`{a: 1, b: {…}}`, `inspectedSummary` as text), and
  `rootRow={false}` starts the tree at what the value holds. The values and
  their text alone are `@barqjs/arc/inspected`, with no rendering.
- `InvokeForm`: a typed call of a function (`CallableSignature`): a field per
  parameter from its schema, checked against it before the call (whole
  numbers and decimals as typed, `minimum` to `exclusiveMaximum` compared
  exactly past a double's precision, `minLength`, `maxLength`, `pattern` and
  item counts) with each refusal on its field and the first one focused, any
  field written as code (`raw`) or filled from `sources`, the modes as one
  button or a split button (read and write told apart), `extras` for
  signers or witnesses, and the outcome as a `ValueInspector` with its cost,
  facts and the engine's refusals on the parts they name. `history` keeps
  each signature's last arguments.
- `SchemaValueField`: edits a value from a JSON Schema field by field (objects,
  optional properties, reorderable lists held between `minItems` and
  `maxItems`, `prefixItems` tuples with a field per position, enum segments,
  boolean switches, per-path `partErrors`), standalone or as
  `field.SchemaValueField` in an arc form.
- `JsonSchemaFields`: renders a JSON Schema's fields for documentation (required
  first, nesting, `oneOf` variants, cycle protection); `jsonSchemaExample`
  synthesizes a matching example value.
- `TemplateTokenField`: text input referencing variables and secrets as
  `{{NAME}}`, offering completions after `{{` and flagging unknown tokens.
- `SnippetValuesProvider`, `useSnippetValues`, and `SnippetValue`: fills docs
  and setup snippets with server examples first and the reader's own values
  (`resolve`, `readerOrigin`) once live.
- `ShareDialog`: compresses `state` into a URL hash link via
  `@barqjs/primitives`' `urlStateLink` (`deflate-raw`, base64url), optionally
  updates the address bar, reports compression stats, warns past `maxLength`,
  and adapts between a dialog and a mobile sheet.

## Companion Packages

Heavy domain suites live in dedicated companion packages so apps only install
and bundle what they use. Every companion shares `@barqjs/arc`'s theme tokens,
density, contrast, i18n, and accessibility conventions.

| Package | Purpose | Links |
| --- | --- | --- |
| `@barqjs/arc-charts` | Accessible TanStack Charts visualisations (`ComboChart`, `DonutChart`, `FunnelChart`, `Gauge`, `Heatmap`, `ScatterChart`, `ChartDataTable`) | [npm](https://www.npmjs.com/package/@barqjs/arc-charts) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-charts) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/arc-chat` | Messaging, AI chat (`AIChatPanel`), voice/video calls, Unicode `EmojiPicker`, `ChatComposer`, `MessageEditor`, `RichCommentComposer`, pinned/scheduled panels | [npm](https://www.npmjs.com/package/@barqjs/arc-chat) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-chat) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/arc-code` | Code blocks, CodeMirror 6 `CodeEditor`, `CodeDiff`, `CodeTabs`, `EditorTabs`, `TerminalBlock`, and LSP client + `./worker` server tooling | [npm](https://www.npmjs.com/package/@barqjs/arc-code) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-code) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/arc-editor` | Lexical `RichTextEditor`, `BlockEditor`, SSR `RichTextRenderer`, DOCX import, custom blocks/extensions, and optional `./collaboration` Yjs binding | [npm](https://www.npmjs.com/package/@barqjs/arc-editor) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-editor) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/arc-monaco` | Monaco `MonacoEditor` and `MonacoDiff`, live Arc token theme sync + 16 built-in themes, and reactive `monacoLanguageClient` LSP bridge | [npm](https://www.npmjs.com/package/@barqjs/arc-monaco) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-monaco) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/arc-terminal` | `@wterm/dom` `Terminal` emulator, virtual POSIX shell (`createVirtualShell`), and optional `unkernel` browser Linux VM backend | [npm](https://www.npmjs.com/package/@barqjs/arc-terminal) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-terminal) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/arc-workbench` | IDE and playground chrome: `Workbench`, `Pane`, `FileExplorer`, `virtualFs`, `Repl`, `ProblemsPanel`, `TestResults`, `CheckResults`, `AssertionList`, `PipelineSteps`, `StackTrace`, `ConsoleLogView`, `OutlineView`, `StatusBar` | [npm](https://www.npmjs.com/package/@barqjs/arc-workbench) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/arc-workbench) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/diagram` | Whiteboard diagrams on Excalidraw's element model: SSR SVG viewer, canvas editor, Mermaid import, and Yjs collaboration | [npm](https://www.npmjs.com/package/@barqjs/diagram) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/diagram) · [Arc Gallery](https://salamaashoush.github.io/barq/arc/) |
| `@barqjs/ui` | Accessible base component primitives and 24 compiled themes that `@barqjs/arc` builds on and re-exports | [npm](https://www.npmjs.com/package/@barqjs/ui) · [GitHub](https://github.com/salamaashoush/barq/tree/main/packages/ui) · [Docs](https://salamaashoush.github.io/barq/) |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
