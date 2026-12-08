import type * as monaco from "monaco-editor";

/** Minimal filesystem change event compatible with `@barqjs/arc-workbench`'s `VirtualFsChange`. */
export interface TypeScriptFsChange {
  kind: string;
  path: string;
  to?: string;
}

/** Minimal filesystem interface compatible with `@barqjs/arc-workbench`'s `VirtualFs`. */
export interface TypeScriptFs {
  files(): readonly string[];
  read(path: string): string | undefined;
  exists(path: string): boolean;
  onChange(listener: (change: TypeScriptFsChange) => void): () => void;
}

/** Options for `createTypeScriptService()`. */
export interface TypeScriptServiceOptions {
  /** Monaco instance (`import * as monaco from "monaco-editor"`). */
  monaco: typeof monaco;
  /** Virtual filesystem backing the workspace. */
  fs: TypeScriptFs;
  /** Workspace root URI (e.g. `"file:///workspace/"`). */
  rootUri: string;
  /**
   * Optional worker factory installed on `globalThis.MonacoEnvironment.getWorker`
   * for TypeScript, JavaScript, JSON, CSS, HTML, and fallback editor workers.
   */
  workerFor?: (label: string) => Worker;
  /**
   * Extra ambient `.d.ts` source string or path-to-content map injected as
   * virtual declaration files (e.g. test globals or framework virtual modules).
   */
  ambientDeclarations?: string | Readonly<Record<string, string>>;
  /**
   * Initial map of workspace-relative declaration paths (e.g.
   * `"node_modules/@pkg/index.d.ts"`) to `.d.ts` file contents.
   */
  initialDeclarations?: Readonly<Record<string, string>>;
  /**
   * Restrict TypeScript/JavaScript diagnostics to currently visible editor models.
   * @default false (enables project-wide diagnostics across closed files too)
   */
  onlyVisible?: boolean;
  /**
   * Debounce interval in milliseconds for filesystem-triggered syncs.
   * @default 150
   */
  debounceMs?: number;
}

/** Live handle returned by `createTypeScriptService()`. */
export interface TypeScriptService {
  /**
   * Dynamically registers or updates build-time host types or unpacked npm
   * `.d.ts` declarations and immediately syncs them into Monaco TypeScript.
   */
  addDeclarations(decls: Readonly<Record<string, string>>): void;
  /** Immediately reconciles `tsconfig.json`, declarations, and workspace files. */
  sync(): void;
  /** Disposes all tracked extra libs, timers, and listeners. */
  dispose(): void;
}

interface MonacoEnvironmentLike {
  getWorker?: (workerId: string, label: string) => Worker;
}

interface MonacoGlobal {
  MonacoEnvironment?: MonacoEnvironmentLike;
}

interface TrackedExtraLib {
  content: string;
  tsDisposable: monaco.IDisposable;
  jsDisposable: monaco.IDisposable;
}

interface RawTsConfig {
  compilerOptions?: Record<string, unknown>;
}

type CompilerOptionEntry = monaco.typescript.CompilerOptions[string];

const SCRIPT_RE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/i;
const AMBIENT_DEFAULT_PATH = "node_modules/@arc/ambient.d.ts";

const SPECIAL_COMPILER_KEYS = new Set([
  "target",
  "module",
  "moduleResolution",
  "jsx",
  "lib",
  "baseUrl",
  "paths",
]);

function ensureTrailingSlash(uri: string): string {
  return uri.endsWith("/") ? uri : `${uri}/`;
}

function stripLeadingSlashes(path: string): string {
  let start = 0;
  while (start < path.length && path[start] === "/") start += 1;
  return path.slice(start);
}

function isScriptOrPackageJson(path: string): boolean {
  return SCRIPT_RE.test(path) || path === "package.json" || path.endsWith("/package.json");
}

function isWhitespace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

/**
 * Strips `//` line comments, `/* ... *\/` block comments, and trailing commas
 * from JSONC text while leaving string literals (such as `"@/*"` or URLs) intact.
 */
