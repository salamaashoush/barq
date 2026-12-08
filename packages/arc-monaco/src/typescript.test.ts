import { describe, expect, test } from "bun:test";
import * as monaco from "monaco-editor";

import {
  type TypeScriptFs,
  type TypeScriptFsChange,
  createTypeScriptService,
  parseJsonc,
  parseTsConfigCompilerOptions,
  stripJsonComments,
} from "./typescript.ts";

interface MockFsControl {
  readonly fs: TypeScriptFs;
  write(path: string, content: string): void;
  remove(path: string): void;
}

function createMockFs(initial: Readonly<Record<string, string>>): MockFsControl {
  const map = new Map<string, string>(Object.entries(initial));
  const listeners = new Set<(change: TypeScriptFsChange) => void>();

  function notify(change: TypeScriptFsChange): void {
    for (const listener of listeners) listener(change);
  }

  return {
    fs: {
      files() {
        return [...map.keys()];
      },
      read(path) {
        return map.get(path);
      },
      exists(path) {
        return map.has(path);
      },
      onChange(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    write(path, content) {
      const existed = map.has(path);
      map.set(path, content);
      notify({ kind: existed ? "write" : "create", path });
    },
    remove(path) {
      map.delete(path);
      notify({ kind: "remove", path });
    },
  };
}

interface ExtraLibRecord {
  readonly content: string;
  readonly filePath: string;
  disposed: boolean;
}

interface MockLanguageServiceDefaults {
  compilerOptions: monaco.typescript.CompilerOptions | undefined;
  diagnosticsOptions: monaco.typescript.DiagnosticsOptions | undefined;
  eagerModelSync: boolean;
  setExtraLibsCalls: number;
  readonly added: ExtraLibRecord[];
  readonly active: Map<string, ExtraLibRecord>;
  readonly api: monaco.typescript.LanguageServiceDefaults;
}

function createMockTsDefaults(): MockLanguageServiceDefaults {
  const active = new Map<string, ExtraLibRecord>();
  const added: ExtraLibRecord[] = [];

  const tracker: MockLanguageServiceDefaults = {
    compilerOptions: undefined,
    diagnosticsOptions: undefined,
    eagerModelSync: false,
    setExtraLibsCalls: 0,
    added,
    active,
    api: {
      addExtraLib(content: string, filePath = "") {
        const rec: ExtraLibRecord = { content, filePath, disposed: false };
        added.push(rec);
        active.set(filePath, rec);
        return {
          dispose() {
            rec.disposed = true;
            if (active.get(filePath) === rec) {
              active.delete(filePath);
            }
          },
        };
      },
      setExtraLibs() {
        tracker.setExtraLibsCalls += 1;
      },
      setCompilerOptions(opts: monaco.typescript.CompilerOptions) {
        tracker.compilerOptions = opts;
      },
      getCompilerOptions() {
        return tracker.compilerOptions ?? {};
      },
      setDiagnosticsOptions(opts: monaco.typescript.DiagnosticsOptions) {
        tracker.diagnosticsOptions = opts;
      },
      getDiagnosticsOptions() {
        return tracker.diagnosticsOptions ?? {};
      },
      setEagerModelSync(value: boolean) {
        tracker.eagerModelSync = value;
      },
      getEagerModelSync() {
        return tracker.eagerModelSync;
      },
    } as unknown as monaco.typescript.LanguageServiceDefaults,
  };

  return tracker;
}

interface MockMonacoEnv {
  readonly api: typeof monaco;
  readonly tsDefaults: MockLanguageServiceDefaults;
  readonly jsDefaults: MockLanguageServiceDefaults;
  jsonDiagnostics: monaco.json.DiagnosticsOptions | undefined;
  openModel(uri: string): void;
  closeModel(uri: string): void;
}

function createMockMonaco(): MockMonacoEnv {
  const tsDefaults = createMockTsDefaults();
  const jsDefaults = createMockTsDefaults();
  const openModels = new Set<string>();
  const createListeners = new Set<() => void>();
  const disposeListeners = new Set<() => void>();

  const env: MockMonacoEnv = {
    tsDefaults,
    jsDefaults,
    jsonDiagnostics: undefined,
    openModel(uri) {
      openModels.add(monaco.Uri.parse(uri).toString());
      for (const listener of createListeners) listener();
    },
    closeModel(uri) {
      openModels.delete(monaco.Uri.parse(uri).toString());
      for (const listener of disposeListeners) listener();
    },
    api: {
      Uri: monaco.Uri,
      editor: {
        getModel(uri: monaco.Uri) {
          return openModels.has(uri.toString()) ? ({ uri } as monaco.editor.ITextModel) : null;
        },
        onDidCreateModel(listener: () => void) {
          createListeners.add(listener);
          return {
            dispose() {
              createListeners.delete(listener);
            },
          };
        },
        onWillDisposeModel(listener: () => void) {
          disposeListeners.add(listener);
          return {
            dispose() {
              disposeListeners.delete(listener);
            },
          };
        },
      },
      typescript: {
        ...monaco.typescript,
        typescriptDefaults: tsDefaults.api,
        javascriptDefaults: jsDefaults.api,
      },
      json: {
        jsonDefaults: {
          setDiagnosticsOptions(opts: monaco.json.DiagnosticsOptions) {
            env.jsonDiagnostics = opts;
          },
        },
      },
    } as unknown as typeof monaco,
  };

  return env;
}

interface MockMonacoEnvironment {
  getWorker?: (workerId: string, label: string) => Worker;
}

interface GlobalWithMonacoEnv {
  MonacoEnvironment?: MockMonacoEnvironment;
}

interface ParsedTestCompilerOptions {
  baseUrl: string;
  paths: Record<string, string[]>;
  lib: string[];
}

interface ParsedTestTsConfig {
  compilerOptions: ParsedTestCompilerOptions;
}

describe("JSONC and tsconfig parsing", () => {
  test("strips line comments, block comments, and trailing commas without corrupting strings", () => {
    const raw = `{
      // Line comment with // slashes
      "compilerOptions": {
        /* Block comment
           spanning multiple lines */
        "baseUrl": ".",
        "paths": {
          "@/*": ["./src/*"], // glob /* inside string must survive!
          "url": ["https://example.com/a/*b*/"],
        },
        "lib": ["ESNext", "DOM",],
      },
    }`;
    const cleaned = stripJsonComments(raw);
    const parsed = parseJsonc(raw) as ParsedTestTsConfig;
    expect(cleaned).not.toContain("Line comment");
    expect(cleaned).not.toContain("Block comment");
    expect(parsed.compilerOptions.paths["@/*"]).toEqual(["./src/*"]);
    expect(parsed.compilerOptions.paths.url).toEqual(["https://example.com/a/*b*/"]);
    expect(parsed.compilerOptions.lib).toEqual(["ESNext", "DOM"]);
  });

  test("maps tsconfig compilerOptions including target, module, moduleResolution, jsx, lib, baseUrl, paths, and strict", () => {
    const tsconfig = `{
      // Project tsconfig
      "compilerOptions": {
        "target": "ES2020",
        "module": "CommonJS",
        "moduleResolution": "node",
        "jsx": "preserve",
        "lib": ["ES2020", "DOM", "lib.dom.iterable.d.ts"],
        "baseUrl": "./src",
        "paths": {
          "@/*": ["./*"]
        },
        "strict": false,
        "noUncheckedIndexedAccess": true,
      }
    }`;
    const opts = parseTsConfigCompilerOptions(tsconfig, monaco, "file:///workspace");
    expect(opts.target).toBe(monaco.typescript.ScriptTarget.ES2020);
    expect(opts.module).toBe(monaco.typescript.ModuleKind.CommonJS);
    expect(opts.moduleResolution).toBe(monaco.typescript.ModuleResolutionKind.NodeJs);
    expect(opts.jsx).toBe(monaco.typescript.JsxEmit.Preserve);
    expect(opts.lib).toEqual(["lib.es2020.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"]);
    expect(opts.baseUrl).toBe("file:///workspace/src");
    expect(opts.paths).toEqual({ "@/*": ["./*"] });
    expect(opts.strict).toBe(false);
    expect(opts.noUncheckedIndexedAccess).toBe(true);
  });

  test("falls back to sensible defaults when tsconfig is missing or invalid", () => {
    const opts = parseTsConfigCompilerOptions("{ broken json", monaco, "file:///workspace/");
    expect(opts.target).toBe(monaco.typescript.ScriptTarget.ESNext);
    expect(opts.module).toBe(monaco.typescript.ModuleKind.ESNext);
    expect(Number(opts.moduleResolution)).toBe(100);
    expect(opts.jsx).toBe(monaco.typescript.JsxEmit.ReactJSX);
    expect(opts.strict).toBe(true);
    expect(opts.baseUrl).toBe("file:///workspace/");
  });
});

describe("createTypeScriptService", () => {
  test("configures JSONC defaults and project-wide diagnostics (onlyVisible: false by default)", () => {
    const mockMonaco = createMockMonaco();
    const mockFs = createMockFs({
      "src/index.ts": "export const x = 1;",
    });

    const service = createTypeScriptService({
      monaco: mockMonaco.api,
      fs: mockFs.fs,
      rootUri: "file:///workspace/",
    });

    expect(mockMonaco.jsonDiagnostics).toEqual({
      validate: true,
      allowComments: true,
      trailingCommas: "ignore",
      schemas: [],
    });
    expect(mockMonaco.tsDefaults.eagerModelSync).toBe(true);
    expect(mockMonaco.jsDefaults.eagerModelSync).toBe(true);
    expect(mockMonaco.tsDefaults.diagnosticsOptions?.onlyVisible).toBe(false);
    expect(mockMonaco.jsDefaults.diagnosticsOptions?.onlyVisible).toBe(false);

    service.dispose();

    const visibleOnly = createTypeScriptService({
      monaco: mockMonaco.api,
      fs: mockFs.fs,
      rootUri: "file:///workspace/",
      onlyVisible: true,
    });
    expect(mockMonaco.tsDefaults.diagnosticsOptions?.onlyVisible).toBe(true);
    visibleOnly.dispose();
  });

  test("tracks extra libs incrementally with addExtraLib + selective dispose (never calling setExtraLibs)", () => {
    const mockMonaco = createMockMonaco();
    const mockFs = createMockFs({
      "src/a.ts": "export const a = 1;",
      "src/b.ts": "export const b = 2;",
      "package.json": '{"name":"demo"}',
      "README.md": "# ignored",
    });

    const service = createTypeScriptService({
      monaco: mockMonaco.api,
      fs: mockFs.fs,
      rootUri: "file:///workspace/",
      ambientDeclarations: "declare const __APP__: string;",
      initialDeclarations: {
        "node_modules/pkg/index.d.ts": "export declare const v: number;",
      },
    });

    // Never uses setExtraLibs.
    expect(mockMonaco.tsDefaults.setExtraLibsCalls).toBe(0);
    expect(mockMonaco.jsDefaults.setExtraLibsCalls).toBe(0);

    const aRecord = mockMonaco.tsDefaults.active.get("file:///workspace/src/a.ts");
    const bRecord = mockMonaco.tsDefaults.active.get("file:///workspace/src/b.ts");
    const pkgRecord = mockMonaco.tsDefaults.active.get("file:///workspace/package.json");
    const ambientRecord = mockMonaco.tsDefaults.active.get(
      "file:///workspace/node_modules/@arc/ambient.d.ts",
    );
    expect(aRecord?.content).toBe("export const a = 1;");
    expect(bRecord?.content).toBe("export const b = 2;");
    expect(pkgRecord?.content).toBe('{"name":"demo"}');
    expect(ambientRecord?.content).toBe("declare const __APP__: string;");
    expect(mockMonaco.tsDefaults.active.has("file:///workspace/README.md")).toBe(false);

    const addedCountBeforeEdit = mockMonaco.tsDefaults.added.length;

    // Modify ONLY src/b.ts — src/a.ts must remain untouched!
    mockFs.write("src/b.ts", "export const b = 42;");
    service.sync();

    expect(aRecord?.disposed).toBe(false);
    expect(bRecord?.disposed).toBe(true);
    expect(mockMonaco.tsDefaults.added.length).toBe(addedCountBeforeEdit + 1);
    expect(mockMonaco.tsDefaults.active.get("file:///workspace/src/b.ts")?.content).toBe(
      "export const b = 42;",
    );

    // Open src/a.ts as a live Monaco model — extra-lib for src/a.ts is selectively disposed.
    mockMonaco.openModel("file:///workspace/src/a.ts");
    service.sync();
    expect(aRecord?.disposed).toBe(true);
    expect(mockMonaco.tsDefaults.active.has("file:///workspace/src/a.ts")).toBe(false);

    // Close src/a.ts — extra-lib is restored without touching src/b.ts.
    const bRecord2 = mockMonaco.tsDefaults.active.get("file:///workspace/src/b.ts");
    mockMonaco.closeModel("file:///workspace/src/a.ts");
    service.sync();
    expect(bRecord2?.disposed).toBe(false);
    expect(mockMonaco.tsDefaults.active.get("file:///workspace/src/a.ts")?.content).toBe(
      "export const a = 1;",
    );

    // Remove src/b.ts — selectively disposed.
    mockFs.remove("src/b.ts");
    service.sync();
    expect(bRecord2?.disposed).toBe(true);
    expect(mockMonaco.tsDefaults.active.has("file:///workspace/src/b.ts")).toBe(false);

    // Dispose cleans up every remaining tracked extra-lib.
    service.dispose();
    expect(mockMonaco.tsDefaults.active.size).toBe(0);
    expect(mockMonaco.jsDefaults.active.size).toBe(0);
    expect(mockMonaco.tsDefaults.setExtraLibsCalls).toBe(0);
  });

  test("addDeclarations dynamically adds host and npm .d.ts files immediately", () => {
    const mockMonaco = createMockMonaco();
    const mockFs = createMockFs({
      "src/main.ts": "export const ok = true;",
      "node_modules/override/index.d.ts": "export declare const fromFs: true;",
    });

    const service = createTypeScriptService({
      monaco: mockMonaco.api,
      fs: mockFs.fs,
      rootUri: "file:///workspace/",
    });

    service.addDeclarations({
      "node_modules/@barqjs/core/index.d.ts":
        "export declare function createSignal<T>(v: T): [() => T, (n: T) => void];",
      "node_modules/override/index.d.ts": "export declare const shadowed: false;",
    });

    // Newly added declaration is synced immediately.
    expect(
      mockMonaco.tsDefaults.active.get("file:///workspace/node_modules/@barqjs/core/index.d.ts")
        ?.content,
    ).toContain("createSignal");

    // Existing VFS file takes precedence over declaration fallback.
    expect(
      mockMonaco.tsDefaults.active.get("file:///workspace/node_modules/override/index.d.ts")
        ?.content,
    ).toBe("export declare const fromFs: true;");

    service.dispose();
  });

  test("installs optional workerFor onto MonacoEnvironment", () => {
    const g = globalThis as typeof globalThis & GlobalWithMonacoEnv;
    const prevEnv = g.MonacoEnvironment;
    const requestedLabels: string[] = [];
    const fakeWorker = {} as Worker;

    const mockMonaco = createMockMonaco();
    const mockFs = createMockFs({});

    try {
      const service = createTypeScriptService({
        monaco: mockMonaco.api,
        fs: mockFs.fs,
        rootUri: "file:///workspace/",
        workerFor(label) {
          requestedLabels.push(label);
          return fakeWorker;
        },
      });

      const worker = g.MonacoEnvironment?.getWorker?.("1", "typescript");
      expect(worker).toBe(fakeWorker);
      expect(requestedLabels).toEqual(["typescript"]);
      service.dispose();
    } finally {
      g.MonacoEnvironment = prevEnv;
    }
  });
});
