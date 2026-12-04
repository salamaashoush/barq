# @barqjs/arc-monaco

Monaco editor, side-by-side/inline diff viewer, live Arc theme synchronization with 16 built-in themes, and a reactive Language Server Protocol (LSP) client bridge for `@barqjs/arc`.

`monaco-editor` is loaded lazily via `loadMonaco()` on the client, so server-side rendering never evaluates browser globals and pages that do not mount an editor pay zero upfront Monaco cost. Worker bootstrapping (`ensureMonacoWorkers`) configures a safe fallback `MonacoEnvironment` automatically without requiring a heavyweight bundler plugin.

## Installation

```bash
bun add @barqjs/arc-monaco
# or
npm install @barqjs/arc-monaco
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/arc-code @barqjs/core @barqjs/css @barqjs/ui @barqjs/web
```

`@barqjs/arc-code` owns the language types both language clients share (`ClientStatus`, `ProgressTask`, `PublishedDiagnostics`, `ServerMessage`, `Transport`, `LanguageDefinition`), imported from its CodeMirror-free `@barqjs/arc-code/language` entry, so a Monaco page loads no CodeMirror.

`monaco-editor` and `vscode-languageserver-protocol` are installed as direct dependencies.

## Quick Start

```tsx
import { createSignal } from "@barqjs/core";
import { MonacoDiff, MonacoEditor } from "@barqjs/arc-monaco";

export function EditorShowcase() {
  const [source, setSource] = createSignal('export function greet(name: string) {\n  return `Hello, ${name}`;\n}\n');

  return (
    <div>
      <MonacoEditor
        label="Source file"
        language="typescript"
        uri="file:///workspace/greet.ts"
        value={source()}
        onChange={setSource}
        marks={[{ line: 2, tone: "info", label: "Active expression" }]}
        inlineAnnotations={[{ line: 2, text: "0.4 ms" }]}
      />

      <MonacoDiff
        label="Changes"
        language="typescript"
        original={'const mode = "dev";'}
        modified={'const mode = "prod";'}
        sideBySide
      />
    </div>
  );
}
```

### Connecting an LSP Server

`monacoLanguageClient` bridges any JSON-RPC `Transport` (structurally compatible with `portTransport` from `@barqjs/arc-code`) to Monaco's completion, hover, signature help, diagnostics, semantic tokens, inlay hints, code lenses, code actions, formatting, go-to-definition, peek references, and workspace edits:

```tsx
import { loadMonaco, monacoLanguageClient, MonacoEditor } from "@barqjs/arc-monaco";
import { portTransport } from "@barqjs/arc-code";

async function startLsp(worker: Worker, onNavigate: (uri: string) => void) {
  const monaco = await loadMonaco();
  const client = monacoLanguageClient({
    monaco,
    transport: () => portTransport(worker),
    rootUri: "file:///workspace/",
    languageId: "typescript",
    onNavigate: (uri) => onNavigate(uri),
  });

  client.open("file:///workspace/main.ts", "const x: number = 1;\n");
  return client;
}

export function LspEditor(props: {
  client: Awaited<ReturnType<typeof startLsp>>;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <MonacoEditor
      uri="file:///workspace/main.ts"
      language="typescript"
      value={props.value}
      onChange={props.onChange}
      lsp={props.client}
    />
  );
}
```

### A language of your own, and TOML

`defineMonacoLanguage` takes the same `LanguageDefinition` arc-code's `defineLanguage` takes (keywords, types, constants, builtins, macros, operators, strings, comments with doc comments, brackets, calls before or after their bracket, members, the names declaring keywords introduce, type names by their shape) and registers its Monarch grammar, its comments, brackets and the pairs that close themselves, and the files that are in it. Called again for the same name it replaces the grammar, so a list known only later (the builtins a server reports) joins the highlighting then. TOML, which Monaco does not ship, is registered when `loadMonaco` loads it.

```ts
const monaco = await loadMonaco();
defineMonacoLanguage(monaco, {
  name: "toy",
  label: "Toy",
  extensions: [".toy"],
  keywords: ["let", "fn", "if", "else"],
  comments: { line: "#" },
});
```

`MonacoEditor` with a `uri` and no `language` takes the language Monaco knows that file's ending by, and `languageOfPath` and `languageLabel` from `@barqjs/arc-code/language` name it in a status bar.

### The page's keys inside the editor

`loadMonaco` leaves the keys the page's command menus answer (`commandKeys()` from `@barqjs/arc`, those with Control or Command) to the page inside every editor: Monaco takes Mod+K as the start of its chords, so without this the palette's key never left the editor. One binding works everywhere, as vscode.dev's palette keys do.

### The editor's commands in the palette

