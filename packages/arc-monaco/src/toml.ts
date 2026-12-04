import { registerLanguageFiles } from "@barqjs/arc-code/language";
import type * as monaco from "monaco-editor";

const TOML = { name: "toml", label: "TOML", extensions: [".toml"] } as const;

const grammar: monaco.languages.IMonarchLanguage = {
  defaultToken: "",
  tokenizer: {
    root: [
      [/\s+/, "white"],
      [/#.*$/, "comment"],
      [/^\s*\[\[[^\]]*\]\]/, "type"],
      [/^\s*\[[^\]]*\]/, "type"],
      [
        /(?:[A-Za-z0-9_-]+|"[^"]*"|'[^']*')(?:\s*\.\s*(?:[A-Za-z0-9_-]+|"[^"]*"|'[^']*'))*(?=\s*=)/,
        "property",
      ],
      { include: "@value" },
    ],
    value: [
      [/"""/, "string", "@basicBlock"],
      [/'''/, "string", "@literalBlock"],
      [/"/, "string", "@basic"],
      [/'[^']*'/, "string"],
      [/\b(?:true|false)\b/, "constant"],
      [/\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?)?/, "number"],
      [/\d{2}:\d{2}:\d{2}(?:\.\d+)?/, "number"],
      [/[+-]?(?:inf|nan)\b/, "number"],
      [/[+-]?0x[\da-fA-F_]+|[+-]?0o[0-7_]+|[+-]?0b[01_]+/, "number"],
      [/[+-]?\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?/, "number"],
      [/[[\]{}]/, "@brackets"],
      [/[=,.]/, "delimiter"],
    ],
    basic: [
      [/\\(?:[btnfr"\\]|u[\da-fA-F]{4}|U[\da-fA-F]{8})/, "string.escape"],
      [/\\./, "string.escape.invalid"],
      [/"/, "string", "@pop"],
      [/[^"\\]*$/, "string", "@pop"],
      [/[^"\\]+/, "string"],
    ],
    basicBlock: [
      [/\\(?:[btnfr"\\]|u[\da-fA-F]{4}|U[\da-fA-F]{8}|\s*$)/, "string.escape"],
      [/"""/, "string", "@pop"],
      [/[^"\\]+|./, "string"],
    ],
    literalBlock: [
      [/'''/, "string", "@pop"],
      [/[^']+|./, "string"],
    ],
  },
  brackets: [
    { open: "[", close: "]", token: "delimiter.bracket" },
    { open: "{", close: "}", token: "delimiter.bracket" },
  ],
};

const configuration: monaco.languages.LanguageConfiguration = {
  comments: { lineComment: "#" },
  brackets: [
    ["[", "]"],
    ["{", "}"],
  ],
  autoClosingPairs: [
    { open: "[", close: "]" },
    { open: "{", close: "}" },
    { open: '"', close: '"', notIn: ["string", "comment"] },
    { open: "'", close: "'", notIn: ["string", "comment"] },
  ],
  surroundingPairs: [
    { open: "[", close: "]" },
    { open: "{", close: "}" },
    { open: '"', close: '"' },
    { open: "'", close: "'" },
  ],
};

/** TOML, which Monaco does not ship: `pact.toml`, `Cargo.toml`, `pyproject.toml`. */
export function registerToml(m: typeof monaco): void {
  registerLanguageFiles(TOML);
  if (m.languages.getLanguages().some((known) => known.id === TOML.name)) return;
  m.languages.register({
    id: TOML.name,
    extensions: [...TOML.extensions],
    aliases: [TOML.label, TOML.name],
  });
  m.languages.setLanguageConfiguration(TOML.name, configuration);
  m.languages.setMonarchTokensProvider(TOML.name, grammar);
}
