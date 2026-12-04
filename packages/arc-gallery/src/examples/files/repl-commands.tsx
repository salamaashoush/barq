import { Stack, Text } from "@barqjs/arc";
import {
  Repl,
  type ReplCommand,
  type ReplComplete,
  type ReplSuggestion,
  ansiStyle,
} from "@barqjs/arc-workbench";

import { Calculator } from "./data.ts";

const FUNCTIONS: readonly ReplSuggestion[] = [
  { label: "sqrt", kind: "function", detail: "sqrt(x)", doc: "The square root of x." },
  { label: "max", kind: "function", detail: "max(a, b)", doc: "The larger of a and b." },
  { label: "min", kind: "function", detail: "min(a, b)", doc: "The smaller of a and b." },
  { label: "pi", kind: "constant", detail: "3.14159…" },
  { label: "let", kind: "keyword", insert: "let ", detail: "let name = value" },
];

const SIGNATURES: Readonly<Record<string, string>> = {
  sqrt: "sqrt(x)",
  max: "max(a, b)",
  min: "min(a, b)",
};

/** Words before the caret, and the call it is in, for the toy calculator. */
const complete: ReplComplete = (text, caret) => {
  const before = text.slice(0, caret);
  const from = before.search(/\w*$/);
  const call = /(\w+)\(([^()]*)$/.exec(before);
  const signature = call === null ? undefined : SIGNATURES[call[1] ?? ""];
  const commas = call?.[2]?.split(",").length ?? 1;
  const parameter = signature?.slice(signature.indexOf("(") + 1, -1).split(", ")[commas - 1];
  const start = parameter === undefined ? -1 : (signature?.indexOf(parameter) ?? -1);
  return {
    from,
    items: FUNCTIONS,
    signature:
      signature === undefined
        ? undefined
        : {
            label: signature,
            active: start < 0 ? undefined : [start, start + (parameter?.length ?? 0)],
          },
  };
};

const COMMANDS: readonly ReplCommand[] = [
  {
    name: ":vars",
    summary: "List the names defined so far",
    run: () => ({
      kind: "info",
      text: `${ansiStyle.bold("Names")}\n  ${ansiStyle.cyan("pi")}  3.14159…`,
    }),
  },
  {
    name: ":load",
    usage: ":load <file>",
    summary: "Run a file of the workspace",
    doc: "Each line of the file runs as though it was typed.",
    args: () => [
      { label: "rates.calc", kind: "file", detail: "3 lines" },
      { label: "taxes.calc", kind: "file", detail: "5 lines" },
    ],
    run: (file) => ({ kind: "info", text: `Loaded ${file || "nothing"}` }),
  },
];

export default function ReplCommandsExample() {
  const calculator = new Calculator();
  return (
    <Stack gap={4}>
      <Text size="sm">
        Type <code>m</code> for suggestions and <code>max(1, </code> for the call's signature, Tab
        or Ctrl+Space to ask, <code>:</code> for the commands and <code>:help</code> to list them.
      </Text>
      <Repl
        aria-label="Calculator with commands"
        storageKey="gallery-calculator-commands"
        height={300}
        commands={COMMANDS}
        complete={complete}
        closePairs={{ "(": ")" }}
        starters={["max(2, sqrt(81))", ":vars", ":help"]}
        context="calc 1.0 · 1 name defined"
        onSubmit={(code, signal) => calculator.run(code, signal)}
      />
    </Stack>
  );
}
