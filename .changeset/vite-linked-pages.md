---
"@barqjs/vite": patch
---

The `linked` option's docs say to set `preserveSymlinks` in the app's `tsconfig.json`, without which TypeScript reads the plugin's Vite types from the checkout's own copy and rejects `plugins: [barq()]`. The `bundledDev` docs say a second HTML page has to be an entry of `build.rolldownOptions.input`, since bundled dev serves only the bundle's inputs.
