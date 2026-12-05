import { type Child, Show, children, createEffect, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ArrowLeft } from "@barqjs/lucide/icons/arrow-left";
import { ArrowUpRight } from "@barqjs/lucide/icons/arrow-up-right";
import { RefreshCw } from "@barqjs/lucide/icons/refresh-cw";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { Spinner } from "@barqjs/ui/spinner";
import { Plus } from "@barqjs/lucide/icons/plus";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { HashDisplay } from "./hash-display.tsx";
import { bg, edge, fg, gap, layout, place, space, type } from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
import { AccountAvatar } from "./account-avatar.tsx";
import { InlineAlert } from "./alert.tsx";
import { EmptyState } from "./empty-state.tsx";
import { List, ListItem } from "./item-list.tsx";
import { useArcMessages } from "./messages.ts";
import { ResponsiveOverlay } from "./responsive-overlay.tsx";
import { serverMessage } from "./server-message.ts";
import { Status } from "./status.tsx";
import * as english from "./english.ts";

const WORDS = {
  providerHeading: english.providerHeading,
  providerReady: english.providerReady,
  providerConnected: english.providerConnected,
  providerConnecting: english.providerConnecting,
  providerAvailable: english.providerAvailable,
  providerMore: english.providerMore,
  providerGet: english.providerGet,
  providerMissing: english.providerMissing,
  providerSearching: english.providerSearching,
  providerNone: english.providerNone,
  providerFailed: english.providerFailed,
  providerUse: english.providerUse,
  providerAccounts: english.providerAccounts,
  providerNewAccount: english.providerNewAccount,
  providerWaiting: english.providerWaiting,
  retry: english.retry,
  cancel: english.cancel,
  goBack: english.goBack,
  somethingWentWrong: english.somethingWentWrong,
};

/** A wallet, a signer or an identity provider the reader can connect. */
export interface ProviderOption {
  id: string;
  name: string;
  /** Under the name: what kind it is, where it runs. */
  description?: string;
  /** Its logo: an image, or an inline SVG. */
  icon?: Child;
  /** Found on this device and ready to connect; otherwise listed under More. */
  available: boolean;
  /** Where to get one that is not available. */
  installUrl?: string;
  /** The word for an available one in place of "Ready": "Installed". */
  readyLabel?: string;
  /** Connected now. */
  connected?: boolean;
  /**
   * The accounts it holds. Given, choosing the provider lists them, and the
   * account chosen there is the one connected.
   */
  accounts?: readonly ProviderAccount[];
  /**
   * Its accounts end with a row that makes a new one and connects it,
   * through the picker's `createAccount`: `true` for the default words, or
   * its own ("New in-app wallet").
   */
  newAccount?: boolean | string;
}

/** One account a provider holds, such as a vault's. */
export interface ProviderAccount {
  id: string;
  name: string;
  /** Shown short, and the seed of the avatar. */
  address?: string;
  /** Under the name when there is no address. */
  description?: string;
  /** The one connected now. */
  active?: boolean;
}

/** Why a connection failed, in the reader's words. */
export interface ProviderFailure {
  title: string;
  detail?: Child;
  /** @default "danger" */
  tone?: Tone;
  /** Another provider to offer beside Try again: the development wallet when the extension is on the wrong network. */
  alternative?: string;
}

export const providerPickerStyles = variants({
  slots: {
    body: arc(layout.column, gap[3]),
    // A group's name as every pane and picker names one, on the dialog's own
    // edge: a tinted band stopped short of the dialog's sides and started its
    // words on a second inset.
    section: arc(type.section, bg.transparent, edge.none, {
      position: "static",
      paddingInline: "0px",
      paddingBlock: space.x1,
    }),
    // A row's content from the dialog's edge to its edge, under the title.
    item: arc({ paddingInline: "0px" }),
    // The dot says how the wallet is; its word stays quiet beside it.
    state: arc(type.meta, type.normal),
    searching: arc(layout.row, gap[2], type.body, fg.muted),
    icon: arc(layout.centre, place.fill, { "& > svg": { inlineSize: "100%", blockSize: "100%" } }),
    back: arc(layout.selfStart),
    waiting: arc(layout.row, layout.between, gap[2]),
  },
});

type Slots = ReturnType<typeof providerPickerStyles>;

