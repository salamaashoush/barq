import { describe, expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import { type TestNode, virtualFs } from "@barqjs/arc-workbench";

import { type TestProvider, workspaceTests } from "./workspace.ts";

async function settle(ms = 20): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
  flush();
}

interface Ran {
  path: string;
  only?: readonly string[];
}

function scriptNode(path: string, source: string, status?: "passed" | "failed"): TestNode {
  return {
    id: path,
    name: path,
    children: source
      .split("\n")
      .filter((line) => line.startsWith("check "))
      .map((line) => ({
        id: `${path}#${line.slice(6)}`,
        name: line.slice(6),
        status: status ?? "queued",
      })),
  };
}

describe("workspaceTests", () => {
  test("reads test files as they change, runs files or tests, and stops", async () => {
    const fs = virtualFs({ "a.check": "check one\ncheck two\n", "notes.md": "# notes\n" });
    const runs: Ran[] = [];
    let release: () => void = () => {};
    const provider: TestProvider = {
      matches: (path) => path.endsWith(".check"),
      discover: (path, source) => scriptNode(path, source),
      run: async (path, run) => {
        runs.push({ path, ...(run.only === undefined ? {} : { only: run.only }) });
        if (path === "slow.check") {
          await new Promise<void>((resolve) => {
            release = resolve;
            run.signal.addEventListener("abort", () => resolve());
          });
        }
        return scriptNode(path, fs.read(path) ?? "", "passed");
      },
    };
    const tests = workspaceTests({ fs, providers: () => [provider], idleMs: 5 });
    await tests.refresh();
    flush();
    expect(tests.tests().map((node) => node.id)).toEqual(["a.check"]);

    fs.write("b.check", "check three\n");
    await settle();
    expect(tests.tests().map((node) => node.id)).toEqual(["a.check", "b.check"]);

    await tests.run(["a.check#two"]);
    flush();
    expect(runs).toEqual([{ path: "a.check", only: ["a.check#two"] }]);
    expect(tests.counts().passed).toBe(2);

    fs.write("slow.check", "check slow\n");
    await settle();
    const going = tests.run(["slow.check"]);
    await settle(1);
    expect(tests.running()).toBe(true);
    tests.stop();
    await going;
    release();
    flush();
    expect(tests.running()).toBe(false);

    fs.remove("b.check");
    await settle();
    expect(tests.tests().map((node) => node.id)).toEqual(["a.check", "slow.check"]);
    tests.dispose();
  });
});
