---
"@barqjs/web": patch
---

A custom property in a JSX `style` object accepts `undefined`, which the runtime already treats as unset, so `style={{ "--glyph": props.tint }}` type-checks with an optional prop. `stroke-dasharray` and `strokeDasharray` accept a number, as `stroke-dashoffset` already did.
