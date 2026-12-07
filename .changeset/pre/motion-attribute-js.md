---
"@barqjs/primitives": minor
"@barqjs/aria": patch
"@barqjs/arc": patch
---

`prefersReducedMotion()` reads the root's `data-motion="reduced"` as well as the system setting, and follows it, so `tween`, `spring`, `CountUp`, `Tour` and the sheet's scroll stop with the same switch the CSS does.
