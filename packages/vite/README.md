# @barqjs/vite

The Vite plugin for barq: the compiler, the file route table, compiled styles,
server functions and the server build, from one call to `barq()`.

## Install

```bash
bun add -d @barqjs/vite vite
```

Every Vite-based barq application needs it (use `@barqjs/rsbuild` if you build
with Rsbuild/Rspack). Without a barq plugin, a `.tsx` file goes through a
generic JSX transform and gets different semantics.

## Usage

```ts
// vite.config.ts
import barq from "@barqjs/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [barq({ ssr: true, start: true })],
});
```

`bun create barq` writes one of three shapes:

```ts
barq({ ssr: true, start: { prerender: { routes: ["/"] }, verify: true } }); // pages rendered on the server
barq({ start: true }); // pages rendered in the browser from index.html, plus server functions
barq(); // the compiler alone
```

## Options

Where a concept is the same, the option has the name Solid 2.0's
`@solidjs/vite-plugin` gives it, so `solid({ ssr: true, start: true })` reads
the same here.

- `ssr`: whether the server renders pages. One meaning everywhere: the
  server renders the document and the client hydrates it, so both halves compile
  hydratable. With `start`, it also turns the page handler on. Off by default.
- `start`: the server half from `@barqjs/start`. Server functions and API
  routes, the dev server's page and function middleware, `vite preview`, and a
  `vite build` that builds the client and then the server. `true` is `{}`. Its
  options are `@barqjs/start`'s: `prerender`, `server`, `spa`, `allowedOrigins`,
  `importProtection`, `buildId`, `srcDirectory`, `outputDirectory`, plus `verify`
  and `env` below.
- `router`: file routes from `@barqjs/router`. On when `src/routes` exists
  and the package is installed; `false` turns it off, and an object sets
  `routesDir`, `routeTree` and `codeSplitting`. The route table is generated
  into `src/routeTree.gen.ts`, and its patterns are what `BARQ013` checks every
  `<Link to>` against.
- `boot`: a client-rendered workbench's first frame, before its code has
  loaded. The colour scheme the reader chose goes on `<html>` before
  anything paints (`colorSchemeScript`, the cookie `ArcProvider` reads), and
  a skeleton of an arc-workbench `Workbench` (title bar, activity bar, side
  bar, editor, panel, status bar) goes into the empty `<div id="app">`,
  drawn at the sizes and in the colours the reader left it at: the record
  the workbench keeps under its `storageKey`. `render` replaces it.

  ```ts
  barq({ boot: { workbench: "toy-playground", label: "Loading the playground" } });
  ```

  `root` names another element, `page` another document of the build, and
  `colorSchemeKey` another cookie.
- `linked`: a barq checkout the app's `@barqjs/*` packages are linked from
  (`link:../barq/packages/arc`). Its files are served, and every package
  the app and those packages both depend on (the runtime, an editor) is
  deduplicated, so the page loads one copy of each. Set
  `"preserveSymlinks": true` in the app's `tsconfig.json` too: TypeScript
  otherwise follows the link into the checkout's own `node_modules`, finds a
  second copy of Vite there, and rejects `plugins: [barq()]` with TS2769 when
  the two `Plugin` types differ. With it, types resolve from the app as
  modules do.
- `dev`: resolve the development builds under `vite dev` and compile with
  the dev-only diagnostics. On by default; no effect on `vite build`.
- `bundledDev`: bundle the client graph with Rolldown during `vite dev`
  (Vite 8 `experimental.bundledDev`, skipped in test runs). On by default.
  Vite then serves only the HTML pages the bundle has as inputs, so a second
  page is an entry of `build.rolldownOptions.input`, in dev as in build:

  ```ts
  build: {
    rolldownOptions: {
      input: { index: "index.html", specimen: "specimen/index.html" },
    },
  },
  ```

  Without it, `/specimen/index.html` is answered with `index.html` under `vite dev`, and
  `vite build` leaves the page out.
