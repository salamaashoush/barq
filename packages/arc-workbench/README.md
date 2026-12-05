# @barqjs/arc-workbench

IDE, playground, and developer-tool chrome for `@barqjs/arc`: `Workbench`, `ActivityBar`, `DocumentArea`, `Pane`, `FileExplorer`, `virtualFs`, `Repl`, `ProblemsPanel`, `TestResults`, `CheckResults`, `AssertionList`, `PipelineSteps`, `StackTrace`, `ConsoleLogView`, `OutlineView`, and `StatusBar`.

Every panel is language- and tool-agnostic. Source locations use `@barqjs/arc`'s 1-based `SourceLocation` (`uri`, `line`, `column`), so clicking a diagnostic, failed test, or check calls `onSelect` and lets your app switch tabs or scroll whichever editor you choose (`@barqjs/arc-code` or `@barqjs/arc-monaco`). Pass `flush` on panels placed inside splits or tabs to remove outer borders and keep the workbench reading as one surface.

## Installation

```bash
bun add @barqjs/arc-workbench
# or
npm install @barqjs/arc-workbench
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/arc-code @barqjs/aria @barqjs/core @barqjs/css @barqjs/lucide @barqjs/primitives @barqjs/ui @barqjs/web
```

`@barqjs/arc-code` owns the language types the workbench shares with both language clients, highlights the `Repl`, and draws `TestResults`' expected and actual values as a `CodeDiff`, loaded with the first failure that has them.

## Quick Start

```tsx
import { createSignal } from "@barqjs/core";
import {
  ConsoleLogView,
  DocumentArea,
  FileExplorer,
  StatusBar,
  Workbench,
  openDocuments,
  virtualFs,
  type LogEntry,
} from "@barqjs/arc-workbench";
import { CodeEditor } from "@barqjs/arc-code";
import { Files } from "@barqjs/lucide/icons/files";

const fs = virtualFs({ src: { "main.ts": 'export const greeting = "hello";\n' } });

export function MiniPlayground() {
  const docs = openDocuments({ fs, initial: ["src/main.ts"] });
  const [log] = createSignal<LogEntry[]>([]);
  return (
    <Workbench
      brand={{ title: "Mini" }}
      palette
      storageKey="mini-playground"
      views={[
        {
          id: "files",
          label: "Explorer",
          icon: <Files />,
          keys: "mod+shift+e",
          content: () => <FileExplorer fs={fs} activePath={docs.active()} onOpen={docs.open} />,
        },
      ]}
      panels={[{ id: "output", label: "Output", content: () => <ConsoleLogView entries={log()} height="100%" /> }]}
      status={<StatusBar language="TypeScript" />}
    >
      <DocumentArea
        aria-label="Open files"
        documents={docs}
        editors={[
          {
            id: "file",
            matches: (id) => docs.isFile(id),
            render: (doc) => <CodeEditor label={doc.id} value={fs.read(doc.id) ?? ""} onChange={(text) => fs.write(doc.id, text)} />,
          },
        ]}
      />
    </Workbench>
  );
}
```

## Components & Capabilities

### Layout & Chrome

