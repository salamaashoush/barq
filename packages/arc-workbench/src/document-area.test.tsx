import { afterEach, describe, expect, test } from "bun:test";
import { createRoot, flush } from "@barqjs/core";
import { ariaViolations, render, screen, user, within } from "@barqjs/testing";

import { responsiveTabsStyles } from "@barqjs/arc";
import { hydrates, settle, wears } from "./test-arc.ts";
import {
  DocumentArea,
  type DocumentEditor,
  type Documents,
  openDocuments,
} from "./document-area.tsx";
import { type VirtualFs, virtualFs } from "./virtual-fs.ts";

function workspace(): VirtualFs {
  return virtualFs({
    src: { "main.toy": "print 1", "util.toy": "let a = 1" },
    "README.md": "# Notes",
  });
}

interface Owned {
  docs: Documents;
  dispose: () => void;
}

function owned(make: () => Documents): Owned {
  return createRoot((dispose) => ({ docs: make(), dispose }));
}

describe("openDocuments", () => {
  afterEach(() => localStorage.clear());

  test("opens after the others and shows the opened one; opening an open one only shows it", () => {
    const fs = workspace();
    const docs = openDocuments({ fs, initial: ["src/main.toy"] });
    expect(docs.list()).toEqual(["src/main.toy"]);
    expect(docs.active()).toBe("src/main.toy");
    docs.open("README.md");
    docs.open("src/util.toy");
    docs.open("README.md");
    expect(docs.list()).toEqual(["src/main.toy", "README.md", "src/util.toy"]);
    expect(docs.active()).toBe("README.md");
  });

  test("closing the shown one shows its neighbour after it, else before it, and says what closed", () => {
    const closed: string[][] = [];
    const docs = openDocuments({
      fs: workspace(),
      initial: ["src/main.toy", "README.md", "src/util.toy"],
      onClose: (ids) => closed.push([...ids]),
    });
    docs.open("README.md");
    docs.close(["README.md"]);
    expect(docs.active()).toBe("src/util.toy");
    docs.close(["src/util.toy", "nowhere"]);
    expect(docs.active()).toBe("src/main.toy");
    expect(closed).toEqual([["README.md"], ["src/util.toy"]]);
    docs.close(["src/main.toy"]);
    expect(docs.list()).toEqual([]);
    expect(docs.active()).toBeUndefined();
  });

  test("a new order keeps only what is open", () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy", "README.md"] });
    docs.setOrder(["README.md", "gone.toy", "src/main.toy"]);
    expect(docs.list()).toEqual(["README.md", "src/main.toy"]);
    expect(docs.active()).toBe("src/main.toy");
  });

  test("a moved file or folder carries its tabs, the shown one with it", () => {
    const fs = workspace();
    const { docs, dispose } = owned(() =>
      openDocuments({ fs, initial: ["src/util.toy", "src/main.toy", "README.md"] }),
    );
    docs.open("src/main.toy");
    fs.move("src", "lib");
    expect(docs.list()).toEqual(["lib/util.toy", "lib/main.toy", "README.md"]);
    expect(docs.active()).toBe("lib/main.toy");
    fs.rename("README.md", "NOTES.md");
    expect(docs.list()).toEqual(["lib/util.toy", "lib/main.toy", "NOTES.md"]);
    expect(docs.isFile("NOTES.md")).toBe(true);
    dispose();
  });

  test("a removed file or folder closes its tabs; a page of no file stays", () => {
    const fs = workspace();
    const closed: string[] = [];
    const { docs, dispose } = owned(() =>
      openDocuments({
        fs,
        initial: ["src/main.toy", "module://coin", "src/util.toy"],
        onClose: (ids) => closed.push(...ids),
      }),
    );
    expect(docs.isFile("module://coin")).toBe(false);
    fs.remove("src");
    expect(docs.list()).toEqual(["module://coin"]);
    expect(closed).toEqual(["src/main.toy", "src/util.toy"]);
    dispose();
  });

  test("a workspace loaded in place closes the files it no longer has", () => {
    const fs = workspace();
    const { docs, dispose } = owned(() =>
      openDocuments({ fs, initial: ["src/main.toy", "README.md", "module://coin"] }),
    );
    fs.load({ "README.md": "# Other" });
    expect(docs.list()).toEqual(["README.md", "module://coin"]);
    dispose();
    fs.remove("README.md");
    expect(docs.list()).toEqual(["README.md", "module://coin"]);
  });

  test("a preview takes the preview tab's place, and stays once written, kept or opened again", () => {
    const fs = workspace();
    const closed: string[][] = [];
    const { docs, dispose } = owned(() =>
      openDocuments({ fs, initial: ["src/main.toy"], onClose: (ids) => closed.push([...ids]) }),
    );
    docs.open("README.md", { preview: true });
    expect(docs.preview()).toBe("README.md");
    docs.open("src/util.toy", { preview: true });
    expect(docs.list()).toEqual(["src/main.toy", "src/util.toy"]);
    expect(docs.preview()).toBe("src/util.toy");
    expect(closed).toEqual([["README.md"]]);
    fs.write("src/util.toy", "let a = 2");
    expect(docs.preview()).toBeUndefined();
    docs.open("README.md", { preview: true });
    docs.keep("README.md");
    expect(docs.preview()).toBeUndefined();
    docs.open("src/main.toy", { preview: true });
    expect(docs.preview()).toBeUndefined();
    docs.close(["README.md"]);
    docs.open("README.md", { preview: true });
    docs.open("README.md");
    expect(docs.preview()).toBeUndefined();
    expect(docs.list()).toEqual(["src/main.toy", "src/util.toy", "README.md"]);
    dispose();
  });

  test("a place to reveal reaches the document's editor, a new request each time", () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy"] });
    expect(docs.revealed("src/util.toy")).toBeUndefined();
    docs.open("src/util.toy", { at: { line: 3, column: 2 }, focus: true });
    const first = docs.revealed("src/util.toy");
    expect(first).toEqual({ at: { line: 3, column: 2 }, focus: true });
    docs.open("src/util.toy", { at: { line: 3, column: 2 } });
    expect(docs.revealed("src/util.toy")).not.toBe(first);
    expect(docs.revealed("src/util.toy")?.focus).toBe(false);
    docs.open("src/main.toy");
    expect(docs.revealed("src/main.toy")).toBeUndefined();
    docs.close(["src/util.toy"]);
    expect(docs.revealed("src/util.toy")).toBeUndefined();
  });

  test("storageKey keeps what is open and what is shown for the next visit", () => {
    const fs = workspace();
    const first = openDocuments({ fs, storageKey: "toy" });
    first.open("README.md");
    first.open("src/main.toy");
    flush();
    const again = openDocuments({ fs, storageKey: "toy", initial: ["src/util.toy"] });
    expect(again.list()).toEqual(["README.md", "src/main.toy"]);
    expect(again.active()).toBe("src/main.toy");
  });
});

