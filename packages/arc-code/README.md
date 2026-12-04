# @barqjs/arc-code

Code blocks, CodeMirror 6 editors, side-by-side and unified diffs, tabbed code views, terminal transcripts, and Language Server Protocol (LSP) client/worker tooling for `@barqjs/arc`.

Every language grammar loads lazily on first use, while read-only `CodeBlock`, `Highlight`, and `TerminalBlock` highlight with Lezer (or zero-grammar `highlighter="light"`) without loading the full editor. Colours and metrics bind directly to Arc's `code-*` CSS tokens (`--code-font-size`, `--code-line-height`, etc.), so light/dark mode and brand themes update live editors without reconfiguration.

## Installation

```bash
bun add @barqjs/arc-code
# or
npm install @barqjs/arc-code
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/aria @barqjs/core @barqjs/css @barqjs/lucide @barqjs/ui @barqjs/web
```

CodeMirror 6 packages, `@lezer/highlight`, and `vscode-languageserver-protocol` are installed as direct dependencies.

## Quick Start

```tsx
import { createSignal } from "@barqjs/core";
import { CodeBlock, CodeDiff, CodeEditor, TerminalBlock } from "@barqjs/arc-code";

export function CodeExamples() {
  const [query, setQuery] = createSignal("SELECT id, name FROM projects LIMIT 10;");

  return (
    <div>
      <CodeEditor label="Query" language="sql" value={query()} onChange={setQuery} />

      <TerminalBlock code={"bun add @barqjs/arc-code\nbun run dev"} />

      <CodeDiff
        original={'{"env": "staging"}'}
        modified={'{"env": "production"}'}
        language="json"
        layout="unified"
      />

      <CodeBlock
        filename="vite.config.ts"
        language="typescript"
        code={'import barq from "@barqjs/vite";\nexport default { plugins: [barq()] };'}
        lineNumbers
      />
    </div>
  );
}
```

## Components & Capabilities

### Editors, Diffs & Blocks

- **`CodeEditor`**: Full CodeMirror 6 editor with controlled `value` or uncontrolled `defaultValue`, batched `onChange`, reactive reconfiguration (`language`, `readOnly`, `placeholder`, `lineNumbers`, `wrap`, `tabSize`, `minHeight`, `maxHeight`, `folding`, `marks`, `extensions`), accessibility labels (`label`, `labelledBy`, `description`, `describedBy`, `invalid`), `Mod+Enter` submit (`onSubmit`), `flush` mode for workbench panes, and `onView` access to the live `EditorView`. Renders a metric-matched highlighted `<pre>` during SSR and seamlessly adopts it on hydration.
- **`CodeDiff`**: Two-document diff viewer and editor powered by `@codemirror/merge`, supporting `"split"` (side-by-side) and `"unified"` layouts plus collapsible unchanged stretches (`collapseUnchanged`).
- **`CodeBlock` & `Highlight`**: Server-renderable syntax-highlighted code with optional filename/language header, `CopyButton`, CSS-drawn line numbers (excluded from clipboard copies), line `marks`, and excerpt slicing via `range` / `rangeAround`.
- **`TerminalBlock`**: Command transcripts with non-copied prompts, wrapped continuation lines, and faint output `transcript` lines excluded from copies.
- **`CodeTabs`**: Tabbed code/terminal snippets with synchronized cross-page tab selection via `group`, plus `shellQuote` for safe dynamic command construction.
- **`EditorTabs`**: Multi-document editor tab strip built on `@barqjs/arc`'s `ResponsiveTabs` with close, reorder, pin, dirty indicators, and mounted-panel persistence so undo history and scroll position survive tab switches. Pairs naturally with `FileExplorer` and `Workbench` from `@barqjs/arc-workbench`.

### Languages & Highlighting

- **Built-in languages**: `javascript`, `jsx`, `typescript`, `tsx`, `json`, `html`, `css`, `markdown`, `python`, `xml`, `yaml`, `sql`, `shell`, and `toml` (with aliases like `ts`, `yml`, `bash`). Register custom loaders with `registerLanguage` or pass a `LanguageSupport` instance directly.
- **`defineLanguage`**: Declaratively define a custom language (keywords, types, constants, builtins, macros, longest-first operators, strings, line/nested block and doc comments, calls before or after their bracket, members after `member`, names a declaring keyword introduces, type names by their shape, bracket folding/closing) with zero grammar boilerplate—works in both SSR and CodeMirror:

```ts
import { defineLanguage, registerLanguage } from "@barqjs/arc-code";

const toy = defineLanguage({
  name: "toy",
  keywords: ["fn", "let", "if", "else", "return"],
  constants: ["true", "false", "nil"],
  operators: ["==", "->", "=", "+", "-"],
  comments: { line: "#", block: { open: "#[", close: "]#", nested: true } },
});

registerLanguage("toy", async () => toy);
```

- **Lightweight highlighting**: Pass `highlighter="light"` on `CodeBlock`, `Highlight`, or `TerminalBlock` to colour shell, TOML, YAML, JSON, and TypeScript via pattern rules (`lightHighlightLines`) without loading any Lezer grammar.
- **Helpers**: `languageForContentType`, `prettyJson`, `tokenCompletions`, `highlightLines`, `highlightHtml`, `lineMarks`, `codeTheme`, `diffChrome`.

### Language Server Protocol (`languageClient` & `./worker`)

