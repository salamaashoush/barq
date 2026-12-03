import { type Child, For, Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ChevronLeft } from "@barqjs/lucide/icons/chevron-left";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Plus } from "@barqjs/lucide/icons/plus";
import { Button } from "@barqjs/ui/button";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
  focus,
  gap,
  glyph,
  interaction,
  layout,
  place,
  plainList,
  rounded,
  space,
  square,
  surface,
  tone,
  truncate,
  type,
} from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { IconButton } from "./icon-button.tsx";

// --- MonthCalendarGrid --------------------------------------------------------

export interface CalendarGridEvent {
  id: string;
  /** ISO calendar date (`YYYY-MM-DD`). */
  date: string;
  title: string;
  time?: string;
  tone?: Tone;
}

export interface CalendarGridDayMeta {
  /** Optional label for a holiday, closure, or special day. */
  note?: string;
  closed?: boolean;
}

export const scheduleGridStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(
      surface.sunken,
      edge.bottom,
      layout.row,
      layout.between,
      layout.wrap,
      gap[3],
      place.paddedBar,
      { paddingBlock: space.x2_5 },
    ),
    headerTitle: arc(type.subheading, type.strong),
    navGroup: arc(layout.row, gap[1]),
    weekdayRow: arc(surface.sunken, edge.bottom, layout.weekGrid),
    weekdayCell: arc(type.xs, type.medium, fg.muted, place.paddedStrip, { textAlign: "center" }),
    monthGrid: arc(layout.weekGrid, layout.gridDivided),
    dayCell: arc(bg.card, layout.column, gap[1], {
      minHeight: "6.5rem",
      padding: space.x2,
    }),
    dayOutside: arc(surface.sunken, fg.faint),
    dayClosed: arc(surface.sunken),
    dayHead: arc(layout.row, layout.between, gap[1]),
    dayNum: arc(layout.inlineCentre, square.x6, rounded.full, type.xs, type.numeric),
    dayToday: arc(bg.primary, fg.onPrimary, type.strong),
    dayNote: arc(type.xs, fg.muted, truncate),
    addBtn: arc(
      layout.inlineCentre,
      square.x5,
      rounded.sm,
      bg.transparent,
      edge.none,
      fg.muted,
      focus.visible,
      interaction.pressable,
      interaction.hoverText,
      glyph.sm,
      { padding: space.x0 },
    ),
    eventList: arc(plainList, layout.column, gap[1]),
    eventPill: arc(
      bg.tone,
      fg.tone,
      rounded.sm,
      focus.visible,
      interaction.pressable,
      layout.row,
      layout.fillStart,
      place.paddedChip,
      gap[1],
      edge.none,
      type.xs,
    ),
    eventTime: arc(type.numeric, layout.noShrink, { opacity: "0.8" }),
    eventTitle: arc(truncate, layout.minZero),
    moreText: arc(type.xs, fg.muted, { paddingInline: space.x1 }),
    weekWrap: arc(layout.scrollInline),
    weekTable: arc(layout.fill, type.sm, { borderCollapse: "collapse" }),
    weekTh: arc(
      surface.sunken,
      edge.bottom,
      type.xs,
      type.medium,
      fg.muted,
      place.padded,
      type.tableHead,
    ),
    weekSlotCell: arc(surface.sunken, edge.top, place.padded, layout.startAlign, {
      width: "8.5rem",
      verticalAlign: "top",
    }),
    weekSlotName: arc(type.label),
    weekSlotTime: arc(type.meta, type.numeric),
    weekCell: arc(edge.top, edge.start, {
      padding: space.x2,
      verticalAlign: "top",
      minWidth: "8.5rem",
    }),
    weekEntries: arc(layout.column, gap[1.5]),
    weekCard: arc(
      bg.tone,
      fg.tone,
      edge.all,
      edge.tone,
      rounded.md,
      focus.visible,
      interaction.pressable,
      layout.column,
      layout.fillStart,
      gap[0.5],
      {
        paddingInline: space.x2,
        paddingBlock: space.x1_5,
      },
    ),
    weekCardTitle: arc(type.xs, type.medium, truncate),
    weekCardMeta: arc(type.xs, truncate, { opacity: "0.85" }),
  },
  variants: {
    tone: {
      info: { eventPill: tone.info, weekCard: tone.info },
      success: { eventPill: tone.success, weekCard: tone.success },
      warning: { eventPill: tone.warning, weekCard: tone.warning },
      danger: { eventPill: tone.danger, weekCard: tone.danger },
      neutral: { eventPill: tone.neutral, weekCard: tone.neutral },
    },
  },
  defaults: { tone: "info" },
});

export type ScheduleGridSlots = ReturnType<typeof scheduleGridStyles>;

