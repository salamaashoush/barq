import type * as monaco from "monaco-editor";

import { ARC_MONACO_THEME, syncArcMonacoTheme } from "./theme.ts";

/** Stateful stack returned between lines by a TextMate grammar (compatible with `vscode-textmate`). */
export interface TextMateState {
  clone(): TextMateState;
  equals(other: TextMateState): boolean;
}

/** Single TextMate token span emitted by `TextMateGrammar.tokenizeLine`. */
export interface TextMateToken {
  readonly startIndex: number;
  readonly endIndex: number;
  readonly scopes: readonly string[];
}

/** Result of `TextMateGrammar.tokenizeLine`. */
export interface TextMateLineTokens {
  readonly tokens: readonly TextMateToken[];
  readonly ruleStack: TextMateState | null;
}

/** Result of `TextMateGrammar.tokenizeLine2` (binary Monaco-compatible token array). */
export interface TextMateEncodedLineTokens {
  readonly tokens: Uint32Array;
  readonly ruleStack: TextMateState | null;
}

/** TextMate grammar interface compatible with `vscode-textmate` and `shiki/core`. */
export interface TextMateGrammar {
  tokenizeLine(line: string, prevState: TextMateState | null): TextMateLineTokens;
  tokenizeLine2?(line: string, prevState: TextMateState | null): TextMateEncodedLineTokens;
}

/** Token style fields inside a TextMate / Shiki theme rule. */
export interface ShikiTokenSettings {
  readonly foreground?: string;
  readonly background?: string;
  readonly fontStyle?: string;
}

/** One TextMate / Shiki `tokenColors` or `settings` rule. */
export interface ShikiTokenColorRule {
  readonly name?: string;
  readonly scope?: string | readonly string[];
  readonly settings: ShikiTokenSettings;
}

/** Structural shape of a Shiki theme object (`ThemeRegistrationResolved`). */
export interface ShikiThemeRegistration {
  readonly name?: string;
  readonly type?: "dark" | "light";
  readonly bg?: string;
  readonly fg?: string;
  readonly colors?: Readonly<Record<string, string>>;
  readonly settings?: readonly ShikiTokenColorRule[];
  readonly tokenColors?: readonly ShikiTokenColorRule[];
}

/** Return shape of `HighlighterCore.setTheme()`. */
export interface ShikiSetThemeResult {
  readonly colorMap: readonly string[];
  readonly theme: ShikiThemeRegistration;
}

/** Explanation entry attached to a `ShikiThemedToken` when `includeExplanation` is enabled. */
export interface ShikiScopeExplanation {
  readonly scopes: readonly ShikiScopeNameEntry[];
}

/** Single scope name inside a `ShikiScopeExplanation`. */
export interface ShikiScopeNameEntry {
  readonly scopeName: string;
}

/** Token returned by `HighlighterCore.codeToTokensBase()`. */
export interface ShikiThemedToken {
  readonly content: string;
  readonly offset: number;
  readonly color?: string;
  readonly fontStyle?: number;
  readonly explanation?: readonly ShikiScopeExplanation[];
}

/** Options passed to `HighlighterCore.codeToTokensBase()`. */
export interface ShikiTokenizeOptions {
  readonly lang: string;
  readonly theme: string;
  readonly includeExplanation?: boolean;
}

/**
 * Dependency-free structural interface compatible with `shiki/core`'s
 * `HighlighterCore` / `HighlighterGeneric` as well as lightweight JS-regex
 * highlighters created by `createJavaScriptRegexHighlighter()`.
 */
export interface ShikiHighlighterLike {
  getLoadedLanguages(): string[];
  getLoadedThemes?(): string[];
  getLanguage?(name: string): TextMateGrammar;
  getTheme?(name: string): ShikiThemeRegistration;
  setTheme?(name: string): ShikiSetThemeResult;
  codeToTokensBase?(
    code: string,
    options: ShikiTokenizeOptions,
  ): readonly (readonly ShikiThemedToken[])[];
  dispose?(): void;
}

