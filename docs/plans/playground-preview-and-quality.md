# Playground preview, console and design quality

A design, accepted; phases 1 to 5 are built (3.3, 3.6a, 3.6b, 3.6c), phase 5 for
moonproof and kadena-rs, and phase 6 on barq's side (4.4). It refines section 13
("Preview") of `playground-kit.md` and replaces its phase 5 preview work,
so that the shared playground runs real apps the way StackBlitz does,
shows their console the way a browser's devtools do, and holds one
visual standard measured against vscode.dev.

Scope: the preview runtime of `@barqjs/arc-playground`, the console
protocol and Console panel, the error overlay, the bridges to each app's
own runtime and wallet, and how design quality is defined and enforced
across barq. Layout (phase 1) is out of scope and in progress elsewhere.

Evidence lives under
`/private/tmp/claude-501/-Users-sashoush-Workspace/44daf423-899c-4bac-a9a2-61c487f385d7/scratchpad/preview-research/`:
`shots/` holds every screenshot named below, `probeA` to `probeD` are the
probe apps, `src/` the cloned sources read for section 2.

## 1. What works today, verified

Method: kadena-rs `playground/dist`, built 2026-12-04 20:11 from
`c8a1151`, ran in Chromium at 1440x900 through ferridriver. It was served
from the scratchpad because the phase 1 session was editing the dev
server's sources live. `pact dev --port 8093` ran on a `pact new demoapp
--framework react --bundler vite` scaffold. Probe projects were written
into the playground's own IndexedDB store, so the real restore path ran.
moonproof's playground ran from its own dev server at `72897c4e`, read
only. File references are to those commits.

### kadena-rs

Works:

- Bundling a workspace React app with esbuild-wasm, TSX and JSX, relative
  imports, `.css` imports (`shots/06-probeA.png`, the pink banner).
- The scaffolded React + Vite template runs: reads from the in-browser
  development network, connects the Playground Dev Wallet, shows the
  connection request and the signing review in the host, and a send lands
  (`09-connect.png`, `11-sign.png`, `12-after-sign.png`).
- `fetch` from the preview to a real `pact dev` node at
  `http://127.0.0.1:8093/info` (the node answers CORS `*`).
- Build errors are shown in place of the preview (`17-probeC.png`).
- An uncaught error or unhandled rejection raised in the preview's own
  realm is printed as a red box inside the preview (`06-probeA.png`).

Broken or missing, each verified:

- Console capture does not exist. `console.log`, `warn`, `error`, `info`,
  `debug`, `table`, `group`, `count`, `time` from the probe reach only the
  browser's own devtools. The Output panel filtered on `probe` shows "No
  lines match" (`08-output-probe-filter.png`); Problems says "No problems"
  while two runtime errors are on screen. `PreviewPane` takes no `onLog`
  and the host passes none (`App.tsx:4119-4170`).
- Logs from workers: not captured anywhere (the blob worker's
  `console.log` never reaches the host).
- Stack traces are not source-mapped: `at about:srcdoc:1066:9`
  (`06-probeA.png`); `bundler.ts:424-431` builds without `sourcemap`.
- npm dependencies ignore `package.json`. `date-fns` pinned at 3.6.0
  loaded 4.4.0, `@tanstack/react-query` 5.59.0 loaded 5.108.4: every bare
  import becomes `https://esm.sh/<name>` with no version
  (`bundler.ts:393-394`).
- Two copies of React. The app's `react` is the host's (bridged from
  `window.parent.__PACT_PREVIEW_SDK__`, `bundler.ts:98-224`) while
  `@tanstack/react-query` pulls `esm.sh/react@19.3.1`. The render throws
  `Cannot read properties of null (reading 'useEffect')` and the preview
  is blank with no message anywhere in the playground
  (`16-probeB.png`). Any React library from npm breaks the same way.
- Request waterfall: one `import { format } from "date-fns"` cost 244
  module requests to esm.sh.
- Routing: `history.pushState` throws `SecurityError ... cannot be
  created in a document with origin ... and URL 'about:srcdoc'`. A
  `BrowserRouter` app cannot navigate. The preview is `srcdoc`
  (`PreviewPane.tsx:536`), it has no URL.
