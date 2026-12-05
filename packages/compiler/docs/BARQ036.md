# BARQ036: An element carries a fixed `style` attribute instead of a class

**Level:** off until a project names it in `checks` · [all codes](README.md)

## Message

> This `style` holds only fixed values, so it is a class written as an attribute: it sits
> outside the stylesheet's layers, a theme or a density cannot reach it, and each copy
> repeats it. Move the declarations into a style (`const panel = app({ … })` through
> `layer`, or a `css` block) and pass its class. A value that changes while the page runs
> can stay in `style`.

## Failing example

```tsx
export const Notice = (props: { text: string }) => (
  <p style={{ padding: "8px 12px", color: "var(--muted-foreground)" }}>{props.text}</p>
);
```

## Fixed example

```tsx
import { layer } from "@barqjs/css";

const app = layer("app");

const notice = app({
  paddingBlock: "calc(var(--spacing) * 2)",
  paddingInline: "calc(var(--spacing) * 3)",
  color: "var(--muted-foreground)",
});

export const Notice = (props: { text: string }) => <p class={notice}>{props.text}</p>;
```

## Why this rule exists

A `style` attribute is the one place a declaration escapes the stylesheet. It is not in a
layer, so it beats every rule a theme, a density or a component's own state writes; it is
repeated on every element that carries it; and it cannot answer a condition such as
`:hover`, a media query or `[data-density="compact"]`. A screen built from such
attributes drifts from the design system one value at a time, which is how one panel
ends up with nine text sizes.

Only a `style` whose every value is written in the source is reported: text, or an
object of named properties each holding a string or a number. A value read while the
page runs (`style={{ width: width() }}`, a spread, a variable) is what `style` is for and
is not reported. Neither is a component's own `style` prop: only an element's.

## Turning it on

This rule is for an application's own screens, so it is off until a project names it. A
design system's own packages write the literals and the elements its tokens and controls
are made of. Name it in `barq check`'s settings in `package.json`:

```json
{ "barq": { "check": { "levels": { "BARQ036": "warning" } } } }
```

or in the Vite plugin, so the dev overlay and the build report it too:

```ts
barq({ compiler: { checks: { BARQ036: "error" } } });
```

`defaultCategory` and `strictCss` do not turn it on. See
[the index](README.md#changing-a-level-for-the-whole-project).

## Silencing one line

```tsx
export const Swatch = () => (
  <div>
    {/* barq-ignore-next-line BARQ036 (a swatch shows this exact colour) */}
    <span style="background: var(--brand)" />
  </div>
);
```

The reason in parentheses is required and has to be at least 10 characters.