/** Options forwarded to `@shikijs/engine-javascript`'s `createJavaScriptRegexEngine`. */
export interface JavaScriptRegexEngineOptions {
  readonly forgiving?: boolean;
  readonly target?: "ES2018" | "ES2024" | "ES2025" | "auto";
}

/** Arguments passed to `shiki/core`'s `createHighlighterCore`. */
export interface ShikiHighlighterCoreInit {
  readonly engine: unknown;
  readonly langs?: readonly unknown[];
  readonly themes?: readonly unknown[];
}

/** Single regex rule inside a dependency-free `SimpleRegexGrammar`. */
export interface SimpleRegexRule {
  /** Pattern matched against the remaining slice of a line. */
  readonly pattern: RegExp;
  /** TextMate scope assigned to matched text (e.g. `"keyword.control"`). */
  readonly scope: string;
}

/** Lightweight JS-regex grammar accepted by `createJavaScriptRegexHighlighter()` without Shiki installed. */
export interface SimpleRegexGrammar {
  readonly id: string;
  readonly rules: readonly SimpleRegexRule[];
}

/** Options for `createJavaScriptRegexHighlighter()` backed by `shiki/core` + `@shikijs/engine-javascript`. */
export interface ShikiEngineHighlighterOptions {
  /** Pass `createHighlighterCore` from `"shiki/core"`. */
  readonly createHighlighterCore: (init: ShikiHighlighterCoreInit) => Promise<ShikiHighlighterLike>;
  /** Pass `createJavaScriptRegexEngine` from `"@shikijs/engine-javascript"`. */
  readonly createJavaScriptRegexEngine: (options?: JavaScriptRegexEngineOptions) => unknown;
  /** Grammar modules/registrations passed to `createHighlighterCore({ langs })`. */
  readonly langs?: readonly unknown[];
  /** Theme modules/registrations passed to `createHighlighterCore({ themes })`. */
  readonly themes?: readonly unknown[];
  /** Options passed to `createJavaScriptRegexEngine`. */
  readonly engineOptions?: JavaScriptRegexEngineOptions;
}

/** Options for `createJavaScriptRegexHighlighter()` using pure built-in JS-regex grammars. */
export interface StandaloneRegexHighlighterOptions {
  readonly grammars: readonly SimpleRegexGrammar[];
  readonly themes?: readonly ShikiThemeRegistration[];
}

/** Union of supported options for `createJavaScriptRegexHighlighter()`. */
export type CreateJavaScriptRegexHighlighterOptions =
  | ShikiEngineHighlighterOptions
  | StandaloneRegexHighlighterOptions;

/** Options for `registerTextMateHighlighters()`. */
export interface RegisterTextMateOptions {
  /**
   * Keep Monaco synced with Arc's live CSS design tokens (`ARC_MONACO_THEME`).
   * TextMate scopes are mapped onto Arc's token palette so highlighting adapts
   * seamlessly to light/dark toggles.
   * @default true
   */
  readonly syncArcTheme?: boolean;
  /**
   * Optional Shiki theme name loaded in `highlighter` to define and apply
   * instead of `ARC_MONACO_THEME`.
   */
  readonly theme?: string;
  /**
   * Use binary `tokenizeLine2` + `monaco.languages.setColorMap` when the
   * grammar supports it and a Shiki theme (not `ARC_MONACO_THEME`) is active.
   * @default false
   */
  readonly encoded?: boolean;
}

/** Handle returned by `registerTextMateHighlighters()`. */
export interface TextMateRegistration {
  /** Language IDs registered with Monaco. */
  readonly languages: readonly string[];
  /** Switch active highlighting theme (`ARC_MONACO_THEME` or a loaded Shiki theme name). */
  setTheme(theme: string): void;
  /** Disposes all Monaco token providers and theme observers. */
  dispose(): void;
}

interface ScopeMapping {
  readonly prefix: string;
  readonly token: string;
}

