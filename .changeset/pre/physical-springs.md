---
"@barqjs/primitives": minor
---

`@barqjs/primitives`' `spring` takes physical units: `stiffness` (default 170) in s^-2, `damping` (default 26) in s^-1 and a `mass` (default 1), solved in closed form, the units motion, react-spring and SwiftUI use. A per-frame pair such as `{ stiffness: 0.15, damping: 0.8 }` no longer means what it did; `{ stiffness: 600, damping: 13 }` is close to the old default feel. `createSpring` drives a spring by hand (`jump` under a finger, `to` with a release velocity in units per second, `velocity`, `moving`), and `springEasing` writes the same spring as a CSS `linear()` easing and its duration, seeded by a release velocity when given one.
