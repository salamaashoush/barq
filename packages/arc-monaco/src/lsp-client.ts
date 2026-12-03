import { createSignal, untrack } from "@barqjs/core";
import type * as monaco from "monaco-editor";
import type * as lsp from "vscode-languageserver-protocol";

/** JSON-RPC transport shape, structurally compatible with `@barqjs/arc-code`'s `Transport`. */
export interface Transport {
  send(message: string): void;
  subscribe(handler: (value: string) => void): void;
  unsubscribe(handler: (value: string) => void): void;
}

export type TransportSource =
  | Transport
  | Promise<Transport>
  | (() => Transport | Promise<Transport>);

export type ClientStatus = "idle" | "connecting" | "ready" | "failed" | "closed";

/** A message the server wants the user to see. */
export interface ServerMessage {
  type: "error" | "warning" | "info" | "log";
  message: string;
}

/** Work the server reports while it runs: an index, a build. */
export interface ProgressTask {
  token: lsp.ProgressToken;
  title: string;
  message?: string;
  /** From 0 to 100, when the server knows how far along it is. */
  percentage?: number;
  cancellable: boolean;
}

/** Diagnostics a server published for one file, at the version they describe. */
export interface PublishedDiagnostics {
  uri: string;
  version: number | null;
  diagnostics: readonly lsp.Diagnostic[];
}
import {
  applySemanticTokensDelta,
  applyTextEditsToString,
  flattenWorkspaceEdit,
  lspMarkupToMarkdown,
  lspToMonacoCompletionKind,
  lspToMonacoHighlightKind,
  lspToMonacoPosition,
  lspToMonacoRange,
  lspToMonacoSeverity,
  lspToMonacoSymbolKind,
  monacoToLspPosition,
  monacoToLspRange,
} from "./lsp-converters.ts";

/** A command invoked from a CodeLens or CodeAction. */
export interface LspCommandInvocation {
  command: string;
  arguments?: unknown[];
}

export interface MonacoLanguageClientOptions {
  /** Monaco instance (`import * as monaco from "monaco-editor"`). */
  monaco: typeof monaco;
  /** The JSON-RPC transport (e.g. `() => portTransport(new Worker(...))`). */
  transport: TransportSource;
  /** Workspace root URI (`file:///workspace/`). */
  rootUri: string;
  /** Primary Monaco language ID this server serves (e.g. `"pact"`). */
  languageId: string;
  /** Called when Go to Definition / Peek / `navigate()` targets a URI. */
  onNavigate?: (uri: string, range?: lsp.Range) => void;
  /** Called when a WorkspaceEdit modifies a document (including closed files). */
  onEdit?: (uri: string, text: string) => void;
  /** Called on `window/showMessage` notifications from the server. */
  onMessage?: (message: ServerMessage) => void;
  /** Called when a CodeLens or CodeAction invokes a command; return true if handled locally. */
  onCommand?: (command: LspCommandInvocation) => boolean;
  /** Sent in `initialize.initializationOptions`. */
  initializationOptions?: unknown;
  /** Answers `workspace/configuration` requests for a section. */
  configuration?: (section: string) => unknown;
}

export interface MonacoLanguageClient {
  /** Published diagnostics across all documents (reactive Barq signal). */
  diagnostics(): readonly PublishedDiagnostics[];
  /** Active work-done progress tasks (reactive Barq signal). */
  progress(): readonly ProgressTask[];
  /** Server lifecycle state (reactive Barq signal). */
  status(): ClientStatus;
  /** Cached document symbols for `uri` (reactive Barq signal). */
  symbols(uri: string): readonly lsp.DocumentSymbol[] | undefined;
  /** Opens a document in the language server (and ensures a Monaco model exists). */
  open(uri: string, text: string, languageId?: string): void;
  /** Pushes updated document text to the language server. */
  update(uri: string, text: string): void;
  /** Closes a document in the language server. */
  close(uri: string): void;
  /** Sends a custom or standard LSP request. */
  request<T = unknown>(method: string, params: unknown): Promise<T>;
  /** Sends a custom or standard LSP notification. */
  notify(method: string, params: unknown): void;
  /** Navigates to a URI and optional LSP range. */
  navigate(uri: string, range?: lsp.Range): void;
  /** Registers an active Monaco editor instance for navigation and markers. */
  attachEditor(uri: string, editor: monaco.editor.IStandaloneCodeEditor): () => void;
  /** Runs LSP document formatting on the currently attached editor for `uri`. */
  format(uri: string): Promise<void>;
  /** Triggers Monaco's native Peek References on the attached editor for `uri`. */
  findReferences(uri: string, position?: lsp.Position): void;
  /** Applies an LSP `WorkspaceEdit` across open models and `onEdit`. */
  applyWorkspaceEdit(edit: lsp.WorkspaceEdit): void;
  /** Disposes all Monaco providers, models, and the underlying transport. */
  dispose(): void;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
}

interface DocRecord {
  version: number;
  text: string;
  languageId: string;
}

interface SemanticTokenCacheEntry {
  resultId: string;
  data: Uint32Array;
}

interface JsonRpcError {
  code?: number;
  message?: string;
}

interface JsonRpcMessage {
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: JsonRpcError;
}

interface ConfigurationItem {
  section?: string;
}

interface ConfigurationParams {
  items?: ConfigurationItem[];
}

interface ShowMessageParams {
  type?: number;
  message?: string;
}

interface ProgressValue {
  kind: "begin" | "report" | "end";
  title?: string;
  message?: string;
  percentage?: number;
  cancellable?: boolean;
}

interface ProgressParams {
  token: string | number;
  value: ProgressValue;
}

interface PrepareRenameRange {
  range: lsp.Range;
  placeholder: string;
}

interface PrepareRenameDefault {
  defaultBehavior: boolean;
}

type PrepareRenameResponse = lsp.Range | PrepareRenameRange | PrepareRenameDefault | null;

interface CloseableTransport extends Transport {
  close?: () => void;
  terminate?: () => void;
}

const MSG_TYPES = ["error", "warning", "info", "log"] as const;

