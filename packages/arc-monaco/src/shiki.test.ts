import { describe, expect, test } from "bun:test";
import * as monaco from "monaco-editor";

import {
  type ShikiHighlighterLike,
  type TextMateGrammar,
  type TextMateState,
  createJavaScriptRegexHighlighter,
  registerTextMateHighlighters,
  shikiThemeToMonacoThemeData,
  textMateScopeToMonacoToken,
} from "./shiki.ts";
import { ARC_MONACO_THEME } from "./theme.ts";

interface MockThemeCall {
  readonly id: string;
  readonly data: monaco.editor.IStandaloneThemeData;
}

interface SpyMonaco {
  readonly api: typeof monaco;
  readonly definedThemes: MockThemeCall[];
  readonly appliedThemes: string[];
  colorMap: string[] | null | undefined;
}

function createSpyMonaco(): SpyMonaco {
  const spy: SpyMonaco = {
    definedThemes: [],
    appliedThemes: [],
    colorMap: undefined,
    api: null as unknown as typeof monaco,
  };

  const editorProxy = new Proxy(monaco.editor, {
    get(target, prop, receiver) {
      if (prop === "defineTheme") {
        return function defineThemeSpy(id: string, data: monaco.editor.IStandaloneThemeData) {
          spy.definedThemes.push({ id, data });
          return target.defineTheme(id, data);
        };
      }
      if (prop === "setTheme") {
        return function setThemeSpy(id: string) {
          spy.appliedThemes.push(id);
          return target.setTheme(id);
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  const languagesProxy = new Proxy(monaco.languages, {
    get(target, prop, receiver) {
      if (prop === "setColorMap") {
        return function setColorMapSpy(map: string[] | null) {
          spy.colorMap = map;
          return target.setColorMap(map);
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  const api = new Proxy(monaco, {
    get(target, prop, receiver) {
      if (prop === "editor") return editorProxy;
      if (prop === "languages") return languagesProxy;
      return Reflect.get(target, prop, receiver);
    },
  });

  return {
    get api() {
      return api;
    },
    get definedThemes() {
      return spy.definedThemes;
    },
    get appliedThemes() {
      return spy.appliedThemes;
    },
    get colorMap() {
      return spy.colorMap;
    },
    set colorMap(v) {
      spy.colorMap = v;
    },
  };
}

describe("textMateScopeToMonacoToken", () => {
  test("maps innermost TextMate scopes onto Arc Monaco token names", () => {
    expect(textMateScopeToMonacoToken(["source.ts", "comment.line.double-slash.ts"])).toBe(
      "comment",
    );
    expect(textMateScopeToMonacoToken(["source.ts", "comment.block.documentation.ts"])).toBe(
      "comment.doc",
    );
    expect(
      textMateScopeToMonacoToken([
        "source.ts",
        "string.quoted.double.ts",
        "constant.character.escape.ts",
      ]),
    ).toBe("string.escape");
    expect(textMateScopeToMonacoToken(["source.ts", "constant.numeric.decimal.ts"])).toBe("number");
    expect(textMateScopeToMonacoToken(["source.ts", "keyword.control.flow.ts"])).toBe(
      "keyword.control",
    );
    expect(
      textMateScopeToMonacoToken(["source.ts", "meta.function.ts", "entity.name.function.ts"]),
    ).toBe("function");
    expect(textMateScopeToMonacoToken(["source.ts", "entity.name.type.interface.ts"])).toBe(
      "interface",
    );
    expect(textMateScopeToMonacoToken(["source.tsx", "entity.name.tag.tsx"])).toBe("tag");
    expect(textMateScopeToMonacoToken(["source.tsx", "entity.other.attribute-name.tsx"])).toBe(
      "attribute.name",
    );
    expect(textMateScopeToMonacoToken(["source.ts", "variable.parameter.ts"])).toBe("parameter");
    expect(textMateScopeToMonacoToken(["source.ts"])).toBe("");
  });
});

describe("shikiThemeToMonacoThemeData", () => {
  test("converts a Shiki theme registration into Monaco IStandaloneThemeData", () => {
    const data = shikiThemeToMonacoThemeData({
      name: "demo-dark",
      type: "dark",
      bg: "#111218",
      fg: "#e0e4f0",
      colors: { "editorCursor.foreground": "#89b4fa" },
      tokenColors: [
        {
          scope: ["keyword.control", "storage.type"],
          settings: { foreground: "#cba6f7", fontStyle: "bold" },
        },
        {
          scope: "comment, comment.line",
          settings: { foreground: "#6c7086", fontStyle: "italic" },
        },
      ],
    });

    expect(data.base).toBe("vs-dark");
    expect(data.inherit).toBe(true);
    expect(data.colors["editor.background"]).toBe("#111218");
    expect(data.colors["editor.foreground"]).toBe("#e0e4f0");
    expect(data.colors["editorCursor.foreground"]).toBe("#89b4fa");
    expect(data.rules).toEqual([
      { token: "keyword.control", foreground: "cba6f7", fontStyle: "bold" },
      { token: "storage.type", foreground: "cba6f7", fontStyle: "bold" },
      { token: "comment", foreground: "6c7086", fontStyle: "italic" },
      { token: "comment.line", foreground: "6c7086", fontStyle: "italic" },
    ]);
  });
});

describe("createJavaScriptRegexHighlighter & registerTextMateHighlighters", () => {
  test("creates a standalone JS-regex highlighter, tokenizes in Monaco, and syncs ARC_MONACO_THEME", async () => {
    const spy = createSpyMonaco();
    const highlighter = await createJavaScriptRegexHighlighter({
      grammars: [
        {
          id: "shiki-toy",
          rules: [
            { pattern: /\/\/.*$/, scope: "comment.line" },
            { pattern: /"(?:[^"\\]|\\.)*"/, scope: "string.quoted.double" },
            { pattern: /\b(?:fn|let|return)\b/, scope: "keyword.control" },
            { pattern: /\b\d+(?:\.\d+)?\b/, scope: "constant.numeric" },
            { pattern: /\b[A-Z][A-Za-z0-9_]*\b/, scope: "entity.name.type" },
          ],
        },
      ],
      themes: [
        {
          name: "custom-light",
          type: "light",
          bg: "#ffffff",
          fg: "#1a1a1a",
          settings: [{ scope: "keyword.control", settings: { foreground: "#7c3aed" } }],
        },
      ],
    });

    const reg = registerTextMateHighlighters(spy.api, highlighter, ["shiki-toy"]);
    expect(reg.languages).toEqual(["shiki-toy"]);
    expect(spy.appliedThemes).toContain(ARC_MONACO_THEME);

    const line = 'fn run(x: Int) "hi" 42 // note';
    const [tokenized = []] = monaco.editor.tokenize(line, "shiki-toy");
    const nonEmpty = tokenized
      .map((tok, at) => {
        const end = tokenized[at + 1]?.offset ?? line.length;
        return `${tok.type.replace(".shiki-toy", "")}:${line.slice(tok.offset, end).trim()}`;
      })
      .filter((entry) => !entry.endsWith(":"));

    expect(nonEmpty).toContain("keyword.control:fn");
    expect(nonEmpty).toContain("type:Int");
    expect(nonEmpty).toContain('string:"hi"');
    expect(nonEmpty).toContain("number:42");
    expect(nonEmpty).toContain("comment:// note");

    // Live theme switch to a Shiki theme and back to ARC_MONACO_THEME.
    reg.setTheme("custom-light");
    expect(spy.appliedThemes[spy.appliedThemes.length - 1]).toBe("custom-light");
    expect(spy.definedThemes.some((t) => t.id === "custom-light")).toBe(true);

    reg.setTheme(ARC_MONACO_THEME);
    expect(spy.appliedThemes[spy.appliedThemes.length - 1]).toBe(ARC_MONACO_THEME);

    reg.dispose();
    highlighter.dispose?.();
  });

  test("adapts shiki/core createHighlighterCore + @shikijs/engine-javascript createJavaScriptRegexEngine", async () => {
    const engineToken = { kind: "js-regex-engine" };
    let capturedEngineOpts: unknown;
    let capturedCoreInit: unknown;

    const stubHighlighter: ShikiHighlighterLike = {
      getLoadedLanguages: () => ["ts-shiki-stub"],
      codeToTokensBase(code) {
        return [
          [
            {
              content: code,
              offset: 0,
              explanation: [
                { scopes: [{ scopeName: "source.ts" }, { scopeName: "keyword.control" }] },
              ],
            },
          ],
        ];
      },
    };

    const highlighter = await createJavaScriptRegexHighlighter({
      createJavaScriptRegexEngine(opts) {
        capturedEngineOpts = opts;
        return engineToken;
      },
      async createHighlighterCore(init) {
        capturedCoreInit = init;
        return stubHighlighter;
      },
      langs: ["typescript"],
      themes: ["github-dark"],
      engineOptions: { target: "ES2024" },
    });

    expect(capturedEngineOpts).toEqual({ forgiving: true, target: "ES2024" });
    expect(capturedCoreInit).toEqual({
      engine: engineToken,
      langs: ["typescript"],
      themes: ["github-dark"],
    });

    const spy = createSpyMonaco();
    const reg = registerTextMateHighlighters(spy.api, highlighter);
    expect(reg.languages).toEqual(["ts-shiki-stub"]);

    const [tokens = []] = monaco.editor.tokenize("return", "ts-shiki-stub");
    expect(tokens[0]?.type).toContain("keyword.control");

    reg.dispose();
  });

  test("supports encoded tokenizeLine2 + setColorMap when an explicit Shiki theme is active", () => {
    const spy = createSpyMonaco();
    const state: TextMateState = {
      clone() {
        return state;
      },
      equals(other) {
        return other === state;
      },
    };
    const grammar: TextMateGrammar = {
      tokenizeLine() {
        return { tokens: [], ruleStack: state };
      },
      tokenizeLine2() {
        return { tokens: new Uint32Array([0, 0]), ruleStack: state };
      },
    };
    const highlighter: ShikiHighlighterLike = {
      getLoadedLanguages: () => ["encoded-lang"],
      getLanguage: () => grammar,
      setTheme(name) {
        return {
          colorMap: ["", "#e0e0e0", "#101010", "#ff7b72"],
          theme: { name, type: "dark", bg: "#101010", fg: "#e0e0e0" },
        };
      },
    };

    const reg = registerTextMateHighlighters(spy.api, highlighter, ["encoded-lang"], {
      theme: "encoded-dark",
      encoded: true,
    });

    expect(spy.appliedThemes).toContain("encoded-dark");
    expect(spy.colorMap).toEqual(["", "#e0e0e0", "#101010", "#ff7b72"]);
    reg.dispose();
  });
});
