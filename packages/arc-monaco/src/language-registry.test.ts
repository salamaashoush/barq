import { describe, expect, test } from "bun:test";
import type { Transport } from "@barqjs/arc-code/language";
import { createEffect, createRoot, flush } from "@barqjs/core";
import * as monaco from "monaco-editor";
import type * as lsp from "vscode-languageserver-protocol";

import {
  type LanguageRegistryFs,
  type LanguageRegistryFsChange,
  createLanguageRegistry,
} from "./language-registry.ts";
import { monacoLanguageClient } from "./lsp-client.ts";

interface JsonRpcErrorPayload {
  code: number;
  message: string;
}

interface JsonRpcPacket {
  jsonrpc: "2.0";
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: JsonRpcErrorPayload;
}

interface MockServer {
  readonly transport: Transport;
  readonly received: JsonRpcPacket[];
  emit(packet: JsonRpcPacket): void;
  setRequestHandler(method: string, handler: (params: unknown) => unknown): void;
  setRequestError(method: string, message: string): void;
  closed: boolean;
}

function createMockServer(): MockServer {
  const listeners = new Set<(raw: string) => void>();
  const handlers = new Map<string, (params: unknown) => unknown>();
  const errors = new Map<string, string>();
  const received: JsonRpcPacket[] = [];

  const server: MockServer = {
    received,
    closed: false,
    emit(packet) {
      const raw = JSON.stringify(packet);
      for (const listener of listeners) listener(raw);
    },
    setRequestHandler(method, handler) {
      handlers.set(method, handler);
    },
    setRequestError(method, message) {
      errors.set(method, message);
    },
    transport: {
      send(raw) {
        const msg = JSON.parse(raw) as JsonRpcPacket;
        received.push(msg);
        if (msg.id !== undefined && msg.method !== undefined) {
          if (msg.method === "initialize") {
            queueMicrotask(() => {
              server.emit({
                jsonrpc: "2.0",
                id: msg.id,
                result: { capabilities: {} },
              });
            });
            return;
          }
          const errMessage = errors.get(msg.method);
          if (errMessage !== undefined) {
            queueMicrotask(() => {
              server.emit({
                jsonrpc: "2.0",
                id: msg.id,
                error: { code: -32601, message: errMessage },
              });
            });
            return;
          }
          const handler = handlers.get(msg.method);
          const result = handler ? handler(msg.params) : null;
          queueMicrotask(() => {
            server.emit({ jsonrpc: "2.0", id: msg.id, result });
          });
        }
      },
      subscribe(handler) {
        listeners.add(handler);
      },
      unsubscribe(handler) {
        listeners.delete(handler);
      },
      close() {
        server.closed = true;
        listeners.clear();
      },
    },
  };

  return server;
}

interface MockFsHandle {
  readonly fs: LanguageRegistryFs;
  write(path: string, content: string): void;
  remove(path: string): void;
}

