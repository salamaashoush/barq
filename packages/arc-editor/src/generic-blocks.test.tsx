import { afterEach, describe, expect, it } from "bun:test";
import { destroyAnnouncer } from "@barqjs/aria/live";
import { cleanup, render } from "@barqjs/testing";
import { $createCodeNode } from "@lexical/code-core";
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  type SerializedEditorState,
} from "lexical";

import { $createFootnoteNode } from "./footnote.tsx";
import {
  $createBibliographyNode,
  $createGlossaryNode,
  $createMathNode,
  $defineSelection,
  $setCodeRun,
  ChartBlock,
  GraphBlock,
  NEW_CHART,
  NEW_GRAPH,
  RichTextRenderer,
  TermNode,
  bibliographyOf,
  codeRunExtension,
  createDocumentEditor,
  documentToMarkdown,
  formatChartValue,
  formatLatexPreview,
  formatReference,
  formatSource,
  functionOf,
  glossaryOf,
  graphPicture,
  gridOf,
  markdownToDocument,
  numberOf,
  pasteIntoChart,
  runnableLanguage,
  sourceText,
  termKey,
  type FootnoteSource,
} from "./index.ts";
import { hydratesFromServer } from "./test-editor.ts";

afterEach(() => {
  cleanup();
  destroyAnnouncer();
  document.body.innerHTML = "";
});

function sampleDocument(): SerializedEditorState {
  const editor = createDocumentEditor();
  try {
    editor.update(
      () => {
        const root = $getRoot();
        root.clear();

        const p = $createParagraphNode();
        p.append($createTextNode("The quadratic formula "));
        p.append($createMathNode("\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}", false));
        p.append($createTextNode(" solves any "));
        const term = new TermNode({
          definition: "A polynomial equation of degree two.",
          gloss: "معادلة تربيعية",
        });
        term.append($createTextNode("quadratic"));
        p.append(term);
        p.append($createTextNode(" equation"));
        const fn = $createFootnoteNode("See chapter 3 for the derivation.");
        fn.setSource({
          kind: "book",
          style: "apa",
          authors: "Strang, Gilbert",
          title: "Introduction to Linear Algebra",
          container: "Wellesley-Cambridge Press",
          date: "2023",
          volume: "",
          issue: "",
          pages: "42-48",
          url: "",
        });
        p.append(fn);
        p.append($createTextNode("."));
        root.append(p);

        const disp = $createParagraphNode();
        disp.append($createMathNode("E = mc^2", true));
        root.append(disp);

        root.append(
          ChartBlock.$create({
            chart: {
              ...NEW_CHART,
              title: "Throughput",
              unit: { text: "ms", before: false },
            },
            size: "large",
          }),
        );

        root.append(
          GraphBlock.$create({
            graph: {
              ...NEW_GRAPH,
              title: "Parabola & line",
              functions: [
                { latex: "x^2 - 4", label: "f" },
                { latex: "2x + 1", label: "g" },
              ],
              points: [{ x: 0, y: -4, label: "V" }],
            },
            size: "medium",
          }),
        );

        const code = $createCodeNode("javascript");
        code.append($createTextNode("console.log(2 + 2);"));
        $setCodeRun(code, "run");
        root.append(code);

        root.append($createGlossaryNode());
        root.append($createBibliographyNode());
      },
      { discrete: true },
    );
    return editor.getEditorState().toJSON();
  } finally {
    editor.dispose();
  }
}

