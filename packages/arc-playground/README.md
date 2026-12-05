# @barqjs/arc-playground

A browser playground for `@barqjs/arc`: a workspace's files run as an app on an origin of their own, built one file at a time with esbuild-wasm, behind a browser's bar; its TypeScript tests run in a worker there; its projects are kept in the browser and travel as ZIP archives and links; and `createPlayground` composes all of it with barq's workbench parts around a language and its runtime.

## Installation

```bash
bun add @barqjs/arc-playground
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/arc-workbench @barqjs/aria @barqjs/core @barqjs/css @barqjs/lucide @barqjs/ui @barqjs/web
```

## Quick Start

```tsx
import { PREVIEW_COMPILER, PreviewFrame, previewServer } from "@barqjs/arc-playground";
import { virtualFs } from "@barqjs/arc-workbench";

const origin = "http://127.0.0.1:4701";

const fs = virtualFs({
  "index.html": '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
  src: { "main.tsx": 'document.getElementById("root")!.textContent = "Hello";' },
});
const server = previewServer({ fs, wasmURL: origin + PREVIEW_COMPILER, npm: {} });

<PreviewFrame server={server} origin={origin} />;
```

## The preview origin

The app runs on a second origin, so it has real URLs (routing with `history.pushState`, `new Worker(new URL("./w.ts", import.meta.url))`, `.wasm`, images, opening in a tab of its own) and cannot reach the playground's page, storage or wallet. That origin serves its own few files (its service worker, a page script, a boot page, and the esbuild binary the playground loads from it) and nothing else; its service worker asks the playground for every other request. It asks the playground that framed or opened the page making the request, through that page's own port, so a page can hold any number of `PreviewFrame`s, of one server or several, each with its own console and updates.

In development, start it beside your dev server:

```ts
import { servePreviewOrigin } from "@barqjs/arc-playground/origin";

const origin = await servePreviewOrigin(); // http://127.0.0.1:<free port>
```

Deployed, write `previewOriginFiles()` to the root of a subdomain that answers `preview.html` for every path that is not a file.

## What is served

- `index.html` is the project's own, with the preview's page script and the import map put first. A page address with no file answers `index.html`.
- Each code file (`.ts`, `.tsx`, `.js`, `.jsx`) is compiled on its own with an inline source map; its imports point at the URLs they are served from, bare ones through `imports`.
- A module import of any other file gives its URL; `?raw` gives its text and `?url` its URL. `.css` adds a `<style>`, `.module.css` its scoped classes, `.json` its value.
- Anything else, binary files included, is served as it is with its type.

A change rebuilds once typing pauses (`idleMs`, 300 by default). A build in which a file does not compile is not served: the page keeps the last one that did, and `server.status().problems` says why.

## Console and errors

The page script, and the script every worker loads first, hook the console of the page and of each worker it starts. Module, classic, nested and blob workers are all covered, and each sends to the playground over a port of its own:

- Every `console` method, with the browser's semantics: format specifiers (`%c` drawn in arc's tones), groups, `count`, `time`, `table`, `assert`, `trace`, `dir`. The browser's own devtools still get every call.
- Uncaught errors, import-time errors of a dependency, unhandled rejections and failed loads.
- Objects as handles, previewed one level deep and read when a line is opened, so what is opened is the value as it is now; handles are let go when the console is cleared.
- Stacks traced through each module's inline source map to the workspace's file and line; frames in npm packages are library frames, folded.

```tsx
const log = previewConsole({ server, origin });

<PreviewFrame server={server} origin={origin} console={log} onOpenLocation={reveal} />
<PreviewConsoleView console={log} onOpenLocation={reveal} height="100%" flush />
```

`PreviewConsoleView` is a `ConsoleLogView` with levels, a text filter (`-word`, `/regex/`), a context picker (the page, each worker, the build, the network), repeat counts, timestamps, preserve log (lines are cleared on reload otherwise), Ctrl+L, links that open the editor, and a prompt that runs in the page or the worker picked. `PreviewFrame` draws the build's errors and the page's uncaught errors over the page; a preview opened in its own tab draws its own. `log.network()` lists every request the preview made, `/@deps/` and `/@npm/` ones marked.

## npm packages

With `npm`, a bare import is installed from the registry the way `npm install` would, in the browser:

