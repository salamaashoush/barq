/**
 * The values a \`ValueInspector\` reads and the text it writes them as, with
 * nothing drawn, so what only records values (a console's host) imports
 * this alone.
 */

import { shortenHash } from "../lib/shorten-hash.ts";

/**
 * A value to read: what a server answered, a record, an event's payload, a
 * JavaScript value a page logged. Integers are `bigint` and decimals their
 * digits, so no float rounds them.
 */
export type InspectedValue =
  | { kind: "string"; value: string }
  | { kind: "integer"; value: bigint }
  | { kind: "decimal"; value: string }
  | { kind: "boolean"; value: boolean }
  | { kind: "time"; value: string }
  | { kind: "null" }
  | { kind: "undefined" }
  /** `Symbol(id)`. */
  | { kind: "symbol"; text: string }
  /** `tag` names a list of a kind of its own: `Uint8Array`. `size` counts it when `items` are a preview of it. */
  | { kind: "list"; items: readonly InspectedValue[]; tag?: string; size?: number }
  /**
   * `tag` names a record of a kind of its own: a keyset, a guard, a class.
   * `more` says `entries` are a preview and it holds others.
   */
  | { kind: "object"; entries: readonly InspectedEntry[]; tag?: string; more?: boolean }
  /** Keys that are values themselves, as a JavaScript `Map`'s are. */
  | { kind: "map"; entries: readonly InspectedPair[]; tag?: string; size?: number }
  | { kind: "set"; items: readonly InspectedValue[]; tag?: string; size?: number }
  /** `ƒ add(a, b)`, or `class Point` with `class`. */
  | { kind: "function"; name: string; params?: string; class?: boolean }
  /** `entries` are what it holds besides its name and message: its stack, its cause. */
  | { kind: "error"; name: string; message: string; entries?: readonly InspectedEntry[] }
  /** A document's node, by its opening tag `<div id="root">`, and the nodes inside it. */
  | { kind: "node"; text: string; children?: readonly InspectedValue[] }
  /** Raw bytes, shown as hex; `decoded` opens under them as what they mean. */
  | { kind: "bytes"; value: Uint8Array; decoded?: InspectedValue }
  /**
   * A value read only when it is opened: an object of another realm, a page
   * of rows. `preview` is drawn until then, and each opening reads it again
   * once, so what opens is the value as it is then.
   */
  | { kind: "remote"; preview: InspectedValue; load: () => Promise<InspectedValue> }
  /** A value with no structure to open, written as its own text says. */
  | { kind: "other"; text: string; type?: string };

export interface InspectedEntry {
  key: string;
  value: InspectedValue;
}

export interface InspectedPair {
  key: InspectedValue;
  value: InspectedValue;
}

/** A step from a value into one it holds: a field's name or a list's index. */
export type InspectedStep = string | number;

/** The most entries an object's one-line form names before it says there are more. */
const INLINE_ENTRIES = 5;
/** The most items a list's one-line form names. */
const INLINE_ITEMS = 100;