describe("Math extension", () => {
  it("formats LaTeX symbols, scripts, fractions, roots, and Arabic digits", () => {
    expect(formatLatexPreview("\\frac{1}{2} + \\sqrt{x^2} \\le \\infty")).toContain("√(x²)");
    expect(formatLatexPreview("x^2 + 3", true)).toContain("٣");
  });

  it("renders stacked fractions in MathText instead of literal ASCII (num)/(den)", () => {
    const { container, unmount } = render(() => (
      <RichTextRenderer value={markdownToDocument("$$\\Delta x = v_0 t + \\frac{1}{2} a t^2$$")} />
    ));
    try {
      const frac = container.querySelector('[data-slot="math-fraction"]');
      expect(frac).not.toBeNull();
      expect(frac?.querySelector('[data-slot="math-numerator"]')?.textContent).toBe("1");
      expect(frac?.querySelector('[data-slot="math-denominator"]')?.textContent).toBe("2");
      expect(container.querySelector('[data-slot="math-text"]')?.textContent).not.toContain(
        "(1)/(2)",
      );
    } finally {
      unmount();
    }
  });

  it("round-trips inline and display math through markdown", () => {
    const doc = markdownToDocument("Area is $\\pi r^2$ and $$a^2 + b^2 = c^2$$");
    const md = documentToMarkdown(doc);
    expect(md).toContain("$\\pi r^2$");
    expect(md).toContain("$$a^2 + b^2 = c^2$$");
  });
});

describe("Chart paste & formatting", () => {
  it("parses spreadsheet TSV grids including Arabic-Indic digits and decimals", () => {
    expect(gridOf("single cell")).toBeNull();
    expect(numberOf("١٬٢٣٤٫٥%")).toBe(1234.5);
    expect(numberOf("1,250.75")).toBe(1250.75);
    expect(numberOf("3,5")).toBe(3.5);
    expect(formatChartValue(42, "en-US", { text: "$", before: true })).toBe("$42");
    expect(formatChartValue(42, "en-US", { text: "ms", before: false })).toBe("42 ms");

    const grid = gridOf("\tNorth\tSouth\nJan\t10\t20\nFeb\t30\t40");
    expect(grid).not.toBeNull();
    const next = pasteIntoChart(NEW_CHART, grid!, { row: 1, column: 1 });
    expect(next.labels.slice(0, 2)).toEqual(["Jan", "Feb"]);
    expect(next.series.map((s) => s.name)).toEqual(["North", "South"]);
    expect(next.series[0]?.values.slice(0, 2)).toEqual([10, 30]);
    expect(next.series[1]?.values.slice(0, 2)).toEqual([20, 40]);
  });
});

describe("Graph function parser & geometry", () => {
  it("evaluates safe math expressions without eval and rejects invalid syntax", () => {
    const quad = functionOf("y = 2x^2 - 3x + 1");
    expect(quad).not.toBeNull();
    expect(quad!(2)).toBe(3);

    const trig = functionOf("\\sin(\\pi / 2) + \\sqrt{9}");
    expect(trig).not.toBeNull();
    expect(trig!(0)).toBeCloseTo(4, 6);

    const frac = functionOf("\\frac{1}{x}");
    expect(frac).not.toBeNull();
    expect(frac!(0)).toBeNull();
    expect(frac!(2)).toBe(0.5);

    expect(functionOf("window.alert(1)")).toBeNull();
    expect(functionOf("")).toBeNull();
  });

  it("computes grid lines, axes, curves, and filtered points", () => {
    const pic = graphPicture({
      title: "Test",
      functions: [{ latex: "x^2", label: "p" }],
      points: [
        { x: 2, y: 4, label: "A" },
        { x: 99, y: 99, label: "Outside" },
      ],
      x: { min: -5, max: 5 },
      y: { min: -5, max: 5 },
    });
    expect(pic.curves.length).toBe(1);
    expect(pic.xAxis).not.toBeNull();
    expect(pic.yAxis).not.toBeNull();
    expect(pic.points.length).toBe(1);
    expect(pic.points[0]?.label).toBe("A");
  });
});

