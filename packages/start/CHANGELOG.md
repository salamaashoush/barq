# @barqjs/start

## 0.2.0-next.6

### Patch Changes

- @barqjs/core@0.2.0-next.6
  - @barqjs/css@0.2.0-next.6
  - @barqjs/server@0.2.0-next.6
  - @barqjs/web@0.2.0-next.6

## 0.2.0-next.5

### Patch Changes

- Updated dependencies [644f73c]
- Updated dependencies [8854bf6]
- Updated dependencies [dbb72bb]
- Updated dependencies [df5a619]
  - @barqjs/core@0.2.0-next.5
  - @barqjs/web@0.2.0-next.5
  - @barqjs/server@0.2.0-next.5
  - @barqjs/css@0.2.0-next.5

## 0.2.0-next.4

### Minor Changes

- 1fbb6e4: `createWebSocketRooms` serves rooms for clients that encrypt end to end, the protocol of Excalidraw's collaboration server on plain WebSockets, through `upgradeWebSocket`.

  - Peers join a room by id and hear who is first, who joined and who is in; broadcasts go to the rest of the room, volatile ones skip a peer that is behind.
  - Follow rooms: a peer hears who follows it, and its broadcasts to its followers reach them alone.
  - A room keeps its files and one stored state in memory, as the bytes it was sent, within size caps; a state is saved over the revision it was read at or answered with the newer one. A room nobody is in goes after `emptyRoomTtlMs`.

### Patch Changes

- 878427f: Split specialized Arc suites into opt-in packages, add `@barqjs/rsbuild`, polish overlay scroll performance and UI/Arc primitives, and enable subpath static prerendering.

  - Split `@barqjs/arc`'s heavy domain suites into 7 dedicated packages (`@barqjs/arc-charts`, `@barqjs/arc-chat`, `@barqjs/arc-code`, `@barqjs/arc-editor`, `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, `@barqjs/arc-workbench`) with complete npm-ready READMEs.
  - Added `@barqjs/rsbuild` for Rspack/Rsbuild apps alongside `@barqjs/vite` (including Vite 8 bundled dev and Vitest isolation fixes).
  - Fixed `@barqjs/start` `prerender()` subpath `base` handling and link crawling so apps prerender cleanly under subpaths (e.g. GitHub Pages `/<repo>/`).
  - Improved `@barqjs/aria` overlay positioning and scroll responsiveness, `@barqjs/ui` primitives/RTL/a11y, `@barqjs/arc` editor/chat/code/workbench polish, and `@barqjs/compiler` conditional JSX & CSS optimizations.

- e82bd6c: `@barqjs/start` takes WebSocket upgrades on routes (`upgradeWebSocket`, crossws's hooks) in dev, preview and the built server, relays to another server with `proxyRequest`, sets response headers by path (`server.headers`, static files included), and runs `server.setup` modules at start with a close hook. The built `serve.js` picks srvx's and crossws's adapters when the process starts, so one build runs on Bun, Node and Deno, and `server.target` is gone.

  `@barqjs/router` adds `createServerEntry(handler, around)`, code around every request including server functions and upgrades, and the page handler's `nonce` takes a function for a fresh nonce per request.

  `@barqjs/primitives` adds `eventSource` for server-sent events, and `websocket` now moves to a new URL when a reactive one changes.

  `@barqjs/ui` is published as the base of `@barqjs/arc`, barq's design system: a theme with tones, surface, code, motion and stacking tokens and app brand tokens, and its first components, `PageHeader`, `Status` and `confirm()`.

- Updated dependencies [59a9e79]
- Updated dependencies [878427f]
- Updated dependencies [0a43dbe]
- Updated dependencies [0968d16]
- Updated dependencies [ec06e14]
- Updated dependencies [7847b93]
- Updated dependencies [f265cd9]
- Updated dependencies [3f6aa6d]
- Updated dependencies [b6342be]
  - @barqjs/web@0.2.0-next.4
  - @barqjs/core@0.2.0-next.4
  - @barqjs/css@0.2.0-next.4
  - @barqjs/server@0.2.0-next.4

## 0.2.0-next.3

### Patch Changes

- Updated dependencies [28c1c5a]
- Updated dependencies [66de74c]
  - @barqjs/core@0.2.0-next.3
  - @barqjs/server@0.2.0-next.3
  - @barqjs/web@0.2.0-next.3
  - @barqjs/css@0.2.0-next.3

## 0.2.0-next.2

### Patch Changes

- Updated dependencies [9685c39]
  - @barqjs/core@0.2.0-next.2
  - @barqjs/server@0.2.0-next.2
  - @barqjs/web@0.2.0-next.2
  - @barqjs/css@0.2.0-next.2

## 0.2.0-next.1

### Patch Changes

- Updated dependencies [1bba6c8]
  - @barqjs/core@0.2.0-next.1
  - @barqjs/server@0.2.0-next.1
  - @barqjs/web@0.2.0-next.1
  - @barqjs/css@0.2.0-next.1

## 0.2.0-next.0

### Patch Changes

- Updated dependencies [05c6d38]
  - @barqjs/core@0.2.0-next.0
  - @barqjs/server@0.2.0-next.0
  - @barqjs/web@0.2.0-next.0
  - @barqjs/css@0.2.0-next.0
