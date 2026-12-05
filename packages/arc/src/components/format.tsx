import { type Accessor, Show, createEffect, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import {
  dateFormatter,
  numberFormatter,
  relativeTimeFormatter,
  relativeUnit,
  useLocale,
} from "@barqjs/aria/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@barqjs/ui/popover";
import type { TriggerRender } from "@barqjs/ui/trigger";
import { isServer } from "@barqjs/web";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { useReaderClock } from "../lib/reader-clock.ts";
import { control, fg, focus, gap, layout, rounded, type } from "../style/index.ts";
import { formatBytes } from "./file-upload.tsx";
import { type ArcMessages, useArcMessages } from "./messages.ts";
import * as english from "./english.ts";

const WORDS = {
  daily: english.daily,
  everyInterval: english.everyInterval,
  everyMinute: english.everyMinute,
  hourly: english.hourly,
  weekly: english.weekly,
};

export const formattedStyles = variants({
  slots: {
    root: arc({ whiteSpace: "nowrap" }),
    trigger: arc(control.bare, focus.visible, rounded.sm, type.underline, {
      cursor: "help",
      textDecorationStyle: "dotted",
    }),
    exact: arc(layout.column, gap[1], type.sm),
    zone: arc(type.xs, fg.muted),
  },
  variants: { numeric: { true: { root: type.numeric }, false: {} } },
  defaults: { numeric: true },
});

type Slots = ReturnType<typeof formattedStyles>;

interface FormattedProps extends Customisable<Slots> {
  id?: string;
  /** Figures of one width, so a column of them lines up. @default true */
  numeric?: boolean;
}

/** A moment as a `Date`, from a `Date`, epoch milliseconds or an ISO string. */
export type Moment = Date | number | string;

export function toDate(moment: Moment): Date {
  return moment instanceof Date ? moment : new Date(moment);
}

const DAY_KEY_CACHE = new Map<string, Intl.DateTimeFormat>();
const CURRENCY_CACHE = new Map<string, Intl.NumberFormat>();
const DURATION_CACHE = new Map<string, Intl.DurationFormat>();
const INTL_CACHE_MAX = 128;

/** The calendar day a moment falls on in a zone, as `YYYY-MM-DD`, for grouping by day. */
export function dayKey(moment: Moment, timeZone: string | undefined): string {
  const key = timeZone ?? "";
  let fmt = DAY_KEY_CACHE.get(key);
  if (fmt === undefined) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    if (DAY_KEY_CACHE.size < INTL_CACHE_MAX) DAY_KEY_CACHE.set(key, fmt);
  }
  return fmt.format(toDate(moment));
}

/**
 * Whether this is the browser after hydration, when its own clock and time
 * zone may be read. The server and the hydrating page answer false, so they
 * write the same thing.
 */
export function hydrated(): () => boolean {
  const [done, setDone] = createSignal(false, { ownedWrite: true });
  if (!isServer) {
    createEffect(
      () => true,
      () => {
        setDone(true);
      },
    );
  }
  return done;
}

/**
 * The zone a moment is written in where the caller named none: the clock's,
 * else the reader's own. Before the page has hydrated "own" is the zone the
 * server was told of, or UTC, so the server and the hydrating page write the
 * same thing; the browser's zone follows.
 */
export function useReaderZone(): Accessor<string | undefined> {
  const clock = useReaderClock();
  const local = hydrated();
  return () => {
    const current = clock();
    const zone = current?.zone ?? "local";
    if (zone === "utc") return "UTC";
    if (zone !== "local") return zone;
    if (local()) return undefined;
    return current?.localZone ?? "UTC";
  };
}

