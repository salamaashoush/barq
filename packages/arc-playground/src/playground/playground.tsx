import {
  type Child,
  type JSXElement,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onSettled,
  untrack,
} from "@barqjs/core";
import {
  Button,
  EmptyState,
  IconButton,
  ShareDialog,
  type SettingSpecs,
  type Settings,
  type SourceLocation,
  ThemeToggle,
  ToolbarSeparator,
  keysText,
  quickPick,
  toast,
  useCommands,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  fg,
  focus,
  type as typography,
  gap,
  interaction,
  layout as arrange,
  panel,
  place,
  rounded,
  space,
  surface,
} from "@barqjs/arc/style";
import { type TransportSource, languageLabel, languageOfPath } from "@barqjs/arc-code/language";
import {
  type LspCommandInvocation,
  MonacoEditor,
  type EditorCoverage,
  type MonacoInlineAnnotation,
  type MonacoLanguageClient,
  editorCommands,
  monacoLanguageClient,
  type monaco,
} from "@barqjs/arc-monaco";
import {
  ConsoleLogView,
  DocumentArea,
  type DocumentEditor,
  type Documents,
  FileExplorer,
  type LogEntry,
  type OpenOptions,
  type OutlineNode,
  OutlineView,
  Pane,
  PaneSection,
  type Problem,
  ProblemsPanel,
  type CoverageNode,
  type OpenFocus,
  Repl,
  type ReplCommand,
  type ReplComplete,
  type ReplHandle,
  type ReplReply,
  StatusBar,
  type StatusCursor,
  type StatusTask,
  type TestNode,
  TestResults,
  type VirtualFs,
  type VirtualFsEntry,
  type VirtualFsTree,
  Workbench,
  type WorkbenchBrand,
  type WorkbenchFill,
  type WorkbenchHandle,
  type WorkbenchPanel,
  type WorkbenchView,
  WorkspaceSearch,
  resultTreeControls,
  nameOf,
  openDocuments,
  problemCounts,
  syncDocuments,
  virtualFs,
  workspaceProblems,
} from "@barqjs/arc-workbench";
import { Copy } from "@barqjs/lucide/icons/copy";
import { Download } from "@barqjs/lucide/icons/download";
import { Eraser } from "@barqjs/lucide/icons/eraser";
import { FileCode } from "@barqjs/lucide/icons/file-code";
import { Files } from "@barqjs/lucide/icons/files";
import { FlaskConical } from "@barqjs/lucide/icons/flask-conical";
import { Globe } from "@barqjs/lucide/icons/globe";
import { Search } from "@barqjs/lucide/icons/search";
import { Settings as SettingsIcon } from "@barqjs/lucide/icons/settings";
import { Share2 } from "@barqjs/lucide/icons/share-2";
import { clearUrlState, readUrlState } from "@barqjs/primitives/url-state";

import type { PreviewAdapter, PreviewService } from "../preview/adapter.ts";
import { type PreviewConsole, previewConsole } from "../preview/console.ts";
import { PreviewConsoleView } from "../preview/console-view.tsx";
import { PreviewFrame } from "../preview/frame.tsx";
import { PREVIEW_COMPILER, PREVIEW_REFRESH } from "../preview/protocol.ts";
import { type PreviewServer, hasPage, isTestFile, previewServer } from "../preview/server.ts";
import { hasCrossOriginPreview } from "../preview/srcdoc.ts";
import type { NpmOptions } from "../npm/index.ts";
import { LOCK_FILE } from "../npm/lock.ts";
import { ProjectsDialog, type ProjectsTab, type ProjectTemplate } from "../projects/dialog.tsx";
import { type ProjectStore, projectId, projectStore } from "../projects/store.ts";
import { downloadProject } from "../projects/zip.ts";
import { SETTINGS_DOCUMENT, SettingsEditor } from "./settings-editor.tsx";
import { type PreviewTests, previewTests } from "../tests/preview-tests.ts";
import { srcdocTestProvider } from "../tests/srcdoc.ts";
import { type TestProvider, type WorkspaceTests, workspaceTests } from "../tests/workspace.ts";

/** The language server the editor and the REPL's completion talk to. */
export interface PlaygroundLanguage {
  /** The Monaco instance the client registers its providers with. */
  monaco: typeof monaco;
  /** The Monaco language it serves: `pact`. */
  id: string;
  /** Which workspace files it reads. */
  matches: (path: string) => boolean;
  /**
   * The connection to the server: `() => portTransport(new Worker(...))` for
   * a server in a worker, `streamTransport` for one run as a process over
   * stdio. A function starts it on first use and again after a crash.
   */
  transport: TransportSource;
  /** @default "Language server" */
  serverName?: string;
  initializationOptions?: unknown;
  configuration?: (section: string) => unknown;
  /** A lens or a code action's command; true when it was run. */
  onCommand?: (command: LspCommandInvocation) => boolean;
  /** Go to definition reached a document outside the workspace; true when it was shown. */
  onNavigate?: (uri: string) => boolean;
}

/** A project the playground ships, opened as it is and saved only when asked. */
export interface PlaygroundExample {
  id: string;
  title: string;
  description?: string;
  files: VirtualFsTree;
  /** The file shown first. */
  entry?: string;
}

/** A project's files, and the one to show first. */
export interface PlaygroundFiles {
  files: VirtualFsTree;
  entry?: string;
}

/** The preview once it runs: its server and its console. */
export interface PlaygroundPreviewRunning {
  server: PreviewServer;
  console: PreviewConsole;
}

interface Running extends PlaygroundPreviewRunning {
  tests?: PreviewTests;
}

/** What a shared link carries. */
interface Shared {
  tree?: VirtualFsTree;
  active?: string;
}

interface BinaryFileProps {
  fs: VirtualFs;
  path: string;
  messages: PlaygroundMessages;
}

/** A project the app makes on request: a scaffold, a starter. */
export interface PlaygroundTemplate {
  id: string;
  label: string;
  description?: string;
  thumbnail?: Child;
  create: (name: string) => Promise<PlaygroundFiles>;
}

/** What a build is handed: the workspace, and where it reports. */
export interface PlaygroundBuildContext {
  fs: VirtualFs;
  /** Aborted when another build starts or the playground goes: stop, and what it answers is dropped. */
  signal: AbortSignal;
  /** The step it is on, shown as the status bar's task, and how far along from 0 to 1. */
  progress: (label: string, fraction?: number) => void;
  /** A line in the Output panel, under the build's label. */
  log: (level: LogEntry["level"], text: string) => void;
}

/** How the project builds, as an editor's build task: Mod+Shift+B and the palette run it. */
export interface PlaygroundBuild {
  /** The command's and the task's name: "Build contracts". @default "Run build task" */
  label?: string;
  /**
   * Builds the workspace and answers with what it found, which the Problems
   * panel lists until the next build. A rejection is a build that failed:
   * its reason goes to Output and a toast, the problems stay as they were.
   */
  run: (context: PlaygroundBuildContext) => Promise<readonly Problem[]> | readonly Problem[];
}

export interface PlaygroundPreview {
  /**
   * Optional dedicated preview origin (`http://127.0.0.1:4701`,
   * `https://preview.example.com`). When omitted, empty, or same-origin,
   * the preview automatically runs in strict opaque-origin `srcdoc` mode
   * so static hosts such as GitHub Pages work out of the box.
   */
  origin?: string;
  /**
   * Explicit URL for `esbuild.wasm` when running in single-origin `srcdoc`
   * mode. Defaults to the origin's `/esbuild.wasm` in cross-origin mode, or
   * jsDelivr's `esbuild-wasm@0.28.2/esbuild.wasm` fallback.
   */
  wasmURL?: string;
  /**
   * Reactive: whether the project has a page to preview, which opens the
   * pane. The preview starts for a page, or for the TypeScript tests it runs,
   * whichever comes first. @default the page `previewServer` serves: an
   * `index.html`, an Rsbuild entry, or a Next.js App Router `app/page.*`
   */
  present?: (fs: VirtualFs) => boolean;
  adapter?: PreviewAdapter;
  /** The npm options, read once as the preview starts: host packages fetched by then. */
  npm?: () => Promise<NpmOptions> | NpmOptions;
  /** Services only the workspace's TypeScript tests call. */
  testServices?: Readonly<Record<string, PreviewService>>;
  /**
   * Called whenever installed/hosted npm packages produce updated `*.d.ts`
   * declarations so the host can feed them into TypeScript IntelliSense.
   */
  onDeclarations?: (declarations: Readonly<Record<string, string>>) => void;
}

