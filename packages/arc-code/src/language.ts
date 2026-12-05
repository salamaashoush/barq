import type * as lsp from "vscode-languageserver-protocol";

export type * as lsp from "vscode-languageserver-protocol";
export {
  type MessagePortLike,
  type StdioStreams,
  portTransport,
  streamTransport,
} from "./lsp-transport.ts";

/** A kind of string literal: where it opens and closes, and how a quote inside is escaped. */
export interface StringRule {
  open: string;
  /** @default the same as `open` */
  close?: string;
  /** Takes the next character literally. `null` for none. @default "\\" */
  escape?: string | null;
  /** Runs on past the end of a line, as a template or a raw block does. @default false */
  multiline?: boolean;
}

export interface BlockComment {
  open: string;
  close: string;
  /** A comment opened inside one closes before the outer one does. @default false */
  nested?: boolean;
}

export interface CommentRules {
  /** What starts a comment that runs to the end of the line. */
  line?: string | readonly string[];
  block?: BlockComment;
  /** Comments that document what follows them, drawn apart: `///`, `/** … *\/`. */
  doc?: DocComments;
}

/** A language's doc comments: a line's prefix, a block's ends. */
export interface DocComments {
  line?: string;
  block?: BlockComment;
}

/** What a name after a declaring keyword is: `circuit add` declares a function. */
export type DeclaredKind = "function" | "type" | "variable" | "property";

/**
 * A language described by its words and punctuation, which `defineLanguage`
 * (CodeMirror) and `defineMonacoLanguage` (Monaco) turn into an editor
 * language: highlighting, indentation, comments, brackets that close
 * themselves and blocks that fold.
 */
export interface LanguageDefinition {
  /** Names the language to a language server, and in a fenced code block. */
  name: string;
  /** What a reader calls it, in a status bar: `Pact`. @default the name */
  label?: string;
  /** The files that are in it, by their ending: `[".pact", ".repl"]`. */
  extensions?: readonly string[];
  /** The files that are in it whatever their ending: `["Dockerfile"]`. */
  filenames?: readonly string[];
  keywords?: readonly string[];
  /** Words drawn as types: `int`, `List`. */
  types?: readonly string[];
  /** Words drawn as values: `true`, `false`, `nil`. */
  constants?: readonly string[];
  /** Words drawn as functions: what the language provides. */
  builtins?: readonly string[];
  /** Words drawn as macros: `assert`, `disclose`. */
  macros?: readonly string[];
  /**
   * Keywords that declare the name after them, and what that name is:
   * `{ circuit: "function", struct: "type", ledger: "property" }`.
   */
  declarations?: Readonly<Record<string, DeclaredKind>>;
  /**
   * Where a call's name stands: right before its `(` (`"suffix"`, `add(1)`,
   * type arguments between allowed) or right after it (`"prefix"`, `(add 1)`,
   * a Lisp's). @default "suffix"
   */
  calls?: "suffix" | "prefix";
  /** What reads a member: with `"."`, `a.b` is a property and `a.b(1)` a method. */
  member?: string;
  /** Names drawn as types by their shape, beside `types`: `/^[A-Z][A-Za-z0-9_]*$/`. */
  typeNames?: RegExp;
  /** Matched longest first, so `==` is one operator rather than two `=`. */
  operators?: readonly string[];
  /** @default double and single quotes, escaped with a backslash */
  strings?: readonly StringRule[];
  comments?: CommentRules;
  /** Matched at the start of the rest of a line. @default decimals, exponents, hex and `_` separators */
  numbers?: RegExp;
  /** Matched at the start of the rest of a line. @default a letter or `_`, then letters, digits and `_` */
  identifiers?: RegExp;
  /** Pairs, opener then closer. They indent what they hold and fold. @default "()[]{}" */
  brackets?: string;
  /** Typed openers whose closer goes in with them. @default every bracket opener and string quote */
  autoClose?: readonly string[];
  /**
   * A line that, once typed, is indented again: by default a line that is
   * only a closing bracket.
   */
  indentOnInput?: RegExp;
  /** Keywords match whatever their case. @default false */
  caseInsensitive?: boolean;
}

