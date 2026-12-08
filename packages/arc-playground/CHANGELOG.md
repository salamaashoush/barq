# @barqjs/arc-playground

## 0.2.0-next.6

### Minor Changes

- Add unified Web IDE primitives across `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, and `@barqjs/arc-playground`:
  - Zero-infrastructure opaque-origin `srcdoc` preview transport with in-iframe `blob:` importmap, encoded/relative chunk path rewriting, streaming SSE routes, in-place CSS/provider hot updates, per-frame isolated storage, and isolated `srcdoc` Vitest/Rstest execution with `test.extend` fixtures.
  - JSONC `tsconfig.json` `paths` & `baseUrl`, `public/` static fallback, Next.js App Router harness + shims, Tailwind CSS v4 browser auto-injection, Node-builtin browser fallbacks, and automatic npm `.d.ts` + `@types/*` declaration extraction.
  - Multi-LSP `createLanguageRegistry` with centralized cross-language go-to-definition and `didChangeWatchedFiles`, incremental VFS-backed `createTypeScriptService`, pure-TS Shiki TextMate highlighter bridge, Monaco marker forwarding to `ProblemsPanel`, `OutlineView`, `Mod+P` Quick Open, and `Mod+Shift+O` Go to symbol.
  - Tier 2 `createWebSocketPtyBackend`, binary-safe atomic `unkernel` VFS sync with custom disk mounting and shared kernel handle, and `createSwitchableBackend` live execution tier switching (`virtual` / `unkernel` / `remote`).

### Patch Changes

- Updated dependencies
  - @barqjs/arc-monaco@0.2.0-next.6
  - @barqjs/arc@0.2.0-next.6
  - @barqjs/arc-code@0.2.0-next.6
  - @barqjs/arc-workbench@0.2.0-next.6
  - @barqjs/aria@0.2.0-next.6
  - @barqjs/core@0.2.0-next.6
  - @barqjs/css@0.2.0-next.6
  - @barqjs/lucide@0.2.0-next.6
  - @barqjs/primitives@0.2.0-next.6
  - @barqjs/testing@0.2.0-next.6
  - @barqjs/ui@0.2.0-next.6
  - @barqjs/vite@0.2.0-next.6
  - @barqjs/web@0.2.0-next.6

## 0.2.0-next.5

### Minor Changes

- f52a9c2: `@barqjs/arc-playground`'s `createPlayground` takes the language server as `language.transport` (any `TransportSource`, a stdio one included) in place of `language.worker`, and a `build` adapter: Mod+Shift+B and the palette run it, its steps show as the status bar's task, its problems join the Problems panel until the next build or another project, and `build()` and `building()` run and follow it from the app.

  The preview origin starts for a project's TypeScript tests without a page; the pane opens only for a page, and a project with none shows an empty state there rather than a 404 (`hasPage` is the rule). `ProjectsDialog` takes `examples` apart from `templates`, so a template and an example may share an id, and `onRename`; renaming the open project renames it in the title bar, and opening another project takes a shared link out of the address. The preview's lock stays in `.playground/` with the project but the Explorer and Search leave it out. A preview whose compiler does not load fails with a problem rather than staying `building`.

  `downloadFile` saves any blob as a file, and `downloadProject` uses it. `@barqjs/arc-playground/projects` holds the store, the ZIP and the download without JSX, and `@barqjs/arc-playground/preload` is a `bun test` preload for an app built on the playground.

- fb4ca59: `previewServer` takes an `adapter`, the bridges a domain playground gives the app it previews: `routes` the preview origin answers from the playground, `services` a page or worker calls through the `PreviewBridge` at `Symbol.for(PREVIEW_BRIDGE_KEY)`, `providers` loaded before the page's own scripts, and `env` virtual modules served and hot-updated as workspace modules. A build now compiles only what the pages reach, so a test or a Node script in the workspace no longer fails it; a module nothing reaches answers 404 when asked for.
- adb8883: `@barqjs/arc-playground` runs a workspace's TypeScript tests in a worker of the preview origin (`previewServer`'s `tests`, `isTestFile`, `previewTests`, `discoverTests`, `workspaceTests`), keeps projects in the browser (`projectStore`, `projectZip`, `readProjectZip`, `readProjectFiles`, `downloadProject`, `ProjectsDialog`), and composes a whole playground with `createPlayground`. `hostPreview` takes `owns`, so several hosts serve one window, and `services` for its own pages; `previewConsole` attaches a tests session under a `tests` context.

  Its npm install leaves an optional peer that neither the project nor the host provides uninstalled, so importing it fails as Node's would and a package's fallback takes over, and a project with no `package.json` gets no lock file for the host packages its adapter imports.

  `@barqjs/arc-code`'s `portTransport` is in its CodeMirror-free `./language` entry as well as the main one.

  `@barqjs/arc-workbench` adds `treeOfPaths`, a tree from files by their paths. Its `TestResults` stacks its result under the tree when its own width is narrow, as in a side bar, rather than when the page is.

- d01eac6: `@barqjs/arc-playground` sends the preview's console to the playground: `previewConsole` holds every page's and worker's console calls, uncaught errors and requests, with stacks traced to the workspace; `PreviewConsoleView` shows it; `PreviewFrame` takes `console`, `overlay` and `onOpenLocation` and draws `PreviewOverlay` over the page; `hostPreview` takes `onSession` and `onNetwork`. `PreviewMessages.problems` is now `errors` and `warnings`.

  `@barqjs/arc-workbench`'s `LogEntry` gains `args`, `location`, `stack`, `group`, `repeat`, `context`, `kind` and `table`, and `ConsoleLogView` gains contexts, `-word` and `/regex/` filters, timestamps and preserve log toggles, `onClear` with Ctrl+L, `onOpenLocation` and a prompt (`onEvaluate`). `StackTrace` takes `onOpenFrame`.

  `@barqjs/arc`'s messages gain the console's words.

- 4f8edc6: `@barqjs/arc-playground`'s preview takes each build in place, as Vite's dev server does. Every module gets `import.meta.hot` with Vite's API (`accept`, `dispose`, `prune`, `data`, `invalidate`, `on` and `off`); a stylesheet swaps without a reload; and with `previewServer`'s new `refreshURL` (the preview origin's `PREVIEW_REFRESH`) a React project's components refresh with their state kept, React's refresh runtime installed from the registry. A change nothing accepts reloads the page with its console kept. `previewServer` gains `onUpdate`, `PreviewSession` gains `reloaded`, and `PreviewFrame` no longer reloads on every build.
- 40a3ccb: `previewServer` installs a workspace's npm dependencies with its `npm` option: bare imports resolve against `package.json` and `.playground/lock.json` to the versions npm would pick, tarballs come from a configurable registry and are kept in IndexedDB, and the app's imports are prebundled with esbuild into one module each over one copy of every package. `LOCK_FILE`, `indexedDbPackageCache` and `memoryPackageCache` are exported.
- 03a4365: `@barqjs/arc-playground` is new: `previewServer` builds a workspace one file at a time with esbuild-wasm and answers a preview origin's requests from the last build that compiled; `PreviewFrame` shows the app on that origin behind a browser's bar; `hostPreview` connects pages framed or opened by the playground; `@barqjs/arc-playground/origin` serves or writes the origin's own files.

  `@barqjs/arc-workbench`'s `virtualFs` holds binary files: `write` takes a `Uint8Array`, `readBytes` reads any file as bytes, `tree` keeps binary files and `toJSON` leaves them out.

- a2c26f3: The Problems panel's filter and menus sit in the panel's title bar; a press on a problem or a test previews its place and keeps focus, Enter goes there. The editor slot takes `coverage` for gutter marks, and the app's `coverage` becomes the Tests view's Coverage section. `goTo` takes `{ preserveFocus }`.
- 06b3118: `@barqjs/arc`'s IDE scale leaves `--spacing` to the density, so `density="compact"` with `scale: "ide"` is compact. It sets `--text-lg` and `--text-xl` to 14px, `--text-2xl` to 16px and `--blur-xs` to none. `@barqjs/arc/style` adds `rhythm` (a bar, a row, a control, an inset, an icon button's edge, a gap and a glyph, each a multiple of the step rounded to a whole pixel), `panel.bar`, `panel.toolbar`, `panel.padded`, `panel.note` and the tab treatments, `menu` for ui's Command, `type.section`, `edge.barRule` and `control.iconButtonSize`. `glyph` sizes are whole pixels. `IconButton`, `ActionMenu`, `CopyButton` and `ThemeToggle` draw `icon-xs` and `icon-sm` at a row's control with a 14px glyph. `TreeView` rows are a row tall, indent by their chevron's box and read `--tree-inset`. `ResponsiveTabs` with `fill` is a bar tall with the open tab's line on its rule. `ContextPicker` sizes to its options, names groups as sections and draws no chips; `CommandMenu` hangs from the top of the window with a list a whole number of rows tall. `AccountCard`'s `strip` is padded and ruled rather than sunken and its status is small print, and `InvokeForm` names a function's kind in words. `ProviderPicker` leaves the connecting provider's row enabled, so its Cancel can be pressed.

  `@barqjs/arc-workbench`'s title bar is 36px with every control 24px, the activity bar 36px with 16px glyphs on buttons a bar tall, a pane's header and a tab strip 32px, a row 24px, all from one 11px inset under a compact step. `FileExplorer` draws its header with `PaneHeader`. `PaneSection` loses `bodyPadding="list"`, its rows carrying the inset themselves, and shows its count as a number. `SymbolPage` starts a tab at its top beside an aside and lists members in 46px rows. A pointer on the palette's trigger hands focus back to the part it took it from, so closing the palette returns there. An empty part says so from its top on the inset; `centeredEmptyState` is gone. `ConsoleLog`, `Repl`, `RunLog`, `ResultTree`, `CatalogView`, `WorkspaceSearch` and `PipelineSteps` take the shared toolbar, and logs colour a level's words rather than band its line.

  `@barqjs/arc-playground`'s `ProjectsDialog` lists templates and examples as radio rows under section labels in place of the card gallery, and `ProjectTemplate` loses `thumbnail`. `PreviewFrame`'s bar is a tab strip tall and says its state in quiet text beside a toned dot.

- 41b9864: A setting spec takes a `group`, the heading it is listed under. `createPlayground` opens Settings as an editor tab rather than a side bar view: from a gear at the activity bar's foot, the palette's Open Settings (Mod+,) or `playground.showSettings()`, with a search field, a table of contents of the groups and a `SettingsView` row per setting. The Settings view is gone.
- 6e7c0ef: `@barqjs/arc`'s `InspectedValue` gains JavaScript's kinds (`undefined`, `symbol`, `function`, `error`, `map` and `set` with values as keys, `node`) and `remote`, a value read as its row opens, a level at a time. `ValueInspector` takes `inline` for the one-line form a console writes and `rootRow={false}` to start at what the value holds; `inspectedSummary` is that form as text. The values and their text alone are `@barqjs/arc/inspected`, and `shortenHash` now lives beside them.

  `@barqjs/arc-workbench`'s `LogEntry.args` and `LogTableRow.cells` are `InspectedValue`s: `LogValue` and `RemoteLogValue` are gone. An opened value starts at what it holds, and long lines wrap with their source link in view.

  `@barqjs/arc-playground`'s preview console hands each object over as `remote`, so opening goes as deep as the reader does instead of three levels.

### Patch Changes

- 81b4ccb: The controls in an editor's bars are 24px: the title bar's project, command search, actions and More, the panels' maximise and close, the explorer's, the REPL's, the run log's and test results' toolbars, the console's filters and toggles, and the preview's device picker. They were 28px beside 24px icon buttons, four heights on one screen where vscode.dev uses three. The console's toolbar is 32px.
- 0a1b953: A TypeScript module's `./App.js` import resolves to `App.ts` or `App.tsx`, as `tsc` and Vite resolve it, so a project scaffolded for `"moduleResolution": "bundler"` builds in the preview. An Rsbuild project with no `index.html` gets Rsbuild's default page, its `#root` and its `src/index` entry, as `rsbuild dev` serves it.
- 7ebe2c5: Any number of previews run on one page. The preview origin's service worker sends each request through the port of the page that made it, a page load or a worker taking the port of the page that started it, rather than through whichever playground connected last; and each `PreviewFrame` answers only its own frame and the tabs it opened. Each preview keeps its own build, console, updates and address, as does a tab opened from it.
- Updated dependencies [0550875]
- Updated dependencies [7b606f1]
- Updated dependencies [70f2bb2]
- Updated dependencies [c028ed9]
- Updated dependencies [81b4ccb]
- Updated dependencies [6e7c0ef]
- Updated dependencies [cfd6f02]
- Updated dependencies [29452cf]
- Updated dependencies [b82ec80]
- Updated dependencies [b8eade8]
- Updated dependencies [465bdef]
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
- Updated dependencies [6e7c0ef]
- Updated dependencies [adb8883]
- Updated dependencies [d01eac6]
- Updated dependencies [8854bf6]
- Updated dependencies [45a9f2a]
- Updated dependencies [ca20266]
- Updated dependencies [03a4365]
- Updated dependencies [06b3118]
- Updated dependencies [09a4957]
- Updated dependencies [05dd31d]
- Updated dependencies [0fa496d]
- Updated dependencies [db9a5e7]
- Updated dependencies [41b9864]
- Updated dependencies [95c41e6]
- Updated dependencies [0a1b953]
- Updated dependencies [9f0db14]
- Updated dependencies [dbb72bb]
- Updated dependencies [abc2648]
- Updated dependencies [518f488]
- Updated dependencies [8e3e207]
- Updated dependencies [19fdc87]
- Updated dependencies [e53516f]
- Updated dependencies [858e6ec]
- Updated dependencies [6e7c0ef]
- Updated dependencies [1cbd474]
- Updated dependencies [fbe1adb]
- Updated dependencies [108290b]
- Updated dependencies [6e7c0ef]
- Updated dependencies [344d3f0]
- Updated dependencies [154b2ac]
- Updated dependencies [f0cdc1e]
- Updated dependencies [df5a619]
- Updated dependencies [e198d5f]
  - @barqjs/arc-workbench@0.2.0-next.5
  - @barqjs/arc@0.2.0-next.5
  - @barqjs/ui@0.2.0-next.5
  - @barqjs/aria@0.2.0-next.5
  - @barqjs/primitives@0.2.0-next.5
  - @barqjs/arc-monaco@0.2.0-next.5
  - @barqjs/lucide@0.2.0-next.5
  - @barqjs/core@0.2.0-next.5
  - @barqjs/arc-code@0.2.0-next.5
  - @barqjs/vite@0.2.0-next.5
  - @barqjs/web@0.2.0-next.5
  - @barqjs/testing@0.2.0-next.5
  - @barqjs/css@0.2.0-next.5
