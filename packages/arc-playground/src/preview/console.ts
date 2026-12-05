import { createEffect, createRoot, createSignal, untrack } from "@barqjs/core";
import type { SourceLocation } from "@barqjs/arc";
import { type InspectedValue, inspectedSummary } from "@barqjs/arc/inspected";
import type {
  LogContext,
  LogEntry,
  LogLevel,
  LogTable,
  Problem,
  StackFrame,
} from "@barqjs/arc-workbench";

import type { PreviewNetworkEvent } from "./host.ts";
import type {
  ConsoleEvent,
  ExceptionEvent,
  RawFrame,
  RemoteObject,
  RemoteProperties,
  RemoteStyle,
  RemoteValue,
} from "./protocol.ts";
import type { PreviewServer } from "./server.ts";
import type { PreviewContext, PreviewSession } from "./session.ts";
import { type StackMapper, stackMapper } from "./stack.ts";

export interface PreviewConsoleMessages {
  /** The line a reload leaves when the log is kept. */
  navigated: (url: string) => string;
  cleared: string;
  clearPrevented: string;
  uncaught: string;
  uncaughtInPromise: string;
  notRunning: string;
  /** A request the preview made that failed. */
  failed: (method: string, url: string, status: number) => string;
  /** The context of the build's problems and the network's failures. */
  build: string;
  network: string;
  /** The context of what tests run by `previewTests` log. */
  tests: string;
}

export const PREVIEW_CONSOLE_ENGLISH: PreviewConsoleMessages = {
  navigated: (url) => `Navigated to ${url}`,
  cleared: "Console was cleared",
  clearPrevented: "console.clear() was prevented because the log is preserved",
  uncaught: "Uncaught",
  uncaughtInPromise: "Uncaught (in promise)",
  notRunning: "The preview is not running.",
  failed: (method, url, status) => `${method} ${url} ${String(status)}`,
  build: "build",
  network: "network",
  tests: "tests",
};

export interface PreviewConsoleOptions {
  server: PreviewServer;
  /** The preview origin, whose frames are traced to the workspace. */
  origin: string;
  /** Lines kept; past it the oldest go, and the objects they held are let go. @default 5000 */
  limit?: number;
  /** Requests kept for a network view. @default 1000 */
  networkLimit?: number;
  messages?: Partial<PreviewConsoleMessages>;
}

/** An uncaught error of the preview, traced to the workspace, for its overlay. */
export interface PreviewException {
  id: string;
  /** `Uncaught TypeError`, `Uncaught (in promise) Error`. */
  title: string;
  message: string;
  frames: readonly StackFrame[];
  /** The first frame in the workspace. */
  location?: SourceLocation;
  context: LogContext;
}

/**
 * The console of a running preview, from the host's side: every page load's
 * console, its workers' and its uncaught errors as `LogEntry`s for a
 * `ConsoleLogView`, the build's problems among them, and the requests it
 * made. Lines are cleared when the frame's page reloads unless the log is
 * preserved, or the page reloaded for an update it could not take in place.
 */
export interface PreviewConsole {
  /** Reactive. */
  entries(): readonly LogEntry[];
  /** Reactive: every context lines came from, the page's first. */
  contexts(): readonly LogContext[];
  /** Reactive: the frame's uncaught errors since it loaded, until dismissed. */
  exceptions(): readonly PreviewException[];
  /** Reactive: the requests the preview made, newest last. */
  network(): readonly PreviewNetworkEvent[];
  /** Reactive: lines by level, a repeated line counted each time. */
  counts(): Readonly<Record<LogLevel, number>>;
  /** Reactive. */
  preserveLog(): boolean;
  setPreserveLog(preserve: boolean): void;
  clear(): void;
  /** Forgets the exceptions the overlay shows. */
  dismiss(): void;
  /** Runs `expression` in a context of the frame's page (the page itself by default) and logs it and its value. */
  evaluate(expression: string, context?: string): Promise<void>;
  /**
   * Hears a page's session. The frame's page fills the console; a tab's draws
   * its own overlay, its errors traced here; the tests page's workers log
   * under a context of their own, their errors drawn over nothing.
   */
  attach(session: PreviewSession, shown: "frame" | "tab" | "tests"): void;
  /** Records a request the preview made; a failed one is also a line. */
  record(event: PreviewNetworkEvent): void;
  dispose(): void;
}

