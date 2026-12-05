---
"@barqjs/arc": minor
---

Breaking: `@barqjs/arc` no longer re-exports `installArcTheme`, `installArcDensity`, `arcThemeCss`, `arcThemeValues`, `arcDensityCss` and `ArcThemeSelection`; import them from `@barqjs/arc/theme`. The re-export kept ui's scale and the theme module in every bundle that imported one component from the barrel. The tokens (`Tone`, `TONES`, `Density`, `SCALE`, `arc`, `tone` and the palettes) stay on the barrel.