`editorCommands(editor)` puts Format document (Shift+Alt+F, as VS Code binds it; Mod+S stays the app's save), Rename symbol (F2), Go to definition (F12), Peek references (Shift+F12) and Go to symbol in file (Mod+Shift+O) in the command menu for the editor in front, for as long as the calling component lives.

### Revealing a place

`MonacoEditor`'s `reveal` selects a span (lines and columns from 1) and scrolls it into view, and takes focus with `focus`, each time a new object is given: what `DocumentArea`'s `OpenDocument.reveal()` hands an editor when a document opens at a place.

## Components & Capabilities

- **`MonacoEditor`**: Full standalone Monaco editor integrated with Arc's CSS tokens (`codeSurface`, `codeFrame`, `codeFlush`, `codeVars`). Supports controlled `value` and uncontrolled `defaultValue`, reference-counted `uri` models for multi-file tab switching, live `lsp` attachment, line `marks` in Arc tones, per-line trailing `inlineAnnotations` with optional markdown hover, `onCursorChange` (`line`, `column`, `selected`), `Mod+Enter` `onSubmit`, `onEditor` escape hatch with cleanup return, `readOnly`, `lineNumbers`, `wrap`, `folding`, `minimap`, `tabSize`, `flush`, and arbitrary `options`.
- **`MonacoDiff`**: Side-by-side or inline (`sideBySide={false}`) Monaco diff editor synced to Arc's live theme or any built-in/custom preset.
- **Themes & Live Arc Token Sync**: Defaults to `"arc"`, which reads live Arc CSS variables (converting `oklch()`, `oklab()`, and `color-mix()` via `cssColorToHex`) and re-syncs automatically when dark mode or tokens change (`syncMonacoTheme`, `syncArcMonacoTheme`). Ships 16 built-in themes (`MONACO_THEMES`): `arc`, `arc-dark`, `arc-light`, `tokyo-night`, `tokyo-day`, `catppuccin-mocha`, `catppuccin-latte`, `github-dark`, `github-light`, `one-dark`, `one-light`, `vesper`, `rose-pine`, `rose-pine-dawn`, `nord`, and `kanagawa`, plus `registerMonacoTheme` for custom palettes.
- **Reactive LSP Client (`monacoLanguageClient`)**: Exposes Barq signals for `diagnostics()`, `progress()`, `status()`, and `symbols(uri)`, alongside `open`, `update`, `close`, `attachEditor`, `navigate`, `format`, `findReferences`, `applyWorkspaceEdit`, `request`, `notify`, and `dispose`. A server that sends `SERVER_STOPPED` (as `serveWasmLanguageServer` does after a WebAssembly trap) is started again, up to three times in a row. The client satisfies arc-workbench's `DocumentSync`, so `syncDocuments`, `workspaceProblems` and `StatusBar`'s `server` take it as it is.

## Exports & Subpaths

Entry point: `@barqjs/arc-monaco`

| Category | Exports |
| --- | --- |
| Components | `MonacoEditor`, `MonacoDiff` |
| Languages & Commands | `defineMonacoLanguage`, `editorCommands` |
| LSP Client & Converters | `monacoLanguageClient`, `applySemanticTokensDelta`, `applyTextEditsToString`, `flattenWorkspaceEdit`, `lspMarkupToMarkdown`, `lspToMonacoCompletionKind`, `lspToMonacoHighlightKind`, `lspToMonacoPosition`, `lspToMonacoRange`, `lspToMonacoSeverity`, `lspToMonacoSymbolKind`, `monacoToLspPosition`, `monacoToLspRange` |
| Themes | `ARC_MONACO_THEME`, `MONACO_THEMES`, `applyArcMonacoTheme`, `applyMonacoTheme`, `buildMonacoThemeData`, `cssColorToHex`, `getMonacoThemeData`, `registerMonacoTheme`, `syncArcMonacoTheme`, `syncMonacoTheme` |
| Loader & Workers | `loadMonaco`, `ensureMonacoWorkers` |
| Slot Styles | `monacoEditorStyles`, `monacoDiffStyles` |
| Types | `monaco` namespace, `MonacoCursor`, `MonacoEditorProps`, `MonacoInlineAnnotation`, `MonacoReveal`, `MonacoSpan`, `MonacoDiffProps`, `LspCommandInvocation`, `MonacoLanguageClient`, `MonacoLanguageClientOptions`, `FlattenedFileEdits`, `MonacoMarkdownString`, `MonacoPositionLike`, `MonacoRangeLike`, `BuiltinMonacoThemeId`, `MonacoThemeAppearance`, `MonacoThemeMeta`, `MonacoThemeName`, `MonacoThemePalette`, `MonacoThemePreview` |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
