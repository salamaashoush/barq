# @barqjs/arc-charts

Accessible TanStack Charts visualisations for `@barqjs/arc`: combo bar/line charts, donuts, funnels, gauges, heatmaps, scatter/bubble plots, and synchronized data tables.

Every chart renders inside `@barqjs/ui`'s `ChartContainer` using Arc design tokens (`--color-<key>`), so light/dark themes and semantic tones restyle live charts without rebuilding. Charts render on the server, hydrate cleanly in the browser, support arrow-key point navigation with live-region tooltips, and include a captioned data table (`"hidden"` for screen readers by default, `"toggle"`, or `"visible"`).

## Installation

```bash
bun add @barqjs/arc-charts
# or
npm install @barqjs/arc-charts
```

### Peer Dependencies

`@barqjs/arc-charts` expects the following packages in your app:

```bash
bun add @barqjs/arc @barqjs/aria @barqjs/core @barqjs/css @barqjs/ui @barqjs/web
```

`@tanstack/charts` is bundled as a direct dependency. Like every Barq component package, `@barqjs/arc-charts` ships source via the `barq` export condition and is compiled by `@barqjs/vite` or `@barqjs/rsbuild`.

## Quick Start

```tsx
import { ComboChart, DonutChart, Gauge } from "@barqjs/arc-charts";

const days = [
  { day: "Mon", runs: 120, rate: 1.2 },
  { day: "Tue", runs: 145, rate: 0.8 },
  { day: "Wed", runs: 132, rate: 2.1 },
];

export function MetricsOverview() {
  return (
    <div>
      <DonutChart
        label="Checks by state"
        data={[
          { key: "up", label: "Up", value: 42, tone: "success" },
          { key: "down", label: "Down", value: 3, tone: "danger" },
        ]}
        centreLabel="checks"
        table="toggle"
      />

      <ComboChart
        label="Runs and failure rate"
        data={days}
        x="day"
        bars={[{ key: "runs", label: "Runs" }]}
        lines={[{ key: "rate", label: "Failure rate", tone: "danger" }]}
        dualAxis
        yTicks="nice"
      />

      <Gauge label="Storage" value={72} thresholds={[{ value: 80, tone: "warning" }]} />
    </div>
  );
}
```

## Components & Capabilities

- **`DonutChart`**: Part-of-a-whole rings with the total or custom `centreValue` in the center and each slice's percentage share in the accompanying data table.
- **`ComboChart`**: Grouped or `stacked` bars combined with lines over shared categories, optional `dualAxis` secondary scale, `dashed` series (e.g., p95 alongside p50), dashed `references` (budgets/targets), shaded `bands` (healthy ranges), per-point `status` markers, numbered `annotations`, `yTicks="nice"` round tick intervals, locale-aware `yFormat`, and interactive `legend="filter"` (powered by `@barqjs/arc`'s `LegendFilter`).
- **`ScatterChart`**: Two-axis scatter plots grouped by colour via `group`, and bubble plots scaled by area when `size` is provided.
- **`FunnelChart`**: Centered conversion stages narrowing toward the outcome, showing each stage's value and share of the opening stage.
- **`Heatmap`**: Two-category intensity grids shaded across `steps` from muted fill to a semantic tone, with a fewer-to-more legend key.
- **`Gauge`**: Single reading against a range, built on `@barqjs/aria`'s meter semantics with dynamic `thresholds` (`gaugeTone`).
- **`ChartDataTable`**: Standalone accessible data table matching the built-in table view of every chart, useful alongside `@barqjs/ui`'s `ChartBars` and `ChartLines`.
- **`niceTicks` & `useAxisFormat`**: Computes 3–4 clean round tick steps from zero past a maximum and formats counts (compact past 10k), durations (ms/s), and percentages in the active locale.

> Note: Compact inline `Sparkline` charts, `LegendFilter`, and linear meters (`Meter`, `UsageList`, `SegmentedBar`, `TallyProgress`, `UptimeBar`) live in `@barqjs/arc` so dashboards without heavy chart layouts don't pull in `@tanstack/charts`.

## Exports & Subpaths

Entry point: `@barqjs/arc-charts`

| Category | Exports |
| --- | --- |
| Charts | `ComboChart`, `DonutChart`, `FunnelChart`, `Gauge`, `Heatmap`, `ScatterChart` |
| Table & Frame | `ChartDataTable`, `chartNumbers`, `toneColour` |
| Axis & Scale Utilities | `niceTicks`, `useAxisFormat`, `gaugeTone`, `heatShade`, `heatStep` |
| Slot Styles | `chartDataTableStyles`, `comboChartStyles`, `donutChartStyles`, `funnelChartStyles`, `gaugeStyles`, `heatmapStyles`, `scatterChartStyles` |
| Types | `AxisFormat`, `AxisTicks`, `NiceTicksOptions`, `ChartBaseProps`, `ChartDataTableProps`, `ChartTableColumn`, `ChartTableData`, `ChartTableMode`, `ChartTableSlots`, `FocusRead`, `TonedSeries`, `ChartAnnotation`, `ChartBand`, `ChartReference`, `ComboChartProps`, `ComboChartSlots`, `LineSeries`, `PointStatus`, `DonutChartProps`, `DonutChartSlots`, `DonutSlice`, `FunnelChartProps`, `FunnelChartSlots`, `FunnelStage`, `GaugeProps`, `GaugeRenders`, `GaugeSlots`, `GaugeThreshold`, `HeatmapProps`, `HeatmapSlots`, `ScatterChartProps`, `ScatterChartSlots` |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
