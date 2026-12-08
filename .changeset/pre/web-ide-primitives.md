---
"@barqjs/arc-monaco": minor
"@barqjs/arc-terminal": minor
"@barqjs/arc-playground": minor
---

Add unified Web IDE primitives across `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, and `@barqjs/arc-playground`:
- Zero-infrastructure opaque-origin `srcdoc` preview transport with in-iframe `blob:` importmap, encoded/relative chunk path rewriting, streaming SSE routes, in-place CSS/provider hot updates, per-frame isolated storage, and isolated `srcdoc` Vitest/Rstest execution with `test.extend` fixtures.
- JSONC `tsconfig.json` `paths` & `baseUrl`, `public/` static fallback, Next.js App Router harness + shims, Tailwind CSS v4 browser auto-injection, Node-builtin browser fallbacks, and automatic npm `.d.ts` + `@types/*` declaration extraction.
- Multi-LSP `createLanguageRegistry` with centralized cross-language go-to-definition and `didChangeWatchedFiles`, incremental VFS-backed `createTypeScriptService`, pure-TS Shiki TextMate highlighter bridge, Monaco marker forwarding to `ProblemsPanel`, `OutlineView`, `Mod+P` Quick Open, and `Mod+Shift+O` Go to symbol.
- Tier 2 `createWebSocketPtyBackend`, binary-safe atomic `unkernel` VFS sync with custom disk mounting and shared kernel handle, and `createSwitchableBackend` live execution tier switching (`virtual` / `unkernel` / `remote`).
