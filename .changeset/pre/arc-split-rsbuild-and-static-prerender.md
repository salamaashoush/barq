---
"@barqjs/arc": minor
"@barqjs/arc-charts": minor
"@barqjs/arc-chat": minor
"@barqjs/arc-code": minor
"@barqjs/arc-editor": minor
"@barqjs/arc-monaco": minor
"@barqjs/arc-terminal": minor
"@barqjs/arc-workbench": minor
"@barqjs/aria": patch
"@barqjs/compiler": minor
"@barqjs/core": patch
"@barqjs/css": patch
"@barqjs/router": patch
"@barqjs/rsbuild": minor
"@barqjs/start": patch
"@barqjs/ui": patch
"@barqjs/vite": patch
"@barqjs/web": patch
---

Split specialized Arc suites into opt-in packages, add `@barqjs/rsbuild`, polish overlay scroll performance and UI/Arc primitives, and enable subpath static prerendering.

- Split `@barqjs/arc`'s heavy domain suites into 7 dedicated packages (`@barqjs/arc-charts`, `@barqjs/arc-chat`, `@barqjs/arc-code`, `@barqjs/arc-editor`, `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, `@barqjs/arc-workbench`) with complete npm-ready READMEs.
- Added `@barqjs/rsbuild` for Rspack/Rsbuild apps alongside `@barqjs/vite` (including Vite 8 bundled dev and Vitest isolation fixes).
- Fixed `@barqjs/start` `prerender()` subpath `base` handling and link crawling so apps prerender cleanly under subpaths (e.g. GitHub Pages `/<repo>/`).
- Improved `@barqjs/aria` overlay positioning and scroll responsiveness, `@barqjs/ui` primitives/RTL/a11y, `@barqjs/arc` editor/chat/code/workbench polish, and `@barqjs/compiler` conditional JSX & CSS optimizations.
