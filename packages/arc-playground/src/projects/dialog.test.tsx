import { describe, expect, test } from "bun:test";
import { ArcProvider } from "@barqjs/arc";
import { memoryKeyValueStore } from "@barqjs/primitives/storage";
import { render, screen, user, waitFor } from "@barqjs/testing";

import { ProjectsDialog } from "./dialog.tsx";
import { projectStore } from "./store.ts";

describe("ProjectsDialog", () => {
  test("a template and an example sharing an id each start as their own kind", async () => {
    const created: string[] = [];
    const opened: string[] = [];
    const store = projectStore("dialog-test", { store: memoryKeyValueStore() });
    render(
      () => (
        <ProjectsDialog
          open
          onOpenChange={() => {}}
          store={store}
          templates={[{ id: "token", label: "Token template" }]}
          examples={[{ id: "token", label: "Token example" }]}
          onCreate={(template, name) => created.push(`${template} ${name}`)}
          onOpenExample={(example) => opened.push(example)}
          onOpen={() => {}}
          onImport={() => {}}
        />
      ),
      { wrapper: (props) => <ArcProvider>{props.children}</ArcProvider> },
    );
    await user.click(await screen.findByRole("radio", { name: "Token template" }));
    await user.click(screen.getByRole("button", { name: "Create project" }));
    await waitFor(() => {
      if (created.length === 0) throw new Error("not created");
    });
    expect(created).toEqual(["token my-project"]);
    expect(opened).toEqual([]);
    await user.click(screen.getByRole("radio", { name: "Token example" }));
    await user.click(screen.getByRole("button", { name: "Open example" }));
    expect(opened).toEqual(["token"]);
    expect(created).toEqual(["token my-project"]);
  });
});
