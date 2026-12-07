---
"@barqjs/arc-playground": minor
---

`previewServer` takes an `adapter`, the bridges a domain playground gives the app it previews: `routes` the preview origin answers from the playground, `services` a page or worker calls through the `PreviewBridge` at `Symbol.for(PREVIEW_BRIDGE_KEY)`, `providers` loaded before the page's own scripts, and `env` virtual modules served and hot-updated as workspace modules. A build now compiles only what the pages reach, so a test or a Node script in the workspace no longer fails it; a module nothing reaches answers 404 when asked for.
