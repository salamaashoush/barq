import { type Child, Show, children } from "@barqjs/core";
import { variants } from "@barqjs/css";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import { edge, gap, layout, panel, space, type } from "../style/index.ts";
import { AccountAvatar } from "./account-avatar.tsx";
import { FormattedNumber } from "./format.tsx";
import { HashDisplay } from "./hash-display.tsx";

export const accountCardStyles = variants({
  slots: {
    root: arc(layout.column, gap[1], layout.minZero),
    // One grid: the mark, the name and the balance on a line, and under the
    // name the address, the detail and the actions, sharing a line while they
    // fit with the actions at its end under the balance. Every line starts on
    // the name's edge and ends on the edge a list of accounts ends its
    // amounts on, so no line leaves half the card empty.
    identity: arc(layout.gridRow, layout.minZero, {
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
    }),
    avatar: arc(layout.inlineCentre, {
      inlineSize: "1rem",
      blockSize: "1rem",
      marginInlineEnd: space.x1_5,
      "& > *": { inlineSize: "1rem", blockSize: "1rem" },
    }),
    nameRow: arc(layout.row, gap[2], layout.minZero, { gridColumn: "2" }),
    name: arc(type.label, type.strong, layout.minZero, layout.clip),
    status: arc(type.meta, layout.noShrink),
    amount: arc(type.label, type.strong, type.numeric, layout.inlineRow, gap[1], {
      gridColumn: "3",
      alignItems: "baseline",
      paddingInlineStart: space.x2,
    }),
    unit: arc(type.meta, type.normal),
    // The copy button keeps its 24px target and gives up the room above and
    // below it, so the address is a line of text tall like the lines around it.
    meta: arc(layout.row, layout.wrap, layout.between, layout.minZero, gap.compactLine, {
      gridColumn: "2 / -1",
    }),
    address: arc({ "& [data-slot=copy-button]": { marginBlock: "-3px" } }),
    detail: arc(type.meta, type.numeric),
    actions: arc(layout.row, layout.wrap, gap[1]),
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
  /** Shown shortened with a copy button unless it is the name itself, and the seed of the avatar. */
  address?: string;
  /** In place of the avatar drawn from `address`, or `false` for none. */
  avatar?: Child | false;
  /** At the end of the name: where it signs, whether it is sealed. */
  status?: Child;
  /** The balance as a decimal's text, shown short with the exact value on hover. Left out while unknown. */
  balance?: string;
  /** After the balance: "KDA". */
  unit?: string;
  /** Under the address: one chain's share, the network. */
  detail?: Child;
  /** Buttons at the end of the line under the name: Send, Fund. */
  actions?: Child;
  /** Under everything: a warning about the account. */
  children?: Child;
  copyLabel?: string;
  /** `strip` sits across the top of a panel, on its inset and ruled off from what is under it. @default "plain" */
  variant?: "plain" | "strip";
}

/**
 * One account as a wallet shows it: its mark, name and status with its
 * balance at the line's end, its address to copy and a line of detail under
 * the name, and the actions on it. The header of an account picker, the top
 * of a wallet panel.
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
  const actions = children(() => props.actions);
  // An account named by its address says it once: the same word under itself is a line of nothing.
  function address(): string | undefined {
    return props.address === undefined || props.address === props.name ? undefined : props.address;
  }
  function avatar(): Child {
    if (props.avatar === false) return undefined;
    if (!own.isEmpty()) return own();
    return <AccountAvatar seed={props.address ?? props.name} />;
  }
  return (
    <section class={arc(cls().root, props.class, props.className)} data-slot="account-card">
      <div class={cls().identity}>
        <Show when={props.avatar !== false}>
          <span class={cls().avatar} data-slot="account-card-avatar">
            {avatar()}
          </span>
        </Show>
        <div class={cls().nameRow}>
          <span class={cls().name}>{props.name}</span>
          <Given part={props.status}>
            {(status) => <span class={cls().status}>{status()}</span>}
          </Given>
        </div>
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
        <Show when={address() !== undefined || !detail.isEmpty() || !actions.isEmpty()}>
          <div class={cls().meta}>
            <Show when={address()}>
              {(shown: () => string) => (
                <HashDisplay
                  class={cls().address}
                  value={shown()}
                  chars={8}
                  copyLabel={props.copyLabel ?? "Copy address"}
                />
              )}
            </Show>
            <Show when={!detail.isEmpty()}>
              <span class={cls().detail}>{detail()}</span>
            </Show>
            <Show when={!actions.isEmpty()}>
              <div class={cls().actions} data-slot="account-card-actions">
                {actions()}
              </div>
            </Show>
          </div>
        </Show>
      </div>
      {props.children}
    </section>
  );
}
