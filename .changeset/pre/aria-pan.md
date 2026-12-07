---
"@barqjs/aria": minor
---

`@barqjs/aria` adds `pan`, a drag recognised past a slop (3px for a mouse, 6 for a pen, 10 for touch) along an axis, that captures the pointer from recognition, cancels a `press` or `longPress` underneath, swallows the click after it and reports a release velocity in px/s fitted over the last 100ms. It starts in the capture phase, so a drag may begin on a button, and it never takes a pointer a `move` has. `PressEvent` carries the `pointerId` of a pointer press, and `longPress`'s `pointercancel` carries it too.
