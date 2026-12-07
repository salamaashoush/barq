---
"@barqjs/arc-playground": patch
---

A TypeScript module's `./App.js` import resolves to `App.ts` or `App.tsx`, as `tsc` and Vite resolve it, so a project scaffolded for `"moduleResolution": "bundler"` builds in the preview. An Rsbuild project with no `index.html` gets Rsbuild's default page, its `#root` and its `src/index` entry, as `rsbuild dev` serves it.
