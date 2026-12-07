import { type Child, For, Show, children, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Button as AriaButton } from "@barqjs/aria/button";
import { ArrowLeftRight } from "@barqjs/lucide/icons/arrow-left-right";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import { Eye } from "@barqjs/lucide/icons/eye";
import { EyeOff } from "@barqjs/lucide/icons/eye-off";
import { LogOut } from "@barqjs/lucide/icons/log-out";
import { RefreshCw } from "@barqjs/lucide/icons/refresh-cw";
import { TriangleAlert } from "@barqjs/lucide/icons/triangle-alert";
import { Button, type ButtonSize } from "@barqjs/ui/button";
import { on } from "@barqjs/ui/conditions";
import { srOnly } from "@barqjs/ui/sr-only";

import {
  AccountAvatar,
  type Customisable,
  Given,
  IconButton,
  InlineAlert,
  ResponsiveOverlay,
  parts,
  useArcMessages,
} from "@barqjs/arc";
import * as english from "@barqjs/arc/english";
import {
  arcLayer as arc,
  bg,
  edge,
  fg,
  focus,
  gap,
  glyph,
  layout,
  motion,
  panel,
  rounded,
  space,
  tone,
  truncate,
  type,
} from "@barqjs/arc/style";

import { AccountRow, type WalletAccount } from "./account-row.tsx";
import { AddressChip } from "./address-chip.tsx";
import { shortAddress } from "./short-address.ts";
import { kit } from "./style.ts";
import { TokenAmount } from "./token-amount.tsx";
import { WalletIcon } from "./wallet-icon.tsx";

const WORDS = {
  walletAccountLabel: english.walletAccountLabel,
  walletWrongNetwork: english.walletWrongNetwork,
  walletNetworkMismatch: english.walletNetworkMismatch,
  walletBalance: english.walletBalance,
  walletAssets: english.walletAssets,
  walletAddresses: english.walletAddresses,
  walletAccounts: english.walletAccounts,
  walletSwitch: english.walletSwitch,
  walletDisconnect: english.walletDisconnect,
  walletShowBalances: english.walletShowBalances,
  walletHideBalances: english.walletHideBalances,
  walletRefresh: english.walletRefresh,
};

/** The wallet an account is held in. */
export interface WalletIdentity {
  name: string;
  /** Its logo: an image's address, or an element drawn to the tile's edges. */
  icon?: Child;
}

/** What an account holds of one token. */
export interface WalletBalance {
  id: string;
  /** The token's name: the row's label, and the amount's unit unless `unit` says another. */
  label: string;
  /** The amount as a decimal's text. Left out while it is not known. */
  value?: string;
  unit?: string;
  /** A word beside the label: "Shielded". */
  tag?: string;
  /** Under the label: one chain's share, whether it is refilling. */
  detail?: Child;
  /**
   * The most it can hold, as a decimal's text. Given, the amount is drawn
   * against it as a gauge: a balance that fills and drains.
   */
  cap?: string;
  /** The fewest digits past the point. @default 0 */
  minimumFractionDigits?: number;
}

/** One more address of the account, under its own name. */
export interface WalletAddress {
  id: string;
  /** What kind it is: "Shielded", "Public key". */
  label: string;
  address: string;
}

/** Something to do with the account, drawn as a button under its balance. */
export interface WalletAction {
  id: string;
  label: string;
  icon: Child;
  onPress?: () => void;
  /** A place to go in place of something to do: the account in an explorer. */
  href?: string;
  disabled?: boolean;
}

