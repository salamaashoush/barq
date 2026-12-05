import { describe, expect, test } from "bun:test";
import { createRoot } from "@barqjs/core";
import { render, screen } from "@barqjs/testing";
import { ProblemsPanel } from "./problems-panel.tsx";
import type { PublishedDiagnostics } from "@barqjs/arc-code/language";

import { type DocumentSync, syncDocuments, workspaceProblems } from "./language-sync.ts";
import { virtualFs } from "./virtual-fs.ts";

const ROOT = "file:///workspace/";

interface Recorded extends DocumentSync {
  log: string[];
  published: PublishedDiagnostics[];
}

function client(): Recorded {
  const self: Recorded = {
    log: [],
    published: [],
    open: (uri, text, languageId) => self.log.push(`open ${uri} ${languageId ?? ""} ${text}`),
    update: (uri, text) => self.log.push(`update ${uri} ${text}`),
    close: (uri) => self.log.push(`close ${uri}`),
    diagnostics: () => self.published,
    status: () => "ready",
    progress: () => [],
  };
  return self;
}

const LANGUAGES = { toy: (path: string) => path.endsWith(".toy") };

describe("syncDocuments", () => {
  test("opens every file of a language at once, and nothing else", () => {
    const fs = virtualFs({ src: { "main.toy": "a", "notes.md": "b" }, "lib.toy": "c" });
    const server = client();
    syncDocuments(server, fs, { root: ROOT, languages: LANGUAGES });
    expect(server.log.toSorted()).toEqual([
      `open ${ROOT}lib.toy toy c`,
      `open ${ROOT}src/main.toy toy a`,
    ]);
  });

  test("writes, new files, removals and moves reach the server as they happen", () => {
    const fs = virtualFs({ src: { "main.toy": "a" } });
    const server = client();
    syncDocuments(server, fs, { root: ROOT, languages: LANGUAGES });
    server.log.length = 0;
    fs.write("src/main.toy", "b");
    fs.write("src/util.toy", "c");
    fs.write("README.md", "d");
    expect(server.log).toEqual([`update ${ROOT}src/main.toy b`, `open ${ROOT}src/util.toy toy c`]);
    server.log.length = 0;
    fs.move("src", "lib");
    expect(server.log.toSorted()).toEqual([
      `close ${ROOT}src/main.toy`,
      `close ${ROOT}src/util.toy`,
      `open ${ROOT}lib/main.toy toy b`,
      `open ${ROOT}lib/util.toy toy c`,
    ]);
    server.log.length = 0;
    fs.remove("lib");
    expect(server.log.toSorted()).toEqual([
      `close ${ROOT}lib/main.toy`,
      `close ${ROOT}lib/util.toy`,
    ]);
  });

  test("a workspace loaded in place closes what it lost and opens what it brought", () => {
    const fs = virtualFs({ "a.toy": "1", "b.toy": "2" });
    const server = client();
    syncDocuments(server, fs, { root: ROOT, languages: LANGUAGES });
    server.log.length = 0;
    fs.load({ "b.toy": "3", "c.toy": "4" });
    expect(server.log).toEqual([
      `close ${ROOT}a.toy`,
      `update ${ROOT}b.toy 3`,
      `open ${ROOT}c.toy toy 4`,
    ]);
  });

  test("stops with its owner, closing what it opened", () => {
    const fs = virtualFs({ "a.toy": "1" });
    const server = client();
    createRoot((dispose) => {
      syncDocuments(server, fs, { root: ROOT, languages: LANGUAGES });
      dispose();
    });
    fs.write("a.toy", "2");
    expect(server.log).toEqual([`open ${ROOT}a.toy toy 1`, `close ${ROOT}a.toy`]);
  });
});

describe("workspaceProblems", () => {
  test("the workspace's diagnostics in arc's words, hints kept, counted from 1", () => {
    const server = client();
    const range = { start: { line: 0, character: 4 }, end: { line: 0, character: 9 } };
    server.published = [
      {
        uri: `${ROOT}main.toy`,
        version: 1,
        diagnostics: [
          { range, message: "unknown name", severity: 1, source: "toy", code: 12 },
          { range, message: { kind: "markdown", value: "**unused**" } as never, severity: 4 },
          {
            range,
            message: "shadows",
            severity: 2,
            relatedInformation: [
              { location: { uri: `${ROOT}lib.toy`, range }, message: "first here" },
            ],
          },
        ],
      },
      { uri: "pact-std:///zk.pact", version: null, diagnostics: [{ range, message: "elsewhere" }] },
    ];
    const problems = workspaceProblems(server, { root: ROOT })();
    expect(problems.map((one) => [one.severity, one.message])).toEqual([
      ["error", "unknown name"],
      ["hint", "**unused**"],
      ["warning", "shadows"],
    ]);
    expect(problems[0]).toEqual({
      id: `${ROOT}main.toy#0`,
      severity: "error",
      message: "unknown name",
      location: { uri: "main.toy", line: 1, column: 5, endLine: 1, endColumn: 10 },
      source: "toy",
      code: "12",
    });
    expect(problems[2]?.related).toEqual([
      {
        message: "first here",
        location: { uri: "lib.toy", line: 1, column: 5, endLine: 1, endColumn: 10 },
      },
    ]);
  });

  test("a file in a folder of the workspace is shown under that folder, not the root's URI", () => {
    const server = client();
    const range = { start: { line: 2, character: 0 }, end: { line: 2, character: 3 } };
    server.published = [
      {
        uri: `${ROOT}contracts/counter.toy`,
        version: 1,
        diagnostics: [{ range, message: "oops" }],
      },
    ];
    const problems = workspaceProblems(server, { root: ROOT })();
    expect(problems[0]?.location.uri).toBe("contracts/counter.toy");
    render(() => <ProblemsPanel problems={problems} />);
    expect(
      document.querySelector('[aria-level="1"] [data-slot=result-tree-description]')?.textContent,
    ).toBe("contracts");
    expect(screen.getByText("counter.toy")).toBeDefined();
  });
});