export interface FormattedDateProps extends FormattedProps {
  value: Moment;
  /** @default `{ dateStyle: "medium" }` */
  options?: Omit<Intl.DateTimeFormatOptions, "timeZone">;
  /**
   * The zone it is written in. Left out, it is the reader clock's; with
   * none, the server and the hydrating page write it in UTC, and the browser
   * then rewrites it in the reader's own zone. A date-only value
   * (`"2026-11-26"`) is a calendar day, written as that day in every zone.
   */
  timeZone?: string;
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function isDateOnly(moment: Moment): boolean {
  return typeof moment === "string" && DATE_ONLY.test(moment);
}

/**
 * A date, a time or both, written in the locale.
 *
 * ```tsx
 * <FormattedDate value={invoice.dueAt} />
 * <FormattedDate value={run.startedAt} options={{ timeStyle: "short" }} timeZone="Africa/Cairo" />
 * ```
 *
 * A `<time>` whose `datetime` is the ISO moment. Without a `timeZone` it
 * follows the reader clock (`<ArcProvider clock>`); without one either, both
 * halves of a hydration agree on UTC and the reader's own zone follows.
 */
export function FormattedDate(props: FormattedDateProps) {
  const locale = useLocale();
  const reader = useReaderZone();
  function zone(): string | undefined {
    if (isDateOnly(props.value)) return "UTC";
    return props.timeZone ?? reader();
  }
  function format(): string {
    const options = { ...(props.options ?? { dateStyle: "medium" as const }), timeZone: zone() };
    return dateFormatter(options, locale)().format(toDate(props.value));
  }
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric !== false }), props.classes);
  }
  return (
    <time
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="formatted-date"
      datetime={
        isDateOnly(props.value) ? (props.value as string) : toDate(props.value).toISOString()
      }
    >
      {format()}
    </time>
  );
}

export interface RelativeTimeProps extends FormattedProps {
  value: Moment;
  /**
   * The moment it is measured from while the page is drawn and hydrated: the
   * request's time, handed to both, so they write the same words. Left out,
   * the server and the hydrating page write the absolute date, and the
   * browser turns it relative.
   */
  now?: Moment;
  /** Kept up to date as time passes: each second under a minute, then less often. @default true */
  live?: boolean;
  /** `"auto"` writes "yesterday" and "now"; `"always"` writes "1 day ago". @default "auto" */
  wording?: "auto" | "always";
  /** @default "long" */
  length?: "long" | "short" | "narrow";
  /** The absolute moment in the title. @default `{ dateStyle: "long", timeStyle: "short" }` */
  titleOptions?: Omit<Intl.DateTimeFormatOptions, "timeZone">;
  timeZone?: string;
  /**
   * A button that opens the exact moment and its time zone in a popover,
   * which a keyboard and a finger reach where a title reaches neither.
   */
  exact?: boolean;
}

/** How long until a relative time could read differently. */
function refreshAfter(milliseconds: number): number {
  const size = Math.abs(milliseconds);
  if (size < 60_000) return 1000;
  if (size < 3_600_000) return 30_000;
  if (size < 86_400_000) return 300_000;
  return 3_600_000;
}

/**
 * A moment as how long ago or how soon it is: "3 minutes ago", "in 2 days".
 *
 * ```tsx
 * <RelativeTime value={comment.createdAt} />
 * <RelativeTime value={run.at} now={request.time} />
 * ```
 *
 * A `<time>` with the ISO moment in `datetime` and the absolute date and time
 * in its title, written by `Intl.RelativeTimeFormat` in the locale. It keeps
 * itself current, every second while under a minute and less often after,
 * and stops when it unmounts. With `exact` it is a button that opens the
 * exact moment and its zone, for a keyboard and a finger. Server and browser agree: on `now` when given,
 * otherwise on the absolute date, which the browser turns relative once it
 * has hydrated.
 */