const EDITORS: DocumentEditor[] = [
  {
    id: "module",
    matches: (id) => id.startsWith("module://"),
    label: (id) => ({ label: id.slice("module://".length), title: `Module ${id}` }),
    render: (doc) => <p>Page of {doc.id}</p>,
  },
  {
    id: "file",
    matches: () => true,
    actions: (doc) => <button type="button">Run {doc.id}</button>,
    render: (doc) => <textarea aria-label={doc.id} readOnly={doc.readOnly} value={doc.id} />,
  },
];

describe("DocumentArea", () => {
  test("a tab per document, each shown by the first editor that takes it, kept while hidden", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy", "module://coin"] });
    render(() => <DocumentArea aria-label="Open files" documents={docs} editors={EDITORS} />);
    await settle();
    const strip = screen.getByRole("tablist", { name: "Open files" });
    const tabs = within(strip).getAllByRole("tab");
    expect(tabs.map((one) => one.textContent)).toEqual(["main.toy", "coin"]);
    expect(tabs[0]?.getAttribute("title")).toBe("src/main.toy");
    expect(tabs[1]?.getAttribute("title")).toBe("Module module://coin");
    expect(wears(tabs[0], responsiveTabsStyles({ variant: "editor" }).tab)).toBe(true);
    expect(screen.getByRole("textbox", { name: "src/main.toy" })).toBeDefined();
    expect(document.querySelectorAll('[data-slot="responsive-tabs-panel"]')).toHaveLength(2);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("the shown document's editor puts its actions at the row's end", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy", "module://coin"] });
    render(() => <DocumentArea aria-label="Open files" documents={docs} editors={EDITORS} />);
    await settle();
    expect(screen.getByRole("button", { name: "Run src/main.toy" })).toBeDefined();
    user.click(screen.getByRole("tab", { name: "coin" }));
    await settle();
    expect(docs.active()).toBe("module://coin");
    expect(screen.getByText("Page of module://coin")).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Run/ })).toBeNull();
  });

  test("the shown editor's actions are built once each time another is shown", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy", "README.md"] });
    const built: string[] = [];
    const counting: DocumentEditor[] = [
      {
        id: "file",
        matches: () => true,
        actions: (doc) => {
          built.push(doc.id);
          return <button type="button">Run {doc.id}</button>;
        },
        render: (doc) => <p>{doc.id}</p>,
      },
    ];
    render(() => <DocumentArea aria-label="Open files" documents={docs} editors={counting} />);
    await settle();
    docs.open("README.md");
    await settle();
    expect(screen.getByRole("button", { name: "Run README.md" })).toBeDefined();
    expect(built).toEqual(["src/main.toy", "README.md"]);
  });

  test("hydrates the shown editor's actions in place", async () => {
    const result = await hydrates(`
      import { DocumentArea, openDocuments, virtualFs } from "<arc>";
      const fs = virtualFs({ "rates.calc": "let r = 1", "notes.md": "# Notes" });
      const docs = openDocuments({ fs, initial: ["rates.calc"] });
      export function Page() {
        return (
          <DocumentArea
            aria-label="Open files"
            documents={docs}
            editors={[
              {
                id: "calc",
                matches: () => true,
                actions: () => <button type="button">Run</button>,
                render: (doc) => <p>{doc.id}</p>,
              },
            ]}
          />
        );
      }
    `);
    expect(
      result.container.querySelector('[data-slot="responsive-tabs-actions"] button')?.textContent,
    ).toBe("Run");
    result.unmount();
  });

  test("a file is editable and a document of no file is read-only", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy", "chain://0/coin"] });
    render(() => <DocumentArea aria-label="Open files" documents={docs} editors={EDITORS} />);
    await settle();
    const file = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "src/main.toy" });
    const chain = document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="chain://0/coin"]',
    );
    expect(file.readOnly).toBe(false);
    expect(chain?.readOnly).toBe(true);
  });

  test("Delete on a tab closes it, and with none open the empty state shows", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy"] });
    render(() => (
      <DocumentArea
        aria-label="Open files"
        documents={docs}
        editors={EDITORS}
        empty={<p>No file open</p>}
      />
    ));
    await settle();
    screen.getByRole("tab", { name: "main.toy" }).focus();
    await user.keyboard("{Delete}");
    await settle();
    expect(docs.list()).toEqual([]);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(screen.getByText("No file open")).toBeDefined();
  });

  test("the preview tab is marked and kept by a double press; an editor hears where to reveal", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy"] });
    const heard: (number | undefined)[] = [];
    render(() => (
      <DocumentArea
        aria-label="Open files"
        documents={docs}
        editors={[
          {
            id: "file",
            matches: () => true,
            render: (doc) => {
              heard.push(doc.reveal()?.at?.line);
              return <p>{doc.id}</p>;
            },
          },
        ]}
      />
    ));
    await settle();
    docs.open("README.md", { preview: true, at: { line: 4 } });
    await settle();
    const tab = screen.getByRole("tab", { name: "README.md, Preview" });
    expect(tab.hasAttribute("data-preview")).toBe(true);
    expect(heard).toContain(4);
    await user.dblClick(tab);
    await settle();
    expect(docs.preview()).toBeUndefined();
    expect(screen.getByRole("tab", { name: "README.md" }).hasAttribute("data-preview")).toBe(false);
  });

  test("keeping the preview tab or writing a file leaves every editor as it was", async () => {
    const fs = workspace();
    const docs = openDocuments({ fs, initial: ["src/main.toy"] });
    let built = 0;
    render(() => (
      <DocumentArea
        aria-label="Open files"
        documents={docs}
        editors={[
          {
            id: "file",
            matches: () => true,
            render: (doc) => {
              built++;
              return <textarea aria-label={doc.id} />;
            },
          },
        ]}
      />
    ));
    await settle();
    docs.open("README.md", { preview: true });
    await settle();
    const before = built;
    const editor = screen.getByRole("textbox", { name: "README.md" });
    docs.keep("README.md");
    fs.write("src/main.toy", "print 2");
    await settle();
    expect(built).toBe(before);
    expect(screen.getByRole("textbox", { name: "README.md" })).toBe(editor);
  });

  test("tabs move from the keyboard into the documents' order", async () => {
    const docs = openDocuments({ fs: workspace(), initial: ["src/main.toy", "README.md"] });
    render(() => <DocumentArea aria-label="Open files" documents={docs} editors={EDITORS} />);
    await settle();
    screen.getByRole("tab", { name: "main.toy" }).focus();
    user.keyboard("{PageDown}", { ctrlKey: true, shiftKey: true });
    await settle();
    expect(docs.list()).toEqual(["README.md", "src/main.toy"]);
  });
});
