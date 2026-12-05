import type {
  ClientStatus,
  ProgressTask,
  PublishedDiagnostics,
  lsp,
} from "@barqjs/arc-code/language";
import { getOwner, onCleanup } from "@barqjs/core";

import { PROBLEM_SEVERITIES, type Problem } from "./problems-panel.tsx";
import type { ResultRelated } from "./result-tree.tsx";
import type { VirtualFs } from "./virtual-fs.ts";

/** What a status bar shows of a language server: whether it is up, and its work. */
export interface LanguageServerState {
  status(): ClientStatus;
  progress(): readonly ProgressTask[];
}

/**
 * The part of a language client the workspace keeps in step: arc-code's
 * `languageClient` and arc-monaco's `monacoLanguageClient` are both one.
 */
export interface DocumentSync extends LanguageServerState {
  open(uri: string, text: string, languageId?: string): void;
  update(uri: string, text: string): void;
  close(uri: string): void;
  diagnostics(): readonly PublishedDiagnostics[];
}

export interface SyncDocumentsOptions {
  /** The workspace's root as the server knows it, ending in `/`: `file:///workspace/`. */
  root: string;
  /** The files the server reads, by the language each is opened in. */
  languages: Readonly<Record<string, (path: string) => boolean>>;
}

/**
 * Keeps a language server's open documents in step with a workspace: every
 * file in one of `languages` is open in the server whether an editor shows
 * it or not, so names resolve across files, and each write, move, removal
 * and workspace loaded in place reaches the server as it happens.
 *
 * ```ts
 * syncDocuments(client, fs, {
 *   root: "file:///workspace/",
 *   languages: { toy: (path) => path.endsWith(".toy") },
 * });
 * ```
 *
 * Returns what stops it, which also closes what it opened; inside an owner
 * it stops with the owner.
 */
export function syncDocuments(
  client: DocumentSync,
  fs: VirtualFs,
  options: SyncDocumentsOptions,
): () => void {
  const languages = Object.entries(options.languages);
  const open = new Map<string, string>();

  function languageOf(path: string): string | undefined {
    return languages.find(([, matches]) => matches(path))?.[0];
  }
  function uriOf(path: string): string {
    return options.root + path;
  }
  function show(path: string): void {
    const language = languageOf(path);
    const text = fs.read(path);
    if (language === undefined || text === undefined) return;
    const uri = uriOf(path);
    if (open.has(uri)) client.update(uri, text);
    else {
      open.set(uri, path);
      client.open(uri, text, language);
    }
  }
  function hide(uri: string): void {
    if (!open.delete(uri)) return;
    client.close(uri);
  }
  function under(folder: string): string[] {
    const prefix = uriOf(folder);
    return [...open.keys()].filter((uri) => uri === prefix || uri.startsWith(`${prefix}/`));
  }
  function all(): void {
    const files = new Set(fs.files());
    for (const [uri, path] of open) if (!files.has(path)) hide(uri);
    for (const path of files) show(path);
  }

  all();
  const stopWatching = fs.onChange((change) => {
    if (change.kind === "write" || change.kind === "create") {
      if (fs.entry(change.path)?.kind === "file") show(change.path);
      else all();
    } else if (change.kind === "remove") {
      for (const uri of under(change.path)) hide(uri);
    } else if (change.kind === "move" && change.to !== undefined) {
      for (const uri of under(change.path)) hide(uri);
      all();
    } else {
      all();
    }
  });
  let stopped = false;
  function stop(): void {
    if (stopped) return;
    stopped = true;
    stopWatching();
    for (const uri of open.keys()) hide(uri);
  }
  if (getOwner() !== null) onCleanup(stop);
  return stop;
}

function messageOf(diagnostic: lsp.Diagnostic): string {
  const message: unknown = diagnostic.message;
  if (typeof message === "string") return message;
  return (message as lsp.MarkupContent).value;
}

function located(uri: string, range: lsp.Range): Problem["location"] {
  return {
    uri,
    line: range.start.line + 1,
    column: range.start.character + 1,
    endLine: range.end.line + 1,
    endColumn: range.end.character + 1,
  };
}

export interface WorkspaceProblemsOptions {
  /** The workspace's root as the server knows it: diagnostics outside it are left out. */
  root: string;
}

/**
 * Every diagnostic the server published for the workspace's files, as the
 * problems `ProblemsPanel` and `StatusBar` take: severities in arc's words,
 * hints included, and positions counted from 1. A problem's `uri` is its
 * file's path in the workspace (`contracts/token.pact`), as `VirtualFs` and
 * the documents name it, so the panel shows `contracts` as its folder; a
 * related location outside the root keeps its URI.
 *
 * ```ts
 * const problems = workspaceProblems(client, { root: "file:///workspace/" });
 * <ProblemsPanel problems={problems()} />
 * ```
 */
export function workspaceProblems(
  client: Pick<DocumentSync, "diagnostics">,
  options: WorkspaceProblemsOptions,
): () => Problem[] {
  function pathOf(uri: string): string {
    return uri.startsWith(options.root) ? uri.slice(options.root.length) : uri;
  }
  return () =>
    client
      .diagnostics()
      .filter((file) => file.uri.startsWith(options.root))
      .flatMap((file) =>
        file.diagnostics.map((diagnostic, at): Problem => {
          const related = diagnostic.relatedInformation?.map((one): ResultRelated => ({
            message: one.message,
            location: located(pathOf(one.location.uri), one.location.range),
          }));
          return {
            id: `${file.uri}#${String(at)}`,
            severity: PROBLEM_SEVERITIES[(diagnostic.severity ?? 1) - 1] ?? "error",
            message: messageOf(diagnostic),
            location: located(pathOf(file.uri), diagnostic.range),
            ...(diagnostic.source === undefined ? {} : { source: diagnostic.source }),
            ...(diagnostic.code === undefined ? {} : { code: String(diagnostic.code) }),
            ...(related === undefined || related.length === 0 ? {} : { related }),
          };
        }),
      );
}
