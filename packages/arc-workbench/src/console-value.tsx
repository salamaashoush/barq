import { type Child, For, Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import {
  type InspectedEntry,
  type InspectedValue,
  ValueInspector,
  inspectedJson,
} from "@barqjs/arc";
import { arcLayer as arc, fg, type } from "@barqjs/arc/style";
import { Spinner } from "@barqjs/ui/spinner";

/**
 * A value a log line holds. Plain values are `InspectedValue`s; `remote` is
 * an object of another realm, a preview page's: the line shows it as it was
 * when logged, one level deep, and `load` reads it as it is when the line
 * opens it, as a browser's devtools do.
 */
export type LogValue = InspectedValue | RemoteLogValue;

/** An object of another realm, as a log line holds it. */
export interface RemoteLogValue {
  kind: "remote";
  /** `Array(3)`, `Map(2)`, `Foo`, `TypeError: x is undefined`, `<div id="root">`, `ƒ add(a, b)`. */
  description: string;
  /** How the preview is drawn: `array`, `typedarray`, `map`, `set`, `error`, `function`, `node`, ... */
  subtype?: string;
  /** The value when it was logged, one level deep: a list or an object. */
  preview?: InspectedValue;
  /** The preview leaves entries out. */
  overflow?: boolean;
  load: () => Promise<InspectedValue>;
}

/** `console.table`'s grid: a row per entry of the data, a column per key. */
export interface LogTableRow {
  key: string;
  cells: Readonly<Record<string, LogValue>>;
}

export interface LogTable {
  columns: readonly string[];
  rows: readonly LogTableRow[];
}

export const logValueStyles = variants({
  slots: {
    string: arc({ color: "var(--code-string)" }),
    number: arc({ color: "var(--code-number)" }),
    keyword: arc({ color: "var(--code-keyword)" }),
    muted: fg.muted,
    key: arc({ color: "var(--code-type)" }),
    fn: arc({ fontStyle: "italic" }),
    tree: arc({ whiteSpace: "normal", minWidth: "20rem", alignSelf: "flex-start" }),
    loading: arc(fg.muted, { display: "inline-flex", alignItems: "center", gap: "4px" }),
    gone: arc(fg.muted, { fontStyle: "italic" }),
    table: arc(type.numeric, {
      alignSelf: "flex-start",
      borderCollapse: "collapse",
      marginBlock: "2px",
      "& th, & td": {
        border: "1px solid var(--border)",
        paddingInline: "6px",
        textAlign: "start",
        verticalAlign: "top",
        maxWidth: "24rem",
        overflow: "hidden",
        textOverflow: "ellipsis",
      },
      "& th": { fontWeight: "var(--font-weight-semibold)", backgroundColor: "var(--muted)" },
    }),
  },
});

type Slots = ReturnType<typeof logValueStyles>;

/** The most entries a preview draws inline before it says there are more. */
const INLINE_ENTRIES = 5;

/** Whether a value opens into a tree; an error does not, as its line shows its stack. */
export function isOpenable(value: LogValue): boolean {
  if (value.kind === "remote") return value.subtype !== "error";
  if (value.kind === "list") return value.items.length > 0;
  if (value.kind === "object") return value.entries.length > 0;
  return false;
}

/** A value's one-line text, for search and the clipboard. */
export function logValueText(value: LogValue, top = true): string {
  switch (value.kind) {
    case "string":
      return top ? value.value : JSON.stringify(value.value);
    case "remote":
      return value.description;
    case "other":
      return value.text;
    case "list":
      return `(${String(value.items.length)}) [${value.items
        .slice(0, INLINE_ENTRIES)
        .map((item) => logValueText(item, false))
        .join(", ")}]`;
    case "object":
      return `${value.tag === undefined ? "" : `${value.tag} `}{${value.entries
        .slice(0, INLINE_ENTRIES)
        .map((entry) => `${entry.key}: ${logValueText(entry.value, false)}`)
        .join(", ")}}`;
    default:
      return inspectedJson(value);
  }
}

function nested(value: InspectedValue, c: Slots): Child {
  switch (value.kind) {
    case "string":
      return <span class={c.string}>{JSON.stringify(value.value)}</span>;
    case "integer":
      return <span class={c.number}>{value.value.toString()}</span>;
    case "decimal":
      return <span class={c.number}>{value.value}</span>;
    case "boolean":
      return <span class={c.keyword}>{String(value.value)}</span>;
    case "null":
      return <span class={c.keyword}>null</span>;
    case "time":
      return <span class={c.string}>{value.value}</span>;
    case "list":
      return <span>{`Array(${String(value.items.length)})`}</span>;
    case "object":
      return <span>{value.tag ?? "{…}"}</span>;
    case "other":
      return (
        <span
          class={
            value.text === "undefined" ? c.muted : value.text.startsWith("ƒ") ? c.fn : undefined
          }
        >
          {value.text}
        </span>
      );
    default:
      return <span>{inspectedJson(value)}</span>;
  }
}

function joined(items: readonly Child[]): Child[] {
  return items.flatMap((item, index) => (index === 0 ? [item] : [", ", item]));
}

function entriesOf(value: InspectedValue | undefined): InspectedEntry[] {
  if (value === undefined) return [];
  if (value.kind === "list")
    return value.items.map((item, index) => ({ key: String(index), value: item }));
  if (value.kind === "object")
    return value.entries.map((entry) => ({ key: entry.key, value: entry.value }));
  return [];
}

/** An object's preview: `{a: 1, b: {…}}`, `(3) [1, 2, 3]`, `Map(1) {"a" => 1}`. */
function preview(value: LogValue, c: Slots): Child {
  if (value.kind === "list") {
    const shown = value.items.slice(0, INLINE_ENTRIES * 20);
    return (
      <>
        <span class={c.muted}>{`(${String(value.items.length)}) `}</span>
        {"["}
        {joined(shown.map((item) => nested(item, c)))}
        {value.items.length > shown.length ? ", …" : ""}
        {"]"}
      </>
    );
  }
  if (value.kind === "object") {
    const shown = value.entries.slice(0, INLINE_ENTRIES);
    return (
      <>
        {value.tag === undefined ? "" : `${value.tag} `}
        {"{"}
        {joined(
          shown.map((entry) => (
            <>
              <span class={c.key}>{entry.key}</span>
              {": "}
              {nested(entry.value, c)}
            </>
          )),
        )}
        {value.entries.length > shown.length ? ", …" : ""}
        {"}"}
      </>
    );
  }
  if (value.kind !== "remote") return nested(value, c);
  const entries = entriesOf(value.preview);
  const more = value.overflow === true ? ", …" : "";
  switch (value.subtype) {
    case "array":
    case "typedarray": {
      const count = /\((\d+)\)$/.exec(value.description)?.[1] ?? String(entries.length);
      const name = value.description.replace(/\(\d+\)$/, "");
      return (
        <>
          <span class={c.muted}>{`${name === "Array" ? "" : name}(${count}) `}</span>
          {"["}
          {joined(entries.map((entry) => nested(entry.value, c)))}
          {more}
          {"]"}
        </>
      );
    }
    case "map":
      return (
        <>
          {`${value.description} {`}
          {joined(
            entries.map((entry) => (
              <>
                <span class={c.key}>{entry.key}</span>
                {" => "}
                {nested(entry.value, c)}
              </>
            )),
          )}
          {more}
          {"}"}
        </>
      );
    case "set":
      return (
        <>
          {`${value.description} {`}
          {joined(entries.map((entry) => nested(entry.value, c)))}
          {more}
          {"}"}
        </>
      );
    case "function":
      return <span class={c.fn}>{value.description}</span>;
    case undefined:
      if (value.preview === undefined) return <span>{value.description}</span>;
      return (
        <>
          {value.description === "Object" ? "" : `${value.description} `}
          {"{"}
          {joined(
            entries.map((entry) => (
              <>
                <span class={c.key}>{entry.key}</span>
                {": "}
                {nested(entry.value, c)}
              </>
            )),
          )}
          {more}
          {"}"}
        </>
      );
    default:
      return <span>{value.description}</span>;
  }
}

export interface LogValueInlineProps {
  value: LogValue;
}

/** A value on one line, as a browser's console draws it inside a line; a string is quoted. */
export function LogValueInline(props: LogValueInlineProps) {
  const c = logValueStyles();
  function draw(): Child {
    const value = props.value;
    if (value.kind === "remote" || value.kind === "list" || value.kind === "object") {
      return preview(value, c);
    }
    return nested(value, c);
  }
  return <span data-slot="console-log-value">{draw()}</span>;
}

export interface LogValueTreeProps {
  value: LogValue;
  "aria-label": string;
  /** Says a value its realm has let go is gone. */
  goneLabel: string;
}

/** A value opened: read now when it is a handle, then drawn as a tree that folds. */
export function LogValueTree(props: LogValueTreeProps) {
  const c = logValueStyles();
  const [loaded, setLoaded] = createSignal<InspectedValue | "gone" | undefined>(
    props.value.kind === "remote" ? undefined : props.value,
  );
  if (props.value.kind === "remote") {
    props.value.load().then(
      (value) => setLoaded(value),
      () => setLoaded("gone"),
    );
  }
  return (
    <div class={c.tree} data-slot="console-log-tree">
      <Show
        when={loaded()}
        fallback={
          <span class={c.loading}>
            <Spinner />
          </span>
        }
      >
        {(value) => (
          <Show when={value() !== "gone"} fallback={<span class={c.gone}>{props.goneLabel}</span>}>
            <ValueInspector
              aria-label={props["aria-label"]}
              name={props["aria-label"]}
              value={value() as InspectedValue}
            />
          </Show>
        )}
      </Show>
    </div>
  );
}

export interface LogTableViewProps {
  table: LogTable;
  indexLabel: string;
}

/** `console.table`'s grid. */
export function LogTableView(props: LogTableViewProps) {
  const c = logValueStyles();
  return (
    <table class={c.table} data-slot="console-log-table">
      <thead>
        <tr>
          <th scope="col">{props.indexLabel}</th>
          <For each={props.table.columns}>{(column: string) => <th scope="col">{column}</th>}</For>
        </tr>
      </thead>
      <tbody>
        <For each={props.table.rows}>
          {(row: LogTableRow) => (
            <tr>
              <th scope="row">{row.key}</th>
              <For each={props.table.columns}>
                {(column: string) => {
                  const cell = row.cells[column];
                  return <td>{cell === undefined ? "" : <LogValueInline value={cell} />}</td>;
                }}
              </For>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}