- Each import resolves against the project's `package.json` (any dependency field) to the version npm would pick: `latest` when it is in range, else the highest version in range. A peer dependency is the project's own copy, so a library and the app share one React; a peer pinned outside a library's range is a warning.
- The versions are written to `.playground/lock.json`, and a lock already there is honoured while its versions fill the ranges, so a shared project resolves the same everywhere. Changing a range re-resolves that package and recompiles only the modules importing it.
- `exports` resolve with the `browser`, `module`, `development` and `import` (or `require`) conditions; the `browser` field swaps or removes files; a Node module a package imports is empty.
- The app's imports are prebundled together with esbuild, CommonJS converted with its named exports, into one module per import (`/@deps/date-fns@3.6.0/index.js`) and the chunks they share. A package's CSS, fonts and `.wasm` are served as they are (`/@npm/<name>@<version>/<file>`).
- Tarballs, registry metadata and prebundles are kept in IndexedDB (`cache`), so a project opened again with its lock needs no network.
- A package or version the registry does not have is a problem at the import; a failure below the project's own dependencies is a problem on its line of `package.json`.

```ts
previewServer({
  fs,
  wasmURL,
  npm: {
    registry: "https://registry.npmjs.org", // or a mirror
    concurrency: 6,
    packages: { "@acme/sdk": sdkFiles }, // provided by the host, never fetched
  },
});
```

npm documents no request rate for its registry, only `429` answers and acceptable use, and sends no quota headers. Requests go `concurrency` at a time; a `429` or `5xx` gateway answer pauses all of them for `Retry-After` (or a doubling backoff) and retries; metadata is reused for its `Cache-Control` max-age, and a tarball is fetched once.

## Tests

Given `tests` (`isTestFile` matches `*.test.ts` and `*.spec.tsx`), the server builds the test files and what they import beside the pages; a test that does not compile is a problem of the tests (`status().tests`) and leaves the pages running. `previewTests` runs a file in a worker of the preview origin, on the same build: the same transforms, npm packages, host packages, routes and `env` modules.

```ts
const server = previewServer({ fs, wasmURL, npm: {}, tests: isTestFile });
const runner = previewTests({ server, origin, console: log });
const tests = workspaceTests({ fs, providers: () => [runner] });
await tests.run(); // every file; tests.run(["src/math.test.ts::add › adds"]) for one
```

- A test imports its runner as `vitest`, `@rstest/core`, `@jest/globals` or `bun:test`: `describe`, `test` and `it` with `.skip`, `.only`, `.todo`, `.each`, `.skipIf`, `.runIf` and `test.extend` fixtures, the four hooks, `expect` with the usual matchers, `.not`, `.resolves`, `.rejects`, asymmetric matchers and `expect.extend`, and `vi.fn` and `vi.spyOn`.
- Each run is a fresh module worker, so nothing a test does reaches the playground or the next run. Its logs reach the Console under `tests`.
- Each test is reported as it starts and ends, with where it is written and, for a failure, the expected and actual values and its stack traced to the workspace's line.
- `services` are calls only the tests make, beside the adapter's: a development key's signature that the preview's own pages must not get.
- `discoverTests` lists a file's suites and tests from its text before it runs, with the ids the runner reports, so a run fills the rows in place. `workspaceTests` reads every provider's files as they change: TypeScript in the preview, a language's own scripts in its engine.

## Projects

```ts
const projects = projectStore("toy-playground");
await projects.save({ id, name: "rates", files: fs.tree() });
projects.list(); // reactive, newest first
await projects.data(id).set("runs", entries); // kept with the project, removed with it
downloadProject("rates", fs.tree());
fs.load(readProjectZip(bytes));
```

Projects live in IndexedDB with their whole tree, binary files as bytes. `projectZip` writes a project under a folder of its name and `readProjectZip` and `readProjectFiles` (a ZIP, a folder, loose files) read text as text and everything else as bytes. `ProjectsDialog` is New (a template or an example), Saved (open, rename, duplicate, download, delete; the project open now downloads or shares) and Import.

## A whole playground

```tsx
const playground = createPlayground({
  id: "toy-playground",
  language: { monaco, id: "toy", matches: (path) => path.endsWith(".toy"), worker: () => new Worker(...) },
  examples: [{ id: "hello", title: "Hello", files, entry: "main.toy" }],
  templates: [{ id: "empty", label: "Empty", create: async (name) => ({ files: { [`${name}.toy`]: "" } }) }],
  repl: { label: "Toy REPL", prompt: "toy>", evaluate },
  tests: [toyTests],
  preview: { origin, adapter },
  settings,
  onOpen: (project) => restoreState(project.key),
});

<playground.App brand={{ title: "Toy" }} aria-label="Toy playground" views={[...]} panels={[...]} barEnd={<RunButton />} />;
```

`createPlayground` holds the workspace, the open documents, the language client and its sync, the projects and autosave, the tests across providers, the preview (started when the project has a page), the Output log and the standard commands. `App` draws the workbench: Explorer, Search, Tests and Settings views, the editor of workspace files on Monaco (images drawn, other binary files named), Console, REPL, Problems and Output panels, the preview beside the editor, the status bar, the projects dialog and sharing. The app adds its own views, panels, editors, title bar and status bar items, problems and tasks as props. A project opens from a shared link, then the one opened last, then the first example.

## License

MIT
