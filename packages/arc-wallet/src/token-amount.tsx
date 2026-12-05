import { For, Show, createMemo } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLocale } from "@barqjs/aria/i18n";
import { Skeleton } from "@barqjs/ui/skeleton";

import { type Customisable, parts } from "@barqjs/arc";
import { arcLayer as arc, fg, layout, space, type } from "@barqjs/arc/style";

export const tokenAmountStyles = variants({
  slots: {
    root: arc(layout.inlineRow, type.numeric, {
      alignItems: "baseline",
      whiteSpace: "nowrap",
      fontFamily: "var(--font-numeric, inherit)",
    }),
    whole: arc({}),
    // What is past the point is read second: a balance's size is in its whole part.
    fraction: arc({ opacity: "0.56" }),
    unit: arc(fg.muted, type.normal, { marginInlineStart: "0.3em", fontSize: "0.78em" }),
    pending: arc({ inlineSize: space.x16, blockSize: "0.9em", alignSelf: "center" }),
  },
  variants: {
    size: {
      sm: { root: arc(type.xs) },
      md: { root: arc(type.sm) },
      lg: {
        root: arc(type.strong, {
          fontSize: "var(--text-lg)",
          lineHeight: "var(--text-lg--line-height)",
        }),
      },
      hero: {
        root: arc(type.strong, {
          fontSize: "var(--text-3xl, 1.875rem)",
          lineHeight: "1.15",
          letterSpacing: "var(--tracking-tight)",
        }),
        unit: arc({ fontSize: "0.5em", marginInlineStart: "0.4em" }),
      },
    },
    weight: {
      regular: {},
      strong: { whole: arc(type.strong) },
    },
  },
  defaults: { size: "md", weight: "regular" },
});

type Slots = ReturnType<typeof tokenAmountStyles>;

export type TokenAmountSize = "sm" | "md" | "lg" | "hero";

export interface TokenAmountProps extends Customisable<Slots> {
  /**
   * The amount as a decimal's text, formatted exactly whatever its length:
   * `"98765432.125"`. `undefined` while it is not known yet.
   */
  value: string | undefined;
  /** After the amount: "KDA". */
  unit?: string;
  /** @default "md" */
  size?: TokenAmountSize;
  /** The whole part in the strong weight: a balance among quieter text. @default false */
  strong?: boolean;
  /** Short, as 1.25K, for a button or a row. The exact amount is the title either way. @default false */
  compact?: boolean;
  /** The most digits past the point. @default 2 compact, 6 otherwise */
  maximumFractionDigits?: number;
  /** The fewest digits past the point: 2 for an amount read as money. @default 0 */
  minimumFractionDigits?: number;
  /** A plus before a gain and a minus before a loss. @default false */
  signed?: boolean;
  /** Dots in place of the digits, for a balance kept from a shoulder. @default false */
  hidden?: boolean;
}

interface Part {
  text: string;
  past: boolean;
}

const HIDDEN = "••••";

/**
 * An amount of a token as a wallet writes one: grouped by the reader's
 * locale, the digits past the point quieter than the whole part, the unit
 * after it and smaller. The exact amount is its title, so a short one can be
 * checked.
 *
 * ```tsx
 * <TokenAmount value="1250.5" unit="KDA" size="hero" minimumFractionDigits={2} />
 * <TokenAmount value={balance()} unit="NIGHT" compact />
 * ```
 */
export function TokenAmount(props: TokenAmountProps) {
  function cls(): Slots {
    return parts(
      tokenAmountStyles({
        size: props.size ?? "md",
        weight: props.strong === true ? "strong" : "regular",
      }),
      props.classes,
    );
  }
  const locale = useLocale();
  const format = createMemo(
    () =>
      new Intl.NumberFormat(locale().locale, {
        notation: props.compact === true ? "compact" : "standard",
        minimumFractionDigits: props.minimumFractionDigits ?? 0,
        maximumFractionDigits: Math.max(
          props.maximumFractionDigits ?? (props.compact === true ? 2 : 6),
          props.minimumFractionDigits ?? 0,
        ),
        signDisplay: props.signed === true ? "exceptZero" : "auto",
      }),
  );

  // A short amount is read whole: 1.25K has no part to pass over.
  function pieces(value: string): Part[] {
    let past = false;
    return format()
      .formatToParts(value as Intl.StringNumericLiteral)
      .map((part) => {
        if (part.type === "decimal" && props.compact !== true) past = true;
        return { text: part.value, past };
      });
  }

  function exact(value: string): string {
    return props.unit === undefined ? value : `${value} ${props.unit}`;
  }

  return (
    <Show
      when={props.value}
      fallback={
        <Skeleton
          class={arc(cls().pending, props.class, props.className)}
          data-slot="token-amount"
        />
      }
    >
      {(value: () => string) => (
        <span
          class={arc(cls().root, props.class, props.className)}
          data-slot="token-amount"
          title={props.hidden === true ? undefined : exact(value())}
        >
          <Show when={props.hidden !== true} fallback={<span class={cls().whole}>{HIDDEN}</span>}>
            <For each={pieces(value())}>
              {(piece: Part) => (
                <span class={piece.past ? cls().fraction : cls().whole}>{piece.text}</span>
              )}
            </For>
          </Show>
          <Show when={props.unit !== undefined}>
            <span class={cls().unit}>{props.unit}</span>
          </Show>
        </span>
      )}
    </Show>
  );
}
