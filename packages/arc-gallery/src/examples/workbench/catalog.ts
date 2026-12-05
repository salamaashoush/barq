import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "workbench",
  title: "Workbench panels",
  description:
    "The frame of a one-screen app, its views, panels and open documents, and the panels around its editor: problems by file, test results with their diffs, a prover's verdicts, the status bar, a link that carries the workspace, and commands bound to their keys.",
  examples: [
    {
      id: "workbench-frame",
      title: "Workbench frame",
      description:
        "A bar, an editor and an output panel split by a handle, and the status bar, each panel scrolling inside itself rather than growing the page.",
      covers: ["Workbench", "StatusBar"],
    },
    {
      id: "workbench-parts",
      title: "Views, panels and documents",
      description:
        "An activity bar of views, a panel of tabs with maximise and close, an aside that opens beside the editor, the title bar's brand and project, and open documents as editor tabs, a file pressed once in the explorer opening as a preview until it is edited or its tab pressed twice, at the IDE's type scale. F6 moves between the parts.",
      covers: [
        "Workbench",
        "ActivityBar",
        "DocumentArea",
        "openDocuments",
        "ResponsiveTabs",
        "ArcThemeSelection",
      ],
    },
    {
      id: "title-bar-fit",
      title: "A title bar that fits",
      description:
        "Many items at both ends of the title bar: as the width shrinks, the command search narrows to its icon, then the items at the end and then at the start go behind a More button, and nothing draws over anything else.",
      covers: ["Workbench"],
    },
    {
      id: "problems",
      title: "Problems",
      description:
        "A checker's errors, warnings, notes and hints grouped by file, counted and filtered, each one a press from its line.",
      covers: ["ProblemsPanel", "problemCounts", "SourceLocation"],
    },
    {
      id: "test-results",
      title: "Test results",
      description:
        "Suites and tests with their status and time, a failure's expected and received values in a diff, and runs of one test, all, or the failed ones.",
      covers: ["TestResults", "testCounts", "testStatus"],
    },
    {
      id: "check-results",
      title: "Check results",
      description:
        "Properties proved, falsified with the values that break them, unknown, failed or out of time, and a verdict of the checker's own.",
      covers: ["CheckResults", "counterexampleText"],
    },
    {
      id: "analysis",
      title: "Analysis",
      description:
        "Findings on one result tree grouped by circuit or by rule, its filter and menus in the panel's title bar, a circuit's size as a meter, and the chosen finding's flow from source to sink, its fix and its actions beside it.",
      covers: ["ResultTree", "resultTreeControls", "FindingDetail", "sarifLog"],
    },
    {
      id: "status-bar",
      title: "Status bar",
      description:
        "Problem counts that open the problems, background tasks with and without an end, a language server starting, stopped, and its work as a task, the caret, the language, and the caller's own items.",
      covers: ["StatusBar", "StatusBarItem", "LanguageServerState"],
    },
    {
      id: "share-dialog",
      title: "Share a workspace",
      description:
        "The workspace compressed into the link's hash, its length and how far it shrank, copied in one press.",
      covers: ["ShareDialog", "urlStateLink", "readUrlState"],
    },
    {
      id: "command-keys",
      title: "Commands with keys",
      description:
        "A command menu whose actions' keys work from anywhere on the page, a sequence included.",
      covers: ["CommandMenu", "useCommands"],
    },
    {
      id: "run-log",
      title: "Run log and trace",
      description:
        "What ran, newest first, filtered by status, kind and text, one run opened beside the list with its result and its trace of nested calls and events, kept per project.",
      covers: ["RunLog", "runLogStore", "RunEntry", "TraceView"],
    },
    {
      id: "contract-surface",
      title: "Contract surface",
      description:
        "A catalogue of modules by namespace with a search that reads their members, a module's page with its facts and a call form beside each function, typed fields checked against their schema, fixed-length lists and tuples, values to fill them from, any field as code, the result as a value, and a deploy plan whose chains open where they disagree, in a narrow side bar where gas keeps every digit and the detail moves under the name.",
      covers: ["CatalogView", "SymbolPage", "InvokeForm", "PipelineSteps"],
    },
    {
      id: "workspace-search",
      title: "Workspace search",
      description:
        "Every file searched with match case, whole word and regular expression, results by file with the match marked, and replace on a match, a file or everything.",
      covers: ["WorkspaceSearch", "searchPattern", "replaceIn"],
    },
    {
      id: "context-pickers",
      title: "Context pickers",
      description:
        "A network and its chain, a compile target, chosen in the title bar and from the palette's quick pick with the same groups, and the network's tone in the status bar.",
      covers: ["ContextPicker", "quickPick", "StatusBarItem"],
    },
    {
      id: "workbench-states",
      title: "Empty, loading and failed",
      description:
        "Each panel before anything is known, with nothing to show, and when its tool fails.",
      covers: ["ProblemsPanel", "TestResults", "CheckResults", "ConsoleLogView"],
    },
  ],
};
