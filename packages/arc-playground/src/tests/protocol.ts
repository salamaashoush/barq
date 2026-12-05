import type { RawFrame } from "../preview/protocol.ts";

/** The service the tests page and its workers call on the playground through their bridge. */
export const TESTS_SERVICE = "barq-preview:tests";

/** How a test was written: `test.skip`, `test.only`, `test.todo`, or plain. */
export type TestMode = "run" | "skip" | "only" | "todo";

/** A suite or a test as the file registered it, before it ran. */
export interface CollectedTest {
  /** Its names from the file down, joined by ` › `, with `#2` for a second of the same name. */
  id: string;
  name: string;
  /** The suite it is in. */
  parent?: string;
  suite: boolean;
  mode: TestMode;
  /** Where `test(...)` or `describe(...)` was called. */
  at?: RawFrame;
}

/** Why a test failed, as the worker saw it, before its stack is traced to the workspace. */
export interface RawFailure {
  message: string;
  name?: string;
  expected?: string;
  actual?: string;
  stack: readonly RawFrame[];
}

export type TestEvent =
  | { type: "collected"; tests: readonly CollectedTest[] }
  | { type: "started"; id: string }
  | {
      type: "finished";
      id: string;
      status: "passed" | "failed" | "skipped";
      duration?: number;
      failure?: RawFailure;
    }
  /** The file finished; `error` when it could not be loaded or a hook outside every test threw. */
  | { type: "done"; error?: RawFailure };

/** What the tests page asks the playground for, and what a worker reports. */
export type TestsCall = { type: "next" } | { type: "report"; job: number; event: TestEvent };

/** The playground's answer to `next`: a file to run, or a run to stop. */
export type TestOrder = RunOrder | StopOrder;

/** What a runner's config gives every test file, as the playground resolved it for a run. */
export interface RunSetup {
  /** Modules the worker imports before the file, in order, by URL: `setupFiles`. */
  setup?: readonly string[];
  /** What `inject(key)` answers: Vitest's `provide`. */
  provided?: Readonly<Record<string, unknown>>;
  /** `process.env` in the worker. */
  env?: Readonly<Record<string, string>>;
}

export interface RunOrder extends RunSetup {
  type: "run";
  job: number;
  /** The test file's URL path: `/src/counter.test.ts`. */
  file: string;
  /** Only these tests and suites, by id; every one when absent. */
  only?: readonly string[];
}

export interface StopOrder {
  type: "stop";
  job: number;
}

/** From the page to a worker it started. */
export interface RunMessage extends RunSetup {
  type: "barq-tests:run";
  job: number;
  file: string;
  only?: readonly string[];
}

/** From a worker to its page once its last report is in. */
export interface FinishedMessage {
  type: "barq-tests:finished";
}
