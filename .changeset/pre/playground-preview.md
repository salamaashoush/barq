---
"@barqjs/arc-playground": minor
"@barqjs/arc-workbench": minor
---

`@barqjs/arc-playground` is new: `previewServer` builds a workspace one file at a time with esbuild-wasm and answers a preview origin's requests from the last build that compiled; `PreviewFrame` shows the app on that origin behind a browser's bar; `hostPreview` connects pages framed or opened by the playground; `@barqjs/arc-playground/origin` serves or writes the origin's own files.

`@barqjs/arc-workbench`'s `virtualFs` holds binary files: `write` takes a `Uint8Array`, `readBytes` reads any file as bytes, `tree` keeps binary files and `toJSON` leaves them out.
