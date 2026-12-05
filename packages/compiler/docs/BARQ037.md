# BARQ037: A style sets a font size as a length instead of a type token

**Level:** off until a project names it in `checks` · [all codes](README.md)

## Message

> `font-size: 12px` is a fixed length, so this text keeps its size whatever the type scale
> says: an editor's 13px scale and a reader's larger text pass it by. Use a type token,
> `var(--text-xs)` or `var(--text-sm)`, or a `type` treatment from `@barqjs/arc/style`
> such as `type.meta`. A relative size (`1em`, `90%`) follows the text around it.

## Failing example

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

export const caption = app({ fontSize: "12px", color: "var(--muted-foreground)" });
```

## Fixed example

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

export const caption = app({ fontSize: "var(--text-xs)", color: "var(--muted-foreground)" });
```

## Why this rule exists

A type scale is a short list of sizes that every screen shares. arc's is `--text-xs` and
`--text-sm` and the steps above them, and its IDE scale sets `--text-sm` to 13px for an
editor's chrome. A size written as a length is outside that list: it stays 12px when the
scale moves, it is one more size on a screen that should show four, and it is how a
`0.8rem` beside a `0.75rem` reaches the page as 12.8px beside 12px.

Reported: a `fontSize` (or the size inside a `font` shorthand) in a `@barqjs/css` style
call, `atoms`, `create` or a `layer` binding, written as `px`, `rem`, `pt` or another
absolute unit, or as a number, which becomes `px`. A value through `var()`, a keyword
(`inherit`, `smaller`) and a relative size (`1em`, `90%`) are not. A `css` block's text is
not read.

## Turning it on

This rule is for an application's own screens, so it is off until a project names it. A
design system's own packages write the literals and the elements its tokens and controls
are made of. Name it in `barq check`'s settings in `package.json`:

```json
{ "barq": { "check": { "levels": { "BARQ037": "warning" } } } }
```

or in the Vite plugin, so the dev overlay and the build report it too:

```ts
barq({ compiler: { checks: { BARQ037: "error" } } });
```

`defaultCategory` and `strictCss` do not turn it on. See
[the index](README.md#changing-a-level-for-the-whole-project).

## Silencing one line

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

export const glyph = app({
  // barq-ignore-next-line BARQ037 (the icon font is drawn at its design size)
  fontSize: "20px",
});
```

The reason in parentheses is required and has to be at least 10 characters.