export const accountMenuStyles = variants({
  slots: {
    // Filled with its own theme's surface: an island's button sits on a page
    // whose colours are not its own, where a see-through one loses its words.
    trigger: arc(layout.minZero, {
      maxInlineSize: "18rem",
      gap: space.x2,
      backgroundColor: "var(--card)",
      color: "var(--card-foreground)",
      [on.hover]: {
        "[data-hovered]": {
          backgroundColor: "color-mix(in oklab, var(--card-foreground) 6%, var(--card))",
        },
      },
    }),
    triggerAvatar: arc(layout.inlineCentre, layout.noShrink, {
      inlineSize: "1.25em",
      blockSize: "1.25em",
      fontSize: "1rem",
      "& > *": { inlineSize: "100%", blockSize: "100%" },
    }),
    triggerName: arc(truncate, layout.minZero),
    // The balance is the first thing to go where the button has no room for it.
    triggerBalance: arc(fg.muted, type.normal, {
      [on.belowSm]: { display: "none" },
    }),
    triggerChevron: arc(layout.inlineCentre, layout.noShrink, fg.muted, {
      marginInlineStart: `calc(${space.x1} * -1)`,
    }),
    warned: arc(tone.warning, fg.tone, {
      borderColor: "color-mix(in oklab, var(--arc-tone) 45%, transparent)",
      backgroundColor: "var(--arc-tone-subtle)",
    }),
    // The overlay is named by the account for a screen reader; the panel draws the name itself.
    named: srOnly,
    overlay: arc({
      '&[data-presentation="popover"]': {
        inlineSize: "min(22rem, calc(100vw - 1rem))",
        gap: "0px",
      },
      '&[data-presentation="sheet"]': {
        gap: "0px",
      },
      '&[data-presentation="sheet"] [data-slot="responsive-overlay-body"]': {
        paddingBlockStart: space.x3,
        paddingBlockEnd: space.x4,
      },
      '&[data-presentation="sheet"]:not(:has([data-slot="drawer-footer"])) [data-slot="responsive-overlay-body"]':
        {
          paddingBlockEnd: "max(calc(var(--spacing) * 5), env(safe-area-inset-bottom))",
        },
    }),
    overlayFooter: arc({
      padding: "0px",
      marginTop: "0px",
      '[data-presentation="popover"] &': {
        paddingBlockStart: space.x3,
      },
      '[data-presentation="sheet"] &': {
        paddingInline: space.x4,
        paddingBlockStart: "0px",
        paddingBlockEnd: "max(calc(var(--spacing) * 4), env(safe-area-inset-bottom))",
      },
    }),
    panel: arc(layout.column, gap[4]),
    identity: arc(layout.row, gap[3], layout.minZero),
    avatar: arc(layout.inlineCentre, layout.noShrink, layout.relative, {
      inlineSize: space.x11,
      blockSize: space.x11,
      "& > [data-slot=account-avatar]": { inlineSize: "100%", blockSize: "100%" },
    }),
    // The wallet's own mark on the corner of the account's: whose account it is.
    held: arc({
      position: "absolute",
      insetInlineEnd: "-3px",
      insetBlockEnd: "-3px",
      "--wallet-icon": space.x5,
      boxShadow: "0 0 0 2px var(--popover, var(--background))",
    }),
    who: arc(layout.column, layout.grow, layout.minZero, gap[1], { alignItems: "flex-start" }),
    name: arc(type.subheading, type.strong, truncate, { maxInlineSize: "100%" }),
    where: arc(layout.row, gap[1.5], type.meta, layout.minZero),
    dot: arc(rounded.full, layout.noShrink, bg.toneSolid, tone.success, {
      inlineSize: "0.375rem",
      blockSize: "0.375rem",
      "&[data-mismatch]": { "--arc-tone": "var(--warning)" },
    }),
    hero: arc(layout.column, gap[0.5]),
    heroHead: arc(layout.row, layout.between, gap[2], { minBlockSize: space.x6 }),
    heroLabel: arc(type.meta),
    heroTools: arc(layout.inlineRow, { gap: "2px" }),
    heroDetail: arc(type.meta, type.numeric),
    // Four to a line whatever their number, so one action is not a bar across the panel.
    actions: arc(layout.gridRow, gap[2], {
      gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    }),
    // A thing to do, as a wallet app draws one: its icon over its word.
    action: arc(
      kit.plain,
      layout.columnCentre,
      rounded.lg,
      type.caption,
      type.medium,
      glyph.md,
      focus.slot,
      motion.colours,
      {
        gap: space.x1_5,
        paddingBlock: space.x2_5,
        paddingInline: space.x1,
        backgroundColor: "color-mix(in oklab, var(--foreground) 5%, transparent)",
        textDecorationLine: "none",
        [on.hover]: {
          "[data-hovered]": {
            backgroundColor: "color-mix(in oklab, var(--foreground) 9%, transparent)",
          },
        },
        "[data-disabled]": { opacity: "0.5", cursor: "default" },
      },
    ),
    section: arc(layout.column, gap[1.5]),
    sectionName: kit.section,
    group: kit.group,
    fact: kit.fact,
    term: arc(layout.column, layout.minZero, { gap: "1px" }),
    termLine: arc(layout.row, gap[1.5], type.label),
    termDetail: arc(type.meta),
    tag: kit.tag,
    address: arc({
      "& > [data-slot=address-chip]": {
        minBlockSize: space.x12,
        paddingInline: space.x3,
        paddingBlock: space.x1_5,
      },
    }),
    value: arc(layout.column, layout.noShrink, { alignItems: "flex-end", gap: space.x1 }),
    gauge: arc(rounded.full, bg.meterTrack, {
      inlineSize: space.x16,
      blockSize: "3px",
      overflow: "hidden",
    }),
    gaugeFill: arc(rounded.full, bg.primary, { blockSize: "100%" }),
    accounts: arc(layout.column, { gap: "2px", marginInline: `calc(${space.x2} * -1)` }),
    account: arc(kit.plain, layout.row, rounded.md, focus.slot, motion.colours, {
      gap: space.x2_5,
      paddingInline: space.x2,
      minBlockSize: space.x10,
      textAlign: "start",
      [on.hover]: {
        "[data-hovered]": {
          backgroundColor: "color-mix(in oklab, var(--foreground) 6%, transparent)",
        },
      },
    }),
    foot: arc(layout.row, layout.between, gap[2], edge.top, {
      paddingBlockStart: space.x2_5,
      "& > button:first-child": { marginInlineStart: `calc(${space.x2_5} * -1)` },
      "& > button:last-child": { marginInlineEnd: `calc(${space.x2_5} * -1)` },
    }),
    leave: arc(fg.danger),
  },
  variants: {
    variant: {
      plain: {},
      // Across the top of a pane, on its inset and ruled off from what is under it.
      strip: { panel: arc(edge.bottom, panel.padded, { paddingBlock: space.x3 }) },
    },
  },
  defaults: { variant: "plain" },
});