const SCOPE_MAPPINGS: readonly ScopeMapping[] = [
  { prefix: "comment.block.documentation", token: "comment.doc" },
  { prefix: "comment.line.documentation", token: "comment.doc" },
  { prefix: "comment.doc", token: "comment.doc" },
  { prefix: "comment", token: "comment" },
  { prefix: "constant.character.escape", token: "string.escape" },
  { prefix: "string.escape", token: "string.escape" },
  { prefix: "string.regexp", token: "string.regexp" },
  { prefix: "string", token: "string" },
  { prefix: "constant.numeric", token: "number" },
  { prefix: "constant.language", token: "constant.language" },
  { prefix: "constant", token: "constant" },
  { prefix: "keyword.operator", token: "keyword.operator" },
  { prefix: "keyword.control", token: "keyword.control" },
  { prefix: "keyword", token: "keyword" },
  { prefix: "storage", token: "storage" },
  { prefix: "entity.name.function", token: "function" },
  { prefix: "support.function", token: "function" },
  { prefix: "entity.name.type.class", token: "class" },
  { prefix: "entity.name.class", token: "class" },
  { prefix: "support.class.component", token: "tag" },
  { prefix: "support.class", token: "class" },
  { prefix: "entity.name.type.interface", token: "interface" },
  { prefix: "entity.name.type.enum", token: "enum" },
  { prefix: "entity.name.type.struct", token: "struct" },
  { prefix: "entity.name.type.namespace", token: "namespace" },
  { prefix: "entity.name.namespace", token: "namespace" },
  { prefix: "entity.name.type.module", token: "module" },
  { prefix: "entity.name.type.parameter", token: "typeParameter" },
  { prefix: "entity.name.type", token: "type" },
  { prefix: "entity.other.inherited-class", token: "type" },
  { prefix: "support.type.property-name", token: "property" },
  { prefix: "support.type", token: "type" },
  { prefix: "entity.name.tag", token: "tag" },
  { prefix: "entity.other.attribute-name", token: "attribute.name" },
  { prefix: "variable.parameter", token: "parameter" },
  { prefix: "variable.other.property", token: "property" },
  { prefix: "variable.other.object.property", token: "property" },
  { prefix: "variable.other.constant", token: "variable.readonly" },
  { prefix: "variable.language", token: "variable.defaultLibrary" },
  { prefix: "variable", token: "variable" },
  { prefix: "meta.object-literal.key", token: "property" },
  { prefix: "meta.decorator", token: "decorator" },
  { prefix: "punctuation.definition.tag", token: "delimiter" },
  { prefix: "punctuation.section", token: "delimiter.bracket" },
  { prefix: "meta.brace", token: "delimiter.bracket" },
  { prefix: "punctuation", token: "punctuation" },
  { prefix: "markup.heading", token: "markup.heading" },
  { prefix: "markup.bold", token: "strong" },
  { prefix: "markup.italic", token: "emphasis" },
  { prefix: "markup.inserted", token: "markup.inserted" },
  { prefix: "markup.deleted", token: "markup.deleted" },
  { prefix: "markup.changed", token: "markup.changed" },
  { prefix: "invalid", token: "invalid" },
];

class TokenizerState implements monaco.languages.IState {
  readonly stack: TextMateState | null;

  constructor(stack: TextMateState | null) {
    this.stack = stack;
  }

  clone(): monaco.languages.IState {
    return new TokenizerState(this.stack ? this.stack.clone() : null);
  }

  equals(other: monaco.languages.IState): boolean {
    if (other === this) return true;
    if (!(other instanceof TokenizerState)) return false;
    if (this.stack === null && other.stack === null) return true;
    if (this.stack === null || other.stack === null) return false;
    return this.stack.equals(other.stack);
  }
}

const STATELESS_STATE: TextMateState = {
  clone() {
    return STATELESS_STATE;
  },
  equals(other: TextMateState) {
    return other === STATELESS_STATE;
  },
};

function matchesPrefix(scope: string, prefix: string): boolean {
  return scope === prefix || scope.startsWith(`${prefix}.`);
}

