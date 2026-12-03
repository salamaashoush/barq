import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "../layer.ts";

/** Text colour by role, on ui's tokens and arc's. */
export const fg = arc.create({
  default: { color: tokens.foreground },
  muted: { color: tokens.mutedForeground },
  faint: { color: "var(--faint-foreground)" },
  link: { color: "var(--link)" },
  danger: { color: "var(--danger-foreground)" },
  inherit: { color: "inherit" },
  /** The foreground of the tone an ancestor chose with `tone.*`. */
  tone: { color: "var(--arc-tone-foreground)" },
  /** The tone itself, for a mark drawn in it: a dot, a line. */
  toneBase: { color: "var(--arc-tone)" },
  card: { color: tokens.cardForeground },
  popover: { color: tokens.popoverForeground },
  /** The brand's own colour, for text or a mark that is the chosen one. */
  primary: { color: tokens.primary },
  /** Text on the brand's fill. */
  onPrimary: { color: tokens.primaryForeground },
});

/** Fill by role. */
export const bg = arc.create({
  page: { backgroundColor: tokens.background },
  card: { backgroundColor: tokens.card },
  popover: { backgroundColor: tokens.popover },
  sunken: { backgroundColor: "var(--sunken)" },
  muted: { backgroundColor: tokens.muted },
  /** The brand's own fill: a primary button, a chosen mark. */
  primary: { backgroundColor: tokens.primary },
  /** The brand's colour faintly, behind what it has already passed: a stage behind, a step done. */
  primarySubtle: { backgroundColor: "color-mix(in oklab, var(--primary) 12%, transparent)" },
  transparent: { backgroundColor: "transparent" },
  /** The subtle fill of the tone an ancestor chose. */
  tone: { backgroundColor: "var(--arc-tone-subtle)" },
  toneSolid: { backgroundColor: "var(--arc-tone)" },
  /** Solid tone fill with high-contrast white ink and calibrated dark-mode dimming. */
  toneFilled: {
    backgroundColor: "var(--arc-tone)",
    color: "#ffffff",
    ":is(.dark *)": {
      backgroundColor: "color-mix(in oklab, var(--arc-tone) 76%, black)",
      color: "#ffffff",
    },
  },
  /** Dark-mode lift for neutral pill/badge backgrounds. */
  neutralLift: {
    ":is(.dark *)": {
      backgroundColor: "color-mix(in oklab, var(--foreground) 14%, transparent)",
    },
  },
  /** Strong divider/bar fill for signal meters, timelines, and empty uptime bars. */
  track: { backgroundColor: "var(--border-strong, var(--border))" },
  /** Meter track fill that stays visible in dark mode. */
  meterTrack: {
    backgroundColor: tokens.border,
    ":is(.dark *)": {
      backgroundColor: "color-mix(in oklab, var(--foreground) 18%, transparent)",
    },
  },
  /** Translucent hairline divider fill between bar segments. */
  segmentTrack: { backgroundColor: "color-mix(in oklab, var(--foreground) 12%, transparent)" },
  /** Frosted sticky bar backing over scrolling content. */
  frostedCard: {
    backgroundColor: "color-mix(in oklab, var(--card) 94%, transparent)",
    backdropFilter: "blur(8px)",
  },
  /** Translucent card backing for badges over media thumbnails. */
  cardOverlay: { backgroundColor: "color-mix(in oklab, var(--card) 84%, transparent)" },
});

/**
 * A tone for everything under it: the three custom properties `fg.tone`,
 * `fg.toneBase` and `bg.tone` read, so a part picks a tone once and its
 * children draw in it.
 */
export const tone = arc.create({
  success: {
    "--arc-tone": "var(--success)",
    "--arc-tone-foreground": "var(--success-foreground)",
    "--arc-tone-subtle": "var(--success-subtle)",
  },
  warning: {
    "--arc-tone": "var(--warning)",
    "--arc-tone-foreground": "var(--warning-foreground)",
    "--arc-tone-subtle": "var(--warning-subtle)",
  },
  danger: {
    "--arc-tone": "var(--danger)",
    "--arc-tone-foreground": "var(--danger-foreground)",
    "--arc-tone-subtle": "var(--danger-subtle)",
  },
  info: {
    "--arc-tone": "var(--info)",
    "--arc-tone-foreground": "var(--info-foreground)",
    "--arc-tone-subtle": "var(--info-subtle)",
  },
  neutral: {
    "--arc-tone": "var(--neutral)",
    "--arc-tone-foreground": "var(--neutral-foreground)",
    "--arc-tone-subtle": "var(--neutral-subtle)",
  },
});
