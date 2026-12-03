# BARQ035: A non-boolean `&&` over JSX cannot be memoized and rebuilds on every update, and renders `0` when zero

**Level:** note · [all codes](README.md)

## Message

> This `&&` renders JSX behind a condition that may not be a boolean. Because JavaScript's `&&`
> returns its left operand when falsy (so `0 && <Item />` renders `"0"`), the compiler cannot
> lower it to a memoized branch — the JSX subtree is rebuilt whenever the condition changes, even
> when it stays truthy. Use `<Show when={...}>`, a boolean test (`x > 0 && ...`, `x !== undefined && ...`),
> or a ternary (`x ? <... /> : null`).

## Failing example

```tsx
import { createSignal } from "@barqjs/core";

const [items] = createSignal(["a", "b"]);

export const List = () => (
  <div>{items().length && <ul>{items().length} items</ul>}</div>
);
```

## Fixed example

Use a boolean comparison so the compiler can lower it to a memoized `branch`:

```tsx
import { createSignal } from "@barqjs/core";

const [items] = createSignal(["a", "b"]);

export const List = () => (
  <div>{items().length > 0 && <ul>{items().length} items</ul>}</div>
);
```

Or write a ternary or `<Show>`, both of which coerce to a boolean key and keep the subtree mounted across truthy updates:

```tsx
import { Show, createSignal } from "@barqjs/core";

const [items] = createSignal(["a", "b"]);

export const List = () => (
  <div>
    <Show when={items().length}>
      <ul>{items().length} items</ul>
    </Show>
  </div>
);
```

## Why this rule exists

Ternaries (`cond ? <A /> : <B />`) and boolean-valued `&&` expressions (`items().length > 0 && <List />`, `!loading() && <View />`) always choose between fixed branches, so the compiler lowers them directly to `branch` with a memoized integer key. When `items()` grows from 1 item to 2 items, the key stays `1 === 1` and the `<ul>` is updated in place instead of being destroyed and recreated.

When the left-hand side of `&&` is not statically boolean-valued (such as a count, string, or prop), JavaScript returns that left-hand value directly when it is falsy — `0 && <Badge />` produces `0`, which renders the text `"0"`. Coercing the left side to a boolean would change that behaviour, so the compiler leaves the expression as an un-memoized `insert` hole that tears down and rebuilds the JSX subtree on every update.

## Silencing one line

```tsx
// barq-ignore-next-line BARQ035 (rendering 0 when empty is intentional)
<div>{count() && <span>{count()}</span>}</div>
```

The reason in parentheses is required and has to be at least 10 characters. To change the level for the whole project, see [severity configuration](README.md#configuring-severity).