interface MonthCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year)}-${pad2(month + 1)}-${pad2(day)}`;
}

/** Builds a 5- or 6-week calendar matrix for `(year, month)` (`month` is 0-indexed). */
export function buildMonthCells(year: number, month: number, weekStart: 0 | 1 = 1): MonthCell[] {
  const first = new Date(Date.UTC(year, month, 1));
  const firstDay = first.getUTCDay();
  const lead = (firstDay - weekStart + 7) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
  const cells: MonthCell[] = [];
  for (let i = 0; i < total; i += 1) {
    const dt = new Date(Date.UTC(year, month, 1 - lead + i));
    cells.push({
      iso: toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()),
      day: dt.getUTCDate(),
      inMonth: dt.getUTCMonth() === month,
    });
  }
  return cells;
}

const WEEKDAYS_MON = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const WEEKDAYS_SUN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export interface MonthCalendarGridProps extends Customisable<ScheduleGridSlots> {
  year: number;
  /** Zero-indexed month (`0` = January, `11` = December). */
  month: number;
  events: readonly CalendarGridEvent[];
  /** ISO date string highlighted as today (`YYYY-MM-DD`). */
  today?: string;
  /** Optional per-date metadata (`YYYY-MM-DD` -> note / closed flag). */
  days?: Readonly<Record<string, CalendarGridDayMeta | undefined>>;
  /** First day of week: `1` (Monday) or `0` (Sunday). @default 1 */
  weekStart?: 0 | 1;
  /** Max visible pills per cell before `+N more`. @default 3 */
  maxPerDay?: number;
  onNavigate?: (year: number, month: number) => void;
  onToday?: () => void;
  onSelectEvent?: (event: CalendarGridEvent) => void;
  onAddEvent?: (isoDate: string) => void;
  /** Optional toolbar actions rendered beside navigation controls. */
  actions?: Child;
  id?: string;
}

/**
 * Full-month event calendar grid with tone-coded event pills, overflow counts,
 * special-day / closed indicators, and optional add/navigation controls.
 */
export function MonthCalendarGrid(props: MonthCalendarGridProps) {
  function baseCls(): ScheduleGridSlots {
    return parts(scheduleGridStyles(), props.classes);
  }

  function weekdays(): readonly string[] {
    return (props.weekStart ?? 1) === 0 ? WEEKDAYS_SUN : WEEKDAYS_MON;
  }

  function cells(): MonthCell[] {
    return buildMonthCells(props.year, props.month, props.weekStart ?? 1);
  }

  function eventsByDate(): Map<string, CalendarGridEvent[]> {
    const map = new Map<string, CalendarGridEvent[]>();
    for (const ev of props.events) {
      const list = map.get(ev.date);
      if (list) list.push(ev);
      else map.set(ev.date, [ev]);
    }
    return map;
  }

  function stepMonth(delta: number): void {
    const dt = new Date(Date.UTC(props.year, props.month + delta, 1));
    props.onNavigate?.(dt.getUTCFullYear(), dt.getUTCMonth());
  }

  function title(): string {
    return `${MONTHS[props.month] ?? ""} ${String(props.year)}`;
  }

  return (
    <section
      id={props.id}
      aria-label={title()}
      class={arc(baseCls().root, props.class, props.className)}
      data-slot="month-calendar-grid"
    >
      <header class={baseCls().header}>
        <h2 class={baseCls().headerTitle}>{title()}</h2>
        <div class={baseCls().navGroup}>
          <Show when={props.actions !== undefined}>{props.actions}</Show>
          <Show when={props.onToday !== undefined}>
            <Button type="button" variant="outline" size="sm" onPress={() => props.onToday?.()}>
              Today
            </Button>
          </Show>
          <Show when={props.onNavigate !== undefined}>
            <IconButton
              size="sm"
              variant="outline"
              label="Previous month"
              onPress={() => stepMonth(-1)}
            >
              <ChevronLeft />
            </IconButton>
            <IconButton size="sm" variant="outline" label="Next month" onPress={() => stepMonth(1)}>
              <ChevronRight />
            </IconButton>
          </Show>
        </div>
      </header>

      <div class={baseCls().weekdayRow} aria-hidden="true">
        <For each={weekdays()}>{(name) => <span class={baseCls().weekdayCell}>{name}</span>}</For>
      </div>

      <div class={baseCls().monthGrid} role="grid">
        <For each={cells()}>
          {(cell) => {
            function dayEvents(): CalendarGridEvent[] {
              return eventsByDate().get(cell.iso) ?? [];
            }
            function limit(): number {
              return props.maxPerDay ?? 3;
            }
            function meta(): CalendarGridDayMeta | undefined {
              return props.days?.[cell.iso];
            }
            return (
              <div
                role="gridcell"
                class={arc(
                  baseCls().dayCell,
                  !cell.inMonth ? baseCls().dayOutside : undefined,
                  meta()?.closed === true ? baseCls().dayClosed : undefined,
                )}
                data-slot="month-calendar-cell"
                data-date={cell.iso}
                data-today={props.today === cell.iso ? "" : undefined}
                aria-current={props.today === cell.iso ? "date" : undefined}
              >
                <div class={baseCls().dayHead}>
                  <span
                    class={arc(
                      baseCls().dayNum,
                      props.today === cell.iso ? baseCls().dayToday : undefined,
                    )}
                  >
                    {String(cell.day)}
                  </span>
                  <Show when={props.onAddEvent !== undefined}>
                    <button
                      type="button"
                      class={baseCls().addBtn}
                      aria-label={`Add event on ${cell.iso}`}
                      onClick={() => props.onAddEvent?.(cell.iso)}
                    >
                      <Plus aria-hidden="true" />
                    </button>
                  </Show>
                </div>

                <Show when={meta()?.note !== undefined}>
                  <span class={baseCls().dayNote}>{meta()?.note}</span>
                </Show>

                <ul class={baseCls().eventList}>
                  <For each={dayEvents().slice(0, limit())}>
                    {(ev) => {
                      function evCls(): ScheduleGridSlots {
                        return parts(
                          scheduleGridStyles({ tone: ev.tone ?? "info" }),
                          props.classes,
                        );
                      }
                      return (
                        <li>
                          <button
                            type="button"
                            class={evCls().eventPill}
                            onClick={() => props.onSelectEvent?.(ev)}
                          >
                            <Show when={ev.time !== undefined}>
                              <span class={evCls().eventTime}>{ev.time}</span>
                            </Show>
                            <span class={evCls().eventTitle}>{ev.title}</span>
                          </button>
                        </li>
                      );
                    }}
                  </For>
                  <Show when={dayEvents().length > limit()}>
                    <li class={baseCls().moreText}>
                      {`+${String(dayEvents().length - limit())} more`}
                    </li>
                  </Show>
                </ul>
              </div>
            );
          }}
        </For>
      </div>
    </section>
  );
}

// --- WeekScheduleGrid ---------------------------------------------------------

export interface ScheduleColumn {
  id: string;
  label: string;
  sublabel?: string;
}

export interface ScheduleSlot {
  id: string;
  label: string;
  timeRange?: string;
}

export interface ScheduleEntry {
  id: string;
  columnId: string;
  slotId: string;
  title: string;
  meta?: string;
  tone?: Tone;
}

export interface WeekScheduleGridProps extends Customisable<ScheduleGridSlots> {
  label: string;
  columns: readonly ScheduleColumn[];
  slots: readonly ScheduleSlot[];
  entries: readonly ScheduleEntry[];
  onSelectEntry?: (entry: ScheduleEntry) => void;
  headerActions?: Child;
  id?: string;
}

/**
 * Period/shift timetable matrix mapping days (columns) × time slots/periods
 * (rows), suitable for school timetables, on-call rotations, and room bookings.
 */
export function WeekScheduleGrid(props: WeekScheduleGridProps) {
  function baseCls(): ScheduleGridSlots {
    return parts(scheduleGridStyles(), props.classes);
  }

  function entriesFor(colId: string, slotId: string): ScheduleEntry[] {
    return props.entries.filter((e) => e.columnId === colId && e.slotId === slotId);
  }

  return (
    <section
      id={props.id}
      aria-label={props.label}
      class={arc(baseCls().root, props.class, props.className)}
      data-slot="week-schedule-grid"
    >
      <header class={baseCls().header}>
        <h2 class={baseCls().headerTitle}>{props.label}</h2>
        <Show when={props.headerActions !== undefined}>
          <div class={baseCls().navGroup}>{props.headerActions}</div>
        </Show>
      </header>

      <div class={baseCls().weekWrap}>
        <table class={baseCls().weekTable}>
          <thead>
            <tr>
              <th scope="col" class={baseCls().weekTh}>
                Time
              </th>
              <For each={props.columns}>
                {(col) => (
                  <th scope="col" class={baseCls().weekTh}>
                    <div>{col.label}</div>
                    <Show when={col.sublabel !== undefined}>
                      <div class={type.meta}>{col.sublabel}</div>
                    </Show>
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={props.slots}>
              {(slot) => (
                <tr>
                  <th scope="row" class={baseCls().weekSlotCell}>
                    <div class={baseCls().weekSlotName}>{slot.label}</div>
                    <Show when={slot.timeRange !== undefined}>
                      <div class={baseCls().weekSlotTime}>{slot.timeRange}</div>
                    </Show>
                  </th>
                  <For each={props.columns}>
                    {(col) => (
                      <td class={baseCls().weekCell}>
                        <div class={baseCls().weekEntries}>
                          <For each={entriesFor(col.id, slot.id)}>
                            {(entry) => {
                              function cardCls(): ScheduleGridSlots {
                                return parts(
                                  scheduleGridStyles({ tone: entry.tone ?? "info" }),
                                  props.classes,
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  class={cardCls().weekCard}
                                  onClick={() => props.onSelectEntry?.(entry)}
                                >
                                  <span class={cardCls().weekCardTitle}>{entry.title}</span>
                                  <Show when={entry.meta !== undefined}>
                                    <span class={cardCls().weekCardMeta}>{entry.meta}</span>
                                  </Show>
                                </button>
                              );
                            }}
                          </For>
                        </div>
                      </td>
                    )}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </section>
  );
}