- Assets: `import logo from "./logo.svg"` fails the build ("The JSX
  syntax extension is not currently enabled", `17-probeC.png`): every
  non-code file is loaded as JS (`bundler.ts:316-323`). Binary files
  cannot exist at all: `Files` is `Record<string, string>`, the ZIP import
  drops them silently (`projects.ts:230`) and the picker does not accept
  them (`ProjectDialog.tsx:580`).
- Workers and wasm from the workspace: `new Worker(new URL("./w.ts",
  import.meta.url))` resolves against the host page
  (`import.meta.url` is `http://127.0.0.1:5193/`) and 404s
  (`18-probeD.png`). A `.wasm` file cannot be stored, so cannot load.
- Reload and HMR: every file change rebuilds and replaces the whole
  `srcdoc` after 120ms (`PreviewPane.tsx:425-433`, `422`), so all app
  state is lost on each edit, and half-typed code runs (a typo mid-word
  ran and blanked the app, `14-after-edit2.png`). An edit that produces
  identical output does not reload (a comment), which is right but
  accidental.
- Open in a new tab: no action exists (the bar has Deploy, Upgrade wallet
  UI and Rebuild only, `PreviewPane.tsx:487-513`), and could not work:
  the page has no URL and reads its SDK from `window.parent`.
- Isolation: `sandbox="allow-scripts allow-same-origin ..."` on a
  same-origin `srcdoc` (`PreviewPane.tsx:535`) gives the app full access
  to the playground (`window.parent.document`, its IndexedDB, its
  wallet). The preview also writes its own palette into the page
  (`PreviewPane.tsx:246-285`) and follows the host's dark class.
- TypeScript tests run in the host realm through a blob `import()`
  (`ts-tests.ts:385-387`): a test's logs land in the host console and a
  test can mutate the playground.

### moonproof

- The preview is not a frame. The bundle is an IIFE evaluated with
  `new Function(code)()` in the playground's own page
  (`moonproof/playground/src/views/PreviewPane.tsx:227`) and rendered
  with the host's React into a `div` (`:234`). A probe line in
  `src/App.tsx` set the playground's own `document.title` to "hijacked by
  preview" and outlined its body (`21-moon-probe.png`).
- Its console goes to the host console; uncaught errors land in barq's
  dev diagnostics overlay as the host's own (`eval at mount
  assets/index.js:491316:24`, `21-moon-probe.png`). The Console tab is
  the REPL; nothing from the preview reaches it.
- Any npm import other than the shimmed ones is a build error
  (`moonproof/playground/src/preview/bundler.ts:154`).
- CSS, routing, assets, workers, wasm, new tab: not possible in this
  model for the same reasons as above, more so.

## 2. How the reference playgrounds do it

Sources cloned to `src/` and read there.

### Execution model

- StackBlitz (WebContainers): Node itself in the browser (a wasm kernel,
  a virtual network stack), the project's own `npm install` and `vite`
  run unchanged, and the dev server is reached through a service worker
  on a per-project origin (`*.webcontainer.io`, the
  `w-credentialless-staticblitz.com` frame and a `_relay_` frame on the
  project's `stackblitz.io` subdomain, seen in the live page). Needs
  cross-origin isolation (the editor page reported
  `crossOriginIsolated: true`). In this test browser it never left
  "Booting WebContainer" after 65 seconds (`31-stackblitz-booted.png`).
- CodeSandbox Sandpack: two clients. The runtime client posts files to a
  hosted bundler iframe on a codesandbox domain. The static client
  (`sandpack-client/src/clients/static/index.ts:41-68`) uses
  `static-browser-server` (Apache-2.0): a preview iframe on a separate
  origin whose service worker asks the parent for each file, and the
  parent injects a console hook into every HTML file it serves. Nodebox
  is the Node-compatible runtime for the node client.
- vscode.dev webviews: a separate origin per webview
  (`vscode-cdn.net`), a service worker
  (`src/vs/workbench/contrib/webview/browser/pre/service-worker.js`) that
  turns each resource request into a `load-resource` message to the
  workbench and streams the answer back (`did-load-resource`,
  chunked). This is the clearest model of "files live in the host, the
  page lives on its own origin".
- Svelte playground: bundles with Rollup in a worker; npm packages are
  fetched as tarballs from `registry.npmjs.org` after
  resolving the semver range through jsDelivr's `resolved` API
  (`packages/repl/src/lib/workers/npm.ts:90-140`), resolved through
  `package.json` `exports`, and bundled into the one output, so there is
  only ever one copy of a library. The page is a `srcdoc` iframe.
- Vue SFC playground: per-module compile, an import map for `vue` and
  friends, modules evaluated in a sandboxed `srcdoc` iframe
  (`src/output/srcdoc.html`, `PreviewProxy.ts`).
- Solid playground: an import map (`IMPORT_MAP` message), per-file code
  updates (`CODE_UPDATE`), and the real Chrome DevTools frontend embedded
  through `chii` and `chobitsu` (CDP implemented in page,
  `packages/solid-repl/src/components/preview.tsx:190-217`).
- TypeScript playground: runs the emitted JavaScript in the host page and
  overrides `console` for its Logs pane
  (`packages/playground/src/sidebar/runtime.ts`). No isolation.
- esm.sh (MIT, self-hostable with a private registry token): pins with
  `pkg@version`, `?deps=react@19.2.4` to pin a dependency's
  dependencies, `?external=react` or the `*pkg` prefix to leave bare
  specifiers for an import map, `?dev`, `?target`, `?bundle`,
  `?exports=` for tree shaking, `?worker`, `?css`. Used naively, as both
  playgrounds do, it gives the duplicate-React and waterfall failures
  seen above; used with versions, `external` and an import map, it is a
  workable CDN.
- Bundlers in the browser: `esbuild-wasm` 0.28.2 (MIT, 14 MB wasm, no
  threads, already a dependency of both apps); `@rolldown/browser` 1.4.0
  (MIT, 13 MB wasm32-wasi) uses wasi-threads with shared memory
  (`rolldown-binding.wasi-browser.js`: `shared: true`), so it needs a
  cross-origin isolated page, and ships `dev()` (`DevEngine`, HMR
  patches), `memfs`, a React refresh wrapper plugin and Vite's resolve
  plugin. `@swc/wasm-web` (Apache-2.0, 18 MB unpacked) has the React
  Fast Refresh transform; `react-refresh` (MIT) is its runtime.

### Licensing, what is usable

- Usable as code: `esbuild-wasm`, `@rolldown/browser`, `react-refresh`,
  `console-feed`, `es-module-shims`, `@jridgewell/trace-mapping`,
  `chobitsu`, `chii` (MIT); `static-browser-server`, `@swc/wasm-web`,
  `@jspm/generator`, Sandpack (Apache-2.0); Chrome DevTools frontend
  (BSD-3).
- WebContainers: `@webcontainer/api` is MIT on npm, but it "relies on
  hosted proxies and server-side acceleration from StackBlitz" and binds
  the integrator to StackBlitz's Terms of Service; production commercial
  use is licensed through webcontainers.io/enterprise. Not usable for a
  playground we publish without a commercial agreement.
- Nodebox (`@codesandbox/nodebox` 0.1.9): Sustainable Use License,
  "only for your own internal business purposes or for non-commercial or
  personal use", redistribution free of charge only. Not usable.
- Hosted bundlers (Sandpack's runtime bundler, esm.sh's public CDN) are
  a service dependency rather than a licence problem; esm.sh can be self
  hosted, Sandpack's bundler less so.

### Console protocols

- Sandpack: `console-feed`'s `Hook` wraps `window.console`, `Encode`
  serialises (circular references, functions, DOM nodes, errors), posted
  as `{ type: "console", log, channelId }` to `"*"`
  (`inject-scripts/consoleHook.ts`).
- Vue: wraps `log info dir warn error table clear`, posts arguments by
  structured clone and falls back to `toString` on `DataCloneError`;
  groups as their own actions; `window.onerror` and
  `unhandledrejection` posted separately (`srcdoc.html:123-212`).
- Svelte: commands `info warn error table group clear unclonable`, a
  `stack` captured per call and the caller's frame mapped through the
  bundle's source map (`Output/get-location-from-stack.ts`), duplicates
  collapsed into a count (`command: "duplicate"`), errors cloned by hand
  because structured clone drops their fields.
- Chrome DevTools (the bar for the panel, `front_end/panels/console`):
  levels as a mask (verbose, info, warnings, errors), a text filter with
  regex and `-negation`, a context selector (top, frames, workers), group
  similar, preserve log across navigation, timestamps, a sidebar of
  counts by source and level, lazy object previews whose properties load
  on expand, getters invoked on demand, `console.table`, source links per
  message, an eval prompt bound to the selected context.

None sends objects by reference. Each loses the ability to expand an
object later; DevTools alone keeps a handle in the page and fetches
properties on demand. The design below does the same.

## 3. Proposed architecture

### 3.1 Shape

Three parties, one channel each:

- The host: the playground page. Owns the workspace (`VirtualFs`), the
  build, the app's domain runtime (the Pact session worker, the Midnight
  simulator), the wallet and its approval UI, the Console and Problems
  panels.
- The preview origin: a second origin serving two static files,
  `preview.html` and `preview-sw.js`. Its service worker serves every
  request under the preview's path from the host's build, the way
  vscode.dev's webview worker does. The preview page is an ordinary page
  at an ordinary URL, so routing, `import.meta.url`, workers, wasm,
  assets and "open in new tab" all behave as on a dev server.
- The port (built in phase 1, replacing the relay frame first proposed
  here). Every page the preview origin serves loads a page script first;
  it asks the window that framed it (`parent`) or opened it (`opener`)
  for a `MessagePort` and hands the port to its service worker, which
  sends each request through it. A hidden relay frame does not work:
  Chrome partitions service workers by top-level site, so a preview
  frame inside the playground and a preview opened in its own tab have
  two workers, and the tab's worker cannot reach a frame in the
  playground's partition. Each window that hosts a preview answers for
  itself instead. When the worker has no port (first visit, or the
  browser stopped it), the origin answers a page load with
  `preview.html`, which registers the worker, connects, and reloads into
  the app; a worker that loses its port mid-page asks its pages to
  reconnect. The host tells the worker when it goes (`pagehide`, or the
  frame unmounting), so the next page load boots at once rather than
  waiting for the host to time out.

Messages carry a session id (one per preview load). Anything from an
older session is dropped, so a reload never mixes two runs' logs.

The worker routes by client. A page hands it a port with its own client
id; a page load the page starts, and a worker it starts, take that page's
port (`FetchEvent.clientId` to `resultingClientId`), and the worker tells
the page each worker's id, which the page names when it hands over a port
again after the browser stopped the worker. A page load nothing routes
(the playground framing or opening it, a browser reload of a tab) boots
and connects. So any number of previews, in one playground or several on
one origin, each reach their own host.

### 3.2 Serving and building (esbuild-wasm)

- Development serving is per module, not one bundle. The service worker
  asks the host for `/src/App.tsx`; the host builds that one file with
  `esbuild.build` (TS, TSX, JSX, `sourcemap: "inline"`), every import
  marked external and rewritten by a resolve plugin to the URL it is
  served from (`./App` to `/src/App.tsx`, bare ones through the import
  map's entries, since import maps do not reach workers), and answers.
  `esbuild.transform` cannot rewrite imports, which is why it is a build.
  A change invalidates one file. This is Vite's model, and it is what
  makes HMR and source links possible.
- One URL, two answers, by `Request.destination` (built in phase 1): a
  `script` or `worker` request for `/src/logo.svg` gets the module
  (`export default "/src/logo.svg"`), an `image` request the file, so no
  `?import` query is needed. `/src/app.css` is a module that injects a
  `<style>` to an import and the stylesheet to a `<link>`.
- Loaders by type. Code is transformed. `.css` is served as a module
  that injects a `<style>` with an id (hot swappable), and as a real
  stylesheet when linked from HTML; `.module.css` goes through esbuild's
  `local-css`; `.json` is a module. Images, fonts, `.wasm` and any other
  file are served raw with their MIME type, and `import x from "./a.svg"`
  yields the URL (Vite's convention). `?raw` and `?url` are honoured.
- `index.html` is the project's own when it has one (the scaffolds do);
  the host injects the hook script (3.4) before the first script. No
  synthetic entry and no `#root`/`#app` guessing
  (`bundler.ts:337-354` today).
- Workers: `new Worker(new URL("./w.ts", import.meta.url), { type:
  "module" })` just works, since the file has a real URL; the service
  worker prepends the worker hook (3.4) to any script requested with
  `Sec-Fetch-Dest: worker`. Blob and data workers are covered by
  wrapping the `Worker` constructor in the page hook.
- Builds for "open in new tab" and for tests use the same transforms.
  A production bundle (`esbuild.build`, one file) stays available for
  export and for share links that must run without the host.
- Rebuild timing: on idle (300ms after the last edit) rather than every
  keystroke, and gated: while a file fails to compile, the page keeps
  running the last good version and the error shows in Problems and the
  overlay. Today's half-typed runs go.
- Why esbuild-wasm and not rolldown: it is already in both apps, needs no
  cross-origin isolation (COOP and COEP on the host would constrain every
  cross-origin resource and frame the playground loads, wallets and
  explorers included), and per-file transforms are its fastest path.
  `@rolldown/browser` is the upgrade path once its browser build no
  longer needs threads, mainly for its `DevEngine`.

### 3.3 npm dependencies

The failures above (wrong versions, two Reacts, 244 requests) all come
from resolving each import separately on a CDN. Built in phase 2:
resolve and prebundle in the browser, the way Vite's dependency
optimiser and the Svelte playground do, as `previewServer`'s `npm`
option (`src/npm/` in `@barqjs/arc-playground`).

- Resolution: each bare import is resolved against the project's
  `package.json` (any dependency field) through the registry's
  abbreviated packument, to the version npm picks: `latest` when it is in
  range, else the highest non-deprecated version in range (`semver`,
  npm's own range code). Only what is imported is resolved, lazily, so a
  template's devDependencies cost nothing. A version already in the graph
  that fills a range is reused, so one copy serves every package that
  accepts it. A peer dependency is the project's own copy whenever the
  project depends on it, which is what keeps one React under every
  library; a peer pinned outside a library's range is a warning (a
  `Problem` of severity `warning`, which does not fail the build).
- The lock: `.playground/lock.json`, written into the workspace and
  honoured while each locked version fills its range. It is a graph
  keyed by `name@version` (each package's `resolved`, `integrity` and the
  version each of its imports resolved to), not a `node_modules` tree,
  since nothing is laid out on disk. Entries for dependencies the build
  did not reach are kept while `package.json` still asks for them, so
  commenting an import out does not shrink it. Its text is written with
  sorted keys, so equal locks are equal text and a rebuild that resolves
  the same writes nothing.
  Where it lives follows an editor's `.git` rather than npm's
  `package-lock.json`: it is the playground's record, not a file the reader
  edits, so it stays a workspace file (saved with the project, in its ZIP
  and its share link, so the project resolves the same wherever it opens)
  while `createPlayground` leaves `.playground/` out of the Explorer and
  Search, as `files.exclude` hides `.git`. npm's own hidden lock,
  `node_modules/.package-lock.json`, is the same idea; it is not kept
  under `node_modules` here because nothing is laid out on disk and a
  folder named that is left out of an imported archive.
- Invalidation: each compiled module records the URL each of its bare
  imports resolved to; a cached module is reused only while they all
  still resolve the same. A range or lock change therefore recompiles
  the modules that import the moved package and no others.
- Fetch: tarballs from the registry (CORS is open on both metadata and
  tarballs), checked against `integrity` (or `shasum`) with SubtleCrypto,
  gunzipped with `DecompressionStream` and read by a small tar reader;
  types, maps and docs are dropped. Kept in IndexedDB by tarball URL with
  a separate index (paths and every `package.json`), so resolving a
  reopened project never unpacks anything.
- Prebundle: every entry the app imports, in one `esbuild.build` with
  code splitting, served at `/@deps/<name>@<version>/<subpath>/index.js`
  with shared chunks under `/@deps/chunks/`. This replaces "each
  dependency bundled alone, every other left external": esbuild's ESM
  output cannot express a CommonJS `require()` of an external module (it
  emits a dynamic require that throws), and React's own packages are
  CommonJS. One build over all entries keeps cross-package imports
  inside the bundle, and splitting makes each package one module however
  many entries reach it. CommonJS entries get static named exports from
  `cjs-module-lexer` (Node's own detection, following
  `module.exports = require(...)` re-exports), the default following
  `__esModule` as bundlers do; esbuild's metafile says which entries are
  CommonJS. `process.env.NODE_ENV` is `"development"`. The prebundle is
  cached in IndexedDB by its entries and lock.
- `exports` and `imports` maps resolve with `resolve.exports` (what Vite
  uses) under `browser`, `module`, `development` and `import` (or
  `require` for a `require()`); without `exports`, the `browser` string,
  `module`, `main`, then the path with extensions, folder `package.json`
  and `index`. The `browser` field's object form swaps and removes files
  and modules; a Node module a package imports is empty.
- CSS and assets: a stylesheet the app imports from a package
  (`import "kit/styles.css"`) and any non-code file a package names is
  served as it is from `/@npm/<name>@<version>/<file>`, so `url()` fonts
  resolve; CSS a package's own code imports becomes a style module in the
  prebundle. `new URL("./x.wasm", import.meta.url)` in a package is
  pinned to its `/@npm/` file, since `import.meta.url` is a chunk's URL
  once bundled.
- The page's import map is the app's entries, then `imports`, so the
  explicit map still wins; modules and workers get rewritten URLs as
  before.
- Host packages: `npm.packages` maps a name to files (`package.json`
  among them) used in place of the registry's, through the same
  resolution and prebundle. The adapter's `packages` (3.7) fills it in
  phase 5.
- Registry pacing: npm documents no request rate, only that clients must
  expect `429` and that five million requests a month is acceptable use,
  and its responses carry no quota headers (`Retry-After` is not exposed
  to pages by CORS). Measured: 64 abbreviated packument requests, eight at
  a time, all `200` in two seconds. The client sends `concurrency`
  requests at a time (6), pauses every request on a `429` or `502` to
  `504` for `Retry-After` or a doubling backoff from a second and retries
  three times, reuses metadata for its `Cache-Control` max-age (300 s)
  and falls back to cached metadata offline; a tarball is fetched once.
  The registry base is configurable for a mirror.
- Problems: a package or version the registry lacks, a range that is not
  a registry version (`git:`, `file:`, `npm:` aliases), or an import
  missing from `package.json` is a problem at the import, source `npm`;
  a failure below the project's own dependencies is a problem on that
  dependency's line of `package.json`.
- Measured in the gallery's Orbit demo (React, react-dom, react-router,
  react-query 5.59.0, date-fns 3.6.0): the esm.sh stopgap made 21 CDN
  requests for React, react-dom and react-router alone, and one
  `date-fns@3.6.0` import cost 265 (267 unpinned, which loads 4.4.0).
  Now the preview makes 10 dependency requests for all five: six
  entries (`react`, `react/jsx-runtime`, `react-dom/client`,
  `react-router`, react-query, date-fns, one request) and four shared
  chunks, and none to another origin. A first open makes 18 registry requests (nine packuments,
  nine tarballs) and renders in about 2.3 s; a reload makes none and
  renders in about 1.7 s.