type Slots = ReturnType<typeof accountMenuStyles>;

export interface AccountPanelProps extends Customisable<Slots> {
  /** The account in use. */
  account: WalletAccount;
  /** The wallet that holds it: named under the account, its mark on the avatar's corner. */
  wallet?: WalletIdentity;
  /** The network the wallet is on, in the words the reader knows it by. */
  network?: string;
  /**
   * The network the app signs on. Where the wallet's differs, the panel says
   * so rather than letting a signature fail later.
   */
  expectedNetwork?: string;
  /** What the account holds. The first is the one drawn large. */
  balances?: readonly WalletBalance[];
  /** The account's other addresses, each to copy. */
  addresses?: readonly WalletAddress[];
  /** The wallet's accounts, listed to switch between once there is more than one. */
  accounts?: readonly WalletAccount[];
  onSelectAccount?: (id: string) => void;
  /** Things to do with the account, under its balance: Send, Receive. */
  actions?: readonly WalletAction[];
  /** Given, the balance has a button that reads it again. */
  onRefresh?: () => void;
  /** Given, the panel offers another wallet. */
  onSwitchWallet?: () => void;
  /** Given, the panel offers to disconnect. */
  onDisconnect?: () => void;
  /** Under everything: a note the app adds. */
  children?: Child;
  /** Whether the amounts are hidden, for a caller that shows one of them elsewhere. */
  hidden?: boolean;
  onHiddenChange?: (hidden: boolean) => void;
  /** Called as anything in the panel is chosen: a menu closes itself on it. */
  onAct?: () => void;
  /** `strip` sits across the top of a pane, on its inset and ruled off from what is under it. @default "plain" */
  variant?: "plain" | "strip";
}

