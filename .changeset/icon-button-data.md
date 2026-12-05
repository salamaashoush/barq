---
"@barqjs/arc": patch
---

`IconButton` forwards the caller's `data-*` attributes to its button, and follows one bound to a signal. `<IconButton data-tone="strong">` type-checked and the attribute never reached the page.
