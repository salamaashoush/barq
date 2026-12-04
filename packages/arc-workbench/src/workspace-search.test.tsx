import { describe, expect, test } from "bun:test";
import type { SourceLocation } from "@barqjs/arc";
import { ariaViolations, render, screen, user } from "@barqjs/testing";

import { settle } from "./test-arc.ts";
import { virtualFs } from "./virtual-fs.ts";
import { WorkspaceSearch, replaceIn, searchPattern } from "./workspace-search.tsx";

function workspace() {
  return virtualFs({
    "token.pact": "(defun transfer (from to amount)\n  (transfer-create from to amount))",
    tests: { "token.repl": '(token.transfer "alice" "bob" 1.0)\n(expect "Transfer" 1 1)' },
    "README.md": "Nothing to see",
  });
}

function input(name: string): HTMLInputElement {
  return screen.getByRole<HTMLInputElement>(name === "Search" ? "searchbox" : "textbox", { name });
}

async function typeIn(name: string, text: string): Promise<void> {
  const field = input(name);
  field.value = text;
  field.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await settle();
}

function summary(): string {
  return document.querySelector("[data-slot=workspace-search-summary]")?.textContent ?? "";
}

describe("searchPattern and replaceIn", () => {
  test("whole words, case and regular expressions shape the pattern, and a bad one says why", () => {
    expect(searchPattern({ text: "a.b" })?.toString()).toBe("/a\\.b/giu");
    expect(searchPattern({ text: "to", wholeWord: true, matchCase: true })?.toString()).toBe(
      "/\\bto\\b/gu",
    );
    expect(searchPattern({ text: "(", regex: true })).toBeInstanceOf(SyntaxError);
  });

  test("replaces every match but the skipped ones, groups read in a regular expression", () => {
    const pattern = searchPattern({ text: "(\\w+)-create", regex: true }) as RegExp;
    expect(replaceIn("a transfer-create b", pattern, "$1-new", true)).toEqual({
      text: "a transfer-new b",
      count: 1,
    });
    const plain = searchPattern({ text: "x" }) as RegExp;
    expect(replaceIn("x x\nx", plain, "y", false, new Set(["1:3"]))).toEqual({
      text: "y x\ny",
      count: 2,
    });
  });
});

describe("WorkspaceSearch", () => {
  test("finds every match by file, marks it in its line, and opens it at its place", async () => {
    const opened: SourceLocation[] = [];
    render(() => <WorkspaceSearch fs={workspace()} onOpen={(at) => opened.push(at)} />);
    await settle();
    expect(screen.getByText("Type to search every file.")).toBeDefined();
    await typeIn("Search", "transfer");
    expect(summary()).toBe("4 results in 2 files");
    const files = [...document.querySelectorAll("[data-slot=workspace-search-file]")].map(
      (row) => row.textContent ?? "",
    );
    expect(files).toEqual(["token.repltests2", "token.pact2"]);
    const marks = [...document.querySelectorAll("mark")].map((mark) => mark.textContent);
    expect(marks.every((mark) => mark?.toLowerCase() === "transfer")).toBe(true);
    await user.click(
      document.querySelectorAll("[data-slot=workspace-search-match]")[3] as HTMLElement,
    );
    expect(opened).toEqual([{ uri: "token.pact", line: 2, column: 4, endLine: 2, endColumn: 12 }]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("match case and whole word narrow it, Alt+R reads a regular expression, a bad one is flagged", async () => {
    render(() => <WorkspaceSearch fs={workspace()} onOpen={() => {}} />);
    await settle();
    await typeIn("Search", "transfer");
    await user.click(screen.getByRole("button", { name: "Match whole word" }));
    await settle();
    expect(summary()).toBe("4 results in 2 files");
    await user.click(screen.getByRole("button", { name: "Match case" }));
    await settle();
    expect(summary()).toBe("3 results in 2 files");
    await typeIn("Search", "transfer(");
    input("Search").dispatchEvent(
      new KeyboardEvent("keydown", { key: "®", code: "KeyR", altKey: true, bubbles: true }),
    );
    await settle();
    expect(
      screen.getByRole("button", { name: "Use regular expression" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Not a valid regular expression");
  });

  test("with a replacement each match shows what it becomes, and Replace all writes the files", async () => {
    const fs = workspace();
    render(() => <WorkspaceSearch fs={fs} onOpen={() => {}} />);
    await settle();
    await typeIn("Search", "alice");
    await user.click(screen.getByRole("button", { name: "Toggle replace" }));
    await settle();
    await typeIn("Replace", "carol");
    expect(document.querySelector("del")?.textContent).toBe("alice");
    expect(document.querySelector("ins")?.textContent).toBe("carol");
    await user.click(screen.getByRole("button", { name: "Replace all" }));
    await settle();
    expect(fs.read("tests/token.repl")).toBe(
      '(token.transfer "carol" "bob" 1.0)\n(expect "Transfer" 1 1)',
    );
    expect(summary()).toBe("Replaced 1 result in 1 file");
  });

  test("a dismissed match stays out of the results and of Replace all", async () => {
    const fs = workspace();
    render(() => <WorkspaceSearch fs={fs} onOpen={() => {}} />);
    await settle();
    await typeIn("Search", "from");
    expect(summary()).toBe("2 results in 1 file");
    await user.click(screen.getAllByRole("button", { name: "Dismiss" })[2] as HTMLElement);
    await settle();
    expect(summary()).toBe("1 result in 1 file");
    await user.click(screen.getByRole("button", { name: "Toggle replace" }));
    await settle();
    await typeIn("Replace", "src");
    await user.click(screen.getByRole("button", { name: "Replace all" }));
    await settle();
    expect(fs.read("token.pact")).toBe(
      "(defun transfer (src to amount)\n  (transfer-create from to amount))",
    );
  });
});
