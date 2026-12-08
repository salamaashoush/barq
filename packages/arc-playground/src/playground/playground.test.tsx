import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import { createRoot, flush } from "@barqjs/core";
import { ArcProvider } from "@barqjs/arc";
import type { Transport } from "@barqjs/arc-code/language";
import type { monaco } from "@barqjs/arc-monaco";
import type { DocumentEditor, Problem } from "@barqjs/arc-workbench";
import { writeUrlState } from "@barqjs/primitives/url-state";
import { render, screen, tick, user, waitFor, within } from "@barqjs/testing";

import { LOCK_FILE } from "../npm/lock.ts";
import { type Playground, type PlaygroundOptions, createPlayground } from "./playground.tsx";

const ORIGIN = "http://127.0.0.1:4701";

let id = 0;

/** Every document as plain text: Monaco does not load under happy-dom. */
const PLAIN: DocumentEditor = {
  id: "plain",
  matches: () => true,
  label: (path) => ({ label: path, title: path }),
  render: (doc) => <pre>{doc.id}</pre>,
};

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

/** A playground of its own store, drawn, its first example open. */
async function mount(options: Partial<PlaygroundOptions> = {}): Promise<Playground> {
  id += 1;
  let made: Playground | undefined;
  render(
    () => {
      const playground = createPlayground({
        id: `playground-test-${String(id)}`,
        examples: [
          // No `entry`: under happy-dom a first example that names one never settles (Chrome does).
          { id: "scratch", title: "Scratch", files: { "notes.txt": "one\n" } },
        ],
        ...options,
      });
      made = playground;
      return (
        <playground.App
          brand={{ title: "Test" }}
          aria-label="Test playground"
          fill="parent"
          editors={[PLAIN]}
        />
      );
    },
    { wrapper: (props) => <ArcProvider>{props.children}</ArcProvider> },
  );
  await waitFor(() => {
    if (made === undefined) throw new Error("not made");
  });
  await settle();
  return made as Playground;
}

interface HappyDom {
  setURL(url: string): void;
}

interface HappyWindow {
  happyDOM: HappyDom;
}

interface Disposable {
  dispose(): void;
}

interface Rpc {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
}

interface MockLspHandle {
  transport: Transport;
  sent: string[];
  closed: () => number;
  notify: (method: string, params: unknown) => void;
}

function mockLsp(
  onRequest?: (method: string, params: Record<string, unknown> | undefined) => unknown,
): MockLspHandle {
  const listeners = new Set<(message: string) => void>();
  const sent: string[] = [];
  let closed = 0;

  function emit(payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const listener of listeners) listener(raw);
  }

  const transport: Transport = {
    send(message) {
      const parsed = JSON.parse(message) as Rpc;
      sent.push(parsed.method ?? "");
      if (parsed.id !== undefined) {
        if (parsed.method === "initialize") {
          queueMicrotask(() =>
            emit({
              jsonrpc: "2.0",
              id: parsed.id,
              result: {
                capabilities: {
                  textDocumentSync: 1,
                  documentSymbolProvider: true,
                },
              },
            }),
          );
          return;
        }
        const answer = onRequest?.(parsed.method ?? "", parsed.params);
        queueMicrotask(() => emit({ jsonrpc: "2.0", id: parsed.id, result: answer ?? null }));
      }
    },
    subscribe(listener) {
      listeners.add(listener);
    },
    unsubscribe(listener) {
      listeners.delete(listener);
    },
    close() {
      closed += 1;
    },
  };

  return {
    transport,
    sent,
    closed: () => closed,
    notify(method, params) {
      emit({ jsonrpc: "2.0", method, params });
    },
  };
}

beforeAll(() => {
  (window as unknown as HappyWindow).happyDOM.setURL("http://localhost/");
});

afterEach(() => {
  history.replaceState(null, "", "/");
});

function noop(): Disposable {
  return { dispose() {} };
}