/** Integrated terminal panel (for `@barqjs/arc-terminal` virtual shell, `unkernel`, or remote PTY). */
export interface PlaygroundTerminal {
  /** Panel tab label. @default "Terminal" */
  label?: string;
  /** Renders the terminal view inside the bottom panel. */
  content: () => Child;
  /** Optional buttons in the terminal tab strip. */
  actions?: () => Child;
  /** Called when the user focuses the terminal via `Focus Terminal` command. */
  onFocus?: () => void;
}

export interface PlaygroundRepl {
  /** Names the REPL for a screen reader: "Pact REPL". */
  label: string;
  prompt: string;
  evaluate: (code: string, signal: AbortSignal) => ReplReply;
  /** Reactive. */
  commands?: () => readonly ReplCommand[];
  complete?: ReplComplete;
  isComplete?: (text: string) => boolean;
  closePairs?: Readonly<Record<string, string>>;
  /** Reactive: the empty REPL's chips. */
  starters?: () => readonly string[];
  /** Reactive: the strip above the transcript. */
  context?: () => Child;
  placeholder?: string;
  hint?: string;
  /** Reactive: buttons in the panel's tab strip before Copy and Clear. */
  actions?: () => Child;
}

/** How the workspace in front came to be. */
export type OpenedHow = "example" | "saved" | "created" | "imported" | "shared";

export interface PlaygroundProject {
  /** Its saved id; an example or a shared link has none until it is saved. */
  id: string | undefined;
  name: string;
  /** The template, example or `imported` or `shared` it came from. */
  template: string | undefined;
  /** Its id, or `example:<id>` / `shared` while unsaved: what the app keys its state by. */
  key: string;
}

export interface PlaygroundOpened extends PlaygroundProject {
  how: OpenedHow;
  /** Whether the project has a page to preview. */
  previewed: boolean;
}

export interface PlaygroundMessages {
  explorer: string;
  search: string;
  tests: string;
  settings: string;
  openSettings: string;
  searchSettings: string;
  generalSettings: string;
  settingsContents: string;
  console: string;
  repl: string;
  terminal: string;
  problems: string;
  output: string;
  preview: string;
  noFile: string;
  noFileHint: string;
  binary: (name: string, bytes: number) => string;
  noProblems: string;
  noProblemsHint: string;
  noTests: string;
  noTestsHint: string;
  previewOff: string;
  previewOffHint: string;
  previewStarting: string;
  previewStartingHint: string;
  noPage: string;
  noPageHint: string;
  clearOutput: string;
  copyRepl: string;
  copied: string;
  clearRepl: string;
  share: string;
  shareLeftOut: (names: readonly string[]) => string;
  download: string;
  saved: (name: string) => string;
  runningTests: string;
  build: string;
  runBuild: string;
  building: string;
  buildFailed: (reason: string) => string;
  file: string;
  newProject: string;
  openProject: string;
  importProject: string;
  downloadProject: string;
  saveProject: string;
  shareProject: string;
  newFile: string;
  goToFile: string;
  goToSymbol: string;
  outline: string;
  openExample: string;
  runAllTests: string;
  rerunFailedTests: string;
  view: string;
  focusRepl: string;
  focusTerminal: string;
  togglePreview: string;
  sharedName: string;
  importedName: string;
}

export const PLAYGROUND_ENGLISH: PlaygroundMessages = {
  explorer: "Explorer",
  search: "Search",
  tests: "Tests",
  settings: "Settings",
  openSettings: "Open Settings",
  searchSettings: "Search settings",
  generalSettings: "General",
  settingsContents: "Setting groups",
  console: "Console",
  repl: "REPL",
  terminal: "Terminal",
  problems: "Problems",
  output: "Output",
  preview: "Preview",
  noFile: "No file open",
  noFileHint: "Open a file from the Explorer, or press Mod+K for every command.",
  binary: (name, bytes) => `${name} is a binary file of ${String(bytes)} bytes.`,
  noProblems: "No problems",
  noProblemsHint:
    "The language server, the preview's build and the app report what they find here.",
  noTests: "No tests",
  noTestsHint: "Add a *.test.ts file, or a test script of the language, and run them here.",
  previewOff: "No preview origin",
  previewOffHint: "This build has no preview origin to run the app on.",
  previewStarting: "Starting the preview",
  previewStartingHint: "Loading the compiler and the packages the app imports.",
  noPage: "No page to preview",
  noPageHint:
    "Add an index.html at the project's root and the preview serves it here, as a dev server does. Tests run without one.",
  clearOutput: "Clear output",
  copyRepl: "Copy the transcript",
  copied: "Copied the transcript",
  clearRepl: "Clear the REPL",
  share: "Share",
  shareLeftOut: (names) =>
    `A link carries text files only, so these stay out: ${names.join(", ")}. Download the project for all of it.`,
  download: "Download the project",
  saved: (name) => `Saved ${name}`,
  runningTests: "Running tests",
  build: "Build",
  runBuild: "Run build task",
  building: "Building",
  buildFailed: (reason) => `The build failed: ${reason}`,
  file: "File",
  newProject: "New project",
  openProject: "Open project",
  importProject: "Import project",
  downloadProject: "Download project (.zip)",
  saveProject: "Save project",
  shareProject: "Share project",
  newFile: "New file",
  goToFile: "Go to file",
  goToSymbol: "Go to symbol in file",
  outline: "Outline",
  openExample: "Open example",
  runAllTests: "Run all tests",
  rerunFailedTests: "Rerun failed tests",
  view: "View",
  focusRepl: "Focus REPL",
  focusTerminal: "Focus Terminal",
  togglePreview: "Toggle preview",
  sharedName: "Shared project",
  importedName: "imported",
};

export interface PlaygroundOptions {
  /** Where everything is kept: projects, layout, settings' neighbours. `pact-playground`. */
  id: string;
  /** Primary language server for the workspace. */
  language?: PlaygroundLanguage;
  /** Multiple language servers for the workspace (combined with `language` when both are given). */
  languages?: readonly PlaygroundLanguage[];
  /** Workspace files live under this URI for the language server. @default "file:///workspace/" */
  root?: string;
  examples?: readonly PlaygroundExample[];
  templates?: readonly PlaygroundTemplate[];
  /** The REPL panel, talking to the language's own session. */
  repl?: PlaygroundRepl;
  /** An integrated terminal panel (`@barqjs/arc-terminal` virtual shell, `unkernel`, or remote PTY). */
  terminal?: PlaygroundTerminal;
  /** Tests besides the workspace's TypeScript ones, which run in the preview. */
  tests?: readonly TestProvider[];
  preview?: PlaygroundPreview;
  /** How the project builds: Mod+Shift+B, its progress in the status bar, its problems listed. */
  build?: PlaygroundBuild;
  /** A Settings tab, opened from the activity bar's gear and Mod+,, and the settings' palette commands. */
  settings?: Settings<SettingSpecs>;
  /** A project came in front: after its files loaded, for the app's own state. */
  onOpen?: (project: PlaygroundOpened) => void;
  /** Checks a project's name; returns why it will not do. */
  validateName?: (name: string) => string | undefined;
  /** The hash parameter a shared link keeps the workspace under. @default "workspace" */
  shareKey?: string;
  /**
   * The document a URI names, for an app whose documents are not only
   * workspace files: a module's source on a chain. @default the workspace path
   */
  documentOf?: (uri: string) => string;
  /** Documents were closed, by a tab or by their file going: let go of what they held. */
  onClose?: (ids: readonly string[]) => void;
  messages?: Partial<PlaygroundMessages>;
}

