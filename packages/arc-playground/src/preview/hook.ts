import {
  type ConsolePortMessage,
  type ContextCommand,
  type ContextEvent,
  type EvaluateResult,
  type GroupAction,
  type OverlayContent,
  PREVIEW_BRIDGE_KEY,
  PREVIEW_CLIENT,
  type PreviewBridge,
  type PreviewUpdate,
  PREVIEW_WORKER_CLIENT,
  type RawFrame,
  type RemoteEntry,
  type RemoteProperties,
  type RemoteStyle,
  type RemoteSubtype,
  type RemoteTable,
  type RemoteTableRow,
  type RemoteValue,
  type WorkerHelloMessage,
  isMessage,
} from "./protocol.ts";
import { globalEval } from "./global-eval.ts";

/**
 * The console hook every page and worker the preview serves runs first. It
 * sends each console call and uncaught error to the host as `ContextEvent`s,
 * keeps the objects it sent in a table so the host can open them later, and
 * gives each worker this realm starts a console port of its own. Its
 * `PreviewBridge` carries the realm's calls to the playground's services over
 * the same port. Every original console method is still called, so the
 * browser's own devtools keep working.
 */

const PREVIEW_ENTRIES = 5;
const PREVIEW_ITEMS = 100;
const PREVIEW_STRING = 100;
const STRING_LIMIT = 100_000;
/** Properties one `properties` answer holds; the rest are counted. */
export const PROPERTY_LIMIT = 1000;
/** Handles a realm keeps; past this, the oldest are forgotten. */
export const REF_LIMIT = 10_000;
/** Events kept while the host has not answered yet. */
const QUEUE_LIMIT = 2000;
const TABLE_ROWS = 1000;
const TABLE_COLUMNS = 20;
const STACK_LIMIT = 50;

const HOOKED = Symbol.for("barq-preview:hook");
const BRIDGE = Symbol.for(PREVIEW_BRIDGE_KEY);

type Level = "log" | "info" | "warn" | "error" | "debug";

export interface Hook {
  connect(port: MessagePort): void;
  /** Tells the host, as soon as it is connected. */
  send(event: ContextEvent): void;
}

export interface HookOptions {
  /** Draws or removes the in-page overlay, for a preview with no playground drawn over it. */
  overlay?: (content: OverlayContent | undefined) => void;
  /** Takes a build the realm did not load. */
  update?: (update: PreviewUpdate) => void;
}

interface ScopeLocation {
  origin: string;
}

interface StackLimit {
  stackTraceLimit?: number;
}

interface Prototype {
  constructor?: unknown;
}

type OwnRead = { getter: true } | { value: unknown };

