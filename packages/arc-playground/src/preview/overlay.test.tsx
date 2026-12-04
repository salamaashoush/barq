import { afterEach, describe, expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import type { SourceLocation } from "@barqjs/arc";
import { ariaViolations, render, screen, tick, user } from "@barqjs/testing";

import { type PreviewException, cssToAnsi } from "./console.ts";
import { PreviewOverlay } from "./overlay.tsx";

const ESC = String.fromCharCode(27);

const EXCEPTIONS: PreviewException[] = [
  {
    id: "1",
    title: "Uncaught TypeError",
    message: "Cannot read properties of undefined (reading 'y')",
    location: { uri: "src/boom.ts", line: 4, column: 24 },
    context: { id: "page", label: "page" },
    frames: [
      {
        fn: "thrower",
        filename: "src/boom.ts",
        lineno: 4,
        colno: 24,
        inApp: true,
        symbolicated: true,
        preContext: ["export function thrower(): void {"],
        contextLine: "  console.log(value.x!.y);",
        postContext: ["}"],
      },
      {
        fn: "render",
        filename: "@deps/react-dom@19.2.0/index.js",
        lineno: 1,
        colno: 2,
        inApp: false,
      },
    ],
  },
  {
    id: "2",
    title: "Uncaught (in promise) Error",
    message: "rejected",
    context: { id: "page", label: "page" },
    frames: [],
  },
];

async function settle(): Promise<void> {
  await tick();
  flush();
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("PreviewOverlay", () => {
  test("an uncaught error with its traced stack, library frames left out, the failing line, one at a time", async () => {
    const opened: SourceLocation[] = [];
    let dismissed = 0;
    render(() => (
      <PreviewOverlay
        problems={[]}
        exceptions={EXCEPTIONS}
        onOpenLocation={(location) => opened.push(location)}
        onDismiss={() => dismissed++}
      />
    ));
    await settle();
    const dialog = screen.getByRole("alertdialog", { name: "Uncaught TypeError" });
    expect(dialog.textContent).toContain("Cannot read properties of undefined (reading 'y')");
    expect(dialog.textContent).toContain("  console.log(value.x!.y);");
    expect(dialog.textContent).not.toContain("react-dom");
    expect(document.querySelector('[data-slot="preview-overlay-position"]')?.textContent).toBe(
      "1 of 2",
    );

    await user.click(screen.getByRole("button", { name: "Open in editor" }));
    expect(opened).toEqual([{ uri: "src/boom.ts", line: 4, column: 24 }]);
    await user.click(screen.getByRole("button", { name: "Open src/boom.ts:4:24" }));
    expect(opened.at(-1)).toEqual({ uri: "src/boom.ts", line: 4, column: 24 });

    await user.click(screen.getByRole("button", { name: "Next error" }));
    await settle();
    expect(
      screen.getByRole("alertdialog", { name: "Uncaught (in promise) Error" }).textContent,
    ).toContain("rejected");
    expect(screen.queryByRole("button", { name: "Open in editor" })).toBeNull();
    expect(ariaViolations(document.body)).toEqual([]);

    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(dismissed).toBe(1);
  });

  test("build errors come first, each with the lines around it; warnings are not drawn", async () => {
    render(() => (
      <PreviewOverlay
        problems={[
          {
            severity: "warning",
            message: "a peer is pinned elsewhere",
            location: { uri: "package.json", line: 3 },
          },
          {
            severity: "error",
            message: "Unexpected end of file",
            location: { uri: "src/math.ts", line: 2, column: 5 },
            source: "esbuild",
          },
        ]}
        exceptions={EXCEPTIONS}
        source={(uri) =>
          uri === "src/math.ts" ? "export const a = 1;\nexport const b =\n" : undefined
        }
        onDismiss={() => {}}
      />
    ));
    await settle();
    const dialog = screen.getByRole("alertdialog", { name: "The build failed" });
    expect(dialog.textContent).toContain("Unexpected end of file");
    expect(dialog.textContent).toContain("src/math.ts:2:5");
    expect(dialog.textContent).toContain("export const b =");
    expect(dialog.textContent).not.toContain("a peer is pinned elsewhere");
    expect(dialog.textContent).not.toContain("Uncaught TypeError");
  });

  test("nothing to show draws nothing", async () => {
    render(() => <PreviewOverlay problems={[]} exceptions={[]} onDismiss={() => {}} />);
    await settle();
    expect(document.querySelector('[data-slot="preview-overlay"]')).toBeNull();
  });
});

describe("cssToAnsi", () => {
  test("a %c style becomes the ANSI colour nearest its hue, bold, italic and underline; nothing else", () => {
    expect(cssToAnsi("color: red; font-weight: bold")).toBe(`${ESC}[0m${ESC}[31m${ESC}[1m`);
    expect(cssToAnsi("color: #1e90ff; font-style: italic")).toBe(`${ESC}[0m${ESC}[34m${ESC}[3m`);
    expect(cssToAnsi("color: rgb(20, 160, 60); text-decoration: underline")).toBe(
      `${ESC}[0m${ESC}[32m${ESC}[4m`,
    );
    expect(cssToAnsi("color: #777")).toBe(`${ESC}[0m${ESC}[90m`);
    expect(cssToAnsi("background: url(x); font-size: 40px")).toBe(`${ESC}[0m`);
  });
});
