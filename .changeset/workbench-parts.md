---
"@barqjs/arc-workbench": minor
"@barqjs/arc": minor
"@barqjs/arc-code": patch
"@barqjs/ui": patch
---

`@barqjs/arc-workbench`'s `Workbench` takes its parts as data: `views` (an activity bar and a side bar), `panels` (tabs under the editor with maximise and close), an `aside` beside the editor, the standard title bar (`brand`, `project`, `palette`, `barStart`, `barEnd`), a `WorkbenchHandle`, the View commands with F6 between parts, and `storageKey` for the layout. `ActivityBar` is exported on its own. `DocumentArea` and `openDocuments` hold open documents as editor tabs, each shown by the `DocumentEditor` that matches its id, following moves and removals in the workspace. `PaneHeader` and `PaneSection` draw no surface of their own, and `StatusBar` sits on the sunken chrome colour.

`@barqjs/arc` adds `scale: "ide"` to the theme (13px interface text on an 18px line, `data-scale` for a region), `ResponsiveTabs` `variant="editor"`, and `keysText`.

`@barqjs/arc-code`'s `EditorTabs` draws its editor look through `ResponsiveTabs`' `editor` variant.

`@barqjs/ui`'s resize handle sits over the panel after it, so its whole grab area takes the pointer.