interface Held {
  session: PreviewSession;
  context: string;
  refs: number[];
}

const COLOURS: readonly [number, number][] = [
  [0, 31],
  [30, 33],
  [65, 33],
  [150, 32],
  [180, 36],
  [225, 34],
  [290, 35],
  [330, 35],
  [360, 31],
];

const NAMED: Readonly<Record<string, number>> = {
  red: 31,
  crimson: 31,
  darkred: 31,
  tomato: 31,
  orangered: 31,
  orange: 33,
  darkorange: 33,
  gold: 33,
  yellow: 33,
  green: 32,
  lime: 32,
  limegreen: 32,
  seagreen: 32,
  teal: 36,
  cyan: 36,
  aqua: 36,
  turquoise: 36,
  blue: 34,
  royalblue: 34,
  dodgerblue: 34,
  navy: 34,
  steelblue: 34,
  purple: 35,
  magenta: 35,
  fuchsia: 35,
  violet: 35,
  orchid: 35,
  pink: 35,
  hotpink: 35,
  gray: 90,
  grey: 90,
  silver: 90,
  darkgray: 90,
  darkgrey: 90,
};

function hueOf(red: number, green: number, blue: number): number | undefined {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  if (max - min < 24) return undefined;
  const delta = max - min;
  let hue: number;
  if (max === red) hue = ((green - blue) / delta) % 6;
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return (hue * 60 + 360) % 360;
}

/** A CSS colour as the nearest ANSI colour the console draws in arc's tones. */
function ansiColour(value: string): number | undefined {
  const text = value.trim().toLowerCase();
  const named = NAMED[text];
  if (named !== undefined) return named;
  let rgb: number[] | undefined;
  const hex = /^#([0-9a-f]{3,8})$/.exec(text)?.[1];
  if (hex !== undefined) {
    const full = hex.length <= 4 ? hex.replace(/./g, "$&$&") : hex;
    rgb = [0, 2, 4].map((at) => Number.parseInt(full.slice(at, at + 2), 16));
  }
  const functional = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(text);
  if (functional !== null) rgb = [1, 2, 3].map((at) => Number(functional[at]));
  if (rgb === undefined) return undefined;
  const hue = hueOf(rgb[0] ?? 0, rgb[1] ?? 0, rgb[2] ?? 0);
  if (hue === undefined) return 90;
  let best = 31;
  let distance = Infinity;
  for (const [at, code] of COLOURS) {
    if (Math.abs(at - hue) < distance) {
      distance = Math.abs(at - hue);
      best = code;
    }
  }
  return best;
}

const ESC = String.fromCharCode(27);

/**
 * A `%c` style as ANSI codes, which the console draws in arc's tones: the
 * colour by its hue, bold, italic and underline. Nothing else of the page's
 * CSS reaches the playground.
 */
