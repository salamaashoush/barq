# @barqjs/arc-workbench

## 0.2.0-next.6

### Patch Changes

- @barqjs/arc@0.2.0-next.6
  - @barqjs/arc-code@0.2.0-next.6
  - @barqjs/aria@0.2.0-next.6
  - @barqjs/core@0.2.0-next.6
  - @barqjs/css@0.2.0-next.6
  - @barqjs/lucide@0.2.0-next.6
  - @barqjs/primitives@0.2.0-next.6
  - @barqjs/ui@0.2.0-next.6
  - @barqjs/web@0.2.0-next.6

## 0.2.0-next.5

### Minor Changes

- 0550875: `ActivityBar` takes an `end` and `Workbench` an `activityEnd`: buttons pinned to the activity bar's foot under the views, drawn as the views' buttons are and in the same Tab stop, for a Settings gear.
- 6e7c0ef: `CatalogView` lists what a network holds by group and scope, reads children as they open or as a search needs them, and previews or opens a node. `SymbolPage` lays out one module or contract: header, pinned values, facts, and a tab per section of members with the chosen member's body beside the list.
- 465bdef: `@barqjs/arc-workbench`'s `FileExplorer` takes `include`, the entries it lists, as an editor's `files.exclude` hides `.git`. `virtualFs` and `treeOfPaths` are importable without JSX from `@barqjs/arc-workbench/fs`.
- 6e7c0ef: `PipelineSteps` takes a step's `targets`, open under it only where they disagree or one failed, an `outcome` word, `cost`, `icon`, `detail` and `location` on steps and targets, `busyAfter`, `onOpenLocation` and `flush`. Steps keep their row and the reader's opening across runs.
- adb8883: `@barqjs/arc-playground` runs a workspace's TypeScript tests in a worker of the preview origin (`previewServer`'s `tests`, `isTestFile`, `previewTests`, `discoverTests`, `workspaceTests`), keeps projects in the browser (`projectStore`, `projectZip`, `readProjectZip`, `readProjectFiles`, `downloadProject`, `ProjectsDialog`), and composes a whole playground with `createPlayground`. `hostPreview` takes `owns`, so several hosts serve one window, and `services` for its own pages; `previewConsole` attaches a tests session under a `tests` context.

  Its npm install leaves an optional peer that neither the project nor the host provides uninstalled, so importing it fails as Node's would and a package's fallback takes over, and a project with no `package.json` gets no lock file for the host packages its adapter imports.

  `@barqjs/arc-code`'s `portTransport` is in its CodeMirror-free `./language` entry as well as the main one.

  `@barqjs/arc-workbench` adds `treeOfPaths`, a tree from files by their paths. Its `TestResults` stacks its result under the tree when its own width is narrow, as in a side bar, rather than when the page is.

- d01eac6: `@barqjs/arc-playground` sends the preview's console to the playground: `previewConsole` holds every page's and worker's console calls, uncaught errors and requests, with stacks traced to the workspace; `PreviewConsoleView` shows it; `PreviewFrame` takes `console`, `overlay` and `onOpenLocation` and draws `PreviewOverlay` over the page; `hostPreview` takes `onSession` and `onNetwork`. `PreviewMessages.problems` is now `errors` and `warnings`.

  `@barqjs/arc-workbench`'s `LogEntry` gains `args`, `location`, `stack`, `group`, `repeat`, `context`, `kind` and `table`, and `ConsoleLogView` gains contexts, `-word` and `/regex/` filters, timestamps and preserve log toggles, `onClear` with Ctrl+L, `onOpenLocation` and a prompt (`onEvaluate`). `StackTrace` takes `onOpenFrame`.

  `@barqjs/arc`'s messages gain the console's words.