/** What `monacoLanguageClient` registers with as it starts. */
function fakeMonaco(): typeof monaco {
  const register = new Proxy({}, { get: () => noop });
  return {
    Emitter: class {
      event = noop;
      fire() {}
      dispose() {}
    },
    Uri: { parse: (value: string) => ({ toString: () => value }) },
    MarkerSeverity: { Hint: 1, Info: 2, Warning: 4, Error: 8 },
    editor: {
      getModel: () => null,
      getModels: () => [],
      setModelMarkers: () => {},
      registerCommand: noop,
      registerEditorOpener: noop,
      onDidCreateModel: noop,
    },
    languages: new Proxy(
      {},
      {
        get: (_, name: string) =>
          name.startsWith("register") ? noop : new Proxy({}, { get: () => 0 }),
      },
    ),
    register,
  } as unknown as typeof monaco;
}

describe("createPlayground's language", () => {
  test("connects through the transport it is given, and closes it with the playground", async () => {
    const sent: string[] = [];
    let closed = 0;
    const transport: Transport = {
      send: (message) => sent.push((JSON.parse(message) as Rpc).method ?? ""),
      subscribe: () => {},
      unsubscribe: () => {},
      close: () => (closed += 1),
    };
    const dispose = createRoot((done) => {
      createPlayground({
        id: "playground-test-transport",
        language: {
          monaco: fakeMonaco(),
          id: "toy",
          matches: (path) => path.endsWith(".toy"),
          transport,
        },
      });
      return done;
    });
    await waitFor(() => {
      if (!sent.includes("initialize")) throw new Error("not started");
    });
    dispose();
    await waitFor(() => {
      if (closed !== 1) throw new Error("still open");
    });
  });

  test("supports multiple languages, aggregates diagnostics, and exposes clients by id", async () => {
    const alpha = mockLsp();
    const beta = mockLsp();
    const monacoApi = fakeMonaco();
    let playground: Playground | undefined;
    const dispose = createRoot((done) => {
      playground = createPlayground({
        id: "playground-test-multi-lsp",
        examples: [
          {
            id: "multi",
            title: "Multi",
            files: { "a.alpha": "alpha\n", "b.beta": "beta\n" },
          },
        ],
        languages: [
          {
            monaco: monacoApi,
            id: "alpha",
            matches: (path) => path.endsWith(".alpha"),
            transport: alpha.transport,
          },
          {
            monaco: monacoApi,
            id: "beta",
            matches: (path) => path.endsWith(".beta"),
            transport: beta.transport,
          },
        ],
      });
      return done;
    });

    await waitFor(() => {
      if (!alpha.sent.includes("initialize") || !beta.sent.includes("initialize")) {
        throw new Error("not initialized");
      }
    });

    expect(playground?.client).toBe(playground?.clients.alpha);
    expect(Object.keys(playground?.clients ?? {})).toEqual(["alpha", "beta"]);

    alpha.notify("textDocument/publishDiagnostics", {
      uri: "file:///workspace/a.alpha",
      diagnostics: [
        {
          severity: 1,
          message: "alpha error",
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        },
      ],
    });
    beta.notify("textDocument/publishDiagnostics", {
      uri: "file:///workspace/b.beta",
      diagnostics: [
        {
          severity: 2,
          message: "beta warning",
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 4 } },
        },
      ],
    });

    await waitFor(() => {
      const msgs = playground?.problems().map((p) => p.message) ?? [];
      if (!msgs.includes("alpha error") || !msgs.includes("beta warning")) {
        throw new Error(`missing diagnostics: ${msgs.join(", ")}`);
      }
    });

    dispose();
    await waitFor(() => {
      if (alpha.closed() !== 1 || beta.closed() !== 1) throw new Error("still open");
    });
  });

  test("Mod+Shift+O opens Go to symbol in file and jumps to the selected symbol line", async () => {
    const lspServer = mockLsp((method) => {
      if (method === "textDocument/documentSymbol") {
        return [
          {
            name: "initVault",
            kind: 12,
            detail: "(owner: string)",
            range: { start: { line: 0, character: 0 }, end: { line: 2, character: 1 } },
            selectionRange: { start: { line: 0, character: 9 }, end: { line: 0, character: 18 } },
          },
          {
            name: "transfer",
            kind: 12,
            range: { start: { line: 4, character: 0 }, end: { line: 7, character: 1 } },
            selectionRange: { start: { line: 4, character: 9 }, end: { line: 4, character: 17 } },
          },
        ];
      }
      return null;
    });

    const playground = await mount({
      examples: [
        {
          id: "sym",
          title: "Symbols",
          files: { "main.toy": "function initVault() {}\n\n\n\nfunction transfer() {}\n" },
        },
      ],
      languages: [
        {
          monaco: fakeMonaco(),
          id: "toy",
          matches: (path) => path.endsWith(".toy"),
          transport: lspServer.transport,
        },
      ],
    });

    await waitFor(() => {
      if (!lspServer.sent.includes("initialize")) throw new Error("not initialized");
    });

    playground.show("main.toy");
    await settle();

    user.keyDown("O", { ctrlKey: true, shiftKey: true, target: document.body });
    const option = await screen.findByRole("option", { name: /transfer/ });
    user.click(option);
    await waitFor(() => {
      if (screen.queryByRole("dialog", { name: "Go to symbol in file" }) !== null) {
        throw new Error("quickPick still open");
      }
    });
    await settle();

    const revealed = playground.documents.revealed("main.toy");
    expect(revealed?.at?.line).toBe(5);
    expect(revealed?.at?.column).toBe(10);
  });
});