/**
 * Maps a TextMate scope stack (outermost-to-innermost) to the nearest Arc /
 * Monaco token name so TextMate grammars automatically inherit `ARC_MONACO_THEME`.
 */
export function textMateScopeToMonacoToken(scopes: readonly string[]): string {
  for (let i = scopes.length - 1; i >= 0; i--) {
    const scope = scopes[i]!;
    for (const mapping of SCOPE_MAPPINGS) {
      if (matchesPrefix(scope, mapping.prefix)) {
        return mapping.token;
      }
    }
  }
  return "";
}

function stripHash(hex: string | undefined): string | undefined {
  if (hex === undefined) return undefined;
  return hex.startsWith("#") ? hex.slice(1) : hex;
}

/**
 * Converts a Shiki `ThemeRegistration` into Monaco `IStandaloneThemeData`
 * suitable for `monaco.editor.defineTheme()`.
 */
export function shikiThemeToMonacoThemeData(
  theme: ShikiThemeRegistration,
): monaco.editor.IStandaloneThemeData {
  const rawRules = theme.settings ?? theme.tokenColors ?? [];
  const rules: monaco.editor.ITokenThemeRule[] = [];

  for (const entry of rawRules) {
    const scopes =
      entry.scope === undefined
        ? [""]
        : typeof entry.scope === "string"
          ? entry.scope
              .split(",")
              .map((part) => part.trim())
              .filter((part) => part.length > 0)
          : entry.scope;
    const foreground = stripHash(entry.settings.foreground);
    const background = stripHash(entry.settings.background);
    const fontStyle = entry.settings.fontStyle;

    for (const scope of scopes) {
      const rule: monaco.editor.ITokenThemeRule = { token: scope };
      if (foreground !== undefined) rule.foreground = foreground;
      if (background !== undefined) rule.background = background;
      if (fontStyle !== undefined) rule.fontStyle = fontStyle;
      rules.push(rule);
    }
  }

  const colors: Record<string, string> = { ...theme.colors };
  if (theme.bg !== undefined && colors["editor.background"] === undefined) {
    colors["editor.background"] = theme.bg;
  }
  if (theme.fg !== undefined && colors["editor.foreground"] === undefined) {
    colors["editor.foreground"] = theme.fg;
  }

  return {
    base: theme.type === "light" ? "vs" : "vs-dark",
    inherit: true,
    rules,
    colors,
  };
}

function compileSticky(pattern: RegExp): RegExp {
  const flags = pattern.flags.replace(/[gy]/g, "");
  return new RegExp(pattern.source, `${flags}y`);
}

function createSimpleGrammar(grammar: SimpleRegexGrammar): TextMateGrammar {
  const compiled = grammar.rules.map((rule) => ({
    regex: compileSticky(rule.pattern),
    scope: rule.scope,
  }));

  return {
    tokenizeLine(line: string): TextMateLineTokens {
      const tokens: TextMateToken[] = [];
      let index = 0;

      while (index < line.length) {
        let matched = false;
        for (const rule of compiled) {
          rule.regex.lastIndex = index;
          const match = rule.regex.exec(line);
          if (match !== null && match[0].length > 0) {
            const endIndex = index + match[0].length;
            tokens.push({
              startIndex: index,
              endIndex,
              scopes: [`source.${grammar.id}`, rule.scope],
            });
            index = endIndex;
            matched = true;
            break;
          }
        }
        if (!matched) {
          const start = index;
          index += 1;
          while (index < line.length) {
            let nextHit = false;
            for (const rule of compiled) {
              rule.regex.lastIndex = index;
              const probe = rule.regex.exec(line);
              if (probe !== null && probe[0].length > 0) {
                nextHit = true;
                break;
              }
            }
            if (nextHit) break;
            index += 1;
          }
          tokens.push({
            startIndex: start,
            endIndex: index,
            scopes: [`source.${grammar.id}`],
          });
        }
      }

      return { tokens, ruleStack: STATELESS_STATE };
    },
  };
}