export interface ProviderPickerProps extends Customisable<Slots> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** @default "Connect a wallet" */
  heading?: Child;
  description?: Child;
  /** What was found, or `undefined` while it is still looking. */
  providers: readonly ProviderOption[] | undefined;
  /**
   * Connects a provider, with the account chosen when it lists accounts; the
   * picker closes once it resolves, and shows why once it rejects.
   */
  connect: (id: string, account?: string) => Promise<unknown>;
  /** Makes a new account in a provider whose `newAccount` asks for one, and connects it. */
  createAccount?: (id: string) => Promise<unknown>;
  /** Puts a failure in words; left out, the error's own message under "Could not connect to …". */
  failure?: (error: unknown, provider: ProviderOption) => ProviderFailure;
  /**
   * Stops a connection while it runs, for a provider that can be stopped.
   * Whatever the connection then answers is let go, so it shows no failure.
   */
  onCancel?: (id: string) => void;
  /**
   * In place of the list, with a way back to it: a pairing code to scan.
   * While a connection runs beside it, the picker says it is waiting, with
   * Cancel; Back stops that connection too.
   */
  detail?: Child;
  onBack?: () => void;
  /** Along the foot: what signing here means, a link to learn more. */
  footer?: Child;
}

interface Attempt {
  provider: string;
  /** The account chosen, or `null` for a new one. */
  account?: string | null;
}

interface Failed extends ProviderFailure {
  provider: ProviderOption;
  attempt: Attempt;
}

/**
 * The dialog that connects a wallet: the ones found on this device, ready
 * to connect, then the ones that are not with a link to get each. Choosing
 * one connects it, the row says so while it runs, and a failure says why
 * with Try again and, where the app offers one, another to use instead. A
 * provider that pairs through a code shows it in `detail`, with Back.
 *
 * ```tsx
 * <ProviderPicker
 *   open={open()}
 *   onOpenChange={setOpen}
 *   providers={found()}
 *   connect={(id) => registry.connect(id, network)}
 *   description="Choose a wallet to sign on development."
 * />
 * ```
 *
 * On a phone it is a sheet from the bottom.
 */
