# BARQ038: A style sets a colour as a literal instead of a colour token

**Level:** off until a project names it in `checks` · [all codes](README.md)

## Message

> `color: #6b7280` names a colour outright, so dark mode, high contrast and the theme
> cannot change it. Use a colour token, such as `var(--foreground)`,
> `var(--muted-foreground)`, `var(--border)` or a tone's `var(--danger-foreground)`, or
> `fg` and `bg` from `@barqjs/arc/style`. A colour of the application's own belongs in its
> theme's tokens.

## Failing example

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

export const hint = app({ color: "#6b7280" });
```

## Fixed example

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

export const hint = app({ color: "var(--muted-foreground)" });
```

## Why this rule exists

A theme is a set of colour tokens with a light and a dark value each, and a high-contrast
set that pulls the quiet ones toward the text. A colour written as a literal is in none
of them: it is the same grey on a dark page, it does not darken for contrast, and a
second app on the same design system cannot rebrand it.

Reported: a colour property (`color`, `background`, every border and outline colour,
`fill`, `stroke`, the shadows and the rest) in a `@barqjs/css` style call whose value holds
a hex colour, a colour function (`rgb()`, `hsl()`, `oklch()` and the others) or a named
colour, outside a `var()`. `transparent`, `currentColor` and `color-mix()` over tokens are
not reported, nor is a custom property, which is where a token is defined.

## Turning it on

This rule is for an application's own screens, so it is off until a project names it. A
design system's own packages write the literals and the elements its tokens and controls
are made of. Name it in `barq check`'s settings in `package.json`:

```json
{ "barq": { "check": { "levels": { "BARQ038": "warning" } } } }
```

or in the Vite plugin, so the dev overlay and the build report it too:

```ts
barq({ compiler: { checks: { BARQ038: "error" } } });
```

`defaultCategory` and `strictCss` do not turn it on. See
[the index](README.md#changing-a-level-for-the-whole-project).

## Silencing one line

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

export const logo = app({
  // barq-ignore-next-line BARQ038 (the brand mark keeps its registered colour)
  fill: "#ff5a1f",
});
```

The reason in parentheses is required and has to be at least 10 characters.
