import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  compileFixtureRaw,
  compileSourceRaw,
  listFixtures,
  nativeCompiler as native,
} from "./harness.ts";

const PACKAGE_ROOT = join(import.meta.dir, "..");

/** Two renderers that both claim `<mesh>`, which is what BARQ029 reports. */
const CONTESTED_MESH = ["@acme/scene/renderer", "@acme/other/renderer"].map((moduleSource) => ({
  tags: ["mesh"],
  target: "universal",
  moduleSource,
}));

interface Diagnostic {
  code?: string;
  severity: "note" | "warning" | "error";
  message: string;
  file: string;
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  pos: number;
  end: number;
  docs?: string;
}

interface Raw {
  code: string;
  warnings: string[];
  diagnostics: Diagnostic[];
  labels: { template: string; component?: string; line: number; column: number }[];
}

function diagnose(source: string, options: Record<string, unknown> = {}): Raw {
  return compileSourceRaw(source, "App.tsx", { dev: true, ...options }) as unknown as Raw;
}

function codes(raw: Raw): string[] {
  return raw.diagnostics.map((diagnostic) => diagnostic.code ?? "");
}

const COERCED =
  `import { createSignal } from "@barqjs/core";\n` +
  `const [count] = createSignal(0);\n` +
  "export const V = () => <p>{`total: ${count}`}</p>;\n";