- **`Workbench`**: Full-screen (`fill="viewport"`) or embedded (`fill="parent"`) application shell with a top bar (`<header>`), bottom `status` (`<footer>` holding a `StatusBar`), and the editor area between. Its parts are data: `views` (an activity bar and a side bar whose views mount when first shown), `panels` (tabs under the editor with counts, each panel's `actions`, maximise and close), and an `aside` beside the editor (a preview). Every part folds by its divider, Mod+B, Mod+J and the View commands it registers through `useCommands`; F6 and Shift+F6 move between the parts. `storageKey` keeps sizes, the shown view and panel and what is folded; `handle` gives a `WorkbenchHandle` to move the layout from outside. `brand`, `project`, `palette` (a command menu and its trigger in the middle), `barStart` and `barEnd` compose the standard title bar; `bar` replaces it. As the bar narrows, the palette's trigger narrows first, to its icon, then the items at the end and then at the start go behind a More button, so nothing draws over anything else. With `storageKey` the workbench also keeps a record of its parts' sizes and colours as the page is left, which `@barqjs/vite`'s `boot` draws the next visit's first frame from. Without parts it renders its children as before.
- **`ActivityBar`**: The column of view buttons, one Tab stop with arrows, the shown view marked along its edge, a view's `badge` counted; for a layout that places it outside `Workbench`.
- **`DocumentArea` & `openDocuments`**: Open documents as editor tabs (`ResponsiveTabs` `variant="editor"`), each shown by the first `DocumentEditor` whose `matches` takes its id: files to a code editor, a page of a module to that page. Editors stay mounted while their tab is open; the shown editor's `actions` sit at the row's end. `openDocuments({ fs })` follows the workspace: a move carries tabs, a removal or a `load` closes them, and `onClose` hears what closed. `open(id, { at, focus, preview })` opens a document at a place (its editor reads `OpenDocument.reveal()`, which `MonacoEditor`'s `reveal` takes) and as a preview tab, in italics, which the next preview replaces until the file is written, its tab pressed twice or it is opened again without `preview`.
- **`Pane`, `PaneHeader`, `PaneSection`, `PaneRow`, & `PaneSummary`**: Composable IDE side bar and drawer building blocks: headers as tall as an editor's tab row on the side bar's own surface, hover-reveal header actions, collapsible sections, and compact summary strips.
- **`StatusBar` & `StatusBarItem`**: Bottom status strip (an item's `tone` leads it with a dot: a network's) showing clickable problem counts, background `tasks` (progress bar or spinner), a language `server` (an item while it starts or after it stopped, its work among the tasks), active `cursor`, `language`, and custom `start`/`end` items. Container queries automatically tuck low-priority items aside on narrow viewports without announcing noisy caret changes to screen readers.

### Files & Workspace State

- **`syncDocuments` & `workspaceProblems`**: A language client kept in step with a workspace (every file of its languages open in the server, writes, moves, removals and loads as they happen) and its diagnostics as `Problem`s, hints included, each at its path in the workspace, for `ProblemsPanel` and `StatusBar`. Both take a `DocumentSync`, which arc-code's `languageClient` and arc-monaco's `monacoLanguageClient` both are.

  ```ts
  syncDocuments(client, fs, { root: "file:///workspace/", languages: { toy: (path) => path.endsWith(".toy") } });
  const problems = workspaceProblems(client, { root: "file:///workspace/" });
  ```

- **`WorkspaceSearch`**: An editor's Search view over a `VirtualFs`: match case, whole word and regular expression toggles in the field (Alt+C, Alt+W, Alt+R), results by file with the match marked, a press that opens the match through `onOpen`, and replace on a match, a file or every match (Mod+Alt+Enter), each written through the file system. `searchPattern`, `matchesIn` and `replaceIn` are its search on their own.
- **`FileExplorer`**: Interactive workspace tree over `virtualFs()` built on `@barqjs/arc`'s `TreeView`. Supports inline New file / New folder creation, `F2` rename with validation, `Delete`/`⌘⌫` deletion with `confirm()`, drag-and-drop moves into folders, context menu (`Shift+F10` / right-click / long-press), `activePath` auto-expansion, `dirtyPaths` indicators, and `onCreate`/`onMove`/`onDelete` hooks. A press opens a file as a preview (`onOpen(path, { preview: true })`); Enter or a double press keeps it, and the arrows only move.
- **`CatalogView`**: A side bar view of what a network or a program holds: nodes from `load(scope)` grouped as the app groups them, `scopes` as a switch (this chain, all chains), children read with `loadChildren` as a node opens, and a search over labels, descriptions and `keywords` that past two letters reads the children it needs (at most `searchLimit`). A press previews a node and Enter or a double press opens it; a `group` folds instead. `revision` reads it again.
- **`SymbolPage`**: The page of one module or contract in an editor's details form: its glyph, title, a muted `meta` line, a `description` and actions, values `pinned` over every tab, its `facts` in an Overview tab, and each `SymbolSection` a tab of members (signature, inferred type, docs, a muted `description`, actions) with the chosen member's `body` beside the list, or `content` the app draws, such as its code or a comparison, and an `aside` column at a tab's end. `empty` stands in for the tabs while it is read.
- **`virtualFs`**: Reactive in-memory filesystem (`list`, `read`, `files`, `toJSON` track changes immediately) with `write`, `mkdir`, `move`, `rename`, `remove`, `load`, typed `VirtualFsError` codes, and path utilities (`parentOf`, `nameOf`, `joinPath`, `isValidName`). Bridges directly into `@barqjs/arc-terminal`'s `virtualFsToShellFS`.

### Execution, Diagnostics & Testing

- **`Repl`**: Interactive read-eval-print console streaming `result`, `stdout`, `stderr`, `error`, and `info` outputs from sync values, promises, or async iterables. Checks multiline completeness with `bracketsBalanced`, persists command history under `storageKey`, supports `Ctrl+C` abort signals and `Ctrl+L` clear, copies transcripts, accepts custom `input` editors, and exposes an imperative `ReplHandle`. `commands` are `:commands` it runs itself, each with its usage in the built-in `:help` (beside `:clear`) and its arguments completed. `complete` offers suggestions at the caret as they are typed and on Tab or Ctrl+Space, ranked by `rankSuggestions`, their docs beside the list and the call's signature over the input; `languageCompletion(client, { uri, languageId })` makes one from a language server, keeping the input as a document of its own. `starters` are chips that run while the transcript is empty, `context` a strip over it, `closePairs` closes brackets as they open, and `ansiStyle` styles what a command prints.
- **`RunLog` & `runLogStore`**: What ran (calls, transactions sent, deploy steps), newest first, with its status, time, kind, where, cost and reference, filtered by status and kind chips and a search; the chosen run opens beside the list with the domain's `detail` and Run again. `runLogStore({ key })` keeps the entries in IndexedDB per project, following a changing key.
- **`TraceView`**: A run's steps nested under what called them, each with its kind, text, value and a duration or cost, a failed one marked; choosing one hands it to `onSelect` to open its source.
- **`ResultTree`**: The one list of results the panels below are built on: status glyphs from `STATUS_GLYPHS`, messages with backtick code drawn as code (`CodeText`), a checker's code, places as "Ln 3, Col 7", `groupings` whose group rows can carry a meter and a count, a filter and a status menu (with `mutedLabel` for allowed rows) that `resultTreeControls()` draws in a panel's title bar, `actions` on the row and in its context menu, and the chosen row's `detail` beside the tree with a movable split. On `TreeView`: a press previews a row's place keeping focus, Enter opens it.
- **`FindingDetail` & `sarifLog`**: One finding's rule and code, message, flow from source to sink (a `TraceView`), fix, facts and actions, for a `ResultTree`'s detail; `sarifLog` writes result rows as SARIF 2.1.0.
- **`ProblemsPanel`**: A `ResultTree` of `Problem` diagnostics grouped by document, severities as statuses, related places as rows under a problem, with `SeverityIcon` and `problemCounts`.
- **`TestResults`**: A `ResultTree` of suites and tests (`TestNode`) with a run button per row, Run all, Rerun failed and Stop, the chosen test's failure, stack and lazy `CodeDiff` comparison (from `@barqjs/arc-code`) beside it, and a Coverage section from `coverage` (`CoverageNode`), a measure with nothing to cover shown as "none".
- **`CheckResults`**: A `ResultTree` of a prover's verdicts (`proved`, `falsified`, `unknown`, `error`, `timeout`, or the checker's own through `verdicts`), flat or grouped by document, the chosen check's message and counterexample (`counterexampleText`) beside it.
- **`AssertionList`**: Structured table of expected-vs-actual check assertions with pass/fail status icons and failure deltas.
- **`PipelineSteps`**: CI/build pipeline step list with `queued`/`running`/`success`/`failed`/`skipped`/`cancelled` states, the outcome in the domain's word, cost, durations, and expandable ANSI-coloured log viewers. A step's `targets` (the chains of a deploy plan) open under it only where they disagree or one failed; steps keep their row and the reader's opening across runs, a running step looks busy only after `busyAfter`, source links go to `onOpenLocation`, and `flush` fits a side bar, where a narrow list moves the detail and the cost under the name and never cuts a number.
- **`StackTrace`**: Collapsible exception stack frame viewer highlighting in-app frames, source context lines (`preContext`, `contextLine`, `postContext`), and copyable traces.
- **`ConsoleLogView` & `AnsiText`**: Virtualized levelled log viewer (`LOG_LEVELS`) with timestamps, level/text filtering, live auto-follow, inline JSON expansion, ANSI colour rendering (`ansiColours`, `ansiSegments`, `stripAnsi`), and secret redaction display. A line's `args` are `InspectedValue`s drawn on one line and opened under it as a tree that starts at what they hold; a `remote` one is read as each level opens. Long lines wrap with their source link in view.
- **`OutlineView`**: Hierarchical symbol or document outline (`OutlineNode`) with `guides`, `look="pills"`, and `flow="inline"` modes; consumes `symbolNodes(...)` from `@barqjs/arc-code`'s LSP client.

## Exports & Subpaths

Entry point: `@barqjs/arc-workbench`

| Category | Exports |
| --- | --- |
| Shell & Panes | `Workbench`, `WorkbenchHandle`, `WorkbenchView`, `WorkbenchPanel`, `WorkbenchAside`, `ActivityBar`, `DocumentArea`, `DocumentEditor`, `openDocuments`, `Pane`, `PaneHeader`, `PaneSection`, `PaneRow`, `PaneSummary`, `StatusBar`, `StatusBarItem` |
| Language plumbing | `syncDocuments`, `workspaceProblems`, `DocumentSync`, `LanguageServerState`, `languageCompletion`, `LanguageRequests`, `plainDoc` |
| Files & Virtual FS | `FileExplorer`, `CatalogView`, `CatalogNode`, `SymbolPage`, `SymbolSection`, `SymbolMember`, `WorkspaceSearch`, `searchPattern`, `matchesIn`, `replaceIn`, `virtualFs`, `VirtualFsError`, `isValidName`, `joinPath`, `nameOf`, `parentOf` |
| Execution & Logs | `Repl`, `ReplCommand`, `ReplArgument`, `ReplComplete`, `ReplCompletion`, `ReplSuggestion`, `ReplSignature`, `rankSuggestions`, `bracketsBalanced`, `RunLog`, `RunEntry`, `runLogStore`, `TraceView`, `TraceStep`, `ConsoleLogView`, `AnsiText`, `ansiColours`, `ansiSegments`, `ansiStyle`, `stripAnsi`, `LOG_LEVELS`, `PipelineSteps`, `PipelineTarget`, `StackTrace` |
| Diagnostics & Verification | `ResultTree`, `resultTreeControls`, `FindingDetail`, `sarifLog`, `CodeText`, `STATUS_GLYPHS`, `ProblemsPanel`, `SeverityIcon`, `problemCounts`, `severityName`, `PROBLEM_SEVERITIES`, `TestResults`, `testCounts`, `testDurationText`, `testStatus`, `TEST_STATUSES`, `CheckResults`, `counterexampleText`, `CHECK_VERDICTS`, `AssertionList`, `OutlineView` |
| Slot Styles | `activityBarStyles`, `assertionListStyles`, `catalogViewStyles`, `documentAreaStyles`, `consoleLogStyles`, `fileExplorerStyles`, `outlineViewStyles`, `paneRowStyles`, `paneSectionStyles`, `paneStyles`, `paneSummaryStyles`, `pipelineStepsStyles`, `resultTreeStyles`, `findingDetailStyles`, `replStyles`, `replSuggestStyles`, `runLogStyles`, `stackTraceStyles`, `symbolPageStyles`, `traceViewStyles`, `workspaceSearchStyles`, `statusBarStyles`, `workbenchStyles` |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