- Not done: source maps for `/@deps/` modules (phase 3 folds them as
  library frames), a bare import inside a package's raw worker script,
  CSS `@import` of another package, optional peers the project does not
  install, peer variants of one `name@version` (pnpm's suffixes), and
  eviction of old prebundles from IndexedDB.
- Rejected: WebContainers and Nodebox (licences, 2); the esm.sh stopgap
  (versions, `external` and an import map) served phase 1 and is gone.

### 3.4 Console protocol

A hook script, injected first into every page and worker the preview
serves, and the host side that decodes it.

Page to host, over the session's port:

```ts
type PreviewEvent =
  | { type: "console"; id: number; time: number; context: ContextId;
      level: "log" | "info" | "warn" | "error" | "debug";
      method: string;                         // "log", "table", "assert", "trace", ...
      args: readonly RemoteValue[];
      group?: { action: "start" | "startCollapsed" | "end"; label?: string };
      stack?: readonly RawFrame[] }           // the caller's frames, unmapped
  | { type: "exception"; id: number; time: number; context: ContextId;
      kind: "error" | "unhandledrejection" | "resource" | "csp";
      value: RemoteValue; stack?: readonly RawFrame[] }
  | { type: "navigation"; url: string; kind: "load" | "push" | "pop" }
  | { type: "context"; context: ContextId; kind: "page" | "frame" | "worker"; url: string; closed?: boolean }
  | { type: "network"; ... };                  // from the service worker, see 3.7

type RemoteValue =
  | { kind: "string" | "number" | "boolean" | "bigint" | "undefined" | "null" | "symbol"; text: string }
  | { kind: "object"; ref: number; className: string;
      subtype?: "array" | "map" | "set" | "error" | "date" | "regexp" | "promise"
              | "function" | "node" | "typedarray" | "arraybuffer" | "proxy";
      preview: { entries: readonly { key: string; value: RemoteValue }[]; overflow: boolean };
      size?: number; description?: string };
```

Host to page: `properties(ref, { own, accessors })`, `invokeGetter(ref,
name)`, `evaluate(expression, context)` for the console prompt,
`release(session)`, `highlight(ref)` for DOM nodes.

- Objects are sent as a shallow preview (five entries, one level, like
  DevTools) plus a `ref` into a per-session table in the page. Expanding
  in the host asks for `properties(ref)`. The value logged is what the
  user expands later, as in DevTools, with circular structures, class
  instances, Maps, getters and DOM nodes all expandable. Refs are
  released when the session ends.
- Format specifiers `%s %d %i %f %o %O %c` are applied in the page;
  `%c` styles are passed through a small allowlist (colour, background,
  font weight, font style) and rendered with tokens, never as raw CSS.
- `count`, `countReset`, `time`, `timeLog`, `timeEnd`, `assert`,
  `trace`, `table`, `dir`, `clear` are implemented in the hook with the
  browser's semantics and sent as plain console events (a count is a
  `log` whose text is `label: 3`).
