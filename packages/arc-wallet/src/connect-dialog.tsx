import {
  type Child,
  For,
  Match,
  Show,
  Switch,
  children,
  createEffect,
  createSignal,
} from "@barqjs/core";
import { keyframes, variants } from "@barqjs/css";
import { ArrowLeft } from "@barqjs/lucide/icons/arrow-left";
import { ArrowUpRight } from "@barqjs/lucide/icons/arrow-up-right";
import { Check } from "@barqjs/lucide/icons/check";
import { ChevronRight } from "@barqjs/lucide/icons/chevron-right";
import { Plus } from "@barqjs/lucide/icons/plus";
import { TriangleAlert } from "@barqjs/lucide/icons/triangle-alert";
import { WalletMinimal } from "@barqjs/lucide/icons/wallet-minimal";
import { X } from "@barqjs/lucide/icons/x";
import { Button } from "@barqjs/ui/button";
import { on } from "@barqjs/ui/conditions";
import { Skeleton } from "@barqjs/ui/skeleton";
import { Spinner } from "@barqjs/ui/spinner";

import {
  CopyButton,
  type Customisable,
  IconButton,
  List,
  QrCode,
  ResponsiveOverlay,
  parts,
  serverMessage,
  useArcMessages,
} from "@barqjs/arc";
import * as english from "@barqjs/arc/english";
import {
  arcLayer as arc,
  bg,
  fg,
  gap,
  glyph,
  layout,
  motionTokens,
  rounded,
  space,
  surface,
  tone,
  type,
} from "@barqjs/arc/style";

import { AccountRow, type WalletAccount } from "./account-row.tsx";
import { kit, size } from "./style.ts";
import { WalletIcon } from "./wallet-icon.tsx";

const WORDS = {
  walletConnectHeading: english.walletConnectHeading,
  walletConnecting: english.walletConnecting,
  walletConnected: english.walletConnected,
  walletRecent: english.walletRecent,
  walletMore: english.walletMore,
  walletGet: english.walletGet,
  walletNotInstalled: english.walletNotInstalled,
  walletSearching: english.walletSearching,
  walletNone: english.walletNone,
  walletNoneDetail: english.walletNoneDetail,
  walletOpening: english.walletOpening,
  walletConfirm: english.walletConfirm,
  walletScan: english.walletScan,
  walletScanDetail: english.walletScanDetail,
  walletCopyLink: english.walletCopyLink,
  walletOpenApp: english.walletOpenApp,
  walletWaiting: english.walletWaiting,
  walletFailed: english.walletFailed,
  walletRejected: english.walletRejected,
  walletRejectedDetail: english.walletRejectedDetail,
  walletWrongNetworkIn: english.walletWrongNetworkIn,
  walletLocked: english.walletLocked,
  walletLockedDetail: english.walletLockedDetail,
  walletTryAgain: english.walletTryAgain,
  walletUse: english.walletUse,
  walletChooseAccount: english.walletChooseAccount,
  walletNewAccount: english.walletNewAccount,
  cancel: english.cancel,
  goBack: english.goBack,
  somethingWentWrong: english.somethingWentWrong,
};

/** A wallet the reader can connect. */
export interface WalletOption {
  id: string;
  name: string;
  /** One quiet line under the name: what kind it is, where it runs. */
  description?: string;
  /** Its logo: an image's address, or an element drawn to the tile's edges. */
  icon?: Child;
  /** Found on this device and ready to connect; otherwise listed under More wallets. */
  available: boolean;
  /** Where to get one that is not available. */
  installUrl?: string;
  /** Connected from this device before: listed first and tagged Recent. */
  recent?: boolean;
  /** A word at the row's end when it is neither connected nor recent: "Installed". */
  tag?: string;
  /** Connected now. */
  connected?: boolean;
  /**
   * The accounts it holds. Given, choosing the wallet lists them, and the one
   * chosen there is the one connected.
   */
  accounts?: readonly WalletAccount[];
  /**
   * Its accounts end with a row that makes a new one and connects it, through
   * the dialog's `createAccount`: `true` for the default words, or its own.
   */
  newAccount?: boolean | string;
}

