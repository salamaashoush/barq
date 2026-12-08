import type { SourceLocation } from "@barqjs/arc";
import type {
  ClientStatus,
  ProgressTask,
  ServerMessage,
  TransportSource,
} from "@barqjs/arc-code/language";
import { createSignal } from "@barqjs/core";
import type * as monaco from "monaco-editor";
import type * as lsp from "vscode-languageserver-protocol";

import {
  type LspCommandInvocation,
  type MonacoLanguageClient,
  monacoLanguageClient,
} from "./lsp-client.ts";
import { lspToMonacoRange, monacoToLspPosition, monacoToLspRange } from "./lsp-converters.ts";

/** Diagnostic severity level emitted by `LanguageRegistry.problems()`. */
export type LanguageProblemSeverity = "error" | "warning" | "info" | "hint";

const PROBLEM_SEVERITIES: readonly LanguageProblemSeverity[] = ["error", "warning", "info", "hint"];

/** Related location attached to a diagnostic in `LanguageProblem`. */
export interface LanguageProblemRelated {
  message: string;
  location: SourceLocation;
}

/** Normalized diagnostic produced by any language server in a `LanguageRegistry`. */
export interface LanguageProblem {
  id: string;
  /** Plugin ID of the language server that published this diagnostic. */
  languageId: string;
  severity: LanguageProblemSeverity;
  message: string;
  location: SourceLocation;
  source?: string;
  code?: string;
  related?: readonly LanguageProblemRelated[];
}

/** Active progress task tagged with the owning language plugin ID. */
export interface RegistryProgressTask extends ProgressTask {
  languageId: string;
}

/** Normalized workspace symbol returned by `LanguageRegistry.workspaceSymbols()`. */
export interface WorkspaceSymbolResult {
  /** Plugin ID of the language server that returned this symbol. */
  languageId: string;
  name: string;
  kind: lsp.SymbolKind;
  containerName?: string;
  /** Full document URI (`file:///...`). */
  uri: string;
  /** Workspace-relative path when inside `rootUri`, otherwise `uri`. */
  path: string;
  /** Optional range when provided by the server (`SymbolInformation` or full `Location`). */
  range?: lsp.Range;
}

/** File change kind accepted by `notifyWatchedFiles()`. */
export type WatchedFileChangeType = "created" | "changed" | "deleted";

/** A single watched-file event forwarded via `workspace/didChangeWatchedFiles`. */
export interface WatchedFileChange {
  /** Workspace-relative path or full URI (`file:///...`). */
  uri: string;
  /** Change kind (`"created" | "changed" | "deleted"` or LSP `FileChangeType` 1 | 2 | 3). */
  type: WatchedFileChangeType | lsp.FileChangeType;
}

/** Minimal filesystem change event compatible with `@barqjs/arc-workbench`'s `VirtualFsChange`. */
export interface LanguageRegistryFsChange {
  kind: string;
  path: string;
  to?: string;
}

/** Minimal filesystem interface compatible with `@barqjs/arc-workbench`'s `VirtualFs`. */
export interface LanguageRegistryFs {
  files(): readonly string[];
  read(path: string): string | undefined;
  exists(path: string): boolean;
  onChange(listener: (change: LanguageRegistryFsChange) => void): () => void;
}

/** Declarative registration for one language server managed by `createLanguageRegistry`. */
export interface LanguagePlugin {
  /** Primary Monaco language ID served by this plugin (e.g. `"pact"`, `"compact"`). */
  readonly id: string;
  /** Returns `true` when a workspace-relative path belongs to this language server. */
  matches(path: string): boolean;
  /** JSON-RPC transport (or lazy/restartable factory) connected to the server. */
  transport: TransportSource;
  /** Optional display name used for Monaco language registration and status UIs. */
  serverName?: string;
  /** Passed to `initialize.initializationOptions`. */
  initializationOptions?: unknown;
  /** Answers `workspace/configuration` requests for a section. */
  configuration?: (section: string) => unknown;
  /** Handles a CodeLens or CodeAction command locally; return `true` if handled. */
  onCommand?: (command: LspCommandInvocation) => boolean;
  /** Called when navigation targets a document owned by this plugin. */
  onNavigate?: (uri: string, range?: lsp.Range) => void;
  /** Called on `window/showMessage` notifications from this server. */
  onMessage?: (message: ServerMessage) => void;
  /** Optional file extensions (e.g. `[".pact", ".repl"]`) registered with Monaco if missing. */
  extensions?: readonly string[];
}

