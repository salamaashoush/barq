import {
  type IndentContext,
  LanguageSupport,
  StreamLanguage,
  type StreamParser,
  type StringStream,
  foldService,
  matchBrackets,
} from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

import {
  type BlockComment,
  type DeclaredKind,
  type DocComments,
  type LanguageDefinition,
  type StringRule,
  registerLanguageFiles,
} from "./language.ts";

interface Scanner {
  readonly definition: LanguageDefinition;
  readonly words: ReadonlyMap<string, string>;
  readonly operators: readonly string[];
  readonly strings: readonly StringRule[];
  readonly lineComments: readonly string[];
  readonly openers: string;
  readonly closers: string;
  readonly numbers: RegExp;
  readonly identifiers: RegExp;
}

interface ScanState {
  /** The brackets open at this point, innermost last. */
  open: string[];
  string: StringRule | null;
  /** How deep in block comments, 0 outside one. */
  comment: number;
  /** In a doc comment rather than a plain one. */
  doc: boolean;
  /** What the next name is: declared by the keyword before it, a member, a call's head. */
  next: DeclaredKind | "member" | "head" | null;
}

const DECLARED: Readonly<Record<DeclaredKind, string>> = {
  function: "variableName.function.definition",
  type: "typeName.definition",
  variable: "variableName.definition",
  property: "propertyName.definition",
};

/** A call's `(` right after its name, type arguments allowed between: `pad<32>(x)`. */
const CALLED = /^(?:<[^<>()]*>)?\(/;

const DEFAULT_STRINGS: readonly StringRule[] = [{ open: '"' }, { open: "'" }];
const DEFAULT_NUMBERS =
  /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*)?\.?\d[\d_]*(?:[eE][+-]?\d+)?)/;
const DEFAULT_IDENTIFIERS = /^[A-Za-z_][\w]*/;
const PUNCTUATION = /^[,;.:]/;

function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

function scannerOf(definition: LanguageDefinition): Scanner {
  const words = new Map<string, string>();
  function add(list: readonly string[] | undefined, token: string): void {
    for (const word of list ?? []) {
      words.set(definition.caseInsensitive === true ? word.toLowerCase() : word, token);
    }
  }
  add(definition.builtins, "variableName.function.standard");
  add(definition.macros, "macroName");
  add(definition.constants, "atom");
  add(definition.types, "typeName");
  add(definition.keywords, "keyword");
  const brackets = definition.brackets ?? "()[]{}";
  let openers = "";
  let closers = "";
  for (let at = 0; at + 1 < brackets.length; at += 2) {
    openers += brackets[at];
    closers += brackets[at + 1];
  }
  const line = definition.comments?.line;
  return {
    definition,
    words,
    operators: (definition.operators ?? []).toSorted((a, b) => b.length - a.length),
    strings: definition.strings ?? DEFAULT_STRINGS,
    lineComments: line === undefined ? [] : typeof line === "string" ? [line] : line,
    openers,
    closers,
    numbers: definition.numbers ?? DEFAULT_NUMBERS,
    identifiers: definition.identifiers ?? DEFAULT_IDENTIFIERS,
  };
}

function readString(stream: StringStream, state: ScanState): string {
  const rule = state.string;
  if (rule === null) return "string";
  const close = rule.close ?? rule.open;
  const escape = rule.escape === undefined ? "\\" : rule.escape;
  while (!stream.eol()) {
    if (escape !== null && stream.match(escape)) {
      stream.next();
      continue;
    }
    if (stream.match(close)) {
      state.string = null;
      return "string";
    }
    stream.next();
  }
  if (rule.multiline !== true) state.string = null;
  return "string";
}

function readComment(stream: StringStream, state: ScanState, block: BlockComment): string {
  const token = state.doc ? "docComment" : "blockComment";
  while (!stream.eol()) {
    if (block.nested === true && stream.match(block.open)) {
      state.comment++;
      continue;
    }
    if (stream.match(block.close)) {
      state.comment--;
      if (state.comment === 0) return token;
      continue;
    }
    stream.next();
  }
  return token;
}

function readName(scanner: Scanner, stream: StringStream, state: ScanState, word: string): string {
  const definition = scanner.definition;
  const text = definition.caseInsensitive === true ? word.toLowerCase() : word;
  const next = state.next;
  state.next = null;
  const declares = definition.declarations?.[text];
  if (declares !== undefined) {
    state.next = declares;
    return "keyword";
  }
  if (next === "member") {
    return stream.match(CALLED, false) === null ? "propertyName" : "propertyName.function";
  }
  if (next !== null && next !== "head") return DECLARED[next];
  const known = scanner.words.get(text);
  if (known !== undefined) return known;
  if (definition.typeNames?.test(word) === true) return "typeName";
  const called =
    definition.calls === "prefix" ? next === "head" : stream.match(CALLED, false) !== null;
  return called ? "variableName.function" : "variableName";
}

function readToken(scanner: Scanner, stream: StringStream, state: ScanState): string | null {
  const block = scanner.definition.comments?.block;
  const doc = scanner.definition.comments?.doc;
  if (state.string !== null) return readString(stream, state);
  const open = state.doc ? doc?.block : block;
  if (state.comment > 0 && open !== undefined) return readComment(stream, state, open);
  if (stream.eatSpace()) return null;
  const token = readWord(scanner, stream, state, block, doc);
  return token;
}

