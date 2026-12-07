---
"@barqjs/web": patch
---

`@barqjs/web`'s property and style writers no longer survive tree shaking in a bundle that only imports `listen`, so `@barqjs/primitives` imported whole is about 5 KB smaller.
