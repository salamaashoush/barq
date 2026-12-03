# @barqjs/arc-workbench

IDE, playground, and developer-tool chrome for `@barqjs/arc`: `Workbench`, `Pane`, `FileExplorer`, `virtualFs`, `Repl`, `ProblemsPanel`, `TestResults`, `CheckResults`, `AssertionList`, `PipelineSteps`, `StackTrace`, `ConsoleLogView`, `OutlineView`, and `StatusBar`.

Every panel is language- and tool-agnostic. Source locations use `@barqjs/arc`'s 1-based `SourceLocation` (`uri`, `line`, `column`), so clicking a diagnostic, failed test, or check calls `onSelect` and lets your app switch tabs or scroll whichever editor you choose (`@barqjs/arc-code` or `@barqjs/arc-monaco`). Pass `flush` on panels placed inside splits or tabs to remove outer borders and keep the workbench reading as one surface.

## Installation

```bash
bun add @barqjs/arc-workbench
# or
npm install @barqjs/arc-workbench
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/aria @barqjs/core @barqjs/css @barqjs/lucide @barqjs/primitives @barqjs/ui @barqjs/web
```

Optional peer dependency for syntax highlighting in `Repl` and lazy `CodeDiff` rendering of expected vs. actual failures in `TestResults`:

```bash
bun add @barqjs/arc-code
```

## Quick Start

```tsx
import { createSignal } from "@barqjs/core";
import {
  FileExplorer,
  ProblemsPanel,
  StatusBar,
  Workbench,
  problemCounts,
  virtualFs,
  type Problem,
} from "@barqjs/arc-workbench";

const fs = virtualFs({
  src: {
    "main.ts": 'export const greeting = "hello";\n',
  },
});

export function MiniPlayground() {
  const [activePath, setActivePath] = createSignal("src/main.ts");
  const [problems] = createSignal<Problem[]>([
    {
      severity: "warning",
      message: "Unused export `greeting`",
      location: { uri: "src/main.ts", line: 1, column: 14 },
      source: "tsc",
      code: "TS6133",
    },
  ]);

  return (
    <Workbench
      fill="viewport"
      status={
        <StatusBar
          problems={problemCounts(problems())}
          cursor={{ line: 1, column: 14 }}
          language="TypeScript"
        />
      }
    >
      <FileExplorer
        fs={fs}
        activePath={activePath()}
        onOpen={setActivePath}
      />
      <ProblemsPanel
        problems={problems()}
        onSelect={(loc) => setActivePath(loc.uri)}
      />
    </Workbench>
  );
}
```

## Components & Capabilities

### Layout & Chrome

- **`Workbench`**: Full-screen (`fill="viewport"`) or embedded (`fill="parent"`) application shell with a top `bar` (`<header>`), bottom `status` (`<footer>` holding a `StatusBar`), and a zero-minimum-size content grid cell designed for `@barqjs/ui`'s `ResizablePanelGroup`.
- **`Pane`, `PaneHeader`, `PaneSection`, `PaneRow`, & `PaneSummary`**: Composable IDE sidebar and drawer building blocks with uppercase sticky headers, hover-reveal header actions, collapsible sections, and compact summary strips.
- **`StatusBar` & `StatusBarItem`**: Bottom status strip showing clickable problem counts, background `tasks` (progress bar or spinner), active `cursor`, `language`, and custom `start`/`end` items. Container queries automatically tuck low-priority items aside on narrow viewports without announcing noisy caret changes to screen readers.

### Files & Workspace State

- **`FileExplorer`**: Interactive workspace tree over `virtualFs()` built on `@barqjs/arc`'s `TreeView`. Supports inline New file / New folder creation, `F2` rename with validation, `Delete`/`⌘⌫` deletion with `confirm()`, drag-and-drop moves into folders, context menu (`Shift+F10` / right-click / long-press), `activePath` auto-expansion, `dirtyPaths` indicators, and `onCreate`/`onMove`/`onDelete` hooks.
- **`virtualFs`**: Reactive in-memory filesystem (`list`, `read`, `files`, `toJSON` track changes immediately) with `write`, `mkdir`, `move`, `rename`, `remove`, `load`, typed `VirtualFsError` codes, and path utilities (`parentOf`, `nameOf`, `joinPath`, `isValidName`). Bridges directly into `@barqjs/arc-terminal`'s `virtualFsToShellFS`.