describe("the diagnostic engine", () => {
  /**
   * The whole deliverable in one assertion: a code, a real severity, and a span
   * that is still a SPAN on this side of the napi boundary. A bare
   * `Array<string>` drops the byte offset Rollup's `position` wants at the
   * boundary, and with it every code frame, in any mode.
   */
  it("carries code, severity and a byte span across the napi boundary", () => {
    const raw = diagnose(COERCED);
    expect(codes(raw)).toEqual(["BARQ001"]);
    const [diagnostic] = raw.diagnostics;
    expect(diagnostic.severity).toBe("warning");
    expect(diagnostic.file).toBe("App.tsx");
    expect(diagnostic.line).toBe(3);
    expect(COERCED.slice(diagnostic.pos, diagnostic.end)).toBe("count");
    expect(diagnostic.docs).toEndWith("/docs/BARQ001.md");
    expect(raw.warnings[0]).toContain("BARQ001 warning:");
  });

  /**
   * The span crosses as an index into the JavaScript string. Above, every
   * character is one byte and one UTF-16 unit, so a byte offset passes; here an
   * accent, a dash and an emoji sit above the mistake, and a byte offset handed
   * to `this.warn` frames the wrong text.
   */
  it("carries an offset a JavaScript string can be sliced with", () => {
    const source = COERCED.replace(
      "const [count]",
      "// déjà vu — 😀 the frame must still land on the accessor\nconst [count]",
    );
    const [diagnostic] = diagnose(source).diagnostics;
    expect(diagnostic.code).toBe("BARQ001");
    expect(source.slice(diagnostic.pos, diagnostic.end)).toBe("count");
    expect(source.split("\n")[diagnostic.line - 1].slice(diagnostic.column - 1)).toStartWith(
      "count",
    );
  });

  it("is off by default and on in dev", () => {
    expect(compileSourceRaw(COERCED, "App.tsx").warnings).toEqual([]);
    expect(diagnose(COERCED, { dev: false, diagnostics: true }).diagnostics).toHaveLength(1);
  });

  /**
   * `` `${count}` `` and `-count` are the two cases NOTHING else in the
   * toolchain catches — `tsc --strict` reports zero errors on either. Both name
   * the symbol and print the fix.
   */
  it("names the symbol and prints the fix for the two cases nothing else catches", () => {
    for (const [expression, code] of [
      ["`${count}`", "BARQ001"],
      ["-count", "BARQ001"],
    ] as const) {
      const raw = diagnose(
        `import { createSignal } from "@barqjs/core";\n` +
          `const [count] = createSignal(0);\n` +
          `export const V = () => <p>{${expression}}</p>;\n`,
      );
      expect(codes(raw)).toEqual([code]);
      expect(raw.diagnostics[0].message).toContain("`count`");
      expect(raw.diagnostics[0].message).toContain("`count()`");
    }
  });

  /**
   * A function's own `length` is a member an accessor HAS, and the one a list
   * reads by mistake: `items.length` renders `0`.
   */
  it("reports `.length` read off an accessor, with what it really is", () => {
    const raw = diagnose(
      `import { createMemo, createSignal } from "@barqjs/core";\n` +
        `const [items] = createSignal(["salama"]);\n` +
        `const rows = createMemo(() => items());\n` +
        "export const V = () => <p>{items.length} {rows.length} {items().length}</p>;\n",
    );
    expect(codes(raw)).toEqual(["BARQ003", "BARQ003"]);
    expect(raw.diagnostics[0].message).toBe(
      "`items` is an accessor, so `.length` is the function's own parameter count, `0`, and not " +
        "the length of the value it returns. Call it first: `items().length`.",
    );
  });

  /** The framework's own idiom. A JSX arm here would fire on correct code. */
  it("says nothing about a bare accessor in a JSX hole or attribute", () => {
    const raw = diagnose(
      `import { createSignal } from "@barqjs/core";\n` +
        `const [count] = createSignal(0);\n` +
        "export const V = () => <div id={count}>{count}</div>;\n",
    );
    expect(raw.diagnostics).toEqual([]);

    // The positive control, in the same shape and the same file: without it,
    // this assertion cannot tell "the JSX arm is correctly absent" from "the
    // rule is switched off".
    const armed = diagnose(
      `import { createSignal } from "@barqjs/core";\n` +
        `const [count] = createSignal(0);\n` +
        "export const V = () => <div id={count}>{`${count}`}</div>;\n",
    );
    expect(codes(armed)).toEqual(["BARQ001"]);
  });

  it("silences a diagnostic per code and per span, and reports a stale directive", () => {
    const silenced = COERCED.replace(
      "export const V",
      "// barq-ignore-next-line BARQ001 (this panel wants the source text)\nexport const V",
    );
    expect(diagnose(silenced).diagnostics).toEqual([]);

    // A directive naming a different code silences nothing — naming the code is
    // what stops one suppression swallowing an unrelated diagnostic.
    expect(codes(diagnose(silenced.replace("BARQ001", "BARQ002")))).toEqual(["BARQ008", "BARQ001"]);

    // Unused: reported, at warning level, even with defaultCategory error.
    const stale =
      "// barq-ignore-next-line BARQ001 (nothing reports this now)\nexport const V = () => <p>ok</p>;\n";
    const raw = diagnose(stale, { defaultCategory: "error" });
    expect(codes(raw)).toEqual(["BARQ008"]);
    expect(raw.diagnostics[0].severity).toBe("warning");
  });

  it("resolves severity from one shared map", () => {
    expect(diagnose(COERCED, { checks: [["BARQ001", "suppress"]] }).diagnostics).toEqual([]);
    expect(diagnose(COERCED, { checks: [["BARQ001", "note"]] }).diagnostics[0].severity).toBe(
      "note",
    );
    expect(diagnose(COERCED, { defaultCategory: "error" }).diagnostics[0].severity).toBe("error");
    // An unreadable entry is reported rather than guessed at.
    expect(diagnose(COERCED, { checks: [["BARQ999", "warning"]] }).warnings.join("\n")).toContain(
      "BARQ999",
    );
  });

  it("emits nothing coded for vendored or generated code", () => {
    for (const file of ["/x/node_modules/y/a.tsx", "virtual:barq.tsx"]) {
      const raw = compileSourceRaw(COERCED, file, { dev: true }) as unknown as Raw;
      expect(raw.diagnostics).toEqual([]);
    }
    // The identical source under a path the author owns DOES report, which is
    // what makes the three silences above a measurement.
    const owned = compileSourceRaw(COERCED, "/x/src/a.tsx", { dev: true }) as unknown as Raw;
    expect(codes(owned)).toEqual(["BARQ001"]);
  });

  it("labels every hoisted template with its component and source position", () => {
    const raw = diagnose(
      'function Chip(props) { return <b class="c">{props.text}</b>; }\n' +
        "export default function Page() {\n" +
        '  return <div class="page"><Chip text="a"/></div>;\n' +
        "}\n",
    );
    expect(raw.labels.map((label) => label.component).toSorted()).toEqual(["Chip", "Page"]);
    for (const label of raw.labels) {
      expect(raw.code).toContain(label.template);
      expect(label.line).toBeGreaterThan(0);
    }
    expect((compileSourceRaw(COERCED, "App.tsx") as unknown as Raw).labels).toEqual([]);
  });

  /**
   * Codes are a public API — an ignore comment in user code is a call into this
   * table. Svelte 5 renamed every code and silently invalidated every
   * `svelte-ignore` in every codebase (sveltejs/svelte#11414). That each page
   * exists and the index lists it is `every_code_has_a_docs_page_and_the_index_lists_it`
   * in `src/compile.rs`.
   */
  it("publishes one code table, each code with a docs URL", () => {
    const table = native.diagnosticCodes();
    expect(table.length).toBeGreaterThan(0);
    for (const entry of table) {
      expect(entry.code).toMatch(/^BARQ\d{3}$/);
      // `off` is a design rule's, which reports only once `checks` names it.
      expect(["note", "warning", "error", "off"]).toContain(entry.level);
      // The consumer is handed a URL — a package-relative path resolves from
      // nowhere once the package is installed — and the page it names ships
      // inside the package at the same trailing path.
      expect(entry.docs).toStartWith("https://");
      expect(entry.docs).toEndWith(`/docs/${entry.code}.md`);
    }
    expect(new Set(table.map((entry) => entry.code)).size).toBe(table.length);
  });

  /**
   * A code nothing can produce is a ghost in a published API: `barq-ignore-next-line
   * BARQ006` went on parsing, went on suppressing nothing, and went on being
   * advertised by `diagnosticCodes()` for a rule the compiler had stopped
   * emitting. BARQ006 is how that was found: the getters its premise was about
   * were deleted, and only a plugin test that used it as a PROBE noticed. This is the assertion that would have noticed instead.
   *
   * One source per advertised code, each of which must produce exactly that
   * code. A code with no source here fails the first expectation, so silencing
   * a rule without deleting its variant is a red test rather than a ghost.
   */
  it("every advertised code is reachable from some input", () => {
    type Reachable = string | { source: string; options: Record<string, unknown> };
    const reachable: Record<string, Reachable> = {
      BARQ001:
        `import { createSignal } from "@barqjs/core";\n` +
        `const [count] = createSignal(0);\n` +
        "export const V = () => <p>{`total: ${count}`}</p>;\n",
      BARQ002:
        `import { createSignal } from "@barqjs/core";\n` +
        `const [on] = createSignal(false);\n` +
        'export const V = () => <p>{on ? "y" : "n"}</p>;\n',
      BARQ003:
        `import { createSignal } from "@barqjs/core";\n` +
        `const [user] = createSignal({ email: \"a\" });\n` +
        "export const V = () => <p>{user.email}</p>;\n",
      BARQ004:
        `import { For, useStore } from "@barqjs/core";\n` +
        `const [state] = useStore({ rows: [] });\n` +
        "export const V = () => <For each={state.rows}>{({ name }) => <li>{name}</li>}</For>;\n",
      BARQ008:
        "// barq-ignore-next-line BARQ001 (nothing reports this here)\n" +
        "export const V = () => <p>ok</p>;\n",
      BARQ009: "// barq-ignore-next-line\nexport const V = () => <p>ok</p>;\n",
      BARQ010:
        "function Sink(props) { return <div title={props.children} />; }\n" +
        "export const V = () => <Sink><b>x</b></Sink>;\n",
      BARQ011:
        `import { For, createSignal } from "@barqjs/core";\n` +
        "const [rows] = createSignal([]);\n" +
        "export const V = () =>\n" +
        "  <For each={rows} keyed={false}>{(row) => <li><input value={row()} /></li>}</For>;\n",
      BARQ012:
        `import { createServerFn } from "@barqjs/start";\n` +
        "export const save = createServerFn().handler(async () => 1);\n" +
        "export const V = () => <p>ok</p>;\n",
      // The only code so far that needs an OPTION to be reachable at all: the
      // route set is a whole-project fact, and absent it the check is off by
      // design so a project without a table is never warned.
      BARQ013: {
        source:
          `import { Link } from "@barqjs/router";\n` +
          `export const V = () => <Link to="/user/7">go</Link>;\n`,
        options: { routes: ["/", "/users/$id"] },
      },
      BARQ014:
        `import { css } from "@barqjs/css";\n` +
        "export const card = css`$brand: red; color: $brand`;\n",
      BARQ015:
        `import { css } from "@barqjs/css";\n` +
        "export const card = (bg) => css`background: ${bg}`;\n",
      BARQ016:
        `import { atoms } from "@barqjs/css";\n` +
        `export const cls = (x, y) =>\n` +
        `  atoms({ color: "red" }, x && { color: "blue" }, y && { padding: 8 });\n`,
      // A spread the compiler cannot see through, so the fold gives up and the
      // runtime does the work instead — `css.rs`'s own `atoms(...rest)` case.
      BARQ017:
        `import { atoms } from "@barqjs/css";\n` + `export const cls = (rest) => atoms(...rest);\n`,
      BARQ018:
        `import { createSignal } from "@barqjs/core";\n` +
        "const [on] = createSignal(false);\n" +
        "export function V() {\n  if (on()) return <p>on</p>;\n  return <p>off</p>;\n}\n",
      BARQ019:
        `import { createSignal } from "@barqjs/core";\n` +
        "export function V() {\n  const [n, setN] = createSignal(0);\n  setN(1);\n  return <p>{n()}</p>;\n}\n",
      BARQ020:
        `import { createStore } from "@barqjs/core";\n` +
        "const [state] = createStore({ n: 0 });\n" +
        "export function V() {\n  const { n } = state;\n  return <p>{n}</p>;\n}\n",
      BARQ021:
        `import { createMemo, createSignal } from "@barqjs/core";\n` +
        'const [unit] = createSignal("kg");\n' +
        "export const w = createMemo(async () => (await Promise.resolve(1)) + unit());\n",
      BARQ022:
        `import { createContext } from "@barqjs/core";\n` +
        'const Theme = createContext("light");\n' +
        'export const V = (props) => <Theme.Provider value="dark">{props.children}</Theme.Provider>;\n',
      BARQ023:
        `import { createSignal } from "@barqjs/core";\n` +
        "const [on] = createSignal(false);\n" +
        "export const V = () => <p classList={{ on: on() }} />;\n",
      BARQ024: 'export const V = () => <p attr:title="salama" />;\n',
      BARQ025:
        `import { Dynamic } from "@barqjs/core";\n` +
        'export const V = () => <Dynamic component="p">salama</Dynamic>;\n',
      BARQ026: "export const V = () => <p>Hello <div>salama</div></p>;\n",
      // The two that a custom renderer's target makes reachable.
      BARQ027: {
        source: "export const V = (props) => <input bind:value={props.pair} />;\n",
        options: { target: "universal", moduleSource: "./renderer.ts" },
      },
      BARQ028: {
        source: "export const V = () => <p>salama</p>;\n",
        options: { target: "universal", moduleSource: "./renderer.ts", ssr: true },
      },
      BARQ029: {
        source: "export const V = () => <mesh />;\n",
        options: { intrinsics: CONTESTED_MESH },
      },
      BARQ030:
        "export const V = (props) => {\n  props.count = 1;\n  return <p>{props.count}</p>;\n};\n",
      BARQ031: 'export const V = ({ user: { name = "guest" } }) => <p>{name}</p>;\n',
      BARQ032:
        'import { atoms } from "@barqjs/css";\nexport const c = atoms({ border: "1px solid gray" }, { borderColor: "red" });\n',
      BARQ033:
        'import { atoms } from "@barqjs/css";\nexport const c = atoms({ color: { ":hover": "blue", "[data-active]": "red" } });\n',
      BARQ034: 'export const V = ({ as: Tag = "div" }) => <Tag />;\n',
      BARQ035:
        `import { createSignal } from "@barqjs/core";\n` +
        `const [items] = createSignal(["a"]);\n` +
        `export const V = () => <div>{items().length && <b>{items().length}</b>}</div>;\n`,
      // The design rules, which a project turns on by naming them.
      BARQ036: {
        source: 'export const V = () => <p style={{ padding: "8px" }}>salama</p>;\n',
        options: { checks: [["BARQ036", "warning"]] },
      },
      BARQ037: {
        source:
          'import { atoms } from "@barqjs/css";\nexport const c = atoms({ fontSize: "13px" });\n',
        options: { checks: [["BARQ037", "warning"]] },
      },
      BARQ038: {
        source:
          'import { atoms } from "@barqjs/css";\nexport const c = atoms({ color: "#333" });\n',
        options: { checks: [["BARQ038", "warning"]] },
      },
      BARQ039: {
        source: "export const V = () => <button>salama</button>;\n",
        options: { checks: [["BARQ039", "warning"]] },
      },
    };

    const advertised = native
      .diagnosticCodes()
      .map((entry) => entry.code)
      .sort();
    expect(
      advertised.filter((code) => reachable[code] === undefined),
      "an advertised code with no input that produces it",
    ).toEqual([]);
    expect(
      Object.keys(reachable)
        .filter((code) => !advertised.includes(code))
        .sort(),
      "a source for a code the table no longer advertises",
    ).toEqual([]);

    for (const code of advertised) {
      const entry = reachable[code]!;
      const source = typeof entry === "string" ? entry : entry.source;
      const options = typeof entry === "string" ? {} : entry.options;
      expect(codes(diagnose(source, options)), `${code} is unreachable`).toContain(code);
    }
  });

  /**
   * Precision, measured against the whole corpus rather than asserted. One hit,
   * and it is known: `diagnostic-accessor-coercion` is the positive fixture,
   * added for this.
   *
   * D1 fires on ZERO of the 116 fixtures that predate it, and on zero of the 71
   * real `.ts`/`.tsx` files in this repo's own packages beyond the four genuine
   * bugs recorded in `docs/BARQ001.md`'s own measurement.
   */
  it("fires on exactly one fixture in the corpus, and it is documented", () => {
    const hits: string[] = [];
    for (const name of listFixtures()) {
      const raw = compileFixtureRaw(name, { dev: true }) as unknown as Raw;
      for (const diagnostic of raw.diagnostics) hits.push(`${name}:${diagnostic.code}`);
    }
    expect(hits).toEqual(["diagnostic-accessor-coercion:BARQ001"]);
  });

  /**
   * C5.1 item 1 at the slots the compiler knows most precisely. `each`, `when`
   * and `target` are Cell arguments of the primitive the construct lowers to,
   * exactly as an attribute on an intrinsic element is, and the runtime answers
   * a Block in one with the same `ScopeMissingError` — so a compile-time fact
   * would otherwise be discovered at run time.
   *
   * The bounds are asserted beside them, because C5.1 states them and a bound
   * nothing measures drifts: a spread ends the chain, a Block slot (`children`)
   * is not one, and a value aliased through a local is invisible to the pass.
   */
  it("names a Block forwarded into a flow construct's Cell slot", () => {
    const each =
      'import { For } from "@barqjs/core";\n' +
      "function Rows(props) { return <For each={props.thing}>{(row) => <li>{row}</li>}</For>; }\n" +
      "export const V = () => <Rows thing={<b>x</b>} />;\n";
    const raw = diagnose(each);
    expect(codes(raw)).toContain("BARQ010");
    const named = raw.diagnostics.find((entry) => entry.code === "BARQ010")!;
    expect(named.message).toContain("`Rows` reads `props.thing` as the list a `<For>`");
    expect(named.message).not.toContain("attribute of an element");

    const when =
      'import { Show } from "@barqjs/core";\n' +
      "function Gate(props) { return <Show when={props.thing}>ok</Show>; }\n" +
      "export const V = () => <Gate thing={<b>x</b>} />;\n";
    expect(codes(diagnose(when))).toContain("BARQ010");

    const target =
      'import { Portal } from "@barqjs/web";\n' +
      "function Away(props) { return <Portal mount={props.thing}>ok</Portal>; }\n" +
      "export const V = () => <Away thing={<b>x</b>} />;\n";
    expect(codes(diagnose(target))).toContain("BARQ010");

    // A BLOCK slot on the same construct is not a Cell slot and must stay
    // silent: `fallback` is built, not read.
    const fallback =
      'import { For } from "@barqjs/core";\n' +
      "function Rows(props) { return <For each={[]} fallback={props.thing}>{(row) => <li>{row}</li>}</For>; }\n" +
      "export const V = () => <Rows thing={<b>x</b>} />;\n";
    expect(codes(diagnose(fallback))).not.toContain("BARQ010");

    // C5.1's declared bound, measured rather than assumed: a spread names no
    // key, so it ends the fixpoint's chain. Item 2 still fires at run time.
    const spread =
      'import { For } from "@barqjs/core";\n' +
      "function Rows(props) { return <For each={props.thing}>{(row) => <li>{row}</li>}</For>; }\n" +
      "export const V = () => <Rows {...{ thing: <b>x</b> }} />;\n";
    expect(codes(diagnose(spread))).not.toContain("BARQ010");
  });

  /**
   * A `barq-ignore` must never influence codegen. The React Compiler treated the
   * mere PRESENCE of an `eslint-disable` as grounds to bail out of optimising a
   * component (facebook/react#34261).
   */
  it("cannot change the emitted code", () => {
    const plain = 'export const V = () => <p class="a">x</p>;\n';
    const ignored = `// barq-ignore-next-line BARQ001 (must change nothing)\n${plain}`;
    const stripped = diagnose(ignored)
      .code.split("\n")
      .filter((line) => !line.includes("barq-ignore"))
      .join("\n");
    expect(stripped.trim()).toBe(diagnose(plain).code.trim());

    // The positive control: on a module the directive really does silence, the
    // emitted bytes are still the ones the un-suppressed module produces. A
    // directive that silenced nothing would satisfy the assertion above on its
    // own.
    const silenced = COERCED.replace(
      "export const V",
      "// barq-ignore-next-line BARQ001 (this panel wants the source text)\nexport const V",
    );
    const suppressed = diagnose(silenced);
    expect(suppressed.diagnostics).toEqual([]);
    expect(codes(diagnose(COERCED))).toEqual(["BARQ001"]);
    expect(
      suppressed.code
        .split("\n")
        .filter((line) => !line.includes("barq-ignore"))
        .join("\n")
        .trim(),
    ).toBe(diagnose(COERCED).code.trim());
  });
});