- `refresh`: `{ disabled: true }` turns off replacing an edited component
  in place.
- `conditions`: export conditions every environment resolves first. A
  top-level `resolve.conditions` reaches the client environment only, and a
  condition that selects a package's build has to reach both halves or the app
  loads two copies of it.
- `compiler`: options for the barq compiler (`strictCss`, `checks`,
  `overlay`, and the rest). `compiler.routes` adds patterns `BARQ013` accepts
  beside the file routes, for a router the app mounts with a table of its own.
  The rest of this list is the compiler options that pick what compiled code
  imports.
- `compiler.moduleSource`: the renderer compiled code builds through,
  `@barqjs/web` by default. Under `target: "universal"` it is the module that
  exports what `@barqjs/universal`'s `createRenderer` returned.
- `compiler.coreSource`: where the reactive half of the compiled-code ABI and
  the components an author imports come from, `@barqjs/core` by default.
- `compiler.target`: `"dom"` (the default) or `"universal"`. Universal builds
  every element through `moduleSource`'s `createElement` and `insertNode` and
  writes every attribute and event with one `setProp` call. `ssr` and
  `hydratable` are the document's and fail the build beside it (BARQ028), as do
  `bind:` and a form `action` (BARQ027).
- `compiler.renderers`: per-file renderer selection, a list of
  `{ include, target, moduleSource }`. A file that matches an entry's globs
  (`*` within one path segment, `**` across them, one glob or a list) compiles
  for that entry's target and module; the first entry that matches wins, and
  `target` defaults to `"universal"`. One build then holds document files and
  a custom renderer's files, and `ssr` and `hydratable` keep describing the
  document's:

  ```ts
  barq({
    compiler: {
      renderers: [
        { include: "src/scene/**", target: "universal", moduleSource: "/src/scene/renderer.ts" },
      ],
    },
  });
  ```

- `compiler.boundaries`: components whose JSX children compile for another
  renderer, so one file can hold a page and a scene graph. A list of
  `{ source, name, target, moduleSource }`: an element whose tag is the import
  `name` from `source` (named, renamed, or a member of a namespace import)
  compiles for the file's renderer, and its children for `target` and
  `moduleSource`. Boundaries nest, so a document overlay inside a scene
  switches back. The server renders the boundary component itself and none of
  a universal boundary's children.

  A package needs no entry here: the plugin reads every dependency's and
  workspace package's `package.json` and adds what it declares, with `source`
  set to the package's name. An entry in `compiler.boundaries` for the same
  `source` and `name` wins.

  ```json
  {
    "name": "@acme/scene",
    "barq": {
      "boundaries": [
        { "name": "Canvas", "target": "universal", "moduleSource": "@acme/scene/renderer" },
        { "name": "Html", "target": "dom", "moduleSource": "@barqjs/web" }
      ]
    }
  }
  ```

  The component receives its children lazily, as it receives any children:
  they are created where it reads `props.children`, so it renders them inside
  a root of its own renderer.

- `compiler.intrinsics`: tags a renderer claims, a list of
  `{ tags, claimUnknown, target, moduleSource }`. Outside every boundary, a
  tree of intrinsic elements whose root tag an entry claims, and the document
  does not have, compiles for that entry's renderer, so a scene component
  such as `function Box() { return <mesh /> }` can sit in the page's own file
  or a file of its own with no `renderers` entry. A tag the document also has
  (`line`, `audio`) is the renderer's only over a tag that renderer alone
  claims, a tag with a hyphen is always the document's, and `claimUnknown`
  takes every other lowercase tag the document does not have. Two renderers
  claiming one tag is BARQ029.

  A package declares its claims beside its boundaries, with `tags` as a list
  or a path to a JSON file holding one:

  ```json
  "barq": {
    "intrinsics": [
      { "tags": "./intrinsics.json", "claimUnknown": true, "target": "universal", "moduleSource": "@acme/scene/renderer" }
    ]
  }
  ```

  Entries in `compiler.intrinsics` come after the declared ones, and a tag or
  `claimUnknown` they give is taken from every package that declares it.