export function hex(bytes: Uint8Array): string {
  let out = "0x";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

const SOURCE = Symbol("inspected");

/** What `JSON.parse` hands its reviver beside a value: the text it was read from. */
interface JsonSource {
  source?: string;
}

interface Wrapped {
  [SOURCE]: InspectedValue;
}

function unwrap(value: unknown): InspectedValue {
  return (value as Wrapped)[SOURCE];
}

function functionValue(value: (...args: never[]) => unknown): InspectedValue {
  let source = "";
  try {
    source = Function.prototype.toString.call(value);
  } catch {
    source = "";
  }
  const name = value.name;
  if (/^class\b/.test(source)) return { kind: "function", name, class: true };
  const params = /^[^(]*?\(([^)]*)\)/.exec(source)?.[1] ?? /^(\w+)\s*=>/.exec(source)?.[1] ?? "";
  return { kind: "function", name, params: params.replace(/\s+/g, " ").trim() };
}

function nodeText(node: Node): string {
  if (node.nodeType === 1) {
    const element = node as Element;
    const attributes = [...element.attributes].map((one) =>
      one.value === "" ? ` ${one.name}` : ` ${one.name}="${one.value}"`,
    );
    return `<${element.localName}${attributes.join("")}>`;
  }
  if (node.nodeType === 3) return JSON.stringify(node.textContent ?? "");
  if (node.nodeType === 8) return `<!--${node.textContent ?? ""}-->`;
  return node.nodeName;
}

/** What an object's prototype says of its class. */
interface Prototype {
  constructor?: Named;
}

interface Named {
  readonly name?: string;
}

function read(value: unknown, seen: WeakSet<object>): InspectedValue {
  if (value === null) return { kind: "null" };
  if (value === undefined) return { kind: "undefined" };
  if (typeof value === "boolean") return { kind: "boolean", value };
  if (typeof value === "bigint") return { kind: "integer", value };
  if (typeof value === "number") {
    return Number.isSafeInteger(value)
      ? { kind: "integer", value: BigInt(value) }
      : { kind: "decimal", value: String(value) };
  }
  if (typeof value === "string") return { kind: "string", value };
  if (typeof value === "symbol") return { kind: "symbol", text: value.toString() };
  if (typeof value === "function") return functionValue(value as (...args: never[]) => unknown);
  if (typeof value !== "object") return { kind: "other", text: typeof value, type: typeof value };
  if (value instanceof Uint8Array) return { kind: "bytes", value };
  if (value instanceof Date) return { kind: "time", value: value.toISOString() };
  if (seen.has(value)) return { kind: "other", text: "[Circular]" };
  seen.add(value);
  try {
    if (typeof Node !== "undefined" && value instanceof Node) {
      return {
        kind: "node",
        text: nodeText(value),
        children: [...value.childNodes].map((child) => read(child, seen)),
      };
    }
    if (value instanceof Error) {
      const entries: InspectedEntry[] = [];
      if (value.stack !== undefined) entries.push({ key: "stack", value: read(value.stack, seen) });
      if (value.cause !== undefined) entries.push({ key: "cause", value: read(value.cause, seen) });
      for (const [key, item] of Object.entries(value)) {
        entries.push({ key, value: read(item, seen) });
      }
      return { kind: "error", name: value.name, message: value.message, entries };
    }
    if (value instanceof Map) {
      return {
        kind: "map",
        entries: [...value].map(([key, item]) => ({
          key: read(key, seen),
          value: read(item, seen),
        })),
      };
    }
    if (value instanceof Set)
      return { kind: "set", items: [...value].map((item) => read(item, seen)) };
    if (Array.isArray(value)) return { kind: "list", items: value.map((item) => read(item, seen)) };
    if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
      return {
        kind: "list",
        tag: value.constructor.name,
        items: [...(value as unknown as Iterable<number | bigint>)].map((item) => read(item, seen)),
      };
    }
    const name = (Object.getPrototypeOf(value) as Prototype | null)?.constructor?.name;
    return {
      kind: "object",
      ...(name === undefined || name === "Object" || name === "" ? {} : { tag: name }),
      entries: Object.entries(value).map(([key, item]) => ({ key, value: read(item, seen) })),
    };
  } finally {
    seen.delete(value);
  }
}

/**
 * A value read from plain JSON or a JavaScript value, for a `ValueInspector`:
 * a `bigint` and an integral number are integers, other numbers decimals,
 * a `Uint8Array` bytes, a `Date` a time, and a `Map`, a `Set`, an error, a
 * function, a symbol and a document's node each their own kind. A value
 * that holds itself shows `[Circular]` where it comes round.
 *
 * ```ts
 * <ValueInspector aria-label="Response" value={inspectJson(await response.json())} />
 * ```
 */
export function inspectJson(value: unknown): InspectedValue {
  return read(value, new WeakSet());
}

/**
 * JSON text read for a `ValueInspector` as its digits say: an integer past
 * 2^53 stays exact and a decimal keeps its trailing zeros (`1.10`), which
 * `JSON.parse` then `inspectJson` would round and drop.
 */
export function inspectJsonText(text: string): InspectedValue {
  return unwrap(
    JSON.parse(text, function (_key, value: unknown, context?: JsonSource): Wrapped {
      if (typeof value === "number") {
        const source = context?.source ?? String(value);
        return {
          [SOURCE]: /^-?\d+$/.test(source)
            ? { kind: "integer", value: BigInt(source) }
            : { kind: "decimal", value: source },
        };
      }
      if (Array.isArray(value)) return { [SOURCE]: { kind: "list", items: value.map(unwrap) } };
      if (value !== null && typeof value === "object") {
        return {
          [SOURCE]: {
            kind: "object",
            entries: Object.entries(value).map(([key, item]) => ({ key, value: unwrap(item) })),
          },
        };
      }
      return { [SOURCE]: inspectJson(value) };
    }),
  );
}

export function functionText(
  name: string,
  params: string | undefined,
  isClass: boolean | undefined,
): string {
  const called = name === "" ? "anonymous" : name;
  return isClass === true ? `class ${called}` : `ƒ ${called}(${params ?? ""})`;
}

/**
 * JSON, with integers and decimals as their own digits. What JSON cannot say
 * (`undefined`, a function, a symbol) is its JavaScript text, a map an
 * object of its keys' text and a set a list.
 */
export function inspectedJson(value: InspectedValue): string {
  switch (value.kind) {
    case "string":
    case "time":
      return JSON.stringify(value.value);
    case "integer":
      return value.value.toString();
    case "decimal":
      return value.value;
    case "boolean":
      return String(value.value);
    case "null":
      return "null";
    case "undefined":
      return "undefined";
    case "symbol":
    case "other":
      return value.text;
    case "function":
      return functionText(value.name, value.params, value.class);
    case "error":
      return JSON.stringify(value.message === "" ? value.name : `${value.name}: ${value.message}`);
    case "node":
      return JSON.stringify(value.text);
    case "bytes":
      return JSON.stringify(hex(value.value));
    case "list":
    case "set":
      return `[${value.items.map(inspectedJson).join(",")}]`;
    case "object":
      return `{${value.entries.map((e) => `${JSON.stringify(e.key)}:${inspectedJson(e.value)}`).join(",")}}`;
    case "map":
      return `{${value.entries
        .map((e) => {
          const key = e.key.kind === "string" ? e.key.value : inspectedSummary(e.key);
          return `${JSON.stringify(key)}:${inspectedJson(e.value)}`;
        })
        .join(",")}}`;
    default:
      return inspectedJson(value.preview);
  }
}