export interface PlaygroundEditorSlot {
  /** At the tab row's end while a workspace file is shown. */
  actions?: (path: string) => Child;
  /** Reactive: notes at the end of lines: gas, a value. */
  annotations?: (path: string) => readonly MonacoInlineAnnotation[] | undefined;
  /** Reactive: the lines a test run covered, drawn in the gutter. */
  coverage?: (path: string) => EditorCoverage | undefined;
  /** Mod+Enter in the editor. */
  onSubmit?: (path: string) => void;
}

export interface PlaygroundAppProps {
  brand: WorkbenchBrand;
  "aria-label": string;
  /** `parent` for a playground embedded in a page that gives it a height. @default "viewport" */
  fill?: WorkbenchFill;
  /** The app's own views, after Explorer, Search and Tests. */
  views?: readonly WorkbenchView[];
  /** The app's own panels, after Console, REPL, Problems and Output. */
  panels?: readonly WorkbenchPanel[];
  /** The app's own documents, tried before the editor of workspace files. */
  editors?: readonly DocumentEditor[];
  /** The title bar after the project: a target, a mode. */
  barStart?: Child;
  /** The title bar's end, before Preview, Download, Share and the theme: run, pickers. */
  barEnd?: Child;
  /** The status bar's start: a network, an account. */
  statusStart?: Child;
  statusEnd?: Child;
  /** Problems the app finds besides the language server's and the preview's: a deploy's. */
  problems?: readonly Problem[];
  /** Work the status bar shows besides the tests: a deploy. */
  tasks?: readonly StatusTask[];
  /** A file's icon in the Explorer. */
  fileIcon?: (entry: VirtualFsEntry, expanded: boolean) => Child;
  editor?: PlaygroundEditorSlot;
  /** The status bar's language for a document that is not a file: a module page. */
  languageOf?: (id: string) => string | undefined;
  /** What the Tests view says with no tests. */
  testsEmpty?: Child;
  /** What the last test run covered, as the Tests view's Coverage section. */
  coverage?: readonly CoverageNode[];
  /** A coverage row was opened: show that document's coverage. */
  onShowCoverage?: (node: CoverageNode) => void;
}

export interface Playground {
  readonly fs: VirtualFs;
  readonly documents: Documents;
  readonly projects: ProjectStore;
  /** Primary language server client (first configured language), if any. */
  readonly client: MonacoLanguageClient | undefined;
  /** All configured language server clients keyed by their language `id`. */
  readonly clients: Readonly<Record<string, MonacoLanguageClient>>;
  readonly tests: WorkspaceTests;
  readonly messages: PlaygroundMessages;
  /** Reactive. */
  project(): PlaygroundProject;
  /** Reactive: the running preview's server and console, once the project has an app. */
  preview(): PlaygroundPreviewRunning | undefined;
  /** Reactive: the language server's, the build's and the preview build's problems; an app's own are `App`'s. */
  problems(): readonly Problem[];
  /** Runs the build: its problems, or `undefined` when it failed or another build took its place. */
  build(): Promise<readonly Problem[] | undefined>;
  /** Reactive: whether a build runs. */
  building(): boolean;
  /** Reactive: the Output panel's lines. */
  output(): readonly LogEntry[];
  /** A line in the Output panel. */
  log(source: string, level: LogEntry["level"], text: string): void;
  layout(): WorkbenchHandle | undefined;
  repl(): ReplHandle | undefined;
  /** The workspace path a document or a language server URI names. */
  pathOf(uri: string): string;
  /** The language server's URI for a workspace path. */
  uriOf(path: string): string;
  /** Shows a document: a workspace path, or an id an app's editor takes. */
  show(id: string, options?: OpenOptions): void;
  /** Opens the Settings tab. */
  showSettings(): void;
  /**
   * Shows the place a problem, a test or a stack names, with the caret on
   * it; `preserveFocus` shows it as a preview and leaves focus where it is.
   */
  goTo(location: SourceLocation, how?: OpenFocus): void;
  /** Saves the project in this browser, giving an unsaved one an id. */
  save(name?: string): Promise<void>;
  openExample(id: string): void;
  openSaved(id: string): Promise<void>;
  create(template: string, name: string): Promise<void>;
  importFiles(name: string, files: VirtualFsTree): Promise<void>;
  showProjects(tab?: ProjectsTab): void;
  share(): void;
  /** Renders the workbench with the app's slots. */
  App: (props: PlaygroundAppProps) => JSXElement;
}

const IMAGE_TYPES: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  bmp: "image/bmp",
};

type LspDocumentSymbol = NonNullable<ReturnType<MonacoLanguageClient["symbols"]>>[number];

interface ClientEntry {
  language: PlaygroundLanguage;
  client: MonacoLanguageClient;
}

interface LspPositionLike {
  line: number;
  character: number;
}

interface LspRangeLike {
  start: LspPositionLike;
}

interface LspSymbolLocationLike {
  range: LspRangeLike;
}

interface LspSymbolLike {
  name: string;
  detail?: string;
  kind?: number;
  range?: LspRangeLike;
  selectionRange?: LspRangeLike;
  location?: LspSymbolLocationLike;
  children?: readonly LspSymbolLike[];
}

interface FlatSymbol {
  id: string;
  name: string;
  detail?: string;
  kind?: number;
  line: number;
  column: number;
}

const SYMBOL_KINDS: Readonly<Record<number, string>> = {
  1: "File",
  2: "Module",
  3: "Namespace",
  4: "Package",
  5: "Class",
  6: "Method",
  7: "Property",
  8: "Field",
  9: "Constructor",
  10: "Enum",
  11: "Interface",
  12: "Function",
  13: "Variable",
  14: "Constant",
  15: "String",
  16: "Number",
  17: "Boolean",
  18: "Array",
  19: "Object",
  20: "Key",
  21: "Null",
  22: "EnumMember",
  23: "Struct",
  24: "Event",
  25: "Operator",
  26: "TypeParameter",
};

function flattenSymbols(symbols: readonly LspSymbolLike[], parent = ""): FlatSymbol[] {
  const out: FlatSymbol[] = [];
  symbols.forEach((sym, index) => {
    const start = sym.selectionRange?.start ?? sym.range?.start ?? sym.location?.range.start;
    const line = (start?.line ?? 0) + 1;
    const column = (start?.character ?? 0) + 1;
    const id = `${parent}${String(index)}:${sym.name}:${String(line)}:${String(column)}`;
    out.push({
      id,
      name: sym.name,
      ...(sym.detail === undefined ? {} : { detail: sym.detail }),
      ...(sym.kind === undefined ? {} : { kind: sym.kind }),
      line,
      column,
    });
    if (sym.children !== undefined && sym.children.length > 0) {
      out.push(...flattenSymbols(sym.children, `${id}/`));
    }
  });
  return out;
}

function countSymbols(symbols: readonly LspDocumentSymbol[]): number {
  let total = 0;
  for (const sym of symbols) {
    total += 1;
    if (sym.children !== undefined && sym.children.length > 0) {
      total += countSymbols(sym.children);
    }
  }
  return total;
}

const explorerStyles = {
  root: arc(arrange.column, arrange.minZero, arrange.minZeroBlock, place.fill),
  files: arc(arrange.grow, arrange.minZero, arrange.minZeroBlock),
  symbolButton: arc(
    arrange.inlineRow,
    gap[1.5],
    typography.sm,
    interaction.hover,
    rounded.sm,
    focus.visible,
    {
      background: "transparent",
      border: "none",
      padding: `1px ${space.x1}`,
      color: "inherit",
      cursor: "pointer",
      textAlign: "start",
      maxWidth: "100%",
    },
  ),
  symbolDetail: arc(typography.meta, fg.muted),
};