`languageClient` connects CodeMirror editors to any LSP server over a `Transport` (`portTransport` for a `Worker` or `MessagePort`, or a WebSocket adapter). Attach `extensions={client.document(uri)}` for completion (with snippets and resolve docs), markdown hover, signature help, diagnostics + quick fixes, semantic tokens (`semanticTokenClasses`), inlay hints, code lenses, code actions (`Mod+.` / `showCodeActions`), folding, formatting (`Shift+Alt+F` / `formatCode`), go-to-definition (`F12` / `goToDefinition`), references (`Shift+F12` / `findReferences`), and cross-file rename (`F2`).

Reactive signals on the client expose `diagnostics()`, `symbols(uri)` (convertible via `symbolNodes` for `@barqjs/arc-workbench`'s `OutlineView`), `progress()`, and `status()`.

The **`@barqjs/arc-code/worker`** subpath ships the CodeMirror-free server half for Web Workers:

```ts
// server.ts (run as a module worker)
import { type lsp, serveLanguageServer } from "@barqjs/arc-code/worker";

serveLanguageServer(self, {
  capabilities: { hoverProvider: true },
  requests: {
    "textDocument/hover": (_params: lsp.HoverParams) => ({
      contents: { kind: "markdown", value: "**Symbol details**" },
    }),
  },
  changed: (document, { notify }) => {
    notify("textDocument/publishDiagnostics", {
      uri: document.uri,
      diagnostics: [],
    });
  },
});
```

`typescriptServer` in `@barqjs/arc-code/worker` wraps a TypeScript language service environment (such as `@typescript/vfs`) with completion, hover, and diagnostics out of the box.

A language server compiled to WebAssembly that answers each message with the messages it has to send is served by `serveWasmLanguageServer`, the whole of its worker:

```ts
// lsp.worker.ts
import { serveWasmLanguageServer } from "@barqjs/arc-code/worker";

serveWasmLanguageServer({
  name: "Toy language server",
  load: async () => {
    const { LanguageServer, takePanic } = await import("toy-wasm");
    return { server: new LanguageServer(), panic: takePanic };
  },
  flushOn: ["workspace/didChangeConfiguration"],
});
```

Messages that arrive while the module instantiates wait for it, in order; the server's held-back work (`idle`) runs once messages stop for `quietMs`, or at once after a method in `flushOn`. A call that traps leaves the instance unusable: the worker says why, sends `SERVER_STOPPED`, and closes; arc-monaco's client starts another, and `languageClient` shows itself failed.

### Language types and file names (`./language`)

`@barqjs/arc-code/language` is the CodeMirror-free half both language clients and arc-workbench share: `LanguageDefinition` (what `defineLanguage` and arc-monaco's `defineMonacoLanguage` take), the client types (`ClientStatus`, `ProgressTask`, `PublishedDiagnostics`, `ServerMessage`, `Transport`, `TransportSource`), `SERVER_STOPPED`, and the names of languages by file: `languageOfPath("pact.toml")` is `"toml"` and `languageLabel("toml")` is `"TOML"`. A definition's `label`, `extensions` and `filenames` join them when it is defined, or through `registerLanguageFiles`. The root entry re-exports all of it.

## Exports & Subpaths

### `@barqjs/arc-code`

| Category | Exports |
| --- | --- |
| Components | `CodeEditor`, `CodeDiff`, `CodeBlock`, `Highlight`, `TerminalBlock`, `CodeTabs`, `EditorTabs` |
| Languages & Highlighting | `defineLanguage`, `languageOfPath`, `languageLabel`, `registerLanguageFiles`, `registerLanguage`, `loadLanguage`, `loadedLanguage`, `isKnownLanguage`, `languageNames`, `codeHighlighter`, `highlightHtml`, `highlightLines`, `isLightLanguage`, `lightHighlightLines`, `lightLanguageNames`, `lineMarks`, `codeTheme`, `diffChrome`, `lineCount`, `linesHtml`, `rangeAround`, `languageForContentType`, `prettyJson`, `shellQuote`, `terminalCommands`, `terminalLines`, `tokenCompletions` |
| LSP Client | `languageClient`, `portTransport`, `openCodeActions`, `showCodeActions`, `snippetTemplate`, `formatCode`, `goToDefinition`, `goToDeclaration`, `goToImplementation`, `goToTypeDefinition`, `findReferences`, `semanticTokenClasses`, `symbolNodes`, `type lsp` |
| Slot Styles | `codeTabsStyles`, `editorTabsStyles` |

### `@barqjs/arc-code/language`

| Export | Description |
| --- | --- |
| `languageOfPath`, `languageLabel`, `registerLanguageFiles` | A file's language by its name and ending, and what a reader calls it |
| `SERVER_STOPPED` | The notification a server sends when it has stopped for good |
| Types | `LanguageDefinition`, `LanguageFiles`, `StringRule`, `CommentRules`, `BlockComment`, `ClientStatus`, `ProgressTask`, `PublishedDiagnostics`, `ServerMessage`, `Transport`, `TransportSource`, `lsp` |

### `@barqjs/arc-code/worker`

| Export | Description |
| --- | --- |
| `serveLanguageServer` | JSON-RPC LSP server runner over a `Worker` or `MessagePort` with document syncing and `$/cancelRequest` aborts |
| `serveWasmLanguageServer` | A WebAssembly language server's worker: queued start, held-back work after a pause, a trap reported and the worker closed |
| `typescriptServer` | TypeScript LSP definition adapter over a virtual language service environment |
| `offsetAt`, `positionAt`, `fileOfUri` | LSP position/offset and URI conversion helpers |
| `type lsp` | Re-exported `vscode-languageserver-protocol` namespace types |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