- 8854bf6: `@barqjs/core`'s `children()` carries `isEmpty()`: whether the resolved parts draw nothing, which a conditional JSX prop compiled to a Block cannot say through `!== undefined`.

  `@barqjs/arc` adds `Given`, which draws a wrapper around a part only while it has content, resolved where it is drawn; `ContextPicker`, `DetailSheet`, `ResponsiveOverlay`, `FormDialog`, `FormSheet`, `Tearsheet` and `Coachmark` use it. `confirm()` text fields take `secret` for a password. `CommandMenu` opens on F1 as well as Mod+K. `Meter` fills the line it sits in.

  `@barqjs/arc-workbench`'s `ReplCommand.args` also receives a `ReplArgument`, the index of the argument typed and the ones before it. Enter runs a REPL command typed in full. A view's or panel's Show command moves focus into it.

  `@barqjs/arc-monaco` leaves F1 to the page's palette. `@barqjs/arc-code`'s gutter paints the surface colour, `--code-surface`, so scrolled code does not show through it.

  `@barqjs/ui` draws page-wide hosts in the first `<Hosts />` only, and `@barqjs/aria`'s `ariaHideOutside` keeps a target's shadow hosts visible, so a second provider in a shadow root no longer locks the page.

- 45a9f2a: `@barqjs/arc-workbench`'s `Repl` takes `commands` (with `:help` and `:clear` built in), `complete` with suggestions, their docs and the call's signature at the caret, `starters`, `context` and `closePairs`; `languageCompletion` makes `complete` from a language server. It adds `RunLog` with `runLogStore` (IndexedDB per project), `TraceView`, `WorkspaceSearch` with replace, `ansiStyle`, and `StatusBarItem` `tone`. `workspaceProblems` gives each problem its path in the workspace. A workbench no longer builds its panels and views again when the lists of them change, and its title bar measures each part of an end, so widening it after it narrowed gives its columns back.

  `@barqjs/arc` adds `ContextPicker`, `quickPick` and `commandKeys`, and `ValueInspector` shows `bytes`, reads plain JSON through `inspectJson` and `inspectJsonText`, and marks a change against `compare`.

  `@barqjs/arc-monaco` leaves the page's command keys to the page inside its editors, so Mod+K opens the palette from an editor; `editorCommands` formats on Shift+Alt+F and leaves Mod+S to the app. `@barqjs/arc-code`'s `LanguageDefinition` gains macros, doc comments, calls, members, declarations and type names, which both `defineLanguage` and `defineMonacoLanguage` draw.

  `@barqjs/aria`'s `triggerTypeahead` takes a `suggest` that may answer later and opens on Ctrl+Space (`triggerPattern` builds the old pattern form), `caretRect` measures a field's caret, and a command group lays its items in `columns`. `@barqjs/ui`'s `CommandGroup` passes `columns`. `@barqjs/primitives` adds `indexedKeyValueStore` and `memoryKeyValueStore`, and a shortcut with Alt reads the key it was pressed on, so macOS's Option letters match.

- ca20266: `@barqjs/arc-code` has a CodeMirror-free `./language` entry holding what both language clients and the workbench share: `LanguageDefinition` (now with `label`, `extensions` and `filenames`), `ClientStatus`, `ProgressTask`, `PublishedDiagnostics`, `ServerMessage`, `Transport`, `TransportSource`, `SERVER_STOPPED`, and `languageOfPath` and `languageLabel` with `registerLanguageFiles`. arc-monaco no longer defines its own copies of these types. `./worker` adds `serveWasmLanguageServer`, a WebAssembly language server's whole worker.

  `@barqjs/arc-monaco` adds `defineMonacoLanguage`, which takes the same `LanguageDefinition` as `defineLanguage`, registers TOML when Monaco loads, adds `editorCommands` for the palette, and `MonacoEditor` takes a `reveal` and infers its language from `uri` when `language` is left out. It now peers on `@barqjs/arc-code`.

  `@barqjs/arc-workbench` adds `syncDocuments` and `workspaceProblems` over a `DocumentSync` both clients satisfy, `StatusBar`'s `server`, `serverName` and `onServerClick`, `openDocuments` `open(id, { at, focus, preview })` with `keep`, `preview` and `revealed`, and `OpenDocument.reveal`. The `Workbench` title bar narrows its palette trigger and then puts its end and start items behind a More button instead of drawing them over each other, and a workbench with `storageKey` keeps the record `@barqjs/vite`'s boot draws from. `@barqjs/arc-code` is now a required peer.

  `@barqjs/arc` adds `defineSettings` and `SettingsView`, `TabItem.preview` with `ResponsiveTabs` `onKeep`, and keeps a kept tab's panel when its name or marks change.

  `@barqjs/primitives` adds the `./worker` entry: `workerSession`, `serveSession` and `SessionStopped`.

  `@barqjs/vite` adds `boot`, a client-rendered workbench's first frame with the colour scheme and a skeleton of its parts, and `linked`, which serves a linked barq checkout and loads each shared package once.

