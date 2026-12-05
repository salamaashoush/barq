---
"@barqjs/primitives": patch
---

`shortcut` leaves bare keys to an element with an EditContext, such as Monaco's input in Chrome, as it does to a text field. A sequence like `g c` no longer swallows every `g` typed into the editor.