/**
 * A docs page is the second half of a message, and it rots the same way: the
 * example stops raising the code, or the fix it prints stops compiling. Every
 * page is therefore run. The quoted message has to be the one the failing
 * example produces, the failing example has to raise its code and nothing
 * else, and the fixed and silenced examples have to compile clean.
 */
describe("the docs pages", () => {
  const PAGE_OPTIONS: Record<string, Record<string, unknown>> = {
    BARQ013: { routes: ["/", "/users", "/users/$id"] },
    BARQ027: { target: "universal", moduleSource: "./renderer.ts" },
    BARQ028: { target: "universal", moduleSource: "./renderer.ts", ssr: true },
    BARQ029: { intrinsics: CONTESTED_MESH },
    BARQ036: { checks: [["BARQ036", "warning"]] },
    BARQ037: { checks: [["BARQ037", "warning"]] },
    BARQ038: { checks: [["BARQ038", "warning"]] },
    BARQ039: { checks: [["BARQ039", "warning"]] },
  };

  /**
   * A code about the options a module is compiled with is fixed by changing
   * them, so its fixed example is compiled with the corrected ones.
   */
  const FIXED_OPTIONS: Record<string, Record<string, unknown>> = {
    BARQ028: { target: "universal", moduleSource: "./renderer.ts" },
    BARQ029: { intrinsics: CONTESTED_MESH.slice(0, 1) },
  };

  function section(page: string, heading: string): string | undefined {
    const start = page.indexOf(`\n## ${heading}\n`);
    if (start === -1) return undefined;
    const from = start + heading.length + 5;
    const next = page.indexOf("\n## ", from);
    return page.slice(from, next === -1 ? undefined : next);
  }

  function fences(body: string): string[] {
    return [...body.matchAll(/```[a-z]*\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
  }

  function quoted(body: string): string {
    return body
      .split("\n")
      .filter((line) => line.startsWith("> "))
      .map((line) => line.slice(2))
      .join(" ");
  }

  for (const entry of native.diagnosticCodes()) {
    const { code } = entry;
    const options = PAGE_OPTIONS[code] ?? {};

    it(`${code}: the page's examples do what the page says`, () => {
      const page = readFileSync(join(PACKAGE_ROOT, "docs", `${code}.md`), "utf8");
      expect(page.split("\n")[0]).toBe(`# ${code}: ${entry.summary}`);
      expect(section(page, "Why this rule exists"), "a why section").toBeDefined();

      const failing = fences(section(page, "Failing example") ?? "");
      expect(failing.length, "a failing example").toBeGreaterThan(0);
      for (const source of failing) {
        expect(codes(diagnose(source, options)), source).toEqual([code]);
      }
      const [first] = failing;
      expect(quoted(section(page, "Message") ?? "")).toBe(
        diagnose(first!, options).diagnostics[0]!.message,
      );

      const fixed = fences(section(page, "Fixed example") ?? "");
      expect(fixed.length, "a fixed example").toBeGreaterThan(0);
      for (const source of fixed) {
        expect(codes(diagnose(source, FIXED_OPTIONS[code] ?? options)), source).toEqual([]);
      }

      const silenced = section(page, "Silencing one line");
      if (silenced === undefined) {
        expect(section(page, "Turning it off"), "a way to silence it").toBeDefined();
        return;
      }
      const ignored = fences(silenced);
      expect(ignored.length, "a silenced example").toBeGreaterThan(0);
      for (const source of ignored) {
        expect(source).toContain(`barq-ignore-next-line ${code} (`);
        expect(codes(diagnose(source, options)), source).toEqual([]);
      }
    });
  }
});