/** Configuration for `createLanguageRegistry()`. */
export interface LanguageRegistryOptions {
  /** Monaco instance (`import * as monaco from "monaco-editor"`). */
  monaco: typeof monaco;
  /** Workspace root URI (e.g. `"file:///workspace/"`). */
  rootUri: string;
  /** Language server plugins managed simultaneously by the registry. */
  plugins: readonly LanguagePlugin[];
  /** Fallback handler when Go-to-Definition / Peek / `navigate()` targets a URI. */
  onNavigate?: (uri: string, range?: lsp.Range) => void;
  /** Called when any plugin applies a `WorkspaceEdit`. */
  onEdit?: (uri: string, text: string) => void;
  /** Fallback handler for `window/showMessage` notifications across plugins. */
  onMessage?: (message: ServerMessage, pluginId: string) => void;
  /** Fallback handler for CodeLens/CodeAction commands across plugins. */
  onCommand?: (command: LspCommandInvocation, pluginId: string) => boolean;
  /**
   * Optional workspace virtual filesystem. When provided, matching documents are
   * automatically opened/updated/closed and `workspace/didChangeWatchedFiles`
   * notifications are forwarded on filesystem changes.
   */
  fs?: LanguageRegistryFs;
}

/** Multi-language LSP coordinator managing N simultaneous `MonacoLanguageClient` instances. */
export interface LanguageRegistry {
  /** Looks up a managed language client by plugin ID. */
  client(id: string): MonacoLanguageClient | undefined;
  /** Looks up the managed language client matching a workspace path or URI. */
  clientForPath(pathOrUri: string): MonacoLanguageClient | undefined;
  /** Returns all active managed clients in plugin registration order. */
  clients(): readonly MonacoLanguageClient[];
  /** Returns all registered plugin definitions in registration order. */
  plugins(): readonly LanguagePlugin[];
  /** Reactive list of normalized diagnostics aggregated across all plugins. */
  problems(): readonly LanguageProblem[];
  /** Reactive list of active work-done progress tasks across all plugins. */
  progress(): readonly RegistryProgressTask[];
  /** Reactive map of plugin ID to current `ClientStatus`. */
  status(): Readonly<Record<string, ClientStatus>>;
  /** Reactive cached document symbols for `uri` from its owning language client. */
  symbols(uri: string): readonly lsp.DocumentSymbol[] | undefined;
  /** Queries `workspace/symbol` across all active language servers in parallel. */
  workspaceSymbols(query: string): Promise<readonly WorkspaceSymbolResult[]>;
  /** Broadcasts `workspace/didChangeWatchedFiles` to every active language server. */
  notifyWatchedFiles(changes: readonly WatchedFileChange[]): void;
  /** Opens a document in the matching language client (no-op if no plugin matches). */
  open(uriOrPath: string, text: string, languageId?: string): void;
  /** Updates a document in the matching language client (no-op if no plugin matches). */
  update(uriOrPath: string, text: string): void;
  /** Closes a document in the matching language client (no-op if no plugin matches). */
  close(uriOrPath: string): void;
  /** Navigates to a URI across plugins and non-LSP workspace files. */
  navigate(uri: string, range?: lsp.Range): void;
  /** Attaches a Monaco editor to the matching plugin (and fallback navigation). */
  attachEditor(uri: string, editor: monaco.editor.IStandaloneCodeEditor): () => void;
  /** Disposes the centralized opener, FS watchers, and every managed client. */
  dispose(): void;
}

