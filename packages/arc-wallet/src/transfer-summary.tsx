import { Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ArrowDown } from "@barqjs/lucide/icons/arrow-down";

import { AccountAvatar, type Customisable, parts } from "@barqjs/arc";
import { arcLayer as arc, fg, gap, glyph, layout, rounded, space, type } from "@barqjs/arc/style";

import { shortAddress } from "./short-address.ts";
import { TokenAmount } from "./token-amount.tsx";

/** One end of a transfer: an account by its name, its address, or both. */
export interface TransferParty {
  name?: string;
  address?: string;
}

export const transferSummaryStyles = variants({
  slots: {
    root: arc(layout.columnCentre, gap[2]),
    arrow: arc(layout.centre, fg.faint, glyph.md),
    party: arc(layout.inlineRow, gap[2], rounded.full, type.sm, layout.minZero, {
      maxInlineSize: "100%",
      paddingBlock: space.x1,
      paddingInlineStart: space.x1,
      paddingInlineEnd: space.x3,
      backgroundColor: "color-mix(in oklab, var(--foreground) 5%, transparent)",
    }),
    avatar: arc(layout.inlineCentre, layout.noShrink, {
      inlineSize: space.x6,
      blockSize: space.x6,
      "& > *": { inlineSize: "100%", blockSize: "100%" },
    }),
    name: arc(type.medium, layout.clip, layout.nowrap, layout.minZero),
    address: arc(type.mono, type.xs, fg.muted, layout.nowrap),
  },
});

type Slots = ReturnType<typeof transferSummaryStyles>;

export interface TransferSummaryProps extends Customisable<Slots> {
  /** What moves, as a decimal's text. */
  amount: string;
  /** After the amount: "KDA". */
  unit?: string;
  /** Who receives it. */
  to?: TransferParty;
  /** The fewest digits past the point. @default 2 */
  minimumFractionDigits?: number;
}

interface PartyProps {
  party: TransferParty;
  classes: Slots;
}

function Party(props: PartyProps) {
  return (
    <span class={props.classes.party} data-slot="transfer-party">
      <span class={props.classes.avatar}>
        <AccountAvatar seed={props.party.address ?? props.party.name ?? ""} size="sm" />
      </span>
      <Show when={props.party.name !== undefined && props.party.name !== props.party.address}>
        <span class={props.classes.name}>{props.party.name}</span>
      </Show>
      <Show when={props.party.address}>
        {(address: () => string) => (
          <span class={props.classes.address} dir="ltr" title={address()}>
            {shortAddress(address())}
          </span>
        )}
      </Show>
    </span>
  );
}

/**
 * What a transfer moves, at the size the answer deserves: the amount large,
 * and under an arrow the account it goes to. The `hero` of a request to
 * sign.
 *
 * ```tsx
 * <TransferSummary amount="1.5" unit="KDA" to={{ name: "bob", address: "k:8c1e…" }} />
 * ```
 */
export function TransferSummary(props: TransferSummaryProps) {
  function cls(): Slots {
    return parts(transferSummaryStyles(), props.classes);
  }
  return (
    <div class={arc(cls().root, props.class, props.className)} data-slot="transfer-summary">
      <TokenAmount
        value={props.amount}
        unit={props.unit}
        size="hero"
        minimumFractionDigits={props.minimumFractionDigits ?? 2}
      />
      <Show when={props.to}>
        {(to: () => TransferParty) => (
          <>
            <span class={cls().arrow} aria-hidden="true">
              <ArrowDown />
            </span>
            <Party party={to()} classes={cls()} />
          </>
        )}
      </Show>
    </div>
  );
}