function readWord(
  scanner: Scanner,
  stream: StringStream,
  state: ScanState,
  block: BlockComment | undefined,
  doc: DocComments | undefined,
): string | null {
  const head = state.next === "head";
  if (head) state.next = null;
  if (doc?.block !== undefined && stream.match(doc.block.open)) {
    state.comment = 1;
    state.doc = true;
    return readComment(stream, state, doc.block);
  }
  if (doc?.line !== undefined && stream.match(doc.line)) {
    stream.skipToEnd();
    return "docComment";
  }
  if (block !== undefined && stream.match(block.open)) {
    state.comment = 1;
    state.doc = false;
    return readComment(stream, state, block);
  }
  for (const prefix of scanner.lineComments) {
    if (stream.match(prefix)) {
      stream.skipToEnd();
      return "lineComment";
    }
  }
  for (const rule of scanner.strings) {
    if (stream.match(rule.open)) {
      state.string = rule;
      return readString(stream, state);
    }
  }
  if (stream.match(scanner.numbers)) return "number";
  const word = stream.match(scanner.identifiers);
  if (word !== null && word !== true && word !== false) {
    if (head) state.next = "head";
    return readName(scanner, stream, state, word[0]);
  }
  const member = scanner.definition.member;
  if (member !== undefined && stream.match(member)) {
    state.next = "member";
    return "punctuation";
  }
  state.next = null;
  const next = stream.peek() ?? "";
  if (scanner.openers.includes(next)) {
    stream.next();
    state.open.push(next);
    if (next === "(" && scanner.definition.calls === "prefix") state.next = "head";
    return "bracket";
  }
  if (scanner.closers.includes(next)) {
    stream.next();
    const opener = scanner.openers[scanner.closers.indexOf(next)];
    const at = state.open.lastIndexOf(opener ?? "");
    if (at >= 0) state.open.length = at;
    return "bracket";
  }
  for (const operator of scanner.operators) {
    if (stream.match(operator)) return "operator";
  }
  if (stream.match(PUNCTUATION)) return "punctuation";
  stream.next();
  return null;
}

function languageData(
  scanner: Scanner,
  block: BlockComment | undefined,
  line: string | undefined,
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    commentTokens: {
      ...(line === undefined ? {} : { line }),
      ...(block === undefined ? {} : { block: { open: block.open, close: block.close } }),
    },
    closeBrackets: {
      brackets: scanner.definition.autoClose ?? [
        ...scanner.openers.split(""),
        ...scanner.strings.filter((rule) => rule.open.length === 1).map((rule) => rule.open),
      ],
    },
  };
  const reindent =
    scanner.definition.indentOnInput ??
    (scanner.closers === "" ? undefined : new RegExp(`^\\s*[${escapePattern(scanner.closers)}]$`));
  if (reindent !== undefined) data.indentOnInput = reindent;
  return data;
}

function parserOf(scanner: Scanner): StreamParser<ScanState> {
  const block = scanner.definition.comments?.block;
  const line = scanner.lineComments[0];
  return {
    name: scanner.definition.name,
    startState: () => ({ open: [], string: null, comment: 0, doc: false, next: null }),
    copyState: (state) => ({ ...state, open: [...state.open] }),
    token: (stream, state) => readToken(scanner, stream, state),
    indent: (state: ScanState, textAfter: string, context: IndentContext) => {
      if (state.string !== null || state.comment > 0) return null;
      const closes = textAfter.length > 0 && scanner.closers.includes(textAfter[0] ?? "");
      return Math.max(0, state.open.length - (closes ? 1 : 0)) * context.unit;
    },
    languageData: languageData(scanner, block, line),
  };
}

/** Folds from an opening bracket at the end of a line to its partner on a later one. */
function bracketFolds(scanner: Scanner) {
  return foldService.of((state: EditorState, from: number, to: number) => {
    const text = state.sliceDoc(from, to);
    for (let at = text.length - 1; at >= 0; at--) {
      const char = text[at] ?? "";
      if (/\s/.test(char)) continue;
      if (!scanner.openers.includes(char)) return null;
      const match = matchBrackets(state, from + at, 1);
      if (match?.end === undefined || !match.matched) return null;
      if (state.doc.lineAt(match.end.from).number === state.doc.lineAt(from).number) return null;
      return { from: from + at + 1, to: match.end.from };
    }
    return null;
  });
}

/**
 * An editor language from a description of its words and punctuation, with
 * no grammar to write: keywords, types, constants and builtins coloured as
 * arc's themes colour them, strings and comments that span lines, operators
 * matched longest first, brackets that indent, close themselves and fold,
 * and the comment keys.
 *
 * ```ts
 * const toy = defineLanguage({
 *   name: "toy",
 *   keywords: ["let", "fn", "if", "else", "return"],
 *   constants: ["true", "false", "nil"],
 *   operators: ["==", "!=", "->", "=", "+", "-", "*", "/"],
 *   comments: { line: "#", block: { open: "#[", close: "]#" } },
 * });
 * registerLanguage("toy", async () => toy, ["ty"]);
 * ```
 *
 * The result is a `LanguageSupport`, so `CodeEditor`, `CodeBlock` and the
 * server's render highlight with it alike, and a language server's semantic
 * tokens draw over it.
 */
export function defineLanguage(definition: LanguageDefinition): LanguageSupport {
  registerLanguageFiles(definition);
  const scanner = scannerOf(definition);
  const language = StreamLanguage.define(parserOf(scanner));
  return new LanguageSupport(language, scanner.openers === "" ? [] : [bracketFolds(scanner)]);
}
