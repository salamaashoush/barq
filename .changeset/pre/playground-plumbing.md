---
"@barqjs/arc-code": minor
"@barqjs/arc-monaco": minor
"@barqjs/arc-workbench": minor
"@barqjs/arc": minor
"@barqjs/primitives": minor
"@barqjs/vite": minor
---

`@barqjs/arc-code` has a CodeMirror-free `./language` entry holding what both language clients and the workbench share: `LanguageDefinition` (now with `label`, `extensions` and `filenames`), `ClientStatus`, `ProgressTask`, `PublishedDiagnostics`, `ServerMessage`, `Transport`, `TransportSource`, `SERVER_STOPPED`, and `languageOfPath` and `languageLabel` with `registerLanguageFiles`. arc-monaco no longer defines its own copies of these types. `./worker` adds `serveWasmLanguageServer`, a WebAssembly language server's whole worker.

`@barqjs/arc-monaco` adds `defineMonacoLanguage`, which takes the same `LanguageDefinition` as `defineLanguage`, registers TOML when Monaco loads, adds `editorCommands` for the palette, and `MonacoEditor` takes a `reveal` and infers its language from `uri` when `language` is left out. It now peers on `@barqjs/arc-code`.

`@barqjs/arc-workbench` adds `syncDocuments` and `workspaceProblems` over a `DocumentSync` both clients satisfy, `StatusBar`'s `server`, `serverName` and `onServerClick`, `openDocuments` `open(id, { at, focus, preview })` with `keep`, `preview` and `revealed`, and `OpenDocument.reveal`. The `Workbench` title bar narrows its palette trigger and then puts its end and start items behind a More button instead of drawing them over each other, and a workbench with `storageKey` keeps the record `@barqjs/vite`'s boot draws from. `@barqjs/arc-code` is now a required peer.

`@barqjs/arc` adds `defineSettings` and `SettingsView`, `TabItem.preview` with `ResponsiveTabs` `onKeep`, and keeps a kept tab's panel when its name or marks change.

`@barqjs/primitives` adds the `./worker` entry: `workerSession`, `serveSession` and `SessionStopped`.

`@barqjs/vite` adds `boot`, a client-rendered workbench's first frame with the colour scheme and a skeleton of its parts, and `linked`, which serves a linked barq checkout and loads each shared package once.