- Every original console method is still called, so the browser's own
  devtools keep working.
- Exceptions: `error` (with `event.error`), `unhandledrejection`,
  resource load failures (capture-phase `error` on elements), CSP
  violations. Errors carry their own stack, `cause` and own fields,
  encoded by hand (structured clone drops them).
- Stacks are mapped in the host: frames point at real preview URLs
  (`/src/App.tsx?v=4`), each file carries its inline map, and
  `@jridgewell/trace-mapping` turns a frame into a workspace
  `SourceLocation`. Dependency frames are marked as library frames and
  folded.
- Workers report through their own port, handed to them by the hook
  when the page constructs them; their logs carry the worker's
  `ContextId`.

### 3.5 Console panel (barq)

Extend the surfaces that exist rather than adding a second log view.

- `LogEntry` (`arc-workbench/src/console-log.tsx:68`) gains `args?:
  readonly InspectedValue[]` (rendered inline, expandable), `location?:
  SourceLocation`, `stack?: readonly StackFrame[]` (the existing
  `StackFrame` of `stack-trace.tsx`), `group?: { depth: number; collapsed?:
  boolean }`, `repeat?: number` and `context?: { id: string; label: string }`.
  `text` stays for plain lines, so the Output panel and every current
  caller are unchanged.
- `ConsoleLogView` already has level filters, search and follow. It
  gains regex and negative filters, a context selector (page, each
  worker, build) and "group similar", which collapses consecutive
  identical entries to a count badge. It also gains timestamps on or off,
  preserve log across reloads (cleared on reload by default), `Ctrl+L`
  and a clear action, and collapsible groups. Each entry ends in a source
  link that calls `onOpenLocation(location)`, which the editor reveals.
  An optional prompt is the existing `Repl` input bound to
  `evaluate(expression, context)`, with history.
- `ValueInspector` (`arc/src/components/value-inspector.tsx:53`) gains
  the kinds a JavaScript value needs. These are `undefined`, `symbol`,
  `function` (name and signature), `error` (name, message, cause and a
  mapped stack through `StackTrace`), and `map` and `set`, whose keys are
  values rather than strings. `bytes` is already planned in
  playground-kit item 6. `node` shows a DOM element's opening tag, and
  hovering it highlights the element in the preview. `remote`, `{ kind:
  "remote"; preview: InspectedValue; load: () =>
  Promise<InspectedValue> }`, expands lazily. A one-line
  inline mode renders the DevTools summary (`{a: 1, nested: {…}}`) for
  use inside a log row.
- Counts per level appear on the panel tab (`WorkbenchPanel.count`, from
  playground-kit item 1) and errors in the status bar.