describe("createPlayground's build", () => {
  test("runs on Mod+Shift+B, shows its progress as a task, and lists its problems", async () => {
    let finish: (problems: readonly Problem[]) => void = () => {};
    const runs: string[] = [];
    const playground = await mount({
      build: {
        label: "Build contracts",
        run: ({ fs, progress, signal }) => {
          runs.push(fs.files().join(","));
          progress("Compiling notes.txt");
          return new Promise((resolve) => {
            finish = resolve;
            signal.addEventListener("abort", () => resolve([]));
          });
        },
      },
    });
    user.keyDown("B", { ctrlKey: true, shiftKey: true, target: document.body });
    await settle();
    expect(runs).toEqual(["notes.txt"]);
    expect(playground.building()).toBe(true);
    await waitFor(() => {
      if (!(document.body.textContent ?? "").includes("Compiling notes.txt")) {
        throw new Error("no task");
      }
    });
    finish([
      {
        severity: "error",
        message: "notes.txt is not a contract",
        location: { uri: "notes.txt", line: 1, column: 1 },
        source: "compactc",
      },
    ]);
    await waitFor(() => {
      if (playground.building()) throw new Error("still building");
    });
    expect(playground.problems().map((one) => one.message)).toEqual([
      "notes.txt is not a contract",
    ]);
    expect(document.body.textContent).not.toContain("Compiling notes.txt");
  });

  test("a build started while one runs aborts the first, whose problems never land", async () => {
    const signals: AbortSignal[] = [];
    const playground = await mount({
      build: {
        run: ({ signal }) => {
          signals.push(signal);
          const n = signals.length;
          return new Promise((resolve) =>
            setTimeout(
              () =>
                resolve([
                  {
                    severity: "warning",
                    message: `build ${String(n)}`,
                    location: { uri: "notes.txt", line: 1, column: 1 },
                  },
                ]),
              n === 1 ? 30 : 0,
            ),
          );
        },
      },
    });
    const first = playground.build();
    const second = playground.build();
    expect(signals[0]?.aborted).toBe(true);
    expect(await second).toHaveLength(1);
    expect(await first).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 40));
    flush();
    expect(playground.problems().map((one) => one.message)).toEqual(["build 2"]);
  });

  test("another project opening takes the last build's problems away", async () => {
    const playground = await mount({
      build: {
        run: () => [
          {
            severity: "error",
            message: "notes.txt is not a contract",
            location: { uri: "notes.txt", line: 1, column: 1 },
          },
        ],
      },
    });
    await playground.build();
    flush();
    expect(playground.problems()).toHaveLength(1);
    playground.openExample("scratch");
    flush();
    expect(playground.problems()).toEqual([]);
  });
});

