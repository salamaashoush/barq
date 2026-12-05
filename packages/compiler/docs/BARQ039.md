# BARQ039: A `<button>`, `<input>`, `<select>` or `<textarea>` is drawn by hand where the design system has a control

**Level:** off until a project names it in `checks` · [all codes](README.md)

## Message

> `<button>` is drawn by hand here, so it misses what the design system's control carries:
> the focus ring, the hover, pressed and disabled states, a height on the control grid and
> a touch target. Use `Button`, or `IconButton` for one that is only an icon, from
> `@barqjs/arc` or `@barqjs/ui`.

## Failing example

```tsx
export const Save = (props: { onSave: () => void }) => (
  <button type="button" onClick={props.onSave}>
    Save
  </button>
);
```

## Fixed example

```tsx
import { Button } from "@barqjs/arc";

export const Save = (props: { onSave: () => void }) => (
  <Button onPress={props.onSave}>Save</Button>
);
```

## Why this rule exists

A control is more than its element: a visible focus ring, hover, pressed, disabled and
busy states, a height that lines up with every other control on the screen, a pointer
target that grows under a finger, and the keyboard and screen reader behaviour the
element alone does not give. A hand-made `<button>` gets whichever of those its author
remembered, and a screen of them has as many control heights as it has authors.

Reported: an element written as `<button>`, `<select>`, `<textarea>` or `<input>`. An
`<input type="hidden">` is not a control and is not reported. The message names the
component to use: `Checkbox` or `Switch` for a checkbox, `RadioGroup` for a radio,
`Slider` for a range, `Input` for the rest.

## Turning it on

This rule is for an application's own screens, so it is off until a project names it. A
design system's own packages write the literals and the elements its tokens and controls
are made of. Name it in `barq check`'s settings in `package.json`:

```json
{ "barq": { "check": { "levels": { "BARQ039": "warning" } } } }
```

or in the Vite plugin, so the dev overlay and the build report it too:

```ts
barq({ compiler: { checks: { BARQ039: "error" } } });
```

`defaultCategory` and `strictCss` do not turn it on. See
[the index](README.md#changing-a-level-for-the-whole-project).

## Silencing one line

```tsx
export const Well = (props: { pick: () => void }) => (
  <div>
    {/* barq-ignore-next-line BARQ039 (the colour well is the whole control) */}
    <button type="button" class="well" onClick={props.pick} />
  </div>
);
```

The reason in parentheses is required and has to be at least 10 characters.