export function RelativeTime(props: RelativeTimeProps) {
  const locale = useLocale();
  const local = hydrated();
  const reader = useReaderZone();
  const [clock, setClock] = createSignal(0, { ownedWrite: true });
  function moment(): Date {
    return toDate(props.value);
  }
  function reference(): number | undefined {
    if (props.live === false && props.now !== undefined) {
      return toDate(props.now).getTime();
    }
    if (local()) {
      clock();
      return Date.now();
    }
    return props.now === undefined ? undefined : toDate(props.now).getTime();
  }
  function zone(): string | undefined {
    return props.timeZone ?? reader();
  }
  function absolute(): string {
    return dateFormatter(
      {
        ...(props.titleOptions ?? { dateStyle: "long" as const, timeStyle: "short" as const }),
        timeZone: zone(),
      },
      locale,
    )().format(moment());
  }
  function relative(): string {
    const now = reference();
    if (now === undefined) return absolute();
    const { value, unit } = relativeUnit(moment().getTime() - now);
    return relativeTimeFormatter(
      { numeric: props.wording ?? "auto", style: props.length ?? "long" },
      locale,
    )().format(value, unit);
  }

  if (!isServer) {
    createEffect(
      () => [local(), clock(), props.live !== false, moment().getTime()] as const,
      ([ready, , live, at]) => {
        if (!ready || !live) return undefined;
        const timer = setTimeout(() => setClock((tick) => tick + 1), refreshAfter(at - Date.now()));
        return () => clearTimeout(timer);
      },
    );
  }
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric === true }), props.classes);
  }
  function zoneName(): string {
    return zone() ?? Intl.DateTimeFormat(locale().locale).resolvedOptions().timeZone;
  }
  function exactText(): string {
    return dateFormatter(
      { dateStyle: "full", timeStyle: "long", timeZone: zone() },
      locale,
    )().format(moment());
  }
  function Time() {
    return (
      <time
        class={arc(
          cls().root,
          props.exact === true ? undefined : props.class,
          props.exact === true ? undefined : props.className,
        )}
        id={props.exact === true ? undefined : props.id}
        data-slot="relative-time"
        datetime={moment().toISOString()}
        title={props.exact === true ? undefined : absolute()}
      >
        {relative()}
      </time>
    );
  }
  return (
    <Show when={props.exact === true} fallback={<Time />}>
      <Popover>
        <PopoverTrigger
          render={(trigger: TriggerRender) => (
            <button
              {...trigger.props}
              ref={trigger.ref}
              class={arc(cls().trigger, props.class, props.className)}
              id={props.id}
              data-slot="relative-time-trigger"
            >
              <Time />
            </button>
          )}
        />
        <PopoverContent data-slot="relative-time-exact" class={cls().exact}>
          <span>{exactText()}</span>
          <span class={cls().zone} translate="no">
            {zoneName()}
          </span>
        </PopoverContent>
      </Popover>
    </Show>
  );
}

export interface FormattedNumberProps extends FormattedProps {
  /** A number, or a decimal's text, formatted exactly: a balance past a float's precision. */
  value: number | string;
  /** Anything `Intl.NumberFormat` takes: a percent, a unit, compact notation, a sign. */
  options?: Intl.NumberFormatOptions;
  /**
   * Cut the digits past the last one shown rather than round them, so an
   * uptime of 99.996% reads 99.99% and never 100%.
   */
  truncate?: boolean;
}

/**
 * A number written in the locale, with its digits and separators.
 *
 * ```tsx
 * <FormattedNumber value={0.125} options={{ style: "percent" }} />
 * <FormattedNumber value={18_400} options={{ notation: "compact" }} />
 * ```
 */
export function FormattedNumber(props: FormattedNumberProps) {
  const format = numberFormatter(
    props.truncate === true ? { ...props.options, roundingMode: "trunc" } : props.options,
  );
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric !== false }), props.classes);
  }
  return (
    <span
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="formatted-number"
    >
      {format().format(props.value as number | Intl.StringNumericLiteral)}
    </span>
  );
}