- 03a4365: `@barqjs/arc-playground` is new: `previewServer` builds a workspace one file at a time with esbuild-wasm and answers a preview origin's requests from the last build that compiled; `PreviewFrame` shows the app on that origin behind a browser's bar; `hostPreview` connects pages framed or opened by the playground; `@barqjs/arc-playground/origin` serves or writes the origin's own files.

  `@barqjs/arc-workbench`'s `virtualFs` holds binary files: `write` takes a `Uint8Array`, `readBytes` reads any file as bytes, `tree` keeps binary files and `toJSON` leaves them out.

- 06b3118: `@barqjs/arc`'s IDE scale leaves `--spacing` to the density, so `density="compact"` with `scale: "ide"` is compact. It sets `--text-lg` and `--text-xl` to 14px, `--text-2xl` to 16px and `--blur-xs` to none. `@barqjs/arc/style` adds `rhythm` (a bar, a row, a control, an inset, an icon button's edge, a gap and a glyph, each a multiple of the step rounded to a whole pixel), `panel.bar`, `panel.toolbar`, `panel.padded`, `panel.note` and the tab treatments, `menu` for ui's Command, `type.section`, `edge.barRule` and `control.iconButtonSize`. `glyph` sizes are whole pixels. `IconButton`, `ActionMenu`, `CopyButton` and `ThemeToggle` draw `icon-xs` and `icon-sm` at a row's control with a 14px glyph. `TreeView` rows are a row tall, indent by their chevron's box and read `--tree-inset`. `ResponsiveTabs` with `fill` is a bar tall with the open tab's line on its rule. `ContextPicker` sizes to its options, names groups as sections and draws no chips; `CommandMenu` hangs from the top of the window with a list a whole number of rows tall. `AccountCard`'s `strip` is padded and ruled rather than sunken and its status is small print, and `InvokeForm` names a function's kind in words. `ProviderPicker` leaves the connecting provider's row enabled, so its Cancel can be pressed.

  `@barqjs/arc-workbench`'s title bar is 36px with every control 24px, the activity bar 36px with 16px glyphs on buttons a bar tall, a pane's header and a tab strip 32px, a row 24px, all from one 11px inset under a compact step. `FileExplorer` draws its header with `PaneHeader`. `PaneSection` loses `bodyPadding="list"`, its rows carrying the inset themselves, and shows its count as a number. `SymbolPage` starts a tab at its top beside an aside and lists members in 46px rows. A pointer on the palette's trigger hands focus back to the part it took it from, so closing the palette returns there. An empty part says so from its top on the inset; `centeredEmptyState` is gone. `ConsoleLog`, `Repl`, `RunLog`, `ResultTree`, `CatalogView`, `WorkspaceSearch` and `PipelineSteps` take the shared toolbar, and logs colour a level's words rather than band its line.

  `@barqjs/arc-playground`'s `ProjectsDialog` lists templates and examples as radio rows under section labels in place of the card gallery, and `ProjectTemplate` loses `thumbnail`. `PreviewFrame`'s bar is a tab strip tall and says its state in quiet text beside a toned dot.