export function stripJsonComments(source: string): string {
  let withoutComments = "";
  let inString = false;
  let i = 0;

  while (i < source.length) {
    const ch = source[i]!;
    const next = source[i + 1];

    if (inString) {
      withoutComments += ch;
      if (ch === "\\" && next !== undefined) {
        withoutComments += next;
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      withoutComments += ch;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") {
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") withoutComments += "\n";
        i += 1;
      }
      if (i < source.length) i += 2;
      continue;
    }

    withoutComments += ch;
    i += 1;
  }

  // Second pass: drop trailing commas before `}` or `]` outside strings.
  let cleaned = "";
  inString = false;
  i = 0;
  while (i < withoutComments.length) {
    const ch = withoutComments[i]!;
    const next = withoutComments[i + 1];

    if (inString) {
      cleaned += ch;
      if (ch === "\\" && next !== undefined) {
        cleaned += next;
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      cleaned += ch;
      i += 1;
      continue;
    }

    if (ch === ",") {
      let look = i + 1;
      while (look < withoutComments.length && isWhitespace(withoutComments[look])) {
        look += 1;
      }
      if (withoutComments[look] === "}" || withoutComments[look] === "]") {
        i += 1;
        continue;
      }
    }

    cleaned += ch;
    i += 1;
  }

  return cleaned;
}

/** Parses a JSONC string (comments + trailing commas allowed). */
export function parseJsonc(source: string): unknown {
  return JSON.parse(stripJsonComments(source));
}

function resolveBaseUrl(rawBaseUrl: unknown, rootUri: string): string {
  if (typeof rawBaseUrl !== "string") return rootUri;
  const trimmed = rawBaseUrl.trim();
  if (trimmed === "" || trimmed === "." || trimmed === "./") return rootUri;
  if (trimmed.includes("://")) return trimmed;
  let rel = trimmed;
  if (rel.startsWith("./")) rel = rel.slice(2);
  rel = stripLeadingSlashes(rel);
  return `${rootUri}${rel}`;
}

function parsePaths(rawPaths: unknown): Record<string, string[]> | undefined {
  if (typeof rawPaths !== "object" || rawPaths === null || Array.isArray(rawPaths)) {
    return undefined;
  }
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(rawPaths)) {
    if (Array.isArray(value)) {
      result[key] = value.map((item) => String(item));
    }
  }
  return result;
}

function normalizeLibName(entry: unknown): string {
  const lower = String(entry).trim().toLowerCase();
  if (lower.startsWith("lib.") && lower.endsWith(".d.ts")) return lower;
  return `lib.${lower}.d.ts`;
}

/**
 * Parses a JSONC `tsconfig.json` string into Monaco `CompilerOptions` anchored
 * at `rootUri`, mapping `target`, `module`, `moduleResolution`, `jsx`, `lib`,
 * `baseUrl`, `paths`, `strict`, and pass-through compiler flags.
 */