export interface CurrencyProps extends FormattedProps {
  value: number;
  /** An ISO 4217 code: `"USD"`, `"EGP"`. */
  currency: string;
  /** @default "symbol" */
  display?: "symbol" | "narrowSymbol" | "code" | "name";
  /** `$18K` rather than `$18,400.00`. */
  compact?: boolean;
  /** `"exceptZero"` writes a sign on a gain as well as a loss. @default "auto" */
  sign?: Intl.NumberFormatOptions["signDisplay"];
  /** Negative amounts in brackets, as an account writes them. */
  accounting?: boolean;
}

/**
 * An amount of money, in the locale and the currency's own decimals.
 *
 * ```tsx
 * <Currency value={1234.5} currency="USD" />
 * <Currency value={-80} currency="EUR" accounting />
 * ```
 */
export function Currency(props: CurrencyProps) {
  const locale = useLocale();
  function text(): string {
    const loc = locale().locale;
    const display = props.display ?? "symbol";
    const notation = props.compact === true ? "compact" : "standard";
    const sign = props.sign ?? "auto";
    const currencySign = props.accounting === true ? "accounting" : "standard";
    const key = `${loc}|${props.currency}|${display}|${notation}|${sign}|${currencySign}`;
    let fmt = CURRENCY_CACHE.get(key);
    if (fmt === undefined) {
      fmt = new Intl.NumberFormat(loc, {
        style: "currency",
        currency: props.currency,
        currencyDisplay: display,
        notation,
        signDisplay: sign,
        currencySign,
      });
      if (CURRENCY_CACHE.size < INTL_CACHE_MAX) CURRENCY_CACHE.set(key, fmt);
    }
    return fmt.format(props.value);
  }
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric !== false }), props.classes);
  }
  return (
    <span class={arc(cls().root, props.class, props.className)} id={props.id} data-slot="currency">
      {text()}
    </span>
  );
}

export interface BytesProps extends FormattedProps {
  /** A size in bytes. */
  value: number;
}

/**
 * A size as a person reads it: `2.4 MB`, in the locale's digits and unit
 * names, the same `formatBytes` an upload's list uses.
 */
export function Bytes(props: BytesProps) {
  const locale = useLocale();
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric !== false }), props.classes);
  }
  return (
    <span class={arc(cls().root, props.class, props.className)} id={props.id} data-slot="bytes">
      {formatBytes(props.value, locale().locale)}
    </span>
  );
}

const DURATION_UNITS = [
  ["days", 86_400_000],
  ["hours", 3_600_000],
  ["minutes", 60_000],
  ["seconds", 1000],
  ["milliseconds", 1],
] as const;

type DurationUnit = (typeof DURATION_UNITS)[number][0];

/**
 * A span in milliseconds as the parts `Intl.DurationFormat` takes: `largest`
 * units from the first that is not zero, the last one rounded. Milliseconds
 * only for a span under a second.
 */
export function durationParts(
  milliseconds: number,
  largest = 2,
): Partial<Record<DurationUnit, number>> {
  let left = Math.abs(milliseconds);
  const scale = left > 0 && left < 1000 ? DURATION_UNITS : DURATION_UNITS.slice(0, -1);
  const first = scale.findIndex(([, size]) => left >= size);
  const picked = scale.slice(first < 0 ? scale.length - 1 : first).slice(0, largest);
  const out: Partial<Record<DurationUnit, number>> = {};
  picked.forEach(([unit, size], at) => {
    const amount = at === picked.length - 1 ? Math.round(left / size) : Math.floor(left / size);
    out[unit] = amount;
    left -= amount * size;
  });
  return out;
}

export interface DurationProps extends FormattedProps {
  /** How long, in milliseconds. */
  value: number;
  /** `"digital"` is `1:05:09`; the rest name each unit. @default "short" */
  length?: "long" | "short" | "narrow" | "digital";
  /** How many units, largest first: 2 writes `1 hr, 5 min`. @default 2 */
  units?: number;
}

export interface DurationTextOptions {
  /** @default "short" */
  length?: DurationProps["length"];
  /** @default 2 */
  units?: number;
  /** With `"digital"`, `"auto"` leaves the hours out while there are none: `01:05`. @default "always" */
  hours?: "always" | "auto";
}

