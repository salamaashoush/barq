---
"@barqjs/ui": minor
---

A pressed Button moves down by `--press-nudge`, 1px unless a theme, a region or the button sets it, so a key that draws its own press sets `--press-nudge: 0` rather than overriding `translate` under `:active`.
