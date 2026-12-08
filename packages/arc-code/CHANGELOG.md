# @barqjs/arc-code

## 0.2.0-next.6

### Patch Changes

- @barqjs/arc@0.2.0-next.6
  - @barqjs/aria@0.2.0-next.6
  - @barqjs/core@0.2.0-next.6
  - @barqjs/css@0.2.0-next.6
  - @barqjs/lucide@0.2.0-next.6
  - @barqjs/ui@0.2.0-next.6
  - @barqjs/web@0.2.0-next.6

## 0.2.0-next.5

### Minor Changes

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

- 9f0db14: `@barqjs/arc-code`'s `streamTransport` connects a language server run as a process over its stdio, framed with `Content-Length` as the protocol's base layer is, so a server in a WebAssembly machine needs no worker in between. `Transport` takes an optional `close`, which `portTransport` answers by terminating a worker or closing a port, and `languageClient` calls it once the server has been told to exit.

### Patch Changes

- adb8883: `@barqjs/arc-playground` runs a workspace's TypeScript tests in a worker of the preview origin (`previewServer`'s `tests`, `isTestFile`, `previewTests`, `discoverTests`, `workspaceTests`), keeps projects in the browser (`projectStore`, `projectZip`, `readProjectZip`, `readProjectFiles`, `downloadProject`, `ProjectsDialog`), and composes a whole playground with `createPlayground`. `hostPreview` takes `owns`, so several hosts serve one window, and `services` for its own pages; `previewConsole` attaches a tests session under a `tests` context.

  Its npm install leaves an optional peer that neither the project nor the host provides uninstalled, so importing it fails as Node's would and a package's fallback takes over, and a project with no `package.json` gets no lock file for the host packages its adapter imports.

  `@barqjs/arc-code`'s `portTransport` is in its CodeMirror-free `./language` entry as well as the main one.

  `@barqjs/arc-workbench` adds `treeOfPaths`, a tree from files by their paths. Its `TestResults` stacks its result under the tree when its own width is narrow, as in a side bar, rather than when the page is.

- 8854bf6: `@barqjs/core`'s `children()` carries `isEmpty()`: whether the resolved parts draw nothing, which a conditional JSX prop compiled to a Block cannot say through `!== undefined`.

  `@barqjs/arc` adds `Given`, which draws a wrapper around a part only while it has content, resolved where it is drawn; `ContextPicker`, `DetailSheet`, `ResponsiveOverlay`, `FormDialog`, `FormSheet`, `Tearsheet` and `Coachmark` use it. `confirm()` text fields take `secret` for a password. `CommandMenu` opens on F1 as well as Mod+K. `Meter` fills the line it sits in.

  `@barqjs/arc-workbench`'s `ReplCommand.args` also receives a `ReplArgument`, the index of the argument typed and the ones before it. Enter runs a REPL command typed in full. A view's or panel's Show command moves focus into it.

  `@barqjs/arc-monaco` leaves F1 to the page's palette. `@barqjs/arc-code`'s gutter paints the surface colour, `--code-surface`, so scrolled code does not show through it.

  `@barqjs/ui` draws page-wide hosts in the first `<Hosts />` only, and `@barqjs/aria`'s `ariaHideOutside` keeps a target's shadow hosts visible, so a second provider in a shadow root no longer locks the page.

- e198d5f: `@barqjs/arc-workbench`'s `Workbench` takes its parts as data: `views` (an activity bar and a side bar), `panels` (tabs under the editor with maximise and close), an `aside` beside the editor, the standard title bar (`brand`, `project`, `palette`, `barStart`, `barEnd`), a `WorkbenchHandle`, the View commands with F6 between parts, and `storageKey` for the layout. `ActivityBar` is exported on its own. `DocumentArea` and `openDocuments` hold open documents as editor tabs, each shown by the `DocumentEditor` that matches its id, following moves and removals in the workspace. `PaneHeader` and `PaneSection` draw no surface of their own, and `StatusBar` sits on the sunken chrome colour.

  `@barqjs/arc` adds `scale: "ide"` to the theme (13px interface text on an 18px line, `data-scale` for a region), `ResponsiveTabs` `variant="editor"`, and `keysText`.

  `@barqjs/arc-code`'s `EditorTabs` draws its editor look through `ResponsiveTabs`' `editor` variant.

  `@barqjs/ui`'s resize handle sits over the panel after it, so its whole grab area takes the pointer.

- Updated dependencies [7b606f1]
- Updated dependencies [70f2bb2]
- Updated dependencies [c028ed9]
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
- Updated dependencies [d01eac6]
- Updated dependencies [8854bf6]
- Updated dependencies [45a9f2a]
- Updated dependencies [ca20266]
- Updated dependencies [06b3118]
- Updated dependencies [09a4957]
- Updated dependencies [db9a5e7]
- Updated dependencies [41b9864]
- Updated dependencies [95c41e6]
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
  - @barqjs/lucide@0.2.0-next.5
  - @barqjs/core@0.2.0-next.5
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
  - @barqjs/web@0.2.0-next.4
  - @barqjs/core@0.2.0-next.4
  - @barqjs/css@0.2.0-next.4
  - @barqjs/lucide@0.2.0-next.4
