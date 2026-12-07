---
"@barqjs/ui": minor
"@barqjs/arc": minor
---

Breaking: `base`, `accent` and `chart` take a theme object, not a name, in `installTheme`, `themeCss`, `themeValues`, `installArcTheme`, `arcThemeCss`, `arcThemeValues`, `ArcProvider`'s `theme` and `ThemePreview`, so a page bundles only the palettes it names. Import the theme by its own export (`{ base: neutralTheme, accent: blueTheme }`); a name held as data, such as a stored setting, becomes an object through `findTheme("neutral")`, which returns `undefined` for a name it does not know where the string form threw.
