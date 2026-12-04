import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { flush } from "@barqjs/core";
import { ariaViolations, render, screen, tick, user } from "@barqjs/testing";

import {
  type InspectedValue,
  inspectJson,
  inspectJsonText,
  inspectedJson,
  inspectedPath,
  inspectedSummary,
} from "./inspected.ts";
import { ValueInspector } from "./value-inspector.tsx";

const written: string[] = [];
const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");

beforeEach(() => {
  written.length = 0;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: {
      writeText: (text: string): Promise<void> => {
        written.push(text);
        return Promise.resolve();
      },
    },
  });
});

afterEach(() => {
  if (original === undefined) {
    Reflect.deleteProperty(navigator, "clipboard");
  } else {
    Object.defineProperty(navigator, "clipboard", original);
  }
});

const account: InspectedValue = {
  kind: "object",
  entries: [
    { key: "balance", value: { kind: "decimal", value: "1.000000000001" } },
    { key: "count", value: { kind: "integer", value: 12345678901234567890123n } },
    {
      key: "guard",
      value: {
        kind: "object",
        tag: "KeySet",
        entries: [
          { key: "keys", value: { kind: "list", items: [{ kind: "string", value: "ab12" }] } },
          { key: "pred", value: { kind: "string", value: "keys-all" } },
        ],
      },
    },
    { key: "since", value: { kind: "time", value: "2024-01-01T00:00:00Z" } },
    { key: "active", value: { kind: "boolean", value: true } },
    { key: "note", value: { kind: "string", value: "x".repeat(30) } },
    { key: "a key", value: { kind: "null" } },
  ],
};

function rows(): string[] {
  return screen.getAllByRole("row").map((row) => row.textContent ?? "");
}

async function settle(): Promise<void> {
  flush();
  await tick();
  flush();
}

describe("ValueInspector", () => {
  test("opens the first level, folds the rest, and keeps every number exact", async () => {
    render(() => <ValueInspector aria-label="Result" value={account} name="row" />);
    await settle();
    const shown = rows();
    expect(shown[0]).toContain("row");
    expect(shown[0]).toContain("7 fields");
    expect(shown.some((r) => r.includes("balance:1.000000000001"))).toBe(true);
    expect(shown.some((r) => r.includes("count:12345678901234567890123"))).toBe(true);
    expect(shown.some((r) => r.includes("guard:KeySet2 fields"))).toBe(true);
    expect(shown.some((r) => r.includes("keys:"))).toBe(false);
    expect(await ariaViolations(document.body)).toEqual([]);

    const guard = screen.getByRole("row", { name: "guard" });
    await user.click(guard.querySelector("[data-slot=value-inspector-expand]") as HTMLElement);
    await settle();
    expect(rows().some((r) => r.includes("keys:1 item"))).toBe(true);
  });

  test("cuts a long string until Enter or its button shows the rest", async () => {
    render(() => <ValueInspector aria-label="Result" value={account} truncateAt={10} />);
    await settle();
    const note = screen.getByRole("row", { name: "note" });
    expect(note.textContent).toContain(`"${"x".repeat(10)}…"`);
    expect(note.textContent).toContain("Show all 30 characters");

    note.focus();
    await user.keyboard("{Enter}");
    await settle();
    expect(screen.getByRole("row", { name: "note" }).textContent).toContain(`"${"x".repeat(30)}"`);

    const less = screen.getByRole("button", { name: "Show less" });
    await user.click(less);
    await settle();
    expect(screen.getByRole("row", { name: "note" }).textContent).toContain("Show all");
  });

  test("copies a value and its path from the keyboard and the row's buttons", async () => {
    render(() => <ValueInspector aria-label="Result" value={account} name="row" />);
    await settle();
    const count = screen.getByRole("row", { name: "count" });
    count.focus();
    user.keyboard("c", { ctrlKey: true });
    await settle();
    expect(written.at(-1)).toBe("12345678901234567890123");
    expect(screen.getByRole("status").textContent).toBe("Copied");

    user.keyboard("c", { ctrlKey: true, shiftKey: true });
    await settle();
    expect(written.at(-1)).toBe("row.count");

    const odd = screen.getByRole("row", { name: "a key" });
    await user.click(odd.querySelector('[aria-label="Copy path"]') as HTMLElement);
    await settle();
    expect(written.at(-1)).toBe('row["a key"]');

    const guard = screen.getByRole("row", { name: "guard" });
    await user.click(guard.querySelector('[aria-label="Copy value"]') as HTMLElement);
    await settle();
    expect(written.at(-1)).toBe('{"keys":["ab12"],"pred":"keys-all"}');
  });

  test("writes JSON with exact numbers and paths a reader can paste", () => {
    expect(inspectedJson(account)).toBe(
      '{"balance":1.000000000001,"count":12345678901234567890123,"guard":{"keys":["ab12"],"pred":"keys-all"},"since":"2024-01-01T00:00:00Z","active":true,"note":"' +
        "x".repeat(30) +
        '","a key":null}',
    );
    expect(inspectedPath("value", ["accounts", 0, "my-key"])).toBe('value.accounts[0]["my-key"]');
  });

  test("a value formatted by the caller is what the clipboard gets", async () => {
    render(() => (
      <ValueInspector
        aria-label="Result"
        value={{ kind: "decimal", value: "2.5" }}
        formatValue={(v) => (v.kind === "decimal" ? `${v.value}0` : "")}
      />
    ));
    await settle();
    screen.getByRole("row", { name: "value" }).focus();
    user.keyboard("c", { metaKey: true });
    await settle();
    expect(written).toEqual(["2.50"]);
  });
});

