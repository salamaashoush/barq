import type { SourceLocation } from "@barqjs/arc";
import type { Problem, StackFrame, TestFailure, TestNode } from "@barqjs/arc-workbench";

import type { PreviewService } from "../preview/adapter.ts";
import type { PreviewConsole } from "../preview/console.ts";
import { PREVIEW_SANDBOX, hostPreview } from "../preview/host.ts";
import { PREVIEW_TESTS_PAGE } from "../preview/protocol.ts";
import type { PreviewServer } from "../preview/server.ts";
import type { PreviewSession } from "../preview/session.ts";
import { stackMapper } from "../preview/stack.ts";
import { urlOf } from "../preview/files.ts";
import { discoverTests } from "./discover.ts";
import {
  type CollectedTest,
  type RawFailure,
  TESTS_SERVICE,
  type TestEvent,
  type TestOrder,
  type TestsCall,
} from "./protocol.ts";
import type { TestProvider, TestRun } from "./workspace.ts";

export interface PreviewTestsOptions {
  /** A server made with `tests`, which builds the test files and serves the runner. */
  server: PreviewServer;
  /** The preview origin. */
  origin: string;
  /** Where the tests' logs go: the playground's Console, under a context of their own. */
  console?: PreviewConsole;
  /**
   * Services only the tests call, beside the adapter's: what a test may do
   * that the preview's own pages may not, such as sign with a development key.
   */
  services?: Readonly<Record<string, PreviewService>>;
  /** Which files it runs. @default the server's `tests` */
  matches?: (path: string) => boolean;
}

export interface PreviewTests extends TestProvider {
  dispose(): void;
}

/** The tests page's `next`, held until there is an order to answer it with. */
interface Waiting {
  session: PreviewSession;
  give: (order: TestOrder) => void;
}

interface Job {
  id: number;
  path: string;
  node: TestNode;
  /** Every test and suite by its id in the file. */
  byId: Map<string, TestNode>;
  order: string[];
  parents: Map<string, string | undefined>;
  update: (node: TestNode) => void;
  finish: (node: TestNode) => void;
  session: PreviewSession | undefined;
}