interface PluginEntry {
  readonly plugin: LanguagePlugin;
  readonly client: MonacoLanguageClient;
}

interface LspFileEvent {
  uri: string;
  type: lsp.FileChangeType;
}

type RawWorkspaceSymbol = lsp.SymbolInformation | lsp.WorkspaceSymbol;

function ensureTrailingSlash(uri: string): string {
  return uri.endsWith("/") ? uri : `${uri}/`;
}

function stripLeadingSlashes(path: string): string {
  let start = 0;
  while (start < path.length && path[start] === "/") start += 1;
  return path.slice(start);
}

function toLspFileChangeType(type: WatchedFileChangeType | lsp.FileChangeType): lsp.FileChangeType {
  if (typeof type === "number") return type;
  switch (type) {
    case "created":
      return 1;
    case "changed":
      return 2;
    default:
      return 3;
  }
}

function diagnosticMessage(diagnostic: lsp.Diagnostic): string {
  const message: unknown = diagnostic.message;
  if (typeof message === "string") return message;
  return (message as lsp.MarkupContent).value;
}

function toSourceLocation(uri: string, range: lsp.Range): SourceLocation {
  return {
    uri,
    line: range.start.line + 1,
    column: range.start.character + 1,
    endLine: range.end.line + 1,
    endColumn: range.end.character + 1,
  };
}

function revealInEditor(editor: monaco.editor.IStandaloneCodeEditor, range: lsp.Range): void {
  const monacoRange = lspToMonacoRange(range);
  editor.setSelection(monacoRange);
  editor.revealRangeInCenterIfOutsideViewport(monacoRange);
  editor.focus();
}

/**
 * Coordinates N simultaneous `monacoLanguageClient` instances with ONE
 * centralized `monaco.editor.registerEditorOpener`, `workspace/didChangeWatchedFiles`
 * fan-out, aggregated reactive `problems()`, and cross-server symbol queries.
 */