Where it differs from Solid's plugin: barq has one native compiler, so there is
no `compiler: "babel"` switch and `compiler` holds what Solid calls `solid`.
Server functions are `createServerFn` and live in `start`, which is what serves
them, so there is no separate `serverFunctions` flag.

## What it composes

- The compiler, hydratable when `ssr` is on.
- For `@barqjs/router`: the route table, route code splitting and the
  route-to-server-function walk `verify` checks.
- For `@barqjs/start`: the generated entries, the server-function manifest, the
  dev middleware, `buildApp`, `vite preview`, and the `.server.` / `.client.`
  bundle check.
- `server-only` and `client-only` import markers.
- Resolution: the `barq` condition, under which a barq package publishes its
  source, and `development` under `vite dev`, in every environment and in the
  server's `externalConditions`, and `resolve.dedupe` of `@barqjs/core`,
  `@barqjs/web` and `@solidjs/signals` where the project can reach them.
- Dependency optimization: packages that publish barq source are excluded, and
  the runtime modules that only compiled code imports are pre-bundled up front,
  so the first edit does not re-optimize and reload the page.

The facts that cross between these (the route patterns the compiler checks, the
reachability `verify` reads) live in the plugin, so a config never threads them
through variables of its own.

## Hot updates

An edit inside a route's component replaces that component in place. An edit to
the route's options (`loader`, `head`, `validateSearch`) reloads the page,
because the router read them when it was created. An edit to a module only the
server imports reloads the page, since nothing in the browser would otherwise
change.

## `server-only` and `client-only`

```ts
import "server-only"; // this module must never reach the browser bundle
```

The build fails where the browser bundle imports `server-only`, or the server
bundle imports `client-only`, naming the importer. For their types:

```ts
/// <reference types="@barqjs/vite/boundary-modules" />
```

## Typed environment variables

With `start`, an `env.ts` at the project root default-exports `server` and
`client` maps of [Standard Schema](https://standardschema.dev) validators (zod,
valibot, arktype):

```ts
// env.ts
import { z } from "zod";

export default {
  server: { DATABASE_URL: z.url() },
  client: { VITE_APP_NAME: z.string().min(1) },
};
```

```ts
import { env } from "virtual:env/client"; // anywhere: the public values
import { env } from "virtual:env/server"; // server code only: every value
```

Client values are validated at build time and written into the bundle, which is
what the public `VITE_` prefix means. Server values are read from `process.env`
and validated when the server starts, so no secret is in any build output. The
`.env` files are loaded into `process.env` for you. The browser bundle importing
`virtual:env/server` fails the build, as does a server value found written into
a browser chunk. `barq-env.d.ts` is generated beside the schema; keep both in
your tsconfig's `include`. `start: { env: "./config/env.ts" }` moves the schema,
and `env: false` turns this off.

## When another plugin owns the server environment

`@cloudflare/vite-plugin` and Nitro replace the `ssr` environment with one that
runs elsewhere. barq detects that and leaves pages and server functions to the
host in dev, which imports the `index` input of the `ssr` environment
(`dist/server/index.js` once built): a `{ fetch }` over server functions and
pages. In a build, barq builds the client first and leaves the server to the
host's own orchestration; `prerender` and `verify` import the server bundle
barq builds, so under such a host they do not run, and the build says so.

## Internal subpath

`@barqjs/vite/internal` is not public API. It holds the compiler loader the
repository's own `bun test` preloads install, and the CSS registration it
appends to a compiled module. It can change in any release.

## Links

- [Build Plugins Guide](https://salamaashoush.github.io/barq/compiler/build-plugins)
- [Source on GitHub](https://github.com/salamaashoush/barq/tree/main/packages/vite)