/** A code another device scans to pair, shown while its wallet connects. */
export interface WalletPairing {
  /** What the code holds, and what Copy link copies. */
  uri: string;
  /** Opens the wallet on this device. `false` for a wallet with no app here. @default `uri` */
  openUrl?: string | false;
}

/**
 * Why a connection did not happen. `rejected` is the reader's own answer in
 * the wallet, said without alarm; the others are faults.
 */
export type ConnectFailureKind = "rejected" | "network" | "locked" | "failed";

export interface ConnectFailure {
  /** @default "failed" */
  kind?: ConnectFailureKind;
  /** In place of the kind's own words. */
  title?: string;
  detail?: Child;
  /** Another wallet to offer beside Try again: a built-in one when the extension is on the wrong network. */
  alternative?: string;
}

const travel = keyframes`
  to {
    stroke-dashoffset: -100;
  }
`;

const settle = keyframes`
  from {
    opacity: 0;
    transform: translateY(4px);
  }
`;

const RING = "6px";

export const connectDialogStyles = variants({
  slots: {
    // Tall enough for the stage, so the dialog does not change height between
    // the list and the wallet it opens.
    body: arc(layout.column, gap[3], { minBlockSize: "17rem" }),
    view: arc(layout.column, gap[3], layout.grow, {
      animationName: settle,
      animationDuration: motionTokens.base,
      animationTimingFunction: motionTokens.emphasized,
      [on.reducedMotion]: { animationName: "none" },
      [on.reducedMotionRoot]: { animationName: "none" },
    }),
    list: arc({ gap: space.x1_5 }),
    // A list's row holds its content in a cell: the cell lays it out as the row would.
    row: arc(kit.choice, {
      outlineStyle: "none",
      "& > [role=gridcell]": {
        display: "flex",
        alignItems: "center",
        gap: "inherit",
        flex: "1",
        minInlineSize: "0px",
      },
    }),
    quiet: kit.choiceQuiet,
    lines: kit.lines,
    name: kit.title,
    detail: kit.detail,
    tag: kit.tag,
    accent: kit.tagAccent,
    connected: arc(kit.tag, tone.success, fg.tone, bg.tone, layout.inlineRow, gap[1]),
    connectedDot: arc(rounded.full, bg.toneSolid, {
      inlineSize: "0.375rem",
      blockSize: "0.375rem",
    }),
    chevron: arc(layout.inlineCentre, layout.noShrink, fg.faint, glyph.md),
    section: arc(kit.section, { paddingBlockStart: space.x2, paddingInline: space.x1 }),
    more: arc(layout.column, { gap: space.x0_5 }),
    missing: arc(layout.row, gap[3], layout.minZero, {
      minBlockSize: size.row,
      paddingInline: space.x3,
    }),
    // A wallet that is not here is the same row at half strength, its icon included.
    dim: arc({ opacity: "0.72" }),
    waiting: arc(layout.row, gap[3], rounded.lg, {
      minBlockSize: size.row,
      paddingInline: space.x3,
    }),
    waitingIcon: arc(rounded.lg, layout.noShrink, { inlineSize: size.mark, blockSize: size.mark }),
    waitingLine: arc(rounded.sm, { blockSize: "0.75rem", inlineSize: "45%" }),
    empty: arc(layout.columnCentre, layout.grow, layout.centreAlign, gap[2], {
      justifyContent: "center",
      paddingBlock: space.x6,
    }),
    emptyIcon: arc(layout.centre, rounded.full, bg.muted, fg.muted, glyph.lg, {
      inlineSize: space.x12,
      blockSize: space.x12,
    }),
    // The wallet being opened: its icon, a ring that says how that is going,
    // and one sentence under it.
    stage: arc(layout.columnCentre, layout.grow, layout.centreAlign, gap[4], {
      justifyContent: "center",
      paddingBlock: space.x4,
    }),
    ringed: arc(layout.relative, layout.centre, tone.info, {
      padding: RING,
      "&[data-state=failed]": {
        "--arc-tone": "var(--danger)",
        "--arc-tone-foreground": "var(--danger-foreground)",
      },
      "&[data-state=rejected]": {
        "--arc-tone": "var(--warning)",
        "--arc-tone-foreground": "var(--warning-foreground)",
      },
      "&[data-state=done]": {
        "--arc-tone": "var(--success)",
        "--arc-tone-foreground": "var(--success-foreground)",
      },
    }),
    ring: arc({
      position: "absolute",
      inset: "0",
      inlineSize: "100%",
      blockSize: "100%",
      overflow: "visible",
      fill: "none",
      strokeWidth: "2.6",
      strokeLinecap: "round",
      "& > rect:first-child": { stroke: "var(--border)" },
      "& > rect:last-child": {
        stroke: "var(--primary)",
        strokeDasharray: "24 76",
        animationName: travel,
        animationDuration: "1.4s",
        animationTimingFunction: "linear",
        animationIterationCount: "infinite",
        [on.reducedMotion]: { animationName: "none" },
      },
      '[data-motion="reduced"] & > rect:last-child': {
        animationName: "none",
      },
      "[data-state=failed] > & > rect:last-child, [data-state=rejected] > & > rect:last-child, [data-state=done] > & > rect:last-child":
        {
          stroke: "var(--arc-tone)",
          strokeDasharray: "100 0",
          animationName: "none",
        },
    }),
    badge: arc(layout.centre, rounded.full, bg.toneFilled, {
      position: "absolute",
      insetInlineEnd: "-2px",
      insetBlockEnd: "-2px",
      inlineSize: space.x6,
      blockSize: space.x6,
      boxShadow: "0 0 0 3px var(--popover, var(--background))",
      "& > svg": { inlineSize: "58%", blockSize: "58%", strokeWidth: "2.35" },
    }),
    words: arc(layout.columnCentre, gap[1], { maxInlineSize: "20rem" }),
    title: arc(type.subheading, type.strong, { textWrap: "balance" }),
    said: arc(type.body, fg.muted, { textWrap: "balance" }),
    actions: arc(layout.row, layout.wrap, gap[2], { justifyContent: "center" }),
    code: arc(surface.optical, rounded.xl, layout.relative, layout.centre, {
      padding: space.x3,
      boxShadow: "0 0 0 1px color-mix(in oklab, var(--foreground) 10%, transparent)",
    }),
    // The code's own frame is this card.
    codeFrame: arc({ borderWidth: "0px", padding: "0px", borderRadius: "0px", boxShadow: "none" }),
    codeMark: arc(layout.centre, {
      position: "absolute",
      inset: "0",
      margin: "auto",
      inlineSize: "fit-content",
      blockSize: "fit-content",
      borderRadius: "28%",
      boxShadow: "0 0 0 3px #ffffff",
    }),
    status: arc(layout.inlineRow, gap[2], type.meta),
    foot: arc(layout.rowStart, gap[2], type.meta, layout.fill, glyph.sm, {
      textAlign: "start",
      "& > svg": { marginBlockStart: "1px" },
    }),
    create: arc(layout.centre, layout.noShrink, rounded.full, fg.muted, glyph.md, {
      inlineSize: size.mark,
      blockSize: size.mark,
      border: "1px dashed var(--border-strong, var(--border))",
    }),
  },
});

