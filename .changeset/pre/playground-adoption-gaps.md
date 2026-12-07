---
"@barqjs/arc-playground": minor
---

`@barqjs/arc-playground`'s `createPlayground` takes the language server as `language.transport` (any `TransportSource`, a stdio one included) in place of `language.worker`, and a `build` adapter: Mod+Shift+B and the palette run it, its steps show as the status bar's task, its problems join the Problems panel until the next build or another project, and `build()` and `building()` run and follow it from the app.

The preview origin starts for a project's TypeScript tests without a page; the pane opens only for a page, and a project with none shows an empty state there rather than a 404 (`hasPage` is the rule). `ProjectsDialog` takes `examples` apart from `templates`, so a template and an example may share an id, and `onRename`; renaming the open project renames it in the title bar, and opening another project takes a shared link out of the address. The preview's lock stays in `.playground/` with the project but the Explorer and Search leave it out. A preview whose compiler does not load fails with a problem rather than staying `building`.

`downloadFile` saves any blob as a file, and `downloadProject` uses it. `@barqjs/arc-playground/projects` holds the store, the ZIP and the download without JSX, and `@barqjs/arc-playground/preload` is a `bun test` preload for an app built on the playground.
