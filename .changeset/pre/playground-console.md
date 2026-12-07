---
"@barqjs/arc-playground": minor
"@barqjs/arc-workbench": minor
"@barqjs/arc": minor
---

`@barqjs/arc-playground` sends the preview's console to the playground: `previewConsole` holds every page's and worker's console calls, uncaught errors and requests, with stacks traced to the workspace; `PreviewConsoleView` shows it; `PreviewFrame` takes `console`, `overlay` and `onOpenLocation` and draws `PreviewOverlay` over the page; `hostPreview` takes `onSession` and `onNetwork`. `PreviewMessages.problems` is now `errors` and `warnings`.

`@barqjs/arc-workbench`'s `LogEntry` gains `args`, `location`, `stack`, `group`, `repeat`, `context`, `kind` and `table`, and `ConsoleLogView` gains contexts, `-word` and `/regex/` filters, timestamps and preserve log toggles, `onClear` with Ctrl+L, `onOpenLocation` and a prompt (`onEvaluate`). `StackTrace` takes `onOpenFrame`.

`@barqjs/arc`'s messages gain the console's words.