- 0fa496d: `ResultTree` is the one list of results: status glyphs, messages with code drawn as code, a checker's code, places as "Ln 3, Col 7", group-by with group rows that can carry a meter and a count, a filter and a status menu that `resultTreeControls()` can draw in a panel's title bar, hover and context-menu actions, a detail pane beside the tree with a split that moves and is kept, and the explorer's keyboard (a press previews, Enter opens). `ProblemsPanel`, `CheckResults` and `TestResults` are now configurations of it: their props stay, their filter chips become a status menu, a check's counterexample moves to the detail of the chosen check, and `onSelect` gains a third argument saying whether focus stays. `TestResults` takes `coverage` and draws a Coverage section under the tests. `FindingDetail` draws one finding's rule, message, flow from source to sink, fix, facts and actions, and `sarifLog` writes result rows as SARIF 2.1.0.

  Removed: `problemsPanelStyles`, `checkResultsStyles` and `testResultsStyles` (style the parts through `ResultTree`'s slots), `CheckVerdictLook` (now `ResultStatusLook`) and `ProblemRelated` (now `ResultRelated`).

- abc2648: `SymbolPage` takes the shape of an editor's details page. The header has an `icon`, the title in the interface font, a muted `meta` line of plain facts joined by " · ", a `description` and the actions; `aside` adds a column at a tab's end; the Overview's terms take a 120px column. The page's `badges` are gone in favour of `meta`, and a member's `badges` in favour of a muted `description` at the row's end. Members are two lines: the name, then the signature on one truncated line with the full text as its title.
- e53516f: `TraceView` names each step's kind as a muted word rather than a tinted chip, in the danger colour only on a failed step; `TraceKind` loses `tone`. An `EmptyState` placed directly in a `PaneSection`'s body is centred, with its heading, body and actions.
- 6e7c0ef: `TreeView` takes `openOn="enter"`: a press or the arrows select, Enter or a double press runs `onAction`, and `onPreview` hears the single press. `FileExplorer` uses it, so `onOpen(path, { preview })` previews on a press and keeps the file on Enter or a double press.
- 6e7c0ef: `@barqjs/arc`'s `InspectedValue` gains JavaScript's kinds (`undefined`, `symbol`, `function`, `error`, `map` and `set` with values as keys, `node`) and `remote`, a value read as its row opens, a level at a time. `ValueInspector` takes `inline` for the one-line form a console writes and `rootRow={false}` to start at what the value holds; `inspectedSummary` is that form as text. The values and their text alone are `@barqjs/arc/inspected`, and `shortenHash` now lives beside them.

  `@barqjs/arc-workbench`'s `LogEntry.args` and `LogTableRow.cells` are `InspectedValue`s: `LogValue` and `RemoteLogValue` are gone. An opened value starts at what it holds, and long lines wrap with their source link in view.

  `@barqjs/arc-playground`'s preview console hands each object over as `remote`, so opening goes as deep as the reader does instead of three levels.

- e198d5f: `@barqjs/arc-workbench`'s `Workbench` takes its parts as data: `views` (an activity bar and a side bar), `panels` (tabs under the editor with maximise and close), an `aside` beside the editor, the standard title bar (`brand`, `project`, `palette`, `barStart`, `barEnd`), a `WorkbenchHandle`, the View commands with F6 between parts, and `storageKey` for the layout. `ActivityBar` is exported on its own. `DocumentArea` and `openDocuments` hold open documents as editor tabs, each shown by the `DocumentEditor` that matches its id, following moves and removals in the workspace. `PaneHeader` and `PaneSection` draw no surface of their own, and `StatusBar` sits on the sunken chrome colour.

  `@barqjs/arc` adds `scale: "ide"` to the theme (13px interface text on an 18px line, `data-scale` for a region), `ResponsiveTabs` `variant="editor"`, and `keysText`.

  `@barqjs/arc-code`'s `EditorTabs` draws its editor look through `ResponsiveTabs`' `editor` variant.

  `@barqjs/ui`'s resize handle sits over the panel after it, so its whole grab area takes the pointer.

### Patch Changes

- 81b4ccb: The controls in an editor's bars are 24px: the title bar's project, command search, actions and More, the panels' maximise and close, the explorer's, the REPL's, the run log's and test results' toolbars, the console's filters and toggles, and the preview's device picker. They were 28px beside 24px icon buttons, four heights on one screen where vscode.dev uses three. The console's toolbar is 32px.
- 29452cf: `DocumentArea` builds the shown editor's actions where the tab strip draws them, and asks the editor whether it has any without building them, so a server-rendered editor with actions hydrates in place.
- 644f73c: `@barqjs/compiler` gives a Block whose body chooses (`x ? <b /> : undefined`, `x && <b />`, a list of such parts) a presence probe, and `@barqjs/core`'s `children().isEmpty()` answers from it without building the part. A wrapper chosen from the answer is therefore built before the part, in the order a hydrating page claims the server's nodes, so `Given` and `isEmpty()` work in server-rendered components and not only in overlays.

  Components across `@barqjs/arc`, `@barqjs/arc-workbench`, `@barqjs/arc-chat`, `@barqjs/arc-charts` and `@barqjs/arc-editor` that tested a part against `undefined` now ask whether it draws, so a part given conditionally and absent no longer leaves an empty header, footer, actions row or slot, and a default label or empty state shows in its place.

- db9a5e7: `SchemaValueField` holds a list between its `minItems` and `maxItems`, so a fixed-length vector offers no Add or Remove, and builds a `prefixItems` tuple with a field of its own type at each position. `JsonSchema` types the 2020-12 keywords it reads, `items` may be `false`, and a bound may be a `bigint`.

  `InvokeForm` checks `minimum`, `maximum`, `exclusiveMinimum`, `exclusiveMaximum`, `minLength`, `maxLength`, `pattern` and item counts before the call, comparing numbers as exact decimals, shows each refusal on its field and focuses the first.

  `DialogContent` takes `size` (`sm` to `xl`, 24 to 56rem) and stays 1rem inside the screen; `DialogBody` scrolls between a header and a footer that stay put.

  `Text lines={1}` cuts as a block, so a span inside a description list's value is cut too. `DescriptionList layout="inline"` under its container's `sm` step gives the term 35% of the list rather than at least 8rem, so a 22rem popover keeps room for the values. `PipelineSteps` never cuts a cost, and below 32rem moves a step's detail and cost under its name.

- Updated dependencies [7b606f1]
- Updated dependencies [70f2bb2]
- Updated dependencies [c028ed9]
- Updated dependencies [cfd6f02]
- Updated dependencies [b82ec80]
- Updated dependencies [b924f3c]
- Updated dependencies [91d10e2]
- Updated dependencies [977ee39]
- Updated dependencies [6e7c0ef]
- Updated dependencies [91595ca]
- Updated dependencies [8a86ee1]
- Updated dependencies [d070715]
- Updated dependencies [62a71e5]
- Updated dependencies [ff120c7]
- Updated dependencies [e20e096]
- Updated dependencies [42a98b6]
- Updated dependencies [aa9e93c]
- Updated dependencies [c3d7f1f]
- Updated dependencies [644f73c]
- Updated dependencies [8a715d2]
- Updated dependencies [adb8883]
- Updated dependencies [d01eac6]
- Updated dependencies [8854bf6]
- Updated dependencies [45a9f2a]
- Updated dependencies [ca20266]
- Updated dependencies [06b3118]
- Updated dependencies [09a4957]
- Updated dependencies [05dd31d]
- Updated dependencies [db9a5e7]
- Updated dependencies [41b9864]
- Updated dependencies [95c41e6]
- Updated dependencies [0a1b953]
- Updated dependencies [9f0db14]
- Updated dependencies [dbb72bb]
- Updated dependencies [518f488]
- Updated dependencies [8e3e207]
- Updated dependencies [19fdc87]
- Updated dependencies [858e6ec]
- Updated dependencies [6e7c0ef]
- Updated dependencies [1cbd474]
- Updated dependencies [fbe1adb]
- Updated dependencies [108290b]
- Updated dependencies [6e7c0ef]
- Updated dependencies [154b2ac]
- Updated dependencies [f0cdc1e]
- Updated dependencies [df5a619]
- Updated dependencies [e198d5f]
  - @barqjs/arc@0.2.0-next.5
  - @barqjs/ui@0.2.0-next.5
  - @barqjs/aria@0.2.0-next.5
  - @barqjs/primitives@0.2.0-next.5
  - @barqjs/lucide@0.2.0-next.5
  - @barqjs/core@0.2.0-next.5
  - @barqjs/arc-code@0.2.0-next.5
  - @barqjs/web@0.2.0-next.5
  - @barqjs/css@0.2.0-next.5

## 0.2.0-next.4

### Minor Changes

- 878427f: Split specialized Arc suites into opt-in packages, add `@barqjs/rsbuild`, polish overlay scroll performance and UI/Arc primitives, and enable subpath static prerendering.

  - Split `@barqjs/arc`'s heavy domain suites into 7 dedicated packages (`@barqjs/arc-charts`, `@barqjs/arc-chat`, `@barqjs/arc-code`, `@barqjs/arc-editor`, `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, `@barqjs/arc-workbench`) with complete npm-ready READMEs.
  - Added `@barqjs/rsbuild` for Rspack/Rsbuild apps alongside `@barqjs/vite` (including Vite 8 bundled dev and Vitest isolation fixes).
  - Fixed `@barqjs/start` `prerender()` subpath `base` handling and link crawling so apps prerender cleanly under subpaths (e.g. GitHub Pages `/<repo>/`).
  - Improved `@barqjs/aria` overlay positioning and scroll responsiveness, `@barqjs/ui` primitives/RTL/a11y, `@barqjs/arc` editor/chat/code/workbench polish, and `@barqjs/compiler` conditional JSX & CSS optimizations.

### Patch Changes

- Updated dependencies [6e8bbc2]
- Updated dependencies [c67406a]
- Updated dependencies [47fd28a]
- Updated dependencies [4d59c06]
- Updated dependencies [989b03f]
- Updated dependencies [c001c9a]
- Updated dependencies [41567c2]
- Updated dependencies [12d8d9e]
- Updated dependencies [59a9e79]
- Updated dependencies [97a6789]
- Updated dependencies [95bbb85]
- Updated dependencies [e0d4f09]
- Updated dependencies [220d907]
- Updated dependencies [9b4fbea]
- Updated dependencies [6d04722]
- Updated dependencies [574d694]
- Updated dependencies [eb64d85]
- Updated dependencies [b37e244]
- Updated dependencies [4d3bed4]
- Updated dependencies [c906e09]
- Updated dependencies [3e86dc3]
- Updated dependencies [878427f]
- Updated dependencies [0464d58]
- Updated dependencies [b6a5593]
- Updated dependencies [0a30c0b]
- Updated dependencies [fe3ed7f]
- Updated dependencies [d2f0fad]
- Updated dependencies [19c99d0]
- Updated dependencies [0a43dbe]
- Updated dependencies [a29585c]
- Updated dependencies [0968d16]
- Updated dependencies [ec06e14]
- Updated dependencies [7847b93]
- Updated dependencies [f265cd9]
- Updated dependencies [657a57b]
- Updated dependencies [64ef645]
- Updated dependencies [3f6aa6d]
- Updated dependencies [b6342be]
- Updated dependencies [e82bd6c]
  - @barqjs/arc@0.2.0-next.4
  - @barqjs/ui@0.2.0-next.4
  - @barqjs/aria@0.2.0-next.4
  - @barqjs/primitives@0.2.0-next.4
  - @barqjs/web@0.2.0-next.4
  - @barqjs/arc-code@0.2.0-next.4
  - @barqjs/core@0.2.0-next.4
  - @barqjs/css@0.2.0-next.4
  - @barqjs/lucide@0.2.0-next.4
