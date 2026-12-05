---
"@barqjs/primitives": patch
---

`raf(callback, rate)` sleeps on a timer between calls and asks for a frame only when the budget is nearly spent, so a 20 fps loop wakes about 20 times a second rather than at every vsync. The long-run rate is unchanged, and `stop` cancels a loop that is sleeping.
