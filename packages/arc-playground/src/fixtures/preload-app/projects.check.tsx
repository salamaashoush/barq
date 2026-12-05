import { expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import { ArcProvider } from "@barqjs/arc";
import { ProjectsDialog } from "@barqjs/arc-playground";
import { projectStore, projectZip, readProjectZip } from "@barqjs/arc-playground/projects";
import { memoryKeyValueStore } from "@barqjs/primitives/storage";
import { render, screen } from "@barqjs/testing";

test("an app's test keeps projects with the store and the archive", async () => {
  const projects = projectStore("app", { store: memoryKeyValueStore() });
  await projects.save({ id: "a", name: "token", files: { "a.txt": "a" } });
  flush();
  expect(projects.list().map((one) => one.name)).toEqual(["token"]);
  expect(readProjectZip(projectZip("token", { "a.txt": "a" }))).toEqual({ "a.txt": "a" });
});

test("an app's test draws the playground's components", async () => {
  const store = projectStore("app-dialog", { store: memoryKeyValueStore() });
  render(() => (
    <ArcProvider>
      <ProjectsDialog
        open
        onOpenChange={() => {}}
        store={store}
        onCreate={() => {}}
        onOpen={() => {}}
        onImport={() => {}}
      />
    </ArcProvider>
  ));
  expect(await screen.findByRole("tab", { name: "Import" })).toBeDefined();
});
