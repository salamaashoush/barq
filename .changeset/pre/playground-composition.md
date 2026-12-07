---
"@barqjs/arc-playground": minor
"@barqjs/arc-code": patch
"@barqjs/arc-workbench": minor
---

`@barqjs/arc-playground` runs a workspace's TypeScript tests in a worker of the preview origin (`previewServer`'s `tests`, `isTestFile`, `previewTests`, `discoverTests`, `workspaceTests`), keeps projects in the browser (`projectStore`, `projectZip`, `readProjectZip`, `readProjectFiles`, `downloadProject`, `ProjectsDialog`), and composes a whole playground with `createPlayground`. `hostPreview` takes `owns`, so several hosts serve one window, and `services` for its own pages; `previewConsole` attaches a tests session under a `tests` context.

Its npm install leaves an optional peer that neither the project nor the host provides uninstalled, so importing it fails as Node's would and a package's fallback takes over, and a project with no `package.json` gets no lock file for the host packages its adapter imports.

`@barqjs/arc-code`'s `portTransport` is in its CodeMirror-free `./language` entry as well as the main one.

`@barqjs/arc-workbench` adds `treeOfPaths`, a tree from files by their paths. Its `TestResults` stacks its result under the tree when its own width is narrow, as in a side bar, rather than when the page is.
