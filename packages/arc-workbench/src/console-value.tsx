import { For } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { type InspectedValue, ValueInspector, inspectedSummary } from "@barqjs/arc";
import { arcLayer as arc, type } from "@barqjs/arc/style";

/** `console.table`'s grid: a row per entry of the data, a column per key. */
export interface LogTableRow {
  key: string;
  cells: Readonly<Record<string, InspectedValue>>;
}

export interface LogTable {
  columns: readonly string[];
  rows: readonly LogTableRow[];
}

export const logTableStyles = variants({
  slots: {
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

/** Whether a value opens into a tree under its line; an error does not, as its line shows its stack. */
export function isOpenable(value: InspectedValue): boolean {
  switch (value.kind) {
    case "remote":
      return value.preview.kind !== "error";
    case "list":
    case "set":
      return value.items.length > 0;
    case "object":
    case "map":
      return value.entries.length > 0;
    case "node":
      return (value.children?.length ?? 0) > 0;
    default:
      return false;
  }
}

/** A value's text in a line, for search and the clipboard: a string as it is, the rest on one line. */
export function logValueText(value: InspectedValue): string {
  return value.kind === "string" ? value.value : inspectedSummary(value);
}

export interface LogTableViewProps {
  table: LogTable;
  indexLabel: string;
}

/** `console.table`'s grid. */
export function LogTableView(props: LogTableViewProps) {
  const c = logTableStyles();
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
                  return (
                    <td>{cell === undefined ? "" : <ValueInspector inline value={cell} />}</td>
                  );
                }}
              </For>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}