export function createLanguageRegistry(options: LanguageRegistryOptions): LanguageRegistry {
  const m = options.monaco;
  const entries: PluginEntry[] = [];
  const byId = new Map<string, PluginEntry>();
  const fallbackEditors = new Map<string, Set<monaco.editor.IStandaloneCodeEditor>>();
  const fallbackPendingNav = new Map<string, lsp.Range>();
  const [registryVersion, setRegistryVersion] = createSignal(0, { ownedWrite: true });

  let disposed = false;

  function normalizeUri(raw: string): string {
    try {
      return m.Uri.parse(raw).toString();
    } catch {
      return raw;
    }
  }

  const normalizedRoot = ensureTrailingSlash(normalizeUri(options.rootUri));

  function uriOf(pathOrUri: string): string {
    if (pathOrUri.includes("://")) return normalizeUri(pathOrUri);
    return normalizeUri(`${normalizedRoot}${stripLeadingSlashes(pathOrUri)}`);
  }

  function pathOf(rawUri: string): string {
    const uri = normalizeUri(rawUri);
    return uri.startsWith(normalizedRoot) ? uri.slice(normalizedRoot.length) : uri;
  }

  function entryForPath(pathOrUri: string): PluginEntry | undefined {
    const rel = pathOrUri.includes("://") ? pathOf(pathOrUri) : stripLeadingSlashes(pathOrUri);
    for (const entry of entries) {
      if (entry.plugin.matches(rel)) return entry;
    }
    return undefined;
  }

  function ensureLanguageRegistered(plugin: LanguagePlugin): void {
    if (plugin.extensions === undefined || plugin.extensions.length === 0) return;
    if (
      typeof m.languages.getLanguages !== "function" ||
      typeof m.languages.register !== "function"
    ) {
      return;
    }
    const already = m.languages.getLanguages().some((lang) => lang.id === plugin.id);
    if (already) return;
    m.languages.register({
      id: plugin.id,
      extensions: [...plugin.extensions],
      aliases: plugin.serverName !== undefined ? [plugin.serverName] : undefined,
    });
  }

  for (const plugin of options.plugins) {
    if (byId.has(plugin.id)) {
      throw new Error(`Duplicate language plugin id "${plugin.id}"`);
    }
    ensureLanguageRegistered(plugin);
    const client = monacoLanguageClient({
      monaco: m,
      transport: plugin.transport,
      rootUri: normalizedRoot,
      languageId: plugin.id,
      skipEditorOpener: true,
      initializationOptions: plugin.initializationOptions,
      configuration: plugin.configuration,
      onEdit: options.onEdit,
      onNavigate(uri, range) {
        if (plugin.onNavigate !== undefined) {
          plugin.onNavigate(uri, range);
        } else {
          options.onNavigate?.(uri, range);
        }
      },
      onMessage(message) {
        if (plugin.onMessage !== undefined) {
          plugin.onMessage(message);
        } else {
          options.onMessage?.(message, plugin.id);
        }
      },
      onCommand(command) {
        if (plugin.onCommand?.(command) === true) return true;
        return options.onCommand?.(command, plugin.id) === true;
      },
    });
    const entry: PluginEntry = { plugin, client };
    entries.push(entry);
    byId.set(plugin.id, entry);
  }

  function activeFallbackEditor(uri: string): monaco.editor.IStandaloneCodeEditor | undefined {
    const set = fallbackEditors.get(uri);
    if (set === undefined || set.size === 0) return undefined;
    let last: monaco.editor.IStandaloneCodeEditor | undefined;
    for (const ed of set) {
      if (ed.hasTextFocus?.()) return ed;
      last = ed;
    }
    return last;
  }

  function navigate(rawUri: string, range?: lsp.Range): void {
    if (disposed) return;
    const uri = uriOf(rawUri);
    const entry = entryForPath(uri);
    if (entry !== undefined) {
      entry.client.navigate(uri, range);
      return;
    }
    options.onNavigate?.(uri, range);
    if (range !== undefined) {
      const existing = activeFallbackEditor(uri);
      if (existing !== undefined) {
        revealInEditor(existing, range);
      } else {
        fallbackPendingNav.set(uri, range);
      }
    }
  }

  // Single centralized editor opener across all managed language servers so
  // cross-language Go-to-Definition never clobbers another plugin's opener.
  const openerDisposable = m.editor.registerEditorOpener({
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
  });

  function notifyWatchedFiles(changes: readonly WatchedFileChange[]): void {
    if (disposed || changes.length === 0) return;
    const lspChanges: LspFileEvent[] = changes.map((change) => ({
      uri: uriOf(change.uri),
      type: toLspFileChangeType(change.type),
    }));
    for (const entry of entries) {
      entry.client.notify("workspace/didChangeWatchedFiles", { changes: lspChanges });
    }
  }

  // Optional VFS synchronization: keeps matching docs open and broadcasts watched file changes.
  const openByUri = new Map<string, string>();
  let stopFsWatch: (() => void) | undefined;

  if (options.fs !== undefined) {
    const fs = options.fs;

    function syncPath(path: string): void {
      const entry = entryForPath(path);
      const text = fs.read(path);
      if (entry === undefined || text === undefined) return;
      const uri = uriOf(path);
      const currentPluginId = openByUri.get(uri);
      if (currentPluginId === entry.plugin.id) {
        entry.client.update(uri, text);
      } else {
        if (currentPluginId !== undefined) {
          byId.get(currentPluginId)?.client.close(uri);
        }
        openByUri.set(uri, entry.plugin.id);
        entry.client.open(uri, text, entry.plugin.id);
      }
    }

    function closeUri(uri: string): void {
      const pluginId = openByUri.get(uri);
      if (pluginId === undefined) return;
      openByUri.delete(uri);
      byId.get(pluginId)?.client.close(uri);
    }

    function syncAllFiles(): void {
      const currentFiles = new Set(fs.files());
      const currentUris = new Set<string>();
      for (const path of currentFiles) currentUris.add(uriOf(path));
      for (const uri of openByUri.keys()) {
        if (!currentUris.has(uri)) closeUri(uri);
      }
      for (const path of currentFiles) syncPath(path);
    }

    syncAllFiles();

    stopFsWatch = fs.onChange((change) => {
      if (disposed) return;
      if (change.kind === "create") {
        if (fs.read(change.path) !== undefined) {
          syncPath(change.path);
          notifyWatchedFiles([{ uri: change.path, type: "created" }]);
        } else {
          syncAllFiles();
        }
      } else if (change.kind === "write") {
        if (fs.read(change.path) !== undefined) {
          syncPath(change.path);
          notifyWatchedFiles([{ uri: change.path, type: "changed" }]);
        } else {
          syncAllFiles();
        }
      } else if (change.kind === "remove") {
        const prefix = uriOf(change.path);
        const removed: WatchedFileChange[] = [];
        for (const uri of openByUri.keys()) {
          if (uri === prefix || uri.startsWith(`${prefix}/`)) {
            closeUri(uri);
            removed.push({ uri, type: "deleted" });
          }
        }
        if (removed.length === 0) {
          removed.push({ uri: change.path, type: "deleted" });
        }
        notifyWatchedFiles(removed);
      } else if (change.kind === "move" && change.to !== undefined) {
        const prefix = uriOf(change.path);
        const events: WatchedFileChange[] = [];
        for (const uri of openByUri.keys()) {
          if (uri === prefix || uri.startsWith(`${prefix}/`)) {
            closeUri(uri);
            events.push({ uri, type: "deleted" });
          }
        }
        if (events.length === 0) {
          events.push({ uri: change.path, type: "deleted" });
        }
        syncAllFiles();
        events.push({ uri: change.to, type: "created" });
        notifyWatchedFiles(events);
      } else {
        syncAllFiles();
      }
    });
  }

  function problems(): readonly LanguageProblem[] {
    registryVersion();
    if (disposed) return [];
    const out: LanguageProblem[] = [];
    for (const entry of entries) {
      for (const file of entry.client.diagnostics()) {
        const relPath = pathOf(file.uri);
        for (let at = 0; at < file.diagnostics.length; at++) {
          const diagnostic = file.diagnostics[at]!;
          const related = diagnostic.relatedInformation?.map((one): LanguageProblemRelated => ({
            message: one.message,
            location: toSourceLocation(pathOf(one.location.uri), one.location.range),
          }));
          const item: LanguageProblem = {
            id: `${entry.plugin.id}:${file.uri}#${String(at)}`,
            languageId: entry.plugin.id,
            severity: PROBLEM_SEVERITIES[(diagnostic.severity ?? 1) - 1] ?? "error",
            message: diagnosticMessage(diagnostic),
            location: toSourceLocation(relPath, diagnostic.range),
          };
          if (diagnostic.source !== undefined) item.source = diagnostic.source;
          if (diagnostic.code !== undefined) item.code = String(diagnostic.code);
          if (related !== undefined && related.length > 0) item.related = related;
          out.push(item);
        }
      }
    }
    return out;
  }

  function progress(): readonly RegistryProgressTask[] {
    registryVersion();
    if (disposed) return [];
    const out: RegistryProgressTask[] = [];
    for (const entry of entries) {
      for (const task of entry.client.progress()) {
        out.push({ ...task, languageId: entry.plugin.id });
      }
    }
    return out;
  }

  function status(): Readonly<Record<string, ClientStatus>> {
    registryVersion();
    const out: Record<string, ClientStatus> = {};
    for (const entry of entries) {
      out[entry.plugin.id] = entry.client.status();
    }
    return out;
  }

  function symbols(rawUri: string): readonly lsp.DocumentSymbol[] | undefined {
    registryVersion();
    if (disposed) return undefined;
    const uri = uriOf(rawUri);
    const matching = entryForPath(uri);
    if (matching !== undefined) {
      return matching.client.symbols(uri);
    }
    for (const entry of entries) {
      const found = entry.client.symbols(uri);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  async function workspaceSymbols(query: string): Promise<readonly WorkspaceSymbolResult[]> {
    if (disposed || entries.length === 0) return [];
    const settled = await Promise.allSettled(
      entries.map(async (entry) => {
        const res = await entry.client.request<RawWorkspaceSymbol[] | null>("workspace/symbol", {
          query,
        });
        return { languageId: entry.plugin.id, items: res ?? [] };
      }),
    );
    const results: WorkspaceSymbolResult[] = [];
    for (const outcome of settled) {
      if (outcome.status !== "fulfilled") continue;
      const { languageId, items } = outcome.value;
      for (const item of items) {
        const uri = normalizeUri(item.location.uri);
        const range = "range" in item.location ? item.location.range : undefined;
        const entry: WorkspaceSymbolResult = {
          languageId,
          name: item.name,
          kind: item.kind,
          uri,
          path: pathOf(uri),
        };
        if (item.containerName !== undefined) entry.containerName = item.containerName;
        if (range !== undefined) entry.range = range;
        results.push(entry);
      }
    }
    return results;
  }

  function open(uriOrPath: string, text: string, languageId?: string): void {
    if (disposed) return;
    const entry =
      languageId !== undefined
        ? (byId.get(languageId) ?? entryForPath(uriOrPath))
        : entryForPath(uriOrPath);
    if (entry === undefined) return;
    const uri = uriOf(uriOrPath);
    openByUri.set(uri, entry.plugin.id);
    entry.client.open(uri, text, languageId ?? entry.plugin.id);
  }

  function update(uriOrPath: string, text: string): void {
    if (disposed) return;
    const uri = uriOf(uriOrPath);
    const openedId = openByUri.get(uri);
    const entry = openedId !== undefined ? byId.get(openedId) : entryForPath(uri);
    if (entry === undefined) return;
    openByUri.set(uri, entry.plugin.id);
    entry.client.update(uri, text);
  }

  function close(uriOrPath: string): void {
    if (disposed) return;
    const uri = uriOf(uriOrPath);
    const openedId = openByUri.get(uri);
    const entry = openedId !== undefined ? byId.get(openedId) : entryForPath(uri);
    openByUri.delete(uri);
    entry?.client.close(uri);
  }

  function attachEditor(rawUri: string, editor: monaco.editor.IStandaloneCodeEditor): () => void {
    const uri = uriOf(rawUri);
    const entry = entryForPath(uri);
    if (entry !== undefined) {
      return entry.client.attachEditor(uri, editor);
    }
    let set = fallbackEditors.get(uri);
    if (set === undefined) {
      set = new Set();
      fallbackEditors.set(uri, set);
    }
    set.add(editor);
    const pendingRange = fallbackPendingNav.get(uri);
    if (pendingRange !== undefined) {
      fallbackPendingNav.delete(uri);
      queueMicrotask(() => revealInEditor(editor, pendingRange));
    }
    return () => {
      const current = fallbackEditors.get(uri);
      if (current === undefined) return;
      current.delete(editor);
      if (current.size === 0) fallbackEditors.delete(uri);
    };
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    stopFsWatch?.();
    stopFsWatch = undefined;
    openerDisposable.dispose();
    for (const entry of entries) {
      entry.client.dispose();
    }
    openByUri.clear();
    fallbackEditors.clear();
    fallbackPendingNav.clear();
    setRegistryVersion((v) => v + 1);
  }

  return {
    client(id) {
      return byId.get(id)?.client;
    },
    clientForPath(pathOrUri) {
      return entryForPath(pathOrUri)?.client;
    },
    clients() {
      return entries.map((entry) => entry.client);
    },
    plugins() {
      return entries.map((entry) => entry.plugin);
    },
    problems,
    progress,
    status,
    symbols,
    workspaceSymbols,
    notifyWatchedFiles,
    open,
    update,
    close,
    navigate,
    attachEditor,
    dispose,
  };
}