/**
 * The design rules are an application's to turn on: a design system's own
 * packages are made of the literals and elements they report, so a code table
 * default, `defaultCategory` or `strictCss` reaching them would put every
 * `<button>` in `@barqjs/ui` on the overlay.
 */
describe("the design rules", () => {
  const source =
    'import { atoms } from "@barqjs/css";\n' +
    'export const c = atoms({ fontSize: "13px", color: "red" });\n' +
    'export const V = () => <button style={{ padding: "8px" }}>salama</button>;\n';
  const design = ["BARQ036", "BARQ037", "BARQ038", "BARQ039"];

  it("report nothing until a project names them", () => {
    expect(codes(diagnose(source)).filter((code) => design.includes(code))).toEqual([]);
    const loud = diagnose(source, { defaultCategory: "error", strictCss: true });
    expect(codes(loud).filter((code) => design.includes(code))).toEqual([]);
  });

  it("report at the level a project names", () => {
    const named = diagnose(source, {
      checks: design.map((code) => [code, "error"]),
    });
    expect(
      named.diagnostics
        .filter((entry) => design.includes(entry.code ?? ""))
        .map((entry) => `${entry.code} ${entry.severity}`)
        .sort(),
    ).toEqual(["BARQ036 error", "BARQ037 error", "BARQ038 error", "BARQ039 error"]);
  });
});

