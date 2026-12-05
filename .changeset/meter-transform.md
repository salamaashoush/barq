---
"@barqjs/arc": patch
---

`Meter`'s fill is full width and moved by `translateX`, as ui's `Progress` is, mirrored right to left, and eases on `transform` alone. A new reading was an `inline-size` change, a layout of the track on every update.