### Execution, Diagnostics & Testing

- **`Repl`**: Interactive read-eval-print console streaming `result`, `stdout`, `stderr`, `error`, and `info` outputs from sync values, promises, or async iterables. Checks multiline completeness with `bracketsBalanced`, persists command history under `storageKey`, supports `Ctrl+C` abort signals and `Ctrl+L` clear, copies transcripts, accepts custom `input` editors, and exposes an imperative `ReplHandle`.
- **`ProblemsPanel`**: Groups `Problem` diagnostics by document URI with severity filter counts, search, collapsible file groups, keyboard tree navigation (`onSelect`), related locations, `SeverityIcon`, and `problemCounts`.
- **`TestResults`**: Suite/test tree (`TestNode`) with status filters, per-row `onRun`, toolbar `onRunAll`/`onRerunFailed`/Stop, failure messages, stack traces, and lazy `CodeDiff` comparison (from `@barqjs/arc-code`) when a failure has both `expected` and `actual`.
- **`CheckResults`**: Formal verification / property-checker result list (`proved`, `falsified` with formatted counterexamples via `counterexampleText`, `unknown`, `error`, `timeout`), customizable `verdicts`, filtering, search, and jump-to-source.
- **`AssertionList`**: Structured table of expected-vs-actual check assertions with pass/fail status icons and failure deltas.
- **`PipelineSteps`**: CI/build pipeline step list with `queued`/`running`/`success`/`failed`/`skipped`/`cancelled` states, durations, and expandable ANSI-coloured log viewers.
- **`StackTrace`**: Collapsible exception stack frame viewer highlighting in-app frames, source context lines (`preContext`, `contextLine`, `postContext`), and copyable traces.
- **`ConsoleLogView` & `AnsiText`**: Virtualized levelled log viewer (`LOG_LEVELS`) with timestamps, level/text filtering, live auto-follow, inline JSON expansion, ANSI colour rendering (`ansiColours`, `ansiSegments`, `stripAnsi`), and secret redaction display.
- **`OutlineView`**: Hierarchical symbol or document outline (`OutlineNode`) with `guides`, `look="pills"`, and `flow="inline"` modes; consumes `symbolNodes(...)` from `@barqjs/arc-code`'s LSP client.

## Exports & Subpaths

Entry point: `@barqjs/arc-workbench`

| Category | Exports |
| --- | --- |
| Shell & Panes | `Workbench`, `Pane`, `PaneHeader`, `PaneSection`, `PaneRow`, `PaneSummary`, `StatusBar`, `StatusBarItem` |
| Files & Virtual FS | `FileExplorer`, `virtualFs`, `VirtualFsError`, `isValidName`, `joinPath`, `nameOf`, `parentOf` |
| Execution & Logs | `Repl`, `bracketsBalanced`, `ConsoleLogView`, `AnsiText`, `ansiColours`, `ansiSegments`, `stripAnsi`, `LOG_LEVELS`, `PipelineSteps`, `StackTrace` |
| Diagnostics & Verification | `ProblemsPanel`, `SeverityIcon`, `problemCounts`, `severityName`, `PROBLEM_SEVERITIES`, `TestResults`, `testCounts`, `testDurationText`, `testStatus`, `TEST_STATUSES`, `CheckResults`, `counterexampleText`, `CHECK_VERDICTS`, `AssertionList`, `OutlineView` |
| Slot Styles | `assertionListStyles`, `checkResultsStyles`, `consoleLogStyles`, `fileExplorerStyles`, `outlineViewStyles`, `paneRowStyles`, `paneSectionStyles`, `paneStyles`, `paneSummaryStyles`, `pipelineStepsStyles`, `problemsPanelStyles`, `replStyles`, `stackTraceStyles`, `statusBarStyles`, `testResultsStyles`, `workbenchStyles` |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
