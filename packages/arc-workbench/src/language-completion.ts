import type { lsp } from "@barqjs/arc-code/language";
import { getOwner, onCleanup } from "@barqjs/core";

import type { DocumentSync } from "./language-sync.ts";
import type {
  ReplComplete,
  ReplCompletion,
  ReplSignature,
  ReplSuggestion,
  ReplSuggestionKind,
} from "./repl-completion.tsx";

/**
 * The part of a language client a REPL asks for completions: arc-code's
 * `languageClient` and arc-monaco's `monacoLanguageClient` are both one.
 */
export interface LanguageRequests extends Pick<DocumentSync, "open" | "update" | "close"> {
  request<Result>(method: string, params: object): Promise<Result>;
}

export interface LanguageCompletionOptions {
  /** The input's document as the server knows it: `file:///workspace/.console.repl`. */
  uri: string;
  /** The language the server reads it in. */
  languageId: string;
}

const KINDS: Readonly<Record<number, ReplSuggestionKind>> = {
  1: "text",
  2: "function",
  3: "function",
  4: "function",
  5: "field",
  6: "variable",
  7: "type",
  8: "type",
  9: "module",
  10: "field",
  11: "value",
  12: "value",
  13: "type",
  14: "keyword",
  15: "snippet",
  16: "value",
  17: "file",
  18: "variable",
  19: "file",
  20: "constant",
  21: "constant",
  22: "type",
  23: "function",
  24: "keyword",
  25: "type",
};

/**
 * Markdown as the plain text a suggestion's docs pane shows: fences, headings,
 * emphasis, code marks and table rules dropped, the words and code kept.
 */
export function plainDoc(markdown: string): string {
  return markdown
    .split("\n")
    .filter((line) => !/^\s*(```|~~~)/.test(line) && !/^\s*\|[\s:|-]+\|\s*$/.test(line))
    .map((line) =>
      line
        .replace(/^\s*#{1,6}\s+/, "")
        .replace(/^\s*\|(.*)\|\s*$/, (_, cells: string) =>
          cells
            .split("|")
            .map((cell) => cell.trim())
            .join("  "),
        )
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/`([^`]*)`/g, "$1"),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function docOf(value: string | lsp.MarkupContent | undefined): string | undefined {
  if (value === undefined) return undefined;
  const text =
    typeof value === "string"
      ? value
      : value.kind === "markdown"
        ? plainDoc(value.value)
        : value.value;
  return text === "" ? undefined : text;
}

/** A snippet's text as typed, its tab stops and placeholders left as their words. */
function unsnippet(text: string): string {
  return text.replace(/\$\{\d+:([^}]*)\}/g, "$1").replace(/\$\{?\d+\}?/g, "");
}

function offsetOf(text: string, position: lsp.Position): number {
  let at = 0;
  for (let line = 0; line < position.line; line++) {
    const next = text.indexOf("\n", at);
    if (next === -1) return text.length;
    at = next + 1;
  }
  return Math.min(at + position.character, text.length);
}

function positionOf(text: string, offset: number): lsp.Position {
  const before = text.slice(0, offset);
  const line = before.split("\n").length - 1;
  return { line, character: offset - (before.lastIndexOf("\n") + 1) };
}

function signatureOf(help: lsp.SignatureHelp | null): ReplSignature | undefined {
  const chosen = help?.signatures[help.activeSignature ?? 0];
  if (chosen === undefined) return undefined;
  const parameter = chosen.parameters?.[help?.activeParameter ?? chosen.activeParameter ?? 0];
  let active: readonly [number, number] | undefined;
  if (Array.isArray(parameter?.label)) active = [parameter.label[0], parameter.label[1]];
  else if (typeof parameter?.label === "string") {
    const start = chosen.label.indexOf(parameter.label);
    if (start !== -1) active = [start, start + parameter.label.length];
  }
  return { label: chosen.label, active, doc: docOf(chosen.documentation) };
}

/**
 * A `Repl`'s `complete` from a language server: the input is a document of
 * its own in the server, kept as typed, so the REPL completes from the same
 * server and the same names as the editor, with each suggestion's docs
 * resolved when it is highlighted and the call the caret is in as its
 * signature.
 *
 * ```tsx
 * <Repl complete={languageCompletion(client, { uri: "file:///workspace/.console.repl", languageId: "pact" })} />
 * ```
 *
 * Inside an owner, the document closes with it. A REPL with names only its
 * session knows wraps this and adds its own items.
 */
export function languageCompletion(
  client: LanguageRequests,
  options: LanguageCompletionOptions,
): ReplComplete {
  let shown: string | undefined;
  function sync(text: string): void {
    if (shown === text) return;
    if (shown === undefined) client.open(options.uri, text, options.languageId);
    else client.update(options.uri, text);
    shown = text;
  }
  if (getOwner() !== null) {
    onCleanup(() => {
      if (shown !== undefined) client.close(options.uri);
      shown = undefined;
    });
  }

  function suggestion(item: lsp.CompletionItem): ReplSuggestion {
    const edit =
      item.textEdit !== undefined && "range" in item.textEdit ? item.textEdit : undefined;
    const written = edit?.newText ?? item.insertText ?? item.label;
    return {
      label: item.label,
      insert: item.insertTextFormat === 2 ? unsnippet(written) : written,
      kind: KINDS[item.kind ?? 1] ?? "text",
      detail: item.detail ?? item.labelDetails?.description,
      doc:
        docOf(item.documentation) ??
        (() =>
          client
            .request<lsp.CompletionItem>("completionItem/resolve", item)
            .then((resolved) => docOf(resolved.documentation))),
    };
  }

  /** Where the replaced text starts: the server's edit's, else the word before the caret. */
  function startOf(list: readonly lsp.CompletionItem[], text: string, caret: number): number {
    for (const item of list) {
      if (item.textEdit !== undefined && "range" in item.textEdit) {
        return offsetOf(text, item.textEdit.range.start);
      }
    }
    return caret - (/[^\s()[\]{}"'`,;]*$/.exec(text.slice(0, caret))?.[0].length ?? 0);
  }

  return async (text, caret, explicit) => {
    sync(text);
    const position = positionOf(text, caret);
    const textDocument = { uri: options.uri };
    const [found, help] = await Promise.all([
      client
        .request<lsp.CompletionList | lsp.CompletionItem[] | null>("textDocument/completion", {
          textDocument,
          position,
          context: { triggerKind: explicit ? 1 : 3 },
        })
        .catch(() => null),
      client
        .request<lsp.SignatureHelp | null>("textDocument/signatureHelp", { textDocument, position })
        .catch(() => null),
    ]);
    const list = found === null ? [] : Array.isArray(found) ? found : found.items;
    const completion: ReplCompletion = {
      from: startOf(list, text, caret),
      items: list.map(suggestion),
      signature: signatureOf(help),
    };
    return completion;
  };
}
