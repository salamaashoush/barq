import { describe, expect, test } from "bun:test";
import { memoryKeyValueStore } from "@barqjs/primitives/storage";

import { projectStore } from "./store.ts";
import { projectZip, readProjectFiles, readProjectZip } from "./zip.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("projectStore", () => {
  test("saves whole trees, lists the newest first, and renames, copies and removes", async () => {
    const projects = projectStore("test", { store: memoryKeyValueStore() });
    await settle();
    expect(projects.list()).toEqual([]);
    await projects.save({
      id: "a",
      name: "token",
      template: "token",
      files: { "a.pact": "(a)", img: { "logo.png": PNG } },
    });
    await new Promise((resolve) => setTimeout(resolve, 2));
    await projects.save({ id: "b", name: "escrow", files: { "b.pact": "(b)" } });
    expect(projects.list().map((one) => [one.id, one.name, one.files])).toEqual([
      ["b", "escrow", 1],
      ["a", "token", 2],
    ]);
    const loaded = await projects.load("a");
    expect(loaded?.files).toEqual({ "a.pact": "(a)", img: { "logo.png": PNG } });
    const images = loaded?.files.img as Record<string, Uint8Array> | undefined;
    expect(images?.["logo.png"]).toBeInstanceOf(Uint8Array);

    await new Promise((resolve) => setTimeout(resolve, 2));
    await projects.rename("a", "coin");
    expect(projects.list().map((one) => one.name)).toEqual(["coin", "escrow"]);
    const copy = await projects.duplicate("a");
    expect(copy?.name).toBe("coin copy");
    expect(copy?.id).not.toBe("a");
    expect((await projects.load(copy?.id ?? ""))?.files).toEqual(loaded?.files ?? {});

    await projects.data("a").set("runs", [1, 2]);
    expect(await projects.data("a").get("runs")).toEqual([1, 2]);
    projects.setLast("a");
    await projects.remove("a");
    expect(await projects.load("a")).toBeUndefined();
    expect(await projects.data("a").get("runs")).toBeUndefined();
    expect(projects.last()).toBeUndefined();
    expect(projects.list().map((one) => one.id)).not.toContain("a");
  });
});

describe("project archives", () => {
  test("a ZIP holds text and binary files, and reads back to the same tree", () => {
    const tree = {
      "pact.toml": "[project]\n",
      src: { "main.ts": "export {};\n", "logo.png": PNG },
    };
    const zip = projectZip("My token!", tree);
    expect(readProjectZip(zip)).toEqual(tree);
  });

  test("a folder's files keep their layout and a lone ZIP is read as one", async () => {
    const one = new File(["export {};\n"], "main.ts");
    Object.defineProperty(one, "webkitRelativePath", { value: "app/src/main.ts" });
    const two = new File([PNG], "logo.png");
    Object.defineProperty(two, "webkitRelativePath", { value: "app/logo.png" });
    const skipped = new File(["x"], "index.js");
    Object.defineProperty(skipped, "webkitRelativePath", { value: "app/node_modules/x/index.js" });
    expect(await readProjectFiles([one, two, skipped])).toEqual({
      src: { "main.ts": "export {};\n" },
      "logo.png": PNG,
    });
    const archive = new File([projectZip("app", { "a.txt": "a" })], "app.zip");
    expect(await readProjectFiles([archive])).toEqual({ "a.txt": "a" });
  });
});
