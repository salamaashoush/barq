# Playground kit

A design, accepted; phases 1 to 6 are built. It proposes the primitives barq
needs so that a browser playground for a language and a chain is
configuration plus domain adapters, with no layout, widgets or CSS of its
own, and no code repeated between the two playgrounds that exist today:
kadena-rs's Pact playground and moonproof's Midnight Compact playground.

## Goal

- Every generic part of a playground lives in barq once: the workbench
  layout, the editor area, language-server wiring over wasm, the REPL, run
  and transaction logs, value and trace inspectors, typed call forms, the
  network and account pickers, projects, sharing, preview and in-browser
  tests.
- Each app keeps only what is about its language and chain: the grammar,
  the wasm engine's API, how a value prints, what a deploy plan is, which
  wallets exist. It hands those to barq as adapters.
- Extend the surfaces barq already has (`Workbench`, `Repl`, `StatusBar`,
  `ResponsiveTabs`, `CommandMenu`, `SchemaValueField`, `ValueInspector`,
  `PipelineSteps`, `serveLanguageServer`) rather than opening parallel ones.
  One new package holds only what has a heavy dependency or is the
  composition itself.

## What exists today

### Sizes

- kadena-rs `playground/src`: 46 files, 18,912 lines of TypeScript, plus
  `vite.config.ts` (89) and `index.html` (314). `App.tsx` alone is 4,391.
- moonproof `playground/src`: 37 files, 13,597 lines (of which 259 are
  generated wasm bindings and 982 are example data), plus `vite.config.ts`
  (151) and `index.html` (300). `App.tsx` is 2,646.
- Wallet UI beside them: kadena-rs `packages/wallet-ui` 3,133 lines,
  moonproof `packages/wallet-ui` 2,331 lines.
- barq's playground packages today: `arc-workbench` 7,144 (without tests),
  `arc-monaco` 3,774, `arc-code` 7,178, `arc-terminal` 3,245.

### Duplication between the two playgrounds

moonproof's playground started as a copy of kadena-rs's and the two have
drifted. Line-level overlap is moderate (they no longer diff cleanly), but
the structure is the same file for file, each solving the same generic
problem its own way. Pairs, kadena-rs first:

- Workbench composition, the JSX of `App.tsx`: 3508 to 4383 (876 lines)
  against 1717 to 2638 (922). Same tree: a vertical `Toolbar` of
  `IconButton`s as an activity bar, three nested `ResizablePanelGroup`s with
  `autoSaveId`, side views as `hidden` regions, `EditorTabs` holding
  `MonacoEditor` or a domain page, a preview split, a bottom
  `ResponsiveTabs` with copy, clear, maximise and close actions.
- Layout state and toggles: `showView`, `pressView`, `toggleSide`,
  `showPanel`, `togglePanel`, `toggleMaximised`, `focusPart` at
  `App.tsx:2182-2234` against `pressView` and `toggleMaximised` at
  `App.tsx:1680-1701` plus inline copies at 1864-1869 and 2036-2042.
  The `VIEWS` arrays (309-358 against 181-196) carry the same keys
  (`mod+shift+e`, `mod+shift+m`, `mod+shift+d`, `mod+shift+k`,
  `mod+shift+f`).
- `shell.ts`: 795 against 525, 170 identical lines: `frame`, `activity`
  (the pressed indicator drawn with `::before`), `panels`, `view`,
  `scroll`, `topBar`, `brand`, `brandMark`, `slash`, `pillButton`,
  `cmdTrigger`, `kbdHint`, the network `dot*` tones, `switcherPopover` and
  its `option*` rows.
- `main.tsx`: 53 against 52, identical but for the name of a global
  (HMR-safe mount and teardown of workers and wasm memory).
- `index.html`: 314 against 300, a hand-written theme boot script and a
  workbench skeleton in raw CSS.
- `theme.ts`: identical but for the accent; both override `text-sm` to
  13px for an IDE scale.
- Language server worker: `worker/lsp.worker.ts` 116 against 62. Both
  queue messages until wasm loads, call `server.handle(raw)`, debounce
  `server.idle()` (150ms against 120ms) and report a start failure as
  `window/showMessage`. Only kadena-rs recovers from a wasm trap.
- Language client wiring: `monacoLanguageClient` with a worker transport,
  `onEdit` writing to the virtual file system, `onMessage` to the output
  log, plus a `fs.onChange` handler opening, updating and closing documents
  (`App.tsx:784-925` against `App.tsx:342-404`), and the diagnostics mapped
  to `Problem[]` (`App.tsx:2255-2277` against `App.tsx:1545-1570`). The
  copies already disagree: moonproof maps LSP severity 4 (hint) to `info`.
- Monaco language registration: `pact/language.ts` 196 against
  `compact/language.ts` 300, each with the same TOML Monarch grammar
  (141-196 against 264-300) and its own path-to-language and
  language-to-label tables (`languageOf`, `languageName` at
  `App.tsx:379-390` against `languageDisplayName` at `App.tsx:214-238`).
- Worker session RPC: `pact/session.ts` 124 against `compact/session.ts`
  258. Request ids, a pending map, restart on crash, rejection with a
  `SessionStopped` error. kadena-rs also has progress callbacks, a restart
  limit and replay of the workspace files after a restart.
- Projects: `pact/projects.ts` 333 plus `pact/idb.ts` 65 against
  `compact/projects.ts` 199. Saved projects in IndexedDB, the last project
  id in `localStorage`, a ZIP writer by hand. `ProjectDialog.tsx` 636
  against 160.
- Workspace search: `SearchView.tsx` 165 against 100, the same scan of
  `fs.files()` line by line.
- Run log: `TransactionsPanel.tsx` 366 plus `pact/transactions.ts` 217
  against `TransactionsPanel.tsx` 101 plus `TracePanel.tsx` 85. A list of
  what ran, a detail, re-run and clear.
- Pickers in the top bar: `NetworkSwitcher.tsx` 353 against 333,
  `WalletSwitcher.tsx` 637 against `AccountSwitcher.tsx` 325. Each a pill
  button opening a popover of grouped option rows with a tone dot, a
  description, a trailing balance and footer actions. kadena-rs also bends
  `CommandMenu` into a quick pick (`registered={false}` at
  `App.tsx:3511-3521`, `pickGroups` at 2691-2782).
- Preview: `PreviewPane.tsx` 542 against 315 and `preview/bundler.ts` 546
  against 274, both esbuild-wasm bundling the workspace into an iframe with
  a host bridge injected.
- Tests written in TypeScript: `pact/ts-tests.ts` 503 against
  `compact/ts-tests.ts` 310, each with its own test discovery by regex, its
  own `expect` with `toBe`, `toEqual`, `toThrow` and the rest, and its own
  domain matchers.
- Console: `PactConsole.tsx` 1,191 plus `:command` dispatch in
  `App.tsx:1518-1837` (320) against `MoonproofConsole.tsx` 92 plus
  dispatch in `App.tsx:1327-1542` (216). Each exports its own `ansi`
  helper (`bold`, `dim`, `red`, `green`, `cyan`), its own `:help` text,
  `:accounts`, `:test`, `:reset`, and starter chips in the empty state.
  kadena-rs adds a full completion popup, docs pane and signature hint
  over a textarea (`PactConsole.tsx:574-1107`) with 140 lines of popup CSS
  in `shell.ts:525-665`.
- Contract or module surface: `ModulesView.tsx` 286, `ModulePage.tsx`
  1,199 and `CallForm.tsx` 1,105 against `ContractsView.tsx` 166 and
  `ContractPage.tsx` 659. A catalogue in the side bar, a page per contract
  with facts, members and source, and a form per callable member.
- Deploy: `DeployView.tsx` 696 against 793.
- Build config: both `vite.config.ts` carry a resolver plugin for linked
  barq packages (`resolveBarqArcCodeDeps` against
  `resolveWorkspacePeerDeps`) and a hand-kept `dedupe` list of every
  `@barqjs/*` package.
- Wallet UI: `shadow.tsx` 192 and `theme.ts` 329 against `mount.tsx` 184
  and `theme.ts` 220 share `detectDark` and `syncDarkMode` nearly line for
  line (mounting arc in a shadow root and following the host page's
  scheme). `ConnectDialog` 366 against 716, `AccountPicker` 202 against 376,
  `wallet-icons` 119 against 234.

### Custom code that exists because barq lacks something

- No activity bar or side bar view container: `Workbench` has `bar` and
  `status` only (`arc-workbench/src/workbench.tsx`). Both apps build one
  from `Toolbar` and `IconButton` and style the pressed state themselves
  (`shell.ts:14-33` in both).
- No layout controller: both keep `ResizablePanelHandle` refs and their
  own open, collapsed and maximised signals, and kadena-rs implements F6
  part focus with DOM selectors (`App.tsx:361-369`, 2219-2234).
- No title bar parts: brand, project picker pill, palette trigger with its
  key hint, dividers (`shell.ts:56-180` in kadena-rs, 47-166 in moonproof).
- No editor area that resolves a tab to a renderer: both switch on the tab
  id inline (`pages().has(tab.id)` at `App.tsx:3988-4112`,
  `parseContractTab` at `App.tsx:2324-2418`).
- `EditorTabs` has no editor look (UX-FINDINGS 5); `ResponsiveTabs`
  variants are `default` and `line` only.
- No workspace search view.
- No REPL command registry, completion provider, starters or context bar.
- No run log or trace view.
- No network or account picker, and no imperative quick pick.
- No typed call form: `SchemaValueField` edits one value; the read, simulate
  and send actions, the result, the history and the domain extras around it
  are each app's.
