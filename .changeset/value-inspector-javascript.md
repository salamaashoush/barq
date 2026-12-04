---
"@barqjs/arc": minor
"@barqjs/arc-workbench": minor
"@barqjs/arc-playground": minor
---

`@barqjs/arc`'s `InspectedValue` gains JavaScript's kinds (`undefined`, `symbol`, `function`, `error`, `map` and `set` with values as keys, `node`) and `remote`, a value read as its row opens, a level at a time. `ValueInspector` takes `inline` for the one-line form a console writes and `rootRow={false}` to start at what the value holds; `inspectedSummary` is that form as text. The values and their text alone are `@barqjs/arc/inspected`, and `shortenHash` now lives beside them.

`@barqjs/arc-workbench`'s `LogEntry.args` and `LogTableRow.cells` are `InspectedValue`s: `LogValue` and `RemoteLogValue` are gone. An opened value starts at what it holds, and long lines wrap with their source link in view.

`@barqjs/arc-playground`'s preview console hands each object over as `remote`, so opening goes as deep as the reader does instead of three levels.
