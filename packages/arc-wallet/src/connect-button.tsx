import { type Child, Show, children } from "@barqjs/core";
import { Wallet } from "@barqjs/lucide/icons/wallet";
import { Button, type ButtonSize, type ButtonVariant } from "@barqjs/ui/button";
import { Spinner } from "@barqjs/ui/spinner";

import { useArcMessages } from "@barqjs/arc";
import * as english from "@barqjs/arc/english";

const WORDS = {
  walletConnect: english.walletConnect,
  walletConnecting: english.walletConnecting,
};

export interface ConnectButtonProps {
  onPress: () => void;
  /** A connection is on its way: it says so and cannot be pressed again. @default false */
  pending?: boolean;
  /** @default "Connect wallet" */
  children?: Child;
  /** Before the words, or `false` for none. @default a wallet */
  icon?: Child | false;
  /** @default "default" */
  variant?: ButtonVariant;
  /** @default "default" */
  size?: ButtonSize;
  class?: string;
}

/**
 * The button an app shows before a wallet is connected. Its place is taken
 * by `AccountMenu` once one is.
 *
 * ```tsx
 * <ConnectButton onPress={() => setOpen(true)} pending={status() === "connecting"} />
 * ```
 */
export function ConnectButton(props: ConnectButtonProps) {
  const messages = useArcMessages(WORDS);
  const words = children(() => props.children);
  const icon = children(() => (props.icon === false ? undefined : props.icon));
  return (
    <Button
      variant={props.variant}
      size={props.size}
      class={props.class}
      data-slot="wallet-connect"
      data-wallet="connect"
      isDisabled={props.pending === true}
      onPress={() => props.onPress()}
    >
      <Show
        when={props.pending !== true}
        fallback={
          <>
            <Spinner aria-hidden="true" />
            {messages().walletConnecting}
          </>
        }
      >
        <Show when={props.icon !== false}>
          <Show when={!icon.isEmpty()} fallback={<Wallet aria-hidden="true" />}>
            {icon()}
          </Show>
        </Show>
        <Show when={!words.isEmpty()} fallback={messages().walletConnect}>
          {words()}
        </Show>
      </Show>
    </Button>
  );
}
