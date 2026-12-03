# @barqjs/core

Signals, stores, components and control flow, with no renderer. A component
runs once; afterwards only the nodes that read a changed signal are touched,
with no virtual DOM and no dependency arrays. Reactivity is Solid's engine,
`@solidjs/signals`, exported under its own names.

Nothing here touches a document. [`@barqjs/web`](https://github.com/salamaashoush/barq/tree/main/packages/web#readme) renders into
one, and [`@barqjs/universal`](https://github.com/salamaashoush/barq/tree/main/packages/universal#readme) builds a renderer for any
other host from its node operations.

## Install

```bash
bun add @barqjs/core @barqjs/web
bun add -d @barqjs/vite vite
```

`@barqjs/vite` is not optional in practice. Its compiler lowers JSX to the
runtime's own calls. Without it a `.tsx` file goes through whatever generic JSX
transform is configured and gets different semantics: props arrive as plain
values instead of Cells, and children are built eagerly instead of being
deferred.

```ts
// vite.config.ts
import barq from "@barqjs/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [barq()],
});
```

`tsconfig.json` needs `"jsx": "react-jsx"` and `"jsxImportSource": "@barqjs/web"`.

## A component

```tsx
import { createSignal } from "@barqjs/core";
import { render } from "@barqjs/web";

function Counter() {
  const [count, setCount] = createSignal(0);
  return (
    <button type="button" onClick={() => setCount((n) => n + 1)}>
      clicked {count} times
    </button>
  );
}

const dispose = render(() => <Counter />, document.getElementById("app")!);
```

`{count}` is a tracked read, not a snapshot. The compiler wraps it, so that text
node updates and nothing else does.

`render` returns a disposer. Calling it runs every `onCleanup` in the tree.

## Props

A component reads its props as values, and each read follows the signal behind it:

```tsx
function Card(props: { title: string; tone?: string }) {
  return <h2 class={props.tone ?? "warm"}>{props.title.toUpperCase()}</h2>;
}
```

Destructuring keeps them live, which is the part other fine-grained frameworks ask you
not to do. A name from the pattern is a read where it is used, a default applies whenever
the prop is `undefined`, and the rest carries the props the pattern did not name:

```tsx
function Card({ title, tone = "warm", ...rest }: CardProps) {
  return (
    <h2 class={tone} {...rest}>
      {title.toUpperCase()}
    </h2>
  );
}
```

`const { title, ...rest } = props` in the body works the same way, and so does a nested
pattern, `{ user: { name }, items: [first] }`. A default is made once per component, so
`items = []` is the same array at every read.

The compiler does this, in a `.jsx` or `.tsx` file, for a function with a capitalised name
that renders JSX, for a default export that does, and for a function written inline at a
route's `component` option. What a component receives is a record with one function per
prop, a Cell, and the compiler writes the call at each read. That is why passing a prop on
costs nothing, `<Title text={props.title} />` hands over the same function, and why
`{...props}` copies nothing it would have to evaluate.

Two places show the record:

- A function that is not a component, in a `.ts` file or with a lowercase name, is not
  rewritten. Handed `props`, it receives a view that reads each Cell on access, so
  `function useLabel(props: { title: string })` reads `props.title` as a value and follows
  it inside an effect or a memo.
- `cells(props)` is the record itself, typed `Incoming<P>`: each prop as the function to
  call, `props.title()`. Use it for a hook that forwards props or reads one many times. In
  a component it compiles to the record and costs nothing.

`omit(props, "title")` answers with the props without those names. Nothing is copied, so
every prop stays live, and what it answers with is read as values like `props` itself.

Props are read-only. Assigning to one is [BARQ030](https://github.com/salamaashoush/barq/blob/main/packages/compiler/docs/BARQ030.md), and a
pattern the compiler cannot keep live, such as a default inside a nested pattern, is
[BARQ031](https://github.com/salamaashoush/barq/blob/main/packages/compiler/docs/BARQ031.md).

## Signals, memos and effects

The reactive primitives come from `@solidjs/signals` and keep its names.

```tsx
import { createEffect, createMemo, createRoot, createSignal, flush, untrack } from "@barqjs/core";

const [count, setCount] = createSignal(0);

createRoot(() => {
  const doubled = createMemo(() => count() * 2);

  createEffect(
    () => doubled(), // compute: the tracked read
    (value) => console.log(value), // apply: the side effect
  );
});

setCount(1);
count(); // still 0
flush();
count(); // 1, and the effect has logged 2

setCount((n) => n + 1);
untrack(count); // read without subscribing
```

`createSignal(value)` returns a `[read, write]` pair. `createMemo(fn)` is
read-only: computed where it is declared, and again when something it read
changes.

**A write is applied at the next flush.** That is a microtask after the write,
or `flush()` to have it now. Until then a read returns the old value, so the
line after `setCount(1)` still sees `0`. The setter returns the value it wrote,
for code that needs it at once. `fireEvent` and `act` in `@barqjs/testing` flush
for you.

**An effect is two functions.** `createEffect(compute, apply)` tracks what
`compute` reads and hands its result to `apply`, which does the side effect and
may return a cleanup. A write belongs in `apply` or in an event handler. The
development build throws on one made while a memo, a `compute`, a component
body or a `createRoot` body is running.

A memo or an effect belongs to an owner: a component body, or a `createRoot` as
above. Created under none, a memo recomputes on every read and an effect is
never disposed.

## Control flow

```tsx
import { Errored, For, Loading, Match, Show, Switch } from "@barqjs/core";

<Show when={isOpen} fallback={<p>closed</p>}>
  <Panel />
</Show>

<For each={rows}>{(row) => <li>{row.name}</li>}</For>

<Switch>
  <Match when={state() === "a"}>…</Match>
  <Match when={state() === "b"}>…</Match>
</Switch>

<Loading fallback={<Spinner />}>
  <ProfileCard />
</Loading>

<Errored fallback={(error, reset) => <Retry error={error} onRetry={reset} />}>
  <Risky />
</Errored>
```

`Loading` is the boundary an unsettled async memo parks against. On the server
it is what streams a fallback and resumes when the value arrives.

### `keyed`, and why it changes the callback

`keyed` decides what a row IS, and with it the signature of `children`. The
key function is the one most people are looking for.

- Omitted or `true`: a row is the item itself, and `children` receives
  `(item, index: () => number)`.
- `(item) => key`: a row is its key, and `children` receives
  `(item: () => T, index: () => number)`.
- `false`: a row is its position, and `children` receives
  `(item: () => T, index: number)`.

Identity keying is the default: replace an item with a new object and it is a
different row, so the old DOM is thrown away. `item` arrives as a plain value,
because a changed item means a new row anyway.

A key function makes the row SURVIVE a change to its item, so the item arrives
as an accessor you call. That is what keeps a focused `<input>` alive across a
keystroke:

```tsx
<For each={rows} keyed={(row) => row.id}>
  {(row) => <input value={row().text} />}
</For>
```

## Two-way binding

```tsx
import { createSignal } from "@barqjs/core";

const [name, setName] = createSignal("Ada");
const agreed = createSignal(false);

<input type="text" bind:value={[name, setName]} />
<input type="checkbox" bind:value={agreed} />
<input type="number" bind:value={amount} />
<input type="radio" name="size" value="s" bind:group={size} />
<div contenteditable="true" bind:value={rich} />
<dialog bind:open={showing} />
<input type="file" bind:files={picked} />
<input type="text" bind:this={element} />
```

`bind:value` resolves its property and its reporting event at COMPILE time from
the tag and the `type`: a text input writes `value` and reports on `input`, a
checkbox writes `checked` and reports on `change`, a number input writes
`valueAsNumber`, a date input `valueAsDate`, a `contenteditable` host its
`textContent`. `bind:this` is a ref, and any other name binds the property of
that name.

Two things it does that `value={x}` cannot, and they are why it is compiler
syntax rather than a helper:

- **It compares against the ELEMENT before writing.** A setter that rejects or
  normalises a keystroke leaves the signal unchanged, so nothing re-runs. The
  binding re-asserts the signal at the flush the edit scheduled, which is before
  paint, so the field never keeps text no signal held.
- **It preserves the caret.** Assigning `value` moves the cursor to the end of
  the control, so a write arriving while you type would otherwise discard your
  selection. The range, its direction and the focus all survive.

The target is a signal: the `[read, write]` pair `createSignal` returns, passed
whole or put back together as `[name, setName]`. A memo or a bare accessor has
no setter, which is a type error and a `BIND_TARGET_NOT_WRITABLE` diagnostic.

`bind:` is a document binding, which `@barqjs/web` carries out. A file compiled
for a custom renderer reports it as
[BARQ027](https://github.com/salamaashoush/barq/blob/main/packages/compiler/docs/BARQ027.md).

## `createSignal(fn)`: writable state that re-seeds

```tsx
import { createSignal } from "@barqjs/core";

const [saved, setSaved] = createSignal("Ada");
const [draft, setDraft] = createSignal(() => saved());

<input type="text" bind:value={[draft, setDraft]} />;
```

Given a function, `createSignal` returns a writable DERIVED signal. A write
holds until `saved` next changes; that change recomputes over it and the write
is gone. It is the answer to the read-copy trap (a signal seeded from a prop
freezes at the first value it ever saw) and to controlled inputs, which need
both directions at once.

The function receives the value the signal held, so a re-seed can keep a choice:

```tsx
const [chosen, setChosen] = createSignal<string>((held) => {
  const list = options();
  return held !== undefined && list.includes(held) ? held : list[0]!;
});
```

`held` is `undefined` on the first run.

## Async

```tsx
import { Loading, createMemo, isPending, refresh } from "@barqjs/core";

function Profile() {
  const user = createMemo(async () => {
    const response = await fetch(`/api/users/${userId()}`);
    return response.json();
  });

  return (
    <Loading fallback={<p>loading…</p>}>
      <h1 class={{ stale: isPending(user) }}>{() => user().name}</h1>
      <button type="button" onClick={() => void refresh(user)}>
        reload
      </button>
    </Loading>
  );
}
```

An async value is a memo whose function returns a promise. Reading it before
the promise settles throws `NotReadyError`, which the enclosing `Loading`
catches to show its fallback. When `userId` changes the memo runs again: the
heading keeps the name it had, and `isPending(user)` is true until the new one
arrives. `refresh(user)` runs the memo again with nothing changed.

Read every dependency before the first `await`. A signal read after it is not
tracked.

`createDeferred` is the same memo with one difference: once it has answered, a
run caused by a changed input holds nothing back. Readers keep the previous
answer until the new one lands, and `isPending` is true meanwhile.

`from(source)` turns a callback subscription, an Observable or an async
iterable into something a memo returns: `createMemo(() => from(socket))`. A
subscription keeps its latest value and closes when the memo runs again. A
server render shows its first value, and the browser subscribes again once it
has claimed the page.

There is no separate resource primitive, and no `createResource`, `Await` or
`Suspense`.

## Stores

```tsx
import { createStore } from "@barqjs/core";

const [state, setState] = createStore({ user: { name: "Ada" }, todos: [] as Todo[] });

state.user.name; // read: subscribes to that leaf alone

setState((draft) => {
  draft.user.name = "Grace";
  draft.todos.push({ id: 1, done: false });
});

setState((draft) => {
  draft.todos[0]!.done = true;
});
```

`createStore` returns a `[state, setState]` pair. The state is deeply READ-ONLY:
assigning to it does nothing, and every write goes through the setter, which is
what keeps the subscription set exact. The setter hands its function a draft to
mutate, and the change is applied at the next flush, as a signal write is.

## flush, untrack and Portal

```tsx
import { Portal } from "@barqjs/web";
import { flush, untrack } from "@barqjs/core";

setFirst("Ada");
setLast("Lovelace");
flush(); // both applied together: an effect reading the two runs once

const current = untrack(count); // read without subscribing

<Portal mount="#modal-root">
  <Dialog />
</Portal>;
```

Writes are always batched. However many are made before a flush, an effect that
depends on them runs once.

Writes made together land together, so when one of them starts async work the
others wait for it. `onFlush(fn)` runs `fn` right after the pending flush, and
the writes it makes are an update of their own:
`onFlush(() => setOpen(false))` closes a menu whatever the `onSelect` it calls
goes on to load. Call it from an event handler or an effect, and `onSettled`
from a component body.

`Portal` places its children elsewhere in the document while keeping them in the
LEXICAL scope chain, so a portalled modal reads the providers it is written
inside rather than the ones at the mount point.

## Scopes and cleanup

```tsx
import { createRoot, onCleanup, onSettled } from "@barqjs/core";

function Clock() {
  onSettled(() => {
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  });

  onCleanup(() => console.log("the clock is gone"));

  return <time>…</time>;
}
```

A scope is the unit of ownership and the unit of death. Every effect, listener
and subscription created under one is released when it is disposed.
`createRoot(fn)` opens one by hand and passes `fn` its disposer; `render` opens
the root one.

`onSettled(fn)` runs `fn` once, at the flush after the component is built, and
the function `fn` returns is its cleanup. `onCleanup` registers a cleanup on the
scope that is running: a component body, a memo, an effect's `compute`. Inside
`onSettled`, return the cleanup instead.

## Context

```tsx
import { createContext, useContext } from "@barqjs/core";

const Theme = createContext<"light" | "dark">("light");

function App() {
  return (
    <Theme value="dark">
      <Page />
    </Theme>
  );
}

function Page() {
  const theme = useContext(Theme);
  return <div class={theme()}>…</div>;
}
```

The context is its own provider component, as in Solid 2.0; there is no
`Theme.Provider`. `useContext` returns an accessor, so a provider that changes
value updates the consumers that read it.

## Subpaths

- `@barqjs/core`: the public surface. Under the `development` export condition,
  which Vite's dev server and Vitest set, it resolves the engine's development
  build, which throws on model violations, and installs the console reporter for
  the [runtime diagnostics](https://github.com/salamaashoush/barq/tree/main/packages/core/docs/diagnostics). A finding prints as its code and
  message, then `in <App> › <Row> › li.title`, the component path down to the
  binding or primitive, then `at src/Row.tsx:15:15`, where that is written. The
  first report of a code ends with its page and the section of
  [the repair guide](https://github.com/salamaashoush/barq/blob/main/packages/core/skills/diagnostics/SKILL.md) for it.
- `@barqjs/core/hot`: component replacement for a development server, which
  `@barqjs/vite` wires up.
- `@barqjs/core/internal`: the runtime surface a renderer and `@barqjs/server`
  build on, and no application does.

All of them share one copy of the runtime. Importing two of them does not give
you two schedulers. `@barqjs/web`, `@barqjs/server` and `@barqjs/universal`
list this package as a peer dependency for the same reason.

## Coming from Solid

Every name above is Solid 2.0's, and so are the rest: the engine's
`createProjection`, `createOptimistic`, `createOptimisticStore`, `action` and
`mapArray`, and the components and factories `Repeat`, `Reveal`, `dynamic` and
`lazy`.
[docs/solid-2.0.md](https://github.com/salamaashoush/barq/blob/main/packages/core/docs/solid-2.0.md) lists where barq differs and why, which
Solid 1.x APIs are gone and what replaces each, and what the compiler checks
before anything runs. The compiler's own diagnostics are in
[compiler/docs](https://github.com/salamaashoush/barq/blob/main/packages/compiler/docs/README.md).

## Links

- [Reactivity Guide](https://salamaashoush.github.io/barq/guide/reactivity)
- [Components & JSX Guide](https://salamaashoush.github.io/barq/guide/components-and-jsx)
- [Source on GitHub](https://github.com/salamaashoush/barq/tree/main/packages/core)
