import { createSignal, untrack } from "@barqjs/core";
import { type TestCounts, type TestNode, type VirtualFs, testCounts } from "@barqjs/arc-workbench";

/** One run of a test file. */
export interface TestRun {
  /** Only these tests or suites, by the ids the provider gave them; every one when absent. */
  only?: readonly string[];
  signal: AbortSignal;
  /** The file's node as the run goes, each time a test starts or ends. */
  onUpdate: (node: TestNode) => void;
}

/**
 * Finds and runs one kind of test file: TypeScript tests in the preview, a
 * language's own scripts in its engine. A file's node has the file's path as
 * its id, and its tests' ids are the provider's own.
 */
export interface TestProvider {
  matches: (path: string) => boolean;
  /** The file's tests as its text says, before it runs. */
  discover: (path: string, source: string) => TestNode | Promise<TestNode>;
  run: (path: string, run: TestRun) => Promise<TestNode>;
}

export interface WorkspaceTestsOptions {
  fs: VirtualFs;
  /** Reactive: one may arrive later, as the preview's does once it starts. */
  providers: () => readonly TestProvider[];
  /** How long edits pause before a changed file's tests are read again. @default 300 */
  idleMs?: number;
}

export interface WorkspaceTests {
  /** Reactive: a node per test file, in the workspace's order. */
  tests(): readonly TestNode[];
  /** Reactive. */
  running(): boolean;
  /** Reactive. */
  counts(): TestCounts;
  /** Runs files or tests by id, files by their path; every file when `ids` is absent. */
  run(ids?: readonly string[]): Promise<void>;
  stop(): void;
  /** Reads every file's tests again, as after a project opens. */
  refresh(): Promise<void>;
  dispose(): void;
}

function settle(node: TestNode, from: readonly string[]): TestNode {
  const status = node.status !== undefined && from.includes(node.status) ? "skipped" : node.status;
  return {
    ...node,
    ...(status === undefined ? {} : { status }),
    ...(node.children === undefined
      ? {}
      : { children: node.children.map((child) => settle(child, from)) }),
  };
}

function marked(
  node: TestNode,
  status: "queued" | "running",
  only?: ReadonlySet<string>,
): TestNode {
  function mark(one: TestNode, chosen: boolean): TestNode {
    const inside = chosen || only === undefined || only.has(one.id);
    if (one.children !== undefined) {
      return { ...one, children: one.children.map((child) => mark(child, inside)) };
    }
    return inside ? { ...one, status } : one;
  }
  return mark(node, false);
}

function contains(node: TestNode, id: string): boolean {
  return node.id === id || (node.children ?? []).some((child) => contains(child, id));
}

/**
 * The workspace's tests across every provider: each test file read for its
 * tests when it changes, run by file or by test, stopped, and counted. What
 * a Tests view shows and its commands call.
 */
export function workspaceTests(options: WorkspaceTestsOptions): WorkspaceTests {
  const { fs } = options;
  const idleMs = options.idleMs ?? 300;
  const [nodes, setNodes] = createSignal<ReadonlyMap<string, TestNode>>(new Map());
  const [running, setRunning] = createSignal(false);
  // The truth, which the signals copy: a signal's write lands at the next flush.
  const held = new Map<string, TestNode>();
  let busy = false;
  const sources = new Map<string, string>();
  let controller: AbortController | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const changed = new Set<string>();

  function providerOf(path: string): TestProvider | undefined {
    return untrack(options.providers).find((one) => one.matches(path));
  }

  function put(path: string, node: TestNode | undefined): void {
    if (node === undefined) held.delete(path);
    else held.set(path, node);
    setNodes(new Map(held));
  }

  async function read(paths: readonly string[]): Promise<void> {
    for (const path of paths) {
      const provider = providerOf(path);
      const source = fs.read(path);
      if (provider === undefined || source === undefined) {
        sources.delete(path);
        put(path, undefined);
        continue;
      }
      if (sources.get(path) === source && held.has(path)) continue;
      try {
        const node = await provider.discover(path, source);
        if (fs.read(path) !== source) continue;
        sources.set(path, source);
        put(path, node);
      } catch {
        put(path, { id: path, name: path, location: { uri: path, line: 1 } });
      }
    }
  }

  function refresh(): Promise<void> {
    sources.clear();
    const files = fs.files();
    for (const path of held.keys()) if (!files.includes(path)) put(path, undefined);
    return read(files);
  }

  const stopWatching = fs.onChange((change) => {
    if (change.kind === "load") {
      changed.clear();
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      void refresh();
      return;
    }
    changed.add(change.path);
    if (change.to !== undefined) changed.add(change.to);
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      const paths = [...changed];
      changed.clear();
      const files = new Set(fs.files());
      for (const path of paths) {
        if (!files.has(path)) {
          for (const one of held.keys()) {
            if (one === path || one.startsWith(`${path}/`)) {
              sources.delete(one);
              put(one, undefined);
            }
          }
        }
      }
      void read(
        paths.flatMap((path) =>
          files.has(path) ? [path] : [...files].filter((one) => one.startsWith(`${path}/`)),
        ),
      );
    }, idleMs);
  });

  function tests(): readonly TestNode[] {
    const shown = nodes();
    return fs.files().flatMap((path) => {
      const node = shown.get(path);
      return node === undefined ? [] : [node];
    });
  }

  async function run(ids?: readonly string[]): Promise<void> {
    if (busy) return;
    const all = fs.files().flatMap((path) => {
      const node = held.get(path);
      return node === undefined ? [] : [node];
    });
    const plan = new Map<string, Set<string> | undefined>();
    if (ids === undefined) for (const node of all) plan.set(node.id, undefined);
    else {
      for (const id of ids) {
        const file = all.find((node) => contains(node, id));
        if (file === undefined) continue;
        if (id === file.id || (plan.has(file.id) && plan.get(file.id) === undefined)) {
          plan.set(file.id, undefined);
        } else {
          const chosen = plan.get(file.id) ?? new Set<string>();
          chosen.add(id);
          plan.set(file.id, chosen);
        }
      }
    }
    if (plan.size === 0) return;
    controller = new AbortController();
    const { signal } = controller;
    busy = true;
    setRunning(true);
    for (const [path, only] of plan) {
      const node = held.get(path);
      if (node !== undefined) put(path, marked(node, "queued", only));
    }
    try {
      for (const [path, only] of plan) {
        if (signal.aborted) break;
        const provider = providerOf(path);
        const node = held.get(path);
        if (provider === undefined || node === undefined) continue;
        put(path, marked(node, "running", only));
        try {
          const done = await provider.run(path, {
            ...(only === undefined ? {} : { only: [...only] }),
            signal,
            onUpdate: (update) => put(path, update),
          });
          put(path, done);
        } catch (error) {
          put(path, {
            ...node,
            status: "failed",
            failure: { message: error instanceof Error ? error.message : String(error) },
          });
        }
      }
    } finally {
      for (const [path] of plan) {
        const node = held.get(path);
        if (node !== undefined) put(path, settle(node, ["queued", "running"]));
      }
      controller = undefined;
      busy = false;
      setRunning(false);
    }
  }

  return {
    tests,
    running,
    counts: () => testCounts(tests()),
    run,
    stop() {
      controller?.abort();
    },
    refresh,
    dispose() {
      stopWatching();
      controller?.abort();
      if (timer !== undefined) clearTimeout(timer);
    },
  };
}