/** `value.balance[0]`, with a key no identifier can spell as `["a key"]`. */
export function inspectedPath(name: string, path: readonly InspectedStep[]): string {
  return path.reduce<string>(
    (out, step) =>
      typeof step === "number"
        ? `${out}[${String(step)}]`
        : /^[A-Za-z_$][\w$]*$/.test(step)
          ? `${out}.${step}`
          : `${out}[${JSON.stringify(step)}]`,
    name,
  );
}

export type Tone = "string" | "number" | "keyword" | "property" | "function" | "element" | "muted";

/** A run of a value's one-line form, in its tone. */
export interface Piece {
  text: string;
  tone?: Tone;
}

function joined(runs: readonly Piece[][], more: boolean): Piece[] {
  const out: Piece[] = [];
  runs.forEach((part, i) => {
    if (i > 0) out.push({ text: ", " });
    out.push(...part);
  });
  if (more) out.push({ text: runs.length > 0 ? ", …" : "…" });
  return out;
}

/**
 * A value's one-line form, as a browser's console writes it: what it holds
 * at the top, and what that holds by its name alone (`{…}`, `Array(3)`).
 */
export function pieces(value: InspectedValue, nested: boolean): Piece[] {
  switch (value.kind) {
    case "string":
      return [{ text: JSON.stringify(value.value), tone: "string" }];
    case "time":
      return [{ text: value.value, tone: "string" }];
    case "integer":
      return [{ text: value.value.toString(), tone: "number" }];
    case "decimal":
      return [{ text: value.value, tone: "number" }];
    case "boolean":
      return [{ text: String(value.value), tone: "keyword" }];
    case "null":
      return [{ text: "null", tone: "keyword" }];
    case "undefined":
      return [{ text: "undefined", tone: "muted" }];
    case "symbol":
      return [{ text: value.text, tone: "keyword" }];
    case "function":
      return [{ text: functionText(value.name, value.params, value.class), tone: "function" }];
    case "error":
      return [{ text: value.message === "" ? value.name : `${value.name}: ${value.message}` }];
    case "node":
      return [{ text: value.text, tone: "element" }];
    case "bytes":
      return [{ text: shortenHash(hex(value.value), 10), tone: "number" }];
    case "other":
      return [{ text: value.text }];
    case "remote":
      return pieces(value.preview, nested);
    case "list": {
      const size = value.size ?? value.items.length;
      if (nested) return [{ text: `${value.tag ?? "Array"}(${String(size)})` }];
      const shown = value.items.slice(0, INLINE_ITEMS);
      return [
        { text: `${value.tag ?? ""}(${String(size)}) `, tone: "muted" },
        { text: "[" },
        ...joined(
          shown.map((item) => pieces(item, true)),
          size > shown.length,
        ),
        { text: "]" },
      ];
    }
    case "set": {
      const size = value.size ?? value.items.length;
      const name = `${value.tag ?? "Set"}(${String(size)})`;
      if (nested) return [{ text: name }];
      const shown = value.items.slice(0, INLINE_ENTRIES);
      return [
        { text: `${name} {` },
        ...joined(
          shown.map((item) => pieces(item, true)),
          size > shown.length,
        ),
        { text: "}" },
      ];
    }
    case "map": {
      const size = value.size ?? value.entries.length;
      const name = `${value.tag ?? "Map"}(${String(size)})`;
      if (nested) return [{ text: name }];
      const shown = value.entries.slice(0, INLINE_ENTRIES);
      return [
        { text: `${name} {` },
        ...joined(
          shown.map((pair) => [
            ...pieces(pair.key, true),
            { text: " => " },
            ...pieces(pair.value, true),
          ]),
          size > shown.length,
        ),
        { text: "}" },
      ];
    }
    default: {
      if (nested) {
        return [
          { text: value.tag ?? (value.entries.length === 0 && value.more !== true ? "{}" : "{…}") },
        ];
      }
      const shown = value.entries.slice(0, INLINE_ENTRIES);
      return [
        { text: value.tag === undefined ? "{" : `${value.tag} {` },
        ...joined(
          shown.map((entry) => [
            { text: entry.key, tone: "property" as const },
            { text: ": " },
            ...pieces(entry.value, true),
          ]),
          value.more === true || value.entries.length > shown.length,
        ),
        { text: "}" },
      ];
    }
  }
}

/** A value's one-line form as text, for search and the clipboard: `{a: 1, b: {…}}`. */
export function inspectedSummary(value: InspectedValue): string {
  return pieces(value, false)
    .map((piece) => piece.text)
    .join("");
}

