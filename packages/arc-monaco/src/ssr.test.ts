import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { flush } from "@barqjs/core";
import { Glob } from "bun";
import type * as monaco from "monaco-editor";

import type { ServerMessage, Transport } from "@barqjs/arc-code/language";
import { monacoLanguageClient } from "./lsp-client.ts";
import { serverProcess } from "./ssr-harness.ts";
import { hydrates } from "./test-arc.ts";
import {
  ARC_MONACO_THEME,
  MONACO_THEMES,
  applyMonacoTheme,
  cssColorToHex,
  getMonacoThemeData,
  registerMonacoTheme,
  syncMonacoTheme,
} from "./theme.ts";

interface TransformResult {
  diagnostics?: CompilerDiag[];
}

interface NativeCompiler {
  transform(code: string, options?: Record<string, unknown>): TransformResult;
}

interface CompilerDiag {
  code: string;
  level: string;
  message: string;
}

const native = createRequire(import.meta.url)("@barqjs/compiler") as NativeCompiler;

describe("@barqjs/arc-monaco SSR and hydration", () => {
  test("MonacoEditor and MonacoDiff render cleanly on the server without window/DOM", async () => {
    const { code, html, errors } = await serverProcess(`
      import { renderToString } from "@barqjs/server";
      import { MonacoDiff, MonacoEditor } from "<arc>";
      export async function page() {
        return renderToString(() => (
          <main>
            <MonacoEditor
              id="ed"
              value="const x = 1;"
              language="typescript"
              theme="tokyo-night"
              description="TypeScript editor"
              readOnly
              invalid
              minHeight={240}
            />
            <MonacoDiff
              original="a"
              modified="b"
              language="typescript"
              theme="catppuccin-mocha"
              flush
              minHeight="18rem"
            />
          </main>
        ));
      }
    `);
    expect(errors).toBe("");
    expect(code).toBe(0);
    expect(html).toContain('data-slot="monaco-editor"');
    expect(html).toContain('data-slot="monaco-editor-host"');
    expect(html).toContain("aria-describedby=");
    expect(html).toContain("TypeScript editor");
    expect(html).toContain("data-readonly");
    expect(html).toContain("data-invalid");
    expect(html).toContain("--code-min-height: 240px");
    expect(html).toContain('data-slot="monaco-diff"');
    expect(html).toContain('data-slot="monaco-diff-host"');
    expect(html).toContain("--code-min-height: 18rem");
  });

  test("MonacoEditor and MonacoDiff hydrate without mismatches", async () => {
    const result = await hydrates(`
      import { MonacoDiff, MonacoEditor } from "<arc>";
      export function Page() {
        return (
          <div>
            <MonacoEditor value="hello" language="plaintext" description="Code box" />
            <MonacoDiff original="old" modified="new" language="plaintext" />
          </div>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="monaco-editor"]')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="monaco-diff"]')).not.toBeNull();
    result.unmount();
  });

  test("every module compiles cleanly under strictCss", () => {
    const root = import.meta.dir;
    const files = [...new Glob("**/*.{ts,tsx}").scanSync({ cwd: root })].filter(
      (path) =>
        !path.includes(".test.") &&
        !path.startsWith("test-") &&
        !path.endsWith("-harness.ts") &&
        !["compile-setup.ts", "register-dom.ts", "test-setup.ts"].includes(path),
    );
    const errors: string[] = [];
    for (const file of files) {
      const full = join(root, file);
      const res = native.transform(readFileSync(full, "utf8"), {
        filename: full,
        strictCss: true,
      });
      for (const diag of res.diagnostics ?? []) {
        if (diag.level === "error") errors.push(`${file}: ${diag.code} ${diag.message}`);
      }
    }
    expect(errors).toEqual([]);
  });
});

describe("theme color helpers and presets", () => {
  test("expands 4-char and 5-char shorthand hex strings cleanly", () => {
    expect(cssColorToHex("#f0a", "#000000")).toBe("#ff00aa");
    expect(cssColorToHex("#f0a8", "#000000")).toBe("#ff00aa88");
    expect(cssColorToHex("rgba(10, 20, 30, 0.5)", "#000000")).toBe("#0a141e80");
  });

  test("every built-in preset compiles with cohesive bracket highlights and subtle inlay hints", () => {
    const ids = new Set(MONACO_THEMES.map((t) => t.id));
    expect(ids.size).toBe(MONACO_THEMES.length);
    expect(MONACO_THEMES[0]?.id).toBe("arc");
    expect(MONACO_THEMES[0]?.appearance).toBe("auto");

    for (const meta of MONACO_THEMES) {
      expect(meta.preview.bg).toMatch(/^#[0-9a-f]{6}$/i);
      expect(meta.preview.accent).toMatch(/^#[0-9a-f]{6}$/i);
      if (meta.id === "arc") continue;
      const data = getMonacoThemeData(meta.id);
      expect(data.base).toBe(meta.appearance === "dark" ? "vs-dark" : "vs");
      expect(data.colors["editorBracketHighlight.foreground1"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(data.colors["editorBracketHighlight.foreground6"]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(data.colors["editorBracketPairGuide.activeBackground1"]).toMatch(/^#[0-9a-f]{8}$/i);
      // Inlay hint background uses a subtle translucent fill, not an opaque dark block.
      expect(data.colors["editorInlayHint.background"]).toMatch(/^#[0-9a-f]{6}(?:14|16)$/i);
    }
  });

  test("applyMonacoTheme, syncMonacoTheme, and registerMonacoTheme define and switch themes", () => {
    const defined = new Map<string, monaco.editor.IStandaloneThemeData>();
    const applied: string[] = [];
    const mockMonaco = {
      editor: {
        defineTheme(id: string, data: monaco.editor.IStandaloneThemeData) {
          defined.set(id, data);
        },
        setTheme(id: string) {
          applied.push(id);
        },
      },
    } as unknown as typeof monaco;

    expect(applyMonacoTheme(mockMonaco)).toBe(ARC_MONACO_THEME);
    expect(defined.has(ARC_MONACO_THEME)).toBe(true);
    expect(
      defined.get(ARC_MONACO_THEME)?.colors["editorBracketHighlight.foreground1"],
    ).toBeDefined();

    expect(applyMonacoTheme(mockMonaco, "tokyo-night")).toBe("tokyo-night");
    expect(defined.get("tokyo-night")?.colors["editor.background"]).toBe("#1a1b26");

    registerMonacoTheme(mockMonaco, "ferri-custom", {
      base: "vs-dark",
      bg: "#111318",
      surface: "#181b22",
      fg: "#e8ecf2",
      muted: "#959db0",
      faint: "#60687a",
      border: "#262b36",
      accent: "#38bdf8",
      danger: "#f87171",
      warning: "#fbbf24",
      info: "#60a5fa",
      success: "#4ade80",
      keyword: "#c084fc",
      string: "#34d399",
      number: "#fb923c",
      function: "#38bdf8",
      property: "#93c5fd",
      type: "#f472b6",
      tag: "#c084fc",
    });
    const stopCustom = syncMonacoTheme(mockMonaco, "ferri-custom");
    stopCustom();

    const stopArc = syncMonacoTheme(mockMonaco, "arc");
    stopArc();

    expect(applied).toEqual([ARC_MONACO_THEME, "tokyo-night", "ferri-custom", ARC_MONACO_THEME]);
  });
});

interface MockRpc {
  id?: number;
  method?: string;
  params?: unknown;
}

describe("monacoLanguageClient lifecycle", () => {
  test("initializes, tracks diagnostics/progress/messages, and rejects pending requests on dispose", async () => {
    const sent: MockRpc[] = [];
    const handlers = new Set<(raw: string) => void>();
    function emit(msg: unknown): void {
      const raw = JSON.stringify(msg);
      for (const fn of handlers) fn(raw);
    }

    const transport: Transport = {
      send(raw) {
        const parsed = JSON.parse(raw) as MockRpc;
        sent.push(parsed);
        if (parsed.method === "initialize" && parsed.id !== undefined) {
          queueMicrotask(() =>
            emit({
              jsonrpc: "2.0",
              id: parsed.id,
              result: { capabilities: { hoverProvider: true } },
            }),
          );
        }
      },
      subscribe(fn) {
        handlers.add(fn);
      },
      unsubscribe(fn) {
        handlers.delete(fn);
      },
    };

    const noopDisposable = { dispose() {} };
    const noopEmitter = class {
      event = () => noopDisposable;
      fire() {}
      dispose() {}
    };
    const mockMonaco = {
      Emitter: noopEmitter,
      Uri: {
        parse: (value: string) => ({ toString: () => value }),
      },
      Range: class {
        constructor(
          public startLineNumber: number,
          public startColumn: number,
          public endLineNumber: number,
          public endColumn: number,
        ) {}
      },
      MarkerSeverity: { Hint: 1, Info: 2, Warning: 4, Error: 8 },
      editor: {
        getModel: () => null,
        setModelMarkers: () => {},
        registerCommand: () => noopDisposable,
        registerEditorOpener: () => noopDisposable,
      },
      languages: {
        CompletionItemKind: {
          Method: 0,
          Function: 1,
          Constructor: 2,
          Field: 3,
          Variable: 4,
          Class: 5,
          Struct: 6,
          Interface: 7,
          Module: 8,
          Property: 9,
          Event: 10,
          Operator: 11,
          Unit: 12,
          Value: 13,
          Constant: 14,
          Enum: 15,
          EnumMember: 16,
          Keyword: 17,
          Text: 18,
          Color: 19,
          File: 20,
          Reference: 21,
          Folder: 23,
          TypeParameter: 24,
          Snippet: 27,
        },
        SymbolKind: {
          File: 0,
          Module: 1,
          Namespace: 2,
          Package: 3,
          Class: 4,
          Method: 5,
          Property: 6,
          Field: 7,
          Constructor: 8,
          Enum: 9,
          Interface: 10,
          Function: 11,
          Variable: 12,
          Constant: 13,
          String: 14,
          Number: 15,
          Boolean: 16,
          Array: 17,
          Object: 18,
          Key: 19,
          Null: 20,
          EnumMember: 21,
          Struct: 22,
          Event: 23,
          Operator: 24,
          TypeParameter: 25,
        },
        DocumentHighlightKind: { Text: 0, Read: 1, Write: 2 },
        InlayHintKind: { Type: 1, Parameter: 2 },
        registerHoverProvider: () => noopDisposable,
        registerCompletionItemProvider: () => noopDisposable,
        registerSignatureHelpProvider: () => noopDisposable,
        registerDefinitionProvider: () => noopDisposable,
        registerDeclarationProvider: () => noopDisposable,
        registerTypeDefinitionProvider: () => noopDisposable,
        registerImplementationProvider: () => noopDisposable,
        registerReferenceProvider: () => noopDisposable,
        registerDocumentHighlightProvider: () => noopDisposable,
        registerRenameProvider: () => noopDisposable,
        registerCodeActionProvider: () => noopDisposable,
        registerInlayHintsProvider: () => noopDisposable,
        registerCodeLensProvider: () => noopDisposable,
        registerFoldingRangeProvider: () => noopDisposable,
        registerDocumentSymbolProvider: () => noopDisposable,
        registerDocumentFormattingEditProvider: () => noopDisposable,
        registerDocumentRangeFormattingEditProvider: () => noopDisposable,
        registerOnTypeFormattingEditProvider: () => noopDisposable,
        registerLinkProvider: () => noopDisposable,
        registerLinkedEditingRangeProvider: () => noopDisposable,
        registerDocumentSemanticTokensProvider: () => noopDisposable,
      },
    } as unknown as typeof monaco;

    const messages: ServerMessage[] = [];
    const client = monacoLanguageClient({
      monaco: mockMonaco,
      transport,
      rootUri: "file:///workspace/",
      languageId: "toy",
      onMessage: (m) => messages.push(m),
    });

    // Wait for initialize -> initialized handshake.
    await new Promise((resolve) => setTimeout(resolve, 15));
    flush();
    expect(client.status()).toBe("ready");
    expect(sent.some((m) => m.method === "initialized")).toBe(true);

    emit({
      jsonrpc: "2.0",
      method: "textDocument/publishDiagnostics",
      params: {
        uri: "file:///workspace/main.toy",
        diagnostics: [
          {
            range: { start: { line: 0, character: 0 }, end: { line: 0, character: 3 } },
            severity: 1,
            message: "type mismatch",
          },
        ],
      },
    });
    flush();
    expect(client.diagnostics()).toHaveLength(1);
    expect(client.diagnostics()[0]?.diagnostics[0]?.message).toBe("type mismatch");

    emit({
      jsonrpc: "2.0",
      method: "window/showMessage",
      params: { type: 2, message: "indexed 4 files" },
    });
    expect(messages).toEqual([{ type: "warning", message: "indexed 4 files" }]);

    emit({
      jsonrpc: "2.0",
      method: "$/progress",
      params: { token: "idx", value: { kind: "begin", title: "Indexing", percentage: 50 } },
    });
    flush();
    expect(client.progress()).toHaveLength(1);
    emit({
      jsonrpc: "2.0",
      method: "$/progress",
      params: { token: "idx", value: { kind: "end" } },
    });
    flush();
    expect(client.progress()).toEqual([]);

    const pendingReq = client.request("workspace/custom", {});
    client.dispose();
    flush();
    expect(client.status()).toBe("closed");
    await expect(pendingReq).rejects.toThrow("disposed");
  });
});