type Slots = ReturnType<typeof connectDialogStyles>;

export interface ConnectDialogProps extends Customisable<Slots> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** @default "Connect a wallet" */
  heading?: Child;
  /** Under the heading while the wallets are listed. */
  description?: Child;
  /** What was found, or `undefined` while it is still looking. */
  wallets: readonly WalletOption[] | undefined;
  /**
   * Connects a wallet, with the account chosen when it lists accounts. The
   * dialog says so and closes once it resolves, and shows why once it rejects.
   */
  connect: (id: string, account?: string) => Promise<unknown>;
  /** Makes a new account in a wallet whose `newAccount` asks for one, and connects it. */
  createAccount?: (id: string) => Promise<unknown>;
  /** Reads a failure; left out, the error's own message under "Could not connect to …". */
  failure?: (error: unknown, wallet: WalletOption) => ConnectFailure;
  /**
   * Stops a connection while it runs, for a wallet that can be stopped.
   * Whatever the connection then answers is let go, so it shows no failure.
   */
  onCancel?: (id: string) => void;
  /** A code to scan while the wallet being connected pairs across devices. */
  pairing?: WalletPairing;
  /** The way back to the list was taken: let go of a pairing code. */
  onBack?: () => void;
  /** Along the foot: what connecting means, a link to learn more. */
  footer?: Child;
  /** How long it says Connected before closing, in milliseconds. @default 700 */
  successHold?: number;
}

