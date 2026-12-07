---
"@barqjs/router": patch
---

A server-rendered page hydrates its `<head>` in place in development. `<HeadContent />` took the server's `#barq-css` by id rather than claiming it, and left out the `#barq-css-atoms` element `@barqjs/css` empties in dev, so the next tag met a `<style>` and every page was rendered again in the browser.
