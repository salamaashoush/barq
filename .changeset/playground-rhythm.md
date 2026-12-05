---
"@barqjs/arc": minor
"@barqjs/arc-workbench": minor
"@barqjs/arc-playground": minor
---

`@barqjs/arc`'s IDE scale leaves `--spacing` to the density, so `density="compact"` with `scale: "ide"` is compact. It sets `--text-lg` and `--text-xl` to 14px, `--text-2xl` to 16px and `--blur-xs` to none. `@barqjs/arc/style` adds `rhythm` (a bar, a row, a control, an inset, an icon button's edge, a gap and a glyph, each a multiple of the step rounded to a whole pixel), `panel.bar`, `panel.toolbar`, `panel.padded`, `panel.note` and the tab treatments, `menu` for ui's Command, `type.section`, `edge.barRule` and `control.iconButtonSize`. `glyph` sizes are whole pixels. `IconButton`, `ActionMenu`, `CopyButton` and `ThemeToggle` draw `icon-xs` and `icon-sm` at a row's control with a 14px glyph. `TreeView` rows are a row tall, indent by their chevron's box and read `--tree-inset`. `ResponsiveTabs` with `fill` is a bar tall with the open tab's line on its rule. `ContextPicker` sizes to its options, names groups as sections and draws no chips; `CommandMenu` hangs from the top of the window with a list a whole number of rows tall. `AccountCard`'s `strip` is padded and ruled rather than sunken, and `InvokeForm` names a function's kind in words. `ProviderPicker` leaves the connecting provider's row enabled, so its Cancel can be pressed.

`@barqjs/arc-workbench`'s title bar is 36px with every control 24px, the activity bar 36px with 16px glyphs, a pane's header and a tab strip 32px, a row 24px, all from one 11px inset under a compact step. `FileExplorer` draws its header with `PaneHeader`. `PaneSection` loses `bodyPadding="list"`, its rows carrying the inset themselves, and shows its count as a number. An empty part says so from its top on the inset; `centeredEmptyState` is gone. `ConsoleLog`, `Repl`, `RunLog`, `ResultTree`, `CatalogView`, `WorkspaceSearch` and `PipelineSteps` take the shared toolbar, and logs colour a level's words rather than band its line.

`@barqjs/arc-playground`'s `ProjectsDialog` lists templates and examples as radio rows under section labels in place of the card gallery, and `ProjectTemplate` loses `thumbnail`. `PreviewFrame`'s bar is a tab strip tall.
