import { virtualFs } from "../../../../arc-workbench/src/virtual-fs.ts";
import { previewConsole } from "../../preview/console.ts";
import { PREVIEW_SANDBOX, hostPreview } from "../../preview/host.ts";
import { PREVIEW_COMPILER } from "../../preview/protocol.ts";
import { isTestFile, previewServer } from "../../preview/server.ts";
import type { PreviewSession } from "../../preview/session.ts";
import { previewTests } from "../preview-tests.ts";

const origin = new URLSearchParams(location.search).get("origin") ?? "";

const fs = virtualFs({
  "index.html":
    '<!doctype html><html><body><p id="app"></p><script type="module" src="/src/main.ts"></script></body></html>',
  src: {
    "main.ts":
      'import { add } from "./math";\ndocument.getElementById("app")!.textContent = `two: ${add(1, 1)}`;\n',
    "math.ts": "export const add = (a: number, b: number): number => a + b;\n",
    "math.test.ts": `import { describe, expect, test, vi } from "vitest";
import { add } from "./math";

describe("add", () => {
  test("adds", () => {
    console.log("adding", { a: 1 });
    expect(add(1, 2)).toBe(3);
  });

  test("subtracts", () => {
    expect(add(5, 2)).toEqual({ total: 3 });
  });

  test.skip("waits", () => {});
});

test("reaches a route and a service", async () => {
  const answer = await fetch("/api/answer").then((response) => response.json());
  expect(answer).toEqual({ answer: 42 });
  const bridge = (globalThis as any)[Symbol.for("barq-preview:bridge")];
  expect(await bridge.call("tests.only", "x")).toBe("only tests: x");
  const spy = vi.fn((n: number) => n * 2);
  spy(4);
  expect(spy).toHaveBeenCalledWith(4);
});

const fixture = test.extend({ seed: async ({}, use: (value: number) => Promise<void>) => use(7) });
fixture("gets a fixture", ({ seed }: any) => {
  expect(seed).toBe(7);
});
`,
    "broken.test.ts":
      'import { expect, test } from "vitest";\ntest("never", () => { expect(1).toBe(1) });\nconst = ;\n',
  },
});

const server = previewServer({
  fs,
  wasmURL: origin + PREVIEW_COMPILER,
  idleMs: 50,
  tests: isTestFile,
  adapter: {
    routes: [{ prefix: "/api/", handle: () => Response.json({ answer: 42 }) }],
  },
});
const log = previewConsole({ server, origin });
const sessions: PreviewSession[] = [];
hostPreview({ server, origin, onSession: (session) => sessions.push(session) });
const tests = previewTests({
  server,
  origin,
  console: log,
  services: { "tests.only": (args) => `only tests: ${String(args)}` },
});

const frame = document.createElement("iframe");
frame.sandbox.value = PREVIEW_SANDBOX;
frame.src = `${origin}/`;
document.body.append(frame);

async function run(path: string, only?: string[]): Promise<unknown> {
  return tests.run(path, {
    ...(only === undefined ? {} : { only }),
    signal: new AbortController().signal,
    onUpdate: () => {},
  });
}

async function shown(): Promise<string> {
  const result = await sessions
    .at(-1)
    ?.evaluate("page", 'document.getElementById("app").textContent');
  return result?.thrown === undefined && result?.value.kind === "string" ? result.value.text : "";
}

Object.assign(window, {
  preview: {
    run,
    shown,
    sessions: () => sessions.length,
    lines: () => log.entries().map((one) => ({ text: one.text, context: one.context?.id })),
    discover: (path: string) => tests.discover(path, fs.read(path) ?? ""),
  },
});
