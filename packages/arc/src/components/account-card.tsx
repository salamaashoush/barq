import { type Child, Show, children } from "@barqjs/core";
import { variants } from "@barqjs/css";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { edge, fg, gap, layout, panel, type } from "../style/index.ts";
import { AccountAvatar } from "./account-avatar.tsx";
import { FormattedNumber } from "./format.tsx";
import { HashDisplay } from "./hash-display.tsx";

export const accountCardStyles = variants({
  slots: {
    root: arc(layout.column, gap[2], layout.minZero),
    identity: arc(layout.row, gap[2], layout.minZero),
    names: arc(layout.column, gap[0.5], layout.grow, layout.minZero),
    nameRow: arc(layout.row, layout.between, gap[2], layout.minZero),
    name: arc(type.label, type.strong, layout.minZero, layout.clip),
    status: arc(type.meta, layout.noShrink),
    balance: arc(layout.column, gap[0.5]),
    amount: arc(type.stat, layout.inlineRow, gap[1.5], { alignItems: "baseline" }),
    unit: arc(type.sm, type.medium, fg.muted),
    detail: arc(type.meta, type.numeric),
    actions: arc(layout.row, layout.wrap, gap[1.5]),
  },
  variants: {
    variant: {
      plain: {},
      strip: {
        root: arc(edge.bottom, panel.padded),
      },
    },
  },
  defaults: { variant: "plain" },
});

type Slots = ReturnType<typeof accountCardStyles>;

export interface AccountCardProps extends Customisable<Slots> {
  /** The account's name, or its label in the wallet. */
  name: string;
  /** Shown shortened with a copy button, and the seed of the avatar. */
  address?: string;
  /** In place of the avatar drawn from `address`, or `false` for none. */
  avatar?: Child | false;
  /** At the end of the name: where it signs, whether it is sealed. */
  status?: Child;
  /** The balance as a decimal's text, shown short with the exact value on hover. Left out while unknown. */
  balance?: string;
  /** After the balance: "KDA". */
  unit?: string;
  /** Under the balance: one chain's share, the network. */
  detail?: Child;
  /** Buttons along the foot: Send, Fund. */
  actions?: Child;
  /** Under everything: a warning about the account. */
  children?: Child;
  copyLabel?: string;
  /** `strip` sits across the top of a panel, on its inset and ruled off from what is under it. @default "plain" */
  variant?: "plain" | "strip";
}

/**
 * One account as a wallet shows it: its avatar, name and status, its
 * address to copy, its balance large with a line under it, and the actions
 * on it. The header of an account picker, the top of a wallet panel.
 *
 * ```tsx
 * <AccountCard name="alice" address="k:5b4c…" status={<Badge>Local</Badge>}
 *   balance="1250.5" unit="KDA" detail="Chain 0: 20 KDA"
 *   actions={<Button size="xs">Send</Button>} />
 * ```
 */
export function AccountCard(props: AccountCardProps) {
  function cls(): Slots {
    return parts(accountCardStyles({ variant: props.variant ?? "plain" }), props.classes);
  }
  const own = children(() => (props.avatar === false ? undefined : props.avatar));
  const detail = children(() => props.detail);
  function avatar(): Child {
    if (props.avatar === false) return undefined;
    if (!own.isEmpty()) return own();
    return <AccountAvatar seed={props.address ?? props.name} />;
  }
  return (
    <section class={arc(cls().root, props.class, props.className)} data-slot="account-card">
      <div class={cls().identity}>
        {avatar()}
        <div class={cls().names}>
          <div class={cls().nameRow}>
            <span class={cls().name}>{props.name}</span>
            <Given part={props.status}>
              {(status) => <span class={cls().status}>{status()}</span>}
            </Given>
          </div>
          <Show when={props.address}>
            {(address: () => string) => (
              <HashDisplay
                value={address()}
                chars={8}
                copyLabel={props.copyLabel ?? "Copy address"}
              />
            )}
          </Show>
        </div>
      </div>
      <Show when={props.balance !== undefined || !detail.isEmpty()}>
        <div class={cls().balance}>
          <Show when={props.balance}>
            {(balance: () => string) => (
              <span
                class={cls().amount}
                title={`${balance()}${props.unit === undefined ? "" : ` ${props.unit}`}`}
              >
                <FormattedNumber
                  value={balance()}
                  options={{ notation: "compact", maximumFractionDigits: 2 }}
                />
                <Show when={props.unit !== undefined}>
                  <span class={cls().unit}>{props.unit}</span>
                </Show>
              </span>
            )}
          </Show>
          <Show when={!detail.isEmpty()}>
            <span class={cls().detail}>{detail()}</span>
          </Show>
        </div>
      </Show>
      <Given part={props.actions}>
        {(actions) => <div class={cls().actions}>{actions()}</div>}
      </Given>
      {props.children}
    </section>
  );
}
