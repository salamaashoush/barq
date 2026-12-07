import { type Child, Show, children } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Check } from "@barqjs/lucide/icons/check";

import { AccountAvatar, type Customisable, parts } from "@barqjs/arc";
import { arcLayer as arc, fg, glyph, layout, type } from "@barqjs/arc/style";

import { shortAddress } from "./short-address.ts";
import { kit, size } from "./style.ts";
import { TokenAmount } from "./token-amount.tsx";

/** One account a wallet holds. */
export interface WalletAccount {
  id: string;
  name: string;
  /** Shown short under the name, and what its avatar's colours are drawn from. */
  address?: string;
  /** Under the name when there is no address, or when the address is the name. */
  description?: string;
  /** Its balance as a decimal's text. Left out while unknown. */
  balance?: string;
  /** After the balance: "KDA". */
  unit?: string;
  /** A picture the wallet holds for it, over the drawn colours. */
  picture?: string;
  /** The one in use now. */
  active?: boolean;
}

export const accountRowStyles = variants({
  slots: {
    root: arc(layout.row, layout.grow, layout.minZero, { gap: "inherit" }),
    avatar: arc(layout.inlineCentre, layout.noShrink, {
      inlineSize: "var(--account-mark)",
      blockSize: "var(--account-mark)",
      "& > *": { inlineSize: "100%", blockSize: "100%" },
    }),
    lines: kit.lines,
    name: kit.title,
    detail: arc(kit.detail, type.numeric),
    address: arc(type.mono),
    end: arc(layout.inlineRow, layout.noShrink, { gap: "inherit" }),
    balance: arc(fg.muted),
    check: arc(layout.inlineCentre, fg.primary, glyph.md, {
      inlineSize: "1rem",
      blockSize: "1rem",
    }),
  },
  variants: {
    density: {
      // Two lines beside a mark as tall as both: a list to choose from.
      roomy: { root: arc({ "--account-mark": size.mark }) },
      // A mark a line tall: a menu's own list.
      snug: { root: arc({ "--account-mark": size.markSmall }) },
    },
  },
  defaults: { density: "roomy" },
});

type Slots = ReturnType<typeof accountRowStyles>;

export interface AccountRowProps extends Customisable<Slots> {
  account: WalletAccount;
  /** @default "roomy" */
  density?: "roomy" | "snug";
  /** At the row's end in place of the balance and the check: a state, a tag. */
  end?: Child;
  /** Keep the check mark's width on inactive rows too, so balances line up in a column. @default false */
  reserveCheck?: boolean;
}

/**
 * An account as a row: its mark, its name over its address, its balance at
 * the end and a check on the one in use. What a connect dialog, an account
 * menu and a request to share accounts each list.
 */
export function AccountRow(props: AccountRowProps) {
  function cls(): Slots {
    return parts(accountRowStyles({ density: props.density ?? "roomy" }), props.classes);
  }
  const end = children(() => props.end);
  // An account named by its address says it once.
  function address(): string | undefined {
    const own = props.account.address;
    return own === undefined || own === props.account.name ? undefined : own;
  }
  function name(): string {
    const { name: given, address: own } = props.account;
    return given === own ? shortAddress(given) : given;
  }
  return (
    <span class={arc(cls().root, props.class, props.className)} data-slot="account-row">
      <span class={cls().avatar}>
        <AccountAvatar
          seed={props.account.address ?? props.account.id}
          src={props.account.picture}
        />
      </span>
      <span class={cls().lines}>
        <span class={cls().name}>{name()}</span>
        <Show
          when={address()}
          fallback={
            <Show when={props.account.description !== undefined}>
              <span class={cls().detail}>{props.account.description}</span>
            </Show>
          }
        >
          {(shown: () => string) => (
            <span class={arc(cls().detail, cls().address)} dir="ltr" title={shown()}>
              {shortAddress(shown())}
            </span>
          )}
        </Show>
      </span>
      <span class={cls().end}>
        {end()}
        <Show when={end.isEmpty() && props.account.balance !== undefined}>
          <TokenAmount
            class={cls().balance}
            value={props.account.balance}
            unit={props.account.unit}
            compact
          />
        </Show>
        <Show
          when={end.isEmpty() && (props.account.active === true || props.reserveCheck === true)}
        >
          <span class={cls().check} aria-hidden="true">
            <Show when={props.account.active === true}>
              <Check />
            </Show>
          </span>
        </Show>
      </span>
    </span>
  );
}