interface Attempt {
  wallet: string;
  /** The account chosen, or `null` for a new one. */
  account?: string | null;
}

interface Failed extends ConnectFailure {
  attempt: Attempt;
  fallback: string;
}

type StageState = "opening" | "rejected" | "failed" | "done";

/**
 * The dialog that connects a wallet. It lists the ones on this device, the
 * one connected last time first, then the ones to get. Choosing one opens
 * it: the dialog turns to that wallet, says what to do in it, and shows the
 * answer in the same place: connected, declined, on the wrong network or
 * locked, each with Try again and, where the app names one, another wallet
 * to use. A wallet that pairs across devices shows its code to scan, and one
 * that holds accounts lists them first.
 *
 * ```tsx
 * <ConnectDialog
 *   open={open()}
 *   onOpenChange={setOpen}
 *   wallets={found()}
 *   connect={(id) => registry.connect(id, network)}
 * />
 * ```
 *
 * A dialog on a wide screen, a sheet from the bottom on a phone.
 */
export function ConnectDialog(props: ConnectDialogProps) {
  const messages = useArcMessages(WORDS);
  const [chosen, setChosen] = createSignal<string | undefined>(undefined, { ownedWrite: true });
  const [listing, setListing] = createSignal(false, { ownedWrite: true });
  const [running, setRunning] = createSignal<Attempt | undefined>(undefined, { ownedWrite: true });
  const [failed, setFailed] = createSignal<Failed | undefined>(undefined, { ownedWrite: true });
  const [done, setDone] = createSignal(false, { ownedWrite: true });
  // The list's height, kept while a wallet's view is shown in its place: a
  // dialog that shrinks and grows between views moves what the pointer is over.
  const [held, setHeld] = createSignal<number | undefined>(undefined, { ownedWrite: true });
  let closing: ReturnType<typeof setTimeout> | undefined;
  let body: HTMLElement | undefined;
  const foot = children(() => props.footer);

  function cls(): Slots {
    return parts(connectDialogStyles(), props.classes);
  }

  function reset(): void {
    if (closing !== undefined) clearTimeout(closing);
    closing = undefined;
    setChosen(undefined);
    setListing(false);
    setFailed(undefined);
    setDone(false);
    setHeld(undefined);
  }

  // Only as it opens: a prop of the caller's changing while it is open must
  // not take the reader back to the list in the middle of connecting.
  createEffect(
    () => props.open,
    (open, before) => {
      if (open && before !== true) reset();
    },
  );

  function find(id: string | undefined): WalletOption | undefined {
    return id === undefined ? undefined : props.wallets?.find((one) => one.id === id);
  }

  // The one connected, then the ones used before, then the rest as given.
  function ready(): WalletOption[] {
    function rank(wallet: WalletOption): number {
      return wallet.connected === true ? 0 : wallet.recent === true ? 1 : 2;
    }
    return (props.wallets ?? [])
      .filter((one) => one.available)
      .map((wallet, index) => ({ wallet, index }))
      .toSorted((a, b) => rank(a.wallet) - rank(b.wallet) || a.index - b.index)
      .map((one) => one.wallet);
  }

  function missing(): WalletOption[] {
    return (props.wallets ?? []).filter((one) => !one.available);
  }

  function read(error: unknown, wallet: WalletOption, tried: Attempt): Failed {
    return {
      ...props.failure?.(error, wallet),
      attempt: tried,
      fallback: serverMessage(error, messages().somethingWentWrong),
    };
  }

  function choose(id: string): void {
    const wallet = find(id);
    if (wallet === undefined || !wallet.available || running() !== undefined) return;
    setFailed(undefined);
    setDone(false);
    if (chosen() === undefined && body !== undefined) {
      setHeld(Math.min(body.offsetHeight, 340));
    }
    setChosen(id);
    if (wallet.accounts !== undefined) {
      setListing(true);
      return;
    }
    void attempt({ wallet: id });
  }

  async function attempt(next: Attempt): Promise<void> {
    const wallet = find(next.wallet);
    if (wallet === undefined || running() !== undefined) return;
    setFailed(undefined);
    setListing(false);
    setChosen(next.wallet);
    setRunning(next);
    try {
      if (next.account === null) await props.createAccount?.(next.wallet);
      else await props.connect(next.wallet, next.account);
      if (running() !== next) return;
      setDone(true);
      const hold = props.successHold ?? 700;
      if (hold <= 0) props.onOpenChange(false);
      else closing = setTimeout(() => props.onOpenChange(false), hold);
    } catch (error) {
      if (running() === next) setFailed(read(error, wallet, next));
    } finally {
      if (running() === next) setRunning(undefined);
    }
  }

  /** Stops the connection running and lets go of whatever it answers. */
  function cancel(): void {
    const now = running();
    if (now === undefined) return;
    setRunning(undefined);
    props.onCancel?.(now.wallet);
  }

  function back(): void {
    const wallet = find(chosen());
    const toAccounts = !listing() && wallet?.accounts !== undefined && !done();
    cancel();
    setFailed(undefined);
    props.onBack?.();
    if (toAccounts) {
      setListing(true);
      return;
    }
    setListing(false);
    setChosen(undefined);
  }

  function state(): StageState {
    if (done()) return "done";
    const failure = failed();
    if (failure === undefined) return "opening";
    return failure.kind === "rejected" ? "rejected" : "failed";
  }

  function title(wallet: WalletOption): string {
    if (done()) return messages().walletConnected;
    const failure = failed();
    if (failure === undefined) {
      return props.pairing === undefined
        ? messages().walletOpening(wallet.name)
        : messages().walletScan(wallet.name);
    }
    if (failure.title !== undefined) return failure.title;
    if (failure.kind === "rejected") return messages().walletRejected;
    if (failure.kind === "network") return messages().walletWrongNetworkIn(wallet.name);
    if (failure.kind === "locked") return messages().walletLocked(wallet.name);
    return messages().walletFailed(wallet.name);
  }

  function said(wallet: WalletOption): Child {
    if (done()) return wallet.name;
    const failure = failed();
    if (failure === undefined) {
      return props.pairing === undefined
        ? messages().walletConfirm(wallet.name)
        : messages().walletScanDetail(wallet.name);
    }
    if (failure.detail !== undefined) return failure.detail;
    if (failure.kind === "rejected") return messages().walletRejectedDetail(wallet.name);
    if (failure.kind === "locked") return messages().walletLockedDetail(wallet.name);
    return failure.fallback;
  }

  function alternative(): WalletOption | undefined {
    const other = find(failed()?.alternative);
    return other?.available === true && other.id !== chosen() ? other : undefined;
  }

  function tagOf(wallet: WalletOption): Child {
    if (wallet.connected === true) {
      return (
        <span class={cls().connected}>
          <span class={cls().connectedDot} aria-hidden="true" />
          {messages().walletConnected}
        </span>
      );
    }
    if (wallet.recent === true) {
      return <span class={arc(cls().tag, cls().accent)}>{messages().walletRecent}</span>;
    }
    return wallet.tag === undefined ? undefined : <span class={cls().tag}>{wallet.tag}</span>;
  }

  function wallets(): Child {
    return (
      <Switch>
        <Match when={props.wallets === undefined}>
          <div
            class={arc(layout.column, cls().list)}
            role="status"
            aria-label={messages().walletSearching}
          >
            <For each={[0, 1, 2]}>
              {() => (
                <div class={cls().waiting}>
                  <Skeleton class={cls().waitingIcon} />
                  <Skeleton class={cls().waitingLine} />
                </div>
              )}
            </For>
          </div>
        </Match>
        <Match when={(props.wallets?.length ?? 0) === 0}>
          <div class={cls().empty} data-slot="connect-dialog-empty">
            <span class={cls().emptyIcon} aria-hidden="true">
              <WalletMinimal />
            </span>
            <p class={cls().title}>{messages().walletNone}</p>
            <p class={cls().said}>{messages().walletNoneDetail}</p>
          </div>
        </Match>
        <Match when={true}>
          <Show when={ready().length > 0}>
            <List
              class={cls().list}
              aria-label={messages().walletConnectHeading}
              items={ready()}
              getKey={(wallet) => wallet.id}
              getTextValue={(wallet) => wallet.name}
              onAction={(key) => choose(String(key))}
              divided={false}
              classes={{ row: cls().row }}
            >
              {(wallet) => (
                <>
                  <WalletIcon name={wallet.name} icon={wallet.icon} />
                  <span class={cls().lines}>
                    <span class={cls().name}>{wallet.name}</span>
                    <Show when={wallet.description !== undefined}>
                      <span class={cls().detail}>{wallet.description}</span>
                    </Show>
                  </span>
                  {tagOf(wallet)}
                  <span class={cls().chevron} aria-hidden="true">
                    <ChevronRight />
                  </span>
                </>
              )}
            </List>
          </Show>
          <Show when={missing().length > 0}>
            <section class={cls().more} aria-label={messages().walletMore}>
              <h3 class={cls().section}>{messages().walletMore}</h3>
              <For each={missing()}>
                {(wallet: WalletOption) => (
                  <div class={cls().missing} data-slot="connect-dialog-missing">
                    <WalletIcon class={cls().dim} name={wallet.name} icon={wallet.icon} />
                    <span class={arc(cls().lines, cls().dim)}>
                      <span class={cls().name}>{wallet.name}</span>
                      <Show when={wallet.description !== undefined}>
                        <span class={cls().detail}>{wallet.description}</span>
                      </Show>
                    </span>
                    <Show
                      when={wallet.installUrl}
                      fallback={<span class={cls().tag}>{messages().walletNotInstalled}</span>}
                    >
                      {(url: () => string) => (
                        <Button
                          size="sm"
                          variant="outline"
                          href={url()}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${messages().walletGet} ${wallet.name}`}
                        >
                          {messages().walletGet}
                          <ArrowUpRight aria-hidden="true" />
                        </Button>
                      )}
                    </Show>
                  </div>
                )}
              </For>
            </section>
          </Show>
        </Match>
      </Switch>
    );
  }

  function accounts(wallet: () => WalletOption): Child {
    function fresh(): string {
      const own = wallet().newAccount;
      return typeof own === "string" ? own : messages().walletNewAccount;
    }
    function rows(): readonly (WalletAccount | null)[] {
      const own = wallet().newAccount;
      const offered = props.createAccount !== undefined && own !== undefined && own !== false;
      return [...(wallet().accounts ?? []), ...(offered ? [null] : [])];
    }
    function key(account: WalletAccount | null): string {
      return account === null ? "new" : `account:${account.id}`;
    }
    return (
      <List
        class={cls().list}
        aria-label={messages().walletChooseAccount}
        items={rows()}
        getKey={key}
        getTextValue={(account) => account?.name ?? fresh()}
        onAction={(id) => {
          const picked = String(id);
          void attempt({
            wallet: wallet().id,
            account: picked === "new" ? null : picked.slice("account:".length),
          });
        }}
        divided={false}
        classes={{ row: cls().row }}
      >
        {(account) =>
          account === null ? (
            <>
              <span class={cls().create} aria-hidden="true">
                <Plus />
              </span>
              <span class={cls().lines}>
                <span class={cls().name}>{fresh()}</span>
              </span>
            </>
          ) : (
            <AccountRow
              account={account}
              end={
                account.active === true ? (
                  <span class={cls().connected}>
                    <span class={cls().connectedDot} aria-hidden="true" />
                    {messages().walletConnected}
                  </span>
                ) : undefined
              }
            />
          )
        }
      </List>
    );
  }

  function stage(wallet: () => WalletOption): Child {
    return (
      <div class={cls().stage} data-slot="connect-dialog-stage" data-state={state()}>
        <Show
          when={failed() === undefined && !done() ? props.pairing : undefined}
          fallback={
            <div class={cls().ringed} data-state={state()}>
              <svg class={cls().ring} viewBox="0 0 100 100" aria-hidden="true">
                <rect x="2" y="2" width="96" height="96" rx="32" pathLength={100} />
                <rect x="2" y="2" width="96" height="96" rx="32" pathLength={100} />
              </svg>
              <WalletIcon name={wallet().name} icon={wallet().icon} size="xl" />
              <Show when={state() !== "opening"}>
                <span class={cls().badge} aria-hidden="true">
                  <Switch>
                    <Match when={state() === "done"}>
                      <Check />
                    </Match>
                    <Match when={state() === "rejected"}>
                      <X />
                    </Match>
                    <Match when={true}>
                      <TriangleAlert />
                    </Match>
                  </Switch>
                </span>
              </Show>
            </div>
          }
        >
          {(pairing: () => WalletPairing) => (
            <div class={cls().code}>
              <QrCode
                value={pairing().uri}
                size={196}
                level="H"
                label={messages().walletScan(wallet().name)}
                classes={{ frame: cls().codeFrame }}
              />
              <span class={cls().codeMark}>
                <WalletIcon name={wallet().name} icon={wallet().icon} size="sm" />
              </span>
            </div>
          )}
        </Show>
        <div class={cls().words} role="status">
          <p class={cls().title}>{title(wallet())}</p>
          <p class={cls().said}>{said(wallet())}</p>
        </div>
        <Switch>
          <Match when={done()}>{undefined}</Match>
          <Match when={failed()}>
            {(failure: () => Failed) => (
              <div class={cls().actions}>
                <Button onPress={() => void attempt(failure().attempt)}>
                  {messages().walletTryAgain}
                </Button>
                <Show when={alternative()}>
                  {(other: () => WalletOption) => (
                    <Button variant="outline" onPress={() => choose(other().id)}>
                      {messages().walletUse(other().name)}
                    </Button>
                  )}
                </Show>
              </div>
            )}
          </Match>
          <Match when={props.pairing}>
            {(pairing: () => WalletPairing) => (
              <>
                <div class={cls().actions}>
                  <Show when={pairing().openUrl !== false}>
                    <Button href={(pairing().openUrl as string | undefined) ?? pairing().uri}>
                      {messages().walletOpenApp(wallet().name)}
                      <ArrowUpRight aria-hidden="true" />
                    </Button>
                  </Show>
                  <CopyButton value={pairing().uri} variant="outline" size="default">
                    {messages().walletCopyLink}
                  </CopyButton>
                </div>
                <span class={cls().status}>
                  <Spinner aria-hidden="true" />
                  {messages().walletWaiting(wallet().name)}
                </span>
              </>
            )}
          </Match>
          <Match when={props.onCancel !== undefined}>
            <div class={cls().actions}>
              <Button variant="ghost" onPress={back}>
                {messages().cancel}
              </Button>
            </div>
          </Match>
        </Switch>
      </div>
    );
  }

  function heading(): Child {
    const wallet = find(chosen());
    if (wallet !== undefined) return wallet.name;
    return props.heading ?? messages().walletConnectHeading;
  }

  function description(): Child {
    if (find(chosen()) === undefined) return props.description;
    return listing() ? messages().walletChooseAccount : undefined;
  }

  return (
    <ResponsiveOverlay
      open={props.open}
      onOpenChange={props.onOpenChange}
      heading={heading()}
      leading={
        find(chosen()) === undefined || done() ? undefined : (
          <IconButton label={messages().goBack} variant="ghost" size="xs" onPress={back}>
            <ArrowLeft />
          </IconButton>
        )
      }
      description={description()}
      class={arc(props.class, props.className)}
      footer={
        find(chosen()) === undefined && !foot.isEmpty() ? (
          <div class={cls().foot}>{foot()}</div>
        ) : undefined
      }
    >
      <div
        class={cls().body}
        data-slot="connect-dialog"
        style={{ "min-block-size": held() === undefined ? undefined : `${String(held())}px` }}
        ref={(element: HTMLElement) => {
          body = element;
        }}
      >
        <Show
          when={find(chosen())}
          fallback={
            <div class={cls().view} data-view="wallets">
              {wallets()}
            </div>
          }
        >
          {(wallet: () => WalletOption) => (
            <Show
              when={listing()}
              fallback={
                <div class={cls().view} data-view="wallet">
                  {stage(wallet)}
                </div>
              }
            >
              <div class={cls().view} data-view="accounts">
                {accounts(wallet)}
              </div>
            </Show>
          )}
        </Show>
      </div>
    </ResponsiveOverlay>
  );
}