const binaryStyles = {
  root: arc(arrange.centre, arrange.column, gap[3], place.fill, { padding: space.x6 }),
  image: arc(surface.bordered, {
    maxWidth: "100%",
    maxHeight: "70%",
    imageRendering: "pixelated",
    minWidth: space.x16,
  }),
};

/** A binary file in the editor area: an image drawn, anything else named with its size. */
function BinaryFile(props: BinaryFileProps): JSXElement {
  function type(): string | undefined {
    return IMAGE_TYPES[props.path.slice(props.path.lastIndexOf(".") + 1).toLowerCase()];
  }
  const url = createMemo((): string | undefined => {
    const bytes = props.fs.readBytes(props.path);
    const kind = type();
    return bytes === undefined || kind === undefined
      ? undefined
      : URL.createObjectURL(new Blob([bytes.slice()], { type: kind }));
  });
  createEffect(url, (_, before) => {
    if (before !== undefined) URL.revokeObjectURL(before);
  });
  onCleanup(() => {
    const made = untrack(url);
    if (made !== undefined) URL.revokeObjectURL(made);
  });
  function size(): number {
    return props.fs.readBytes(props.path)?.length ?? 0;
  }
  return (
    <Show
      when={url()}
      fallback={
        <div class={panel.padded}>
          <EmptyState
            placement="section"
            icon={<FileCode />}
            heading={nameOf(props.path)}
            description={props.messages.binary(nameOf(props.path), size())}
          />
        </div>
      }
    >
      {(source: () => string) => (
        <div class={binaryStyles.root}>
          <img class={binaryStyles.image} src={source()} alt={nameOf(props.path)} />
          <span class={typography.meta}>{props.messages.binary(nameOf(props.path), size())}</span>
        </div>
      )}
    </Show>
  );
}

function defaultPresent(fs: VirtualFs): boolean {
  return hasPage(fs.files());
}

/** The folder the preview keeps its lock in, kept with the project as `.git` is and listed nowhere. */
const KEPT = LOCK_FILE.slice(0, LOCK_FILE.indexOf("/"));

function listed(path: string): boolean {
  return path !== KEPT && !path.startsWith(`${KEPT}/`);
}

/**
 * A playground for a language and a chain, composed from barq's parts: the
 * workbench with Explorer, Search and Tests and Settings as an editor tab, the editor of
 * workspace files on Monaco with the language server, the REPL, Console,
 * Problems and Output, the preview beside the editor, projects kept in this
 * browser, sharing, and the standard commands. The app adds its language,
 * runtime and domain views as options and slots; every part stays usable on
 * its own where the composition does not fit.
 *
 * ```tsx
 * const playground = createPlayground({ id: "toy", language, examples, repl });
 * return <playground.App brand={{ title: "Toy" }} aria-label="Toy playground" />;
 * ```
 *
 * A project opens from a shared link first, then the one opened last, then
 * the first example. A saved project saves itself a second after an edit.
 */