/**
 * BARQ013's precision, which is the whole of whether it is usable.
 *
 * A link check that guesses is a link check people turn off, so every case it
 * declines is as load-bearing as the one it fires on — and each is here rather
 * than described in the docs page alone.
 */
describe("BARQ013 — `<Link to>` against the route table", () => {
  const routes = ["/", "/users/$id", "/files/$"];
  const link = (to: string, from = "@barqjs/router", name = "Link") =>
    `import { ${name} } from "${from}";\n` +
    `export const V = () => <${name} to=${to}>go</${name}>;\n`;

  const fires = (source: string, options: Record<string, unknown> = { routes }) =>
    codes(diagnose(source, options)).includes("BARQ013");

  it("fires on a literal no route matches", () => {
    expect(fires(link('"/user/7"'))).toBe(true);
  });

  it("is quiet on one that matches, including the pattern itself", () => {
    // `<Link to="/users/$id" params={{ id }}>` is the checked form, so the
    // pattern has to match itself or the good shape warns.
    expect(fires(link('"/users/7"'))).toBe(false);
    expect(fires(link('"/users/$id"'))).toBe(false);
    expect(fires(link('"/files/a/b"'))).toBe(false);
  });

  it("checks NavLink, and an aliased import", () => {
    expect(fires(link('"/nope"', "@barqjs/router", "NavLink"))).toBe(true);
    expect(
      fires(
        `import { Link as Anchor } from "@barqjs/router";\n` +
          `export const V = () => <Anchor to="/nope">go</Anchor>;\n`,
      ),
    ).toBe(true);
  });

  it("does NOT check someone else's component named Link", () => {
    // Resolution is by `SymbolId` against `routerSource`, not by name.
    expect(fires(link('"/nope"', "./my-link.ts"))).toBe(false);
  });

  it("declines what it cannot know", () => {
    // A value, a relative path, something that leaves the app.
    expect(
      fires(
        `import { Link } from "@barqjs/router";\n` +
          `const p = "/nope";\n` +
          `export const V = () => <Link to={p}>go</Link>;\n`,
      ),
    ).toBe(false);
    expect(fires(link('"edit"'))).toBe(false);
    expect(fires(link('"https://x.com/nope"'))).toBe(false);
    expect(fires(link('"#top"'))).toBe(false);
  });

  it("is off entirely without a route table", () => {
    // A project with a hand-written table and no build integration must never
    // be warned about every link it writes.
    expect(fires(link('"/nope"'), {})).toBe(false);
  });

  it("runs without `dev`, so it can fail a build", () => {
    // `bind`'s rules are gated on `diagnostics`, which defaults to `dev`. This
    // one is raised from the driver precisely so CI sees it.
    expect(codes(compileSourceRaw(link('"/nope"'), "App.tsx", { routes }) as never)).toContain(
      "BARQ013",
    );
  });
});