export function cssToAnsi(css: string): string {
  const codes: number[] = [];
  for (const declaration of css.split(";")) {
    const at = declaration.indexOf(":");
    if (at === -1) continue;
    const property = declaration.slice(0, at).trim().toLowerCase();
    const value = declaration
      .slice(at + 1)
      .trim()
      .toLowerCase();
    if (property === "color") {
      const colour = ansiColour(value);
      if (colour !== undefined) codes.push(colour);
    } else if (property === "font-weight" && (value === "bold" || Number(value) >= 600)) {
      codes.push(1);
    } else if (property === "font-style" && value === "italic") codes.push(3);
    else if (property === "text-decoration" && value.includes("underline")) codes.push(4);
  }
  return `${ESC}[0m${codes.map((code) => `${ESC}[${String(code)}m`).join("")}`;
}

function styled(text: string, styles: readonly RemoteStyle[] | undefined): string {
  if (styles === undefined || styles.length === 0) return text;
  let out = "";
  let last = 0;
  for (const style of styles) {
    out += text.slice(last, style.at) + cssToAnsi(style.css);
    last = style.at;
  }
  return `${out + text.slice(last)}${ESC}[0m`;
}

function primitiveValue(value: RemoteValue): InspectedValue | undefined {
  switch (value.kind) {
    case "string":
      return { kind: "string", value: value.text };
    case "number":
    case "bigint":
      return { kind: "decimal", value: value.text };
    case "boolean":
      return { kind: "boolean", value: value.text === "true" };
    case "null":
      return { kind: "null" };
    case "undefined":
      return { kind: "undefined" };
    case "symbol":
      return { kind: "symbol", text: value.text };
    case "accessor":
      return { kind: "other", text: value.text };
    default:
      return undefined;
  }
}

/** A map's key as a preview writes it, `"a"` or `{…}`, read back as a value. */
function keyValue(text: string): InspectedValue {
  if (text.startsWith('"')) {
    try {
      return { kind: "string", value: JSON.parse(text) as string };
    } catch {
      return { kind: "other", text };
    }
  }
  if (/^-?\d+(\.\d+)?(e[+-]?\d+)?n?$/.test(text)) return { kind: "decimal", value: text };
  return { kind: "other", text };
}

/** `ƒ add(a, b)` or `class Point`, as the page described a function. */
function functionOf(description: string): InspectedValue {
  const named = /^class (.*)$/.exec(description);
  if (named !== null) return { kind: "function", name: named[1] ?? "", class: true };
  const call = /^ƒ ([^(]*)\((.*)\)$/.exec(description);
  return { kind: "function", name: call?.[1] ?? description, params: call?.[2] ?? "" };
}

/** An error as the page described it: `TypeError: x is undefined`. */
interface ErrorValue {
  kind: "error";
  name: string;
  message: string;
}

function errorOf(object: RemoteObject): ErrorValue {
  const at = object.description.indexOf(": ");
  return at === -1
    ? { kind: "error", name: object.description, message: "" }
    : {
        kind: "error",
        name: object.description.slice(0, at),
        message: object.description.slice(at + 2),
      };
}

function classTag(object: RemoteObject): string | undefined {
  return object.className === "Object" || object.className === "Array"
    ? undefined
    : object.className;
}

/** A value inside another's preview: a primitive, or an object by its name alone. */
function shallowValue(value: RemoteValue): InspectedValue {
  const simple = primitiveValue(value);
  if (simple !== undefined) return simple;
  const object = value as RemoteObject;
  const tag = classTag(object);
  switch (object.subtype) {
    case "array":
    case "typedarray":
      return {
        kind: "list",
        items: [],
        size: object.size ?? 0,
        ...(tag === undefined ? {} : { tag }),
      };
    case "map":
      return { kind: "map", entries: [], size: object.size ?? 0 };
    case "set":
      return { kind: "set", items: [], size: object.size ?? 0 };
    case "function":
      return functionOf(object.description);
    case "error":
      return errorOf(object);
    case "node":
      return { kind: "node", text: object.description };
    case undefined:
      return { kind: "object", entries: [], more: true, ...(tag === undefined ? {} : { tag }) };
    default:
      return { kind: "other", text: object.description };
  }
}

/** Whether a handle opens: what holds members does, a function or a date does not. */
function opens(object: RemoteObject): boolean {
  return (
    object.ref > 0 &&
    (object.subtype === undefined ||
      object.subtype === "array" ||
      object.subtype === "typedarray" ||
      object.subtype === "map" ||
      object.subtype === "set" ||
      object.subtype === "error" ||
      object.subtype === "node")
  );
}

/** An object as it was when logged: its preview's members, each by its name alone. */
function previewOf(object: RemoteObject): InspectedValue {
  const entries = object.preview?.entries ?? [];
  const more = object.preview?.overflow === true;
  return membersOf(
    object,
    entries.map((entry): Member => ({ key: entry.key, value: shallowValue(entry.value) })),
    more || object.preview === undefined,
  );
}

/** A property of a page's object, its value read for a line. */
interface Member {
  key: string;
  value: InspectedValue;
}

/** An object holding `entries`, which are its properties or its preview's. */
function membersOf(
  object: RemoteObject,
  entries: readonly Member[],
  more: boolean,
): InspectedValue {
  const tag = classTag(object);
  switch (object.subtype) {
    case "array":
    case "typedarray":
      return {
        kind: "list",
        items: entries.filter((entry) => /^\d+$/.test(entry.key)).map((entry) => entry.value),
        size: object.size ?? entries.length,
        ...(tag === undefined ? {} : { tag }),
      };
    case "map":
      return {
        kind: "map",
        entries: entries.map((entry) => ({ key: keyValue(entry.key), value: entry.value })),
        size: object.size ?? entries.length,
      };
    case "set":
      return {
        kind: "set",
        items: entries.map((entry) => entry.value),
        size: object.size ?? entries.length,
      };
    case "error":
      return { ...errorOf(object), entries };
    case "node":
      return {
        kind: "node",
        text: object.description,
        children: entries.map((entry) => entry.value),
      };
    case undefined:
      return {
        kind: "object",
        entries,
        ...(more ? { more: true } : {}),
        ...(tag === undefined ? {} : { tag }),
      };
    default:
      return shallowValue(object);
  }
}

/** What a value says in a line's text, for search and copy. */
function plainText(value: RemoteValue): string {
  if (value.kind === "string") return value.text;
  const simple = primitiveValue(value);
  if (simple !== undefined) return inspectedSummary(simple);
  return inspectedSummary(previewOf(value as RemoteObject));
}

function firstApp(frames: readonly StackFrame[]): SourceLocation | undefined {
  const frame = frames.find((one) => one.inApp === true) ?? undefined;
  if (frame?.filename === undefined || frame.lineno === undefined) return undefined;
  return {
    uri: frame.filename,
    line: frame.lineno,
    ...(frame.colno === undefined ? {} : { column: frame.colno }),
  };
}

function frameLine(frame: StackFrame): string {
  const where = `${frame.filename ?? "<anonymous>"}:${String(frame.lineno ?? 0)}:${String(frame.colno ?? 0)}`;
  return frame.fn === undefined ? `at ${where}` : `at ${frame.fn} (${where})`;
}

function problemKey(problems: readonly Problem[]): string {
  return problems
    .map((one) => `${one.severity} ${one.location.uri}:${String(one.location.line)} ${one.message}`)
    .join("\n");
}

const PAGE: LogContext = { id: "page", label: "page" };

export function previewConsole(options: PreviewConsoleOptions): PreviewConsole {
  const messages: PreviewConsoleMessages = { ...PREVIEW_CONSOLE_ENGLISH, ...options.messages };
  const limit = options.limit ?? 5000;
  const networkLimit = options.networkLimit ?? 1000;
  const mapper: StackMapper = stackMapper(options.origin, (url) => options.server.source(url));
  const BUILD: LogContext = { id: "build", label: messages.build };
  const NETWORK: LogContext = { id: "network", label: messages.network };
  const TESTS: LogContext = { id: "tests", label: messages.tests };

  const [entries, setEntries] = createSignal<readonly LogEntry[]>([]);
  const [exceptions, setExceptions] = createSignal<readonly PreviewException[]>([]);
  const [network, setNetwork] = createSignal<readonly PreviewNetworkEvent[]>([]);
  const [preserve, setPreserve] = createSignal(false);
  const [sessionContexts, setSessionContexts] = createSignal<readonly PreviewContext[]>([]);
  const held = new Map<string, Held>();
  const depths = new Map<string, number>();
  let frame: PreviewSession | undefined;
  let stopFrame: (() => void) | undefined;
  const tabs = new Map<PreviewSession, () => void>();
  let nextId = 0;
  let disposed = false;

  function contextOf(context: PreviewContext): LogContext {
    return { id: context.id, label: context.label };
  }

  function release(ids: Iterable<string>): void {
    const byContext = new Map<string, Held>();
    for (const id of ids) {
      const one = held.get(id);
      if (one === undefined) continue;
      held.delete(id);
      const key = `${String(one.session.id)}\0${one.context}`;
      const group = byContext.get(key);
      if (group === undefined) byContext.set(key, { ...one, refs: [...one.refs] });
      else group.refs.push(...one.refs);
    }
    for (const group of byContext.values()) group.session.release(group.context, group.refs);
  }

  function sameLine(a: LogEntry, b: LogEntry): boolean {
    return (
      a.level === b.level &&
      a.kind === b.kind &&
      a.text === b.text &&
      a.context?.id === b.context?.id &&
      a.group?.depth === b.group?.depth &&
      a.group?.collapsed === undefined &&
      b.group?.collapsed === undefined &&
      a.table === undefined &&
      b.table === undefined &&
      a.location?.uri === b.location?.uri &&
      a.location?.line === b.location?.line &&
      a.location?.column === b.location?.column
    );
  }

  function push(entry: Omit<LogEntry, "id">, hold?: Held): void {
    if (disposed) return;
    const list = untrack(entries);
    const last = list.at(-1);
    const id = String(++nextId);
    const line: LogEntry = { id, ...entry };
    if (last !== undefined && sameLine(last, line)) {
      if (hold !== undefined) hold.session.release(hold.context, hold.refs);
      setEntries([...list.slice(0, -1), { ...last, repeat: (last.repeat ?? 1) + 1 }]);
      return;
    }
    if (hold !== undefined && hold.refs.length > 0) held.set(id, hold);
    const next = [...list, line];
    if (next.length > limit) {
      const dropped = next.splice(0, next.length - limit);
      release(dropped.map((one) => one.id ?? ""));
    }
    setEntries(next);
  }

  /**
   * A value of the page as a line holds it. An object that holds members is
   * `remote`: its preview until it is opened, then its properties as they
   * are, each object among them remote again, so opening goes as deep as
   * the reader does. Every handle read is let go with the line.
   */
  function logValue(
    value: RemoteValue,
    session: PreviewSession,
    context: string,
    refs: number[],
  ): InspectedValue {
    const simple = primitiveValue(value);
    if (simple !== undefined) {
      return value.kind === "string"
        ? { kind: "string", value: styled(value.text, value.styles) }
        : simple;
    }
    const object = value as RemoteObject;
    if (!opens(object)) return shallowValue(object);
    refs.push(object.ref);
    return {
      kind: "remote",
      preview: previewOf(object),
      load: async () => {
        const properties: RemoteProperties = await session.properties(context, object.ref);
        const members: Member[] = properties.entries.map((entry) => ({
          key: entry.key,
          value: logValue(entry.value, session, context, refs),
        }));
        if (properties.overflow > 0) {
          members.push({
            key: "…",
            value: { kind: "other", text: `+${String(properties.overflow)}` },
          });
        }
        return membersOf(object, members, false);
      },
    };
  }

  function argsOf(
    values: readonly RemoteValue[],
    joined: number,
    session: PreviewSession,
    context: string,
    refs: number[],
  ): InspectedValue[] {
    const head = values.slice(0, joined);
    if (joined > 1 && head.every((one) => one.kind === "string")) {
      const text = head
        .map((one) => (one.kind === "string" ? styled(one.text, one.styles) : ""))
        .join("");
      return [
        { kind: "string", value: text },
        ...values.slice(joined).map((one) => logValue(one, session, context, refs)),
      ];
    }
    return values.map((one) => logValue(one, session, context, refs));
  }

  function mapped(frames: readonly RawFrame[] | undefined): StackFrame[] {
    return frames === undefined ? [] : mapper.frames(frames);
  }

  function onConsole(
    event: ConsoleEvent,
    session: PreviewSession,
    context: PreviewContext,
    shownAs: LogContext = contextOf(context),
  ): void {
    const depthKey = `${String(session.id)}\0${context.id}`;
    const depth = depths.get(depthKey) ?? 0;
    if (event.group?.action === "end") {
      depths.set(depthKey, Math.max(0, depth - 1));
      return;
    }
    const refs: number[] = [];
    const args = argsOf(event.args, event.joined ?? 0, session, context.id, refs);
    const called = mapped(event.stack);
    const error = event.args.find(
      (one): one is RemoteObject =>
        one.kind === "object" && one.subtype === "error" && one.stack !== undefined,
    );
    const errorFrames =
      event.level === "error" && error !== undefined ? mapped(error.stack) : undefined;
    const stack =
      errorFrames ?? (event.level === "error" || event.method === "trace" ? called : undefined);
    const location = firstApp(errorFrames ?? called);
    let table: LogTable | undefined;
    if (event.table !== undefined) {
      table = {
        columns: event.table.columns,
        rows: event.table.rows.map((row) => ({
          key: row.key,
          cells: Object.fromEntries(
            Object.entries(row.cells).map(([column, cell]) => [
              column,
              logValue(cell, session, context.id, refs),
            ]),
          ),
        })),
      };
    }
    const start = event.group !== undefined;
    if (start) depths.set(depthKey, depth + 1);
    push(
      {
        level: event.level,
        time: new Date(event.time),
        ...(context.kind === "page" ? {} : { source: context.label }),
        text: [
          event.args
            .slice(0, event.joined ?? 0)
            .map(plainText)
            .join(""),
          ...event.args.slice(event.joined ?? 0).map(plainText),
        ]
          .filter((part, index) => index > 0 || part !== "")
          .join(" "),
        args,
        ...(location === undefined ? {} : { location }),
        ...(stack === undefined || stack.length === 0 ? {} : { stack }),
        ...(start
          ? { group: { depth, collapsed: event.group?.action === "startCollapsed" } }
          : depth > 0
            ? { group: { depth } }
            : {}),
        context: shownAs,
        ...(table === undefined ? {} : { table }),
      },
      { session, context: context.id, refs },
    );
  }

  function onException(
    event: ExceptionEvent,
    session: PreviewSession,
    context: PreviewContext,
    shown: "frame" | "tab" | "tests",
  ): void {
    const value = event.value;
    const frames = mapped(event.stack);
    const location = firstApp(frames);
    const prefix =
      event.kind === "unhandledrejection"
        ? messages.uncaughtInPromise
        : event.kind === "error"
          ? messages.uncaught
          : "";
    const description = value.kind === "object" ? value.description : value.text;
    const errorLike = value.kind === "object" && value.subtype === "error";
    const name = errorLike ? (description.split(":")[0] ?? description) : "";
    const title = errorLike ? `${prefix} ${name}`.trim() : prefix === "" ? description : prefix;
    const message = errorLike ? description.slice(name.length + 1).trim() : description;
    if (shown === "tab") {
      session.overlay({ title, message, frames: frames.map(frameLine) });
      return;
    }
    const refs: number[] = [];
    const text = `${prefix === "" ? "" : `${prefix} `}${description}`;
    push(
      {
        level: "error",
        time: new Date(event.time),
        ...(context.kind === "page" ? {} : { source: context.label }),
        text,
        args:
          errorLike || value.kind !== "object"
            ? [
                {
                  kind: "string",
                  value: value.kind === "string" && prefix === "" ? value.text : text,
                },
              ]
            : [{ kind: "string", value: prefix }, logValue(value, session, context.id, refs)],
        ...(location === undefined ? {} : { location }),
        ...(frames.length === 0 ? {} : { stack: frames }),
        context: shown === "tests" ? TESTS : contextOf(context),
      },
      { session, context: context.id, refs },
    );
    if (shown === "tests") return;
    setExceptions([
      ...untrack(exceptions),
      {
        id: String(nextId),
        title,
        message,
        frames,
        ...(location === undefined ? {} : { location }),
        context: contextOf(context),
      },
    ]);
  }

  function clearEntries(): void {
    release([...held.keys()]);
    setEntries([]);
  }

  function attachFrame(session: PreviewSession): void {
    stopFrame?.();
    const reload = frame !== undefined;
    frame?.close();
    frame = session;
    setExceptions([]);
    if (reload) {
      if (untrack(preserve) || session.reloaded) {
        push({
          level: "info",
          time: new Date(),
          text: messages.navigated(session.url),
          context: PAGE,
        });
      } else {
        clearEntries();
        setNetwork([]);
      }
    }
    setSessionContexts([...session.contexts()]);
    stopFrame = session.listen((event, context) => {
      if (event.type === "context") {
        setSessionContexts([...session.contexts()]);
      } else if (event.type === "console") {
        onConsole(event, session, context);
      } else if (event.type === "exception") {
        onException(event, session, context, "frame");
      } else if (event.type === "clear") {
        if (untrack(preserve)) {
          push({
            level: "info",
            time: new Date(),
            text: messages.clearPrevented,
            context: contextOf(context),
          });
        } else {
          clearEntries();
          push({
            level: "info",
            time: new Date(),
            text: messages.cleared,
            context: contextOf(context),
          });
        }
      }
    });
  }

  const stopBuild = createRoot((dispose) => {
    let shown = "";
    createEffect(
      () => options.server.status(),
      (status) => {
        if (status.state === "building") return;
        const key = problemKey(status.problems);
        if (key === shown) return;
        shown = key;
        for (const problem of status.problems) {
          if (problem.severity !== "error" && problem.severity !== "warning") continue;
          push({
            level: problem.severity === "error" ? "error" : "warn",
            time: new Date(),
            source: problem.source ?? messages.build,
            text: problem.message,
            location: problem.location,
            context: BUILD,
          });
        }
      },
    );
    return dispose;
  });

  function contexts(): readonly LogContext[] {
    const seen = new Map<string, LogContext>([[PAGE.id, PAGE]]);
    for (const context of sessionContexts()) seen.set(context.id, contextOf(context));
    for (const entry of entries()) {
      if (entry.context !== undefined && !seen.has(entry.context.id)) {
        seen.set(entry.context.id, entry.context);
      }
    }
    return [...seen.values()];
  }

  return {
    entries,
    contexts,
    exceptions,
    network,
    counts() {
      const out: Record<LogLevel, number> = { error: 0, warn: 0, info: 0, log: 0, debug: 0 };
      for (const entry of entries()) out[entry.level ?? "log"] += entry.repeat ?? 1;
      return out;
    },
    preserveLog: preserve,
    setPreserveLog: (on) => setPreserve(on),
    clear() {
      clearEntries();
      setNetwork([]);
      setExceptions([]);
    },
    dismiss: () => setExceptions([]),
    async evaluate(expression, context = "page") {
      const target = untrack(sessionContexts).find((one) => one.id === context);
      const logContext = target === undefined ? PAGE : contextOf(target);
      push({ kind: "input", time: new Date(), text: expression, context: logContext });
      const session = frame;
      if (session === undefined) {
        push({
          level: "error",
          kind: "result",
          time: new Date(),
          text: messages.notRunning,
          context: logContext,
        });
        return;
      }
      try {
        const result = await session.evaluate(context, expression);
        const refs: number[] = [];
        if (result.thrown === undefined) {
          push(
            {
              kind: "result",
              time: new Date(),
              text: plainText(result.value),
              args: [logValue(result.value, session, context, refs)],
              context: logContext,
            },
            { session, context, refs },
          );
          return;
        }
        const frames = mapped(result.stack);
        const description =
          result.thrown.kind === "object" ? result.thrown.description : result.thrown.text;
        const text = `${messages.uncaught} ${description}`;
        push(
          {
            level: "error",
            kind: "result",
            time: new Date(),
            text,
            args:
              result.thrown.kind === "object" && result.thrown.subtype !== "error"
                ? [
                    { kind: "string", value: messages.uncaught },
                    logValue(result.thrown, session, context, refs),
                  ]
                : [{ kind: "string", value: text }],
            ...(frames.length === 0 ? {} : { stack: frames }),
            context: logContext,
          },
          { session, context, refs },
        );
      } catch (error) {
        push({
          level: "error",
          kind: "result",
          time: new Date(),
          text: error instanceof Error ? error.message : String(error),
          context: logContext,
        });
      }
    },
    attach(session, shown) {
      if (shown === "frame") {
        attachFrame(session);
        return;
      }
      tabs.get(session)?.();
      tabs.set(
        session,
        session.listen((event, context) => {
          if (event.type === "exception") onException(event, session, context, shown);
          else if (shown === "tests" && event.type === "console") {
            onConsole(event, session, context, TESTS);
          }
        }),
      );
    },
    record(event) {
      if (disposed) return;
      const list = [...untrack(network), event];
      setNetwork(list.length > networkLimit ? list.slice(list.length - networkLimit) : list);
      if (event.status >= 400) {
        push({
          level: "error",
          time: new Date(event.start),
          source: messages.network,
          text: messages.failed(event.method, event.url, event.status),
          context: NETWORK,
        });
      }
    },
    dispose() {
      disposed = true;
      stopBuild();
      stopFrame?.();
      for (const stop of tabs.values()) stop();
      tabs.clear();
      release([...held.keys()]);
    },
  };
}