function createMockFs(initial: Readonly<Record<string, string>>): MockFsHandle {
  const files = new Map<string, string>(Object.entries(initial));
  const listeners = new Set<(change: LanguageRegistryFsChange) => void>();

  function emit(change: LanguageRegistryFsChange): void {
    for (const listener of listeners) listener(change);
  }

  return {
    fs: {
      files() {
        return [...files.keys()];
      },
      read(path) {
        return files.get(path);
      },
      exists(path) {
        return files.has(path);
      },
      onChange(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    write(path, content) {
      const existed = files.has(path);
      files.set(path, content);
      emit({ kind: existed ? "write" : "create", path });
    },
    remove(path) {
      files.delete(path);
      emit({ kind: "remove", path });
    },
  };
}

interface RecordedNav {
  uri: string;
  range?: lsp.Range;
}

interface OpenerRecord {
  opener: monaco.editor.ICodeEditorOpener;
  disposed: boolean;
}

interface TrackedMonacoOpener {
  readonly api: typeof monaco;
  readonly openers: OpenerRecord[];
}

function withTrackedEditorOpener(): TrackedMonacoOpener {
  const openers: OpenerRecord[] = [];
  const editorProxy = new Proxy(monaco.editor, {
    get(target, prop, receiver) {
      if (prop === "registerEditorOpener") {
        return function registerTracked(opener: monaco.editor.ICodeEditorOpener) {
          const rec: OpenerRecord = { opener, disposed: false };
          openers.push(rec);
          return {
            dispose() {
              rec.disposed = true;
            },
          };
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  const api = new Proxy(monaco, {
    get(target, prop, receiver) {
      if (prop === "editor") return editorProxy;
      return Reflect.get(target, prop, receiver);
    },
  });
  return { api, openers };
}

async function settleMicrotasks(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await Promise.resolve();
  }
}

describe("monacoLanguageClient skipEditorOpener", () => {
  test("skips registerEditorOpener when skipEditorOpener is true, registers by default", () => {
    const tracked = withTrackedEditorOpener();
    const s1 = createMockServer();
    const s2 = createMockServer();

    const c1 = monacoLanguageClient({
      monaco: tracked.api,
      transport: s1.transport,
      rootUri: "file:///workspace/",
      languageId: "test-default-opener",
    });
    expect(tracked.openers).toHaveLength(1);

    const c2 = monacoLanguageClient({
      monaco: tracked.api,
      transport: s2.transport,
      rootUri: "file:///workspace/",
      languageId: "test-skip-opener",
      skipEditorOpener: true,
    });
    expect(tracked.openers).toHaveLength(1);

    c1.dispose();
    c2.dispose();
    expect(tracked.openers[0]?.disposed).toBe(true);
  });
});

describe("createLanguageRegistry", () => {
  test("manages N clients with ONE centralized editor opener for cross-language navigation", async () => {
    const tracked = withTrackedEditorOpener();
    const pactServer = createMockServer();
    const compactServer = createMockServer();

    const pactNavs: RecordedNav[] = [];
    const fallbackNavs: RecordedNav[] = [];

    const registry = createLanguageRegistry({
      monaco: tracked.api,
      rootUri: "file:///workspace/",
      onNavigate(uri, range) {
        fallbackNavs.push({ uri, range });
      },
      plugins: [
        {
          id: "pact-reg",
          serverName: "Pact",
          extensions: [".pactreg"],
          matches: (path) => path.endsWith(".pactreg"),
          transport: pactServer.transport,
          onNavigate(uri, range) {
            pactNavs.push({ uri, range });
          },
        },
        {
          id: "compact-reg",
          serverName: "Compact",
          extensions: [".compactreg"],
          matches: (path) => path.endsWith(".compactreg"),
          transport: compactServer.transport,
        },
      ],
    });

    await settleMicrotasks();

    // Only ONE centralized opener registered across both clients.
    expect(tracked.openers).toHaveLength(1);
    expect(registry.clients()).toHaveLength(2);
    expect(registry.client("pact-reg")).toBeDefined();
    expect(registry.client("compact-reg")).toBeDefined();
    expect(registry.client("missing")).toBeUndefined();
    expect(registry.clientForPath("contracts/coin.pactreg")).toBe(registry.client("pact-reg"));
    expect(registry.clientForPath("file:///workspace/zk/vote.compactreg")).toBe(
      registry.client("compact-reg"),
    );

    const opener = tracked.openers[0]!.opener;

    // Cross-file jump to a Pact file routes to pact plugin's onNavigate.
    await opener.openCodeEditor(
      {} as monaco.editor.ICodeEditor,
      monaco.Uri.parse("file:///workspace/contracts/coin.pactreg"),
      { startLineNumber: 3, startColumn: 5, endLineNumber: 3, endColumn: 12 },
    );
    expect(pactNavs).toHaveLength(1);
    expect(pactNavs[0]).toEqual({
      uri: "file:///workspace/contracts/coin.pactreg",
      range: { start: { line: 2, character: 4 }, end: { line: 2, character: 11 } },
    });

    // Cross-language jump to a TypeScript file (no LSP plugin) routes to registry fallback onNavigate.
    await opener.openCodeEditor(
      {} as monaco.editor.ICodeEditor,
      monaco.Uri.parse("file:///workspace/src/app.ts"),
      { lineNumber: 10, column: 2 },
    );
    expect(fallbackNavs).toHaveLength(1);
    expect(fallbackNavs[0]).toEqual({
      uri: "file:///workspace/src/app.ts",
      range: { start: { line: 9, character: 1 }, end: { line: 9, character: 1 } },
    });

    registry.dispose();
    expect(tracked.openers[0]?.disposed).toBe(true);
    expect(pactServer.closed).toBe(true);
    expect(compactServer.closed).toBe(true);
  });

  test("aggregates diagnostics across all plugins into a reactive problems() signal", async () => {
    const tracked = withTrackedEditorOpener();
    const s1 = createMockServer();
    const s2 = createMockServer();

    const registry = createLanguageRegistry({
      monaco: tracked.api,
      rootUri: "file:///workspace/",
      plugins: [
        {
          id: "lang-a",
          matches: (p) => p.endsWith(".a"),
          transport: s1.transport,
        },
        {
          id: "lang-b",
          matches: (p) => p.endsWith(".b"),
          transport: s2.transport,
        },
      ],
    });

    await settleMicrotasks();

    const counts: number[] = [];
    const stopRoot = createRoot((dispose) => {
      createEffect(
        () => registry.problems().length,
        (len) => {
          counts.push(len);
        },
      );
      return dispose;
    });
    flush();
    expect(counts).toEqual([0]);

    s1.emit({
      jsonrpc: "2.0",
      method: "textDocument/publishDiagnostics",
      params: {
        uri: "file:///workspace/src/main.a",
        diagnostics: [
          {
            range: { start: { line: 1, character: 2 }, end: { line: 1, character: 8 } },
            severity: 1,
            source: "checker-a",
            code: "E001",
            message: "undefined symbol",
          },
        ],
      },
    });
    flush();

    s2.emit({
      jsonrpc: "2.0",
      method: "textDocument/publishDiagnostics",
      params: {
        uri: "file:///workspace/src/other.b",
        diagnostics: [
          {
            range: { start: { line: 4, character: 0 }, end: { line: 4, character: 5 } },
            severity: 2,
            message: "unused binding",
          },
        ],
      },
    });
    flush();

    const problems = registry.problems();
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatchObject({
      languageId: "lang-a",
      severity: "error",
      message: "undefined symbol",
      source: "checker-a",
      code: "E001",
      location: { uri: "src/main.a", line: 2, column: 3, endLine: 2, endColumn: 9 },
    });
    expect(problems[1]).toMatchObject({
      languageId: "lang-b",
      severity: "warning",
      message: "unused binding",
      location: { uri: "src/other.b", line: 5, column: 1, endLine: 5, endColumn: 6 },
    });
    expect(counts).toEqual([0, 1, 2]);

    stopRoot();
    registry.dispose();
    expect(registry.problems()).toEqual([]);
  });

  test("forwards workspace/didChangeWatchedFiles to all active servers", async () => {
    const tracked = withTrackedEditorOpener();
    const s1 = createMockServer();
    const s2 = createMockServer();

    const registry = createLanguageRegistry({
      monaco: tracked.api,
      rootUri: "file:///workspace/",
      plugins: [
        { id: "watch-a", matches: (p) => p.endsWith(".wa"), transport: s1.transport },
        { id: "watch-b", matches: (p) => p.endsWith(".wb"), transport: s2.transport },
      ],
    });

    await settleMicrotasks();

    registry.notifyWatchedFiles([
      { uri: "contracts/coin.wa", type: "created" },
      { uri: "file:///workspace/pact.toml", type: "changed" },
      { uri: "old.wb", type: "deleted" },
    ]);

    await settleMicrotasks();

    const expectedChanges = [
      { uri: "file:///workspace/contracts/coin.wa", type: 1 },
      { uri: "file:///workspace/pact.toml", type: 2 },
      { uri: "file:///workspace/old.wb", type: 3 },
    ];

    const n1 = s1.received.find((m) => m.method === "workspace/didChangeWatchedFiles");
    const n2 = s2.received.find((m) => m.method === "workspace/didChangeWatchedFiles");
    expect(n1?.params).toEqual({ changes: expectedChanges });
    expect(n2?.params).toEqual({ changes: expectedChanges });

    registry.dispose();
  });

  test("queries symbols(uri) and workspaceSymbols(query) across all plugins resiliently", async () => {
    const tracked = withTrackedEditorOpener();
    const s1 = createMockServer();
    const s2 = createMockServer();

    s1.setRequestHandler("textDocument/documentSymbol", () => [
      {
        name: "transfer",
        kind: 12,
        range: { start: { line: 0, character: 0 }, end: { line: 2, character: 1 } },
        selectionRange: { start: { line: 0, character: 7 }, end: { line: 0, character: 15 } },
      },
    ]);
    s1.setRequestHandler("workspace/symbol", () => [
      {
        name: "transfer",
        kind: 12,
        containerName: "coin",
        location: {
          uri: "file:///workspace/contracts/coin.syma",
          range: { start: { line: 0, character: 0 }, end: { line: 2, character: 1 } },
        },
      },
    ]);
    // Server 2 rejects workspace/symbol — should not break server 1's results.
    s2.setRequestError("workspace/symbol", "Method not found");

    const registry = createLanguageRegistry({
      monaco: tracked.api,
      rootUri: "file:///workspace/",
      plugins: [
        { id: "sym-a", matches: (p) => p.endsWith(".syma"), transport: s1.transport },
        { id: "sym-b", matches: (p) => p.endsWith(".symb"), transport: s2.transport },
      ],
    });

    await settleMicrotasks();

    registry.open("contracts/coin.syma", "(defun transfer () 1)");
    await settleMicrotasks();

    const docSymbols = registry.symbols("contracts/coin.syma");
    expect(docSymbols).toHaveLength(1);
    expect(docSymbols?.[0]?.name).toBe("transfer");

    const wsSymbols = await registry.workspaceSymbols("trans");
    expect(wsSymbols).toEqual([
      {
        languageId: "sym-a",
        name: "transfer",
        kind: 12,
        containerName: "coin",
        uri: "file:///workspace/contracts/coin.syma",
        path: "contracts/coin.syma",
        range: { start: { line: 0, character: 0 }, end: { line: 2, character: 1 } },
      },
    ]);

    registry.dispose();
  });

  test("syncs matching documents and watched file events when fs is provided", async () => {
    const tracked = withTrackedEditorOpener();
    const s1 = createMockServer();
    const mockFs = createMockFs({
      "contracts/a.fsa": "initial",
      "README.md": "ignored",
    });

    const registry = createLanguageRegistry({
      monaco: tracked.api,
      rootUri: "file:///workspace/",
      fs: mockFs.fs,
      plugins: [{ id: "fs-a", matches: (p) => p.endsWith(".fsa"), transport: s1.transport }],
    });

    await settleMicrotasks();

    const opened = s1.received.filter((m) => m.method === "textDocument/didOpen");
    expect(opened.length).toBeGreaterThanOrEqual(1);

    mockFs.write("contracts/a.fsa", "updated");
    mockFs.remove("contracts/a.fsa");
    await settleMicrotasks();

    const methods = s1.received.map((m) => m.method);
    expect(methods).toContain("textDocument/didChange");
    expect(methods).toContain("textDocument/didClose");
    expect(methods).toContain("workspace/didChangeWatchedFiles");

    registry.dispose();
  });

  test("rejects duplicate plugin IDs", () => {
    const tracked = withTrackedEditorOpener();
    const s1 = createMockServer();
    const s2 = createMockServer();

    expect(() =>
      createLanguageRegistry({
        monaco: tracked.api,
        rootUri: "file:///workspace/",
        plugins: [
          { id: "dup", matches: () => true, transport: s1.transport },
          { id: "dup", matches: () => true, transport: s2.transport },
        ],
      }),
    ).toThrow('Duplicate language plugin id "dup"');
  });
});
