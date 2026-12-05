import { type Child, Show, children, createEffect, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { ArrowLeft } from "@barqjs/lucide/icons/arrow-left";
import { ArrowUpRight } from "@barqjs/lucide/icons/arrow-up-right";
import { RefreshCw } from "@barqjs/lucide/icons/refresh-cw";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { Spinner } from "@barqjs/ui/spinner";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { fg, gap, layout, place, type } from "../style/index.ts";
import type { Tone } from "../theme/tokens.ts";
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
    body: arc(layout.column, gap[4]),
    searching: arc(layout.row, gap[2], type.body, fg.muted),
    icon: arc(layout.centre, place.fill, { "& > svg": { inlineSize: "100%", blockSize: "100%" } }),
    back: arc(layout.selfStart),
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
  /** Connects one; the picker closes once it resolves, and shows why once it rejects. */
  connect: (id: string) => Promise<unknown>;
  /** Puts a failure in words; left out, the error's own message under "Could not connect to …". */
  failure?: (error: unknown, provider: ProviderOption) => ProviderFailure;
  /** Stops a connection while it runs, for a provider that can be stopped. */
  onCancel?: (id: string) => void;
  /** In place of the list, with a way back to it: a pairing code to scan. */
  detail?: Child;
  onBack?: () => void;
  /** Along the foot: what signing here means, a link to learn more. */
  footer?: Child;
}

interface Failed extends ProviderFailure {
  provider: ProviderOption;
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
  const [connecting, setConnecting] = createSignal<string | undefined>(undefined, {
    ownedWrite: true,
  });
  const [failed, setFailed] = createSignal<Failed | undefined>(undefined, { ownedWrite: true });
  function cls(): Slots {
    return parts(providerPickerStyles(), props.classes);
  }
  // Resolved here: a detail written conditionally reaches the picker as one part either way.
  const detail = children(() => props.detail);

  createEffect(
    () => props.open,
    (open) => {
      if (open) setFailed(undefined);
    },
  );

  function available(): ProviderOption[] {
    return (props.providers ?? []).filter((one) => one.available);
  }
  function missing(): ProviderOption[] {
    return (props.providers ?? []).filter((one) => !one.available);
  }

  function described(error: unknown, provider: ProviderOption): Failed {
    const own = props.failure?.(error, provider);
    return {
      provider,
      ...(own ?? {
        title: messages().providerFailed(provider.name),
        detail: serverMessage(error, messages().somethingWentWrong),
      }),
    };
  }

  async function choose(id: string): Promise<void> {
    const provider = props.providers?.find((one) => one.id === id);
    if (provider === undefined || !provider.available || connecting() !== undefined) return;
    setFailed(undefined);
    setConnecting(id);
    try {
      await props.connect(id);
      props.onOpenChange(false);
    } catch (error) {
      setFailed(described(error, provider));
    } finally {
      setConnecting(undefined);
    }
  }

  function icon(provider: ProviderOption): Child {
    return provider.icon === undefined ? undefined : (
      <span class={cls().icon}>{provider.icon}</span>
    );
  }

  function state(provider: ProviderOption): Child {
    if (connecting() === provider.id) {
      return (
        <Status tone="info" pulse>
          {messages().providerConnecting}
        </Status>
      );
    }
    if (provider.connected === true)
      return <Status tone="success">{messages().providerConnected}</Status>;
    return <Status tone="success">{provider.readyLabel ?? messages().providerReady}</Status>;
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
              disabledKeys={connecting() === undefined ? [] : available().map((one) => one.id)}
              onAction={(key) => void choose(String(key))}
              section={() => ({ id: "available", label: messages().providerAvailable })}
            >
              {(provider) => (
                <ListItem
                  title={provider.name}
                  description={provider.description}
                  media={icon(provider)}
                  mediaVariant="image"
                  meta={state(provider)}
                  actions={
                    connecting() === provider.id && props.onCancel !== undefined ? (
                      <Button
                        size="xs"
                        variant="ghost"
                        onPress={() => props.onCancel?.(provider.id)}
                      >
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
              section={() => ({ id: "more", label: messages().providerMore })}
            >
              {(provider) => (
                <ListItem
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

  return (
    <ResponsiveOverlay
      open={props.open}
      onOpenChange={props.onOpenChange}
      heading={props.heading ?? messages().providerHeading}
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
                    onPress={() => void choose(failure().provider.id)}
                  >
                    <RefreshCw aria-hidden="true" />
                    {messages().retry}
                  </Button>
                  <Show when={alternative()}>
                    {(other: () => ProviderOption) => (
                      <Button
                        size="xs"
                        isDisabled={connecting() !== undefined}
                        onPress={() => void choose(other().id)}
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
        <Show when={!detail.isEmpty()} fallback={list()}>
          <Show when={props.onBack !== undefined}>
            <Button size="xs" variant="ghost" class={cls().back} onPress={() => props.onBack?.()}>
              <ArrowLeft aria-hidden="true" />
              {messages().goBack}
            </Button>
          </Show>
          {detail()}
        </Show>
      </div>
    </ResponsiveOverlay>
  );
}
