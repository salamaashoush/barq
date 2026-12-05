---
"@barqjs/aria": minor
"@barqjs/ui": minor
---

`@barqjs/ui`'s `Drawer`, `Toast` and `Toaster` settle back after a drag that fell short on a spring written with `springEasing` and seeded by the release velocity, instead of a fixed 300ms ease-out, 500ms curve or 400ms `ease`, so a flick that was not enough slows into place rather than restarting from rest. Under reduced motion each keeps its own rule. `@barqjs/aria`'s `toastSwipe` reports that release through `onSettle(velocity, distance)`.