describe("Glossary & bibliography engines", () => {
  it("deduplicates Arabic/Latin terms and sorts by locale", () => {
    expect(termKey("ألف")).toBe(termKey("الف"));
    const list = glossaryOf(
      [
        { words: "Zeta", definition: "Last letter" },
        { words: "alpha", definition: "First letter" },
        { words: "ALPHA", definition: "Duplicate ignored" },
        { words: "Empty", definition: "   " },
      ],
      "en",
    );
    expect(list.map((e) => e.words)).toEqual(["alpha", "Zeta"]);
  });

  it("formats APA, MLA, and Chicago citations and deduplicates bibliographies", () => {
    const apa: FootnoteSource = {
      kind: "book",
      style: "apa",
      authors: "Knuth, Donald",
      title: "The Art of Computer Programming",
      container: "Addison-Wesley",
      date: "1997",
      volume: "",
      issue: "",
      pages: "",
      url: "",
    };
    expect(sourceText(apa, "en")).toContain("Knuth, D. (1997).");
    expect(
      formatSource({ ...apa, style: "mla" }, "en")
        .map((r) => r.text)
        .join(""),
    ).toContain("Knuth, Donald.");
    expect(
      formatReference({ ...apa, style: "chicago" }, "en")
        .map((r) => r.text)
        .join(""),
    ).toContain("Knuth, Donald.");

    const bib = bibliographyOf([apa, { ...apa, pages: "12" }], "en");
    expect(bib?.style).toBe("apa");
    expect(bib?.entries.length).toBe(1);
  });

  it("wraps a text selection in a TermNode via $defineSelection", () => {
    const editor = createDocumentEditor();
    try {
      editor.update(
        () => {
          const root = $getRoot();
          root.clear();
          const p = $createParagraphNode();
          const t = $createTextNode("Hello inertia world");
          p.append(t);
          root.append(p);
          t.select(6, 13);
          const created = $defineSelection();
          expect(created).not.toBeNull();
          expect(created?.getTextContent()).toBe("inertia");
        },
        { discrete: true },
      );
    } finally {
      editor.dispose();
    }
  });
});

describe("Runnable code & continuous footnote rendering", () => {
  it("hands runnable code blocks to renderRunner and numbers footnotes from footnoteStart", () => {
    expect(runnableLanguage("python")).toBe(true);
    expect(runnableLanguage("sql")).toBe(false);

    const doc = sampleDocument();
    const { container, unmount } = render(() => (
      <RichTextRenderer
        value={doc}
        footnoteStart={4}
        extensions={[
          codeRunExtension({
            renderRunner: ({ code, language, mode }) => (
              <div data-slot="custom-runner" data-lang={language} data-mode={mode}>
                {code}
              </div>
            ),
          }),
        ]}
      />
    ));

    try {
      expect(container.querySelector('[data-slot="math-text"]')).not.toBeNull();
      expect(container.querySelector('[data-slot="editor-chart"]')).not.toBeNull();
      expect(container.querySelector('[data-slot="editor-graph"]')).not.toBeNull();
      expect(
        container.querySelector('[data-slot="custom-runner"]')?.getAttribute("data-mode"),
      ).toBe("run");
      expect(container.querySelector('[data-slot="editor-glossary"]')).not.toBeNull();
      expect(container.querySelector('[data-slot="glossary-entry"]')?.textContent).toContain(
        "quadratic",
      );
      expect(container.querySelector('[data-slot="editor-bibliography"]')).not.toBeNull();
      expect(container.querySelector('[data-slot="bibliography-entry"]')?.textContent).toContain(
        "Strang, G.",
      );
      expect(container.querySelector('[data-slot="footnote"] a')?.textContent).toBe("4");
      expect(container.querySelector('[data-slot="footnotes"] ol')?.getAttribute("start")).toBe(
        "4",
      );
    } finally {
      unmount();
    }
  });

  it("hydrates RichTextRenderer and BlockEditor with all generic blocks cleanly from SSR", async () => {
    const serialized = JSON.stringify(sampleDocument());
    const reader = await hydratesFromServer(
      "RichTextRenderer",
      `<RichTextRenderer value={${serialized}} />`,
    );
    try {
      expect(reader.container.querySelector('[data-slot="editor-chart"]')).not.toBeNull();
      expect(reader.container.querySelector('[data-slot="editor-graph"]')).not.toBeNull();
      expect(reader.container.querySelector('[data-slot="editor-glossary"]')).not.toBeNull();
      expect(reader.container.querySelector('[data-slot="editor-bibliography"]')).not.toBeNull();
    } finally {
      reader.dispose();
    }
    const editor = await hydratesFromServer(
      "BlockEditor",
      `<BlockEditor defaultValue={${serialized}} label="Generic blocks" />`,
    );
    editor.dispose();
  });
});