function isShikiEngineOptions(
  options: CreateJavaScriptRegexHighlighterOptions,
): options is ShikiEngineHighlighterOptions {
  return "createHighlighterCore" in options;
}

/**
 * Creates a pure-JavaScript-regex TextMate highlighter with zero Oniguruma WASM
 * overhead. Pass `createHighlighterCore` (`shiki/core`) +
 * `createJavaScriptRegexEngine` (`@shikijs/engine-javascript`) for full VS Code
 * TextMate grammars, or pass lightweight `grammars` for zero-dependency regex
 * highlighting.
 */
export async function createJavaScriptRegexHighlighter(
  options: CreateJavaScriptRegexHighlighterOptions,
): Promise<ShikiHighlighterLike> {
  if (isShikiEngineOptions(options)) {
    const engine = options.createJavaScriptRegexEngine({
      forgiving: true,
      ...options.engineOptions,
    });
    return options.createHighlighterCore({
      engine,
      langs: options.langs,
      themes: options.themes,
    });
  }

  const grammars = new Map<string, TextMateGrammar>();
  for (const def of options.grammars) {
    grammars.set(def.id, createSimpleGrammar(def));
  }

  const themes = new Map<string, ShikiThemeRegistration>();
  for (const theme of options.themes ?? []) {
    if (theme.name !== undefined) {
      themes.set(theme.name, theme);
    }
  }

  return {
    getLoadedLanguages() {
      return [...grammars.keys()];
    },
    getLoadedThemes() {
      return [...themes.keys()];
    },
    getLanguage(name: string) {
      const grammar = grammars.get(name);
      if (grammar === undefined) {
        throw new Error(`Language "${name}" is not loaded in this highlighter`);
      }
      return grammar;
    },
    getTheme(name: string) {
      const theme = themes.get(name);
      if (theme === undefined) {
        throw new Error(`Theme "${name}" is not loaded in this highlighter`);
      }
      return theme;
    },
    dispose() {
      grammars.clear();
      themes.clear();
    },
  };
}

function ensureMonacoLanguage(monacoApi: typeof monaco, languageId: string): void {
  if (
    typeof monacoApi.languages.getLanguages !== "function" ||
    typeof monacoApi.languages.register !== "function"
  ) {
    return;
  }
  const exists = monacoApi.languages.getLanguages().some((lang) => lang.id === languageId);
  if (!exists) {
    monacoApi.languages.register({ id: languageId });
  }
}

function extractRuleStack(state: monaco.languages.IState): TextMateState | null {
  return state instanceof TokenizerState ? state.stack : null;
}

/**
 * Registers TextMate / Shiki tokenizers with Monaco for `languages` and keeps
 * syntax colors synchronized with `ARC_MONACO_THEME` (or an explicit Shiki theme).
 */