/** Which of a language's files are its, and what it is called. */
export type LanguageFiles = Pick<LanguageDefinition, "name" | "label" | "extensions" | "filenames">;

/** A connection to a language server: JSON-RPC messages as strings, each way. */
export interface Transport {
  send(message: string): void;
  subscribe(handler: (value: string) => void): void;
  unsubscribe(handler: (value: string) => void): void;
  /** Ends the connection: the worker terminated, the process's stdin closed. A client calls it as it stops. */
  close?(): void;
}

/** Where a client's server is: connected now, once a promise settles, or on first use. */
export type TransportSource =
  | Transport
  | Promise<Transport>
  | (() => Transport | Promise<Transport>);

/**
 * What a server sends when it has stopped for good, a WebAssembly module that
 * trapped say, which a language client answers by starting another.
 */
export const SERVER_STOPPED = "$/barq/serverStopped";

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

const BUILT_IN: readonly Required<Pick<LanguageFiles, "name" | "label" | "extensions">>[] = [
  { name: "typescript", label: "TypeScript", extensions: [".ts", ".mts", ".cts"] },
  { name: "tsx", label: "TypeScript JSX", extensions: [".tsx"] },
  { name: "javascript", label: "JavaScript", extensions: [".js", ".mjs", ".cjs"] },
  { name: "jsx", label: "JavaScript JSX", extensions: [".jsx"] },
  { name: "json", label: "JSON", extensions: [".json", ".jsonc"] },
  { name: "html", label: "HTML", extensions: [".html", ".htm"] },
  { name: "css", label: "CSS", extensions: [".css"] },
  { name: "markdown", label: "Markdown", extensions: [".md", ".markdown"] },
  { name: "python", label: "Python", extensions: [".py"] },
  { name: "xml", label: "XML", extensions: [".xml", ".svg"] },
  { name: "yaml", label: "YAML", extensions: [".yaml", ".yml"] },
  { name: "sql", label: "SQL", extensions: [".sql"] },
  { name: "shell", label: "Shell", extensions: [".sh", ".bash", ".zsh"] },
  { name: "toml", label: "TOML", extensions: [".toml"] },
];

const labels = new Map<string, string>();
const byExtension = new Map<string, string>();
const byFilename = new Map<string, string>();

/**
 * Makes a language's files and name known to `languageOfPath` and
 * `languageLabel`, over the ones built in. `defineLanguage` and
 * `defineMonacoLanguage` call it with their definition.
 */
export function registerLanguageFiles(language: LanguageFiles): void {
  if (language.label !== undefined) labels.set(language.name, language.label);
  for (const extension of language.extensions ?? []) {
    byExtension.set(extension.toLowerCase(), language.name);
  }
  for (const filename of language.filenames ?? []) byFilename.set(filename, language.name);
}

for (const language of BUILT_IN) registerLanguageFiles(language);

/**
 * The language a file is in, by its name and then its ending, the longest
 * ending first: `undefined` for plain text.
 *
 * ```ts
 * languageOfPath("src/app.tsx"); // "tsx"
 * languageOfPath("pact.toml"); // "toml"
 * ```
 */
export function languageOfPath(path: string): string | undefined {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const named = byFilename.get(name);
  if (named !== undefined) return named;
  const lower = name.toLowerCase();
  for (let dot = lower.indexOf("."); dot !== -1; dot = lower.indexOf(".", dot + 1)) {
    const found = byExtension.get(lower.slice(dot));
    if (found !== undefined) return found;
  }
  return undefined;
}

/** What a reader calls a language: `"TypeScript"`, and `"Plain text"` for none. */
export function languageLabel(name: string | undefined): string {
  if (name === undefined || name === "plaintext") return "Plain text";
  return labels.get(name) ?? name;
}
