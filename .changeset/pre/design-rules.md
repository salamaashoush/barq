---
"@barqjs/compiler": minor
---

Four design rules an application turns on in `checks` (or `barq check`'s `levels`): BARQ036 for a `style` attribute holding only fixed values, BARQ037 for a font size written as a length, BARQ038 for a colour written as a literal, and BARQ039 for a `<button>`, `<input>`, `<select>` or `<textarea>` drawn by hand. They are off until named, since a design system's own packages are made of what they report, and `defaultCategory` and `strictCss` do not reach them. `diagnosticCodes()` lists them at level `off`.
