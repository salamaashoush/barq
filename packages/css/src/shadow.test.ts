import { afterEach, describe, expect, test } from "bun:test";

import { mirrorDocumentStyles } from "./shadow.ts";

afterEach(() => {
  for (const node of document.head.querySelectorAll("style[data-test]")) node.remove();
  document.body.replaceChildren();
});

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("mirrorDocumentStyles", () => {
  test("copies the head's styles into the root, in order, and keeps them current", async () => {
    const first = document.createElement("style");
    first.dataset["test"] = "";
    first.textContent = ".a { color: red }";
    document.head.append(first);
    const host = document.createElement("div");
    document.body.append(host);
    const root = host.attachShadow({ mode: "open" });
    root.append(document.createElement("p"));

    const stop = mirrorDocumentStyles(root);
    function styles(): string[] {
      return [...root.querySelectorAll("style")].map((s) => s.textContent ?? "");
    }
    expect(styles()).toContain(".a { color: red }");
    // The copies come before the root's own content.
    expect(root.firstChild?.nodeName).toBe("STYLE");

    first.textContent = ".a { color: blue }";
    const second = document.createElement("style");
    second.dataset["test"] = "";
    second.textContent = ".b { color: green }";
    document.head.append(second);
    await settle();
    const now = styles();
    expect(now).toContain(".a { color: blue }");
    expect(now.indexOf(".b { color: green }")).toBeGreaterThan(now.indexOf(".a { color: blue }"));

    second.remove();
    await settle();
    expect(styles()).not.toContain(".b { color: green }");

    stop();
    expect(root.querySelectorAll("style")).toHaveLength(0);
    expect(root.lastChild?.nodeName).toBe("P");
  });
});
