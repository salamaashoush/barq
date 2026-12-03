import { type Child, createMemo, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { meter } from "@barqjs/aria/link";
import { CHART_THEME, Chart, type ChartDefinition } from "@barqjs/ui/chart";
import type { RenderPart } from "@barqjs/ui/slot";
import { defineChart } from "@tanstack/charts";
import { polar, radialArc } from "@tanstack/charts/polar";

import { type Customisable, type GaugeThreshold, gaugeTone, parts, rendered } from "@barqjs/arc";
import { arcLayer as arc, gap, layout, type } from "@barqjs/arc/style";
import type { Tone } from "@barqjs/arc/theme";
import { chartCentreParts, chartNumbers, toneColour } from "./chart-frame.tsx";

export { type GaugeThreshold, gaugeTone } from "@barqjs/arc";

export const gaugeStyles = variants({
  slots: {
    root: arc(layout.column, layout.centre, layout.minZero, gap[1], { inlineSize: "100%" }),
    plot: arc(layout.relative, layout.column, layout.minZeroBlock, {
      inlineSize: "100%",
      maxInlineSize: "16rem",
      aspectRatio: "1",
    }),
    centre: chartCentreParts.centre,
    value: chartCentreParts.centreValue,
    label: arc(type.label, {
      textAlign: "center",
      marginBlockStart: "calc(var(--spacing) * -4)",
    }),
  },
});

export type GaugeSlots = ReturnType<typeof gaugeStyles>;

export interface GaugeRenders {
  value?: RenderPart<Child>;
  label?: RenderPart<Child>;
}

export interface GaugeProps extends Customisable<GaugeSlots> {
  value: number;
  /** @default 0 */
  minValue?: number;
  /** @default 100 */
  maxValue?: number;
  /** What it measures, under it. Also the meter's name. */
  label: Child;
  /** The tone throughout. Ignored once `thresholds` are given. @default "info" */
  tone?: Tone;
  /** Tones by reading: `[{ value: 80, tone: "warning" }, { value: 95, tone: "danger" }]`. */
  thresholds?: readonly GaugeThreshold[];
  /** How the reading is written in the locale: `{ style: "unit", unit: "percent" }`. */
  formatOptions?: Intl.NumberFormatOptions;
  /** What to say instead of the written reading: `"42 of 50 seats"`. */
  valueLabel?: string;
  /** The drawing's height in px. @default its own square */
  height?: number;
  /** Another element for the reading or the label. */
  renders?: GaugeRenders;
  id?: string;
}

/** The sweep, in radians from twelve o'clock: three quarters of a turn. */
const SWEEP = Math.PI * 0.75;

/** Unfilled arc track colour: uses `--border-strong` for clear dark-mode contrast. */
const TRACK_COLOR = "var(--border-strong, var(--border))";

/**
 * One reading against its range: a usage against a limit, a score, a load.
 *
 * ```tsx
 * <Gauge label="Storage" value={72} thresholds={[{ value: 80, tone: "warning" }, { value: 95, tone: "danger" }]}
 *   formatOptions={{ style: "unit", unit: "percent" }} />
 * ```
 *
 * A meter on `@barqjs/aria`: a screen reader hears its name, its range and
 * the reading as written, so the arc, drawn with TanStack Charts' polar arcs,
 * is never the only way to read it. Its tone changes at each threshold, and
 * the reading says it in words too.
 */
export function Gauge(props: GaugeProps) {
  const number = chartNumbers(props.formatOptions);
  function cls(): GaugeSlots {
    return parts(gaugeStyles(), props.classes);
  }
  function min(): number {
    return props.minValue ?? 0;
  }
  function max(): number {
    return props.maxValue ?? 100;
  }
  function clamped(): number {
    return Math.min(max(), Math.max(min(), props.value));
  }
  function written(): string {
    return number(props.value);
  }
  function tone(): Tone {
    return gaugeTone(
      props.value,
      props.thresholds,
      props.thresholds === undefined ? (props.tone ?? "info") : "info",
    );
  }
  const labelId = createUniqueId();
  const { progressBarProps } = meter({
    value: () => props.value,
    minValue: min,
    maxValue: max,
    valueLabel: () => props.valueLabel ?? written(),
    "aria-labelledby": labelId,
    id: () => props.id,
  });

  const definition = createMemo((): ChartDefinition => {
    const span = max() - min();
    const share = span === 0 ? 0 : (clamped() - min()) / span;
    const track = [{ id: "rest", startAngle: -SWEEP, endAngle: SWEEP }];
    const reading =
      share > 0
        ? [{ id: "reading", startAngle: -SWEEP, endAngle: -SWEEP + 2 * SWEEP * share }]
        : [];
    return defineChart({
      marks: [
        polar({
          inset: 4,
          marks: [
            radialArc(track, {
              id: "track",
              startAngle: "startAngle",
              endAngle: "endAngle",
              innerRadius: ({ radius }) => radius * 0.8,
              cornerRadius: 999,
              color: "id",
              key: "id",
            }),
            ...(reading.length > 0
              ? [
                  radialArc(reading, {
                    id: "reading",
                    startAngle: "startAngle",
                    endAngle: "endAngle",
                    innerRadius: ({ radius }) => radius * 0.8,
                    cornerRadius: 999,
                    color: "id",
                    key: "id",
                  }),
                ]
              : []),
          ],
          scales: { angle: null, radius: null },
        }),
      ],
      scales: { x: null, y: null },
      color: { domain: ["reading", "rest"], range: [toneColour(tone()), TRACK_COLOR] },
      theme: CHART_THEME,
      keyboard: false,
      pointer: false,
    });
  });

  return (
    <div
      {...progressBarProps}
      class={arc(cls().root, props.class, props.className)}
      data-slot="gauge"
      data-tone={tone()}
    >
      <div
        class={cls().plot}
        data-slot="gauge-plot"
        style={
          props.height === undefined
            ? undefined
            : { height: heightOf(props.height), "aspect-ratio": "auto" }
        }
      >
        <Chart definition={definition()} ariaLabel={written()} height={props.height} />
        <div class={cls().centre} data-slot="gauge-centre" aria-hidden="true">
          {props.renders?.value === undefined ? (
            <span class={cls().value} data-slot="gauge-value">
              {written()}
            </span>
          ) : (
            rendered(
              props.renders.value,
              { class: cls().value, "data-slot": "gauge-value" },
              written(),
            )
          )}
        </div>
      </div>
      {props.renders?.label === undefined ? (
        <span class={cls().label} id={labelId} data-slot="gauge-label">
          {props.label}
        </span>
      ) : (
        rendered(
          props.renders.label,
          { class: cls().label, id: labelId, "data-slot": "gauge-label" },
          props.label,
        )
      )}
    </div>
  );
}

function heightOf(height: number | undefined): string | undefined {
  return height === undefined ? undefined : `${String(height)}px`;
}
