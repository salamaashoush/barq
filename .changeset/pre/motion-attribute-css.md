---
"@barqjs/ui": minor
"@barqjs/arc": patch
"@barqjs/arc-chat": patch
---

What stops under `prefers-reduced-motion: reduce` also stops under `data-motion="reduced"` on the root element, so a page with no system setting to read (a kiosk) can turn motion off. ui adds the condition `on.reducedMotionRoot` beside `on.reducedMotion`; a style of an app's own that stops motion writes both.