export function createPlayground(options: PlaygroundOptions): Playground {
  const messages: PlaygroundMessages = { ...PLAYGROUND_ENGLISH, ...options.messages };
  const root = options.root ?? "file:///workspace/";
  const shareKey = options.shareKey ?? "workspace";
  const examples = options.examples ?? [];
  const firstExample = examples[0];
  const fs = virtualFs(firstExample?.files ?? {});
  const documents = openDocuments({
    fs,
    initial: firstExample?.entry === undefined ? [] : [firstExample.entry],
    ...(options.onClose === undefined ? {} : { onClose: options.onClose }),
  });
  const projects = projectStore(options.id);
  let current: PlaygroundProject = {
    id: undefined,
    name: firstExample?.title ?? options.id,
    template: firstExample?.id,
    key: `example:${firstExample?.id ?? ""}`,
  };
  const [project, setShown] = createSignal<PlaygroundProject>(current);
  // A signal's write lands at the next flush, and a save right after an open reads the project.
  function setProject(next: PlaygroundProject): void {
    current = next;
    setShown(next);
  }
  const [output, setOutput] = createSignal<readonly LogEntry[]>([]);
  const [layout, setLayout] = createSignal<WorkbenchHandle | undefined>(undefined, {
    ownedWrite: true,
  });
  const [repl, setRepl] = createSignal<ReplHandle | undefined>(undefined, { ownedWrite: true });
  const [dialog, setDialog] = createSignal<ProjectsTab | undefined>(undefined);
  const [sharing, setSharing] = createSignal(false);
  const [cursor, setCursor] = createSignal<StatusCursor>({ line: 1, column: 1 });
  const [editors, setEditors] = createSignal<
    ReadonlyMap<string, monaco.editor.IStandaloneCodeEditor>
  >(new Map(), { ownedWrite: true });
  const [preview, setPreview] = createSignal<Running | undefined>(undefined);
  let logged = 0;

  function log(source: string, level: LogEntry["level"], text: string): void {
    logged += 1;
    setOutput((before) => [
      ...before,
      { id: String(logged), time: new Date(), source, level, text },
    ]);
  }

  function uriOf(path: string): string {
    return root + path;
  }
  function pathOf(uri: string): string {
    return uri.startsWith(root) ? uri.slice(root.length) : uri;
  }

  function show(id: string, how?: OpenOptions): void {
    const document = (options.documentOf ?? pathOf)(id);
    if (fs.entry(document)?.kind === "folder") return;
    documents.open(document, how);
  }

  function showSettings(): void {
    if (options.settings !== undefined) documents.open(SETTINGS_DOCUMENT);
  }

  function goTo(location: SourceLocation, how?: OpenFocus): void {
    const { uri, ...at } = location;
    const peek = how?.preserveFocus === true;
    show(uri, { at, focus: !peek, ...(peek ? { preview: true } : {}) });
  }

  const configuredLanguages: readonly PlaygroundLanguage[] = [
    ...(options.language === undefined ? [] : [options.language]),
    ...(options.languages ?? []),
  ];
  const clientEntries: ClientEntry[] = [];
  const clientMap: Record<string, MonacoLanguageClient> = {};
  const seenMonaco = new Set<typeof monaco>();
  for (const lang of configuredLanguages) {
    if (clientMap[lang.id] !== undefined) continue;
    const skipEditorOpener = seenMonaco.has(lang.monaco);
    seenMonaco.add(lang.monaco);
    const made = monacoLanguageClient({
      monaco: lang.monaco,
      transport: lang.transport,
      rootUri: root,
      languageId: lang.id,
      skipEditorOpener,
      onNavigate: (uri) => {
        for (const candidate of configuredLanguages) {
          if (candidate.onNavigate?.(uri) === true) return;
        }
        show(uri);
      },
      onEdit: (uri, text) => {
        if (uri.startsWith(root)) fs.write(pathOf(uri), text);
      },
      onMessage: (message) => {
        log(
          messages.problems,
          message.type === "error" ? "error" : message.type === "warning" ? "warn" : "info",
          message.message,
        );
        if (message.type === "error") toast(message.message);
      },
      ...(lang.onCommand === undefined ? {} : { onCommand: lang.onCommand }),
      initializationOptions: lang.initializationOptions,
      ...(lang.configuration === undefined ? {} : { configuration: lang.configuration }),
    });
    untrack(() => syncDocuments(made, fs, { root, languages: { [lang.id]: lang.matches } }));
    onCleanup(() => made.dispose());
    clientEntries.push({ language: lang, client: made });
    clientMap[lang.id] = made;
  }
  const client = clientEntries[0]?.client;
  const clients: Readonly<Record<string, MonacoLanguageClient>> = clientMap;

  function clientForPath(path: string): ClientEntry | undefined {
    return clientEntries.find((entry) => entry.language.matches(path));
  }

  editorCommands(() => editors().get(documents.active() ?? ""));
  const languageProblemSources = clientEntries.map((entry) =>
    workspaceProblems(entry.client, { root }),
  );
  const [monacoProblems, setMonacoProblems] = createSignal<readonly Problem[]>([]);
  const primaryMonaco = clientEntries[0]?.language.monaco;
  if (
    primaryMonaco !== undefined &&
    typeof primaryMonaco.editor?.onDidChangeMarkers === "function" &&
    typeof primaryMonaco.editor?.getModelMarkers === "function"
  ) {
    const monacoApi = primaryMonaco;
    const lspOwners = new Set<string>();
    for (const entry of clientEntries) {
      lspOwners.add(entry.language.id);
      lspOwners.add(`lsp:${entry.language.id}`);
    }
    function syncMarkers(): void {
      const next: Problem[] = [];
      for (const marker of monacoApi.editor.getModelMarkers({})) {
        if (lspOwners.has(marker.owner)) continue;
        // Skip Hint markers (e.g. deprecated strikethroughs) so Problems shows actionable diagnostics only.
        if (marker.severity < monacoApi.MarkerSeverity.Info) continue;
        const uri = marker.resource.toString();
        if (!uri.startsWith(root)) continue;
        const path = pathOf(uri);
        if (clientEntries.some((entry) => entry.language.matches(path))) continue;
        const severity: Problem["severity"] =
          marker.severity >= monacoApi.MarkerSeverity.Error
            ? "error"
            : marker.severity >= monacoApi.MarkerSeverity.Warning
              ? "warning"
              : "info";
        next.push({
          severity,
          message: marker.message,
          location: {
            uri: path,
            line: marker.startLineNumber,
            column: marker.startColumn,
          },
          source: marker.owner || "editor",
        });
      }
      setMonacoProblems(next);
    }
    const disposable = monacoApi.editor.onDidChangeMarkers(syncMarkers);
    syncMarkers();
    onCleanup(() => disposable.dispose());
  }
  const [built, setBuilt] = createSignal<readonly Problem[]>([]);
  const found = createMemo<Problem[]>(() => [
    ...languageProblemSources.flatMap((source) => source()),
    ...monacoProblems(),
    ...built(),
    ...(preview()?.server.status().problems ?? []),
  ]);

  const [buildTask, setBuildTask] = createSignal<StatusTask | undefined>(undefined);
  let building: AbortController | undefined;
  onCleanup(() => building?.abort());

  async function build(): Promise<readonly Problem[] | undefined> {
    const adapter = options.build;
    if (adapter === undefined) return undefined;
    building?.abort();
    const mine = new AbortController();
    building = mine;
    const named = adapter.label ?? messages.build;
    setBuildTask({ id: "build", label: adapter.label ?? messages.building });
    try {
      const problems = await adapter.run({
        fs,
        signal: mine.signal,
        progress: (step, fraction) => {
          if (mine.signal.aborted) return;
          setBuildTask({
            id: "build",
            label: step,
            ...(fraction === undefined ? {} : { progress: fraction }),
          });
        },
        log: (level, text) => log(named, level, text),
      });
      if (mine.signal.aborted) return undefined;
      setBuilt(problems);
      return problems;
    } catch (error) {
      if (mine.signal.aborted) return undefined;
      const reason = error instanceof Error ? error.message : String(error);
      log(named, "error", reason);
      toast.error(messages.buildFailed(reason));
      return undefined;
    } finally {
      if (building === mine) {
        building = undefined;
        setBuildTask(undefined);
      }
    }
  }

  // The preview's runner as soon as it is made: a signal's write lands only at the next flush.
  let previewRunner: TestProvider | undefined;
  const tests = workspaceTests({
    fs,
    providers: () => [
      ...(options.tests ?? []),
      ...(previewRunner === undefined ? [] : [previewRunner]),
    ],
  });
  onCleanup(() => tests.dispose());

  const previewOptions = options.preview;
  const present = createMemo(() =>
    previewOptions === undefined ? false : (previewOptions.present ?? defaultPresent)(fs),
  );
  // The origin runs the workspace's TypeScript tests too, so they start it without a page.
  const needed = createMemo(() => present() || fs.files().some(isTestFile));
  const DEFAULT_ESBUILD_WASM = "https://cdn.jsdelivr.net/npm/esbuild-wasm@0.28.2/esbuild.wasm";
  let starting = false;
  createEffect(needed, (has) => {
    if (!has || previewOptions === undefined) return;
    if (untrack(preview) !== undefined || starting) return;
    const crossOrigin = hasCrossOriginPreview(previewOptions.origin);
    starting = true;
    const origin = crossOrigin ? previewOptions.origin! : "https://preview.barq.invalid";
    const wasmURL =
      previewOptions.wasmURL ?? (crossOrigin ? origin + PREVIEW_COMPILER : DEFAULT_ESBUILD_WASM);
    void Promise.resolve(previewOptions.npm?.() ?? {})
      .then((npm) => {
        const server = previewServer({
          fs,
          wasmURL,
          ...(crossOrigin ? { refreshURL: origin + PREVIEW_REFRESH } : {}),
          npm,
          tests: isTestFile,
          ...(previewOptions.adapter === undefined ? {} : { adapter: previewOptions.adapter }),
        });
        if (previewOptions.onDeclarations !== undefined) {
          const notifyDecls = previewOptions.onDeclarations;
          function pushDecls(): void {
            void server.declarations().then((decls) => {
              if (Object.keys(decls).length > 0) notifyDecls(decls);
            });
          }
          server.onUpdate(pushDecls);
          void server.build().then(pushDecls);
        }
        const console = previewConsole({ server, origin });
        const runner = crossOrigin
          ? previewTests({
              server,
              origin,
              console,
              ...(previewOptions.testServices === undefined
                ? {}
                : { services: previewOptions.testServices }),
            })
          : srcdocTestProvider({
              server,
              console,
              ...(previewOptions.testServices === undefined
                ? {}
                : { services: previewOptions.testServices }),
            });
        previewRunner = runner;
        setPreview({ server, console, tests: runner });
        void tests.refresh();
      })
      .catch((error: unknown) => {
        log(messages.preview, "error", error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        starting = false;
      });
  });
  onCleanup(() => {
    const running = untrack(preview);
    running?.tests?.dispose();
    running?.console.dispose();
    running?.server.dispose();
  });

  function opened(how: OpenedHow): void {
    if (how !== "shared") clearUrlState({ key: shareKey });
    building?.abort();
    building = undefined;
    setBuildTask(undefined);
    setBuilt([]);
    const previewed =
      previewOptions !== undefined && (previewOptions.present ?? defaultPresent)(fs);
    options.onOpen?.({ ...current, how, previewed });
    untrack(layout)?.toggleAside(previewed);
  }

  function load(tree: VirtualFsTree, entry: string | undefined): void {
    documents.close(documents.list());
    fs.load(tree);
    const shown = entry !== undefined && fs.exists(entry) ? entry : fs.files()[0];
    if (shown !== undefined) documents.open(shown);
  }

  async function save(name?: string): Promise<void> {
    const id = current.id ?? projectId();
    const named = name?.trim() || current.name;
    await projects.save({
      id,
      name: named,
      ...(current.template === undefined ? {} : { template: current.template }),
      files: fs.tree(),
      ...(documents.active() === undefined ? {} : { active: documents.active() }),
    });
    setProject({ id, name: named, template: current.template, key: id });
    projects.setLast(id);
  }

  function openExample(id: string): void {
    const example = examples.find((one) => one.id === id) ?? firstExample;
    if (example === undefined) return;
    setProject({
      id: undefined,
      name: example.title,
      template: example.id,
      key: `example:${example.id}`,
    });
    projects.setLast(undefined);
    load(example.files, example.entry);
    opened("example");
  }

  async function rename(id: string, name: string): Promise<void> {
    const before = current;
    // Ahead of the store: an autosave in between would write the old name back.
    if (current.id === id) setProject({ ...current, name });
    try {
      await projects.rename(id, name);
    } catch (error) {
      if (current.id === id) setProject(before);
      throw error;
    }
  }

  async function openSaved(id: string): Promise<void> {
    const saved = await projects.load(id);
    if (saved === undefined) throw new Error("That project is no longer in this browser.");
    setProject({ id: saved.id, name: saved.name, template: saved.template, key: saved.id });
    projects.setLast(saved.id);
    load(saved.files, saved.active);
    opened("saved");
  }

  async function create(templateId: string, name: string): Promise<void> {
    const template = options.templates?.find((one) => one.id === templateId);
    if (template === undefined) throw new Error(`No template ${templateId}.`);
    const made = await template.create(name);
    const id = projectId();
    setProject({ id, name, template: template.id, key: id });
    load(made.files, made.entry);
    await save(name);
    opened("created");
    toast.success(messages.saved(name));
  }

  async function importFiles(name: string, files: VirtualFsTree): Promise<void> {
    const id = projectId();
    setProject({ id, name, template: messages.importedName, key: id });
    load(files, undefined);
    await save(name);
    opened("imported");
  }

  let autosave: ReturnType<typeof setTimeout> | undefined;
  const stopAutosave = fs.onChange((change) => {
    if (change.kind === "load" || current.id === undefined) return;
    clearTimeout(autosave);
    autosave = setTimeout(() => void save(), 1000);
  });
  onCleanup(() => {
    stopAutosave();
    clearTimeout(autosave);
  });

  onSettled(() => {
    void (async () => {
      const shared = await readUrlState<Shared>({
        key: shareKey,
      });
      if (shared?.tree !== undefined && typeof shared.tree === "object") {
        setProject({ id: undefined, name: messages.sharedName, template: "shared", key: "shared" });
        load(shared.tree, shared.active);
        opened("shared");
        return;
      }
      const last = projects.last();
      if (last !== undefined) {
        try {
          await openSaved(last);
          return;
        } catch {
          projects.setLast(undefined);
        }
      }
      if (firstExample !== undefined) openExample(firstExample.id);
    })();
  });

  function binaries(): string[] {
    return fs.files().filter((path) => fs.read(path) === undefined);
  }

  function downloadCurrent(): void {
    downloadProject(current.name, fs.tree());
  }

  async function downloadSaved(id: string): Promise<void> {
    const saved = await projects.load(id);
    if (saved !== undefined) downloadProject(saved.name, saved.files);
  }

  function showProjects(tab: ProjectsTab = "new"): void {
    setDialog(tab);
  }

  function newFile(): void {
    let n = 1;
    const extension = untrack(() => documents.active())?.match(/\.[^./]+$/)?.[0] ?? ".txt";
    while (fs.exists(`untitled-${String(n)}${extension}`)) n += 1;
    const path = `untitled-${String(n)}${extension}`;
    fs.write(path, "");
    show(path);
  }

  async function chooseFile(): Promise<void> {
    const files = fs.files().filter(listed);
    if (files.length === 0) return;
    const active = untrack(() => documents.active());
    const chosen = await quickPick({
      title: messages.goToFile,
      ...(active !== undefined && files.includes(active) ? { value: active } : {}),
      groups: [
        {
          id: "files",
          label: messages.explorer,
          options: files.map((path) => ({
            id: path,
            label: nameOf(path),
            description: path,
          })),
        },
      ],
    });
    if (chosen !== undefined) show(chosen);
  }

  async function chooseSymbol(): Promise<void> {
    const active = untrack(() => documents.active());
    if (active === undefined) return;
    const entry = clientForPath(active);
    if (entry === undefined) return;
    const uri = uriOf(active);
    let raw: readonly LspSymbolLike[] | undefined = untrack(() => entry.client.symbols(uri));
    if (raw === undefined || raw.length === 0) {
      try {
        const fetched = await entry.client.request<readonly LspSymbolLike[] | null>(
          "textDocument/documentSymbol",
          { textDocument: { uri } },
        );
        raw = Array.isArray(fetched) ? fetched : undefined;
      } catch {
        raw = undefined;
      }
    }
    const flat = flattenSymbols(raw ?? []);
    if (flat.length === 0) return;
    const chosen = await quickPick({
      title: messages.goToSymbol,
      groups: [
        {
          id: "symbols",
          label: nameOf(active),
          options: flat.map((sym) => {
            const parts = [
              sym.kind === undefined ? undefined : SYMBOL_KINDS[sym.kind],
              sym.detail,
              `:${String(sym.line)}`,
            ].filter((part): part is string => part !== undefined && part !== "");
            return {
              id: sym.id,
              label: sym.name,
              description: parts.join(" · "),
            };
          }),
        },
      ],
    });
    if (chosen === undefined) return;
    const picked = flat.find((sym) => sym.id === chosen);
    if (picked !== undefined) {
      goTo({ uri: active, line: picked.line, column: picked.column });
    }
  }

  async function chooseExample(): Promise<void> {
    const id = await quickPick({
      title: messages.openExample,
      ...(current.template === undefined ? {} : { value: current.template }),
      groups: [
        {
          id: "examples",
          label: messages.openExample,
          options: examples.map((one) => ({
            id: one.id,
            label: one.title,
            ...(one.description === undefined ? {} : { description: one.description }),
          })),
        },
      ],
    });
    if (id !== undefined) openExample(id);
  }

  function failedIds(): string[] {
    const out: string[] = [];
    (function walk(nodes: readonly TestNode[]): void {
      for (const node of nodes) {
        if (node.children === undefined && node.status === "failed") out.push(node.id);
        if (node.children !== undefined) walk(node.children);
      }
    })(tests.tests());
    return out;
  }

  useCommands(() => [
    {
      heading: messages.file,
      actions: [
        { label: messages.newProject, onSelect: () => showProjects("new") },
        { label: messages.openProject, onSelect: () => showProjects("projects") },
        { label: messages.importProject, onSelect: () => showProjects("import") },
        { label: messages.downloadProject, onSelect: downloadCurrent },
        {
          label: messages.saveProject,
          keys: "mod+s",
          onSelect: () => void save().then(() => toast.success(messages.saved(current.name))),
        },
        { label: messages.shareProject, keys: "mod+shift+s", onSelect: () => setSharing(true) },
        { label: messages.newFile, keys: "mod+alt+n", onSelect: newFile },
        { label: messages.goToFile, keys: "mod+p", onSelect: () => void chooseFile() },
        ...(clientEntries.length === 0
          ? []
          : [
              {
                label: messages.goToSymbol,
                keys: "mod+shift+o",
                onSelect: () => void chooseSymbol(),
              },
            ]),
        ...(examples.length === 0
          ? []
          : [{ label: messages.openExample, onSelect: () => void chooseExample() }]),
      ],
    },
    ...(options.build === undefined
      ? []
      : [
          {
            heading: messages.build,
            actions: [
              {
                label: options.build.label ?? messages.runBuild,
                keys: "mod+shift+b",
                onSelect: () => void build(),
              },
            ],
          },
        ]),
    {
      heading: messages.tests,
      actions: [
        {
          label: messages.runAllTests,
          keys: "mod+shift+t",
          onSelect: () => {
            untrack(layout)?.showView("tests");
            void tests.run();
          },
        },
        { label: messages.rerunFailedTests, onSelect: () => void tests.run(failedIds()) },
      ],
    },
    {
      heading: messages.view,
      actions: [
        ...(options.settings === undefined
          ? []
          : [{ label: messages.openSettings, keys: "mod+,", onSelect: showSettings }]),
        ...(options.settings?.commands() ?? []),
        ...(options.repl === undefined
          ? []
          : [
              {
                label: messages.focusRepl,
                keys: "mod+`",
                onSelect: () => {
                  untrack(layout)?.showPanel("repl");
                  untrack(repl)?.focus();
                },
              },
            ]),
        ...(options.terminal === undefined
          ? []
          : [
              {
                label: messages.focusTerminal,
                keys: options.repl === undefined ? "mod+`" : "mod+shift+`",
                onSelect: () => {
                  untrack(layout)?.showPanel("terminal");
                  options.terminal?.onFocus?.();
                },
              },
            ]),
      ],
    },
  ]);

  const settings = options.settings;

  function settingsEditor(own: Settings<SettingSpecs>): DocumentEditor {
    return {
      id: "settings",
      matches: (id) => id === SETTINGS_DOCUMENT,
      label: () => ({ label: messages.settings, icon: <SettingsIcon /> }),
      render: () => (
        <SettingsEditor
          settings={own}
          words={{
            settings: messages.settings,
            search: messages.searchSettings,
            general: messages.generalSettings,
            contents: messages.settingsContents,
          }}
        />
      ),
    };
  }

  function fileEditor(slot: PlaygroundEditorSlot | undefined): DocumentEditor {
    return {
      id: "file",
      matches: (id) => documents.isFile(id),
      label: (id) => ({ label: nameOf(id), title: id }),
      ...(slot?.actions === undefined ? {} : { actions: (doc) => slot.actions?.(doc.id) }),
      render: (doc) => (
        <Show
          when={fs.read(doc.id) !== undefined}
          fallback={<BinaryFile fs={fs} path={doc.id} messages={messages} />}
        >
          <MonacoEditor
            label={nameOf(doc.id)}
            uri={uriOf(doc.id)}
            reveal={doc.reveal()}
            lsp={clientForPath(doc.id)?.client}
            value={fs.read(doc.id) ?? ""}
            inlineAnnotations={slot?.annotations?.(doc.id)}
            coverage={slot?.coverage?.(doc.id)}
            onChange={(text) => fs.write(doc.id, text)}
            onCursorChange={setCursor}
            onSubmit={() => slot?.onSubmit?.(doc.id)}
            onEditor={(editor) => {
              setEditors((before) => new Map(before).set(doc.id, editor));
              return () =>
                setEditors((before) => {
                  const next = new Map(before);
                  next.delete(doc.id);
                  return next;
                });
            }}
            class={place.fill}
            flush
            lineNumbers
            folding
            minHeight="100%"
            maxHeight="100%"
          />
        </Show>
      ),
    };
  }

  function App(props: PlaygroundAppProps): JSXElement {
    const problems = createMemo<Problem[]>(() => [...(props.problems ?? []), ...found()]);
    const problemControls = resultTreeControls();
    const shared = createMemo(() => {
      void sharing();
      return { tree: fs.toJSON(), active: documents.active() ?? "" };
    });

    function activeSymbols(): readonly LspDocumentSymbol[] {
      const active = documents.active();
      if (active === undefined) return [];
      const entry = clientForPath(active);
      if (entry === undefined) return [];
      return entry.client.symbols(uriOf(active)) ?? [];
    }

    function outlineNodesOf(
      path: string,
      symbols: readonly LspDocumentSymbol[],
      parent = "",
    ): OutlineNode[] {
      return symbols.map((sym, index) => {
        const start = sym.selectionRange?.start ?? sym.range?.start;
        const line = (start?.line ?? 0) + 1;
        const column = (start?.character ?? 0) + 1;
        const nodeId = `${parent}${String(index)}:${sym.name}:${String(line)}`;
        return {
          id: nodeId,
          label: (
            <button
              type="button"
              class={explorerStyles.symbolButton}
              onClick={() => goTo({ uri: path, line, column })}
            >
              <span>{sym.name}</span>
              <Show when={sym.detail !== undefined && sym.detail !== ""}>
                <span class={explorerStyles.symbolDetail}>{sym.detail}</span>
              </Show>
            </button>
          ),
          ...(sym.children !== undefined && sym.children.length > 0
            ? { children: outlineNodesOf(path, sym.children, `${nodeId}/`) }
            : {}),
        };
      });
    }

    function views(): WorkbenchView[] {
      return [
        {
          id: "explorer",
          label: messages.explorer,
          icon: <Files />,
          keys: "mod+shift+e",
          content: () => (
            <div class={explorerStyles.root}>
              <FileExplorer
                fs={fs}
                title={messages.explorer}
                include={listed}
                {...(props.fileIcon === undefined ? {} : { icon: props.fileIcon })}
                activePath={documents.active()}
                onOpen={show}
                class={explorerStyles.files}
              />
              <Show when={activeSymbols().length > 0}>
                <PaneSection
                  title={messages.outline}
                  count={countSymbols(activeSymbols())}
                  defaultOpen
                  bodyPadding="padded"
                  maxBodyHeight="14rem"
                >
                  <OutlineView
                    aria-label={messages.outline}
                    nodes={outlineNodesOf(documents.active() ?? "", activeSymbols())}
                    guides
                    ordered={false}
                  />
                </PaneSection>
              </Show>
            </div>
          ),
        },
        {
          id: "search",
          label: messages.search,
          icon: <Search />,
          keys: "mod+shift+f",
          content: () => (
            <WorkspaceSearch
              fs={fs}
              include={listed}
              onOpen={(location) => {
                const { uri, ...at } = location;
                show(uri, { at, preview: true });
              }}
            />
          ),
        },
        {
          id: "tests",
          label: messages.tests,
          icon: <FlaskConical />,
          ...(tests.counts().failed > 0 ? { badge: tests.counts().failed } : {}),
          content: () => (
            <Pane title={messages.tests}>
              <TestResults
                flush
                tests={tests.tests()}
                running={tests.running()}
                onRun={(id) => void tests.run([id])}
                onRunAll={() => void tests.run()}
                onRerunFailed={(ids) => void tests.run(ids)}
                onStop={() => tests.stop()}
                onSelect={(location, _, how) => goTo(location, how)}
                coverage={props.coverage}
                onShowCoverage={props.onShowCoverage}
                empty={
                  props.testsEmpty ?? (
                    <EmptyState
                      placement="section"
                      icon={<FlaskConical />}
                      heading={messages.noTests}
                      description={messages.noTestsHint}
                    />
                  )
                }
              />
            </Pane>
          ),
        },
        ...(props.views ?? []),
      ];
    }

    function panels(): WorkbenchPanel[] {
      const running = preview();
      const own = options.repl;
      const term = options.terminal;
      return [
        ...(running === undefined
          ? []
          : [
              {
                id: "console",
                label: messages.console,
                count: running.console.counts().error,
                keys: "g c",
                content: () => (
                  <PreviewConsoleView
                    console={running.console}
                    height="100%"
                    flush
                    onOpenLocation={goTo}
                  />
                ),
              } satisfies WorkbenchPanel,
            ]),
        ...(term === undefined
          ? []
          : [
              {
                id: "terminal",
                label: term.label ?? messages.terminal,
                keys: "g t",
                ...(term.actions === undefined ? {} : { actions: term.actions }),
                content: term.content,
              } satisfies WorkbenchPanel,
            ]),
        ...(own === undefined
          ? []
          : [
              {
                id: "repl",
                label: messages.repl,
                keys: "g r",
                actions: () => (
                  <>
                    {own.actions?.()}
                    <IconButton
                      label={messages.copyRepl}
                      size="xs"
                      tooltipSide="bottom"
                      onPress={() => {
                        const text = repl()?.plainText() ?? "";
                        if (text === "") return;
                        void navigator.clipboard
                          ?.writeText(text)
                          .then(() => toast(messages.copied))
                          .catch(() => {});
                      }}
                    >
                      <Copy />
                    </IconButton>
                    <IconButton
                      label={messages.clearRepl}
                      size="xs"
                      tooltipSide="bottom"
                      onPress={() => repl()?.clear()}
                    >
                      <Eraser />
                    </IconButton>
                  </>
                ),
                content: () => (
                  <Repl
                    aria-label={own.label}
                    toolbar={false}
                    fill
                    flush
                    prompt={own.prompt}
                    {...(own.isComplete === undefined ? {} : { isComplete: own.isComplete })}
                    storageKey={`${options.id}-repl`}
                    {...(own.placeholder === undefined
                      ? {}
                      : { inputPlaceholder: own.placeholder })}
                    {...(own.hint === undefined ? {} : { inputHint: own.hint })}
                    commands={own.commands?.() ?? []}
                    {...(own.complete === undefined ? {} : { complete: own.complete })}
                    starters={own.starters?.() ?? []}
                    {...(own.closePairs === undefined ? {} : { closePairs: own.closePairs })}
                    context={own.context?.()}
                    handle={setRepl}
                    onSubmit={own.evaluate}
                  />
                ),
              } satisfies WorkbenchPanel,
            ]),
        {
          id: "problems",
          label: messages.problems,
          count: problems().length,
          keys: "g p",
          actions: () => <problemControls.Controls />,
          content: () => (
            <ProblemsPanel
              flush
              controls={problemControls}
              problems={problems()}
              onSelect={(location, _, how) => goTo(location, how)}
              empty={
                <EmptyState
                  placement="section"
                  heading={messages.noProblems}
                  description={messages.noProblemsHint}
                />
              }
            />
          ),
        },
        {
          id: "output",
          label: messages.output,
          keys: "g o",
          actions: () => (
            <IconButton
              label={messages.clearOutput}
              size="xs"
              tooltipSide="bottom"
              isDisabled={output().length === 0}
              onPress={() => setOutput([])}
            >
              <Eraser />
            </IconButton>
          ),
          content: () => (
            <ConsoleLogView entries={output()} height="100%" timestamps="auto" defaultFollow />
          ),
        },
        ...(props.panels ?? []),
      ];
    }

    function documentEditors(): DocumentEditor[] {
      return [
        ...(settings === undefined ? [] : [settingsEditor(settings)]),
        ...(props.editors ?? []),
        fileEditor(props.editor),
      ];
    }

    function languageName(): string | undefined {
      const active = documents.active();
      if (active === undefined) return undefined;
      return props.languageOf?.(active) ?? languageLabel(languageOfPath(active));
    }

    function activeClientEntry(): ClientEntry | undefined {
      const active = documents.active();
      return (active === undefined ? undefined : clientForPath(active)) ?? clientEntries[0];
    }

    return (
      <>
        <ProjectsDialog
          open={dialog() !== undefined}
          onOpenChange={(open) => {
            if (!open) setDialog(undefined);
          }}
          tab={dialog()}
          store={projects}
          current={project().id}
          templates={(options.templates ?? []).map((one): ProjectTemplate => ({
            id: one.id,
            label: one.label,
            ...(one.description === undefined ? {} : { description: one.description }),
            ...(one.thumbnail === undefined ? {} : { thumbnail: one.thumbnail }),
          }))}
          examples={examples.map((one): ProjectTemplate => ({
            id: one.id,
            label: one.title,
            ...(one.description === undefined ? {} : { description: one.description }),
          }))}
          onCreate={create}
          onOpenExample={openExample}
          onOpen={openSaved}
          onRename={rename}
          onImport={importFiles}
          onDownload={downloadCurrent}
          onShare={() => setSharing(true)}
          onDownloadSaved={downloadSaved}
          {...(options.validateName === undefined ? {} : { validateName: options.validateName })}
        />
        <Workbench
          fill={props.fill ?? "viewport"}
          aria-label={props["aria-label"]}
          storageKey={options.id}
          handle={setLayout}
          brand={props.brand}
          project={{
            label: project().name,
            onPress: () => showProjects(project().id === undefined ? "new" : "projects"),
          }}
          palette
          barStart={props.barStart}
          barEnd={
            <>
              {props.barEnd}
              <Show when={present()}>
                <Button
                  size="xs"
                  variant={layout()?.asideOpen() === true ? "secondary" : "outline"}
                  onPress={() => layout()?.toggleAside()}
                >
                  <Globe aria-hidden="true" />
                  {messages.preview}
                </Button>
              </Show>
              <ToolbarSeparator />
              <IconButton
                label={messages.download}
                size="xs"
                tooltipSide="bottom"
                onPress={downloadCurrent}
              >
                <Download />
              </IconButton>
              <ShareDialog
                state={shared()}
                stateKey={shareKey}
                open={sharing()}
                onOpenChange={setSharing}
                {...(binaries().length === 0
                  ? {}
                  : { description: messages.shareLeftOut(binaries()) })}
                trigger={
                  <IconButton label={messages.share} size="xs" tooltipSide="bottom">
                    <Share2 />
                  </IconButton>
                }
              />
              <ThemeToggle size="icon-xs" />
            </>
          }
          status={
            <StatusBar
              start={props.statusStart}
              end={props.statusEnd}
              language={languageName()}
              server={activeClientEntry()?.client}
              serverName={activeClientEntry()?.language.serverName}
              cursor={cursor()}
              problems={problemCounts(problems())}
              onProblemsClick={() => layout()?.showPanel("problems")}
              taskDelay={200}
              tasks={[
                ...(buildTask() === undefined ? [] : [buildTask() as StatusTask]),
                ...(tests.running() ? [{ id: "tests", label: messages.runningTests }] : []),
                ...(props.tasks ?? []),
              ]}
            />
          }
          views={views()}
          activityEnd={
            settings === undefined ? undefined : (
              <IconButton
                label={messages.settings}
                shortcut={keysText("mod+,")}
                tooltipSide="right"
                slot="playground-settings-gear"
                isPressed={documents.active() === SETTINGS_DOCUMENT}
                onPress={showSettings}
              >
                <SettingsIcon />
              </IconButton>
            )
          }
          panels={panels()}
          aside={
            previewOptions === undefined
              ? undefined
              : {
                  label: messages.preview,
                  content: () => (
                    <Show
                      when={present() ? preview() : undefined}
                      // Keyed: the frame belongs to one running preview, and a
                      // project without a page must not read it once it is gone.
                      keyed
                      fallback={
                        <div class={panel.padded}>
                          <EmptyState
                            placement="section"
                            icon={<Globe />}
                            heading={!present() ? messages.noPage : messages.previewStarting}
                            description={
                              !present() ? messages.noPageHint : messages.previewStartingHint
                            }
                          />
                        </div>
                      }
                    >
                      {(running: PlaygroundPreviewRunning) => (
                        <PreviewFrame
                          server={running.server}
                          origin={previewOptions.origin ?? ""}
                          console={running.console}
                          onOpenLocation={goTo}
                        />
                      )}
                    </Show>
                  ),
                }
          }
        >
          <DocumentArea
            aria-label="Open files"
            documents={documents}
            editors={documentEditors()}
            empty={
              <EmptyState
                placement="section"
                icon={<FileCode />}
                heading={messages.noFile}
                description={messages.noFileHint}
              />
            }
          />
        </Workbench>
      </>
    );
  }

  return {
    fs,
    documents,
    projects,
    client,
    clients,
    tests,
    messages,
    project,
    preview: () => {
      const running = preview();
      return running === undefined
        ? undefined
        : { server: running.server, console: running.console };
    },
    problems: found,
    build,
    building: () => buildTask() !== undefined,
    output,
    log,
    layout,
    repl,
    pathOf,
    uriOf,
    show,
    showSettings,
    goTo,
    save,
    openExample,
    openSaved,
    create,
    importFiles,
    showProjects,
    share: () => setSharing(true),
    App,
  };
}
