# @barqjs/arc-playground

The runtime of a browser playground for `@barqjs/arc`: a workspace's files run as an app on an origin of their own, built one file at a time with esbuild-wasm, behind a browser's bar.

## Installation

```bash
bun add @barqjs/arc-playground
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/arc-workbench @barqjs/aria @barqjs/core @barqjs/css @barqjs/lucide @barqjs/ui @barqjs/web
```

## Quick Start

```tsx
import { PREVIEW_COMPILER, PreviewFrame, previewServer } from "@barqjs/arc-playground";
import { virtualFs } from "@barqjs/arc-workbench";

const origin = "http://127.0.0.1:4701";

const fs = virtualFs({
  "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
  src: { "main.tsx": 'document.getElementById("root")!.textContent = "Hello";' },
});
const server = previewServer({
  fs,
  wasmURL: origin + PREVIEW_COMPILER,
  imports: { react: "https://esm.sh/react@19.2.0" },
});

<PreviewFrame server={server} origin={origin} />;
```

## The preview origin

The app runs on a second origin, so it has real URLs (routing with `history.pushState`, `new Worker(new URL("./w.ts", import.meta.url))`, `.wasm`, images, opening in a tab of its own) and cannot reach the playground's page, storage or wallet. That origin serves its own few files (its service worker, a page script, a boot page, and the esbuild binary the playground loads from it) and nothing else; its service worker asks the playground for every other request.

In development, start it beside your dev server:

```ts
import { servePreviewOrigin } from "@barqjs/arc-playground/origin";

const origin = await servePreviewOrigin(); // http://127.0.0.1:<free port>
```

Deployed, write `previewOriginFiles()` to the root of a subdomain that answers `preview.html` for every path that is not a file.

## What is served

- `index.html` is the project's own, with the preview's page script and the import map put first. A page address with no file answers `index.html`.
- Each code file (`.ts`, `.tsx`, `.js`, `.jsx`) is compiled on its own with an inline source map; its imports point at the URLs they are served from, bare ones through `imports`.
- A module import of any other file gives its URL; `?raw` gives its text and `?url` its URL. `.css` adds a `<style>`, `.module.css` its scoped classes, `.json` its value.
- Anything else, binary files included, is served as it is with its type.

A change rebuilds once typing pauses (`idleMs`, 300 by default). A build in which a file does not compile is not served: the page keeps the last one that did, and `server.status().problems` says why.

## License

MIT