export function parseTsConfigCompilerOptions(
  tsconfig: string | undefined,
  monacoApi: typeof monaco,
  rootUri: string,
): monaco.typescript.CompilerOptions {
  const ts = monacoApi.typescript;
  const normalizedRoot = ensureTrailingSlash(rootUri);
  const defaults: monaco.typescript.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
    strict: true,
    skipLibCheck: true,
    allowImportingTsExtensions: true,
    allowSyntheticDefaultImports: true,
    esModuleInterop: true,
    resolveJsonModule: true,
    isolatedModules: true,
    noEmit: true,
    baseUrl: normalizedRoot,
  };
  // TypeScript's `bundler` moduleResolution (numeric enum value 100, beyond Monaco's 2-member d.ts enum).
  const defaultsRecord: Record<string, CompilerOptionEntry> = defaults;
  defaultsRecord.moduleResolution = 100;

  if (tsconfig === undefined || tsconfig.trim() === "") return defaults;

  let given: Record<string, unknown>;
  try {
    const parsed = parseJsonc(tsconfig) as RawTsConfig | null;
    if (typeof parsed !== "object" || parsed === null || parsed.compilerOptions === undefined) {
      return defaults;
    }
    given = parsed.compilerOptions;
  } catch {
    return defaults;
  }

  const out: monaco.typescript.CompilerOptions = { ...defaults };
  const outRecord: Record<string, CompilerOptionEntry> = out;
  for (const [key, value] of Object.entries(given)) {
    if (SPECIAL_COMPILER_KEYS.has(key)) continue;
    outRecord[key] = value as CompilerOptionEntry;
  }

  const targetMap: Readonly<Record<string, number>> = {
    es3: ts.ScriptTarget.ES3,
    es5: ts.ScriptTarget.ES5,
    es6: ts.ScriptTarget.ES2015,
    es2015: ts.ScriptTarget.ES2015,
    es2016: ts.ScriptTarget.ES2016,
    es2017: ts.ScriptTarget.ES2017,
    es2018: ts.ScriptTarget.ES2018,
    es2019: ts.ScriptTarget.ES2019,
    es2020: ts.ScriptTarget.ES2020,
    es2021: 8,
    es2022: 9,
    es2023: 10,
    es2024: 11,
    esnext: ts.ScriptTarget.ESNext,
    latest: ts.ScriptTarget.Latest,
    json: ts.ScriptTarget.JSON,
  };
  if (typeof given.target === "string") {
    const mapped = targetMap[given.target.toLowerCase()];
    if (mapped !== undefined) outRecord.target = mapped;
  }

  const moduleMap: Readonly<Record<string, number>> = {
    none: ts.ModuleKind.None,
    commonjs: ts.ModuleKind.CommonJS,
    amd: ts.ModuleKind.AMD,
    umd: ts.ModuleKind.UMD,
    system: ts.ModuleKind.System,
    es6: ts.ModuleKind.ES2015,
    es2015: ts.ModuleKind.ES2015,
    es2020: 6,
    es2022: 7,
    esnext: ts.ModuleKind.ESNext,
    node16: 100,
    nodenext: 199,
    preserve: 200,
  };
  if (typeof given.module === "string") {
    const mapped = moduleMap[given.module.toLowerCase()];
    if (mapped !== undefined) outRecord.module = mapped;
  }

  const resMap: Readonly<Record<string, number>> = {
    classic: ts.ModuleResolutionKind.Classic,
    node: ts.ModuleResolutionKind.NodeJs,
    node10: ts.ModuleResolutionKind.NodeJs,
    node16: 3,
    nodenext: 99,
    bundler: 100,
  };
  if (typeof given.moduleResolution === "string") {
    const mapped = resMap[given.moduleResolution.toLowerCase()];
    if (mapped !== undefined) outRecord.moduleResolution = mapped;
  }

  const jsxMap: Readonly<Record<string, monaco.typescript.JsxEmit>> = {
    none: ts.JsxEmit.None,
    preserve: ts.JsxEmit.Preserve,
    react: ts.JsxEmit.React,
    "react-native": ts.JsxEmit.ReactNative,
    "react-jsx": ts.JsxEmit.ReactJSX,
    "react-jsxdev": ts.JsxEmit.ReactJSXDev,
  };
  if (typeof given.jsx === "string") {
    const mapped = jsxMap[given.jsx.toLowerCase()];
    if (mapped !== undefined) out.jsx = mapped;
  }

  if (Array.isArray(given.lib)) {
    out.lib = given.lib.map(normalizeLibName);
  }

  out.baseUrl = resolveBaseUrl(given.baseUrl, normalizedRoot);

  const parsedPaths = parsePaths(given.paths);
  if (parsedPaths !== undefined) {
    out.paths = parsedPaths;
  }

  return out;
}

/**
 * Creates a VFS-backed TypeScript, JavaScript, and JSON intelligence service
 * for Monaco using incremental per-file `addExtraLib` tracking.
 */
