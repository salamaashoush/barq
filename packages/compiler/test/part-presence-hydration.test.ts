import { describe, expect, test } from "bun:test";

import { compileSource, loadModule, type FixtureModule } from "./harness.ts";
import { census, host, reuse, shape, wire } from "./hydration.ts";

type Build = "production" | "development";
const BUILDS: readonly Build[] = ["production", "development"];

interface Page extends FixtureModule {
  set(next: unknown): void;
}

let serial = 0;

async function compile(source: string, server: Build, client: Build): Promise<[Page, Page]> {
  const tag = `part-presence-${serial++}`;
  const dom = compileSource(source, `${tag}.tsx`, {
    hydratable: true,
    dev: client === "development",
  });
  const ssr = compileSource(source, `${tag}.tsx`, {
    ssr: true,
    hydratable: true,
    dev: server === "development",
  });
  return [
    (await loadModule(ssr, `${tag}-ssr`)) as Page,
    (await loadModule(dom, `${tag}-dom`)) as Page,
  ];
}

interface Case {
  source: string;
  served: string;
  /** Each value `set` is given in turn after hydration, and the markup it leaves. */
  steps: [unknown, string][];
}

const CARD = `
  function Card(props) {
    const header = children(() => props.header);
    return (
      <section data-headed={header.isEmpty() ? "no" : "yes"}>
        <Show when={!header.isEmpty()}>
          <h2>{header()}</h2>
        </Show>
        <p>body</p>
      </section>
    );
  }`;

const CASES: Record<string, Case> = {
  "a part given conditionally, present on the server": {
    source: `
      import { Show, children, createSignal } from "@barqjs/core";
      const [x, setX] = createSignal(true);
      export const set = setX;
      ${CARD}
      export default function Page() {
        return <Card header={x() ? <b>title</b> : undefined} />;
      }`,
    served: '<section data-headed="yes"><h2><b>title</b></h2><p>body</p></section>',
    steps: [
      [false, '<section data-headed="no"><p>body</p></section>'],
      [true, '<section data-headed="yes"><h2><b>title</b></h2><p>body</p></section>'],
    ],
  },
  "a part given conditionally, absent on the server": {
    source: `
      import { Show, children, createSignal } from "@barqjs/core";
      const [x, setX] = createSignal(false);
      export const set = setX;
      ${CARD}
      export default function Page() {
        return <Card header={x() ? <b>title</b> : undefined} />;
      }`,
    served: '<section data-headed="no"><p>body</p></section>',
    steps: [[true, '<section data-headed="yes"><h2><b>title</b></h2><p>body</p></section>']],
  },
  "a part behind && whose falsy side still draws": {
    source: `
      import { Show, children, createSignal } from "@barqjs/core";
      const [x, setX] = createSignal(0);
      export const set = setX;
      ${CARD}
      export default function Page() {
        return <Card header={x() && <b>{x()}</b>} />;
      }`,
    served: '<section data-headed="yes"><h2>0</h2><p>body</p></section>',
    steps: [
      [3, '<section data-headed="yes"><h2><b>3</b></h2><p>body</p></section>'],
      [null, '<section data-headed="no"><p>body</p></section>'],
    ],
  },
  "a part forwarded through another component": {
    source: `
      import { Show, children, createSignal } from "@barqjs/core";
      const [x, setX] = createSignal(true);
      export const set = setX;
      ${CARD}
      function Frame(props) {
        return <article><Card header={props.title} /></article>;
      }
      export default function Page() {
        return <Frame title={x() ? <b>title</b> : null} />;
      }`,
    served:
      '<article><section data-headed="yes"><h2><b>title</b></h2><p>body</p></section></article>',
    steps: [
      [false, '<article><section data-headed="no"><p>body</p></section></article>'],
      [
        true,
        '<article><section data-headed="yes"><h2><b>title</b></h2><p>body</p></section></article>',
      ],
    ],
  },
  "children given conditionally": {
    source: `
      import { Show, children, createSignal } from "@barqjs/core";
      const [x, setX] = createSignal(true);
      export const set = setX;
      function Note(props) {
        const content = children(() => props.children);
        return (
          <div>
            <Show when={!content.isEmpty()}>
              <aside>{content()}</aside>
            </Show>
            <i>end</i>
          </div>
        );
      }
      export default function Page() {
        return <Note>{x() && <b>note</b>}</Note>;
      }`,
    served: "<div><aside><b>note</b></aside><i>end</i></div>",
    steps: [
      [false, "<div><i>end</i></div>"],
      [true, "<div><aside><b>note</b></aside><i>end</i></div>"],
    ],
  },
  "children chosen by a ternary that the compiler lowers to a branch": {
    source: `
      import { Show, children, createSignal } from "@barqjs/core";
      const [x, setX] = createSignal(true);
      export const set = setX;
      function Note(props) {
        const content = children(() => props.children);
        return (
          <div>
            <Show when={!content.isEmpty()}>
              <aside>{content()}</aside>
            </Show>
            <i>end</i>
          </div>
        );
      }
      export default function Page() {
        return <Note>{x() ? <b>note</b> : undefined}</Note>;
      }`,
    served: "<div><aside><b>note</b></aside><i>end</i></div>",
    steps: [
      [false, "<div><i>end</i></div>"],
      [true, "<div><aside><b>note</b></aside><i>end</i></div>"],
    ],
  },
};

describe("a part's presence is read without building it, so hydration claims in order", () => {
  for (const [name, { source, served, steps }] of Object.entries(CASES)) {
    for (const server of BUILDS) {
      for (const client of BUILDS) {
        test(`${name}: ${server} server, ${client} client`, async () => {
          const web = await import("@barqjs/web");
          const core = await import("@barqjs/core");
          const [ssr, dom] = await compile(source, server, client);
          const container = host(wire(ssr));
          const before = census(container);
          const dispose = web.hydrate(dom.default as never, container);
          try {
            const report = web.hydrate.report;
            expect({ recovered: report.recovered, mismatches: report.mismatches }).toEqual({
              recovered: false,
              mismatches: [],
            });
            expect(reuse(before, container).percent).toBe(100);
            expect(shape(container)).toBe(served);

            for (const [next, markup] of steps) {
              dom.set(next);
              core.flush();
              expect(shape(container)).toBe(markup);
            }
          } finally {
            dispose();
            container.remove();
          }
        });
      }
    }
  }
});

describe("the presence probe a Block carries", () => {
  const emitted = (value: string) =>
    compileSource(
      `import { createSignal } from "@barqjs/core";
       const [x] = createSignal(true);
       function label() { return "label"; }
       export const Page = () => <Card header={${value}} />;`,
      "probe.tsx",
    );

  test("is the choice with each construction replaced by a value that draws", () => {
    expect(emitted("x() ? <b>on</b> : undefined")).toContain("() => x() ? 1 : undefined)");
    expect(emitted("x() && <b>on</b>")).toContain("() => x() && 1)");
  });

  test("is left off where a leaf calls something that might build", () => {
    const code = emitted("x() ? label() : <b>off</b>");
    expect(code).toContain("_$block(() => x() ? label() :");
    expect(code).not.toContain("? label() : 1");
  });

  test("is left off a construction written directly", () => {
    expect(emitted("<b>on</b>")).not.toContain(", () =>");
  });
});
