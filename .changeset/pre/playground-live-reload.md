---
"@barqjs/arc-playground": minor
---

`@barqjs/arc-playground`'s preview takes each build in place, as Vite's dev server does. Every module gets `import.meta.hot` with Vite's API (`accept`, `dispose`, `prune`, `data`, `invalidate`, `on` and `off`); a stylesheet swaps without a reload; and with `previewServer`'s new `refreshURL` (the preview origin's `PREVIEW_REFRESH`) a React project's components refresh with their state kept, React's refresh runtime installed from the registry. A change nothing accepts reloads the page with its console kept. `previewServer` gains `onUpdate`, `PreviewSession` gains `reloaded`, and `PreviewFrame` no longer reloads on every build.