- No contract catalogue or member page layout.
- No worker RPC helper, no wasm language-server host, no
  workspace-to-language-server document sync, no diagnostics-to-problems
  mapping.
- `arc-monaco` has no `defineLanguage` (arc-code has one for CodeMirror)
  and bundles no TOML.
- No project store, ZIP import and export, project dialog, preview frame,
  workspace bundler or in-browser test harness.
- No IDE type scale in the theme (UX-FINDINGS 3), no boot skeleton for a
  workbench, nothing that tears workers down on HMR.
- `ValueInspector` has no kind for bytes, no way in from plain JSON, and no
  before-and-after view (moonproof's `ledgerBefore` and `ledgerAfter`,
  kadena-rs's compare).
- `TreeView` cannot do "press selects, Enter or double press opens"
  (kadena-rs DESIGN.md finding 3, still open).

### Custom code that exists although barq has the piece

These need adoption, not new primitives, and the migration does them on
the way:

- moonproof's side-view header is `viewHeader = fileExplorerStyles()`
  (`shell.ts:525`), another component's styles borrowed, where
  `PaneHeader` exists.
- moonproof's circuit arguments are raw `<Input>`s parsed with
  `JSON.parse` (`ContractPage.tsx:159-171`) although every parameter
  already carries a JSON schema (`ParamSpec.schema`) that
  `SchemaValueField` reads. Results are `<pre>` blocks where
  `ValueInspector` exists. `statGrid`, `barTrack`, `dropZone`,
  `nativeSelect`, `monoPre` and `codeTextarea` in its `shell.ts` stand in
  for `StatCard`, `Meter`, `FileUpload`, `SelectField`, `CodeBlock` and
  `CodeEditor`. Its views carry about 150 inline `style` attributes.
- Both read and write `localStorage` by hand with try and catch (16 sites
  in kadena-rs, 7 in moonproof) where `persisted` in
  `@barqjs/primitives/storage` exists.
- kadena-rs wallet-ui's `approval.tsx` (818) builds its own signing review
  where arc's `ApprovalReview` is that panel. Neither app uses it.
- Of kadena-rs DESIGN.md's arc findings, these are already resolved in
  barq: 4 (`DescriptionList` `density="compact"`), 5 (`ValueInspector`),
  6 (`SchemaValueField`), 7 (`StatusBar` `taskDelay`), 8 (`PaneHeader`),
  9 (`StatusIcon`), 10 (`ResponsiveTabs` `actions`) and the REPL's repeated
  title (`Repl` `title`). Finding 2 (aria's tree rebuilding rows) is being
  changed in another session and is out of this plan.

### Duplication inside barq

- `arc-code/src/language-client.ts` (CodeMirror) and
  `arc-monaco/src/lsp-client.ts` (Monaco) each define `ClientStatus`,
  `ServerMessage`, `ProgressTask` and `TransportSource`. Both playgrounds
  use the Monaco one. The panels that consume a client's diagnostics,
  status and progress should not care which.

## How the best playgrounds shape this

Read for API shape only.

- VS Code's workbench: fixed parts (activity bar, primary and secondary
  side bars, editor groups, panel, status bar), views contributed to view
  containers as data, commands with keybindings, an editor resolver that
  picks an editor for a resource by its scheme, and `showQuickPick`. Taken:
  views and panels as data, a layout handle whose actions are commands,
  documents resolved to editors by id, an imperative quick pick. Left: the
  extension host and the `when` clause language (a reactive function does
  the same here).
- Zed: docks on three sides, each holding panels, any panel zoomable.
  Taken: maximise as zoom of the panel area, an aside dock for the preview.
- Sandpack (CodeSandbox) and StackBlitz: a provider owns files, entry and
  bundler; the editor, preview, console, tests and file explorer are
  composable parts reading it. Taken: one controller with parts around it,
  console and errors captured from the preview, tests run from the same
  bundle.
- Remix IDE: an environment picker (in-browser VM, injected wallet,
  custom node), an account picker with balances, forms generated from the
  ABI with calls and transactions told apart by colour, and a terminal log
  of transactions with re-run. Taken: `InvokeForm`'s modes and `RunLog`.
- TypeScript playground: examples menu, compiler settings, the state in a
  compressed hash, side panels as plugins. barq already has the hash
  (`ShareDialog`, `url-state`).
- Rust playground: channel, mode and edition as small menus in the title,
  Run as a split button with Build, Test and the rest behind it, output in
  tabs. Taken: run modes in the editor title as `SplitButton`, settings as
  pickers.

## Proposed primitives

Each entry names its package, its API, and what it replaces in each app.
Names follow the surrounding barq code; nothing here adds an alias for an
existing name.

### 1. Workbench views, panels and layout (arc-workbench, extends `Workbench`)

`Workbench` keeps `bar`, `status` and `children` and gains the parts.
Without `views` and `panels` it renders as now.

```ts
interface WorkbenchView {
  id: string;
  label: string;
  icon: Child;
  keys?: string;                  // runs "Show <label>" from anywhere
  badge?: number;
  content: () => Child;           // mounted when first shown, kept while hidden
}

interface WorkbenchPanel {
  id: string;
  label: string;
  count?: number;
  keys?: string;
  actions?: () => Child;          // shown at the tab strip's end when active
  content: () => Child;
}

interface WorkbenchProps {
  // existing: bar, status, children (the editor area), fill, landmark, aria-label
  views?: readonly WorkbenchView[];
  view?: string;
  onViewChange?: (id: string) => void;
  panels?: readonly WorkbenchPanel[];
  panel?: string;
  onPanelChange?: (id: string) => void;
  aside?: { label: string; content: () => Child };   // the secondary side: a preview
  storageKey?: string;            // sizes, active view and panel, collapsed parts
  commands?: boolean;             // registers the View group, default true
  handle?: (handle: WorkbenchHandle) => void;
}

interface WorkbenchHandle {
  showView(id: string): void;     // expands the side bar if collapsed
  pressView(id: string): void;    // pressing the active view folds the side bar
  toggleSideBar(): void;
  showPanel(id: string): void;
  togglePanel(): void;
  toggleMaximisedPanel(): void;
  toggleAside(open?: boolean): void;
  focusPart(step: 1 | -1): void;  // F6 and Shift+F6
  sideBarOpen(): boolean;
  panelOpen(): boolean;
  panelMaximised(): boolean;
  asideOpen(): boolean;
}
```

- The activity bar is exported on its own as `ActivityBar` (one Tab stop,
  arrows move, the pressed view marked by arc's own indicator) for layouts
  that place it elsewhere.
- With `commands`, the workbench registers "Show <view>", "Show <panel>",
  "Toggle side bar" (`mod+b`), "Toggle panel" (`mod+j`), "Maximise panel",
  "Focus next part" (`f6`) and "Focus previous part" (`shift+f6`) through
  `useCommands`.
- The panel strip always ends with maximise or restore and close; a
  panel's own `actions` come before them.
- Focus targets for F6 are found by the workbench, not by selectors the app
  writes: where focus last was in the part, else the first control in its
  open tab's content (an editor's text rather than its tab), else its first
  control, else the part itself.
- Built in phase 1, three changes from the sketch above. A view has no
  `actions`: the views both apps have draw their own header (`PaneHeader`,
  `FileExplorer`'s), whose actions read the view's own state, so a header
  drawn by the workbench would be a second one. `aside` is data with a label
  rather than a `Child`, since a child prop is always present to the
  workbench whether or not it renders anything, and the label names the
  region and its "Toggle <label>" command; the handle gained `asideOpen()`
  for the app's own Preview button. A collapsed part is `inert`, so Tab does
  not walk into a folded side bar or a closed panel.
- The chrome follows vscode.dev's: title bar, activity bar (48px, 20px
  icons, the shown view marked along its edge), side bar and status bar on
  the sunken surface, the editor and the panel on the page, editor tab row
  and side bar header the same height, and dividers that show their grab
  width in the accent when held under the pointer or dragged. The divider's
  grab area sits over the panel after it (ui's resize handle), which before
  covered half of it.

Title bar parts as props on the same component rather than a new one:

```ts
interface WorkbenchProps {
  brand?: { mark?: Child; title: string };
  project?: { label: string; onPress: () => void };   // after the brand
  palette?: boolean | { placeholder?: string };       // the command menu, its trigger in the middle
  barStart?: Child;                                   // after the project: a target, a mode
  barEnd?: Child;                                     // end of the bar
}
```

`bar` stays for an app that wants its own; `brand`, `project`, `palette`,
`barStart` and `barEnd` compose the standard one. The bar is three columns
so the palette's trigger stays in the middle, as an editor's command centre
does, and `palette` renders the `CommandMenu` (bound keys, Mod+K) as well as
its trigger, so an app has one palette. `barStart` replaces the sketch's
single `barActions`: kadena-rs keeps its compile target beside the project.

Phase 2 made the bar fit its width, as vscode.dev's does: the ends' widths
are measured and set as the columns' least widths, the palette's trigger
narrows first and then shows its icon alone, and then the items at the end
and after them those at the start go behind a More button, opened as a
column under it. Before, the trigger's fixed `clamp(14rem, 34vw, 34rem)`
never yielded, and moonproof's 716px of end items drew over it at 1440px.

Replaces: kadena-rs `App.tsx:291-369`, 2182-2234 and the frame of
3508-4383; `shell.ts:11-180` (about 180 lines). moonproof `App.tsx:171-196`,
1680-1701 and the frame of 1717-2638; `shell.ts:11-166`. In each app the
JSX shrinks to the list of views and panels plus their content.

### 2. Document area (arc-workbench, over `EditorTabs`)

One place where open documents live and where a document id becomes an
editor, so neither app switches on tab ids again.

```ts
interface DocumentEditor {
  id: string;
  matches: (documentId: string) => boolean;
  label?: (documentId: string) => { label: string; title?: string; icon?: Child };
  render: (doc: OpenDocument) => Child;
  actions?: (doc: OpenDocument) => Child;   // editor title actions
}

interface OpenDocument {
  id: string;
  readOnly: boolean;                        // not a file of the workspace
}

function openDocuments(options: {
  fs: VirtualFs;
  initial?: readonly string[];              // open to start with, so a server render has them
  storageKey?: string;
  onClose?: (ids: readonly string[]) => void;   // let go of what a closed document held
}): Documents;

interface Documents {
  open(id: string): void;
  close(ids: readonly string[]): void;
  active(): string | undefined;
  list(): readonly string[];
  setOrder(ids: readonly string[]): void;
  isFile(id: string): boolean;
}

<DocumentArea documents={docs} editors={EDITORS} empty={…} />
```

- Files of the virtual file system get the default editor (item 4 below);
  a domain page (a module, a contract) is a `DocumentEditor` matching its
  own scheme (`module://0/coin`, `contract://counter`).
- Moves and deletes in the file system retarget and close tabs, which both
  apps do by hand (`retarget` and `forget` at `App.tsx:1267-1285`,
  `retargetMoved` at `App.tsx:1074-1087`).
- `ResponsiveTabs` gains `variant="editor"`: flat tabs, a top accent on the
  active one, a separator, close shown on the open and hovered tab only, as
  UX-FINDINGS 5 asked. `EditorTabs` (arc-code) had this look as its own
  classes and now passes the variant. `DocumentArea` renders
  `ResponsiveTabs` with the variant rather than `EditorTabs`, since
  arc-workbench cannot take arc-code's CodeMirror dependency for a Monaco
  app.
- Built in phase 2: `open(id, { at, focus, preview })`, `keep(id)`,
  `preview()` and `revealed(id)`, and `OpenDocument.reveal()`, which
  `MonacoEditor`'s `reveal` takes. A preview tab (in italics, said as
  "Preview") is replaced in place by the next preview, and kept once its
  file is written, its tab pressed twice or it is opened without
  `preview`. Navigation the language server asks for still selects through
  the client (`onNavigate` opens the tab without `at`), which works for any
  host of the client; `at` serves what has no client behind it: a problem, a
  search result, a test, a TOML file. No default Monaco `DocumentEditor`
  ships before the composition (phase 5), since arc-workbench cannot depend
  on Monaco and arc-monaco has no use for the workbench.
- `ResponsiveTabs` hands its tab list and panels one object per tab, which
  reads the caller's latest item: a panel was drawn again whenever its item
  changed, so keeping a preview, marking a tab dirty or renaming it rebuilt
  a kept editor (its undo history and caret with it).

Replaces: kadena-rs `tabs()` (2831-2850), `show`, `closeTabs`, `goTo`, the
`withEditor` and `awaiting` dance (876-884); moonproof `openFile`,
`closeTabs`, `jumpToLocation`, `editorTabs`, `tabIcon`.

### 3. Workspace and language server plumbing

Four pieces, each in the package that already owns its neighbour.

`serveWasmLanguageServer` in `@barqjs/arc-code/worker`, beside
`serveLanguageServer`:

```ts
interface WasmLanguageServer {
  handle(message: string): readonly unknown[];
  idle(): readonly unknown[];
  free?(): void;
}

function serveWasmLanguageServer(options: {
  load: () => Promise<WasmLanguageServer>;
  quietMs?: number;                     // idle after this long without input
  flushOn?: readonly string[];          // methods that run idle at once
  panic?: () => string | undefined;     // a trap's message, then the worker stops
  name: string;                         // for the start failure message
}): void;
```

Each app's worker becomes three lines. Replaces kadena-rs
`worker/lsp.worker.ts` (116) and moonproof `worker/lsp.worker.ts` (62).

Built in phase 2 with two changes: `load` answers `{ server, panic }`,
since the panic hook comes from the same module the worker imports lazily,
and a stopped server sends `SERVER_STOPPED` (`$/barq/serverStopped`), which
replaces the `$/pact/stopped` arc-monaco's client listened for. Monaco's
client starts a new server on it; arc-code's shows itself failed.

`syncDocuments` and `workspaceProblems` in arc-workbench, over a
structural interface both language clients already satisfy:

```ts
interface DocumentSync {
  open(uri: string, text: string, languageId?: string): void;
  update(uri: string, text: string): void;
  close(uri: string): void;
  diagnostics(): readonly PublishedDiagnostics[];
  status(): ClientStatus;
  progress(): readonly ProgressTask[];
}

function syncDocuments(client: DocumentSync, fs: VirtualFs, options: {
  root: string;                         // "file:///workspace/"
  languages: Readonly<Record<string, (path: string) => boolean>>;
}): () => void;

function workspaceProblems(client: DocumentSync, options: { root: string }): () => Problem[];
```

The shared types (`ClientStatus`, `ServerMessage`, `ProgressTask`,
`PublishedDiagnostics`, `Transport`, `TransportSource`) move to a
CodeMirror-free `@barqjs/arc-code/language` entry, beside
`LanguageDefinition`, and arc-monaco and arc-workbench import them from
there. Built in phase 2 that way rather than in arc-workbench: arc-code
would have had to peer on the workbench, which already reaches arc-code for
`TestResults`' diff, and arc-monaco needs arc-code's `LanguageDefinition`
for `defineMonacoLanguage` anyway. arc-code is now a required peer of the
workbench and of arc-monaco; a Monaco page loads no CodeMirror, since the
`./language` entry imports none. `StatusBar` takes `server={client}` (its
`language` prop is the language's name) with `serverName` and
`onServerClick`, draws the "starting" and "stopped" item and puts the
server's progress among the tasks.

Replaces: kadena-rs `App.tsx:886-925` and 2255-2277 plus its two status
items (3669-3682); moonproof `App.tsx:382-404`, 1545-1570 and 1932-1936.
Fixes moonproof's dropped hint severity by construction.

`defineMonacoLanguage` in arc-monaco, the counterpart of arc-code's
`defineLanguage`, taking the same definition (keywords, types,
operators, strings, comments, brackets, folding) and producing the
Monarch tokens and language configuration. arc-monaco bundles TOML as
arc-code does. `languageOfPath(path)` and `languageLabel(id)` join
arc-code's `languageForContentType` so the status bar names a file's
language without an app table.

Built in phase 2: `defineMonacoLanguage(monaco, definition)` takes the
Monaco instance, and calling it again replaces the grammar (Pact's builtins
arrive from the session after the first paint). `LanguageDefinition` gained
`label`, `extensions` and `filenames`; both define functions register them
with `languageOfPath` and `languageLabel` in `./language`. TOML is a Monarch
grammar of its own registered by `loadMonaco`, since a description of words
cannot say a table header or a key. `MonacoEditor` with a `uri` and no
`language` takes the language Monaco knows the file's ending by, so an app
passes no language table to the editor either.

Replaces: kadena-rs `pact/language.ts` (196, of which TOML 56) and
`languageName`; moonproof `compact/language.ts` (300, of which TOML 37)
and `languageDisplayName`. Each keeps its keyword lists as data.

`editorCommands(editor)` in arc-monaco: Format document (`mod+s`),
Rename symbol, Peek references, Go to symbol in file, registered while an
editor is active. Replaces kadena-rs `runEditorAction` and its palette
entries (2660-2678) and both apps' format buttons. Built in phase 2 with Go
to definition (F12) beside them; `editor` is read reactively, and a command
is disabled only with no editor in front, since Monaco's own preconditions
are the focused editor's to answer.

### 4. Worker sessions (primitives, new `./worker` entry)

The wasm engine runs in a worker in both apps, behind a hand-written RPC.

```ts
type Api = Record<string, (...args: never[]) => unknown>;

function workerSession<A extends Api>(start: () => Worker, options?: {
  restartLimit?: number;                // consecutive crashes before giving up
  replay?: (session: WorkerSession<A>) => Promise<void>;   // after a restart
}): WorkerSession<A>;

interface WorkerSession<A extends Api> {
  call<M extends keyof A>(
    method: M,
    args: Parameters<A[M]>,
    options?: { signal?: AbortSignal; progress?: (value: unknown) => void },
  ): Promise<Awaited<ReturnType<A[M]>>>;
  status(): "starting" | "ready" | "restarting" | "stopped";
  stop(): void;                         // ends the running call, keeps the session
  dispose(): void;
}

class SessionStopped extends Error {}

function serveSession<A extends Api>(api: A | (() => Promise<A>)): void;   // in the worker
```

The type of the worker's API is the one contract between page and
worker, so each app's `protocol.ts` keeps only its domain types.
`dispose` runs from the owner's cleanup, which is what the HMR teardown in
both `main.tsx` exists for.

Replaces: kadena-rs `pact/session.ts` (124) and the dispatch frame of
`worker/session.worker.ts`; moonproof `compact/session.ts` (258, its typed
methods become calls) and the frame of its `session.worker.ts`.

Built in phase 2, with these settled: an API function's `this` is the
call's `signal` and `progress`, so the API's own type stays the contract;
`serveSession` takes `fatal`, which says which error leaves the worker
unusable (a `WebAssembly.RuntimeError` by default, every error for
kadena-rs, whose handlers turn operational errors into values), and any
other error rejects only its call; `status` is an accessor; `stop()` starts
the worker over and replays.

### 5. Repl commands, completion and context (arc-workbench, extends `Repl`)

```ts
interface ReplCommand {
  name: string;                         // ":describe"
  usage?: string;                       // ":describe <module>"
  summary: string;
  doc?: string;
  args?: (
    prefix: string,
    argument: { index: number; previous: readonly string[] }, // `:codegen rust co`: 1, ["rust"]
  ) => readonly ReplSuggestion[] | Promise<readonly ReplSuggestion[]>;
  run: (args: string, signal: AbortSignal) => ReplReply;
}

interface ReplSuggestion {
  label: string;
  insert?: string;
  kind: "command" | "keyword" | "function" | "module" | "variable" | "file" | "value";
  detail?: string;
  doc?: () => string | Promise<string>;   // markdown, loaded when highlighted
}

interface ReplCompletion {
  from: number;                         // where the replaced token starts
  items: readonly ReplSuggestion[];
  signature?: { text: string; detail?: string };
}

interface ReplProps {
  // existing props unchanged
  commands?: readonly ReplCommand[];    // ":help" and ":clear" are built in
  complete?: (text: string, caret: number) => ReplCompletion | Promise<ReplCompletion>;
  starters?: readonly string[];         // the empty state's chips
  context?: Child;                      // a strip above the transcript
  closePairs?: Readonly<Record<string, string>>;
}
```

- The completion popup, docs pane and signature hint are arc's, built on
  aria's combobox and `triggerTypeahead`, anchored to the caret by the
  overlay system rather than measured by hand.
- `languageCompletion(client, uri)` adapts a language client to `complete`
  by keeping the input as a virtual document, so a REPL can complete from
  the same server as the editor. An app with REPL-only names (kadena-rs's
  builtin docs from the session) passes its own `complete` instead or
  merges both.
- `ansiStyle` (`bold`, `dim`, `red`, `green`, `yellow`, `cyan`) joins
  `AnsiText` and `stripAnsi`, so neither app writes escape codes by hand.
- `:help` is generated from `commands`. No command takes a second
  spelling: kadena-rs's `:h`, `:cls` and `:format` and moonproof's bare
  `help` go.

Replaces: kadena-rs `PactConsole.tsx` (1,191; what stays is
`isPactComplete`, the keyword list and the doc formatting, about 200) and
`shell.ts:421-765` (345 lines of console CSS); the dispatch in
`App.tsx:1518-1837` becomes a list of commands. moonproof
`MoonproofConsole.tsx` (92) and the dispatch in `App.tsx:1327-1542`
likewise; its `formatConsoleHelp` goes.

Built in phase 3 with these changes. `complete` takes a third argument,
`explicit`, true when Tab or Ctrl+Space asked: a list opens while a word is
typed, after `.` or `:`, or when asked, and a provider answers the same
either way. `ReplSignature` is `{ label, active, doc }`, the parameter being
typed as a range of the label. Built-in commands exist only when `commands`
is given (an empty list too), so a language that reads `:` keeps it; an input
starting with `:` is then a command, complete on Enter. Suggestions are ranked
by aria's `commandScore` (`rankSuggestions`). aria's `triggerTypeahead` now
takes a `suggest(text, caret, explicit)` that may answer later
(`triggerPattern` builds the pattern form `TemplateTokenField` used), and
`caretRect` anchors the list and the hint to the caret through
`overlayPosition`. `languageCompletion` lives in arc-workbench over
`LanguageRequests` (open, update, close, request), which both clients
satisfy. kadena-rs keeps its input as `file:///console/input.repl`, outside
the workspace root so a half-typed input never reaches Problems, and adds a
deployed module's members after its name, which the server knows only for the
workspace's own modules.

The REPL and the run log are not the preview's Console. The Console
(`playground-preview-and-quality.md` 3.5) is `ConsoleLogView` over what the
running app logs, with an optional prompt that evaluates in the app's
context. The `Repl` talks to the language's own session (Pact's REPL,
Compact's simulator), and `RunLog` lists what the playground itself sent: a
call, a deploy step, a transaction. A playground shows all three as panels;
they share `AnsiText`, `ansiStyle` and `ValueInspector`, nothing else.

### 6. Run log and trace (arc-workbench)

What ran, in one panel, for any engine.

```ts
interface RunEntry {
  id: string;
  time: number;
  kind: string;                         // "local", "send", "deploy", "simulate"
  title: string;                        // "coin.transfer", "counter.increment()"
  scope?: string;                       // "chain 0", "preview"
  status: "running" | "passed" | "failed" | "pending";
  cost?: { label: string; value: string };   // gas, DUST
  reference?: { label: string; value: string; href?: string };   // request key, tx hash
}

<RunLog
  entries={entries}
  selected={id}
  onSelect={setId}
  detail={(entry) => Child}             // the domain's detail
  onRerun={(entry) => void}
  onClear={() => void}
  filter                                // kind and status chips, search
/>

function runLogStore<E extends RunEntry>(options: { key: string; keep?: number }): {
  entries(): readonly E[];
  record(entry: E): void;
  update(id: string, patch: Partial<E>): void;
  clear(): void;
};
```

`TraceView` shows a run's trace as nested steps with a kind, text and
optional value or duration (moonproof's `call`, `witness`, `assert`,
`ledger`, `revert` lines; kadena-rs's events and gas profile), selectable
to a `SourceLocation`.

`ValueInspector` gains a `bytes` kind (hex with `HashDisplay`'s
truncation, copy, and an optional decoded view), `inspectJson(value)` to
enter from plain JSON with bigints kept, and `compare={before}` to show a
change of state, so moonproof's ledger before and after and kadena-rs's
results share one view.

Replaces: kadena-rs `TransactionsPanel.tsx` (366, the Pact detail stays,
about 120) and the persistence in `pact/transactions.ts:34-56`; moonproof
`TransactionsPanel.tsx` (101) and `TracePanel.tsx` (85).

Built in phase 3: `runLogStore({ key, keep, store })` follows a changing
`key` (kadena-rs keys it by project) and writes through
`@barqjs/primitives/storage`'s new `indexedKeyValueStore`, the one IndexedDB
helper (arc-playground's npm package cache predates it and can move onto it).
`RunLog` puts Clear runs in its own toolbar beside the chips and the search,
and `canRerun` says which entries Run again applies to. `TraceStep` is
`{ id, kind, text, value?, detail?, failed?, location?, children? }`, drawn on
arc's `TreeView`; kadena-rs draws a transaction's events with it.
`ValueInspector`'s compare marks rows by `data-change`, shows a changed leaf's
old value struck through, and opens what holds a change; `inspectJsonText`
reads JSON text with exact integers and decimals through `JSON.parse`'s
reviver source.

### 7. Context pickers and quick pick (arc)

The network, chain and account pickers of both top bars, and the
palette-style picks.

```ts
interface ContextOption {
  id: string;
  label: string;
  description?: string;
  tone?: Tone;                          // the dot: local, test, main, starting
  meta?: Child;                         // a balance, a block height
  tags?: readonly string[];
  disabled?: string;                    // why it cannot be chosen
}

interface ContextGroup {
  id: string;
  label: string;
  options: readonly ContextOption[];
  layout?: "list" | "grid";             // grid for chain numbers
}

<ContextPicker
  label="Network"
  value={id}
  groups={groups}
  onSelect={(id) => void}
  trigger={{ icon, label, meta }}
  footer={Child}                        // "A node by its URL", reset, faucet
/>

function quickPick(options: {
  title: string;
  placeholder?: string;
  groups: readonly ContextGroup[];
}): Promise<string | undefined>;
```

`quickPick` uses the command menu's dialog and takes the same groups, so
"Choose network" in the palette and the top bar picker list the same
data. `StatusBarItem` gains `tone` for the network dot.

Replaces: kadena-rs `NetworkSwitcher.tsx` (353), the generic half of
`WalletSwitcher.tsx` (637), `TargetSwitcher.tsx` (67), `pickGroups`
(2691-2782) and `shell.ts:182-420`; moonproof `NetworkSwitcher.tsx`
(333), `AccountSwitcher.tsx` (325) and `shell.ts:168-315`. What stays per
app is the list of networks and accounts and their actions.

Built in phase 3 with these changes: `value` takes one id per group (a network
and its chain), `ContextOption` gained `icon` and `keywords`, and the options
always sit under a filter the arrows walk, on ui's written `Command`, which
names its input. `quickPick` draws ui's `CommandDialog` with the same rows
rather than `CommandMenu`, so `CommandMenu`'s `registered={false}` no longer
has a caller in the repos it ships to; removing it waits for a decision, since
its test pins it. A grid group lays its options out through aria's new
`CommandGroup` `columns`. kadena-rs's wallet card is the picker's `header`.

### 8. Typed call form (arc, over `SchemaValueField` and `ValueInspector`)

```ts
interface CallableSignature {
  id: string;
  name: string;
  kind: "read" | "write" | "constructor";
  params: readonly { name: string; schema: JsonSchema; label?: string; doc?: string }[];
  returns?: string;
  doc?: string;
}

interface InvokeMode {
  id: string;                           // "read", "simulate", "send"
  label: string;
  tone?: "default" | "primary";
}

interface InvokeOutcome {
  ok: boolean;
  value?: InspectedValue;
  error?: string;
  facts?: readonly DescriptionItem[];   // gas, block, duration
  entry?: string;                       // the RunLog entry it made
}

<InvokeForm
  signature={sig}
  modes={MODES}
  invoke={(mode, args: Record<string, SchemaValue>, extras) => Promise<InvokeOutcome>}
  sources={(param) => readonly { label: string; value: SchemaValue }[]}   // current account, a key
  raw={{ label: "Pact expression", language: "pact" }}   // a field written as code
  extras={Child}                        // signers and capabilities, witnesses
  history={storageKey}                  // last arguments per signature, Re-run fills them
  onShowEntry={(id) => void}
/>
```

- Modes render as one primary button or a `SplitButton`, read and write
  told apart as kadena-rs's DESIGN.md asks.
- Every field can switch to `raw`, for a value no schema says.
- The result is a `ValueInspector` with the facts beside it, the same
  as in the run log.

Replaces: in kadena-rs, the generic three-fifths of `CallForm.tsx`
(1,105): fields, value sources, modes, result and history; the Pact
signers, capabilities and gas settings stay as `extras`. In moonproof,
the argument inputs, `parseArg`, the witness and private-state JSON
textareas and the `<pre>` results of `ContractPage.tsx` (about 300 of
659), with each parameter's existing schema passed through.

### 9. Catalogue and symbol page (arc-workbench)

```ts
interface CatalogNode {
  id: string;
  label: string;
  icon?: Child;
  description?: string;
  children?: readonly CatalogNode[];
}

<CatalogView
  title="Modules"
  load={(scope) => Promise<readonly CatalogNode[]>}
  scopes={[{ id: "this", label: "This chain" }, { id: "all", label: "All chains" }]}
  search                                // over labels and descriptions
  onOpen={(id) => void}                 // Enter or double press; a press selects
  actions={Child}
/>

interface SymbolSection {
  id: string;
  label: string;
  icon?: Child;
  members: readonly {
    id: string;
    name: string;
    signature?: string;
    doc?: string;
    badges?: readonly string[];
    actions?: Child;                    // Call, Watch, Open source
    body?: () => Child;                 // an InvokeForm, a table's rows
  }[];
}

<SymbolPage
  title="coin"
  facts={DescriptionItem[]}             // hash, governance, interfaces
  sections={SymbolSection[]}
  tabs={[{ id: "source", label: "Source", content }, { id: "compare", label: "Compare", content }]}
/>
```

`TreeView` gains `openOn: "press" | "enter"` (finding 3), which
`CatalogView` and `FileExplorer` use.

Replaces: kadena-rs `ModulesView.tsx` (286, about 230 go) and the layout
half of `ModulePage.tsx` (1,199, about 400 go); moonproof
`ContractsView.tsx` (166, about 110 go) and the tabbed layout of
`ContractPage.tsx`.

### 10. Deploy plan (arc-workbench, extends `PipelineSteps`)

`PipelineStep` gains `targets?: readonly { id: string; label: string;
status: PipelineStepStatus; detail?: string; cost?: string;
location?: SourceLocation }[]`, open only when the targets disagree or one
failed, a `busyAfter` delay, and steps that keep their row and open state
across runs (the flicker kadena-rs fixed by hand). A deploy view becomes a
network picker, an `InvokeForm` of kind `constructor` where the engine
needs arguments, the plan, and one primary action labelled from it.

Replaces: about half of kadena-rs `DeployView.tsx` (696) and its 92 lines
of CSS; about half of moonproof `DeployView.tsx` (793), which today is
raw HTML and inline styles.

### 11. Workspace search (arc-workbench)

```ts
<WorkspaceSearch
  fs={fs}
  onOpen={(location: SourceLocation) => void}
  limit={2000}
/>
```

Match case, whole word and regular expression toggles, results grouped by
file and foldable, the match marked with `highlightMatches`. Replaces
`SearchView.tsx` in both (165 and 100).

Built in phase 3 with replace, as vscode.dev's Search view has it: a toggle
opens the replacement field, each match shows what it becomes, and Replace
works on a match, a file or all (Mod+Alt+Enter), written through `fs`; a
dismissed match stays out until the query changes. `onOpen` gets the file's
path as the location's `uri`, as documents are keyed. `limit` caps the
matches with a line saying so.

### 12. Settings (arc, over `persisted`)

```ts
const settings = defineSettings("pact-playground", {
  references: { label: "Reference counts", type: "boolean", default: true },
  parameterNames: { label: "Parameter names", type: "boolean", default: true },
});
settings.values();                      // reactive
settings.commands();                    // "Show reference counts" and its pair, for the palette
<SettingsView settings={settings} />    // on arc's SettingRow
```

Replaces kadena-rs `App.tsx:246-289`, `change` (827-838) and the toggle
commands (2521-2526, 2679-2686), and both apps' hand-rolled
`localStorage` reads.

Built in phase 2: a setting is `type: "boolean"` with optional palette
`commands: { on, off }`, or `type: "choice"` with `options`, whose commands
are one per option it is not on. Only what differs from its default is
stored, under `arc-settings:<namespace>`. `SettingsView` puts a choice's
segments under its words, as a side bar has no room beside them. The rest of
an app's `localStorage` (a chosen chain, an account, custom nodes) is state
rather than settings and moved to `persisted`.

### 13. Projects, preview and tests (new package `@barqjs/arc-playground`)

The parts with a heavy dependency (esbuild-wasm, fflate) or that are the
composition itself. Nothing here is needed by an app that only wants the
workbench.

Projects:

```ts
function projectStore(namespace: string): {
  list(): Promise<readonly SavedProject[]>;
  load(id: string): Promise<SavedProject | undefined>;
  save(project: SavedProject): Promise<void>;
  remove(id: string): Promise<void>;
  last(): string | null;
  setLast(id: string | null): void;
};

function projectZip(name: string, files: Files): Blob;
function readProjectZip(data: ArrayBuffer): Promise<Files>;
function readFolder(list: FileList): Promise<Files>;

<WorkspacePicker
  examples={readonly Example[]}         // id, title, description, files, entry
  templates={readonly Template[]}       // create(name) returns files
  store={store}
  current={{ name, files }}
  onOpen={(workspace) => void}
/>
```

`WorkspacePicker` is a dialog with New, Examples, Saved and Import, on
arc's `TemplateGallery` and `FileUpload`. Replaces kadena-rs
`pact/projects.ts` (333), `pact/idb.ts` (65) and `ProjectDialog.tsx`
(636); moonproof `compact/projects.ts` (199) and `ProjectDialog.tsx`
(160).

Preview:

```ts
function bundleWorkspace(options: {
  files: Files;
  entry: string;
  modules?: Readonly<Record<string, string>>;   // virtual modules: the host's SDK
  external?: readonly string[];
}): Promise<{ code: string } | { problems: Problem[] }>;

<PreviewFrame
  files={() => files}
  entry={entry}
  revision={revision}
  modules={…}
  inject={(window) => () => void}       // the host bridge, a wallet provider
  onLog={(entry: LogEntry) => void}     // the frame's console
  onProblems={(problems) => void}
/>
```

Replaces kadena-rs `preview/bundler.ts` (546) and `PreviewPane.tsx`
(542, the wallet injection stays); moonproof `preview/bundler.ts` (274)
and `PreviewPane.tsx` (315).

Tests written in TypeScript:

```ts
function discoverTests(path: string, source: string): TestNode;

function runTestFile(options: {
  path: string;
  files: Files;
  modules?: Readonly<Record<string, string>>;
  globals?: Readonly<Record<string, unknown>>;
  matchers?: Readonly<Record<string, (actual: unknown, ...expected: unknown[]) => { pass: boolean; message: string }>>;
  signal?: AbortSignal;
  onUpdate: (node: TestNode) => void;
}): Promise<TestNode>;
```

`expect` with the usual matchers is barq's once; each app adds its own
(`toSucceed`, `toEmit`) through `matchers`. Replaces kadena-rs
`pact/ts-tests.ts` (503, about 150 stay) and moonproof
`compact/ts-tests.ts` (310, about 80 stay).

### 14. The composition (`@barqjs/arc-playground`)

```ts
const playground = createPlayground({
  id: "pact-playground",                // storage namespace
  brand: { mark, title: "Pact" },
  theme: { accent: "blue" },            // scale "ide" is the default here
  languages: [pactLanguage, tomlLanguage],
  runtime,                              // the adapter, below
  examples: EXAMPLES,
  templates: TEMPLATES,
  views: [...],                         // domain views beside Explorer, Search, Tests
  panels: [...],                        // domain panels beside Console, Problems, Output, Runs
  editors: [...],                       // domain documents
  networks, wallets,                    // optional adapters, below
  settings,
  commands: (ctx) => CommandMenuGroup[],
});

render(() => <playground.App />, root);
```

It owns the virtual file system, the documents, the language clients and
their sync, problems, tests, the console, the run log and the output log.
It also owns autosave, the status bar, the standard commands, and sharing
and restoring. Restoring follows the order both apps implement today
(kadena-rs `App.tsx:933-951` and moonproof's initial state): a shared hash
first, then the last saved project, then the first example. The parts in
items 1 to 13 stay usable without it, so an app can drop to them where the
composition does not fit.

Also in this step, outside the new package:

- arc's theme gains `scale: "ide"` (13px interface text, 12px secondary,
  18px line height), replacing both `theme.ts` token overrides. Built in
  phase 1, with `data-scale` for a region as `data-density` has.
- `@barqjs/vite` gains a workbench boot (the pre-paint theme script barq
  already uses for its galleries, plus a skeleton of the workbench's parts
  from the same tokens), replacing both 300-line `index.html` files, and a
  `linked` option that resolves and dedupes a linked barq checkout,
  replacing both resolver plugins and `dedupe` lists. Built in phase 2:
  `boot: { workbench, label }` puts `colorSchemeScript` (the cookie
  `ArcProvider` reads; both apps' boot scripts read `localStorage` keys
  nothing writes) in the head, and the skeleton in the empty root. The
  tokens cannot reach the plugin, which runs in Node from `dist` while arc
  ships source, so the skeleton is drawn from a record the `Workbench` with
  `storageKey` writes as the page is left (its parts' sizes and its colours
  under each scheme), as vscode.dev draws its parts splash; a first visit
  falls back to the browser's canvas colours. `linked: "../barq"` serves the
  checkout and dedupes every package the app shares with the linked ones;
  no resolver fallback was needed once they resolve from their real paths.
  The client disposing the root on HMR is left to phase 5 with the rest of
  `main.tsx`.
- Workers and wasm end with their owner (`workerSession` disposes on
  cleanup, `@barqjs/vite`'s client disposes the root on HMR), so
  `main.tsx` is `render` and nothing else.

### 15. Wallet UI (after the ArcProvider host work in flight)

Both wallet-ui packages mount arc inside a shadow root and follow the host
page's colour scheme with the same code. That belongs to arc's provider:
another session is changing how `ArcProvider` hosts its overlays now, so
this plan waits for that rather than designing over it. Once it lands:

- A shadow island (`ArcProvider` given a shadow root, scheme following the
  host) replaces kadena-rs `shadow.tsx` and `mount.tsx` (243) and moonproof
  `mount.tsx` (184), and the `syncDarkMode` copies in both `theme.ts`.
- `ProviderPicker` in arc: wallets found, installed or not with an
  install link, connecting, failed with the reason, back. Replaces the
  generic half of both `ConnectDialog`s (366 and 716).
- kadena-rs's signing approval moves onto `ApprovalReview`.

## What each app provides

The adapters are the whole of what stays. Types are sketches; names on
the barq side are final only after review.

```ts
interface LanguageAdapter {
  id: string;                           // "pact", "compact"
  label: string;
  matches: (path: string) => boolean;
  grammar: LanguageDefinition;          // the same type arc-code's defineLanguage takes
  server?: {
    worker: () => Worker;               // whose script calls serveWasmLanguageServer
    initializationOptions?: unknown;
    configuration?: (section: string) => unknown;
    onCommand?: (command: LspCommandInvocation, ctx: PlaygroundContext) => boolean;
  };
  repl?: {
    prompt: string;
    isComplete?: (text: string) => boolean;
    commands?: (ctx: PlaygroundContext) => readonly ReplCommand[];
    complete?: (text: string, caret: number) => Promise<ReplCompletion>;
    starters?: readonly string[];
  };
}

interface RuntimeAdapter {
  start: () => WorkerSession<Api>;
  evaluate: (code: string, signal: AbortSignal, ctx: PlaygroundContext) => ReplReply;
  run?: (entry: string, ctx: PlaygroundContext) => Promise<RunResult>;
  tests?: {
    matches: (path: string) => boolean;
    discover: (path: string, source: string) => TestNode;
    run: (path: string, ctx: PlaygroundContext) => Promise<TestNode>;
  };
  reset?: () => Promise<void>;
  preview?: {
    entry: (files: Files) => string | undefined;
    modules: () => Readonly<Record<string, string>>;
    inject?: (window: Window) => () => void;
  };
}

interface RunResult {
  outputs: readonly ReplOutput[];
  problems: readonly Problem[];
  tests: readonly TestNode[];
  entries: readonly RunEntry[];
}

interface NetworkAdapter {
  groups: () => readonly ContextGroup[];
  active: () => string;
  select: (id: string) => void;
  status: () => { label: string; tone: Tone; tasks?: readonly StatusTask[] };
  scopes?: {                            // Kadena's chains; Midnight has none
    label: string;
    options: () => readonly ContextOption[];
    active: () => string;
    select: (id: string) => void;
  };
  custom?: () => Promise<void>;         // "A node by its URL"
}

interface WalletAdapter {
  accounts: () => readonly ContextOption[];
  active: () => string | undefined;
  select: (id: string) => void;
  fund?: (id: string) => Promise<void>;
  connectors?: () => readonly ContextOption[];
  connect?: (id: string) => Promise<void>;
  disconnect?: () => Promise<void>;
}

interface ContractAdapter {
  catalog: (scope: string) => Promise<readonly CatalogNode[]>;
  page: (id: string) => Promise<{ title: string; facts: DescriptionItem[]; sections: SymbolSection[] }>;
  signatures: (id: string) => Promise<readonly CallableSignature[]>;
  invoke: (signature: CallableSignature, mode: string, args: Readonly<Record<string, SchemaValue>>) => Promise<InvokeOutcome>;
  value: (raw: unknown) => InspectedValue;   // how the engine's values print
  detail: (entry: RunEntry) => Child;        // a run log entry's domain detail
}

interface DeployAdapter {
  plan: (network: string) => Promise<readonly PipelineStep[]>;
  deploy: (network: string, onStep: (step: PipelineStep) => void) => Promise<void>;
  label: (plan: readonly PipelineStep[]) => string;   // "Deploy" or "Upgrade"
}
```

What kadena-rs fills in:

- Language: Pact and its `.repl`, the keyword and type lists, the
  language server from `@pact-toolbox/toolchain-wasm`, its settings
  (`target`, lenses, inlay hints), lens commands (`pact.run`,
  `pact.showReferences`), the REPL commands (`:doc`, `:builtins`,
  `:describe`, `:modules`, `:plan`, `:test`, `:load`, `:keygen`, `:env`,
  `:accounts`, `:reset`) and builtin docs for completion.
- Runtime: the session worker's API (`eval`, `runScript`, `plan`,
  `deploy`, `call`, `rows`, `keygen`, `format`, `scaffold`), chain state
  persistence, the remote driver and journal, the compile target and ZK
  inspector as a domain panel.
- Networks: the in-browser development network with its chain count,
  public networks, custom nodes by URL, chains as `scopes`, indexer and
  explorer links.
- Wallets: the dev wallet's accounts and keys, external wallets (Ecko,
  Chainweaver), the faucet.
- Contracts: modules per chain from `modules` and `surface`, Pact values
  through `RawInspected`, signers and capabilities as the call form's
  `extras`, table rows a page at a time, compare against the workspace,
  Watch.
- Deploy: `pact deploy`'s plan and steps per chain.
- Views and panels of its own: Modules, Deploy and run, Wallet, Faucet;
  the ZK and Midnight inspector.

What moonproof fills in:

- Language: Compact, its keyword lists, the language server from
  `moonproof_playground_wasm`, lens commands (`moonproof.callCircuit`,
  `moonproof.runAudit`), the REPL commands (`:deploy`, `:call`,
  `:simulate`, `:ledger`, `:audit`, `:profile`, `:coverage`, `:codegen`,
  `:snapshot`, `:revert`, `:warp`, `:mine`, `:faucet`, `:accounts`,
  `:test`, `:reset`).
- Runtime: the simulator worker's API, snapshots, clock warp and mining,
  the proof server mode, CBOR and lifted-contract registration, the
  `@moonproof/node` and SDK shims as preview and test modules.
- Networks: the local simulator with block height and ledger era, remote
  networks with their indexer status and API key state; no `scopes`.
- Wallets: dev accounts with NIGHT and DUST, the in-app vault, extension
  wallets through its wallet registry, the faucet.
- Contracts: compiled and deployed contracts, circuits with their
  parameter schemas, witnesses and private state as `extras`, values
  through `inspectJson`, traces for `TraceView`, codegen in nine languages
  as a `CodeTabs` tab, audit findings as `CheckResults` or `Problem`s and
  the profile with `Meter`.
- Views and panels of its own: Contracts, Deploy and network, Midnight
  wallet; Audit and profile.

## Lines removed, estimated

Estimates from the files above, counting what each primitive replaces and
what stays as configuration. They carry an error of about a fifth.

- kadena-rs playground: about 8,000 to 9,000 of 18,912 lines of
  TypeScript, plus the `index.html` skeleton (about 290) and the Vite
  resolver plugin. The largest parts: the console (about 1,100 between
  `PactConsole.tsx` and the dispatch), the layout and `shell.ts` with the
  views' CSS blocks (about 2,100, of which 1,390 are CSS-in-JS), preview,
  bundler and tests (about 1,300), the pickers (about 700), projects and
  their dialog (about 1,100), the call form and module pages (about 950).
  `App.tsx` goes from 4,391 to roughly 1,500, nearly all of it domain
  handlers.
- moonproof playground: about 4,500 to 5,500 of 13,597 lines, plus its
  `index.html` skeleton (about 280). The largest parts: layout and
  `shell.ts` (about 1,300), preview, bundler and tests (about 720),
  pickers (about 400), projects (about 370), the contract pages, deploy
  and wallet views moved off raw HTML and inline styles (about 1,300).
  `App.tsx` goes from 2,646 to roughly 1,100.
- Wallet UI, after the provider host work: about 600 to 900 lines from
  each package.
- Between the two apps afterwards: no shared file, no copied CSS, no
  second implementation of any primitive above. What remains in each is
  its domain.

## Migration

Costs are working days for one person. kadena-rs goes first in each phase
and proves the API; moonproof follows once its live session allows,
since moonproof is being worked on now.

1. Layout (barq 3 to 4; kadena-rs 1; moonproof 1). `Workbench` views,
   panels, aside and handle, `ActivityBar`, title bar parts, the editor tab
   variant, `DocumentArea`, the IDE scale. Both apps lose `shell.ts`'s
   frame and title bar and the layout state.
2. Plumbing (barq 3; kadena-rs 1; moonproof 1). `serveWasmLanguageServer`,
   `syncDocuments`, `workspaceProblems`, the shared language client types,
   `defineMonacoLanguage` with TOML, `editorCommands`, `workerSession`,
   `defineSettings`, the Vite boot and `linked` option.
3. Panels (barq 4 to 5; kadena-rs 2; moonproof 1.5). `Repl` commands,
   completion, starters and context; `RunLog`, `TraceView` and the
   `ValueInspector` additions; `WorkspaceSearch`; `ContextPicker` and
   `quickPick`.
4. Contract surface (barq 4; kadena-rs 2 to 3; moonproof 2 to 3).
   `InvokeForm`, `CatalogView`, `SymbolPage`, `TreeView` `openOn`,
   `PipelineSteps` targets. moonproof gains typed forms here, which it
   lacks today.
5. Projects, preview, tests and composition (barq 5 to 6; kadena-rs 1.5;
   moonproof 1.5). The `@barqjs/arc-playground` package and
   `createPlayground`.
6. Wallet UI (barq 2; each wallet-ui 1.5), after the provider host change
   lands.

Totals: barq 21 to 24 days, kadena-rs 9 to 10, moonproof 8 to 9.

A cheaper cut: phases 1 to 3 alone (barq 10 to 12, apps 4 and 3.5)
remove about 60 percent of the lines above and every copied file except
the contract pages, projects and preview. Phases 4 and 5 are where the
apps become configuration only.

## Open decisions

1. Where the parts live. Recommended: generic parts extend the packages
   that own their neighbours (arc-workbench, arc, arc-monaco, arc-code's
   worker entry, primitives, `@barqjs/vite`), and one new package,
   `@barqjs/arc-playground`, holds only the composition and what needs
   esbuild-wasm or fflate. The alternative, everything in arc-workbench,
   makes every user of `ProblemsPanel` install a bundler.
2. Which editor the kit assumes. Both apps use Monaco and its features
   (peek references, inline annotations). Recommended: `createPlayground`
   takes the editor as a `DocumentEditor` and ships a Monaco one by
   default; the panels stay editor-agnostic through `DocumentSync`, and the
   two language clients share their types instead of defining them twice.
   The alternative, moving both apps to arc-code's CodeMirror client, is a
   larger change with no gain the apps asked for.
3. How the console completes. Recommended: `Repl` takes a `complete`
   provider, with `languageCompletion` adapting a language client to it, so
   a REPL with names only its session knows still works. The alternative,
   a Monaco editor as the REPL input bound to the language server, ties
   the REPL to Monaco.
4. How opinionated the composition is. Recommended: both, the parts
   usable alone and `createPlayground` as a thin composition with slots, so
   an app that outgrows it drops a level instead of forking it. The risk is
   the composition growing options; the rule is that a new need becomes a
   slot or an adapter field, never a flag for one app.
5. Whether the module and contract pages are barq's. Recommended:
   `SymbolPage` and `CatalogView` own the layout (facts, sections,
   members, tabs, search, scopes) and the apps own every section's content.
   The alternative leaves the two largest views (1,199 and 659 lines) per
   app, with their own layout CSS.
6. Command spellings. kadena-rs accepts `:h`, `:cls`, `:fmt` and
   `:format` beside `:help`, `:clear` and `:format`; moonproof accepts
   `help` beside `:help`. Recommended: one name each, as everywhere else,
   with `:help` listing them.
7. Where the run log persists. kadena-rs keeps transactions in
   `localStorage` (200 kept), moonproof keeps none. Recommended: IndexedDB
   under the project's namespace, so a log follows its project and a large
   result does not hit the storage quota.
8. When the wallet UI moves. Recommended: after the ArcProvider host work
   now in progress lands, so the shadow island is designed once.
9. Order across the two apps. Recommended: kadena-rs first in every phase
   (it is the larger and already the closer to arc), moonproof after,
   scheduled around its live session.
10. Status bar height, left open by UX-FINDINGS 4. Recommended: keep 24px
    for the pointer target, as now.

## Phase 3, as built

Besides items 5, 6, 7 and 11 above:

- Mod+K from inside Monaco. Monaco's keybinding service keeps a key it has a
  binding for, and Mod+K starts its chords. `CommandMenu` now records the keys
  it answers (`commandKeys()`: its own and, with `bindKeys`, every bound
  action's), and `loadMonaco` adds a rule with no command for each first
  chord holding Control or Command. Monaco's resolver takes the latest rule,
  runs nothing and lets the event reach the page, so one binding works
  everywhere, as vscode.dev's single keybinding service does.
- Found by the moonproof migration and fixed here: the title bar measured an
  end by its group's `scrollWidth`, which is the column's own width and misses
  what overflows to the start, so its need only grew; it now sums the parts.
  `workspaceProblems` gives each problem its path in the workspace, so the
  Problems panel shows `contracts` rather than the root URI as a folder.
  `LanguageDefinition` gained `macros`, `declarations`, `calls` (`suffix` or a
  Lisp's `prefix`), `member`, `typeNames` and doc comments, drawn by both
  editors, so Compact needs no grammar of its own. `editorCommands` formats on
  Shift+Alt+F as VS Code does and leaves Mod+S to the app (kadena-rs saves
  the project on it); `shortcut` reads a letter held with Alt from its key's
  `code`, which macOS's Option otherwise turns into another character.
- A workbench built its panels' and views' content again whenever their
  lists changed (a new count on a tab), which dropped what the REPL held; it
  now builds each once.
- kadena-rs dropped `PactConsole.tsx`, `SearchView.tsx`,
  `TransactionsPanel.tsx`, the popover halves of its three switchers and 629
  lines of `shell.ts`; `:h`, `:cls` and `:fmt` are gone (`:format` stays) and
  so is `:help`'s topic list, since `:help <command>` explains each.

Left for later: moonproof's adoption (its agent), the preview Console (preview
phase 3), `CommandMenu` `registered` (above), byte and before-and-after values
in kadena-rs, which has none today, and Monaco's own F1 palette, which still
opens inside an editor.

## Phase 4, as built

Items 8, 9 and 10 above, with these changes from the sketches:

- `InvokeForm` takes `invoke(mode, args)`, the arguments by parameter name as
  `{ value }` (built from the schema) or `{ raw }` (written as code), so an
  engine reads a field written as code without guessing. `modes` is ordered
  (the first is the button's) and each carries `tone` and a `note` said beside
  the button ("Simulated cleanly"), which is how kadena-rs offers Send only
  after a clean simulation without a flag for it. `CallableParam` gained
  `type` and `inferred`, the language's own words for the type. `sources` fill
  a field from its menu, beside "Write as …" for `raw`. Integers, decimals and
  times are checked before the call; what the engine refuses comes back as
  `InvokeOutcome.errors` by path (`guard.keys.0`) and shows on that part.
  `onArgumentsChange` lets `extras` follow the arguments (a capability's
  parameter defaults to the argument of the same name), and `history` keeps
  each signature's last arguments.
- `CatalogView` loads with `load(scope)` and a node's children with
  `loadChildren`, rather than one `load` returning everything, so a module's
  members are read only when it opens. Search is the view's own, over labels,
  descriptions and `keywords`; past two letters it reads the children it
  needs, at most `searchLimit` (40), the bound kadena-rs had by hand. A
  `group` node (a namespace) folds on Enter instead of opening. `revision`
  reads it again after a deploy.
- `SymbolPage` takes `facts` as an Overview tab and every other tab as a
  `SymbolSection` in the app's order, either members or `content` (the code,
  a comparison), rather than members plus a separate `tabs` list. A section
  whose members have a `body` shows the chosen one beside the list (a call
  form, a table's rows). `pinned` keeps watched reads over every tab.
  Sections and members hold JSX, so an app builds them in a memo: built in a
  plain function they would be created wherever the tabs read them.
- `TreeView` `openOn="enter"` maps onto aria's `replace` selection, which
  already ran an action on Enter and on a double press; `onPreview` is the
  single press of the pointer, so the arrows select without opening. The
  explorer and the catalogue use it: a press opens a preview tab, Enter or a
  double press keeps it, as vscode.dev's explorer does. `FileExplorer`'s
  `onOpen` takes `OpenOptions`, so `onOpen={show}` hands both to the documents.
- `PipelineSteps` steps and targets carry an `outcome` word beside the status
  glyph, since a deploy's statuses (planned, refused, deferred) are more than
  CI's six. Targets open only when they disagree or one failed, the reader's
  own opening wins and survives a run, and `busyAfter` holds the spinner back.

From the preview's console (preview plan 3.5 and 3.6a), owned here because
`ValueInspector` is:

- `InspectedValue` gained `undefined`, `symbol`, `function`, `error`, `map`
  and `set` (keys are values), `node`, and `remote` (`preview` and `load`),
  read per row as it opens, a level each time. `LogValue` and `RemoteLogValue`
  are gone: a log line's arguments are `InspectedValue`s, and the preview
  console makes every object it holds a handle for `remote`, so opening goes
  as deep as the reader does instead of three levels and a hundred objects.
- `ValueInspector` `inline` is the one-line form (`{a: 1, b: {…}}`), and
  `inspectedSummary` the same as text, which the console's search and copy
  read; there is no second summary in the console. `rootRow={false}` starts
  the tree at the value's members, as DevTools opens a logged object under its
  line rather than repeating it as a root row.
- Long console lines wrap (`pre-wrap`, breaking anywhere) and the source link
  stays at the end of the line, where before the log scrolled sideways.
- The values and their text are `@barqjs/arc/inspected`, with no JSX: the
  console's host is bundled without the compiler in its browser test, and a
  value import of arc's index pulled every component into it. `shortenHash`
  moved to a JSX-free module for the same reason.

Not built: hovering a `node` to highlight it in the preview (the hook has no
`highlight` yet), a map key that is itself an object opening (the hook sends
map keys as their text), and moonproof's adoption (its agent). kadena-rs keeps
its Code tab's outline on `TreeView` and its table rows on `DataTable` as
section bodies.

## Phase 5, as built

Items 13 (projects and tests; the preview is `playground-preview-and-quality.md`'s)
and 14, with these changes from the sketches:

- `projectStore(namespace)` keeps each project's whole tree, binary files as
  bytes (`fs.tree()`), in IndexedDB through `indexedKeyValueStore`, with an
  index of summaries so the list reads no trees. `list()` is reactive; besides
  `load`, `save` and `remove` it has `rename` and `duplicate`, and `data(id)`
  is a key-value store of what else is kept with the project (kadena-rs's
  chain state), removed with it. `last()` is a `persisted` signal.
- `projectZip(name, tree)` and `readProjectZip(bytes)` are fflate's, binary
  files kept; `readProjectFiles(list)` reads a ZIP, a folder or loose files,
  text as text when it is UTF-8 with no NUL, and leaves `node_modules`,
  `.git` and `__MACOSX` out. `treeOfPaths` (arc-workbench) builds a tree from
  files listed by path, for a scaffold and an archive alike.
- The dialog is `ProjectsDialog` rather than `WorkspacePicker`: New (a
  template, named through `SlugField`, or an example, on one
  `TemplateGallery` with categories), Saved (open, rename, duplicate,
  download, delete; the project open now downloads or shares) and Import.
- `runTestFile` became `previewTests`, a `TestProvider` that runs a file in a
  fresh module worker of the preview origin on the preview's own build:
  `previewServer`'s `tests` (`isTestFile`) builds the test files beside the
  pages, and a test that does not compile is a problem of the tests
  (`status().tests`), not of the pages. A hidden frame of the origin starts
  the workers; `hostPreview` takes `owns`, so its host and the preview's
  serve one window. The runner (`PREVIEW_TESTS`, an origin file) is what a
  test imports as `vitest`, `@rstest/core`, `@jest/globals` or `bun:test`;
  each test is reported as it runs, located by where `test()` was called,
  its failure's stack traced through the server's source maps. `services`
  are calls only the tests make (kadena-rs signs with development keys
  there). `discoverTests` reads a file's tests before a run with the
  runner's ids; `workspaceTests` holds every provider's files (a language's
  own scripts beside TypeScript) for a Tests view on `TestResults`.
- `createPlayground(options)` returns the workspace, documents, projects,
  client, tests, preview, log and layout at once, and `App` draws them with
  the app's slots as props (views, panels, editors, title and status bar
  items, problems, tasks, file icons, editor actions and annotations), so
  slots can read the app's state, which is built after the playground it
  uses. Options carry the adapters: `language` (with its `monaco`),
  `examples`, `templates`, `repl`, `tests`, `preview` (origin, `present`,
  adapter, npm, tests-only services), `settings`, `onOpen`, `documentOf` and
  `onClose`. Networks and wallets stay the app's: arc's pickers already take
  them as data, and a playground-level adapter would only pass them on.
- Found on the way. TestResults asked its container query of the container
  above its body, so in a side bar it drew results beside the tree. An
  optional peer the project never installs sent the npm install to the
  registry; it now fails its import as Node's lookup does. A project with no
  `package.json` got a lock for the host packages its adapter imports. And
  `portTransport` moved to arc-code's CodeMirror-free entry. A signal's
  write lands at the next flush, so state read right after it is written
  (the project in front, the preview's runner) is held in a plain variable
  as well.

kadena-rs's `App.tsx` went from 3,969 lines to 641 of configuration, with
the Pact domain in `pact/domain.tsx`; `projects.ts`, `idb.ts`,
`chain-store.ts`, `ProjectDialog.tsx`, `test-bundler.ts` and `ts-tests.ts`
are gone, 2,467 lines net. Its tests import `@pact-toolbox/vitest`, an env
module of fixtures on the preview's runner, and `@pact-toolbox/node` is a
host package over the wasm runtime. Not built: moonproof's adoption (its
agent), `import.meta.env`, `vi.mock` and Jest's `jest` object, snapshots,
the `@barqjs/vite` client disposing the root on HMR (kadena-rs's `main.tsx`
keeps its teardown), and moving a browser's saved projects from kadena-rs's
old IndexedDB store, which stays where it was.

## Phase 5, after moonproof's adoption

moonproof moving its playground onto `createPlayground`, after kadena-rs,
found what the composition still left to each app:

- The language server was `worker: () => Worker`, so moonproof's
  `moonproof lsp`, a process on stdio in its WebAssembly machine, needed a
  worker in between. It is `transport`, any `TransportSource`, with
  arc-code's `streamTransport` framing stdio as the protocol's base layer
  does; `Transport.close` ends a worker or a process when the client goes.
- No build: each app wired its own command, keys, problems and busy flag.
  `build` is a task as an editor's Run Build Task is: Mod+Shift+B and the
  palette, its steps as the status bar's task, its problems in Problems
  until the next build or another project, a new build aborting the one
  running (`signal`), and `build()` and `building()` for the app's buttons.
- The preview started only for a page, so a project of contracts and
  tests could not run them, and moonproof called its tests a page. It
  starts for `isTestFile` files too; the pane opens only for a page
  (`hasPage`, the rule `previewServer` serves by), and a project without
  one shows "No page to preview" there, never the server's 404.
- `ProjectsDialog` keyed templates and examples in one space; they are
  `templates` and `examples`. Renaming the open project goes through
  `onRename`, so the title follows. A shared link's hash is cleared
  (`clearUrlState`) when another project opens. The lock is hidden as the
  preview plan's 3.3 says. `downloadFile` is the download; the store, the
  ZIP and it are `@barqjs/arc-playground/projects` without JSX, and
  `@barqjs/arc-playground/preload` is the `bun test` preload for an app.
- Found on the way: `ProjectsDialog` read `props.store` in its effect's
  callback, which evaluated the playground's spread props there and read
  the project untracked (a `STRICT_READ_UNTRACKED` warning); and a preview
  whose compiler did not load rejected under `void` and stayed `building`.
- Islands name their parts for `::part()` (`ISLAND_PARTS`: `dialog`,
  `footer`, `trigger`, `popover`, the wallet widgets' names), exported
  through `exportparts` from inside another shadow root.

Not done: under happy-dom a playground whose first example has an `entry`
never settles (Chrome does), so its suite opens examples without one.

## Phase 6, as built

Item 15 above, with these changes from the sketch:

- The shadow island is `mountIsland(container, props, view, options)` and
  `defineIsland(tag, view, options)` rather than a prop of `ArcProvider`: the
  island creates the shadow root, its own `ArcProvider`, and the portal target
  its dialogs, menus and toasts draw in. `styles` is the compiled stylesheet
  for a page without barq's (its `:root` rules land on `:host`); left out, the
  document's styles are mirrored. `theme` and `scheme` are read from the
  island's props, and the scheme follows the page's `<html>` (a `dark` or
  `light` class, `data-theme`, `color-scheme`) and the system's.
- `ProviderPicker` is a `ResponsiveOverlay` (a sheet on a phone) that runs the
  connection itself: `connect(id)` closes it once it resolves, and a rejection
  shows `failure(error, provider)` with Try again and, through `alternative`,
  another provider to use. `detail` with `onBack` is the pairing view. Accounts
  listed under a provider, which moonproof's in-app vault shows, are left to
  its adoption.
- `AccountCard` (name, status, address, balance shown short with the exact
  value on hover, a line under it, actions; `variant="strip"` across the top of
  a panel) and `AccountAvatar` (two colours from the address) are new: the
  account summary was drawn three times in kadena-rs (the picker's header, the
  wallet panel's head, the dApp account popover). The dApp account picker is
  `ContextPicker` with `AccountCard` as its header.
- `ApprovalReview` gained what a signing review needs: per group `facts`,
  `content`, `refusal` and a box to tick (`selected`), per item `media` and a
  box, a notice's `actions`, and `options` in the foot. `requestApproval`
  draws it in a dialog and, as `confirm()` does, answers an open request
  `false` when another arrives: stacked approval dialogs fought over focus,
  and a page re-asking to connect is common. kadena-rs's TypeScript reading of Pact code (the
  single-call detection, the "Transfer KDA" headline, the managed amount of
  `coin.TRANSFER`) is gone with `approval.tsx`'s old body: the review shows
  what Rust's `review` returns, the code, the message data and each
  capability as Pact prints it.
- Found on the way: a `FormDialog` holding a form whose submission the server
  refused as a whole kept Save disabled until a field changed. A form-level
  server error now answers the submission, not the values: the submit stays
  free and the next submission takes the error off (`FormDialog`,
  `FormSheet`, `FormPage`, `SettingsSection`, `Wizard`, `SubmitButton`).
  kadena-rs's send dialog also placed no `FormError`, which is why a transfer
  that failed on chain showed nothing.
- `FormattedNumber` takes a decimal's text and formats it exactly, for
  balances past a float's precision.

kadena-rs's wallet-ui keeps the registry and dev wallet adapters, the Kadena
failure words, its theme presets as data (the palettes they name are the only
ones bundled) and the brand icons. The production entry grew from 685 KB to
798 KB (164 to 192 KB gzipped): `ContextPicker`'s filter and the phone sheet,
less the palettes the old theme bundled by name. Not built: a QR code for a
WalletConnect pairing (the URI is shown to copy, as before), and moonproof's
adoption.
