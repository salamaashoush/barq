---
"@barqjs/arc-workbench": minor
"@barqjs/arc": minor
"@barqjs/arc-monaco": minor
"@barqjs/arc-code": minor
"@barqjs/aria": minor
"@barqjs/ui": minor
"@barqjs/primitives": minor
---

`@barqjs/arc-workbench`'s `Repl` takes `commands` (with `:help` and `:clear` built in), `complete` with suggestions, their docs and the call's signature at the caret, `starters`, `context` and `closePairs`; `languageCompletion` makes `complete` from a language server. It adds `RunLog` with `runLogStore` (IndexedDB per project), `TraceView`, `WorkspaceSearch` with replace, `ansiStyle`, and `StatusBarItem` `tone`. `workspaceProblems` gives each problem its path in the workspace. A workbench no longer builds its panels and views again when the lists of them change, and its title bar measures each part of an end, so widening it after it narrowed gives its columns back.

`@barqjs/arc` adds `ContextPicker`, `quickPick` and `commandKeys`, and `ValueInspector` shows `bytes`, reads plain JSON through `inspectJson` and `inspectJsonText`, and marks a change against `compare`.

`@barqjs/arc-monaco` leaves the page's command keys to the page inside its editors, so Mod+K opens the palette from an editor; `editorCommands` formats on Shift+Alt+F and leaves Mod+S to the app. `@barqjs/arc-code`'s `LanguageDefinition` gains macros, doc comments, calls, members, declarations and type names, which both `defineLanguage` and `defineMonacoLanguage` draw.

`@barqjs/aria`'s `triggerTypeahead` takes a `suggest` that may answer later and opens on Ctrl+Space (`triggerPattern` builds the old pattern form), `caretRect` measures a field's caret, and a command group lays its items in `columns`. `@barqjs/ui`'s `CommandGroup` passes `columns`. `@barqjs/primitives` adds `indexedKeyValueStore` and `memoryKeyValueStore`, and a shortcut with Alt reads the key it was pressed on, so macOS's Option letters match.
