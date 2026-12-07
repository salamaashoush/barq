---
"@barqjs/arc": minor
---

`@barqjs/arc`'s islands name their parts for a host page's `::part()`: `dialog` and `footer` on a `ResponsiveOverlay` such as `ProviderPicker`, `trigger` and `popover` on a `ContextPicker`, as the wallet widgets did before they moved onto arc (`ISLAND_PARTS`), and whatever else `IslandOptions.parts` maps by selector. An island inside another shadow root exports its names through `exportparts`.
