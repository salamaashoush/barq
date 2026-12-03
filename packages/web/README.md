# @barqjs/web

barq's renderer for the document: `render` and `hydrate`, the runtime the
compiler's DOM output calls, `Portal`, `dynamic`, `clientOnly`, `useHead`, the
request API and the JSX types. Signals, components and control flow come from
`@barqjs/core`, which this package lists as a peer dependency so an application
holds one copy of it.

## Install

```bash
bun add @barqjs/core @barqjs/web
bun add -d @barqjs/vite vite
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

## Hydrating, portals, head and client-only components

```tsx
import { createSignal } from "@barqjs/core";
import { Portal, clientOnly, hydrate, useHead } from "@barqjs/web";

const Chart = clientOnly(() => import("./Chart.tsx"));

function Page() {
  const [open, setOpen] = createSignal(false);
  useHead({ tag: "title", children: "Dashboard" });

  return (
    <main>
      <Chart fallback={<p>Loading chart…</p>} />
      <button type="button" onClick={() => setOpen((v) => !v)}>
        Toggle dialog
      </button>
      {open() ? (
        <Portal mount="#modal-root">
          <div role="dialog">Settings</div>
        </Portal>
      ) : null}
    </main>
  );
}

hydrate(() => <Page />, document.getElementById("app")!);
```

Server-side HTML rendering (`renderToString`, `renderToStream`) lives in
[`@barqjs/server`](https://github.com/salamaashoush/barq/tree/main/packages/server#readme).
Request helpers (`getRequestEvent`, `httpStatus`, `httpHeader`,
`getTraceContext`) and environment flags (`isClient`, `isServer`) are exported
from `@barqjs/web` so isomorphic components never need to import a server
package.

## Entries

- `@barqjs/web`: the renderer and its public API (`render`, `hydrate`, `Portal`,
  `dynamic`, `clientOnly`, `useHead`, `isClient`, `isServer`, and the request
  API).
- `@barqjs/web/host`: installs the document as the host `@barqjs/core`'s
  components render through when they are called rather than compiled. The
  compiler imports it into each module that needs it; code that calls `<Show>`
  or `<For>` without the compiler imports it once itself.
- `@barqjs/web/jsx-runtime` and `@barqjs/web/jsx-dev-runtime`: the JSX types for
  `jsxImportSource` (covering both `"jsx": "react-jsx"` and
  `"jsx": "react-jsxdev"`).
- `@barqjs/web/interp`: the reference backend, for development and tests.
- `@barqjs/web/internal`: what `@barqjs/server` and `@barqjs/start` share with
  the renderer. Not application API.

## Links

- [Components & JSX Guide](https://salamaashoush.github.io/barq/guide/components-and-jsx)
- [Package Reference](https://salamaashoush.github.io/barq/reference/packages)
- [Source on GitHub](https://github.com/salamaashoush/barq/tree/main/packages/web)