interface ShownRow {
  text: string;
  change: string | null;
}

function changeRows(): ShownRow[] {
  return screen.getAllByRole("row").map((row) => ({
    text: row.querySelector("[data-slot=value-inspector-content]")?.textContent ?? "",
    change: row.getAttribute("data-change"),
  }));
}

describe("ValueInspector from JSON, bytes and a change", () => {
  test("inspectJson keeps integers whole and reads bytes and dates", () => {
    expect(
      inspectJson({
        n: 1,
        big: 2n ** 70n,
        d: 1.5,
        s: "x",
        b: new Uint8Array([1, 255]),
        at: new Date(0),
      }),
    ).toEqual({
      kind: "object",
      entries: [
        { key: "n", value: { kind: "integer", value: 1n } },
        { key: "big", value: { kind: "integer", value: 2n ** 70n } },
        { key: "d", value: { kind: "decimal", value: "1.5" } },
        { key: "s", value: { kind: "string", value: "x" } },
        { key: "b", value: { kind: "bytes", value: new Uint8Array([1, 255]) } },
        { key: "at", value: { kind: "time", value: "1970-01-01T00:00:00.000Z" } },
      ],
    });
  });

  test("inspectJsonText reads numbers by their digits", () => {
    expect(
      inspectJsonText('{"supply": 123456789012345678901, "rate": 1.10, "ok": [true, null]}'),
    ).toEqual({
      kind: "object",
      entries: [
        { key: "supply", value: { kind: "integer", value: 123456789012345678901n } },
        { key: "rate", value: { kind: "decimal", value: "1.10" } },
        {
          key: "ok",
          value: { kind: "list", items: [{ kind: "boolean", value: true }, { kind: "null" }] },
        },
      ],
    });
  });

  test("bytes show as shortened hex with their length, copy whole, and open to what they decode to", async () => {
    const bytes = new Uint8Array(32).map((_, i) => i);
    render(() => (
      <ValueInspector
        aria-label="Key"
        value={{ kind: "bytes", value: bytes, decoded: { kind: "string", value: "k:00" } }}
      />
    ));
    flush();
    const [top, decoded] = changeRows();
    expect(top?.text).toBe("value0x00010203…1b1c1d1e1f32 bytes");
    expect(decoded?.text).toBe('decoded:"k:00"');
    expect(inspectedJson({ kind: "bytes", value: new Uint8Array([10, 11]) })).toBe('"0x0a0b"');
    await user.click(screen.getAllByRole("button", { name: "Copy value" })[0] as HTMLElement);
    await tick();
    expect(written[0]).toBe(
      JSON.stringify(`0x${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`),
    );
  });

  test("compare marks what was added, removed and changed, says what it was, and opens to it", async () => {
    const before: InspectedValue = {
      kind: "object",
      entries: [
        { key: "count", value: { kind: "integer", value: 1n } },
        { key: "owner", value: { kind: "string", value: "alice" } },
        {
          key: "ledger",
          value: {
            kind: "object",
            entries: [{ key: "spent", value: { kind: "boolean", value: false } }],
          },
        },
      ],
    };
    const after: InspectedValue = {
      kind: "object",
      entries: [
        { key: "count", value: { kind: "integer", value: 2n } },
        {
          key: "ledger",
          value: {
            kind: "object",
            entries: [
              { key: "spent", value: { kind: "boolean", value: true } },
              { key: "nonce", value: { kind: "integer", value: 7n } },
            ],
          },
        },
      ],
    };
    render(() => (
      <ValueInspector aria-label="State" value={after} compare={before} openLevels={0} />
    ));
    flush();
    expect(changeRows()).toEqual([
      { text: "value2 fields", change: null },
      { text: "count:2was 1Changed", change: "changed" },
      { text: "ledger:2 fields", change: null },
      { text: "spent:truewas falseChanged", change: "changed" },
      { text: "nonce:7Added", change: "added" },
      { text: 'owner:"alice"Removed', change: "removed" },
    ]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });
});

describe("ValueInspector with JavaScript's values", () => {
  test("inspectJson reads undefined, symbols, functions, errors, maps, sets and cycles", () => {
    const cycle: Record<string, unknown> = { name: "loop" };
    cycle["self"] = cycle;
    class Point {
      x = 1;
    }
    const error = new TypeError("x is undefined", { cause: "late" });
    const read = inspectJson({
      none: undefined,
      id: Symbol("id"),
      add: function add(a: number, b: number) {
        return a + b;
      },
      Point,
      point: new Point(),
      error,
      map: new Map<unknown, unknown>([[{ id: 1 }, "one"]]),
      set: new Set([1, 2]),
      words: new Uint16Array([7]),
      cycle,
    });
    expect(read.kind).toBe("object");
    function field(key: string): InspectedValue | undefined {
      return read.kind === "object"
        ? read.entries.find((entry) => entry.key === key)?.value
        : undefined;
    }
    expect(field("none")).toEqual({ kind: "undefined" });
    expect(field("id")).toEqual({ kind: "symbol", text: "Symbol(id)" });
    expect(field("add")).toEqual({ kind: "function", name: "add", params: "a, b" });
    expect(field("Point")).toEqual({ kind: "function", name: "Point", class: true });
    expect(field("point")).toEqual({
      kind: "object",
      tag: "Point",
      entries: [{ key: "x", value: { kind: "integer", value: 1n } }],
    });
    const thrown = field("error");
    expect(thrown?.kind === "error" ? [thrown.name, thrown.message] : []).toEqual([
      "TypeError",
      "x is undefined",
    ]);
    expect(
      thrown?.kind === "error"
        ? thrown.entries?.find((entry) => entry.key === "cause")?.value
        : undefined,
    ).toEqual({ kind: "string", value: "late" });
    expect(inspectedSummary(field("map") as InspectedValue)).toBe('Map(1) {{…} => "one"}');
    expect(inspectedSummary(field("set") as InspectedValue)).toBe("Set(2) {1, 2}");
    expect(inspectedSummary(field("words") as InspectedValue)).toBe("Uint16Array(1) [7]");
    expect(inspectedSummary(field("cycle") as InspectedValue)).toBe(
      '{name: "loop", self: [Circular]}',
    );
  });

  test("inline draws the value on one line as a console does", () => {
    const value: InspectedValue = {
      kind: "object",
      entries: [
        { key: "a", value: { kind: "integer", value: 1n } },
        {
          key: "nested",
          value: { kind: "object", entries: [{ key: "b", value: { kind: "null" } }] },
        },
        { key: "list", value: { kind: "list", items: [{ kind: "string", value: "x" }] } },
        { key: "fn", value: { kind: "function", name: "go", params: "" } },
        { key: "none", value: { kind: "undefined" } },
        { key: "extra", value: { kind: "boolean", value: true } },
      ],
    };
    render(() => <ValueInspector inline value={value} />);
    const line = document.querySelector("[data-slot=value-inspector-inline]");
    expect(line?.textContent).toBe(
      "{a: 1, nested: {…}, list: Array(1), fn: ƒ go(), none: undefined, …}",
    );
    expect(screen.queryByRole("treegrid")).toBeNull();
  });

  test("a remote row is read as it opens, and what it holds opens as deep as the reader goes", async () => {
    let reads = 0;
    function deep(level: number): InspectedValue {
      return {
        kind: "remote",
        preview: {
          kind: "object",
          entries: [{ key: "level", value: { kind: "integer", value: BigInt(level) } }],
          more: true,
        },
        load: () => {
          reads++;
          return Promise.resolve({
            kind: "object",
            entries: [
              { key: "level", value: { kind: "integer", value: BigInt(level) } },
              { key: "child", value: deep(level + 1) },
            ],
          });
        },
      };
    }
    render(() => <ValueInspector aria-label="Logged" value={deep(0)} rootRow={false} />);
    await settle();
    expect(reads).toBe(1);
    expect(rows()).toEqual(["level:0", "child:{level: 1, …}"]);
    const child = screen.getAllByRole("row")[1] as HTMLElement;
    await user.click(child.querySelector("[data-slot=value-inspector-expand]") as HTMLElement);
    await settle();
    expect(reads).toBe(2);
    expect(rows()).toEqual(["level:0", "child:{level: 1, …}", "level:1", "child:{level: 2, …}"]);
    const grandchild = screen.getAllByRole("row")[3] as HTMLElement;
    await user.click(grandchild.querySelector("[data-slot=value-inspector-expand]") as HTMLElement);
    await settle();
    expect(reads).toBe(3);
    expect(rows().slice(4)).toEqual(["level:2", "child:{level: 3, …}"]);
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("a value its realm let go says so, and a map's keys are values", async () => {
    render(() => (
      <ValueInspector
        aria-label="Gone"
        openLevels={1}
        value={{
          kind: "map",
          entries: [
            { key: { kind: "string", value: "a" }, value: { kind: "integer", value: 1n } },
            {
              key: { kind: "object", entries: [] },
              value: {
                kind: "remote",
                preview: { kind: "object", entries: [], more: true },
                load: () => Promise.reject(new Error("released")),
              },
            },
          ],
        }}
      />
    ));
    await settle();
    expect(rows()).toEqual(['valueMap(2) {"a" => 1, {} => {…}}', '"a" =>1', "{} =>{…}"]);
    const gone = screen.getAllByRole("row")[2] as HTMLElement;
    await user.click(gone.querySelector("[data-slot=value-inspector-expand]") as HTMLElement);
    await settle();
    expect(rows()[2]).toBe("{} =>{…}No longer available");
  });
});