export function registerTextMateHighlighters(
  monacoApi: typeof monaco,
  highlighter: ShikiHighlighterLike,
  languages?: readonly string[],
  options?: RegisterTextMateOptions,
): TextMateRegistration {
  const targetLanguages = languages ?? highlighter.getLoadedLanguages();
  const disposables: monaco.IDisposable[] = [];
  const registered: string[] = [];
  let releaseArcTheme: (() => void) | undefined;
  let activeTheme = options?.theme ?? ARC_MONACO_THEME;
  let disposed = false;

  const useArcInitial =
    (options?.theme === undefined || options.theme === ARC_MONACO_THEME) &&
    options?.syncArcTheme !== false;

  function applyTheme(themeName: string): void {
    if (disposed) return;
    releaseArcTheme?.();
    releaseArcTheme = undefined;
    activeTheme = themeName;

    if (themeName === ARC_MONACO_THEME) {
      releaseArcTheme = syncArcMonacoTheme(monacoApi);
      return;
    }

    if (highlighter.setTheme !== undefined) {
      const applied = highlighter.setTheme(themeName);
      monacoApi.editor.defineTheme(themeName, shikiThemeToMonacoThemeData(applied.theme));
      if (options?.encoded === true && typeof monacoApi.languages.setColorMap === "function") {
        monacoApi.languages.setColorMap([...applied.colorMap]);
      }
      monacoApi.editor.setTheme(themeName);
      return;
    }

    if (highlighter.getTheme !== undefined) {
      const themeObj = highlighter.getTheme(themeName);
      monacoApi.editor.defineTheme(themeName, shikiThemeToMonacoThemeData(themeObj));
    }
    monacoApi.editor.setTheme(themeName);
  }

  for (const languageId of targetLanguages) {
    ensureMonacoLanguage(monacoApi, languageId);

    if (highlighter.getLanguage !== undefined) {
      const grammar = highlighter.getLanguage(languageId);
      if (options?.encoded === true && !useArcInitial && grammar.tokenizeLine2 !== undefined) {
        const tokenizeEncodedFn = grammar.tokenizeLine2.bind(grammar);
        const provider: monaco.languages.EncodedTokensProvider = {
          getInitialState() {
            return new TokenizerState(null);
          },
          tokenizeEncoded(line, state) {
            const res = tokenizeEncodedFn(line, extractRuleStack(state));
            return {
              tokens: res.tokens,
              endState: new TokenizerState(res.ruleStack),
            };
          },
        };
        disposables.push(monacoApi.languages.setTokensProvider(languageId, provider));
        registered.push(languageId);
        continue;
      }

      const provider: monaco.languages.TokensProvider = {
        getInitialState() {
          return new TokenizerState(null);
        },
        tokenize(line, state) {
          const res = grammar.tokenizeLine(line, extractRuleStack(state));
          return {
            tokens: res.tokens.map((tok) => ({
              startIndex: tok.startIndex,
              scopes:
                activeTheme === ARC_MONACO_THEME
                  ? textMateScopeToMonacoToken(tok.scopes)
                  : (tok.scopes[tok.scopes.length - 1] ?? ""),
            })),
            endState: new TokenizerState(res.ruleStack),
          };
        },
      };
      disposables.push(monacoApi.languages.setTokensProvider(languageId, provider));
      registered.push(languageId);
      continue;
    }

    if (highlighter.codeToTokensBase !== undefined) {
      const tokenizeBase = highlighter.codeToTokensBase.bind(highlighter);
      const provider: monaco.languages.TokensProvider = {
        getInitialState() {
          return new TokenizerState(null);
        },
        tokenize(line) {
          const themeForShiki =
            activeTheme === ARC_MONACO_THEME
              ? (highlighter.getLoadedThemes?.()[0] ?? ARC_MONACO_THEME)
              : activeTheme;
          const lines = tokenizeBase(line, {
            lang: languageId,
            theme: themeForShiki,
            includeExplanation: true,
          });
          const firstLine = lines[0] ?? [];
          return {
            tokens: firstLine.map((tok) => {
              const scopeNames =
                tok.explanation?.flatMap((exp) => exp.scopes.map((s) => s.scopeName)) ?? [];
              return {
                startIndex: tok.offset,
                scopes:
                  activeTheme === ARC_MONACO_THEME
                    ? textMateScopeToMonacoToken(scopeNames)
                    : (scopeNames[scopeNames.length - 1] ?? ""),
              };
            }),
            endState: new TokenizerState(null),
          };
        },
      };
      disposables.push(monacoApi.languages.setTokensProvider(languageId, provider));
      registered.push(languageId);
    }
  }

  if (options?.theme !== undefined) {
    applyTheme(options.theme);
  } else if (options?.syncArcTheme !== false) {
    applyTheme(ARC_MONACO_THEME);
  }

  return {
    languages: registered,
    setTheme: applyTheme,
    dispose() {
      if (disposed) return;
      disposed = true;
      releaseArcTheme?.();
      releaseArcTheme = undefined;
      for (const disposable of disposables) disposable.dispose();
      disposables.length = 0;
    },
  };
}