export function monacoLanguageClient(options: MonacoLanguageClientOptions): MonacoLanguageClient {
  const m = options.monaco;
  const languageId = options.languageId;
  const [diagnostics, setDiagnostics] = createSignal<readonly PublishedDiagnostics[]>([], {
    ownedWrite: true,
  });
  const [progress, setProgress] = createSignal<readonly ProgressTask[]>([], { ownedWrite: true });
  const [status, setStatus] = createSignal<ClientStatus>("connecting", { ownedWrite: true });
  const [symbolMap, setSymbolMap] = createSignal<
    ReadonlyMap<string, readonly lsp.DocumentSymbol[]>
  >(new Map(), {
    ownedWrite: true,
  });

  const docs = new Map<string, DocRecord>();
  const editors = new Map<string, Set<monaco.editor.IStandaloneCodeEditor>>();
  const pendingNav = new Map<string, lsp.Range>();
  const pending = new Map<number, PendingRequest>();
  const semanticTokenCache = new Map<string, SemanticTokenCacheEntry>();
  const disposables: monaco.IDisposable[] = [];

  function normalizeUri(uri: string): string {
    try {
      return m.Uri.parse(uri).toString();
    } catch {
      return uri;
    }
  }

  function activeEditorFor(uri: string): monaco.editor.IStandaloneCodeEditor | undefined {
    const set = editors.get(normalizeUri(uri));
    if (!set || set.size === 0) return undefined;
    let last: monaco.editor.IStandaloneCodeEditor | undefined;
    for (const ed of set) {
      if (ed.hasTextFocus?.()) return ed;
      last = ed;
    }
    return last;
  }

  let nextId = 1;
  let disposed = false;
  let transport: Transport | undefined;
  let readyResolve: (() => void) | undefined;
  let readyPromise = new Promise<void>((res) => {
    readyResolve = res;
  });
  let serverCapabilities: lsp.ServerCapabilities = {};
  let semanticLegend: lsp.SemanticTokensLegend = { tokenTypes: [], tokenModifiers: [] };

  const codeLensEmitter = new m.Emitter<monaco.languages.CodeLensProvider>();
  const inlayEmitter = new m.Emitter<void>();
  const tokensEmitter = new m.Emitter<void>();
  disposables.push(codeLensEmitter, inlayEmitter, tokensEmitter);

  function rawSend(msg: unknown): void {
    if (disposed || !transport) return;
    transport.send(JSON.stringify(msg));
  }

  function sendRequest<T>(method: string, params: unknown, waitReady = true): Promise<T> {
    if (disposed) return Promise.reject(new Error("language client disposed"));
    function fire(): Promise<T> {
      if (disposed || !transport) return Promise.reject(new Error("language client disposed"));
      const id = nextId++;
      return new Promise<T>((resolve, reject) => {
        pending.set(id, {
          resolve: resolve as (v: unknown) => void,
          reject,
        });
        rawSend({ jsonrpc: "2.0", id, method, params });
      });
    }
    return waitReady ? readyPromise.then(fire) : fire();
  }

  function sendNotification(method: string, params: unknown, waitReady = true): void {
    if (disposed) return;
    if (!waitReady) {
      rawSend({ jsonrpc: "2.0", method, params });
      return;
    }
    void readyPromise.then(() => {
      rawSend({ jsonrpc: "2.0", method, params });
    });
  }

  function toMarkerSeverity(severity?: lsp.DiagnosticSeverity): monaco.MarkerSeverity {
    switch (lspToMonacoSeverity(severity)) {
      case 4:
        return m.MarkerSeverity.Warning;
      case 2:
        return m.MarkerSeverity.Info;
      case 1:
        return m.MarkerSeverity.Hint;
      default:
        return m.MarkerSeverity.Error;
    }
  }

  function toHighlightKind(
    kind?: lsp.DocumentHighlightKind,
  ): monaco.languages.DocumentHighlightKind {
    switch (lspToMonacoHighlightKind(kind)) {
      case 1:
        return m.languages.DocumentHighlightKind.Read;
      case 2:
        return m.languages.DocumentHighlightKind.Write;
      default:
        return m.languages.DocumentHighlightKind.Text;
    }
  }

  function toInlayHintKind(kind?: lsp.InlayHintKind): monaco.languages.InlayHintKind | undefined {
    if (kind === 1) return m.languages.InlayHintKind.Type;
    if (kind === 2) return m.languages.InlayHintKind.Parameter;
    return undefined;
  }

  const COMPLETION_KINDS: Readonly<Record<number, monaco.languages.CompletionItemKind>> = {
    0: m.languages.CompletionItemKind.Method,
    1: m.languages.CompletionItemKind.Function,
    2: m.languages.CompletionItemKind.Constructor,
    3: m.languages.CompletionItemKind.Field,
    4: m.languages.CompletionItemKind.Variable,
    5: m.languages.CompletionItemKind.Class,
    6: m.languages.CompletionItemKind.Struct,
    7: m.languages.CompletionItemKind.Interface,
    8: m.languages.CompletionItemKind.Module,
    9: m.languages.CompletionItemKind.Property,
    10: m.languages.CompletionItemKind.Event,
    11: m.languages.CompletionItemKind.Operator,
    12: m.languages.CompletionItemKind.Unit,
    13: m.languages.CompletionItemKind.Value,
    14: m.languages.CompletionItemKind.Constant,
    15: m.languages.CompletionItemKind.Enum,
    16: m.languages.CompletionItemKind.EnumMember,
    17: m.languages.CompletionItemKind.Keyword,
    18: m.languages.CompletionItemKind.Text,
    19: m.languages.CompletionItemKind.Color,
    20: m.languages.CompletionItemKind.File,
    21: m.languages.CompletionItemKind.Reference,
    23: m.languages.CompletionItemKind.Folder,
    24: m.languages.CompletionItemKind.TypeParameter,
    27: m.languages.CompletionItemKind.Snippet,
  };

  function toCompletionKind(kind?: lsp.CompletionItemKind): monaco.languages.CompletionItemKind {
    return COMPLETION_KINDS[lspToMonacoCompletionKind(kind)] ?? m.languages.CompletionItemKind.Text;
  }

  const SYMBOL_KINDS: readonly monaco.languages.SymbolKind[] = [
    m.languages.SymbolKind.File,
    m.languages.SymbolKind.Module,
    m.languages.SymbolKind.Namespace,
    m.languages.SymbolKind.Package,
    m.languages.SymbolKind.Class,
    m.languages.SymbolKind.Method,
    m.languages.SymbolKind.Property,
    m.languages.SymbolKind.Field,
    m.languages.SymbolKind.Constructor,
    m.languages.SymbolKind.Enum,
    m.languages.SymbolKind.Interface,
    m.languages.SymbolKind.Function,
    m.languages.SymbolKind.Variable,
    m.languages.SymbolKind.Constant,
    m.languages.SymbolKind.String,
    m.languages.SymbolKind.Number,
    m.languages.SymbolKind.Boolean,
    m.languages.SymbolKind.Array,
    m.languages.SymbolKind.Object,
    m.languages.SymbolKind.Key,
    m.languages.SymbolKind.Null,
    m.languages.SymbolKind.EnumMember,
    m.languages.SymbolKind.Struct,
    m.languages.SymbolKind.Event,
    m.languages.SymbolKind.Operator,
    m.languages.SymbolKind.TypeParameter,
  ];

  function toSymbolKind(kind: lsp.SymbolKind): monaco.languages.SymbolKind {
    return SYMBOL_KINDS[lspToMonacoSymbolKind(kind)] ?? m.languages.SymbolKind.Variable;
  }

  function syncMarkers(uri: string, items: readonly lsp.Diagnostic[]): void {
    const model = m.editor.getModel(m.Uri.parse(uri));
    if (!model) return;
    const markers: monaco.editor.IMarkerData[] = items.map((d) => ({
      severity: toMarkerSeverity(d.severity),
      message: typeof d.message === "string" ? d.message : d.message.value,
      source: d.source,
      code: d.code !== undefined ? String(d.code) : undefined,
      ...lspToMonacoRange(d.range),
      relatedInformation: d.relatedInformation?.map((rel) => ({
        resource: m.Uri.parse(rel.location.uri),
        message: rel.message,
        ...lspToMonacoRange(rel.location.range),
      })),
    }));
    m.editor.setModelMarkers(model, `lsp-${languageId}`, markers);
  }

  function refreshSymbols(rawUri: string): void {
    if (disposed) return;
    const uri = normalizeUri(rawUri);
    void sendRequest<lsp.DocumentSymbol[] | lsp.SymbolInformation[] | null>(
      "textDocument/documentSymbol",
      {
        textDocument: { uri },
      },
    )
      .then((res) => {
        if (!res || res.length === 0) return;
        const nested = res.filter((s): s is lsp.DocumentSymbol => "selectionRange" in s);
        if (nested.length > 0) {
          setSymbolMap((prev) => {
            const next = new Map(prev);
            next.set(uri, nested);
            return next;
          });
        }
      })
      .catch(() => {});
  }

  function handleMessage(raw: string): void {
    if (disposed) return;
    let msg: JsonRpcMessage;
    try {
      msg = JSON.parse(raw) as JsonRpcMessage;
    } catch {
      return;
    }

    // Response to one of our requests.
    if (msg.id !== undefined && msg.method === undefined) {
      const id = typeof msg.id === "number" ? msg.id : Number(msg.id);
      const entry = pending.get(id);
      if (!entry) return;
      pending.delete(id);
      if (msg.error) {
        entry.reject(new Error(msg.error.message ?? `LSP error ${String(msg.error.code)}`));
      } else {
        entry.resolve(msg.result);
      }
      return;
    }

    // Server-to-client request.
    if (msg.id !== undefined && msg.method !== undefined) {
      let result: unknown = null;
      if (msg.method === "workspace/configuration") {
        const params = msg.params as ConfigurationParams | undefined;
        result = (params?.items ?? []).map((item) =>
          item.section !== undefined ? (options.configuration?.(item.section) ?? null) : null,
        );
      } else if (msg.method === "workspace/semanticTokens/refresh") {
        semanticTokenCache.clear();
        tokensEmitter.fire();
      } else if (msg.method === "workspace/inlayHint/refresh") {
        inlayEmitter.fire();
      } else if (msg.method === "workspace/codeLens/refresh") {
        codeLensEmitter.fire(codeLensProvider);
      }
      rawSend({ jsonrpc: "2.0", id: msg.id, result });
      return;
    }

    // Server notification.
    if (msg.method === "textDocument/publishDiagnostics") {
      const params = msg.params as lsp.PublishDiagnosticsParams;
      const uri = normalizeUri(params.uri);
      setDiagnostics((prev) => {
        const rest = prev.filter((p) => p.uri !== uri);
        return params.diagnostics.length === 0
          ? rest
          : [...rest, { uri, version: params.version ?? null, diagnostics: params.diagnostics }];
      });
      syncMarkers(uri, params.diagnostics);
      return;
    }

    if (msg.method === "window/showMessage") {
      const params = msg.params as ShowMessageParams;
      options.onMessage?.({
        type: MSG_TYPES[(params.type ?? 3) - 1] ?? "info",
        message: params.message ?? "",
      });
      return;
    }

    if (msg.method === "$/progress") {
      const params = msg.params as ProgressParams;
      setProgress((prev) => {
        if (params.value.kind === "end") {
          return prev.filter((t) => t.token !== params.token);
        }
        const existing = prev.find((t) => t.token === params.token);
        const updated: ProgressTask = {
          token: params.token,
          title: params.value.title ?? existing?.title ?? "Working",
          message: params.value.message ?? existing?.message,
          percentage: params.value.percentage ?? existing?.percentage,
          cancellable: params.value.cancellable ?? existing?.cancellable ?? false,
        };
        return [...prev.filter((t) => t.token !== params.token), updated];
      });
      return;
    }

    if (msg.method === "$/pact/stopped") {
      setStatus("failed");
      restart();
    }
  }

  function applyWorkspaceEdit(edit: lsp.WorkspaceEdit): void {
    const fileEdits = flattenWorkspaceEdit(edit);
    for (const { uri: rawUri, edits } of fileEdits) {
      const uri = normalizeUri(rawUri);
      const model = m.editor.getModel(m.Uri.parse(uri));
      if (model) {
        model.pushEditOperations(
          [],
          edits.map((e) => ({
            range: lspToMonacoRange(e.range),
            text: e.newText,
          })),
          () => null,
        );
        options.onEdit?.(uri, model.getValue());
      } else {
        const rec = docs.get(uri);
        if (rec) {
          const nextText = applyTextEditsToString(rec.text, edits);
          update(uri, nextText);
          options.onEdit?.(uri, nextText);
        }
      }
    }
  }

  function revealInEditor(editor: monaco.editor.IStandaloneCodeEditor, range: lsp.Range): void {
    const monacoRange = lspToMonacoRange(range);
    editor.setSelection(monacoRange);
    editor.revealRangeInCenterIfOutsideViewport(monacoRange);
    editor.focus();
  }

  function navigate(rawUri: string, range?: lsp.Range): void {
    const uri = normalizeUri(rawUri);
    const existing = activeEditorFor(uri);
    options.onNavigate?.(uri, range);
    if (range) {
      if (existing) {
        revealInEditor(existing, range);
      } else {
        pendingNav.set(uri, range);
      }
    }
  }

  function open(rawUri: string, text: string, docLang = languageId): void {
    const uri = normalizeUri(rawUri);
    const existing = docs.get(uri);
    if (existing) {
      if (existing.text !== text) update(uri, text);
      return;
    }
    docs.set(uri, { version: 1, text, languageId: docLang });
    sendNotification("textDocument/didOpen", {
      textDocument: { uri, languageId: docLang, version: 1, text },
    });
    refreshSymbols(uri);
  }

  function update(rawUri: string, text: string): void {
    const uri = normalizeUri(rawUri);
    const existing = docs.get(uri);
    if (!existing) {
      open(uri, text);
      return;
    }
    if (existing.text === text) return;
    existing.version += 1;
    existing.text = text;
    sendNotification("textDocument/didChange", {
      textDocument: { uri, version: existing.version },
      contentChanges: [{ text }],
    });
    refreshSymbols(uri);
  }

  function close(rawUri: string): void {
    const uri = normalizeUri(rawUri);
    if (!docs.has(uri)) return;
    docs.delete(uri);
    semanticTokenCache.delete(uri);
    setSymbolMap((prev) => {
      if (!prev.has(uri)) return prev;
      const next = new Map(prev);
      next.delete(uri);
      return next;
    });
    sendNotification("textDocument/didClose", { textDocument: { uri } });
    setDiagnostics((prev) => prev.filter((p) => p.uri !== uri));
    const model = m.editor.getModel(m.Uri.parse(uri));
    if (model) m.editor.setModelMarkers(model, `lsp-${languageId}`, []);
  }

  function toMonacoLocations(
    raw: lsp.Location | lsp.Location[] | lsp.LocationLink[] | null | undefined,
  ): (monaco.languages.Location | monaco.languages.LocationLink)[] {
    if (!raw) return [];
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr.map((item) => {
      if ("targetUri" in item) {
        const link: monaco.languages.LocationLink = {
          uri: m.Uri.parse(item.targetUri),
          range: lspToMonacoRange(item.targetRange),
          targetSelectionRange: lspToMonacoRange(item.targetSelectionRange),
        };
        if (item.originSelectionRange) {
          link.originSelectionRange = lspToMonacoRange(item.originSelectionRange);
        }
        return link;
      }
      return {
        uri: m.Uri.parse(item.uri),
        range: lspToMonacoRange(item.range),
      };
    });
  }

  // Register Monaco command handler for CodeLens & CodeAction commands.
  const commandBridgeId = `arc.lsp.command.${languageId}.${String(Math.random()).slice(2, 8)}`;
  disposables.push(
    m.editor.registerCommand(commandBridgeId, (_accessor, cmd?: LspCommandInvocation) => {
      if (!cmd) return;
      if (options.onCommand?.(cmd)) return;
      void sendRequest("workspace/executeCommand", {
        command: cmd.command,
        arguments: cmd.arguments ?? [],
      }).catch(() => {});
    }),
  );

  // Register cross-file editor opener so Cmd+Click / F12 across workspace files opens the right tab.
  disposables.push(
    m.editor.registerEditorOpener({
      openCodeEditor(_source, resource, selectionOrPosition) {
        const uri = resource.toString();
        let range: lsp.Range | undefined;
        if (selectionOrPosition) {
          if ("startLineNumber" in selectionOrPosition) {
            range = monacoToLspRange(selectionOrPosition);
          } else {
            const p = monacoToLspPosition(selectionOrPosition);
            range = { start: p, end: p };
          }
        }
        navigate(uri, range);
        return true;
      },
    }),
  );

  // 1. Hover
  disposables.push(
    m.languages.registerHoverProvider(languageId, {
      async provideHover(model, position) {
        const res = await sendRequest<lsp.Hover | null>("textDocument/hover", {
          textDocument: { uri: model.uri.toString() },
          position: monacoToLspPosition(position),
        }).catch(() => null);
        if (!res) return null;
        return {
          contents: lspMarkupToMarkdown(res.contents),
          range: res.range ? lspToMonacoRange(res.range) : undefined,
        };
      },
    }),
  );

  // 2. Completion + Resolve + Snippets
  const completionItemData = new WeakMap<monaco.languages.CompletionItem, lsp.CompletionItem>();
  disposables.push(
    m.languages.registerCompletionItemProvider(languageId, {
      triggerCharacters: [".", "(", "'", ":", "{", '"'],
      async provideCompletionItems(model, position, context) {
        const res = await sendRequest<lsp.CompletionList | lsp.CompletionItem[] | null>(
          "textDocument/completion",
          {
            textDocument: { uri: model.uri.toString() },
            position: monacoToLspPosition(position),
            context: {
              triggerKind: context.triggerKind + 1,
              triggerCharacter: context.triggerCharacter,
            },
          },
        ).catch(() => null);
        if (!res) return { suggestions: [] };
        const items = Array.isArray(res) ? res : res.items;
        const word = model.getWordUntilPosition(position);
        const defaultRange: monaco.IRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };
        const suggestions: monaco.languages.CompletionItem[] = items.map((item) => {
          const textEdit = item.textEdit && "range" in item.textEdit ? item.textEdit : undefined;
          const insertText = textEdit?.newText ?? item.insertText ?? item.label;
          const range = textEdit ? lspToMonacoRange(textEdit.range) : defaultRange;
          const suggestion: monaco.languages.CompletionItem = {
            label: item.labelDetails
              ? {
                  label: item.label,
                  detail: item.labelDetails.detail,
                  description: item.labelDetails.description,
                }
              : item.label,
            kind: toCompletionKind(item.kind),
            detail: item.detail,
            documentation: item.documentation
              ? typeof item.documentation === "string"
                ? item.documentation
                : { value: item.documentation.value, isTrusted: true }
              : undefined,
            insertText,
            insertTextRules:
              item.insertTextFormat === 2
                ? m.languages.CompletionItemInsertTextRule.InsertAsSnippet
                : undefined,
            sortText: item.sortText,
            filterText: item.filterText,
            range,
            additionalTextEdits: item.additionalTextEdits?.map((e) => ({
              range: lspToMonacoRange(e.range),
              text: e.newText,
            })),
          };
          completionItemData.set(suggestion, item);
          return suggestion;
        });
        return {
          suggestions,
          incomplete: Array.isArray(res) ? false : res.isIncomplete,
        };
      },
      async resolveCompletionItem(item) {
        const raw = completionItemData.get(item);
        if (!raw) return item;
        const resolved = await sendRequest<lsp.CompletionItem>("completionItem/resolve", raw).catch(
          () => raw,
        );
        if (resolved.detail) item.detail = resolved.detail;
        if (resolved.documentation) {
          item.documentation =
            typeof resolved.documentation === "string"
              ? resolved.documentation
              : { value: resolved.documentation.value, isTrusted: true };
        }
        if (resolved.additionalTextEdits) {
          item.additionalTextEdits = resolved.additionalTextEdits.map((e) => ({
            range: lspToMonacoRange(e.range),
            text: e.newText,
          }));
        }
        return item;
      },
    }),
  );

  // 3. Signature Help
  disposables.push(
    m.languages.registerSignatureHelpProvider(languageId, {
      signatureHelpTriggerCharacters: ["(", " "],
      async provideSignatureHelp(model, position) {
        const res = await sendRequest<lsp.SignatureHelp | null>("textDocument/signatureHelp", {
          textDocument: { uri: model.uri.toString() },
          position: monacoToLspPosition(position),
        }).catch(() => null);
        if (!res || res.signatures.length === 0) return null;
        return {
          value: {
            activeSignature: res.activeSignature ?? 0,
            activeParameter: res.activeParameter ?? 0,
            signatures: res.signatures.map((sig) => ({
              label: sig.label,
              documentation: sig.documentation
                ? typeof sig.documentation === "string"
                  ? sig.documentation
                  : { value: sig.documentation.value, isTrusted: true }
                : undefined,
              parameters: (sig.parameters ?? []).map((p) => ({
                label: p.label,
                documentation: p.documentation
                  ? typeof p.documentation === "string"
                    ? p.documentation
                    : { value: p.documentation.value, isTrusted: true }
                  : undefined,
              })),
            })),
          },
          dispose() {},
        };
      },
    }),
  );

  // 4. Definition, Declaration, Type Definition, Implementation
  async function requestLocations(
    method: string,
    model: monaco.editor.ITextModel,
    position: monaco.Position,
  ): Promise<(monaco.languages.Location | monaco.languages.LocationLink)[]> {
    const res = await sendRequest<lsp.Location | lsp.Location[] | lsp.LocationLink[] | null>(
      method,
      {
        textDocument: { uri: model.uri.toString() },
        position: monacoToLspPosition(position),
      },
    ).catch(() => null);
    return toMonacoLocations(res);
  }
  disposables.push(
    m.languages.registerDefinitionProvider(languageId, {
      provideDefinition: (model, position) =>
        requestLocations("textDocument/definition", model, position),
    }),
    m.languages.registerDeclarationProvider(languageId, {
      provideDeclaration: (model, position) =>
        requestLocations("textDocument/declaration", model, position),
    }),
    m.languages.registerTypeDefinitionProvider(languageId, {
      provideTypeDefinition: (model, position) =>
        requestLocations("textDocument/typeDefinition", model, position),
    }),
    m.languages.registerImplementationProvider(languageId, {
      provideImplementation: (model, position) =>
        requestLocations("textDocument/implementation", model, position),
    }),
  );

  // 5. References (Peek References)
  disposables.push(
    m.languages.registerReferenceProvider(languageId, {
      async provideReferences(model, position, context) {
        const res = await sendRequest<lsp.Location[] | null>("textDocument/references", {
          textDocument: { uri: model.uri.toString() },
          position: monacoToLspPosition(position),
          context: { includeDeclaration: context.includeDeclaration },
        }).catch(() => null);
        return toMonacoLocations(res);
      },
    }),
  );

  // 6. Document Highlight
  disposables.push(
    m.languages.registerDocumentHighlightProvider(languageId, {
      async provideDocumentHighlights(model, position) {
        const res = await sendRequest<lsp.DocumentHighlight[] | null>(
          "textDocument/documentHighlight",
          {
            textDocument: { uri: model.uri.toString() },
            position: monacoToLspPosition(position),
          },
        ).catch(() => null);
        if (!res) return [];
        return res.map((h) => ({
          range: lspToMonacoRange(h.range),
          kind: toHighlightKind(h.kind),
        }));
      },
    }),
  );

  // 7. Rename + Prepare Rename
  disposables.push(
    m.languages.registerRenameProvider(languageId, {
      async resolveRenameLocation(model, position) {
        const res = await sendRequest<PrepareRenameResponse>("textDocument/prepareRename", {
          textDocument: { uri: model.uri.toString() },
          position: monacoToLspPosition(position),
        }).catch(() => null);
        if (!res)
          return {
            range: new m.Range(1, 1, 1, 1),
            text: "",
            rejectReason: "Cannot rename this symbol",
          };
        if ("placeholder" in res) {
          return { range: lspToMonacoRange(res.range), text: res.placeholder };
        }
        if ("start" in res) {
          const r = lspToMonacoRange(res);
          return { range: r, text: model.getValueInRange(r) };
        }
        const word = model.getWordAtPosition(position);
        if (!word)
          return { range: new m.Range(1, 1, 1, 1), text: "", rejectReason: "Cannot rename" };
        return {
          range: {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          },
          text: word.word,
        };
      },
      async provideRenameEdits(model, position, newName) {
        const res = await sendRequest<lsp.WorkspaceEdit | null>("textDocument/rename", {
          textDocument: { uri: model.uri.toString() },
          position: monacoToLspPosition(position),
          newName,
        }).catch(() => null);
        if (!res) return null;
        const fileEdits = flattenWorkspaceEdit(res);
        // Apply edits to closed models via onEdit; return Monaco edits for open models.
        const monacoEdits: monaco.languages.IWorkspaceTextEdit[] = [];
        for (const { uri, edits } of fileEdits) {
          const target = m.editor.getModel(m.Uri.parse(uri));
          if (target) {
            for (const e of edits) {
              monacoEdits.push({
                resource: target.uri,
                versionId: target.getVersionId(),
                textEdit: { range: lspToMonacoRange(e.range), text: e.newText },
              });
            }
          } else {
            const rec = docs.get(uri);
            if (rec) {
              const nextText = applyTextEditsToString(rec.text, edits);
              update(uri, nextText);
              options.onEdit?.(uri, nextText);
            }
          }
        }
        return { edits: monacoEdits };
      },
    }),
  );

  // 8. Code Actions (Quick fixes, Extract/Inline, Organize Imports, Fix All)
  disposables.push(
    m.languages.registerCodeActionProvider(languageId, {
      async provideCodeActions(model, range, context) {
        const uri = model.uri.toString();
        const fileDiags = diagnostics().find((d) => d.uri === uri)?.diagnostics ?? [];
        const lspRange = monacoToLspRange(range);
        const overlapping = fileDiags.filter(
          (d) => d.range.end.line >= lspRange.start.line && d.range.start.line <= lspRange.end.line,
        );
        const res = await sendRequest<(lsp.CodeAction | lsp.Command)[] | null>(
          "textDocument/codeAction",
          {
            textDocument: { uri },
            range: lspRange,
            context: {
              diagnostics: overlapping,
              only: context.only ? [context.only] : undefined,
            },
          },
        ).catch(() => null);
        if (!res) return { actions: [], dispose() {} };
        const actions: monaco.languages.CodeAction[] = res.map((entry) => {
          if ("command" in entry && typeof entry.command === "string") {
            return {
              title: entry.title,
              command: { id: commandBridgeId, title: entry.title, arguments: [entry] },
            };
          }
          const ca = entry as lsp.CodeAction;
          const edits: monaco.languages.IWorkspaceTextEdit[] = [];
          if (ca.edit) {
            for (const f of flattenWorkspaceEdit(ca.edit)) {
              const targetUri = m.Uri.parse(f.uri);
              for (const e of f.edits) {
                edits.push({
                  resource: targetUri,
                  versionId: undefined,
                  textEdit: { range: lspToMonacoRange(e.range), text: e.newText },
                });
              }
            }
          }
          return {
            title: ca.title,
            kind: ca.kind,
            isPreferred: ca.isPreferred,
            edit: edits.length > 0 ? { edits } : undefined,
            command: ca.command
              ? { id: commandBridgeId, title: ca.command.title, arguments: [ca.command] }
              : undefined,
          };
        });
        return { actions, dispose() {} };
      },
    }),
  );

  // 9. Inlay Hints
  disposables.push(
    m.languages.registerInlayHintsProvider(languageId, {
      onDidChangeInlayHints: inlayEmitter.event,
      async provideInlayHints(model, range) {
        const res = await sendRequest<lsp.InlayHint[] | null>("textDocument/inlayHint", {
          textDocument: { uri: model.uri.toString() },
          range: monacoToLspRange(range),
        }).catch(() => null);
        if (!res) return { hints: [], dispose() {} };
        const hints: monaco.languages.InlayHint[] = res.map((h) => ({
          position: lspToMonacoPosition(h.position),
          label:
            typeof h.label === "string"
              ? h.label
              : h.label.map((part) => ({
                  label: part.value,
                  tooltip:
                    part.tooltip === undefined
                      ? undefined
                      : typeof part.tooltip === "string"
                        ? part.tooltip
                        : { value: part.tooltip.value, isTrusted: true },
                })),
          kind: toInlayHintKind(h.kind),
          paddingLeft: h.paddingLeft,
          paddingRight: h.paddingRight,
          textEdits: h.textEdits?.map((e) => ({
            range: lspToMonacoRange(e.range),
            text: e.newText,
          })),
        }));
        return { hints, dispose() {} };
      },
    }),
  );

  // 10. CodeLens + Resolve
  const lensData = new WeakMap<monaco.languages.CodeLens, lsp.CodeLens>();
  const codeLensProvider: monaco.languages.CodeLensProvider = {
    onDidChange: codeLensEmitter.event,
    async provideCodeLenses(model) {
      const res = await sendRequest<lsp.CodeLens[] | null>("textDocument/codeLens", {
        textDocument: { uri: model.uri.toString() },
      }).catch(() => null);
      if (!res) return { lenses: [], dispose() {} };
      const lenses: monaco.languages.CodeLens[] = res.map((l) => {
        const lens: monaco.languages.CodeLens = {
          range: lspToMonacoRange(l.range),
          command: l.command
            ? { id: commandBridgeId, title: l.command.title, arguments: [l.command] }
            : undefined,
        };
        lensData.set(lens, l);
        return lens;
      });
      return { lenses, dispose() {} };
    },
    async resolveCodeLens(_model, lens) {
      const raw = lensData.get(lens);
      if (!raw || raw.command) return lens;
      const resolved = await sendRequest<lsp.CodeLens>("codeLens/resolve", raw).catch(() => raw);
      if (resolved.command) {
        lens.command = {
          id: commandBridgeId,
          title: resolved.command.title,
          arguments: [resolved.command],
        };
      }
      return lens;
    },
  };
  disposables.push(m.languages.registerCodeLensProvider(languageId, codeLensProvider));

  // 11. Semantic Tokens (Full + Delta) & Range Semantic Tokens
  function registerSemanticProviders(): void {
    const provider = serverCapabilities.semanticTokensProvider;
    if (!provider || !("legend" in provider)) return;
    semanticLegend = provider.legend;
    disposables.push(
      m.languages.registerDocumentSemanticTokensProvider(languageId, {
        onDidChange: tokensEmitter.event,
        getLegend: () => semanticLegend,
        async provideDocumentSemanticTokens(model, lastResultId) {
          const uri = model.uri.toString();
          const cached = semanticTokenCache.get(uri);
          if (lastResultId && cached && cached.resultId === lastResultId) {
            const delta = await sendRequest<lsp.SemanticTokens | lsp.SemanticTokensDelta | null>(
              "textDocument/semanticTokens/full/delta",
              { textDocument: { uri }, previousResultId: lastResultId },
            ).catch(() => null);
            if (delta && "edits" in delta) {
              const nextData = applySemanticTokensDelta(cached.data, delta.edits);
              const nextResultId = delta.resultId ?? String(Date.now());
              semanticTokenCache.set(uri, { resultId: nextResultId, data: nextData });
              return { resultId: nextResultId, data: nextData };
            }
            if (delta && "data" in delta) {
              const nextData = new Uint32Array(delta.data);
              const nextResultId = delta.resultId ?? String(Date.now());
              semanticTokenCache.set(uri, { resultId: nextResultId, data: nextData });
              return { resultId: nextResultId, data: nextData };
            }
          }
          const full = await sendRequest<lsp.SemanticTokens | null>(
            "textDocument/semanticTokens/full",
            {
              textDocument: { uri },
            },
          ).catch(() => null);
          if (!full) return null;
          const data = new Uint32Array(full.data);
          const resultId = full.resultId ?? String(Date.now());
          semanticTokenCache.set(uri, { resultId, data });
          return { resultId, data };
        },
        releaseDocumentSemanticTokens() {},
      }),
    );
  }

  // 12. Folding Ranges
  disposables.push(
    m.languages.registerFoldingRangeProvider(languageId, {
      async provideFoldingRanges(model) {
        const res = await sendRequest<lsp.FoldingRange[] | null>("textDocument/foldingRange", {
          textDocument: { uri: model.uri.toString() },
        }).catch(() => null);
        if (!res) return [];
        return res.map((r) => ({
          start: r.startLine + 1,
          end: r.endLine + 1,
          kind:
            r.kind === "comment"
              ? m.languages.FoldingRangeKind.Comment
              : r.kind === "imports"
                ? m.languages.FoldingRangeKind.Imports
                : r.kind === "region"
                  ? m.languages.FoldingRangeKind.Region
                  : undefined,
        }));
      },
    }),
  );

  // 13. Document Symbols
  function convertSymbol(s: lsp.DocumentSymbol): monaco.languages.DocumentSymbol {
    return {
      name: s.name,
      detail: s.detail ?? "",
      kind: toSymbolKind(s.kind),
      tags: [],
      range: lspToMonacoRange(s.range),
      selectionRange: lspToMonacoRange(s.selectionRange),
      children: s.children?.map(convertSymbol),
    };
  }
  disposables.push(
    m.languages.registerDocumentSymbolProvider(languageId, {
      async provideDocumentSymbols(model) {
        const uri = model.uri.toString();
        const res = await sendRequest<lsp.DocumentSymbol[] | lsp.SymbolInformation[] | null>(
          "textDocument/documentSymbol",
          { textDocument: { uri } },
        ).catch(() => null);
        if (!res) return [];
        const nested = res.filter((s): s is lsp.DocumentSymbol => "selectionRange" in s);
        if (nested.length > 0) {
          setSymbolMap((prev) => {
            const next = new Map(prev);
            next.set(uri, nested);
            return next;
          });
          return nested.map(convertSymbol);
        }
        return [];
      },
    }),
  );

  // 14. Formatting, Range Formatting, On-Type Formatting
  disposables.push(
    m.languages.registerDocumentFormattingEditProvider(languageId, {
      async provideDocumentFormattingEdits(model, opts) {
        const res = await sendRequest<lsp.TextEdit[] | null>("textDocument/formatting", {
          textDocument: { uri: model.uri.toString() },
          options: { tabSize: opts.tabSize, insertSpaces: opts.insertSpaces },
        }).catch(() => null);
        return (res ?? []).map((e) => ({ range: lspToMonacoRange(e.range), text: e.newText }));
      },
    }),
    m.languages.registerDocumentRangeFormattingEditProvider(languageId, {
      async provideDocumentRangeFormattingEdits(model, range, opts) {
        const res = await sendRequest<lsp.TextEdit[] | null>("textDocument/rangeFormatting", {
          textDocument: { uri: model.uri.toString() },
          range: monacoToLspRange(range),
          options: { tabSize: opts.tabSize, insertSpaces: opts.insertSpaces },
        }).catch(() => null);
        return (res ?? []).map((e) => ({ range: lspToMonacoRange(e.range), text: e.newText }));
      },
    }),
    m.languages.registerOnTypeFormattingEditProvider(languageId, {
      autoFormatTriggerCharacters: [")"],
      async provideOnTypeFormattingEdits(model, position, ch, opts) {
        const res = await sendRequest<lsp.TextEdit[] | null>("textDocument/onTypeFormatting", {
          textDocument: { uri: model.uri.toString() },
          position: monacoToLspPosition(position),
          ch,
          options: { tabSize: opts.tabSize, insertSpaces: opts.insertSpaces },
        }).catch(() => null);
        return (res ?? []).map((e) => ({ range: lspToMonacoRange(e.range), text: e.newText }));
      },
    }),
  );

  // 15. Linked Editing Ranges
  disposables.push(
    m.languages.registerLinkedEditingRangeProvider(languageId, {
      async provideLinkedEditingRanges(model, position) {
        const res = await sendRequest<lsp.LinkedEditingRanges | null>(
          "textDocument/linkedEditingRange",
          {
            textDocument: { uri: model.uri.toString() },
            position: monacoToLspPosition(position),
          },
        ).catch(() => null);
        if (!res) return null;
        return {
          ranges: res.ranges.map(lspToMonacoRange),
          wordPattern: res.wordPattern ? new RegExp(res.wordPattern) : undefined,
        };
      },
    }),
  );

  // 16. Document Links
  disposables.push(
    m.languages.registerLinkProvider(languageId, {
      async provideLinks(model) {
        const res = await sendRequest<lsp.DocumentLink[] | null>("textDocument/documentLink", {
          textDocument: { uri: model.uri.toString() },
        }).catch(() => null);
        if (!res) return { links: [] };
        return {
          links: res.map((link) => ({
            range: lspToMonacoRange(link.range),
            url: link.target,
            tooltip: link.tooltip,
          })),
        };
      },
    }),
  );

  let semanticRegistered = false;
  let unsubscribe: (() => void) | undefined;
  let consecutiveRestarts = 0;
  let restartTimer: ReturnType<typeof setTimeout> | undefined;
  const MAX_AUTO_RESTARTS = 3;

  function boot(initial = false): void {
    if (!initial) setStatus("connecting");
    readyPromise = new Promise<void>((res) => {
      readyResolve = res;
    });
    const source =
      typeof options.transport === "function" ? options.transport() : options.transport;
    void Promise.resolve(source)
      .then((resolved): Promise<lsp.InitializeResult> | undefined => {
        if (disposed) return undefined;
        transport = resolved;
        function listener(msg: string): void {
          handleMessage(msg);
        }
        resolved.subscribe(listener);
        unsubscribe = () => resolved.unsubscribe(listener);
        return sendRequest<lsp.InitializeResult>(
          "initialize",
          {
            processId: null,
            rootUri: options.rootUri,
            workspaceFolders: [{ uri: options.rootUri, name: "workspace" }],
            initializationOptions: options.initializationOptions,
            capabilities: {
              workspace: {
                configuration: true,
                workspaceFolders: true,
                semanticTokens: { refreshSupport: true },
                inlayHint: { refreshSupport: true },
                codeLens: { refreshSupport: true },
              },
              window: { workDoneProgress: true },
              textDocument: {
                synchronization: { didSave: true },
                hover: { contentFormat: ["markdown", "plaintext"] },
                completion: {
                  completionItem: {
                    snippetSupport: true,
                    documentationFormat: ["markdown", "plaintext"],
                    labelDetailsSupport: true,
                  },
                },
                signatureHelp: {
                  signatureInformation: { documentationFormat: ["markdown", "plaintext"] },
                },
                definition: { linkSupport: true },
                declaration: { linkSupport: true },
                typeDefinition: { linkSupport: true },
                implementation: { linkSupport: true },
                codeAction: {
                  codeActionLiteralSupport: {
                    codeActionKind: {
                      valueSet: [
                        "quickfix",
                        "refactor",
                        "refactor.extract",
                        "refactor.inline",
                        "refactor.rewrite",
                        "source.organizeImports",
                        "source.fixAll",
                      ],
                    },
                  },
                },
                semanticTokens: {
                  requests: { full: { delta: true }, range: true },
                  tokenTypes: [],
                  tokenModifiers: [],
                  formats: ["relative"],
                },
                inlayHint: {},
                linkedEditingRange: {},
                publishDiagnostics: { relatedInformation: true, tagSupport: { valueSet: [1, 2] } },
              },
            },
          },
          false,
        );
      })
      .then((res) => {
        if (disposed || !res) return;
        serverCapabilities = res.capabilities;
        if (!semanticRegistered) {
          semanticRegistered = true;
          registerSemanticProviders();
        }
        sendNotification("initialized", {}, false);
        consecutiveRestarts = 0;
        setStatus("ready");
        readyResolve?.();
        // Replay any documents opened before initialization finished.
        for (const [uri, doc] of docs) {
          sendNotification(
            "textDocument/didOpen",
            {
              textDocument: {
                uri,
                languageId: doc.languageId,
                version: doc.version,
                text: doc.text,
              },
            },
            false,
          );
          refreshSymbols(uri);
        }
      })
      .catch(() => {
        if (!disposed) setStatus("failed");
      });
  }

  function closeTransport(): void {
    unsubscribe?.();
    unsubscribe = undefined;
    const current: CloseableTransport | undefined = transport;
    transport = undefined;
    current?.close?.();
    current?.terminate?.();
  }

  function restart(): void {
    closeTransport();
    for (const p of pending.values()) p.reject(new Error("language server restarted"));
    pending.clear();
    semanticTokenCache.clear();
    if (disposed || typeof options.transport !== "function") return;
    if (consecutiveRestarts >= MAX_AUTO_RESTARTS) {
      setStatus("failed");
      return;
    }
    const delayMs = 250 * 2 ** consecutiveRestarts;
    consecutiveRestarts += 1;
    if (restartTimer !== undefined) clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = undefined;
      if (!disposed) boot(false);
    }, delayMs);
  }

  boot(true);

  return {
    diagnostics,
    progress,
    status,
    symbols: (uri: string) => symbolMap().get(normalizeUri(uri)),
    open,
    update,
    close,
    request: <T = unknown>(method: string, params: unknown) => sendRequest<T>(method, params),
    notify: (method: string, params: unknown) => sendNotification(method, params),
    navigate,
    attachEditor(rawUri, editor) {
      const uri = normalizeUri(rawUri);
      let set = editors.get(uri);
      if (!set) {
        set = new Set();
        editors.set(uri, set);
      }
      set.add(editor);
      const fileDiags = untrack(diagnostics).find((d) => d.uri === uri)?.diagnostics;
      if (fileDiags) syncMarkers(uri, fileDiags);
      if (!untrack(symbolMap).has(uri)) refreshSymbols(uri);
      const pendingRange = pendingNav.get(uri);
      if (pendingRange) {
        pendingNav.delete(uri);
        queueMicrotask(() => revealInEditor(editor, pendingRange));
      }
      return () => {
        const current = editors.get(uri);
        if (!current) return;
        current.delete(editor);
        if (current.size === 0) editors.delete(uri);
      };
    },
    async format(uri) {
      const editor = activeEditorFor(uri);
      if (!editor) return;
      await editor.getAction("editor.action.formatDocument")?.run();
    },
    findReferences(uri, position) {
      const editor = activeEditorFor(uri);
      if (!editor) return;
      if (position) {
        const p = lspToMonacoPosition(position);
        editor.setPosition(p);
        editor.revealPositionInCenterIfOutsideViewport(p);
      }
      editor.focus();
      void editor.getAction("editor.action.referenceSearch.trigger")?.run();
    },
    applyWorkspaceEdit,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (restartTimer !== undefined) {
        clearTimeout(restartTimer);
        restartTimer = undefined;
      }
      closeTransport();
      readyResolve?.();
      readyResolve = undefined;
      for (const p of pending.values()) p.reject(new Error("language client disposed"));
      pending.clear();
      for (const d of disposables) d.dispose();
      disposables.length = 0;
      editors.clear();
      docs.clear();
      pendingNav.clear();
      semanticTokenCache.clear();
      setProgress([]);
      setStatus("closed");
    },
  };
}
