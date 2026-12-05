---
"@barqjs/arc-workbench": minor
---

`ResultTree` is the one list of results: status glyphs, messages with code drawn as code, a checker's code, places as "Ln 3, Col 7", group-by with group rows that can carry a meter and a count, a filter and a status menu that `resultTreeControls()` can draw in a panel's title bar, hover and context-menu actions, a detail pane beside the tree with a split that moves and is kept, and the explorer's keyboard (a press previews, Enter opens). `ProblemsPanel`, `CheckResults` and `TestResults` are now configurations of it: their props stay, their filter chips become a status menu, a check's counterexample moves to the detail of the chosen check, and `onSelect` gains a third argument saying whether focus stays. `TestResults` takes `coverage` and draws a Coverage section under the tests. `FindingDetail` draws one finding's rule, message, flow from source to sink, fix, facts and actions, and `sarifLog` writes result rows as SARIF 2.1.0.

Removed: `problemsPanelStyles`, `checkResultsStyles` and `testResultsStyles` (style the parts through `ResultTree`'s slots), `CheckVerdictLook` (now `ResultStatusLook`) and `ProblemRelated` (now `ResultRelated`).
