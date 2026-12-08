# @barqjs/rsbuild

## 0.2.0-next.6

### Patch Changes

- @barqjs/compiler@0.2.0-next.6
  - @barqjs/router@0.2.0-next.6
  - @barqjs/start@0.2.0-next.6

## 0.2.0-next.5

### Patch Changes

- Updated dependencies [2056317]
- Updated dependencies [61a35bc]
- Updated dependencies [d3d0939]
- Updated dependencies [c3d7f1f]
- Updated dependencies [644f73c]
  - @barqjs/compiler@0.2.0-next.5
  - @barqjs/router@0.2.0-next.5
  - @barqjs/start@0.2.0-next.5

## 0.2.0-next.4

### Minor Changes

- 878427f: Split specialized Arc suites into opt-in packages, add `@barqjs/rsbuild`, polish overlay scroll performance and UI/Arc primitives, and enable subpath static prerendering.

  - Split `@barqjs/arc`'s heavy domain suites into 7 dedicated packages (`@barqjs/arc-charts`, `@barqjs/arc-chat`, `@barqjs/arc-code`, `@barqjs/arc-editor`, `@barqjs/arc-monaco`, `@barqjs/arc-terminal`, `@barqjs/arc-workbench`) with complete npm-ready READMEs.
  - Added `@barqjs/rsbuild` for Rspack/Rsbuild apps alongside `@barqjs/vite` (including Vite 8 bundled dev and Vitest isolation fixes).
  - Fixed `@barqjs/start` `prerender()` subpath `base` handling and link crawling so apps prerender cleanly under subpaths (e.g. GitHub Pages `/<repo>/`).
  - Improved `@barqjs/aria` overlay positioning and scroll responsiveness, `@barqjs/ui` primitives/RTL/a11y, `@barqjs/arc` editor/chat/code/workbench polish, and `@barqjs/compiler` conditional JSX & CSS optimizations.

### Patch Changes

- Updated dependencies [878427f]
- Updated dependencies [048ed75]
- Updated dependencies [bb3630d]
- Updated dependencies [a29585c]
- Updated dependencies [0968d16]
- Updated dependencies [7847b93]
- Updated dependencies [f265cd9]
- Updated dependencies [644ccc8]
- Updated dependencies [3f6aa6d]
- Updated dependencies [b6342be]
- Updated dependencies [1fbb6e4]
- Updated dependencies [e82bd6c]
  - @barqjs/compiler@0.2.0-next.4
  - @barqjs/router@0.2.0-next.4
  - @barqjs/start@0.2.0-next.4