describe("createPlayground's preview", () => {
  test("starts for a project's tests with no page, and leaves the pane closed", async () => {
    const playground = await mount({
      examples: [
        {
          id: "tests",
          title: "Tests",
          files: { src: { "sum.ts": "export const one = 1;\n", "sum.test.ts": "test" } },
        },
      ],
      preview: { origin: ORIGIN, npm: () => ({}) },
    });
    await waitFor(() => {
      if (playground.preview() === undefined) throw new Error("not started");
    });
    expect(playground.layout()?.asideOpen()).toBe(false);
    expect(screen.queryByRole("button", { name: "Preview" })).toBeNull();
  });

  test("a project with no page shows an empty state in the pane, not the preview", async () => {
    const playground = await mount({ preview: { origin: ORIGIN, npm: () => ({}) } });
    playground.layout()?.toggleAside(true);
    await settle();
    expect(playground.preview()).toBeUndefined();
    const aside = document.querySelector('[data-slot="workbench-aside"]') as HTMLElement;
    expect(within(aside).getByText("No page to preview")).toBeDefined();
    expect(aside.querySelector("iframe")).toBeNull();
  });
});

describe("createPlayground's projects", () => {
  test("opening the projects dialog reads the project in front where it is tracked", async () => {
    const warned: string[] = [];
    const warn = console.warn;
    console.warn = (...parts: unknown[]) => warned.push(parts.map(String).join(" "));
    try {
      const playground = await mount();
      await playground.save("alpha");
      playground.showProjects("projects");
      await settle();
      await screen.findByRole("button", { name: "alpha: more" });
    } finally {
      console.warn = warn;
    }
    expect(warned.filter((one) => one.includes("STRICT_READ"))).toEqual([]);
  });

  test("renaming the open project in Saved renames it in the title bar", async () => {
    const playground = await mount();
    await playground.save("alpha");
    await settle();
    playground.showProjects("projects");
    await settle();
    user.click(await screen.findByRole("button", { name: "alpha: more" }));
    user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const field = await screen.findByRole("textbox", { name: "Name" });
    user.clear(field);
    user.type(field, "beta");
    user.click(screen.getByRole("button", { name: "Rename" }));
    await waitFor(() => {
      if (playground.project().name !== "beta") throw new Error(playground.project().name);
    });
    expect(screen.getByRole("button", { name: /^beta/ })).toBeDefined();
    await waitFor(async () => {
      const saved = await playground.projects.load(playground.project().id ?? "");
      if (saved?.name !== "beta") throw new Error(saved?.name);
    });
  });

  test("opening another project takes a shared link out of the address", async () => {
    await writeUrlState(
      { tree: { "shared.txt": "from a link\n" }, active: "shared.txt" },
      { key: "workspace" },
    );
    history.replaceState(null, "", `${location.pathname}${location.hash}&theme=dark`);
    expect(location.hash).toContain("workspace=");
    const playground = await mount();
    await waitFor(() => {
      if (playground.project().key !== "shared") throw new Error(location.hash);
    });
    expect(location.hash).toContain("workspace=");
    playground.openExample("scratch");
    expect(new URLSearchParams(location.hash.slice(1)).has("workspace")).toBe(false);
    expect(new URLSearchParams(location.hash.slice(1)).get("theme")).toBe("dark");
  });

  test("the preview's lock is kept with the project and left out of the Explorer and Search", async () => {
    const playground = await mount();
    playground.fs.write(LOCK_FILE, '{ "lockfileVersion": 1 }\n');
    await settle();
    const tree = screen.getByRole("treegrid", { name: "Explorer" });
    expect(within(tree).queryByText(".playground")).toBeNull();
    expect(within(tree).getByText("notes.txt")).toBeDefined();
    await playground.save("locked");
    const saved = await playground.projects.load(playground.project().id ?? "");
    expect(saved?.files[".playground"]).toEqual({ "lock.json": '{ "lockfileVersion": 1 }\n' });
  });
});
