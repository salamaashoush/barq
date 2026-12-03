export const CHART_KINDS = ["bar", "line", "pie"] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

/** Maximum categories along a chart's axis. */
export const MAX_CHART_LABELS = 24;
/** Maximum series differentiated by colour. */
export const MAX_CHART_SERIES = 4;
/** Maximum pie slices before remaining slices fold into one "Other" slice. */
export const MAX_PIE_SLICES = 6;

export interface ChartSeries {
  name: string;
  values: (number | null)[];
}

export interface ChartUnit {
  text: string;
  before: boolean;
}

/** A chart as stored in a document: categories, series, and optional display metadata. */
export interface ChartData {
  kind: ChartKind;
  title: string;
  description?: string;
  xTitle: string;
  yTitle: string;
  labels: string[];
  series: ChartSeries[];
  stacked?: boolean;
  unit?: ChartUnit;
  opens?: "chart" | "table";
}

export interface ChartCellPosition {
  row: number;
  column: number;
}

/**
 * Cells copied from a spreadsheet (rows separated by newlines, cells by tabs),
 * as Excel, Google Sheets, and LibreOffice place them on the clipboard.
 * Returns `null` for single-cell text so normal paste keeps working.
 */
export function gridOf(text: string): string[][] | null {
  const trimmed = text.replace(/\r?\n$/u, "");
  if (!/[\t\n]/u.test(trimmed)) return null;
  const rows = trimmed.split(/\r?\n/u);
  return rows.map((row) => row.split("\t").map((cell) => cell.trim()));
}

const EASTERN = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN = "۰۱۲۳۴۵۶۷۸۹";

/**
 * Parses a number copied from a spreadsheet: Arabic-Indic and Persian digits,
 * thousands separators, decimal commas, and trailing percent signs all read.
 */
export function numberOf(text: string): number | null {
  let plain = text
    .trim()
    .replaceAll(/[٠-٩۰-۹]/gu, (digit) =>
      String(Math.max(EASTERN.indexOf(digit), PERSIAN.indexOf(digit))),
    )
    .replaceAll(/[\s\u00a0\u202f٬]/gu, "")
    .replace("٫", ".")
    .replace(/%$/u, "");
  if (plain === "") return null;
  const comma = plain.lastIndexOf(",");
  const point = plain.lastIndexOf(".");
  if (comma >= 0 && point >= 0) {
    plain = comma > point ? plain.replaceAll(".", "").replace(",", ".") : plain.replaceAll(",", "");
  } else if (comma >= 0) {
    plain = /^-?\d{1,3}(?:,\d{3})+$/u.test(plain)
      ? plain.replaceAll(",", "")
      : plain.replace(",", ".");
  }
  if (!/^-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?$/iu.test(plain)) return null;
  const value = Number(plain);
  return Number.isFinite(value) ? value : null;
}

function isWholeTable(grid: readonly string[][]): boolean {
  const [head, ...body] = grid;
  if (head === undefined || body.length === 0 || head.length <= 1) return false;
  const hasSeriesHeaders = head.slice(1).some((cell) => cell !== "" && numberOf(cell) === null);
  const hasRowLabels = body.some((row) => {
    const first = row[0] ?? "";
    return first !== "" && numberOf(first) === null;
  });
  return hasSeriesHeaders && hasRowLabels;
}

/**
 * Pastes a spreadsheet grid into a chart starting at `at` (or from row 0,
 * column 0 when the grid includes both column headers and row labels).
 * Expands rows and series up to `MAX_CHART_LABELS` / `MAX_CHART_SERIES`.
 */
export function pasteIntoChart(
  chart: ChartData,
  grid: readonly string[][],
  at: ChartCellPosition,
): ChartData {
  const from = isWholeTable(grid) ? { row: 0, column: 0 } : at;
  const most = chart.kind === "pie" ? 1 : MAX_CHART_SERIES;
  const rowsNeeded = Math.min(
    MAX_CHART_LABELS,
    Math.max(chart.labels.length, from.row + grid.length - 1),
  );
  const widest = grid.reduce((max, row) => Math.max(max, row.length), 0);
  const seriesNeeded = Math.max(chart.series.length, Math.min(most, from.column + widest - 1));
  const labels = Array.from({ length: rowsNeeded }, (_, index) => chart.labels[index] ?? "");
  const series: ChartSeries[] = Array.from({ length: seriesNeeded }, (_, index) => {
    const kept = chart.series[index];
    return {
      name: kept?.name ?? "",
      values: Array.from({ length: rowsNeeded }, (__, row) => kept?.values[row] ?? null),
    };
  });
  for (let offset = 0; offset < grid.length; offset++) {
    const cells = grid[offset];
    if (cells === undefined) continue;
    const row = from.row + offset;
    for (let across = 0; across < cells.length; across++) {
      const cell = cells[across] ?? "";
      const column = from.column + across;
      if (row === 0 && column === 0) continue;
      if (row === 0) {
        const named = column <= most ? series[column - 1] : undefined;
        if (named !== undefined) named.name = cell.slice(0, 60);
        continue;
      }
      if (row > rowsNeeded) continue;
      if (column === 0) {
        labels[row - 1] = cell.slice(0, 60);
        continue;
      }
      const target = column <= most ? series[column - 1] : undefined;
      if (target !== undefined) target.values[row - 1] = numberOf(cell);
    }
  }
  return { ...chart, labels, series };
}

/** Formats a chart value with its optional prefix/suffix unit. */
export function formatChartValue(value: number, locale: string, unit?: ChartUnit): string {
  const formatted = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
  if (unit === undefined || unit.text.trim() === "") return formatted;
  const u = unit.text.trim();
  const glued = /^[$€£¥%°]$/u.test(u);
  if (unit.before) return glued ? `${u}${formatted}` : `${u} ${formatted}`;
  return glued ? `${formatted}${u}` : `${formatted} ${u}`;
}