export function createTypeScriptService(options: TypeScriptServiceOptions): TypeScriptService {
  const m = options.monaco;
  const fs = options.fs;
  const ts = m.typescript;
  const normalizedRoot = ensureTrailingSlash(options.rootUri);
  const debounceMs = options.debounceMs ?? 150;
  const onlyVisible = options.onlyVisible ?? false;

  if (options.workerFor !== undefined && typeof globalThis !== "undefined") {
    const g = globalThis as typeof globalThis & MonacoGlobal;
    const factory = options.workerFor;
    g.MonacoEnvironment = {
      ...g.MonacoEnvironment,
      getWorker(_workerId: string, label: string): Worker {
        return factory(label);
      },
    };
  }

  const declarations = new Map<string, string>();
  if (options.initialDeclarations !== undefined) {
    for (const [path, content] of Object.entries(options.initialDeclarations)) {
      declarations.set(stripLeadingSlashes(path), content);
    }
  }

  const tracked = new Map<string, TrackedExtraLib>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let lastOptionsKey = "";

  function toFileUri(path: string): string {
    if (path.includes("://")) return path;
    return `${normalizedRoot}${stripLeadingSlashes(path)}`;
  }

  function isOpen(path: string): boolean {
    return m.editor.getModel(m.Uri.parse(toFileUri(path))) !== null;
  }

  function syncCompilerOptions(): void {
    const tsconfig = fs.read("tsconfig.json");
    const compilerOpts = parseTsConfigCompilerOptions(tsconfig, m, normalizedRoot);
    const key = JSON.stringify(compilerOpts);
    if (key === lastOptionsKey) return;
    lastOptionsKey = key;
    ts.typescriptDefaults.setCompilerOptions(compilerOpts);
    ts.javascriptDefaults.setCompilerOptions({
      ...compilerOpts,
      allowJs: true,
      checkJs: compilerOpts.checkJs ?? false,
    });
  }

  function buildDesiredLibs(): Map<string, string> {
    const desired = new Map<string, string>();

    if (typeof options.ambientDeclarations === "string") {
      if (options.ambientDeclarations.length > 0) {
        desired.set(toFileUri(AMBIENT_DEFAULT_PATH), options.ambientDeclarations);
      }
    } else if (options.ambientDeclarations !== undefined) {
      for (const [path, content] of Object.entries(options.ambientDeclarations)) {
        desired.set(toFileUri(path), content);
      }
    }

    for (const [path, content] of declarations) {
      if (!fs.exists(path)) {
        desired.set(toFileUri(path), content);
      }
    }

    // Mirror non-open workspace code files and package.json files so cross-file
    // imports and package resolution work before tabs are opened.
    for (const path of fs.files()) {
      if (!isScriptOrPackageJson(path) || isOpen(path)) continue;
      const content = fs.read(path);
      if (content !== undefined) {
        desired.set(toFileUri(path), content);
      }
    }

    return desired;
  }

  function syncExtraLibs(): void {
    const desired = buildDesiredLibs();

    // Dispose removed or newly opened files first.
    for (const [filePath, entry] of tracked) {
      if (!desired.has(filePath)) {
        entry.tsDisposable.dispose();
        entry.jsDisposable.dispose();
        tracked.delete(filePath);
      }
    }

    // Incrementally add new files or replace only the ones whose content changed.
    for (const [filePath, content] of desired) {
      const existing = tracked.get(filePath);
      if (existing !== undefined && existing.content === content) continue;
      if (existing !== undefined) {
        existing.tsDisposable.dispose();
        existing.jsDisposable.dispose();
      }
      const tsDisposable = ts.typescriptDefaults.addExtraLib(content, filePath);
      const jsDisposable = ts.javascriptDefaults.addExtraLib(content, filePath);
      tracked.set(filePath, { content, tsDisposable, jsDisposable });
    }
  }

  function sync(): void {
    if (stopped) return;
    syncCompilerOptions();
    syncExtraLibs();
  }

  function schedule(): void {
    if (stopped) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      sync();
    }, debounceMs);
  }

  // Allow comments and trailing commas in JSON/JSONC files (e.g. tsconfig.json).
  m.json?.jsonDefaults?.setDiagnosticsOptions({
    validate: true,
    allowComments: true,
    trailingCommas: "ignore",
    schemas: [],
  });

  ts.typescriptDefaults.setEagerModelSync(true);
  ts.javascriptDefaults.setEagerModelSync(true);
  ts.typescriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
    onlyVisible,
  });
  ts.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: false,
    noSyntaxValidation: false,
    onlyVisible,
  });

  sync();

  const stopFs = fs.onChange(schedule);
  const onOpen = m.editor.onDidCreateModel(schedule);
  const onClose = m.editor.onWillDisposeModel(schedule);

  return {
    addDeclarations(decls) {
      if (stopped) return;
      for (const [path, content] of Object.entries(decls)) {
        declarations.set(stripLeadingSlashes(path), content);
      }
      sync();
    },
    sync,
    dispose() {
      if (stopped) return;
      stopped = true;
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      stopFs();
      onOpen.dispose();
      onClose.dispose();
      for (const entry of tracked.values()) {
        entry.tsDisposable.dispose();
        entry.jsDisposable.dispose();
      }
      tracked.clear();
      declarations.clear();
    },
  };
}