export interface AccountMenuProps extends Omit<
  AccountPanelProps,
  "hidden" | "onHiddenChange" | "onAct" | "variant"
> {
  /** The leading balance beside the name in the button. @default true */
  showBalance?: boolean;
  /** The button's size. @default "default" */
  size?: ButtonSize;
  /** Which end of the button the menu lines up with. @default "end" */
  align?: "start" | "center" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function share(value: string | undefined, cap: string): string {
  const part = Number(value ?? "0") / Number(cap);
  return `${String(Math.max(0, Math.min(1, Number.isFinite(part) ? part : 0)) * 100)}%`;
}

function nameOf(account: WalletAccount): string {
  return account.name === account.address ? shortAddress(account.name) : account.name;
}

function mismatched(network: string | undefined, expected: string | undefined): boolean {
  return network !== undefined && expected !== undefined && network !== expected;
}

/**
 * What a wallet app's first screen holds, for the account in use: the
 * account and where it signs, its balance large with the digits past the
 * point quieter, things to do with it, what else it holds, its other
 * addresses to copy, the wallet's other accounts, and the way out. Every
 * part past the account itself is there only when given. `AccountMenu`
 * opens it from a button; a wallet's own page or side panel draws it as is.
 *
 * ```tsx
 * <AccountPanel
 *   account={{ id: "alice", name: "alice", address: "k:3f9a…" }}
 *   balances={[{ id: "kda", label: "KDA", value: "1250.5" }]}
 *   actions={[{ id: "send", label: "Send", icon: <ArrowUpRight />, onPress: send }]}
 * />
 * ```
 */
export function AccountPanel(props: AccountPanelProps) {
  const messages = useArcMessages(WORDS);
  const [ownHidden, setOwnHidden] = createSignal(false, { ownedWrite: true });
  const note = children(() => props.children);

  function cls(): Slots {
    return parts(accountMenuStyles({ variant: props.variant ?? "plain" }), props.classes);
  }
  function hidden(): boolean {
    return props.hidden ?? ownHidden();
  }
  function setHidden(next: boolean): void {
    setOwnHidden(next);
    props.onHiddenChange?.(next);
  }
  function then(act: (() => void) | undefined): () => void {
    return () => {
      props.onAct?.();
      act?.();
    };
  }

  function name(): string {
    return nameOf(props.account);
  }
  function address(): string | undefined {
    return props.account.address;
  }
  // An account with no name of its own is headed by its wallet's, over its
  // address: the address once, where it can be copied.
  function title(): string {
    const { name: given, address: own } = props.account;
    return given === own ? (props.wallet?.name ?? shortAddress(given)) : given;
  }
  function mismatch(): boolean {
    return mismatched(props.network, props.expectedNetwork);
  }
  function lead(): WalletBalance | undefined {
    return props.balances?.[0];
  }
  function rest(): readonly WalletBalance[] {
    return props.balances?.slice(1) ?? [];
  }
  function others(): readonly WalletAccount[] {
    const all = props.accounts ?? [];
    return all.length > 1 ? all : [];
  }
  function current(account: WalletAccount): boolean {
    return account.active ?? account.id === props.account.id;
  }

  function action(one: WalletAction): Child {
    return (
      <Show
        when={one.href}
        fallback={
          <AriaButton
            class={cls().action}
            data-slot="account-menu-action"
            isDisabled={one.disabled === true}
            onPress={then(one.onPress)}
          >
            {one.icon}
            {one.label}
          </AriaButton>
        }
      >
        {(href: () => string) => (
          <a
            class={cls().action}
            data-slot="account-menu-action"
            href={href()}
            target="_blank"
            rel="noreferrer"
          >
            {one.icon}
            {one.label}
          </a>
        )}
      </Show>
    );
  }

  function holding(one: WalletBalance): Child {
    return (
      <div class={cls().fact} data-slot="account-menu-balance">
        <span class={cls().term}>
          <span class={cls().termLine}>
            {one.label}
            <Show when={one.tag !== undefined}>
              <span class={cls().tag}>{one.tag}</span>
            </Show>
          </span>
          <Given part={one.detail}>
            {(detail) => <span class={cls().termDetail}>{detail()}</span>}
          </Given>
        </span>
        <span class={cls().value}>
          <TokenAmount
            value={one.value}
            strong
            hidden={hidden()}
            minimumFractionDigits={one.minimumFractionDigits}
          />
          <Show when={one.cap}>
            {(cap: () => string) => (
              <span
                class={cls().gauge}
                role="progressbar"
                aria-label={`${one.label} capacity`}
                aria-valuenow={Number(one.value ?? "0")}
                aria-valuemin={0}
                aria-valuemax={Number(cap())}
                title={
                  hidden() ? undefined : `${one.value ?? "0"} / ${cap()} ${one.unit ?? one.label}`
                }
              >
                <span
                  class={cls().gaugeFill}
                  style={{ "inline-size": share(one.value, cap()), display: "block" }}
                />
              </span>
            )}
          </Show>
        </span>
      </div>
    );
  }

  return (
    <div class={arc(cls().panel, props.class, props.className)} data-slot="account-menu">
      <div class={cls().identity}>
        <span class={cls().avatar}>
          <AccountAvatar seed={address() ?? props.account.id} src={props.account.picture} />
          <Show when={props.wallet}>
            {(wallet: () => WalletIdentity) => (
              <WalletIcon class={cls().held} name={wallet().name} icon={wallet().icon} size="sm" />
            )}
          </Show>
        </span>
        <div class={cls().who}>
          <span class={cls().name}>{title()}</span>
          <Show when={address()}>{(own: () => string) => <AddressChip address={own()} />}</Show>
        </div>
      </div>

      <Show when={props.network !== undefined || props.wallet !== undefined}>
        <div class={cls().where} data-slot="account-menu-network">
          <Show when={props.network !== undefined}>
            <span class={cls().dot} data-mismatch={mismatch() ? "" : undefined} />
          </Show>
          {[props.network, props.wallet?.name].filter((one) => one !== undefined).join(" · ")}
        </div>
      </Show>

      <Show when={mismatch()}>
        <InlineAlert tone="warning" title={messages().walletWrongNetwork}>
          {messages().walletNetworkMismatch(
            props.wallet?.name ?? name(),
            props.network ?? "",
            props.expectedNetwork ?? "",
          )}
        </InlineAlert>
      </Show>

      <Show when={lead()}>
        {(held: () => WalletBalance) => (
          <div class={cls().hero} data-slot="account-menu-hero">
            <div class={cls().heroHead}>
              <span class={cls().heroLabel}>{messages().walletBalance}</span>
              <span class={cls().heroTools}>
                <Show when={props.onRefresh !== undefined}>
                  <IconButton
                    label={messages().walletRefresh}
                    size="xs"
                    onPress={() => props.onRefresh?.()}
                  >
                    <RefreshCw />
                  </IconButton>
                </Show>
                <IconButton
                  label={hidden() ? messages().walletShowBalances : messages().walletHideBalances}
                  size="xs"
                  isPressed={hidden()}
                  onPress={() => setHidden(!hidden())}
                >
                  <Show when={hidden()} fallback={<Eye />}>
                    <EyeOff />
                  </Show>
                </IconButton>
              </span>
            </div>
            <TokenAmount
              value={held().value}
              unit={held().unit ?? held().label}
              size="hero"
              hidden={hidden()}
              minimumFractionDigits={held().minimumFractionDigits ?? 2}
            />
            <Given part={held().detail}>
              {(detail) => <span class={cls().heroDetail}>{detail()}</span>}
            </Given>
          </div>
        )}
      </Show>

      <Show when={(props.actions?.length ?? 0) > 0}>
        <div class={cls().actions} data-slot="account-menu-actions">
          <For each={props.actions}>{(one: WalletAction) => action(one)}</For>
        </div>
      </Show>

      <Show when={rest().length > 0}>
        <section class={cls().section} aria-label={messages().walletAssets}>
          <div class={cls().group}>
            <For each={rest()}>{(one: WalletBalance) => holding(one)}</For>
          </div>
        </section>
      </Show>

      <Show when={(props.addresses?.length ?? 0) > 0}>
        <section class={cls().section} aria-label={messages().walletAddresses}>
          <h3 class={cls().sectionName}>{messages().walletAddresses}</h3>
          <div class={cls().group}>
            <For each={props.addresses}>
              {(one: WalletAddress) => (
                <AddressChip
                  class={cls().address}
                  address={one.address}
                  name={one.label}
                  variant="row"
                  head={6}
                  tail={6}
                />
              )}
            </For>
          </div>
        </section>
      </Show>

      <Show when={others().length > 0}>
        <section class={cls().section} aria-label={messages().walletAccounts}>
          <h3 class={cls().sectionName}>{messages().walletAccounts}</h3>
          <div class={cls().accounts}>
            <For each={others()}>
              {(account: WalletAccount) => (
                <AriaButton
                  class={cls().account}
                  data-slot="account-menu-account"
                  aria-current={current(account) ? "true" : undefined}
                  onPress={then(
                    current(account) ? undefined : () => props.onSelectAccount?.(account.id),
                  )}
                >
                  <AccountRow
                    account={{ ...account, active: current(account) }}
                    density="snug"
                    reserveCheck
                  />
                </AriaButton>
              )}
            </For>
          </div>
        </section>
      </Show>

      <Show when={!note.isEmpty()}>{note()}</Show>

      <Show when={props.onSwitchWallet !== undefined || props.onDisconnect !== undefined}>
        <div class={cls().foot} data-slot="account-menu-foot">
          <Show when={props.onSwitchWallet !== undefined} fallback={<span />}>
            <Button variant="ghost" size="sm" onPress={then(props.onSwitchWallet)}>
              <ArrowLeftRight aria-hidden="true" />
              {messages().walletSwitch}
            </Button>
          </Show>
          <Show when={props.onDisconnect !== undefined}>
            <Button
              variant="ghost"
              size="sm"
              class={cls().leave}
              onPress={then(props.onDisconnect)}
            >
              <LogOut aria-hidden="true" />
              {messages().walletDisconnect}
            </Button>
          </Show>
        </div>
      </Show>
    </div>
  );
}

/**
 * The connected account as a button, with its mark, name and balance,
 * which opens `AccountPanel`. On another network than the app's, the button
 * says so before it is opened.
 *
 * ```tsx
 * <AccountMenu
 *   account={{ id: "alice", name: "alice", address: "k:3f9a…" }}
 *   wallet={{ name: "Acme Wallet" }}
 *   network="Testnet"
 *   balances={[{ id: "kda", label: "KDA", value: "1250.5" }]}
 *   onDisconnect={() => registry.disconnect()}
 * />
 * ```
 *
 * A popover under the button on a wide screen, a sheet from the bottom on a phone.
 */
export function AccountMenu(props: AccountMenuProps) {
  const messages = useArcMessages(WORDS);
  const [ownOpen, setOwnOpen] = createSignal(false, { ownedWrite: true });
  const [hidden, setHidden] = createSignal(false, { ownedWrite: true });

  function cls(): Slots {
    return parts(accountMenuStyles(), props.classes);
  }
  function isOpen(): boolean {
    return props.open ?? ownOpen();
  }
  function setOpen(open: boolean): void {
    setOwnOpen(open);
    props.onOpenChange?.(open);
  }
  function name(): string {
    return nameOf(props.account);
  }
  function address(): string | undefined {
    return props.account.address;
  }
  function mismatch(): boolean {
    return mismatched(props.network, props.expectedNetwork);
  }
  function lead(): WalletBalance | undefined {
    return props.balances?.[0];
  }

  return (
    <ResponsiveOverlay
      open={isOpen()}
      onOpenChange={setOpen}
      desktop="popover"
      align={props.align ?? "end"}
      // Written here, not built by a function: the overlay reads its trigger
      // more than once, and a call would build a second button each time.
      trigger={
        <Button
          variant="outline"
          size={props.size}
          class={arc(cls().trigger, mismatch() ? cls().warned : undefined)}
          data-slot="wallet-account"
          data-wallet="account"
          data-mismatch={mismatch() ? "" : undefined}
          aria-label={messages().walletAccountLabel(name())}
        >
          <Show
            when={!mismatch()}
            fallback={
              <>
                <TriangleAlert aria-hidden="true" />
                <span class={cls().triggerName}>{messages().walletWrongNetwork}</span>
              </>
            }
          >
            <span class={cls().triggerAvatar}>
              <AccountAvatar
                seed={address() ?? props.account.id}
                src={props.account.picture}
                size="sm"
              />
            </span>
            <span class={cls().triggerName}>{name()}</span>
            <Show when={props.showBalance !== false ? lead() : undefined}>
              {(held: () => WalletBalance) => (
                <Show when={held().value !== undefined}>
                  <TokenAmount
                    class={cls().triggerBalance}
                    value={held().value}
                    unit={held().unit ?? held().label}
                    compact
                    hidden={hidden()}
                  />
                </Show>
              )}
            </Show>
          </Show>
          <span class={cls().triggerChevron} aria-hidden="true">
            <ChevronDown />
          </span>
        </Button>
      }
      heading={name()}
      class={arc(cls().overlay, props.class, props.className)}
      classes={{ header: cls().named, footer: cls().overlayFooter }}
      footer={
        props.onSwitchWallet !== undefined || props.onDisconnect !== undefined ? (
          <div class={cls().foot} data-slot="account-menu-foot">
            <Show when={props.onSwitchWallet !== undefined} fallback={<span />}>
              <Button
                variant="ghost"
                size="sm"
                onPress={() => {
                  setOpen(false);
                  props.onSwitchWallet?.();
                }}
              >
                <ArrowLeftRight aria-hidden="true" />
                {messages().walletSwitch}
              </Button>
            </Show>
            <Show when={props.onDisconnect !== undefined}>
              <Button
                variant="ghost"
                size="sm"
                class={cls().leave}
                onPress={() => {
                  setOpen(false);
                  props.onDisconnect?.();
                }}
              >
                <LogOut aria-hidden="true" />
                {messages().walletDisconnect}
              </Button>
            </Show>
          </div>
        ) : undefined
      }
    >
      <AccountPanel
        account={props.account}
        wallet={props.wallet}
        network={props.network}
        expectedNetwork={props.expectedNetwork}
        balances={props.balances}
        addresses={props.addresses}
        accounts={props.accounts}
        onSelectAccount={props.onSelectAccount}
        actions={props.actions}
        onRefresh={props.onRefresh}
        classes={props.classes}
        hidden={hidden()}
        onHiddenChange={setHidden}
        onAct={() => setOpen(false)}
      >
        {props.children}
      </AccountPanel>
    </ResponsiveOverlay>
  );
}