function trace(frames: readonly StackFrame[]): string {
  return frames
    .map(
      (frame) =>
        `    at ${frame.fn === undefined ? "" : `${frame.fn} (`}${frame.filename ?? "?"}:${String(frame.lineno ?? 0)}:${String(frame.colno ?? 0)}${frame.fn === undefined ? "" : ")"}`,
    )
    .join("\n");
}

function locationOfProblem(problem: Problem): SourceLocation {
  return problem.location;
}

/**
 * Runs the workspace's TypeScript and JavaScript tests in a worker of the
 * preview origin, on the same build the preview serves: the same transforms,
 * the same npm packages and host packages, the adapter's routes and `env`
 * modules. Nothing a test does reaches the playground's page; its logs go to
 * `console`, and each failure's stack is traced to the workspace's line.
 *
 * ```ts
 * const server = previewServer({ fs, wasmURL, npm: {}, tests: isTestFile });
 * const tests = previewTests({ server, origin, console: log });
 * workspaceTests({ fs, providers: () => [tests] });
 * ```
 *
 * A hidden frame of the preview origin starts one module worker per run, so
 * each file runs from a fresh module graph.
 */
export function previewTests(options: PreviewTestsOptions): PreviewTests {
  const origin = new URL(options.origin).origin;
  const matches = options.matches ?? options.server.tests;
  if (matches === undefined) {
    throw new Error("previewTests needs a previewServer made with `tests`.");
  }
  const mapper = stackMapper(origin, (url) => options.server.source(url));
  const orders: TestOrder[] = [];
  const jobs = new Map<number, Job>();
  let waiting: Waiting | undefined;
  let page: PreviewSession | undefined;
  let frame: HTMLIFrameElement | undefined;
  let stopHost: (() => void) | undefined;
  let counter = 0;

  function location(frames: readonly StackFrame[], prefer: string): SourceLocation | undefined {
    const inApp = frames.filter((one) => one.inApp === true && one.filename !== undefined);
    const best = inApp.find((one) => one.filename === prefer) ?? inApp[0];
    if (best?.filename === undefined) return undefined;
    return {
      uri: best.filename,
      line: best.lineno ?? 1,
      ...(best.colno === undefined ? {} : { column: best.colno }),
    };
  }

  function failureOf(raw: RawFailure, path: string): TestFailure {
    const frames = mapper.frames(raw.stack);
    const at = location(frames, path);
    return {
      message:
        raw.name === undefined || raw.name === "Error" || raw.name === "AssertionError"
          ? raw.message
          : `${raw.name}: ${raw.message}`,
      ...(raw.expected === undefined ? {} : { expected: raw.expected }),
      ...(raw.actual === undefined ? {} : { actual: raw.actual }),
      ...(at === undefined ? {} : { location: at }),
      ...(frames.length === 0 ? {} : { trace: trace(frames) }),
    };
  }

  function rebuild(job: Job): TestNode {
    function build(id: string | undefined): TestNode[] {
      return job.order
        .filter((one) => job.parents.get(one) === id)
        .map((one) => {
          const node = job.byId.get(one) as TestNode;
          return node.children === undefined ? node : { ...node, children: build(one) };
        });
    }
    return { ...job.node, children: build(undefined) };
  }

  function give(order: TestOrder): void {
    if (waiting !== undefined && waiting.session === page) {
      const one = waiting;
      waiting = undefined;
      one.give(order);
    } else orders.push(order);
  }

  function collect(job: Job, tests: readonly CollectedTest[]): void {
    const before = job.byId;
    job.byId = new Map();
    job.order = [];
    job.parents = new Map();
    for (const one of tests) {
      const id = `${job.path}::${one.id}`;
      const at = one.at === undefined ? undefined : mapper.frame(one.at);
      const placed: SourceLocation | undefined =
        at?.filename === undefined
          ? before.get(id)?.location
          : { uri: at.filename, line: at.lineno ?? 1 };
      job.order.push(id);
      job.parents.set(id, one.parent === undefined ? undefined : `${job.path}::${one.parent}`);
      job.byId.set(id, {
        id,
        name: one.name,
        ...(placed === undefined ? {} : { location: placed }),
        ...(one.suite
          ? { children: [] }
          : {
              status:
                before.get(id)?.status === "running"
                  ? "queued"
                  : (before.get(id)?.status ?? "queued"),
            }),
      });
    }
  }

  function settled(job: Job, error?: TestFailure): TestNode {
    for (const [id, node] of job.byId) {
      if (node.children === undefined && (node.status === "queued" || node.status === "running")) {
        job.byId.set(id, { ...node, status: "skipped" });
      }
    }
    const node = rebuild(job);
    if (error === undefined) return node;
    return {
      ...node,
      children: [
        ...(node.children ?? []),
        {
          id: `${job.path}::`,
          name: error.message.split("\n")[0] ?? "The file did not run",
          status: "failed",
          failure: error,
          location: error.location ?? { uri: job.path, line: 1 },
        },
      ],
    };
  }

  function hear(job: Job, event: TestEvent): void {
    if (event.type === "collected") {
      collect(job, event.tests);
      job.update(rebuild(job));
      return;
    }
    if (event.type === "started" || event.type === "finished") {
      const id = `${job.path}::${event.id}`;
      const node = job.byId.get(id);
      if (node === undefined) return;
      job.byId.set(
        id,
        event.type === "started"
          ? { ...node, status: "running" }
          : {
              ...node,
              status: event.status,
              ...(event.duration === undefined ? {} : { duration: event.duration }),
              ...(event.failure === undefined
                ? {}
                : { failure: failureOf(event.failure, job.path) }),
            },
      );
      job.update(rebuild(job));
      return;
    }
    jobs.delete(job.id);
    if (event.error === undefined) {
      job.finish(settled(job));
      return;
    }
    const errors = options.server.status().tests.filter((one) => one.severity === "error");
    const mine = errors.filter((one) => one.location.uri === job.path);
    const problems = mine.length > 0 ? mine : errors;
    const own = problems[0];
    job.finish(
      settled(
        job,
        own === undefined
          ? failureOf(event.error, job.path)
          : {
              message: problems
                .map((one) => `${one.location.uri}:${String(one.location.line)}: ${one.message}`)
                .join("\n"),
              location: locationOfProblem(own),
            },
      ),
    );
  }

  function interrupt(why: string): void {
    for (const job of jobs.values()) {
      if (job.session === undefined) continue;
      jobs.delete(job.id);
      job.finish(settled(job, { message: why }));
    }
  }

  const tests: PreviewService = (args, caller) => {
    const call = args as TestsCall;
    if (call.type === "next") {
      const queued = orders.shift();
      if (queued !== undefined) {
        if (queued.type === "run") {
          const job = jobs.get(queued.job);
          if (job !== undefined) job.session = caller.session;
        }
        return queued;
      }
      return new Promise<TestOrder>((resolve) => {
        waiting = {
          session: caller.session,
          give: (order) => {
            if (order.type === "run") {
              const job = jobs.get(order.job);
              if (job !== undefined) job.session = caller.session;
            }
            resolve(order);
          },
        };
      });
    }
    const job = jobs.get(call.job);
    if (job !== undefined) hear(job, call.event);
    return undefined;
  };

  function ensureFrame(): void {
    if (frame !== undefined) return;
    const made = document.createElement("iframe");
    made.title = "Tests";
    made.hidden = true;
    made.setAttribute("aria-hidden", "true");
    made.setAttribute("sandbox", PREVIEW_SANDBOX);
    frame = made;
    stopHost = hostPreview({
      server: options.server,
      origin,
      owns: (one) => one === made.contentWindow,
      services: { ...options.services, [TESTS_SERVICE]: tests },
      onSession(session) {
        page = session;
        waiting = undefined;
        interrupt("The tests page loaded again, for a change it could not take in place.");
        options.console?.attach(session, "tests");
      },
    });
    made.src = new URL(PREVIEW_TESTS_PAGE, origin).href;
    document.body.append(made);
  }

  return {
    matches,
    discover: (path, source) => discoverTests(path, source),
    async run(path: string, run: TestRun): Promise<TestNode> {
      const source = options.server.fs.read(path) ?? "";
      const discovered = discoverTests(path, source);
      await options.server.build();
      ensureFrame();
      const id = ++counter;
      const prefix = `${path}::`;
      return new Promise<TestNode>((resolve) => {
        const job: Job = {
          id,
          path,
          node: { id: path, name: path, location: { uri: path, line: 1 } },
          byId: new Map(),
          order: [],
          parents: new Map(),
          update: run.onUpdate,
          finish: resolve,
          session: undefined,
        };
        (function seed(nodes: readonly TestNode[], parent: string | undefined): void {
          for (const one of nodes) {
            job.order.push(one.id);
            job.parents.set(one.id, parent);
            job.byId.set(one.id, one.children === undefined ? one : { ...one, children: [] });
            if (one.children !== undefined) seed(one.children, one.id);
          }
        })(discovered.children ?? [], undefined);
        jobs.set(id, job);
        run.signal.addEventListener(
          "abort",
          () => {
            if (!jobs.has(id)) return;
            jobs.delete(id);
            give({ type: "stop", job: id });
            resolve(settled(job));
          },
          { once: true },
        );
        const only = run.only
          ?.filter((one) => one.startsWith(prefix))
          .map((one) => one.slice(prefix.length));
        const runner = options.server.adapter?.tests;
        const setup = options.server.testSetup();
        const provided = runner?.provide?.();
        const env = runner?.env?.();
        give({
          type: "run",
          job: id,
          file: urlOf(path),
          ...(only === undefined || only.length === 0 ? {} : { only }),
          ...(setup.length === 0 ? {} : { setup }),
          ...(provided === undefined ? {} : { provided }),
          ...(env === undefined ? {} : { env }),
        });
      });
    },
    dispose() {
      stopHost?.();
      frame?.remove();
      frame = undefined;
      interrupt("The tests stopped.");
    },
  };
}