export function ProviderPicker(props: ProviderPickerProps) {
  const messages = useArcMessages(WORDS);
  const [connecting, setConnecting] = createSignal<Attempt | undefined>(undefined, {
    ownedWrite: true,
  });
  const [listing, setListing] = createSignal<string | undefined>(undefined, { ownedWrite: true });
  const [failed, setFailed] = createSignal<Failed | undefined>(undefined, { ownedWrite: true });
  function cls(): Slots {
    return parts(providerPickerStyles(), props.classes);
  }
  // Resolved here: a detail written conditionally reaches the picker as one part either way.
  const detail = children(() => props.detail);
  const heading = children(() => props.heading);

  createEffect(
    () => props.open,
    (open) => {
      if (!open) return;
      setFailed(undefined);
      setListing(undefined);
    },
  );

  function available(): ProviderOption[] {
    return (props.providers ?? []).filter((one) => one.available);
  }
  function missing(): ProviderOption[] {
    return (props.providers ?? []).filter((one) => !one.available);
  }

  function described(error: unknown, provider: ProviderOption, tried: Attempt): Failed {
    const own = props.failure?.(error, provider);
    return {
      provider,
      attempt: tried,
      ...(own ?? {
        title: messages().providerFailed(provider.name),
        detail: serverMessage(error, messages().somethingWentWrong),
      }),
    };
  }

  function find(id: string | undefined): ProviderOption | undefined {
    return id === undefined ? undefined : props.providers?.find((one) => one.id === id);
  }

  function choose(id: string): void {
    const provider = find(id);
    if (provider?.accounts !== undefined) {
      setFailed(undefined);
      setListing(provider.id);
      return;
    }
    void attempt({ provider: id });
  }

  async function attempt(next: Attempt): Promise<void> {
    const provider = find(next.provider);
    if (provider === undefined || !provider.available || connecting() !== undefined) return;
    setFailed(undefined);
    setConnecting(next);
    try {
      if (next.account === null) await props.createAccount?.(next.provider);
      else await props.connect(next.provider, next.account);
      if (connecting() === next) props.onOpenChange(false);
    } catch (error) {
      if (connecting() === next) setFailed(described(error, provider, next));
    } finally {
      if (connecting() === next) setConnecting(undefined);
    }
  }

  /** Stops the connection running and lets go of whatever it answers. */
  function cancel(): void {
    const now = connecting();
    if (now === undefined) return;
    setConnecting(undefined);
    props.onCancel?.(now.provider);
  }

  function back(): void {
    cancel();
    setFailed(undefined);
    props.onBack?.();
  }

  function connectingTo(provider: string, account?: string | null): boolean {
    const now = connecting();
    return now?.provider === provider && (account === undefined || now.account === account);
  }

  function icon(provider: ProviderOption): Child {
    return provider.icon === undefined ? undefined : (
      <span class={cls().icon}>{provider.icon}</span>
    );
  }

  function state(provider: ProviderOption): Child {
    if (connectingTo(provider.id)) {
      return (
        <Status tone="info" pulse classes={{ root: cls().state }}>
          {messages().providerConnecting}
        </Status>
      );
    }
    if (provider.connected === true)
      return (
        <Status tone="success" classes={{ root: cls().state }}>
          {messages().providerConnected}
        </Status>
      );
    return (
      <Status tone="success" classes={{ root: cls().state }}>
        {provider.readyLabel ?? messages().providerReady}
      </Status>
    );
  }

  function alternative(): ProviderOption | undefined {
    const id = failed()?.alternative;
    return id === undefined ? undefined : available().find((one) => one.id === id);
  }

  function list(): Child {
    return (
      <Show
        when={props.providers !== undefined}
        fallback={
          <p class={cls().searching} role="status">
            <Spinner />
            {messages().providerSearching}
          </p>
        }
      >
        <Show
          when={(props.providers?.length ?? 0) > 0}
          fallback={<EmptyState placement="section" heading={messages().providerNone} />}
        >
          <Show when={available().length > 0}>
            <List
              aria-label={messages().providerAvailable}
              items={available()}
              getKey={(provider) => provider.id}
              getTextValue={(provider) => provider.name}
              // Every row but the one connecting, whose Cancel has to stay pressable.
              disabledKeys={
                connecting() === undefined
                  ? []
                  : available()
                      .filter((one) => !connectingTo(one.id))
                      .map((one) => one.id)
              }
              onAction={(key) => choose(String(key))}
              classes={{ heading: cls().section }}
              section={() => ({ id: "available", label: messages().providerAvailable })}
            >
              {(provider) => (
                <ListItem
                  classes={{ item: cls().item }}
                  title={provider.name}
                  description={provider.description}
                  media={icon(provider)}
                  mediaVariant="image"
                  meta={state(provider)}
                  actions={
                    connectingTo(provider.id) && props.onCancel !== undefined ? (
                      <Button size="xs" variant="ghost" onPress={cancel}>
                        {messages().cancel}
                      </Button>
                    ) : undefined
                  }
                />
              )}
            </List>
          </Show>
          <Show when={missing().length > 0}>
            <List
              aria-label={messages().providerMore}
              items={missing()}
              getKey={(provider) => provider.id}
              getTextValue={(provider) => provider.name}
              classes={{ heading: cls().section }}
              section={() => ({ id: "more", label: messages().providerMore })}
            >
              {(provider) => (
                <ListItem
                  classes={{ item: cls().item }}
                  title={provider.name}
                  description={provider.description}
                  media={icon(provider)}
                  mediaVariant="image"
                  actions={
                    provider.installUrl === undefined ? (
                      <Badge variant="outline">{messages().providerMissing}</Badge>
                    ) : (
                      <Button
                        size="xs"
                        variant="outline"
                        href={provider.installUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${messages().providerGet} ${provider.name}`}
                      >
                        {messages().providerGet}
                        <ArrowUpRight aria-hidden="true" />
                      </Button>
                    )
                  }
                />
              )}
            </List>
          </Show>
        </Show>
      </Show>
    );
  }

  function accounts(provider: () => ProviderOption): Child {
    function newWords(): string {
      const fresh = provider().newAccount;
      return typeof fresh === "string" ? fresh : messages().providerNewAccount;
    }
    function key(account: ProviderAccount | null): string {
      return account === null ? "new" : `account:${account.id}`;
    }
    function rows(): readonly (ProviderAccount | null)[] {
      const fresh = provider().newAccount;
      const offered = props.createAccount !== undefined && fresh !== undefined && fresh !== false;
      return [...(provider().accounts ?? []), ...(offered ? [null] : [])];
    }
    return (
      <>
        <Button size="xs" variant="ghost" class={cls().back} onPress={() => setListing(undefined)}>
          <ArrowLeft aria-hidden="true" />
          {messages().goBack}
        </Button>
        <List
          aria-label={messages().providerAccounts(provider().name)}
          items={rows()}
          getKey={key}
          getTextValue={(account) => account?.name ?? newWords()}
          disabledKeys={connecting() === undefined ? [] : rows().map(key)}
          onAction={(id) => {
            const chosen = String(id);
            void attempt({
              provider: provider().id,
              account: chosen.startsWith("account:") ? chosen.slice("account:".length) : null,
            });
          }}
          classes={{ heading: cls().section }}
          section={() => ({ id: "accounts", label: messages().providerAccounts(provider().name) })}
        >
          {(account) =>
            account === null ? (
              <ListItem
                classes={{ item: cls().item }}
                title={newWords()}
                media={<Plus aria-hidden="true" />}
                meta={
                  connectingTo(provider().id, null) ? (
                    <Status tone="info" pulse classes={{ root: cls().state }}>
                      {messages().providerConnecting}
                    </Status>
                  ) : undefined
                }
              />
            ) : (
              <ListItem
                classes={{ item: cls().item }}
                title={account.name}
                description={
                  account.address === undefined ? (
                    account.description
                  ) : (
                    <HashDisplay value={account.address} chars={6} copyable={false} />
                  )
                }
                media={<AccountAvatar seed={account.address ?? account.id} />}
                mediaVariant="image"
                meta={
                  connectingTo(provider().id, account.id) ? (
                    <Status tone="info" pulse classes={{ root: cls().state }}>
                      {messages().providerConnecting}
                    </Status>
                  ) : account.active === true ? (
                    <Status tone="success" classes={{ root: cls().state }}>
                      {messages().providerConnected}
                    </Status>
                  ) : undefined
                }
              />
            )
          }
        </List>
      </>
    );
  }

  return (
    <ResponsiveOverlay
      open={props.open}
      onOpenChange={props.onOpenChange}
      heading={heading.isEmpty() ? messages().providerHeading : props.heading}
      description={props.description}
      class={arc(props.class, props.className)}
      footer={props.footer}
    >
      <div class={cls().body} data-slot="provider-picker">
        <Show when={failed()}>
          {(failure: () => Failed) => (
            <InlineAlert
              tone={failure().tone ?? "danger"}
              title={failure().title}
              onDismiss={() => setFailed(undefined)}
              actions={
                <>
                  <Button
                    size="xs"
                    variant="outline"
                    isDisabled={connecting() !== undefined}
                    onPress={() => void attempt(failure().attempt)}
                  >
                    <RefreshCw aria-hidden="true" />
                    {messages().retry}
                  </Button>
                  <Show when={alternative()}>
                    {(other: () => ProviderOption) => (
                      <Button
                        size="xs"
                        isDisabled={connecting() !== undefined}
                        onPress={() => choose(other().id)}
                      >
                        {messages().providerUse(other().name)}
                      </Button>
                    )}
                  </Show>
                </>
              }
            >
              {failure().detail}
            </InlineAlert>
          )}
        </Show>
        <Show
          when={!detail.isEmpty()}
          fallback={
            <Show when={find(listing())} fallback={list()}>
              {(provider: () => ProviderOption) => accounts(provider)}
            </Show>
          }
        >
          <Show when={props.onBack !== undefined}>
            <Button size="xs" variant="ghost" class={cls().back} onPress={back}>
              <ArrowLeft aria-hidden="true" />
              {messages().goBack}
            </Button>
          </Show>
          {detail()}
          <Show when={find(connecting()?.provider)}>
            {(provider: () => ProviderOption) => (
              <div class={cls().waiting} data-slot="provider-picker-waiting">
                <p class={cls().searching} role="status">
                  <Spinner />
                  {messages().providerWaiting(provider().name)}
                </p>
                <Show when={props.onCancel !== undefined}>
                  <Button size="xs" variant="ghost" onPress={cancel}>
                    {messages().cancel}
                  </Button>
                </Show>
              </div>
            )}
          </Show>
        </Show>
      </div>
    </ResponsiveOverlay>
  );
}
