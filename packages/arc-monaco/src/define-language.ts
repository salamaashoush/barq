import {
  type BlockComment,
  type DeclaredKind,
  type LanguageDefinition,
  type StringRule,
  registerLanguageFiles,
} from "@barqjs/arc-code/language";
import type * as monaco from "monaco-editor";

type Monaco = typeof monaco;
type Rule = monaco.languages.IMonarchLanguageRule;

const DEFAULT_STRINGS: readonly StringRule[] = [{ open: '"' }, { open: "'" }];
const DEFAULT_NUMBERS =
  /(?:0[xX][\da-fA-F_]+|0[bB][01_]+|(?:\d[\d_]*)?\.?\d[\d_]*(?:[eE][+-]?\d+)?)/;
const DEFAULT_IDENTIFIERS = /[A-Za-z_][\w]*/;

function escapePattern(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

/**
 * A definition's patterns match at the start of the rest of a line, written
 * with `^` for CodeMirror's stream; Monarch matches at the position already,
 * and reads `^` as the start of the line.
 */
function unanchored(pattern: RegExp): RegExp {
  return new RegExp(pattern.source.replace(/^\^/, ""), pattern.flags.replace("g", ""));
}

function pairsOf(brackets: string): [string, string][] {
  const pairs: [string, string][] = [];
  for (let at = 0; at + 1 < brackets.length; at += 2) {
    pairs.push([brackets[at] ?? "", brackets[at + 1] ?? ""]);
  }
  return pairs;
}

function stringState(rule: StringRule): Rule[] {
  const close = rule.close ?? rule.open;
  const escape = rule.escape === undefined ? "\\" : rule.escape;
  const rules: Rule[] = [];
  if (escape !== null) {
    rules.push([new RegExp(`${escapePattern(escape)}(?:.|$)`), "string.escape"]);
  }
  rules.push([new RegExp(escapePattern(close)), "string", "@pop"]);
  const stops = escapePattern(`${close[0] ?? ""}${escape?.[0] ?? ""}`);
  if (rule.multiline === true) {
    rules.push([new RegExp(`[^${stops}]+`), "string"]);
  } else {
    rules.push([new RegExp(`[^${stops}]*$`), "string", "@pop"]);
    rules.push([new RegExp(`[^${stops}]+`), "string"]);
  }
  rules.push([/./, "string"]);
  return rules;
}

const DECLARED: Readonly<Record<DeclaredKind, string>> = {
  function: "function.declaration",
  type: "type",
  variable: "variable",
  property: "property",
};

/** A call's `(` right after its name, type arguments allowed between: `pad<32>(x)`. */
const CALLED = String.raw`(?=(?:<[^<>()]*>)?\()`;

function commentState(block: BlockComment, token: string): Rule[] {
  return [
    ...(block.nested === true
      ? [[new RegExp(escapePattern(block.open)), token, "@push"] as Rule]
      : []),
    [new RegExp(escapePattern(block.close)), token, "@pop"],
    [/./, token],
  ];
}

/** A Monarch action that picks a token by the word matched. */
interface Cases {
  cases: Record<string, string>;
}

/** The Monarch grammar a definition describes, with arc's token names. */
export function monarchOf(definition: LanguageDefinition): monaco.languages.IMonarchLanguage {
  const strings = definition.strings ?? DEFAULT_STRINGS;
  const block = definition.comments?.block;
  const line = definition.comments?.line;
  const doc = definition.comments?.doc;
  const lineComments = line === undefined ? [] : typeof line === "string" ? [line] : line;
  const pairs = pairsOf(definition.brackets ?? "()[]{}");
  const operators = (definition.operators ?? []).toSorted((a, b) => b.length - a.length);
  const identifier = unanchored(definition.identifiers ?? DEFAULT_IDENTIFIERS).source;
  function words(fallback: string): Cases {
    return {
      cases: {
        "@keywords": "keyword",
        "@macros": "macro",
        "@types": "type",
        "@constants": "constant",
        "@builtins": "function.defaultLibrary",
        ...(definition.typeNames === undefined
          ? {}
          : { [`~${unanchored(definition.typeNames).source}`]: "type" }),
        "@default": fallback,
      },
    };
  }
  const root: Rule[] = [[/\s+/, "white"]];
  if (doc?.block !== undefined) {
    root.push([new RegExp(escapePattern(doc.block.open)), "comment.doc", "@docComment"]);
  }
  if (doc?.line !== undefined) {
    root.push([new RegExp(`${escapePattern(doc.line)}.*$`), "comment.doc"]);
  }
  if (block !== undefined) {
    root.push([new RegExp(escapePattern(block.open)), "comment", "@comment"]);
  }
  for (const prefix of lineComments)
    root.push([new RegExp(`${escapePattern(prefix)}.*$`), "comment"]);
  strings.forEach((rule, at) => {
    root.push([new RegExp(escapePattern(rule.open)), "string", `@string${String(at)}`]);
  });
  root.push([unanchored(definition.numbers ?? DEFAULT_NUMBERS), "number"]);
  if (definition.member !== undefined) {
    const member = escapePattern(definition.member);
    root.push([new RegExp(`(${member})(${identifier})${CALLED}`), ["delimiter", "method"]]);
    root.push([new RegExp(`(${member})(${identifier})`), ["delimiter", "property"]]);
  }
  for (const [keyword, kind] of Object.entries(definition.declarations ?? {})) {
    root.push([
      new RegExp(`(${escapePattern(keyword)})(\\s+)(${identifier})`),
      ["keyword", "white", DECLARED[kind]],
    ]);
  }
  if (definition.calls === "prefix") {
    root.push([
      new RegExp(`(\\()(\\s*)(${identifier})`),
      ["@brackets", "white", words("function")],
    ]);
  } else {
    root.push([new RegExp(`${identifier}${CALLED}`), words("function")]);
  }
  root.push([new RegExp(identifier), words("identifier")]);
  if (pairs.length > 0) {
    root.push([new RegExp(`[${escapePattern(pairs.flat().join(""))}]`), "@brackets"]);
  }
  if (operators.length > 0) {
    root.push([new RegExp(operators.map(escapePattern).join("|")), "operator"]);
  }
  root.push([/[,;.:]/, "delimiter"]);

  const tokenizer: Record<string, Rule[]> = { root };
  if (block !== undefined) tokenizer.comment = commentState(block, "comment");
  if (doc?.block !== undefined) tokenizer.docComment = commentState(doc.block, "comment.doc");
  strings.forEach((rule, at) => {
    tokenizer[`string${String(at)}`] = stringState(rule);
  });

  return {
    defaultToken: "",
    ignoreCase: definition.caseInsensitive === true,
    keywords: [...(definition.keywords ?? [])],
    types: [...(definition.types ?? [])],
    constants: [...(definition.constants ?? [])],
    builtins: [...(definition.builtins ?? [])],
    macros: [...(definition.macros ?? [])],
    brackets: pairs.map(([open, close]) => ({ open, close, token: "delimiter.bracket" })),
    tokenizer,
  };
}

/** Comments, brackets, the pairs that close themselves and what a word is, for the editor. */
export function languageConfigurationOf(
  definition: LanguageDefinition,
): monaco.languages.LanguageConfiguration {
  const strings = definition.strings ?? DEFAULT_STRINGS;
  const pairs = pairsOf(definition.brackets ?? "()[]{}");
  const block = definition.comments?.block;
  const line = definition.comments?.line;
  const closers = new Map<string, string>([
    ...pairs,
    ...strings.map((rule): [string, string] => [rule.open, rule.close ?? rule.open]),
  ]);
  const autoClose = definition.autoClose ?? [
    ...pairs.map(([open]) => open),
    ...strings.filter((rule) => rule.open.length === 1).map((rule) => rule.open),
  ];
  const quotes = new Set(strings.map((rule) => rule.open));
  const autoClosingPairs = autoClose.flatMap((open) => {
    const close = closers.get(open);
    if (close === undefined) return [];
    return [quotes.has(open) ? { open, close, notIn: ["string", "comment"] } : { open, close }];
  });
  const identifiers = unanchored(definition.identifiers ?? DEFAULT_IDENTIFIERS);
  return {
    comments: {
      ...(line === undefined ? {} : { lineComment: typeof line === "string" ? line : line[0] }),
      ...(block === undefined ? {} : { blockComment: [block.open, block.close] }),
    },
    brackets: pairs,
    autoClosingPairs,
    surroundingPairs: autoClosingPairs.map(({ open, close }) => ({ open, close })),
    wordPattern: new RegExp(`(${DEFAULT_NUMBERS.source})|(${identifiers.source})`, "g"),
  };
}

/**
 * A Monaco language from a description of its words and punctuation, the
 * same `LanguageDefinition` arc-code's `defineLanguage` takes: highlighting
 * with arc's token colours, comments, brackets, pairs that close themselves,
 * and the files that are in it.
 *
 * ```ts
 * defineMonacoLanguage(monaco, {
 *   name: "toy",
 *   label: "Toy",
 *   extensions: [".toy"],
 *   keywords: ["let", "fn", "if", "else"],
 *   comments: { line: "#" },
 * });
 * ```
 *
 * Calling it again for the same name replaces the grammar, so a list known
 * only later, the builtins a server reports, joins the highlighting then. A
 * language server's semantic tokens draw over it.
 */
export function defineMonacoLanguage(m: Monaco, definition: LanguageDefinition): void {
  registerLanguageFiles(definition);
  if (!m.languages.getLanguages().some((known) => known.id === definition.name)) {
    m.languages.register({
      id: definition.name,
      extensions: [...(definition.extensions ?? [])],
      filenames: [...(definition.filenames ?? [])],
      aliases: [definition.label ?? definition.name, definition.name],
    });
  }
  m.languages.setLanguageConfiguration(definition.name, languageConfigurationOf(definition));
  m.languages.setMonarchTokensProvider(definition.name, monarchOf(definition));
}