interface Calling {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

interface Formatted {
  values: RemoteValue[];
  joined: number;
}

interface EmitOptions {
  formatted?: boolean;
  group?: GroupAction["action"];
  table?: RemoteTable;
}

interface Scope {
  [HOOKED]?: Hook;
  [BRIDGE]?: PreviewBridge;
  Worker?: typeof Worker;
  location: ScopeLocation;
  addEventListener(type: string, listener: (event: Event) => void, capture?: boolean): void;
}

function isOwn(url: string): boolean {
  return url.endsWith(PREVIEW_CLIENT) || url.endsWith(PREVIEW_WORKER_CLIENT);
}

const V8_FRAME = /^\s*at (?:(.*?) \((.+?):(\d+):(\d+)\)|(.+?):(\d+):(\d+))$/;
const GECKO_FRAME = /^\s*(.*?)@(.+?):(\d+):(\d+)$/;

/**
 * The frames of a stack as V8 (`at fn (url:1:2)`) or Gecko and WebKit
 * (`fn@url:1:2`) write them; lines that name no place are left out.
 */
export function parseStack(stack: unknown): RawFrame[] {
  if (typeof stack !== "string") return [];
  const frames: RawFrame[] = [];
  for (const line of stack.split("\n")) {
    const v8 = V8_FRAME.exec(line);
    if (v8 !== null) {
      const fn = v8[1]?.replace(/^async /, "");
      frames.push({
        ...(fn === undefined || fn === "" ? {} : { fn }),
        url: v8[2] ?? v8[5] ?? "",
        line: Number(v8[3] ?? v8[6]),
        column: Number(v8[4] ?? v8[7]),
      });
      continue;
    }
    const gecko = GECKO_FRAME.exec(line);
    if (gecko !== null) {
      const fn = gecko[1];
      frames.push({
        ...(fn === undefined || fn === "" ? {} : { fn }),
        url: gecko[2] ?? "",
        line: Number(gecko[3]),
        column: Number(gecko[4]),
      });
    }
  }
  return frames;
}

/** The frames that called into the console, the hook's own left out. */
function callerStack(): RawFrame[] {
  const holder = Error as StackLimit;
  const limit = holder.stackTraceLimit;
  if (typeof limit === "number") holder.stackTraceLimit = STACK_LIMIT;
  const stack = new Error("stack").stack;
  if (typeof limit === "number") holder.stackTraceLimit = limit;
  return parseStack(stack).filter((frame) => !isOwn(frame.url));
}

function tagOf(value: object): string {
  return Object.prototype.toString.call(value).slice(8, -1);
}

function classNameOf(value: object): string {
  try {
    const proto = Object.getPrototypeOf(value) as Prototype | null;
    const constructor = proto?.constructor;
    if (typeof constructor === "function" && constructor.name !== "") return constructor.name;
  } catch {
    // A cross-origin object or a revoked proxy has no prototype to read.
  }
  return tagOf(value);
}

function subtypeOf(value: object): RemoteSubtype | undefined {
  if (typeof value === "function") return "function";
  if (Array.isArray(value)) return "array";
  const tag = tagOf(value);
  if (tag === "Map") return "map";
  if (tag === "Set") return "set";
  if (tag === "Error" || value instanceof Error) return "error";
  if (tag === "Date") return "date";
  if (tag === "RegExp") return "regexp";
  if (tag === "Promise") return "promise";
  if (tag === "ArrayBuffer" || tag === "SharedArrayBuffer") return "arraybuffer";
  if (ArrayBuffer.isView(value) && tag !== "DataView") return "typedarray";
  if (typeof Node !== "undefined" && value instanceof Node) return "node";
  return undefined;
}

function cut(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function functionDescription(value: Function): string {
  let source = "";
  try {
    source = Function.prototype.toString.call(value);
  } catch {
    // A revoked proxy.
  }
  const name = value.name === "" ? "anonymous" : value.name;
  if (/^class\b/.test(source)) return `class ${name}`;
  const params = /^[^(]*?\(([^)]*)\)/.exec(source)?.[1] ?? /^(\w+)\s*=>/.exec(source)?.[1] ?? "";
  return `ƒ ${name}(${params.replace(/\s+/g, " ").trim()})`;
}

function nodeDescription(node: Node): string {
  if (node.nodeType === 1) {
    const element = node as Element;
    const attributes = [...element.attributes]
      .slice(0, 3)
      .map((one) => (one.value === "" ? one.name : `${one.name}="${cut(one.value, 40)}"`));
    return `<${element.localName}${attributes.map((one) => ` ${one}`).join("")}>`;
  }
  if (node.nodeType === 3) return JSON.stringify(cut(node.textContent ?? "", PREVIEW_STRING));
  if (node.nodeType === 8) return `<!--${cut(node.textContent ?? "", PREVIEW_STRING)}-->`;
  return node.nodeName;
}

function sizeOf(value: object, subtype: RemoteSubtype | undefined): number | undefined {
  try {
    if (subtype === "array" || subtype === "typedarray")
      return (value as ArrayLike<unknown>).length;
    if (subtype === "map" || subtype === "set") return (value as Map<unknown, unknown>).size;
    if (subtype === "arraybuffer") return (value as ArrayBuffer).byteLength;
  } catch {
    // A detached buffer or a revoked proxy.
  }
  return undefined;
}

function describe(value: object, subtype: RemoteSubtype | undefined, className: string): string {
  try {
    switch (subtype) {
      case "array":
      case "typedarray":
      case "map":
      case "set":
        return `${className}(${String(sizeOf(value, subtype) ?? 0)})`;
      case "arraybuffer":
        return `${className}(${String(sizeOf(value, subtype) ?? 0)})`;
      case "error": {
        const error = value as Error;
        const message = typeof error.message === "string" ? error.message : "";
        const name = typeof error.name === "string" ? error.name : className;
        return message === "" ? name : `${name}: ${message}`;
      }
      case "date":
        return Number.isNaN((value as Date).getTime())
          ? "Invalid Date"
          : (value as Date).toString();
      case "regexp":
        return (value as RegExp).toString();
      case "promise":
        return className;
      case "function":
        return functionDescription(value as Function);
      case "node":
        return nodeDescription(value as Node);
      default:
        return className;
    }
  } catch {
    return className;
  }
}

function primitive(value: unknown, limit: number): RemoteValue | undefined {
  switch (typeof value) {
    case "string":
      return { kind: "string", text: cut(value, limit) };
    case "number":
      return { kind: "number", text: Object.is(value, -0) ? "-0" : String(value) };
    case "bigint":
      return { kind: "bigint", text: `${value.toString()}n` };
    case "boolean":
      return { kind: "boolean", text: String(value) };
    case "undefined":
      return { kind: "undefined", text: "undefined" };
    case "symbol":
      return { kind: "symbol", text: value.toString() };
    default:
      return value === null ? { kind: "null", text: "null" } : undefined;
  }
}

function keyText(key: string | symbol): string {
  return typeof key === "symbol" ? key.toString() : key;
}

function thrownText(error: unknown): string {
  try {
    return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  } catch {
    return "an error";
  }
}

/** A property read as a getter would, without calling one. */
function readOwn(value: object, key: string | symbol): OwnRead {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (descriptor !== undefined && descriptor.get !== undefined && !("value" in descriptor)) {
    return { getter: true };
  }
  return {
    value:
      descriptor === undefined
        ? (value as Record<string | symbol, unknown>)[key]
        : descriptor.value,
  };
}

const GETTER: RemoteValue = { kind: "accessor", text: "(...)" };

export function installHook(options: HookOptions = {}): Hook | undefined {
  const scope = globalThis as unknown as Scope;
  if (scope[HOOKED] !== undefined) return undefined;

  const methods = [
    "log",
    "info",
    "warn",
    "error",
    "debug",
    "trace",
    "dir",
    "dirxml",
    "table",
    "group",
    "groupCollapsed",
    "groupEnd",
    "count",
    "countReset",
    "time",
    "timeLog",
    "timeEnd",
    "assert",
    "clear",
  ] as const;
  type Method = (typeof methods)[number];
  const native = {} as Record<Method, (...args: unknown[]) => void>;
  const target = console as unknown as Record<Method, (...args: unknown[]) => void>;
  for (const method of methods) {
    const original = target[method];
    native[method] = typeof original === "function" ? original.bind(console) : () => {};
  }

  let port: MessagePort | undefined;
  const queue: [ContextEvent, Transferable[]][] = [];
  const refs = new Map<number, unknown>();
  let nextRef = 0;
  let busy = false;
  const counts = new Map<string, number>();
  const timers = new Map<string, number>();

  function send(event: ContextEvent, transfer: Transferable[] = []): void {
    if (port !== undefined) port.postMessage(event, transfer);
    else if (queue.length < QUEUE_LIMIT) queue.push([event, transfer]);
  }

  function hold(value: unknown): number {
    const ref = ++nextRef;
    refs.set(ref, value);
    if (refs.size > REF_LIMIT) {
      const oldest = refs.keys().next().value;
      if (oldest !== undefined) refs.delete(oldest);
    }
    return ref;
  }

  /** A value inside another's preview: primitives cut short, an object by its description alone. */
  function shallow(value: unknown): RemoteValue {
    const simple = primitive(value, PREVIEW_STRING);
    if (simple !== undefined) return simple;
    const object = value as object;
    const subtype = subtypeOf(object);
    const className = classNameOf(object);
    const size = sizeOf(object, subtype);
    return {
      kind: "object",
      ref: 0,
      className,
      ...(subtype === undefined ? {} : { subtype }),
      description: describe(object, subtype, className),
      ...(size === undefined ? {} : { size }),
    };
  }

  function previewOf(value: object, subtype: RemoteSubtype | undefined): RemoteEntry[] | undefined {
    const entries: RemoteEntry[] = [];
    try {
      if (subtype === "array" || subtype === "typedarray") {
        const list = value as ArrayLike<unknown>;
        for (let i = 0; i < Math.min(list.length, PREVIEW_ITEMS + 1); i++) {
          entries.push({ key: String(i), value: shallow(list[i]) });
        }
      } else if (subtype === "map") {
        for (const [key, item] of value as Map<unknown, unknown>) {
          if (entries.length > PREVIEW_ENTRIES) break;
          const keyValue = shallow(key);
          entries.push({
            key:
              keyValue.kind === "object"
                ? keyValue.description
                : keyValue.kind === "string"
                  ? JSON.stringify(keyValue.text)
                  : keyValue.text,
            value: shallow(item),
          });
        }
      } else if (subtype === "set") {
        for (const item of value as Set<unknown>) {
          if (entries.length > PREVIEW_ENTRIES) break;
          entries.push({ key: String(entries.length), value: shallow(item) });
        }
      } else if (subtype === undefined) {
        for (const key of Object.keys(value)) {
          if (entries.length > PREVIEW_ENTRIES) break;
          const read = readOwn(value, key);
          entries.push({ key, value: "getter" in read ? GETTER : shallow(read.value) });
        }
      } else {
        return undefined;
      }
    } catch {
      return entries;
    }
    return entries;
  }

  /** A value as the host gets it: an object as a handle, with a preview one level deep. */
  function remote(value: unknown, limit = STRING_LIMIT): RemoteValue {
    const simple = primitive(value, limit);
    if (simple !== undefined) return simple;
    const object = value as object;
    const subtype = subtypeOf(object);
    const className = classNameOf(object);
    const size = sizeOf(object, subtype);
    const entries = previewOf(object, subtype);
    const most = subtype === "array" || subtype === "typedarray" ? PREVIEW_ITEMS : PREVIEW_ENTRIES;
    let stack: RawFrame[] | undefined;
    if (subtype === "error") {
      try {
        stack = parseStack((object as Error).stack);
      } catch {
        stack = undefined;
      }
    }
    return {
      kind: "object",
      ref: hold(object),
      className,
      ...(subtype === undefined ? {} : { subtype }),
      description: describe(object, subtype, className),
      ...(entries === undefined
        ? {}
        : { preview: { entries: entries.slice(0, most), overflow: entries.length > most } }),
      ...(size === undefined ? {} : { size }),
      ...(stack === undefined || stack.length === 0 ? {} : { stack }),
    };
  }

  function properties(value: unknown): RemoteProperties {
    const entries: RemoteEntry[] = [];
    let overflow = 0;
    function add(key: string, read: () => RemoteValue): void {
      if (entries.length >= PROPERTY_LIMIT) {
        overflow++;
        return;
      }
      let item: RemoteValue;
      try {
        item = read();
      } catch (error) {
        item = { kind: "accessor", text: `[Exception: ${thrownText(error)}]` };
      }
      entries.push({ key, value: item });
    }
    if (value === null || (typeof value !== "object" && typeof value !== "function")) {
      return { entries, overflow };
    }
    const object: object = value;
    const subtype = subtypeOf(object);
    if (subtype === "map") {
      for (const [key, item] of object as Map<unknown, unknown>) {
        const keyValue = shallow(key);
        add(
          keyValue.kind === "object"
            ? keyValue.description
            : keyValue.kind === "string"
              ? JSON.stringify(keyValue.text)
              : keyValue.text,
          () => remote(item),
        );
      }
      return { entries, overflow };
    }
    if (subtype === "set") {
      let index = 0;
      for (const item of object as Set<unknown>) add(String(index++), () => remote(item));
      return { entries, overflow };
    }
    if (subtype === "node") {
      let index = 0;
      for (const child of (object as Node).childNodes) {
        if (child.nodeType === 3 && (child.textContent ?? "").trim() === "") continue;
        add(String(index++), () => remote(child));
      }
      return { entries, overflow };
    }
    if (subtype === "array" || subtype === "typedarray") {
      const list = object as ArrayLike<unknown>;
      for (let i = 0; i < list.length; i++) add(String(i), () => remote(list[i]));
      add("length", () => remote(list.length));
      return { entries, overflow };
    }
    let keys: (string | symbol)[] = [];
    try {
      keys = Reflect.ownKeys(object);
    } catch {
      keys = [];
    }
    for (const key of keys) {
      add(keyText(key), () => {
        const read = readOwn(object, key);
        return "getter" in read ? GETTER : remote(read.value);
      });
    }
    return { entries, overflow };
  }

  /** `%s %d %i %f %o %O %c` applied as the browser does; returns the arguments and how many came from the format. */
  function format(args: readonly unknown[]): Formatted {
    const [first, ...rest] = args;
    if (typeof first !== "string" || !first.includes("%")) {
      return { values: args.map((one) => remote(one)), joined: 0 };
    }
    const values: RemoteValue[] = [];
    let text = "";
    let styles: RemoteStyle[] = [];
    let css = "";
    let used = 0;
    function flush(): void {
      if (text !== "" || styles.length > 0) {
        values.push({ kind: "string", text, ...(styles.length === 0 ? {} : { styles }) });
      }
      text = "";
      styles = css === "" ? [] : [{ at: 0, css }];
    }
    const pattern = /%([sdifoOc%])/g;
    let last = 0;
    for (let match = pattern.exec(first); match !== null; match = pattern.exec(first)) {
      text += first.slice(last, match.index);
      last = match.index + match[0].length;
      const code = match[1];
      if (code === "%") {
        text += "%";
        continue;
      }
      if (used >= rest.length) {
        text += match[0];
        continue;
      }
      const arg = rest[used++];
      if (code === "c") {
        css = String(arg);
        styles.push({ at: text.length, css });
      } else if (code === "s") {
        const shown = shallow(arg);
        text +=
          shown.kind === "object" ? shown.description : typeof arg === "string" ? arg : shown.text;
      } else if (code === "d" || code === "i") {
        text += typeof arg === "symbol" ? "NaN" : String(Math.trunc(Number(arg)));
      } else if (code === "f") {
        text += typeof arg === "symbol" ? "NaN" : String(Number(arg));
      } else {
        flush();
        values.push(remote(arg));
      }
    }
    text += first.slice(last);
    flush();
    const joined = values.length;
    for (const arg of rest.slice(used)) values.push(remote(arg));
    return { values, joined };
  }

  function table(data: unknown, only: unknown): RemoteTable | undefined {
    if (data === null || typeof data !== "object") return undefined;
    const columns: string[] = [];
    let hasValue = false;
    const rows: RemoteTableRow[] = [];
    const pairs: [string, unknown][] =
      data instanceof Map
        ? [...data.entries()].map(([key, value]) => [String(key), value])
        : Object.keys(data).map((key) => [key, (data as Record<string, unknown>)[key]]);
    for (const [key, row] of pairs.slice(0, TABLE_ROWS)) {
      const cells: Record<string, RemoteValue> = {};
      if (row !== null && typeof row === "object") {
        for (const column of Object.keys(row)) {
          if (!columns.includes(column)) {
            if (columns.length >= TABLE_COLUMNS) continue;
            columns.push(column);
          }
          cells[column] = shallow((row as Record<string, unknown>)[column]);
        }
      } else {
        hasValue = true;
        cells.Value = shallow(row);
      }
      rows.push({ key, cells });
    }
    const wanted = Array.isArray(only) ? only.map(String) : undefined;
    return {
      columns: wanted ?? [...columns, ...(hasValue ? ["Value"] : [])],
      rows,
    };
  }

  function emit(
    level: Level,
    method: string,
    args: readonly unknown[],
    extra: EmitOptions = {},
  ): void {
    const { values, joined } =
      extra.formatted === false
        ? { values: args.map((one) => remote(one)), joined: 0 }
        : format(args);
    const stack = callerStack();
    send({
      type: "console",
      time: Date.now(),
      level,
      method,
      args: values,
      ...(joined > 1 ? { joined } : {}),
      ...(extra.group === undefined ? {} : { group: { action: extra.group } }),
      ...(stack.length === 0 ? {} : { stack }),
      ...(extra.table === undefined ? {} : { table: extra.table }),
    });
  }

  function guarded(run: () => void): void {
    if (busy) return;
    busy = true;
    try {
      run();
    } catch {
      // The console must never throw into the app because the host could not be told.
    } finally {
      busy = false;
    }
  }

  function label(value: unknown): string {
    if (value === undefined) return "default";
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
      return String(value);
    }
    return Object.prototype.toString.call(value);
  }

  const replacements: Record<Method, (...args: unknown[]) => void> = {
    log: (...args) => guarded(() => emit("log", "log", args)),
    info: (...args) => guarded(() => emit("info", "info", args)),
    warn: (...args) => guarded(() => emit("warn", "warn", args)),
    error: (...args) => guarded(() => emit("error", "error", args)),
    debug: (...args) => guarded(() => emit("debug", "debug", args)),
    trace: (...args) =>
      guarded(() => emit("log", "trace", args.length === 0 ? ["console.trace"] : args)),
    dir: (...args) => guarded(() => emit("log", "dir", args.slice(0, 1), { formatted: false })),
    dirxml: (...args) => guarded(() => emit("log", "dirxml", args, { formatted: false })),
    table: (...args) =>
      guarded(() => {
        const shown = table(args[0], args[1]);
        emit("log", "table", args.slice(0, 1), {
          formatted: false,
          ...(shown === undefined ? {} : { table: shown }),
        });
      }),
    group: (...args) =>
      guarded(() =>
        emit("log", "group", args.length === 0 ? ["console.group"] : args, { group: "start" }),
      ),
    groupCollapsed: (...args) =>
      guarded(() =>
        emit("log", "groupCollapsed", args.length === 0 ? ["console.groupCollapsed"] : args, {
          group: "startCollapsed",
        }),
      ),
    groupEnd: () => guarded(() => emit("log", "groupEnd", [], { group: "end" })),
    count: (name) =>
      guarded(() => {
        const key = label(name);
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        emit("info", "count", [`${key}: ${String(count)}`], { formatted: false });
      }),
    countReset: (name) =>
      guarded(() => {
        const key = label(name);
        if (counts.has(key)) counts.set(key, 0);
        else
          emit("warn", "countReset", [`Count for '${key}' does not exist`], { formatted: false });
      }),
    time: (name) =>
      guarded(() => {
        const key = label(name);
        if (timers.has(key)) {
          emit("warn", "time", [`Timer '${key}' already exists`], { formatted: false });
        } else timers.set(key, performance.now());
      }),
    timeLog: (name, ...data) => guarded(() => elapsed("timeLog", label(name), data, false)),
    timeEnd: (name) => guarded(() => elapsed("timeEnd", label(name), [], true)),
    assert: (condition, ...data) =>
      guarded(() => {
        if (condition) return;
        const [first, ...rest] = data;
        const args =
          data.length === 0
            ? ["Assertion failed: console.assert"]
            : typeof first === "string"
              ? [`Assertion failed: ${first}`, ...rest]
              : ["Assertion failed:", ...data];
        emit("error", "assert", args);
      }),
    clear: () => guarded(() => send({ type: "clear" })),
  };

  function elapsed(method: string, key: string, data: readonly unknown[], end: boolean): void {
    const start = timers.get(key);
    if (start === undefined) {
      emit("warn", method, [`Timer '${key}' does not exist`], { formatted: false });
      return;
    }
    if (end) timers.delete(key);
    const ms = performance.now() - start;
    emit("info", method, [`${key}: ${String(Math.round(ms * 1000) / 1000)} ms`, ...data], {
      formatted: false,
    });
  }

  for (const method of methods) {
    const replace = replacements[method];
    const original = native[method];
    target[method] = (...args: unknown[]) => {
      replace(...args);
      original(...args);
    };
  }

  function exception(
    kind: "error" | "unhandledrejection" | "resource",
    value: unknown,
    stack?: RawFrame[],
  ): void {
    guarded(() => {
      const sent = remote(value);
      const frames = stack ?? (sent.kind === "object" ? sent.stack : undefined);
      send({
        type: "exception",
        time: Date.now(),
        kind,
        value: sent,
        ...(frames === undefined || frames.length === 0 ? {} : { stack: frames }),
      });
    });
  }

  /**
   * A worker's uncaught error, which its own hook reports, is raised again in
   * the realm that started the worker when nothing handles it there; these
   * are the ones seen on a worker and not yet raised again.
   */
  const relayed = new Set<string>();

  scope.addEventListener(
    "error",
    (event: Event) => {
      if (typeof ErrorEvent !== "undefined" && event instanceof ErrorEvent) {
        const error: unknown = event.error;
        if (
          (error === null || error === undefined) &&
          relayed.delete(`${event.message}\0${event.filename}`)
        ) {
          return;
        }
        if (error !== null && error !== undefined) {
          exception("error", error);
          return;
        }
        const frame: RawFrame[] =
          event.filename === ""
            ? []
            : [{ url: event.filename, line: event.lineno, column: event.colno }];
        exception("error", event.message, frame);
        return;
      }
      const element = event.target as Element | null;
      if (element !== null && element !== (scope as unknown) && "localName" in element) {
        const source =
          element.getAttribute("src") ?? element.getAttribute("href") ?? element.localName;
        exception("resource", `Failed to load <${element.localName}> ${source}`);
      }
    },
    true,
  );
  scope.addEventListener("unhandledrejection", (event: Event) => {
    exception("unhandledrejection", (event as PromiseRejectionEvent).reason);
  });

  const NativeWorker = scope.Worker;
  if (typeof NativeWorker === "function") {
    const hookUrl = new URL(PREVIEW_WORKER_CLIENT, scope.location.origin).href;
    /**
     * A blob worker never passes through the service worker, so it is started
     * from a wrapper that loads the hook first and then the blob.
     */
    function wrapped(url: string | URL, settings: WorkerOptions | undefined): string | URL {
      const href = url instanceof URL ? url.href : url;
      if (!href.startsWith("blob:")) return url;
      const code =
        settings?.type === "module"
          ? `import ${JSON.stringify(hookUrl)};\nimport ${JSON.stringify(href)};\n`
          : `importScripts(${JSON.stringify(hookUrl)}, ${JSON.stringify(href)});\n`;
      return URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    }
    class PreviewWorker extends NativeWorker {
      constructor(url: string | URL, settings?: WorkerOptions) {
        super(wrapped(url, settings), settings);
        const href = new URL(url instanceof URL ? url.href : url, globalThis.location.href).href;
        let said = false;
        this.addEventListener("message", (event: MessageEvent<unknown>) => {
          if (!isMessage<WorkerHelloMessage>(event.data, "barq-preview:worker-hello")) return;
          event.stopImmediatePropagation();
          said = true;
          const channel = new MessageChannel();
          send(
            {
              type: "context",
              kind: "worker",
              url: href,
              ...(settings?.name === undefined ? {} : { name: settings.name }),
            },
            [channel.port1],
          );
          const answer: ConsolePortMessage = { type: "barq-preview:console" };
          this.postMessage(answer, [channel.port2]);
        });
        this.addEventListener("error", (event: Event) => {
          if (typeof ErrorEvent !== "undefined" && event instanceof ErrorEvent) {
            relayed.add(`${event.message}\0${event.filename}`);
            return;
          }
          if (!said) exception("resource", `Failed to load the worker ${href}`);
        });
      }
    }
    Object.defineProperty(PreviewWorker, "name", { value: "Worker" });
    scope.Worker = PreviewWorker;
  }

  async function evaluate(expression: string): Promise<EvaluateResult> {
    const run = globalEval;
    try {
      let value: unknown;
      try {
        value = run(expression);
      } catch (error) {
        if (!(error instanceof SyntaxError) || !/\bawait\b/.test(expression)) throw error;
        try {
          value = await run(`(async () => (${expression}\n))()`);
        } catch (inner) {
          if (!(inner instanceof SyntaxError)) throw inner;
          value = await run(`(async () => {${expression}\n})()`);
        }
      }
      return { value: remote(value) };
    } catch (error) {
      const thrown = remote(error);
      return {
        thrown,
        ...(thrown.kind === "object" && thrown.stack !== undefined ? { stack: thrown.stack } : {}),
      };
    }
  }

  function reply(id: number, value: unknown): void {
    send({ type: "reply", id, value });
  }

  function handle(command: ContextCommand): void {
    switch (command.type) {
      case "properties":
        if (!refs.has(command.ref)) {
          send({ type: "reply", id: command.id, error: "gone" });
          return;
        }
        busy = true;
        try {
          reply(command.id, properties(refs.get(command.ref)));
        } finally {
          busy = false;
        }
        return;
      case "evaluate":
        void evaluate(command.expression).then((result) => reply(command.id, result));
        return;
      case "release":
        if (command.refs === undefined) refs.clear();
        else for (const ref of command.refs) refs.delete(ref);
        return;
      case "overlay":
        options.overlay?.(command.content);
        return;
      case "update":
        options.update?.(command.update);
        return;
      case "reply": {
        const call = calls.get(command.id);
        if (call === undefined) return;
        calls.delete(command.id);
        if (command.error === undefined) call.resolve(command.value);
        else call.reject(new Error(command.error));
        return;
      }
    }
  }

  const calls = new Map<number, Calling>();
  let nextCall = 0;
  scope[BRIDGE] = {
    call(service, args) {
      return new Promise((resolve, reject) => {
        const id = ++nextCall;
        try {
          // Cloned now when it would wait for the host, so a value that cannot
          // cross fails this call rather than the queue's flush.
          send({
            type: "call",
            id,
            service,
            args: port === undefined ? structuredClone(args) : args,
          });
          calls.set(id, { resolve, reject });
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    },
  };

  const hook: Hook = {
    connect(next) {
      port?.close();
      port = next;
      next.addEventListener("message", (event: MessageEvent<ContextCommand>) => handle(event.data));
      next.start();
      for (const [event, transfer] of queue.splice(0)) next.postMessage(event, transfer);
    },
    send: (event) => send(event),
  };
  scope[HOOKED] = hook;
  return hook;
}

/** Whether a message is the host's console port, sent to a page or a worker. */
export function isConsolePort(data: unknown): data is ConsolePortMessage {
  return isMessage<ConsolePortMessage>(data, "barq-preview:console");
}
