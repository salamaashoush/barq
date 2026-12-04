import { afterEach, describe, expect, test } from "bun:test";
import { createRoot, flush } from "@barqjs/core";
import { ariaViolations, render, screen, user, within } from "@barqjs/testing";

import { responsiveTabsStyles } from "@barqjs/arc";
import { settle, wears } from "./test-arc.ts";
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