- Rejected: embedding the Chrome DevTools frontend (the Solid
  playground's `chii`). It is complete, but 13 MB, styled as Chrome, and
  outside every rule in section 4.

### 3.6 Error overlay

- Build errors (esbuild messages with file, line and column) go to the
  Problems panel as `Problem`s and to an overlay over the preview frame.
- Uncaught runtime errors go to the Console and, by a setting on by
  default, to the same overlay: the error, its mapped stack with library
  frames folded, a code frame of the failing line (`CodeBlock` with the
  line marked), "Open in editor", "Dismiss", and a count when several
  arrive.
- The overlay is a barq component rendered by the host above the frame,
  so it follows the theme and the rules in section 4. A preview opened in
  its own tab gets a minimal in-page overlay from the hook (the same
  content, no host), since no host UI is there.

### 3.6a Built in phase 3, and what changed from 3.4 to 3.6

- Ports: each page load sends `barq-preview:hello` with its address and
  gets a `MessagePort` of its own from `hostPreview`, which becomes a
  `PreviewSession`; the port is the session, so a reload cannot mix two
  runs' lines and no session id travels. A worker's hook posts
  `barq-preview:worker-hello` to the realm that started it, whose hook
  makes a channel, sends one end to the host over its own port and the
  other to the worker, so nested workers need nothing more. The `Worker`
  constructor is wrapped (a subclass, so `instanceof Worker` holds) only to
  answer that hello and to report a worker that fails to load.
- Worker scripts: the server puts the hook on the first line of every
  script requested as a `worker`, where esbuild's file comment sits and no
  mapping does, so source maps hold unchanged. A module with imports gets
  `import "/preview-worker-client.js"`; one without, which may be a
  classic worker, reads the hook with a synchronous request, which both
  kinds allow. Blob workers start from a wrapper blob that loads the hook,
  then the blob.
- Remote values: `RemoteValue` as in 3.4, with `accessor` for a getter
  (not called) and `stack` on errors. Previews hold five entries (a hundred
  for arrays); `properties(ref)` answers at most a thousand. A realm keeps
  ten thousand handles, the oldest let go first; clearing the console and
  dropping a line past the limit (five thousand) release theirs. A
  worker's error that its own hook reported is not reported again when the
  page raises it. `invokeGetter` and `highlight` are not built.
- `ValueInspector` is unchanged (it belongs to the kit's phase 3), so the
  console has `LogValue`: an `InspectedValue`, or `remote` with its
  description, preview and `load()`. Opening a line reads three levels at
  most, a hundred objects per opening; deeper objects show as `{…}`. When
  `ValueInspector` gains a lazy node (`{ kind: "remote"; preview; load }`
  per row) and the JavaScript kinds of 3.5, `LogValue` becomes
  `InspectedValue` and opening goes as deep as the user does.
- `%c` styles become ANSI codes, the colour by hue, drawn by `AnsiText` in
  arc's tones; nothing else of the page's CSS reaches the playground.
- Stacks are traced by `@jridgewell/trace-mapping` (now a dependency)
  through each module's inline map, read from `server.source(url)`.
  `/@deps/` and `/@npm/` frames are library frames; the hook's own frames
  are dropped, and its bundles carry `x_google_ignoreList` so the
  browser's own console names the app's line too.
- The prompt is `ConsolePrompt` inside `ConsoleLogView` rather than `Repl`:
  `Repl` is a transcript with its own history, and the console's results
  are lines of the log. It runs an indirect `eval` in the page or the
  worker picked, awaiting a top-level `await`.
- Network events come from `hostPreview`, which answers every request
  the service worker sends, rather than from the service worker: same
  data, no second channel. Failed requests are also console lines.
- Build problems are console lines in a `build` context; `PreviewFrame`
  counts errors and warnings apart, and the overlay draws errors only.
- Not built: CSP violations, `console.clear` from a worker clearing only
  its context, a tab preview's console in the playground (a tab draws its
  own overlay; its lines are in that tab's devtools), SharedWorker and
  service worker consoles.

What phase 4 needs: `PreviewConsole.attach` already keeps or clears lines
per page load, so a full reload keeps working. An HMR update that does not
reload starts no session, so the log stays as it is unless the update asks
otherwise. Module replacement must keep `server.source(url)` answering the
module the page runs; a `?v=` query is already dropped by `splitUrl`. A
successful hot update should clear the overlay (`dismiss()`).

What the app bridges (phase 5) need: `services` calls ride the session
port beside `ContextCommand` (a `call` command and a `reply`), and
`providers` scripts load after the hook, so their logs are captured.
Route handlers' requests already appear in `network()`.

### 3.6b Built in phase 4: live reload

- Updates: `previewServer` diffs each build it serves against the one
  before and tells `onUpdate` listeners which files changed, every module
  importing one (directly or not) with its importers, and which modules
  nothing imports any more. `hostPreview` hands that `PreviewUpdate` to every
  session as an `update` command on the session's port, to the page and to
  each of its workers. HTML, the import map, the prebundle (a lock or
  `package.json` change that moves a version) and the first build that
  compiles carry `reload` instead.
- Versions: each module above a changed one moves to the build's revision,
  and every import of it is served as `/src/Counter.tsx?v=7` (Vite's `?t=`).
  A module imported again for an update therefore imports the changed
  modules below it rather than the instances the page holds, and an asset's
  URL changes with it. `source(url)` answers each URL with the text it was
  last served, so a frame of an old or a new version traces through its own
  map; `stack.ts` passes the query through.
- `import.meta.hot`: the server puts `import.meta.hot=...` on the first line
  of every workspace module (where esbuild's file comment is, so maps hold),
  except a classic script (`Request.mode` `no-cors`, now forwarded by the
  service worker) or a worker script without module syntax. The runtime
  (`hot.ts`, in the page and worker hooks) is Vite's: `accept()` with none,
  one or many dependencies (relative specifiers matched with or without an
  extension), `dispose`, `prune`, `data`, `invalidate`, and `on`/`off` for
  `vite:beforeUpdate`, `vite:afterUpdate`, `vite:beforeFullReload`,
  `vite:beforePrune`, `vite:invalidate` and `vite:error`. `send`, `decline`
  and `acceptExports` are not built. Propagation runs in the realm, over the
  importers the host sent and the callbacks registered at run time, with
  Vite's rules; a module nothing loaded imports is a dead end.
- CSS: a style module accepts itself and removes its `<style>` when pruned; a
  CSS module leaves the update to its importers (its exports are class
  names), as Vite does; a `<link rel=stylesheet>` swaps for `?v=` and drops
  the old one when the new one loads. A changed file the page fetched but did
  not import (an image in the HTML, a font) reloads.
- Reloads: a realm that cannot take an update sends `hot` `reload`; the host
  reloads that page and marks its next session `reloaded`, and
  `PreviewConsole` keeps the log across such a load, with its "Navigated to"
  line. A page whose `data-revision` is older than the server's when it says
  hello is reloaded too, which closes the race between serving its HTML and a
  build. A worker that loaded a changed module asks for a reload. A hot update
  starts no session, so the log stays; one that took sends `hot` `updated`,
  on which `PreviewFrame` calls `dismiss()` and a tab's page clears its own
  overlay. A failed re-import is reported as an uncaught error and sends
  `hot` `failed`. `PreviewFrame` no longer reloads on a revision.
- React Fast Refresh: on for a project that depends on `react` when
  `previewServer` has `npm` and `refreshURL`. The runtime is
  `react-refresh/runtime` from the npm pipeline (`^0.19.0` implied when
  `package.json` names no version; it lands in the lock), installed by a
  preamble module the server puts after the import map, before React DOM
  loads. The registration is React's own Babel plugin on esbuild's output
  for each module that renders JSX, with Babel's input map composed, then
  wrapped as `@vitejs/plugin-react` does: `$RefreshReg$` and `$RefreshSig$`
  are module bindings rather than globals swapped around the body, and the
  module accepts itself while its exports are components or unchanged, else
  invalidates. Signatures are full rather than hashed (the hash needs Node's
  `crypto`). The transform runs in a worker the host starts from a blob that
  imports `PREVIEW_REFRESH` from the preview origin; when it cannot load,
  components reload their modules instead.
- The transform's download, measured from `previewOriginFiles()`:
  Babel 8's standalone build plus React's plugin is 2.26 MB, 545 KB gzip,
  372 KB brotli, against esbuild's wasm at 13.98 MB, 3.72 MB gzip. The
  alternatives measured: `@swc/wasm-web` 18.26 MB, 5.39 MB gzip; Babel 7's
  standalone build 666 KB gzip; oxc's transform 4 MB, 1.34 MB gzip, but its
  wasm build needs shared memory, so a cross-origin isolated host.
- Against Vite on the same app (the gallery's Pulse, `@vitejs/plugin-react`
  5): the same results for a component edit (state kept), a stylesheet, a
  syntax error mid-edit (page and state kept, errors drawn) and an edit
  nothing accepts (reload). Vite applies an edit about 85 ms after the save;
  the preview about 330 ms after the last keystroke, 300 ms of which is the
  idle wait. Vite's reload clears the browser's console; the preview keeps
  its log.
- Several previews on one page: the service worker routes each request by
  the client that made it (3.1), and each `PreviewFrame` passes `hostPreview`
  an `owns` of its frame and the tabs it opened, so every frame has its own
  build, console, updates and address, which lets the gallery put its
  playground demos on one page.

What the app bridges (phase 5) need from phase 4: `services` and
`providers` ride the same session port as `update`, so a reload marks the
next session `reloaded` and a service call in flight during a hot update
completes on the same port. A `packages` module the host provides is a
dependency, so changing one is a `reload`; a provider script loads after the
hook, so its modules get `import.meta.hot` like any other. An adapter's
`env` (virtual modules) should be served as workspace modules, so an edit to
what they read is a hot update rather than a reload.

### 3.6c Built in phase 5: the bridges

What 3.7 sketched, as built in `@barqjs/arc-playground` and used by
moonproof's and kadena-rs's playgrounds.

```ts
interface PreviewAdapter {
  routes?: readonly { prefix: string; handle: (request: Request) => Promise<Response> | Response }[];
  services?: Readonly<Record<string, (args: unknown, caller: { session; context }) => unknown>>;
  providers?: readonly string[];                   // specifiers loaded before the page's own scripts
  env?: () => Readonly<Record<string, string>>;    // virtual modules: specifier to source
}
previewServer({ fs, npm: { packages }, adapter });  // hostPreview reads server.adapter
```

- Routes: `hostPreview` answers a request below a route's `prefix` with the
  handler, given a `Request` at its address on the preview origin with its
  method, headers and body, before the workspace. Network events name them
  `source: "route"`.
- Services: a realm's hook keeps a `PreviewBridge` at
  `globalThis[Symbol.for(PREVIEW_BRIDGE_KEY)]` (`"barq-preview:bridge"`);
  `call(service, args)` sends a `call` event over the realm's console port and
  the session answers with a `reply` command (the `Reply` type now serves both
  directions). Values cross by structured clone; a value that cannot is a
  rejection in the page, an unknown service or a thrown error is a rejection
  with its message. Workers and pages opened in a tab call the same way.
- Providers: specifiers resolved like an import (an `env` module, a workspace
  path, an npm or host package) and loaded as module scripts after the import
  map and React's refresh preamble. One that does not resolve fails the build;
  a change to the list reloads.
- `env`: virtual modules by the specifier the app imports, served as workspace
  modules at `/@env/<specifier>.ts`, in the import map and in every module's
  import rewriting, so a change to what `env` reads (it runs in an effect) is a
  hot update of the modules importing them. `import.meta.env` is not built.
- Host packages stay `npm.packages`; the adapter has no second spelling of
  them. `entry` is not built: a project's page is its `index.html`, so
  moonproof's counter example gained `index.html`, `src/main.tsx` and
  `package.json`.
- Host-to-page events are not built. State the page reads synchronously goes
  through an `env` module that a provider loads and that accepts its own
  updates (moonproof's `virtual:moonproof/state`), which covers what
  `onDeployed` was for.
- A build now compiles what the pages reach, as a dev server does: from each
  HTML file's `src`/`href` and inline module imports, the `env` modules and
  the providers, through imports and `new URL(..., import.meta.url)` and
  `new Worker("...")` references, following a module that does not compile by
  the references in its source. A test or a Node script in the workspace no
  longer fails the build or installs its packages; asked for as a module, a
  file nothing reached answers 404 with why. A file the pages stop reaching
  keeps the module it last compiled to, so it is not counted as changed.
- `resolveImport` maps an import-map specifier before treating it as a URL, as
  the browser does: `virtual:app/network` has a scheme.
- Gallery: the Wallet bridge example runs a wallet
  whose signatures are approved in the host, a balance route and a network
  `env` module that switches in place.

moonproof (`playground/src/preview/adapter.ts`): the preview is a
`PreviewFrame` with `previewServer`, `previewConsole` (a Console panel beside
the REPL, which is now named so) and the overlay. Host packages are
`@moonproof/react`, `@moonproof/wallet` and `@moonproof/wallet-ui` as built in
the repository, and `@moonproof/wasm`, which is `moonproof-shim.ts` (the one
simulator module the TypeScript tests use too) behind a host whose calls are
`moonproof.*` services and whose synchronous reads are the state provider's
snapshot. The wallet provider puts the playground's wallet on
`window.midnight["moonproof-playground"]` as an extension would, each DApp
Connector method a `wallet.call` service, so the app's own
`MidnightWalletRegistry` and `ConnectButton` find it. `/contracts/` is a route
to the playground's compiled artifacts. Measured in a production build: the
counter example connects, deploys and increments into the playground's
simulator and run log, from the frame and from a tab of its own; its logs and
an uncaught error reach the Console with mapped stacks and the overlay; an
edit to a component refreshes in place with the wallet still connected.

Not built or not verified: live networks through the preview (the services
route to the playground's remote deploy and call, unexercised without a
network; joining a contract the preview did not deploy fails there);
moonproof's TypeScript tests in a preview worker (they still run in the host;
`previewTests`, kit phase 5, runs kadena-rs's there);
`import.meta.glob` with `query` is dropped by Vite 8's bundled dev mode, so
moonproof reads the host packages through a plugin's virtual module.

kadena-rs (`playground/src/preview/adapter.ts`): host packages are every
`@pact-toolbox/*` browser package as built in the repository, fetched from
`host-packages/` (the runtime's wasm among them, pinned to its `/@npm/` file).
`/chainweb/` is a route to the session worker's `local`, `send`, `poll` and
`listen`, so the unmodified `@pact-toolbox/wasm` client runs against the
preview origin; `/dev/events` streams the playground's deploys as `pact dev`
does, as a long poll (a route answers a whole body) that EventSource
reconnects to with `retry: 0` and `Last-Event-ID`.
`virtual:pact-toolbox/network` names the preview origin for the local network
and the chosen node otherwise (a `pact dev` node is reached directly). The
wallet provider announces a Kadena provider as an extension does, each request
a `wallet.request` service answered by a `createDevWalletProvider` per page
load, its approvals drawn in the playground; a provider that accepts its own
updates turns a change of network or accounts into `res_networkChange` and
`res_accountChange`. A page's first request waits until the wallet holds the
network's dev accounts, which fixed reconnecting right after a reload. Two
generic gaps closed in barq on the way: a TypeScript module's `./App.js`
import resolves to `App.tsx`, and an Rsbuild project with no `index.html` gets
Rsbuild's default page. Measured: the React + Vite, vanilla and React +
Rsbuild scaffolds connect, sign, send and read back against the in-browser
node, and React + Vite against `pact dev` too; in a production build the
React + Vite one does the same from the frame and from a tab of its own, its
logs and an uncaught error reach the Console with mapped stacks and the
overlay, an edit refreshes in place with the wallet connected, and a reload of
the playground reconnects it.
The Next.js scaffold does not run: its App Router needs Next's own runtime
(server layouts, `metadata`, `next/*`). A send from the preview to a remote
node goes there directly, so the playground's Transactions panel no longer
records it.

### 3.7 Network, node and wallet bridging

The current bridge shares JavaScript objects with the preview through
`window.parent` (`PreviewPane.tsx:337-401`, moonproof's globals). That is
what forces a same-origin `srcdoc`, breaks a new tab, and causes the
second React. Replace it with three generic bridges an adapter fills in.

```ts
interface PreviewAdapter {
  entry?: (files: Files) => string | undefined;   // when there is no index.html
  packages?: Readonly<Record<string, HostPackage>>; // served into the import map
  routes?: readonly {
    prefix: string;                               // "/chainweb/", "/contracts/"
    handle: (request: Request) => Promise<Response>;
  }[];
  services?: Readonly<Record<string, (args: unknown, ctx: PreviewContext) => Promise<unknown>>>;
  providers?: readonly string[];                  // scripts run before the app: wallet providers
  env?: (ctx: PreviewContext) => Readonly<Record<string, string>>;  // virtual:... modules, import.meta.env
}
```

- `routes`: the service worker sees every request the app makes to its
  own origin, from any client (`fetch`, XHR, a library's own HTTP). A
  route sends it to the host. Kadena's in-browser node is then a URL on
  the preview origin: `/chainweb/0.0/development/chain/0/pact/api/v1/local`
  reaches the session worker as `pact dev`'s node would, and the real,
  unmodified `@pact-toolbox/wasm` client runs inside the preview. Today's
  `makeBridgedFetch` (`PreviewPane.tsx:50-127`) becomes this route
  handler. Remote nodes are fetched directly, as now.
- `services`: request and response RPC over the session port, for what
  is not HTTP (Midnight's simulator calls, `onDeployed` events from the
  host's deploys).
- `providers`: scripts the hook runs before the app. Kadena's provider
  sets `window.kadena` and answers `kadena:requestProvider`; each request
  is a service call, and the approval UI stays in the host, where it is
  today and where a preview cannot spoof it. Midnight does the same for
  its provider. Extension wallets (Ecko) inject into the preview page
  themselves when it has a real URL, which `srcdoc` prevents today.
- The service worker records every request and response (method, URL,
  status, timing, size, which route answered) and posts them as
  `network` events, which gives a Network panel later at little cost and
  shows node calls beside the logs now.
- Storage: the preview origin's `localStorage` and IndexedDB are the
  app's own and never the playground's. "Clear site data" and "reload
  with fresh storage" are preview actions.

### 3.8 Preview chrome

The frame's bar becomes a small browser: back, forward, reload, an
editable address (the route, `/about`), a device size picker
(responsive, 390, 768, 1280), "open in new tab", hard reload, clear site
data, and a status (building, running, N errors). All of it from arc
parts and section 4's rules.

### 3.9 How domain apps plug in

- kadena-rs: `packages` maps the `@pact-toolbox/*` dist builds (wasm
  included, served raw); `routes` maps `/chainweb/` to the session worker
  (local, send, poll, listen); `env` generates
  `virtual:pact-toolbox/network` with the preview origin as the node URL
  and the playground's chains, namespace and accounts; `providers`
  installs the dev wallet provider; `services` carries `onDeployed`.
  TypeScript tests run in a worker of the preview origin through the same
  transforms, so their logs reach the Console with a `tests` context and
  they cannot touch the host.
- moonproof: the preview becomes a real frame. `packages` maps
  `@moonproof/node`, `@moonproof/sdk`, `@moonproof/react` and
  `@moonproof/wallet-ui` to thin modules whose state-changing calls are
  `services` into the host simulator, so the ledger, receipts and trace
  panels stay the host's. `routes` serves `/contracts/<name>/...`
  artifacts from the workspace or the host build (today a Vite
  middleware in `vite.config.ts`). Remote indexer and proof server calls
  go out directly, and its wallet provider is a `providers` script.
- Both: the Pact and Compact wasm language and session workers are
  unchanged; only the preview's access to them changes.

## 4. Design quality

### 4.1 The bar, measured

Same viewport, 1440x900, light kadena-rs against vscode.dev and
StackBlitz: `shots/compare-kadena-vscode-stackblitz-1440.png`. Computed
styles read from the live pages:

- vscode.dev: one UI family at 13px with 11px uppercase section and panel
  labels and 12px status text. Title bar 35px, activity bar 44px wide
  with 36px items, side bar title 32px, editor tabs 31px in a 32px strip,
  panel tab strip 32px, buttons 26px, status items 24px. Chrome has no
  radius; controls one small radius.
- kadena-rs (`c8a1151` dist, before phase 1): nine text sizes in use
  (10, 11, 11.5, 12, 12.8, 13, 14, 16, 18 px, across sans and mono), six
  radius values on controls (0, 3, 3.6, 4.8, 6 px and split pills), eight
  button heights (20, 21, 22, 25, 26, 28, 29, 32 px). The title bar mixes
  28px pills of radius 6 with 25px buttons of radius 4.8 and a filled
  primary Run. Panel tabs are 21px rounded pills rather than VS Code's
  line tabs. Activity buttons are 29px with radius 6 in a 36px bar.
- moonproof: the same frame with its own spacing (`20-moon-initial.png`),
  title bar 18px icons beside 13px ones, a filled accent Preview button,
  mixed table and card styles in one panel.

The numbers, not taste, are the finding: a VS Code-grade surface uses
about four sizes, two radii and three control heights, and the playground
uses two to three times that.

### 4.2 Checklist every barq component meets

Each item is checkable by a test or a lint (4.3).

- Density: list, tree, table and console rows 22px; chrome controls 24px
  (`xs`), dialog controls 28px; bars 35px; status bar 24px (UX-FINDINGS
  4). No other control heights.
- Spacing: a 4px grid from tokens only; inline padding 8 or 12px in
  rows and bars.
- Typography: the IDE scale (13px UI, 12px secondary, 11px uppercase
  labels at 600, mono 12px in logs and values, 13px in editors). At most
  four sizes on one screen; weights 400 and 600 only.
- Radius: 0 for chrome (bars, tabs, panels, rows), one control radius,
  one overlay radius. No two radii in one bar.
- Colour: tokens only; one accent per app; tone colours only for status;
  no grey filled default buttons; primary fill reserved for the one
  primary action of a view.
- Focus: visible ring from the focus token on every interactive element,
  inset inside dense rows; one Tab stop per toolbar with arrows inside;
  F6 between parts.
- States: hover, pressed, selected, current, disabled and busy defined
  for each interactive component; selection flat and full width.
- Motion: 120ms or less, reduced motion respected, no motion that moves
  layout.
- Icons: lucide only, 16px in bars, 14px in rows, one stroke width;
  every icon-only control has a label and a tooltip with its key.
- Empty, loading and error states: every panel and view has all three
  through arc's empty-state part; loading shows nothing for the first
  300ms, then a skeleton of the final layout; errors name the cause and
  offer the action that fixes it.
- Keyboard: every action is a command in the palette with its binding;
  Escape closes the innermost layer; lists move by arrow keys; the
  console clears with `Ctrl+L` and recalls history with the arrows.
- Text: sentence case; truncation always carries the full text as a
  title.

### 4.3 Enforcement

- Visual regression in the gallery: every `arc-gallery` example rendered
  at a fixed viewport, light and dark, compact density, captured through
  ferridriver and compared to baselines kept in the repository; a change
  that moves pixels fails until the baseline is accepted in the same
  commit. Runs in barq's `just ready`.
- A computed-style census, the measurement of 4.1 made a test: render a
  page (each gallery group, and each playground at 1440x900 in its
  states: empty, project open, preview running, console with entries,
  error overlay) and assert the distinct font sizes, radii and control
  heights stay within the checklist's sets. It catches drift that pixel
  baselines accept one change at a time.
- Design lint in `barq check`: the compiler already reads every style
  call (`strictCss`, `arc-workbench/src/strict-css.test.ts`). New rules,
  each a BARQ code: a literal font size, radius, colour or spacing that
  is not a token; spacing off the 4px grid; an inline `style` attribute
  in app code (moonproof has about 150); an icon size outside the set;
  an icon-only button without a label.
- A playground screenshot suite in kadena-rs and moonproof (the same
  states as the census), so an app's own pages meet the bar and not only
  barq's parts.

### 4.4 Built in phase 6, barq's side

Measured at 1440x900 with ferridriver, the gallery's composed playground
(`/composed?solo=toy-playground`, `data-scale="ide"`) beside vscode.dev
(an untitled file, the panel open), with `visual/census.ts`'s rules on both:
text of elements holding their own text, corners on boxes with a fill, an
edge or a control role (pills left out), heights of buttons, fields and
selects outside rows. Screenshots: `shots/phase6/`.

- vscode.dev on 2026-12-05: text 9 (a badge), 11.7, 12 and 13px; corners
  4px on controls and 6, 7 and 8px on its floating parts; controls 20 to
  36px (22 icon actions, 24 status items, 26 buttons, 28 the command
  centre and section headers, 36 activity items). Title bar 35px, side bar
  and panel title 32px, tabs 31px, list rows 22px. Its newest layout counts
  more than the four, two and three of 4.1, which was a hand count.
- The composed playground before: text 11, 12, 12.8 and 14px (with mono
  13), corners 5, 6, 8 and 10px, controls 20, 24, 28 and 36px, the
  playground at 14px because nothing gave it the IDE scale.
- After: text 11, 12 and 13px; one corner, 4px; controls 20 (a log line's
  own links), 24 and 36px (the activity bar). Bars: title 36px, side bar
  header, editor and panel tab strips 36px, console toolbar 32px, status
  bar 24px.

What changed, at the source of each:

- `scale: "ide"` is an editor's chrome, not only its text: it holds the
  grid at 4px whatever the density (compact's 3.6px step put controls at
  21.6 and 25.2px), sets `--radius` to 4px unless the theme names one, and
  collapses ui's corner tokens to one control corner and one overlay corner
  (twice it). ui's components read the tokens (`--radius-md` and so on)
  rather than writing `calc(var(--radius) * 0.8)` each, so a scale can set
  every corner at once; `verify` maps each token to its multiple. arc's
  `radius` steps read the same tokens.
- Small buttons and toggles take `--text-xs` instead of 12.8px, which was
  a fifth size on every screen. `Toggle`, `ToggleGroup` and `NativeSelect`
  gained `xs` (24px), and every control in a workbench bar is `xs`: the
  title bar, the panels, the explorer, the REPL, the run log, test results,
  the console's filters and toggles, the preview's device picker, the
  composition's title bar. Dialog controls stay `sm`.
- `control.bare` inherited the font through the `font` shorthand, which
  kept 16px against `type.meta`'s 12px (`PipelineSteps`' location link in
  the side bar); it inherits by longhands, and `control.inheritFont` is
  that treatment alone.
- A compact `DataTable` draws 24px rows (40 before: eleven steps of
  compact's smaller one).
- Tree rows stay 24px. vscode.dev's are 22px; 24px is WCAG 2.5.8's least
  target, full-width rows stacked with no gap cannot use its spacing
  exception, and a coarse pointer gets 44px either way. Bars are 36px, nine
  steps of the grid, beside vscode.dev's 35 and 32.
- The gallery's warnings: every page hydrated cold because `<HeadContent />`
  took the server's `#barq-css` by id instead of claiming it, and left out
  the `#barq-css-atoms` element `@barqjs/css` empties in dev, so the shell's
  next tag met a `<style>`. That was the `__root` mismatch. The
  `BLOCK_EVALUATED_TWICE` on the workbench and bridges pages came from the
  rebuild that followed, and from `DocumentArea` building its editor's
  actions in a memo ahead of the tab strip, which claimed nodes out of
  order. Both hydrate in place now, each with a test.

Enforcement, as built:

- Baselines (decision 11): `packages/arc-gallery/visual/`, a ferridriver
  suite. Each part renders alone through the gallery's `?solo=<example>`
  (the demo without the shell, filling the window when it is a whole
  playground): the workbench frame and parts, problems, test results,
  check results, status bar, run log, contract surface, workspace search,
  context pickers, the empty, loading and failed states, the console log,
  the wallet parts, the QR code and the composed playground, light and
  dark, 30 images under `visual/baselines/darwin/`. Console timestamps and
  preview frames are masked, the dev server's diagnostics pill is hidden, and
  a capture waits until two readings of the layout a quarter second apart
  agree, since tables and logs measure their columns after they mount.
  `bun run visual` fails on any change, `bun run visual:update` accepts it
  in the same commit. Baselines are per platform, since text renders
  differently on Linux.
- Census: `visual/census.spec.ts` renders the composed playground, light
  and dark, and fails above four text sizes, two corners or three control
  heights, naming where each value was first seen.
- `barq check`: BARQ036 (a fixed `style` attribute on an element), BARQ037
  (a font size as a length rather than a token), BARQ038 (a literal colour),
  BARQ039 (a bare `<button>`, `<input>`, `<select>` or `<textarea>` where a
  component exists). Off by default, since a design system is made of what
  they report; an app turns them on in `package.json` under
  `barq.check.levels`, or `--level BARQ036=error`. With all four on, the
  gallery reports 6, 1, 1 and 1; arc 2, 4, 8 and 99.

Wallet parts' weight (kadena-rs `wallet-ui` production entry, gzip -9):
804 KB raw and 194 KB gzip in one file before. Now `ContextPicker`'s filter
and list (the command and combobox code) load when the picker opens,
started on hover or focus; `quickPick`'s dialog when it first asks; the
`ResponsiveOverlay` sheet only when it draws one (a phone, a finger); the QR
encoder with the first code. First load 728 KB raw, 181 KB gzip, with
16.8 KB and 7.1 KB gzip on demand. moonproof's, built read-only from its
moving source: 198 KB before, 184 KB after. The rest of the first load is
mostly arc's own components and the inlined stylesheet (about 25 KB gzip),
which the lazy parts need inside the shadow root.

What the apps still need:

- Drop their own `radius: "0.375rem"` so the IDE scale's corners apply
  (both themes name it), and keep `scale: "ide"`; compact density no longer
  changes an IDE screen.
- Turn on BARQ036 to BARQ039 in their `package.json` and fix what they
  report (moonproof has about 150 style attributes).
- Their own controls in bars at `xs`, their `StatCard`s and badges out of
  the editor (playground-ui-review.md), and screenshot suites of their own
  states on the same census.
- kadena-rs and moonproof ship `wallet-ui/dist` as a directory now (entry
  and chunks); moonproof's `build.mjs` and tests need kadena-rs's change.

## 5. Phases and cost

Working days for one person, barq first, apps after. Estimates carry an
error of about a fifth.

1. Preview runtime (barq 5; built). Preview origin files, service worker,
   port handover (3.1), session handshake, per-file transforms with inline maps, raw
   assets and MIME types, `VirtualFs` binary files (`read`/`write` of
   `Uint8Array`, IndexedDB persistence, share links that skip or cap
   binaries), idle and gated rebuilds, preview chrome with address,
   devices and new tab. Fixes routing, assets, workers, wasm, isolation,
   new tab and half-typed runs.
2. npm dependencies (barq 4; built). Range resolution, lock file, tarball
   fetch and cache, prebundle, import map, host packages. Fixes versions,
   duplicate React and waterfalls. The esm.sh stopgap instead: 1.
3. Console and errors (barq 5 to 6; built, see 3.6a). Hook for pages and workers, remote
   values and lazy properties, mapped stacks, `LogEntry` and
   `ConsoleLogView` additions, `ValueInspector` kinds and inline mode,
   console prompt, error overlay, Problems from builds, network events.
4. HMR (barq 3, plus 2 for React Fast Refresh; built, see 3.6b). CSS hot swap,
   `import.meta.hot` (accept, dispose, data, invalidate) over the module
   graph, reload as the fallback with the console preserved; Fast Refresh
   with `react-refresh` and a refresh transform loaded only for React
   projects.
5. Domain bridges (kadena-rs 2.5; moonproof 3; barq and moonproof built, see
   3.6c). Routes, services,
   providers, packages and env as in 3.9; tests in a preview worker.
   moonproof's preview moves from the host realm into a frame.
6. Design quality (barq 3 to 4; each app 1). The census, the gallery
   baselines, the lint rules, the app screenshot suites, and the fixes
   the first run of each finds. The IDE scale itself is phase 1's.

Totals: barq 20 to 22 days (22 to 24 with Fast Refresh), kadena-rs 3.5,
moonproof 4.

A cheaper cut that still meets "real apps run and console logs work":
phases 1 and 3 with the esm.sh stopgap (barq 11 to 12, kadena-rs 2.5,
moonproof 3). It leaves full reloads on edit and CDN-resolved packages.

## 6. What this changes in playground-kit.md phase 5

- Phase 5 was barq 5 to 6 days for projects, preview, tests and the
  composition together. Projects (`projectStore`, ZIP, `WorkspacePicker`)
  and `createPlayground` stay in phase 5 as written. Preview and tests
  move out into phases 1 to 5 above.
- Section 13's API changes. `bundleWorkspace` returning one `code`
  string becomes a preview server. Built in phase 1:
  `previewServer({ fs, imports, wasmURL, idleMs })` with `status()`
  (`state`, `revision`, `problems`), `respond(request)`, `build()` and
  `dispose()`; `hostPreview({ server, origin, onLocation })`; and
  `@barqjs/arc-playground/origin` with `servePreviewOrigin()` and
  `previewOriginFiles()`. `adapter` and `bundle()` for export
  come with phase 5. Built in phase 2: the `npm` option (`registry`,
  `cache`, `concurrency`, `fetch`, `packages`), whose entries join
  `imports` in the page's import map; `status().problems` carries
  warnings when `state` is `ready`; and `LOCK_FILE`,
  `indexedDbPackageCache` and `memoryPackageCache`.
  Built in phase 4: `previewServer`'s `refreshURL` and `onUpdate`,
  `PREVIEW_REFRESH`, `PreviewUpdate` and `HotEvent`, and
  `PreviewSession.reloaded`.
  `PreviewFrame`'s `inject={(window) => ...}` goes (it requires a
  same-origin frame) in favour of `adapter: PreviewAdapter` (3.7);
  `onLog` keeps its name with the extended `LogEntry`; `onProblems`
  stays.
- `RuntimeAdapter.preview` in "What each app provides" becomes
  `PreviewAdapter`. `modules` (source strings of virtual modules)
  becomes `packages` and `env`.
- `runTestFile` runs in a worker of the preview origin on the same
  transforms and dependency graph, so tests and preview cannot disagree
  about a module, and test logs reach the Console.
- The composition's bottom panel gains Console beside Problems, Output
  and Runs, fed by the preview session; Output stays the host's own log.
- `ValueInspector`'s additions in item 6 (`bytes`, `inspectJson`,
  `compare`) are joined by the kinds in 3.5; one change, not two.

## 7. Decisions

1. Preview origin. A second origin (recommended): isolation, real URLs,
   new tab, extension wallets. Locally that is a second port or
   `127.0.0.1` beside `localhost`; deployed, a subdomain. The
   alternative, a service worker scoped to a path on the playground's own
   origin, is simpler to host but shares storage and cookies with the
   playground and gives the app the playground's origin.
2. One preview origin or one per project. One origin to start
   (recommended), with "clear site data" when switching projects; per
   project subdomains (StackBlitz) where hosting allows wildcard
   subdomains, later.
3. Bundler. esbuild-wasm (recommended, reasons in 3.2), with
   `@rolldown/browser` revisited when it runs without cross-origin
   isolation.
4. npm dependencies. In-browser resolution and prebundling from the
   registry (recommended), or esm.sh with pinned versions, `external` and
   an import map as a one-day stopgap. WebContainers and Nodebox are out
   on licence.
5. Where the domain SDK runs. Inside the preview as real packages,
   with HTTP routes and service calls to the host (recommended); or, as
   today, objects shared from `window.parent`, which keeps the preview
   same-origin and rules out a new tab and a single React.
6. HMR depth. CSS swap, `import.meta.hot` and a preserved console first
   (recommended), then React Fast Refresh after measuring the refresh
   transform's download (`@swc/wasm-web` is 18 MB unpacked; an oxc wasm
   build is smaller but its thread requirement needs checking). Built with
   Babel's standalone build and React's own plugin, 545 KB gzip; oxc's wasm
   needs shared memory, so a cross-origin isolated host (3.6b).
7. One log view or two. Extend `ConsoleLogView` and `LogEntry`
   (recommended), so Output and Console share one component and one set
   of filters; or a new devtools-only console component.
8. Overlay. Rendered by the host over the frame (recommended), with a
   minimal in-page copy only for a preview in its own tab.
9. Binary files in `VirtualFs`. Supported (recommended), with share
   links carrying text files only and naming what they left out.
10. Rebuild timing. Idle and gated on a clean compile (recommended), with
    "on save" as a setting; today's 120ms per keystroke goes.
11. Visual baselines. In the barq repository, captured by ferridriver
    (recommended, reviewed with the diff); or hosted in ferricheck with
    its visual review flow, which adds an external dependency to barq's
    gate.
12. Scope of the first cut. Phases 1 and 3 with the esm.sh stopgap
    (recommended if the goal is a working preview and console soon,
    barq 11 to 12 days), or phases 1 to 4 for StackBlitz-like behaviour
    on real projects (barq 17 to 18, without Fast Refresh).
