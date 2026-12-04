import { describe, expect, test } from "bun:test";
import { languageLabel, languageOfPath } from "@barqjs/arc-code/language";
import * as monaco from "monaco-editor";

import { defineMonacoLanguage } from "./define-language.ts";
import { loadMonaco } from "./load-monaco.ts";

/** Each line's tokens as `type:text`, the language's suffix taken off and spaces left out. */
function tokens(text: string, language: string): string[][] {
  const lines = text.split("\n");
  return monaco.editor.tokenize(text, language).map((line, row) =>
    line
      .map((token, at) => {
        const source = lines[row] ?? "";
        const end = line[at + 1]?.offset ?? source.length;
        return `${token.type.replace(`.${language}`, "")}:${source.slice(token.offset, end)}`;
      })
      .filter((one) => !/^[^:]*:\s*$/.test(one)),
  );
}

describe("defineMonacoLanguage", () => {
  test("words, numbers, strings, comments and brackets take arc's token names", () => {
    defineMonacoLanguage(monaco, {
      name: "toy-monaco",
      label: "Toy",
      extensions: [".toym"],
      keywords: ["let", "fn"],
      types: ["Int"],
      constants: ["true", "nil"],
      builtins: ["print"],
      operators: ["==", "="],
      strings: [{ open: '"' }, { open: "`", multiline: true, escape: null }],
      comments: { line: "#", block: { open: "#[", close: "]#", nested: true } },
    });
    expect(tokens('let x: Int = 0x1F # note\nprint("a \\" b") == nil', "toy-monaco")).toEqual([
      [
        "keyword:let",
        "identifier:x",
        "delimiter::",
        "type:Int",
        "operator:=",
        "number:0x1F",
        "comment:# note",
      ],
      [
        "function.defaultLibrary:print",
        "delimiter.bracket:(",
        'string:"a ',
        'string.escape:\\"',
        'string: b"',
        "delimiter.bracket:)",
        "operator:==",
        "constant:nil",
      ],
    ]);
    expect(tokens("#[ a #[ b ]# c ]# fn `one\ntwo` true", "toy-monaco")).toEqual([
      ["comment:#[ a #[ b ]# c ]#", "keyword:fn", "string:`one"],
      ["string:two`", "constant:true"],
    ]);
  });

  test("a string that is not multiline ends with its line", () => {
    defineMonacoLanguage(monaco, { name: "toy-lines", strings: [{ open: '"' }] });
    expect(tokens('"open\nnext', "toy-lines")).toEqual([['string:"open'], ["identifier:next"]]);
  });

  test("registers the language's files and name, and defining it again replaces its words", () => {
    const toy = { name: "toy-again", label: "Toy again", extensions: [".toya"] } as const;
    defineMonacoLanguage(monaco, toy);
    expect(tokens("spawn", "toy-again")).toEqual([["identifier:spawn"]]);
    defineMonacoLanguage(monaco, { ...toy, builtins: ["spawn"] });
    expect(tokens("spawn", "toy-again")).toEqual([["function.defaultLibrary:spawn"]]);
    const known = monaco.languages.getLanguages().filter((one) => one.id === "toy-again");
    expect(known).toHaveLength(1);
    expect(known[0]?.extensions).toEqual([".toya"]);
    expect(known[0]?.aliases?.[0]).toBe("Toy again");
    expect(languageOfPath("src/main.toya")).toBe("toy-again");
    expect(languageLabel("toy-again")).toBe("Toy again");
  });

  test("an identifier pattern written for CodeMirror's stream matches mid-line too", () => {
    defineMonacoLanguage(monaco, {
      name: "toy-lisp",
      keywords: ["defun"],
      strings: [{ open: '"' }],
      identifiers: /^[A-Za-z%#+\-_&$@<>=^?*!|/~][A-Za-z0-9%#+\-_&$@<>=^?*!|/~]*/,
      comments: { line: ";" },
    });
    expect(tokens("(defun add-one (x) (+ x 1)) ; adds", "toy-lisp")[0]).toEqual([
      "delimiter.bracket:(",
      "keyword:defun",
      "identifier:add-one",
      "delimiter.bracket:(",
      "identifier:x",
      "delimiter.bracket:)",
      "delimiter.bracket:(",
      "identifier:+",
      "identifier:x",
      "number:1",
      "delimiter.bracket:))",
      "comment:; adds",
    ]);
  });
});

describe("TOML", () => {
  test("comes with Monaco as arc-monaco loads it", async () => {
    await loadMonaco();
    expect(languageOfPath("pact.toml")).toBe("toml");
    expect(languageLabel("toml")).toBe("TOML");
    const text = [
      "[project]",
      'name = "coin" # the name',
      "chains = [0, 1]",
      "[[networks]]",
      'url.base = """',
      "multi",
      '"""',
      "enabled = true",
      "at = 2024-01-02T03:04:05Z",
    ].join("\n");
    expect(tokens(text, "toml")).toEqual([
      ["type:[project]"],
      ["property:name", "delimiter:=", 'string:"coin"', "comment:# the name"],
      [
        "property:chains",
        "delimiter:=",
        "delimiter.bracket:[",
        "number:0",
        "delimiter:,",
        "number:1",
        "delimiter.bracket:]",
      ],
      ["type:[[networks]]"],
      ["property:url.base", "delimiter:=", 'string:"""'],
      ["string:multi"],
      ['string:"""'],
      ["property:enabled", "delimiter:=", "constant:true"],
      ["property:at", "delimiter:=", "number:2024-01-02T03:04:05Z"],
    ]);
  });
});

describe("defineMonacoLanguage's calls, members and declarations", () => {
  test("calls, members, declarations, macros, type names and doc comments take their own tokens", () => {
    defineMonacoLanguage(monaco, {
      name: "toy-calls",
      keywords: ["circuit", "ledger", "return"],
      macros: ["assert"],
      builtins: ["pad"],
      declarations: { circuit: "function", ledger: "property" },
      member: ".",
      typeNames: /^[A-Z][A-Za-z0-9_]*$/,
      brackets: "()[]{}<>",
      comments: {
        line: "//",
        block: { open: "/*", close: "*/" },
        doc: { line: "///", block: { open: "/**", close: "*/" } },
      },
    });
    expect(
      tokens(
        "/// counts\nledger round: Counter\ncircuit add(n) { assert(n); return round.increment(pad<32>(n)) + round.total }",
        "toy-calls",
      ),
    ).toEqual([
      ["comment.doc:/// counts"],
      ["keyword:ledger", "property:round", "delimiter::", "type:Counter"],
      [
        "keyword:circuit",
        "function.declaration:add",
        "delimiter.bracket:(",
        "identifier:n",
        "delimiter.bracket:)",
        "delimiter.bracket:{",
        "macro:assert",
        "delimiter.bracket:(",
        "identifier:n",
        "delimiter.bracket:)",
        "delimiter:;",
        "keyword:return",
        "identifier:round",
        "delimiter:.",
        "method:increment",
        "delimiter.bracket:(",
        "function.defaultLibrary:pad",
        "delimiter.bracket:<",
        "number:32",
        "delimiter.bracket:>(",
        "identifier:n",
        "delimiter.bracket:))",
        ":+",
        "identifier:round",
        "delimiter:.",
        "property:total",
        "delimiter.bracket:}",
      ],
    ]);
    expect(tokens("/** a\n b */ x", "toy-calls")).toEqual([
      ["comment.doc:/** a"],
      ["comment.doc: b */", "identifier:x"],
    ]);
  });

  test("a Lisp's call is the name after its opening bracket", () => {
    defineMonacoLanguage(monaco, {
      name: "toy-lisp-calls",
      keywords: ["defun"],
      calls: "prefix",
      identifiers: /[A-Za-z_][\w.-]*/,
    });
    expect(tokens("(defun f [x] ( coin.transfer x))", "toy-lisp-calls")).toEqual([
      [
        "delimiter.bracket:(",
        "keyword:defun",
        "identifier:f",
        "delimiter.bracket:[",
        "identifier:x",
        "delimiter.bracket:]",
        "delimiter.bracket:(",
        "function:coin.transfer",
        "identifier:x",
        "delimiter.bracket:))",
      ],
    ]);
  });
});
