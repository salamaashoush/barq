# @barqjs/arc-chat

## 0.2.0-next.6

### Patch Changes

- @barqjs/arc@0.2.0-next.6
  - @barqjs/arc-editor@0.2.0-next.6
  - @barqjs/aria@0.2.0-next.6
  - @barqjs/core@0.2.0-next.6
  - @barqjs/css@0.2.0-next.6
  - @barqjs/db@0.2.0-next.6
  - @barqjs/lexical@0.2.0-next.6
  - @barqjs/lucide@0.2.0-next.6
  - @barqjs/primitives@0.2.0-next.6
  - @barqjs/ui@0.2.0-next.6
  - @barqjs/web@0.2.0-next.6

## 0.2.0-next.5

### Patch Changes

- 42a98b6: What stops under `prefers-reduced-motion: reduce` also stops under `data-motion="reduced"` on the root element, so a page with no system setting to read (a kiosk) can turn motion off. ui adds the condition `on.reducedMotionRoot` beside `on.reducedMotion`; a style of an app's own that stops motion writes both.
- 644f73c: `@barqjs/compiler` gives a Block whose body chooses (`x ? <b /> : undefined`, `x && <b />`, a list of such parts) a presence probe, and `@barqjs/core`'s `children().isEmpty()` answers from it without building the part. A wrapper chosen from the answer is therefore built before the part, in the order a hydrating page claims the server's nodes, so `Given` and `isEmpty()` work in server-rendered components and not only in overlays.

  Components across `@barqjs/arc`, `@barqjs/arc-workbench`, `@barqjs/arc-chat`, `@barqjs/arc-charts` and `@barqjs/arc-editor` that tested a part against `undefined` now ask whether it draws, so a part given conditionally and absent no longer leaves an empty header, footer, actions row or slot, and a default label or empty state shows in its place.

- Updated dependencies [7b606f1]
- Updated dependencies [70f2bb2]
- Updated dependencies [c028ed9]
- Updated dependencies [cfd6f02]
- Updated dependencies [b82ec80]
- Updated dependencies [b924f3c]
- Updated dependencies [91d10e2]
- Updated dependencies [977ee39]
- Updated dependencies [6e7c0ef]
- Updated dependencies [91595ca]
- Updated dependencies [8a86ee1]
- Updated dependencies [d070715]
- Updated dependencies [62a71e5]
- Updated dependencies [ff120c7]
- Updated dependencies [e20e096]
- Updated dependencies [42a98b6]
- Updated dependencies [aa9e93c]
- Updated dependencies [c3d7f1f]
- Updated dependencies [644f73c]
- Updated dependencies [8a715d2]
- Updated dependencies [d01eac6]
- Updated dependencies [8854bf6]
- Updated dependencies [45a9f2a]
- Updated dependencies [ca20266]
- Updated dependencies [06b3118]
- Updated dependencies [09a4957]
- Updated dependencies [05dd31d]
- Updated dependencies [db9a5e7]
- Updated dependencies [41b9864]
- Updated dependencies [95c41e6]
- Updated dependencies [0a1b953]
- Updated dependencies [dbb72bb]
- Updated dependencies [518f488]
- Updated dependencies [8e3e207]
- Updated dependencies [19fdc87]
- Updated dependencies [858e6ec]
- Updated dependencies [6e7c0ef]
- Updated dependencies [1cbd474]
- Updated dependencies [fbe1adb]
- Updated dependencies [108290b]
- Updated dependencies [6e7c0ef]
- Updated dependencies [154b2ac]
- Updated dependencies [f0cdc1e]
- Updated dependencies [df5a619]
- Updated dependencies [e198d5f]
  - @barqjs/arc@0.2.0-next.5
  - @barqjs/ui@0.2.0-next.5
  - @barqjs/aria@0.2.0-next.5
  - @barqjs/primitives@0.2.0-next.5
  - @barqjs/lucide@0.2.0-next.5
  - @barqjs/lexical@0.2.0-next.5
  - @barqjs/core@0.2.0-next.5
  - @barqjs/arc-editor@0.2.0-next.5
  - @barqjs/web@0.2.0-next.5
  - @barqjs/db@0.2.0-next.5
  - @barqjs/css@0.2.0-next.5

## 0.2.0-next.4

### Minor Changes

- 878427f: Split specialized Arc suites into opt-in packages, add `@barqjs/rsbuild`, polish overlay scroll performance and UI/Arc primitives, and enable subpath static prerendering.

  - Split `@barqjs/arc`'s heavy domain suites into 7 dedicated packages (`@barqjs/arc-charts`, `@barqjs/arc-chat`, `@barqjs/arc-code`, `@barqjs/arc-editor`, `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, `@barqjs/arc-workbench`) with complete npm-ready READMEs.
  - Added `@barqjs/rsbuild` for Rspack/Rsbuild apps alongside `@barqjs/vite` (including Vite 8 bundled dev and Vitest isolation fixes).
  - Fixed `@barqjs/start` `prerender()` subpath `base` handling and link crawling so apps prerender cleanly under subpaths (e.g. GitHub Pages `/<repo>/`).
  - Improved `@barqjs/aria` overlay positioning and scroll responsiveness, `@barqjs/ui` primitives/RTL/a11y, `@barqjs/arc` editor/chat/code/workbench polish, and `@barqjs/compiler` conditional JSX & CSS optimizations.

### Patch Changes

- Updated dependencies [6e8bbc2]
- Updated dependencies [c67406a]
- Updated dependencies [47fd28a]
- Updated dependencies [4d59c06]
- Updated dependencies [989b03f]
- Updated dependencies [c001c9a]
- Updated dependencies [41567c2]
- Updated dependencies [12d8d9e]
- Updated dependencies [59a9e79]
- Updated dependencies [97a6789]
- Updated dependencies [95bbb85]
- Updated dependencies [e0d4f09]
- Updated dependencies [220d907]
- Updated dependencies [9b4fbea]
- Updated dependencies [6d04722]
- Updated dependencies [574d694]
- Updated dependencies [eb64d85]
- Updated dependencies [b37e244]
- Updated dependencies [4d3bed4]
- Updated dependencies [c906e09]
- Updated dependencies [3e86dc3]
- Updated dependencies [878427f]
- Updated dependencies [0464d58]
- Updated dependencies [b6a5593]
- Updated dependencies [0a30c0b]
- Updated dependencies [fe3ed7f]
- Updated dependencies [d2f0fad]
- Updated dependencies [19c99d0]
- Updated dependencies [0a43dbe]
- Updated dependencies [a29585c]
- Updated dependencies [0968d16]
- Updated dependencies [a9cfdab]
- Updated dependencies [ec06e14]
- Updated dependencies [7847b93]
- Updated dependencies [f265cd9]
- Updated dependencies [dfe1e6f]
- Updated dependencies [657a57b]
- Updated dependencies [64ef645]
- Updated dependencies [3f6aa6d]
- Updated dependencies [b6342be]
- Updated dependencies [e82bd6c]
  - @barqjs/arc@0.2.0-next.4
  - @barqjs/ui@0.2.0-next.4
  - @barqjs/lexical@0.2.0-next.4
  - @barqjs/aria@0.2.0-next.4
  - @barqjs/primitives@0.2.0-next.4
  - @barqjs/web@0.2.0-next.4
  - @barqjs/arc-editor@0.2.0-next.4
  - @barqjs/core@0.2.0-next.4
  - @barqjs/css@0.2.0-next.4
  - @barqjs/db@0.2.0-next.4
  - @barqjs/lucide@0.2.0-next.4
