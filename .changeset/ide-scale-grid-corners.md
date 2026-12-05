---
"@barqjs/arc": minor
---

The `ide` scale is an editor's whole chrome rather than its text alone: it holds the grid at 4px whatever the density, gives `--radius` 4px unless the theme names one, and sets every control corner to `--radius` and every overlay's to twice it, so an IDE screen draws two corners. arc's `radius` steps read ui's corner tokens. `control.bare` inherits its font by longhands, so a size composed after it (`type.meta`) applies, and `control.inheritFont` is that treatment alone. A compact `DataTable` draws 24px rows, and a panel's filter field is 24px.