/** What `Duration` writes, for a label or an attribute of an app's own. */
export function durationText(
  milliseconds: number,
  locale: string,
  options: DurationTextOptions = {},
): string {
  const seconds = Math.floor(Math.abs(milliseconds) / 1000);
  if (options.length === "digital") {
    const hoursDisplay = options.hours ?? "always";
    const key = `${locale}|digital|${hoursDisplay}`;
    let fmt = DURATION_CACHE.get(key);
    if (fmt === undefined) {
      fmt = new Intl.DurationFormat(locale, {
        style: "digital",
        hoursDisplay,
      });
      if (DURATION_CACHE.size < INTL_CACHE_MAX) DURATION_CACHE.set(key, fmt);
    }
    return fmt.format({
      hours: Math.floor(seconds / 3600),
      minutes: Math.floor(seconds / 60) % 60,
      seconds: seconds % 60,
    });
  }
  const units = durationParts(milliseconds, options.units ?? 2);
  // Intl.DurationFormat leaves out a unit that is zero, so nothing at all
  // would be written for no time: the smallest unit is shown regardless.
  const [smallest] = Object.keys(units);
  const none = Object.values(units).every((amount) => amount === 0);
  const style = options.length ?? "short";
  const showZero = none && smallest !== undefined ? smallest : "";
  const key = `${locale}|${style}|${showZero}`;
  let fmt = DURATION_CACHE.get(key);
  if (fmt === undefined) {
    fmt = new Intl.DurationFormat(locale, {
      style,
      ...(showZero !== "" ? { [`${showZero}Display`]: "always" } : {}),
    });
    if (DURATION_CACHE.size < INTL_CACHE_MAX) DURATION_CACHE.set(key, fmt);
  }
  return fmt.format(units);
}

/**
 * How long something took, written in the locale by `Intl.DurationFormat`.
 *
 * ```tsx
 * <Duration value={3_909_000} />            // 1 hr, 5 min
 * <Duration value={3_909_000} length="digital" />  // 1:05:09
 * ```
 */
export function Duration(props: DurationProps) {
  const locale = useLocale();
  function text(): string {
    return durationText(props.value, locale().locale, { length: props.length, units: props.units });
  }
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric !== false }), props.classes);
  }
  return (
    <span class={arc(cls().root, props.class, props.className)} id={props.id} data-slot="duration">
      {text()}
    </span>
  );
}

/**
 * How often something runs, in words: "Every 5 minutes", "Hourly", "Daily".
 * A whole minute, hour, day or week has its own word; any other span is
 * "Every" and the span, as `Duration` writes it at length.
 */
export function intervalText(
  milliseconds: number,
  locale: string,
  words: Pick<ArcMessages, "daily" | "everyInterval" | "everyMinute" | "hourly" | "weekly">,
): string {
  switch (milliseconds) {
    case 60_000:
      return words.everyMinute;
    case 3_600_000:
      return words.hourly;
    case 86_400_000:
      return words.daily;
    case 604_800_000:
      return words.weekly;
    default:
      return words.everyInterval(durationText(milliseconds, locale, { length: "long" }));
  }
}

export interface IntervalProps extends FormattedProps {
  /** How often, in milliseconds. */
  value: number;
}

/**
 * How often something runs: a check every 5 minutes, a digest daily.
 *
 * ```tsx
 * <Interval value={300_000} />   // Every 5 minutes
 * <Interval value={3_600_000} /> // Hourly
 * ```
 */
export function Interval(props: IntervalProps) {
  const locale = useLocale();
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(formattedStyles({ numeric: props.numeric === true }), props.classes);
  }
  return (
    <span class={arc(cls().root, props.class, props.className)} id={props.id} data-slot="interval">
      {intervalText(props.value, locale().locale, messages())}
    </span>
  );
}
