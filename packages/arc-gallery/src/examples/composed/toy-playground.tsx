import { onSettled } from "@barqjs/core";
import { ansiStyle } from "@barqjs/arc-workbench";
import { bg, layout, surface } from "@barqjs/arc/style";
import { createPlayground } from "@barqjs/arc-playground";
import { defineMonacoLanguage, loadMonaco } from "@barqjs/arc-monaco";
import { layer } from "@barqjs/css";
import { Calculator } from "@barqjs/lucide/icons/calculator";

import { calcTests, checkCalc, evaluate, run } from "./calc.ts";
import { RATES, SCRATCH } from "./projects.ts";

const demo = layer("demo");
const frame = demo(bg.page, surface.bordered, layout.clip, {
  height: "var(--gallery-demo-height, 52rem)",
});

const ORIGIN = import.meta.env.VITE_PREVIEW_ORIGIN ?? "";

export default function ToyPlayground() {
  const names = new Map<string, number>();
  const playground = createPlayground({
    id: "gallery-calc",
    examples: [
      {
        id: "rates",
        title: "Rates",
        description: "Calc checks beside a TypeScript app with its tests, run in the preview.",
        files: RATES,
        entry: "rates.calc",
      },
      {
        id: "scratch",
        title: "Scratch",
        description: "Two numbers and a check.",
        files: SCRATCH,
        entry: "scratch.calc",
      },
    ],
    templates: [
      {
        id: "empty",
        label: "Empty Calc project",
        description: "One file with a let, a print and a check.",
        create: async (name) => ({
          files: { [`${name}.calc`]: "let x = 1\nprint x + 1\ncheck x + 1 == 2\n" },
          entry: `${name}.calc`,
        }),
      },
    ],
    repl: {
      label: "Calc REPL",
      prompt: "calc>",
      placeholder: "An expression, let x = 2, or :help",
      commands: () => [
        {
          name: ":run",
          usage: ":run <file>",
          summary: "Run a Calc file and print what it prints",
          args: () =>
            playground.fs
              .files()
              .filter((path) => path.endsWith(".calc"))
              .map((path) => ({ label: path, kind: "file" as const })),
          run: (file) => {
            const ran = run(file, playground.fs.read(file) ?? "");
            return ran.printed.map((text) => ({ kind: "stdout" as const, text }));
          },
        },
        {
          name: ":names",
          summary: "List the names bound in this session",
          run: () => ({
            kind: "info",
            text:
              names.size === 0
                ? "No names yet."
                : [...names]
                    .map(([name, value]) => `${ansiStyle.bold(name)} = ${String(value)}`)
                    .join("\n"),
          }),
        },
      ],
      starters: () => ["1 + 2 * 3", "let rate = 0.035", ":run rates.calc"],
      evaluate: (code) => {
        const bound = /^let\s+([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(code.trim());
        const value = evaluate(bound?.[2] ?? code, names);
        if (bound?.[1] !== undefined) names.set(bound[1], Number(value));
        return { kind: "result", text: String(value) };
      },
    },
    tests: [calcTests((path) => playground.fs.read(path))],
    build: {
      label: "Check Calc files",
      run: ({ fs, progress }) => {
        const files = fs.files().filter((path) => path.endsWith(".calc"));
        return files.flatMap((path, index) => {
          progress(`Checking ${path}`, index / files.length);
          return checkCalc(path, fs.read(path) ?? "");
        });
      },
    },
    preview: { origin: ORIGIN, npm: () => ({}) },
  });

  onSettled(() => {
    void loadMonaco().then((monaco) =>
      defineMonacoLanguage(monaco, {
        name: "calc",
        label: "Calc",
        extensions: [".calc"],
        keywords: ["let", "print", "check"],
        operators: ["==", "+", "-", "*", "/", "^", "="],
        comments: { line: "#" },
      }),
    );
  });

  return (
    <div class={frame} data-scale="ide">
      <playground.App
        brand={{ mark: <Calculator />, title: "Calc" }}
        aria-label="Calc playground"
        fill="parent"
      />
    </div>
  );
}
