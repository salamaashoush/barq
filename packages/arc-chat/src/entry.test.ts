import { describe, expect, test } from "bun:test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { importGraph } from "./test-graph.ts";

describe("what an app pays for the chat suite", () => {
  const src = dirname(fileURLToPath(import.meta.url));
  const arcEntry = Bun.resolveSync("@barqjs/arc", src);

  test("arc's main entry reaches no emoji data, no Lexical, and no db", () => {
    const graph = importGraph(arcEntry);
    expect([...graph.packages.keys()].filter((name) => name.startsWith("emojibase"))).toEqual([]);
    expect(
      [...graph.packages.keys()].filter(
        (name) => name === "lexical" || name.startsWith("@lexical/"),
      ),
    ).toEqual([]);
    expect(
      [...graph.packages.keys()].filter(
        (name) => name.startsWith("@barqjs/db") || name.startsWith("@tanstack/db"),
      ),
    ).toEqual([]);
  });

  test("the chat entry loads the emoji only when a picker asks", () => {
    const graph = importGraph(join(src, "index.ts"));
    const emoji = [...graph.packages.entries()].filter(([name]) => name.startsWith("emojibase"));
    expect(emoji.length).toBeGreaterThan(0);
    for (const [, kinds] of emoji) expect([...kinds]).toEqual(["dynamic-import"]);
    expect([...graph.files].some((file) => file.endsWith("emoji-ar.json"))).toBe(false);
  });
});
