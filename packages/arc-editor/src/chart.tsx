import { For, Show, createSignal, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { ChartColumn } from "@barqjs/lucide/icons/chart-column";
import { Plus } from "@barqjs/lucide/icons/plus";
import { X } from "@barqjs/lucide/icons/x";
import { Button } from "@barqjs/ui/button";
import { Checkbox } from "@barqjs/ui/checkbox";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { tokens } from "@barqjs/ui/theme/tokens";
import type { ElementFormatType, LexicalNode } from "lexical";

import { IconButton, SegmentedControl } from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  fg,
  gap,
  layout,
  place,
  plainList,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { BlockEditActions, BlockEditDialog } from "./block-edit.tsx";
import { type BlockProps, defineBlock, storedBlockData } from "./blocks.tsx";
import {
  CHART_KINDS,
  type ChartData,
  type ChartKind,
  MAX_CHART_LABELS,
  MAX_CHART_SERIES,
  MAX_PIE_SLICES,
  formatChartValue,
  gridOf,
  pasteIntoChart,
} from "./chart-paste.ts";
import { type EditorExtension, defineEditorExtension } from "./extension.ts";
import { type ImageSize, sizeAndAlignment } from "./picture.tsx";
import { blockGap, documentStyles } from "./theme.ts";

export interface ChartBlockData {
  chart: ChartData;
  size?: ImageSize;
}

export const NEW_CHART: ChartData = {
  kind: "bar",
  title: "",
  xTitle: "",
  yTitle: "",
  labels: ["Q1", "Q2", "Q3", "Q4"],
  series: [{ name: "Series 1", values: [24, 38, 31, 46] }],
};

const SERIES_COLOURS = [
  "var(--info)",
  "var(--success)",
  "var(--warning)",
  "var(--danger)",
  "var(--primary)",
  "var(--muted-foreground)",
] as const;

function seriesColour(index: number): string {
  return SERIES_COLOURS[index % SERIES_COLOURS.length] ?? "var(--primary)";
}

export const chartStyles = variants({
  slots: {
    figure: arc(surface.card, layout.column, gap[3], place.padded, blockGap, {
      marginInline: space.x0,
    }),
    header: arc(layout.row, layout.between, layout.wrap, gap[2]),
    titleGroup: arc(layout.column, gap[0.5], layout.minZero),
    title: arc(type.label),
    description: arc(type.meta),
    svg: arc({ width: "100%", height: "auto", display: "block", overflow: "visible" }),
    legend: arc(plainList, layout.row, layout.wrap, gap[3], type.xs, fg.muted),
    legendItem: arc(layout.inlineRow, gap[1.5]),
    swatch: arc(rounded.xs, { width: "0.625rem", height: "0.625rem", display: "inline-block" }),
    tableWrap: arc(layout.scrollInline),
    table: arc(type.sm, {
      width: "100%",
      borderCollapse: "collapse",
      fontVariantNumeric: "tabular-nums",
    }),
    th: arc(type.xs, type.medium, fg.muted, edge.bottom, {
      paddingBlock: space.x1_5,
      paddingInline: space.x2,
      textAlign: "start",
    }),
    td: arc(edge.bottom, {
      paddingBlock: space.x1_5,
      paddingInline: space.x2,
      textAlign: "start",
    }),
    actions: arc(layout.row, layout.end, gap[1]),
    editorGrid: arc(layout.column, gap[3]),
    twoCol: arc({
      display: "grid",
      gap: space.x3,
      gridTemplateColumns: "repeat(auto-fit, minmax(min(10rem, 100%), 1fr))",
    }),
    dataGridWrap: arc(layout.scrollInline, edge.all, rounded.md, place.paddedStrip),
    dataTable: arc({ width: "100%", borderCollapse: "collapse" }),
    cellHead: arc(type.xs, fg.muted, { padding: space.x1, textAlign: "start" }),
    cellBody: arc({ padding: space.x0_5 }),
    headerCellRow: arc(layout.row, gap[1]),
    rowActions: arc(layout.row, layout.wrap, gap[2]),
    checkRow: arc(layout.row, gap[2], type.sm),
  },
  variants: {
    size: {
      small: { figure: arc({ maxWidth: "24rem" }) },
      medium: { figure: arc({ maxWidth: "36rem" }) },
      large: { figure: arc({ maxWidth: "48rem" }) },
      full: { figure: arc({ maxWidth: "100%" }) },
    },
    align: {
      start: {},
      center: { figure: arc({ marginInline: "auto" }) },
      end: { figure: arc({ marginInlineStart: "auto" }) },
    },
  },
  defaults: { size: "large", align: "center" },
});

function alignOf(format: ElementFormatType): "start" | "center" | "end" {
  if (format === "left" || format === "start") return "start";
  if (format === "right" || format === "end") return "end";
  return "center";
}

const NICE_STEPS = [1, 2, 2.5, 3, 4, 5, 10] as const;

function niceMax(rawMax: number): number {
  if (rawMax <= 0) return 10;
  const power = 10 ** Math.floor(Math.log10(rawMax));
  const scaled = rawMax / power;
  const top = NICE_STEPS.find((step) => scaled <= step) ?? 10;
  return top * power;
}

interface PieSlice {
  label: string;
  value: number;
  colour: string;
  path: string;
}

function pieSlices(chart: ChartData): PieSlice[] {
  const first = chart.series[0];
  if (first === undefined) return [];
  const raw = chart.labels
    .map((label, i) => ({ label: label || `Item ${String(i + 1)}`, value: first.values[i] ?? 0 }))
    .filter((entry) => entry.value > 0);
  if (raw.length === 0) return [];
  const grouped =
    raw.length > MAX_PIE_SLICES
      ? [
          ...raw.slice(0, MAX_PIE_SLICES - 1),
          {
            label: "Other",
            value: raw.slice(MAX_PIE_SLICES - 1).reduce((sum, e) => sum + e.value, 0),
          },
        ]
      : raw;
  const total = grouped.reduce((sum, e) => sum + e.value, 0);
  const cx = 140;
  const cy = 110;
  const r = 88;
  let angle = -Math.PI / 2;
  return grouped.map((entry, idx) => {
    const sweep = (entry.value / total) * Math.PI * 2;
    const end = angle + sweep;
    if (grouped.length === 1) {
      const path = `M ${String(cx)} ${String(cy - r)} A ${String(r)} ${String(r)} 0 1 1 ${String(cx - 0.01)} ${String(cy - r)} Z`;
      return { label: entry.label, value: entry.value, colour: seriesColour(idx), path };
    }
    const x1 = cx + r * Math.cos(angle);
    const y1 = cy + r * Math.sin(angle);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const largeArc = sweep > Math.PI ? 1 : 0;
    const path = `M ${String(cx)} ${String(cy)} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${String(r)} ${String(r)} 0 ${String(largeArc)} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
    angle = end;
    return { label: entry.label, value: entry.value, colour: seriesColour(idx), path };
  });
}

export interface ChartViewProps {
  chart: ChartData;
  size?: ImageSize;
  format?: ElementFormatType;
  selected?: boolean;
  actions?: ReturnType<() => import("@barqjs/core").Child>;
}

/** Accessible bar, line, and pie chart with an inline data-table toggle. */
export function ChartView(props: ChartViewProps) {
  const locale = useLocale();
  const [mode, setMode] = createSignal<"chart" | "table">(props.chart.opens ?? "chart", {
    ownedWrite: true,
  });

  function cls() {
    return chartStyles({
      size: props.size ?? "large",
      align: alignOf(props.format ?? ""),
    });
  }

  function activeSeries() {
    return props.chart.kind === "pie" ? props.chart.series.slice(0, 1) : props.chart.series;
  }

  function maxDomain(): number {
    const chart = props.chart;
    if (chart.kind === "bar" && chart.stacked === true) {
      let peak = 0;
      for (let i = 0; i < chart.labels.length; i++) {
        let total = 0;
        for (const s of chart.series) total += Math.max(0, s.values[i] ?? 0);
        if (total > peak) peak = total;
      }
      return niceMax(peak);
    }
    let peak = 0;
    for (const s of activeSeries()) {
      for (const v of s.values) {
        if (v !== null && v > peak) peak = v;
      }
    }
    return niceMax(peak);
  }

  const plotW = 460;
  const plotH = 210;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 34;

  function renderCartesian() {
    const chart = props.chart;
    const series = activeSeries();
    const count = Math.max(1, chart.labels.length);
    const maxVal = maxDomain();
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      val: maxVal * t,
      y: padT + plotH * (1 - t),
    }));
    const slotW = plotW / count;

    return (
      <svg
        viewBox={`0 0 ${String(padL + plotW + padR)} ${String(padT + plotH + padB)}`}
        class={cls().svg}
        role="img"
        aria-label={chart.title || "Chart"}
      >
        <For each={ticks}>
          {(tick) => (
            <g>
              <line
                x1={padL}
                x2={padL + plotW}
                y1={tick.y}
                y2={tick.y}
                stroke={tokens.border}
                stroke-width="1"
              />
              <text
                x={padL - 8}
                y={tick.y + 4}
                text-anchor="end"
                font-size="11"
                fill={tokens.mutedForeground}
              >
                {formatChartValue(tick.val, locale().locale, chart.unit)}
              </text>
            </g>
          )}
        </For>

        <Show
          when={chart.kind === "bar"}
          fallback={
            <For each={series}>
              {(s, sIdx) => {
                function linePath(): string {
                  let d = "";
                  let started = false;
                  for (let i = 0; i < chart.labels.length; i++) {
                    const v = s.values[i];
                    if (v === null || v === undefined) {
                      started = false;
                      continue;
                    }
                    const x = padL + slotW * (i + 0.5);
                    const y = padT + plotH * (1 - Math.max(0, v) / maxVal);
                    d += `${started ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
                    started = true;
                  }
                  return d;
                }
                return (
                  <g>
                    <path
                      d={linePath()}
                      fill="none"
                      stroke={seriesColour(sIdx())}
                      stroke-width="2.5"
                      stroke-linejoin="round"
                    />
                    <For each={chart.labels}>
                      {(_, i) => {
                        function v(): number | null | undefined {
                          return s.values[i()];
                        }
                        return (
                          <Show when={v() !== null && v() !== undefined}>
                            <circle
                              cx={padL + slotW * (i() + 0.5)}
                              cy={padT + plotH * (1 - Math.max(0, v() ?? 0) / maxVal)}
                              r="4"
                              fill={seriesColour(sIdx())}
                            />
                          </Show>
                        );
                      }}
                    </For>
                  </g>
                );
              }}
            </For>
          }
        >
          <For each={chart.labels}>
            {(_, i) => {
              const groupW = slotW * 0.72;
              const groupX = padL + slotW * i() + (slotW - groupW) / 2;
              if (chart.stacked === true) {
                function stackedBars() {
                  let running = 0;
                  return series.map((s, sIdx) => {
                    const val = Math.max(0, s.values[i()] ?? 0);
                    const h = (val / maxVal) * plotH;
                    const y = padT + plotH - ((running + val) / maxVal) * plotH;
                    running += val;
                    return { y, h, colour: seriesColour(sIdx) };
                  });
                }
                return (
                  <For each={stackedBars()}>
                    {(bar) => (
                      <rect
                        x={groupX}
                        y={bar.y}
                        width={groupW}
                        height={Math.max(0, bar.h)}
                        rx="2"
                        fill={bar.colour}
                      />
                    )}
                  </For>
                );
              }
              const barW = groupW / Math.max(1, series.length);
              return (
                <For each={series}>
                  {(s, sIdx) => {
                    function val(): number {
                      return Math.max(0, s.values[i()] ?? 0);
                    }
                    function h(): number {
                      return (val() / maxVal) * plotH;
                    }
                    return (
                      <rect
                        x={groupX + sIdx() * barW + 1}
                        y={padT + plotH - h()}
                        width={Math.max(2, barW - 2)}
                        height={Math.max(0, h())}
                        rx="2"
                        fill={seriesColour(sIdx())}
                      />
                    );
                  }}
                </For>
              );
            }}
          </For>
        </Show>

        <For each={chart.labels}>
          {(label, i) => (
            <text
              x={padL + slotW * (i() + 0.5)}
              y={padT + plotH + 18}
              text-anchor="middle"
              font-size="11"
              fill={tokens.mutedForeground}
            >
              {label}
            </text>
          )}
        </For>
      </svg>
    );
  }

  function renderPie() {
    function slices(): PieSlice[] {
      return pieSlices(props.chart);
    }
    return (
      <svg
        viewBox="0 0 280 220"
        class={cls().svg}
        style={{ maxWidth: "18rem", marginInline: "auto" }}
        role="img"
        aria-label={props.chart.title || "Pie chart"}
      >
        <For each={slices()}>
          {(slice) => (
            <path d={slice.path} fill={slice.colour} stroke={tokens.background} stroke-width="1.5">
              <title>{`${slice.label}: ${formatChartValue(slice.value, locale().locale, props.chart.unit)}`}</title>
            </path>
          )}
        </For>
      </svg>
    );
  }

  function renderTable() {
    return (
      <div class={cls().tableWrap}>
        <table class={cls().table}>
          <thead>
            <tr>
              <th scope="col" class={cls().th}>
                {props.chart.xTitle || "Category"}
              </th>
              <For each={activeSeries()}>
                {(s, idx) => (
                  <th scope="col" class={cls().th}>
                    {s.name || `Series ${String(idx() + 1)}`}
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={props.chart.labels}>
              {(label, rIdx) => (
                <tr>
                  <td class={cls().td}>{label}</td>
                  <For each={activeSeries()}>
                    {(s) => {
                      function val(): number | null | undefined {
                        return s.values[rIdx()];
                      }
                      return (
                        <td class={cls().td}>
                          {val() === null || val() === undefined
                            ? "—"
                            : formatChartValue(val() as number, locale().locale, props.chart.unit)}
                        </td>
                      );
                    }}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <figure
      class={arc(
        cls().figure,
        props.selected === true ? documentStyles().blockSelected : undefined,
      )}
      data-slot="editor-chart"
      data-kind={props.chart.kind}
    >
      <div class={cls().header}>
        <div class={cls().titleGroup}>
          <Show when={props.chart.title.trim() !== ""}>
            <figcaption class={cls().title} dir="auto">
              {props.chart.title}
            </figcaption>
          </Show>
          <Show when={(props.chart.description ?? "").trim() !== ""}>
            <p class={cls().description} dir="auto">
              {props.chart.description}
            </p>
          </Show>
        </div>
        <SegmentedControl
          size="sm"
          aria-label="Chart view"
          value={mode()}
          onChange={(v: string) => setMode(v === "table" ? "table" : "chart")}
          items={[
            { value: "chart", label: "Chart" },
            { value: "table", label: "Table" },
          ]}
        />
      </div>

      <Show when={mode() === "chart"} fallback={renderTable()}>
        <Show when={props.chart.kind === "pie"} fallback={renderCartesian()}>
          {renderPie()}
        </Show>
        <ul class={cls().legend} data-slot="chart-legend">
          <Show
            when={props.chart.kind === "pie"}
            fallback={
              <For each={activeSeries()}>
                {(s, idx) => (
                  <li class={cls().legendItem}>
                    <span
                      class={cls().swatch}
                      style={{ backgroundColor: seriesColour(idx()) }}
                      aria-hidden="true"
                    />
                    <span>{s.name || `Series ${String(idx() + 1)}`}</span>
                  </li>
                )}
              </For>
            }
          >
            <For each={pieSlices(props.chart)}>
              {(slice) => (
                <li class={cls().legendItem}>
                  <span
                    class={cls().swatch}
                    style={{ backgroundColor: slice.colour }}
                    aria-hidden="true"
                  />
                  <span>
                    {`${slice.label} (${formatChartValue(slice.value, locale().locale, props.chart.unit)})`}
                  </span>
                </li>
              )}
            </For>
          </Show>
        </ul>
      </Show>

      {props.actions}
    </figure>
  );
}

export interface ChartEditorProps {
  chart: ChartData;
  onChange: (next: ChartData) => void;
}

function parseCell(raw: string): number | null {
  const value = Number(raw.replace(",", "."));
  return raw.trim() === "" || !Number.isFinite(value) ? null : value;
}

/** Structured editor for a chart's metadata and spreadsheet-pasteable data grid. */
export function ChartEditor(props: ChartEditorProps) {
  const cls = chartStyles();
  const titleId = createUniqueId();
  const descId = createUniqueId();
  const unitId = createUniqueId();

  function visibleSeries() {
    return props.chart.kind === "pie" ? props.chart.series.slice(0, 1) : props.chart.series;
  }

  function setValue(row: number, col: number, value: number | null): void {
    props.onChange({
      ...props.chart,
      series: props.chart.series.map((s, sIdx) =>
        sIdx === col ? { ...s, values: s.values.map((v, rIdx) => (rIdx === row ? value : v)) } : s,
      ),
    });
  }

  function onPasteGrid(event: ClipboardEvent): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.dataset.row === undefined) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    const grid = gridOf(text);
    if (grid === null) return;
    event.preventDefault();
    props.onChange(
      pasteIntoChart(props.chart, grid, {
        row: Number(target.dataset.row),
        column: Number(target.dataset.column ?? "0"),
      }),
    );
  }

  return (
    <div class={cls.editorGrid} data-slot="chart-editor">
      <SegmentedControl
        size="sm"
        aria-label="Chart type"
        value={props.chart.kind}
        onChange={(next: string) => props.onChange({ ...props.chart, kind: next as ChartKind })}
        items={CHART_KINDS.map((k) => ({
          value: k,
          label: k === "bar" ? "Bar" : k === "line" ? "Line" : "Pie",
        }))}
      />

      <Field>
        <FieldLabel for={titleId}>Title</FieldLabel>
        <Input
          id={titleId}
          value={props.chart.title}
          maxLength={200}
          dir="auto"
          placeholder="Quarterly revenue"
          onInput={(e: Event) =>
            props.onChange({ ...props.chart, title: (e.currentTarget as HTMLInputElement).value })
          }
        />
      </Field>

      <div class={cls.twoCol}>
        <Field>
          <FieldLabel for={descId}>Subtitle</FieldLabel>
          <Input
            id={descId}
            value={props.chart.description ?? ""}
            maxLength={300}
            dir="auto"
            placeholder="Optional description"
            onInput={(e: Event) => {
              const value = (e.currentTarget as HTMLInputElement).value;
              props.onChange({ ...props.chart, description: value === "" ? undefined : value });
            }}
          />
        </Field>
        <Field>
          <FieldLabel for={unitId}>Unit</FieldLabel>
          <Input
            id={unitId}
            value={props.chart.unit?.text ?? ""}
            maxLength={12}
            placeholder="$, %, ms…"
            onInput={(e: Event) => {
              const text = (e.currentTarget as HTMLInputElement).value;
              props.onChange({
                ...props.chart,
                unit: text === "" ? undefined : { text, before: /^[$€£¥]$/u.test(text.trim()) },
              });
            }}
          />
        </Field>
      </div>

      <Show when={props.chart.kind === "bar" && props.chart.series.length > 1}>
        <label class={cls.checkRow}>
          <Checkbox
            isSelected={props.chart.stacked === true}
            onChange={(checked: boolean) => props.onChange({ ...props.chart, stacked: checked })}
          />
          <span>Stacked bars</span>
        </label>
      </Show>

      <div class={cls.dataGridWrap}>
        <table class={cls.dataTable} onPaste={onPasteGrid}>
          <thead>
            <tr>
              <th scope="col" class={cls.cellHead}>
                Label
              </th>
              <For each={visibleSeries()}>
                {(s, sIdx) => (
                  <th scope="col" class={cls.cellHead}>
                    <div class={cls.headerCellRow}>
                      <Input
                        data-row="0"
                        data-column={String(sIdx() + 1)}
                        aria-label={`Series ${String(sIdx() + 1)} name`}
                        value={s.name}
                        maxLength={60}
                        onInput={(e: Event) =>
                          props.onChange({
                            ...props.chart,
                            series: props.chart.series.map((cur, idx) =>
                              idx === sIdx()
                                ? { ...cur, name: (e.currentTarget as HTMLInputElement).value }
                                : cur,
                            ),
                          })
                        }
                      />
                      <Show when={visibleSeries().length > 1}>
                        <IconButton
                          size="sm"
                          variant="ghost"
                          label={`Remove series ${String(sIdx() + 1)}`}
                          onPress={() =>
                            props.onChange({
                              ...props.chart,
                              series: props.chart.series.filter((_, idx) => idx !== sIdx()),
                            })
                          }
                        >
                          <X />
                        </IconButton>
                      </Show>
                    </div>
                  </th>
                )}
              </For>
              <th scope="col" class={cls.cellHead} aria-label="Row actions" />
            </tr>
          </thead>
          <tbody>
            <For each={props.chart.labels}>
              {(label, rIdx) => (
                <tr>
                  <td class={cls.cellBody}>
                    <Input
                      data-row={String(rIdx() + 1)}
                      data-column="0"
                      aria-label={`Row ${String(rIdx() + 1)} label`}
                      value={label}
                      maxLength={60}
                      onInput={(e: Event) =>
                        props.onChange({
                          ...props.chart,
                          labels: props.chart.labels.map((cur, idx) =>
                            idx === rIdx() ? (e.currentTarget as HTMLInputElement).value : cur,
                          ),
                        })
                      }
                    />
                  </td>
                  <For each={visibleSeries()}>
                    {(s, sIdx) => (
                      <td class={cls.cellBody}>
                        <Input
                          data-row={String(rIdx() + 1)}
                          data-column={String(sIdx() + 1)}
                          aria-label={`${label || `Row ${String(rIdx() + 1)}`} ${s.name || `Series ${String(sIdx() + 1)}`}`}
                          inputMode="decimal"
                          dir="ltr"
                          value={
                            s.values[rIdx()] === null || s.values[rIdx()] === undefined
                              ? ""
                              : String(s.values[rIdx()])
                          }
                          onInput={(e: Event) =>
                            setValue(
                              rIdx(),
                              sIdx(),
                              parseCell((e.currentTarget as HTMLInputElement).value),
                            )
                          }
                        />
                      </td>
                    )}
                  </For>
                  <td class={cls.cellBody}>
                    <Show when={props.chart.labels.length > 1}>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        label={`Remove row ${String(rIdx() + 1)}`}
                        onPress={() =>
                          props.onChange({
                            ...props.chart,
                            labels: props.chart.labels.filter((_, idx) => idx !== rIdx()),
                            series: props.chart.series.map((s) => ({
                              ...s,
                              values: s.values.filter((_, idx) => idx !== rIdx()),
                            })),
                          })
                        }
                      >
                        <X />
                      </IconButton>
                    </Show>
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>

      <div class={cls.rowActions}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={props.chart.labels.length >= MAX_CHART_LABELS}
          onPress={() =>
            props.onChange({
              ...props.chart,
              labels: [...props.chart.labels, `Item ${String(props.chart.labels.length + 1)}`],
              series: props.chart.series.map((s) => ({ ...s, values: [...s.values, 0] })),
            })
          }
        >
          <Plus aria-hidden="true" />
          Add row
        </Button>
        <Show when={props.chart.kind !== "pie"}>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={props.chart.series.length >= MAX_CHART_SERIES}
            onPress={() =>
              props.onChange({
                ...props.chart,
                series: [
                  ...props.chart.series,
                  {
                    name: `Series ${String(props.chart.series.length + 1)}`,
                    values: props.chart.labels.map(() => 0),
                  },
                ],
              })
            }
          >
            <Plus aria-hidden="true" />
            Add series
          </Button>
        </Show>
      </div>
    </div>
  );
}

function ChartBlockComponent(props: BlockProps<ChartBlockData>) {
  const [editing, setEditing] = createSignal(false, { ownedWrite: true });
  const [draft, setDraft] = createSignal<ChartData>(props.data.chart, { ownedWrite: true });
  const cls = chartStyles();

  function openDialog(): void {
    setDraft(structuredClone(props.data.chart));
    setEditing(true);
  }

  return (
    <>
      <ChartView
        chart={props.data.chart}
        size={props.data.size}
        format={props.format}
        selected={props.selected}
        actions={
          <Show when={props.editable}>
            <BlockEditActions class={cls.actions} onEdit={openDialog} />
          </Show>
        }
      />
      <Show when={props.editable}>
        <BlockEditDialog
          open={editing()}
          onOpenChange={setEditing}
          heading="Edit chart"
          description="Paste tab-separated rows directly from a spreadsheet into any cell."
          form={<ChartEditor chart={draft()} onChange={setDraft} />}
          preview={<ChartView chart={draft()} size="full" />}
          onSave={() => props.setData({ chart: draft() })}
        />
      </Show>
    </>
  );
}

/** Chart block stored as `{ type: "chart", chart, size? }`. */
export const ChartBlock = defineBlock<ChartBlockData>({
  type: "chart",
  label: "Chart",
  group: (messages) => messages.mediaBlocks,
  icon: () => <ChartColumn />,
  keywords: ["bar", "line", "pie", "data", "table", "chart"],
  defaultData: () => ({ chart: structuredClone(NEW_CHART), size: "large" }),
  component: ChartBlockComponent,
  toMarkdown: (data) => {
    const title = data.chart.title.trim() || "Chart";
    const cols = ["Category", ...data.chart.series.map((s) => s.name || "Value")];
    const sep = cols.map(() => "---");
    const rows = data.chart.labels.map((label, i) => [
      label,
      ...data.chart.series.map((s) => (s.values[i] === null ? "" : String(s.values[i]))),
    ]);
    return [
      `### ${title}`,
      "",
      `| ${cols.join(" | ")} |`,
      `| ${sep.join(" | ")} |`,
      ...rows.map((r) => `| ${r.join(" | ")} |`),
    ].join("\n");
  },
});

export function $isChartNode(node: LexicalNode | null | undefined): boolean {
  return node?.getType() === "chart";
}

/** Charts extension: bar, line, and pie charts with spreadsheet paste and accessible data table. */
export function chartExtension(): EditorExtension {
  return defineEditorExtension({
    name: "arc/chart",
    dependencies: [ChartBlock],
    blockMenu: sizeAndAlignment($isChartNode),
    render: {
      chart: (node, scope) => {
        const data = storedBlockData<ChartBlockData>(ChartBlock, node);
        return (
          <ChartView
            chart={data.chart}
            size={data.size}
            format={(typeof node.format === "string" ? node.format : "") as ElementFormatType}
            actions={
              <Show when={scope.editing}>
                <BlockEditActions class={chartStyles().actions} label={scope.messages.edit} />
              </Show>
            }
          />
        );
      },
    },
  });
}
