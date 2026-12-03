import { numberFormatter } from "@barqjs/aria/i18n";

import type { Tone } from "../theme/tokens.ts";

/** A tone's colour, or the theme's `--chart-N` ramp from the first. */
export function toneColour(tone: Tone | undefined, at = 0): string {
  return tone === undefined ? `var(--chart-${String((at % 5) + 1)})` : `var(--${tone})`;
}

/** Formats numbers in the active locale using the given Intl options. */
export function chartNumbers(options?: Intl.NumberFormatOptions): (value: number) => string {
  const formatter = numberFormatter(options);
  return (value) => formatter().format(value);
}

/** From `value` up, a gauge or meter is drawn in `tone`. */
export interface GaugeThreshold {
  value: number;
  tone: Tone;
}

/** The tone for `value` under ascending `thresholds`, or `fallback` below the first. */
export function gaugeTone(
  value: number,
  thresholds: readonly GaugeThreshold[] | undefined,
  fallback: Tone,
): Tone {
  let tone = fallback;
  for (const threshold of [...(thresholds ?? [])].toSorted((a, b) => a.value - b.value)) {
    if (value >= threshold.value) tone = threshold.tone;
  }
  return tone;
}
