import { describe, expect, test } from "bun:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LanguageSupport, StreamLanguage, foldable } from "@codemirror/language";
import { EditorState } from "@codemirror/state";

import { importGraph } from "./test-graph.ts";
import { highlightHtml } from "./highlight.ts";
import {
  isKnownLanguage,
  languageNames,
  loadLanguage,
  loadedLanguage,
  registerLanguage,
} from "./languages.ts";

describe("the language registry", () => {
  test("knows the languages arc ships, under their names and aliases", async () => {
    const builtin = languageNames()
      .filter((name) => !name.startsWith("acme-"))
      .toSorted();
    expect(builtin).toEqual([
      "css",
      "html",
      "javascript",
      "json",
      "jsx",
      "markdown",
      "python",
      "shell",
      "sql",
      "toml",
      "tsx",
      "typescript",
      "xml",
      "yaml",
    ]);
    for (const name of builtin) {
      const support = await loadLanguage(name);
      expect(support).toBeInstanceOf(LanguageSupport);
    }
    expect(loadedLanguage("TS")).toBe(loadedLanguage("typescript"));
    expect(loadedLanguage("yml")).toBe(loadedLanguage("yaml"));
    expect(loadedLanguage("bash")).toBe(loadedLanguage("shell"));
    expect(isKnownLanguage("md")).toBe(true);
    expect(isKnownLanguage("cobol")).toBe(false);
    expect(await loadLanguage("cobol")).toBeUndefined();
  });

  test("loads each language once", async () => {
    let loads = 0;
    registerLanguage("acme-once", () => {
      loads++;
      return Promise.resolve(
        new LanguageSupport(StreamLanguage.define({ token: (s) => (s.next(), null) })),
      );
    });
    const [a, b] = await Promise.all([loadLanguage("acme-once"), loadLanguage("acme-once")]);
    expect(a).toBe(b as LanguageSupport);
    await loadLanguage("acme-once");
    expect(loads).toBe(1);
  });

  test("a failed import is asked again on the next call", async () => {
    let attempts = 0;
    registerLanguage("acme-flaky", () => {
      attempts++;
      if (attempts === 1) return Promise.reject(new Error("offline"));
      return Promise.resolve(
        new LanguageSupport(StreamLanguage.define({ token: (s) => (s.next(), null) })),
      );
    });
    expect(await loadLanguage("acme-flaky")).toBeUndefined();
    expect(await loadLanguage("acme-flaky")).toBeInstanceOf(LanguageSupport);
    expect(attempts).toBe(2);
  });

  test("an app's own language, a legacy mode, highlights like the rest", async () => {
    registerLanguage(
      "acme-ini",
      () =>
        Promise.resolve(
          new LanguageSupport(
            StreamLanguage.define({
              token: (stream) => {
                if (stream.sol() && stream.match(/^\[[^\]]*\]/)) return "keyword";
                if (stream.match(/^;.*/)) return "comment";
                stream.next();
                return null;
              },
            }),
          ),
        ),
      ["ini"],
    );
    const support = await loadLanguage("ini");
    expect(highlightHtml("[section]\n; note", support)).toBe(
      '<span data-line><span class="tok-keyword">[section]</span></span>\n' +
        '<span data-line><span class="tok-comment">; note</span></span>',
    );
  });

  test("a fenced block in a loaded language is highlighted inside markdown", async () => {
    await loadLanguage("python");
    const markdown = await loadLanguage("markdown");
    const html = highlightHtml("# Title\n\n```python\nreturn 1\n```", markdown);
    expect(html).toContain('<span class="tok-heading">');
    expect(html).toContain('<span class="tok-keyword">return</span>');
  });

  test("toml folds section and array-of-tables headers to their last non-empty line", async () => {
    const toml = await loadLanguage("toml");
    expect(toml).toBeInstanceOf(LanguageSupport);
    const doc = [
      "[package] # root",
      'name = "barq"',
      'version = "0.2.0"',
      "",
      "[empty]",
      "",
      "[[bin]]",
      'name = "cli"',
      'path = "src/main.rs"',
      "",
    ].join("\n");
    const state = EditorState.create({ doc, extensions: [toml as LanguageSupport] });
    function foldOf(lineNumber: number) {
      const line = state.doc.line(lineNumber);
      return foldable(state, line.from, line.to);
    }

    expect(foldOf(1)).toEqual({ from: state.doc.line(1).to, to: state.doc.line(3).to });
    expect(foldOf(2)).toBeNull();
    expect(foldOf(5)).toBeNull();
    expect(foldOf(7)).toEqual({ from: state.doc.line(7).to, to: state.doc.line(9).to });
  });

  test("shell folds nested control-flow and brace blocks while ignoring single-line blocks", async () => {
    const shell = await loadLanguage("shell");
    expect(shell).toBeInstanceOf(LanguageSupport);
    const doc = [
      "deploy() {",
      '  if [ -d "dist" ]; then # check build',
      '    if [ -f "dist/ok" ]; then echo "ready"; fi',
      "    for item in a b; do",
      "      while true; do",
      "        break",
      "      done",
      "    done",
      "    until false; do",
      "      break",
      "    done",
      '    case "$1" in',
      '      start) echo "if done" ;;',
      "    esac",
      "  fi",
      "}",
    ].join("\n");
    const state = EditorState.create({ doc, extensions: [shell as LanguageSupport] });
    function foldOf(lineNumber: number) {
      const line = state.doc.line(lineNumber);
      return foldable(state, line.from, line.to);
    }

    // deploy() { ... }
    expect(foldOf(1)).toEqual({ from: state.doc.line(1).to, to: state.doc.line(16).to });
    // outer if ... fi (skips single-line inner if ... fi on line 3)
    expect(foldOf(2)).toEqual({ from: state.doc.line(2).to, to: state.doc.line(15).to });
    // single-line if ... fi does not fold
    expect(foldOf(3)).toBeNull();
    // nested for ... done (skips inner while ... done)
    expect(foldOf(4)).toEqual({ from: state.doc.line(4).to, to: state.doc.line(8).to });
    // inner while ... done
    expect(foldOf(5)).toEqual({ from: state.doc.line(5).to, to: state.doc.line(7).to });
    // until ... done
    expect(foldOf(9)).toEqual({ from: state.doc.line(9).to, to: state.doc.line(11).to });
    // case ... esac (ignores quoted "if done")
    expect(foldOf(12)).toEqual({ from: state.doc.line(12).to, to: state.doc.line(14).to });
    // plain statement line
    expect(foldOf(6)).toBeNull();
  });
});

describe("what an app pays for", () => {
  const src = dirname(fileURLToPath(import.meta.url));
  const arcEntry = Bun.resolveSync("@barqjs/arc", src);

  test("arc's main entry reaches no CodeMirror at all", () => {
    const graph = importGraph(arcEntry).packages;
    const codemirror = [...graph.keys()].filter(
      (name) => name.startsWith("@codemirror/") || name.startsWith("@lezer/"),
    );
    expect(codemirror).toEqual([]);
  });

  test("the worker entry and the light highlighter reach no CodeMirror", () => {
    for (const file of ["worker.ts", "light-highlight.ts"]) {
      const graph = importGraph(join(src, file)).packages;
      expect([...graph.keys()].filter((name) => name.startsWith("@codemirror/"))).toEqual([]);
    }
  });

  test("the code entry imports every language only on demand", () => {
    const graph = importGraph(join(src, "index.ts")).packages;
    const languages = [...graph.entries()].filter(([name]) => name.startsWith("@codemirror/lang-"));
    expect(languages.length).toBe(9);
    for (const [, kinds] of languages) expect([...kinds]).toEqual(["dynamic-import"]);
  });
});
