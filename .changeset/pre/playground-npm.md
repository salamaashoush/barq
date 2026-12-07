---
"@barqjs/arc-playground": minor
---

`previewServer` installs a workspace's npm dependencies with its `npm` option: bare imports resolve against `package.json` and `.playground/lock.json` to the versions npm would pick, tarballs come from a configurable registry and are kept in IndexedDB, and the app's imports are prebundled with esbuild into one module each over one copy of every package. `LOCK_FILE`, `indexedDbPackageCache` and `memoryPackageCache` are exported.
