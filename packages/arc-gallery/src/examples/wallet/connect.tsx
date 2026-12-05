import { createSignal } from "@barqjs/core";
import { Button, Inline, Stack, Text } from "@barqjs/arc";
import { ConnectDialog, type ConnectFailure, type WalletPairing } from "@barqjs/arc-wallet";
import { ShieldCheck } from "@barqjs/lucide/icons/shield-check";

import { wallets } from "./data.tsx";

class Declined extends Error {}

export default function ConnectDemo() {
  const [open, setOpen] = createSignal(false);
  const [connected, setConnected] = createSignal<string | undefined>(undefined);
  const [pairing, setPairing] = createSignal<WalletPairing | undefined>(undefined);
  const found = wallets();
  let stop: (() => void) | undefined;

  function wait(ms: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      stop = () => {
        clearTimeout(timer);
        reject(new Declined("Stopped."));
      };
    });
  }

  async function connect(id: string, account?: string): Promise<void> {
    if (id === "mobile") {
      setPairing({ uri: "acme://pair?code=7Q4-K9D-2MX&relay=wss://relay.example.com" });
      try {
        await wait(8000);
      } finally {
        setPairing(undefined);
      }
    } else {
      await wait(1600);
    }
    if (id === "summit") throw new Error("The extension is on mainnet.");
    if (id === "orbit" && connected() === undefined) {
      setConnected("declined-once");
      throw new Declined("User rejected the request.");
    }
    const name = found.find((one) => one.id === id)?.name ?? id;
    setConnected(account === undefined ? name : `${name}, ${account}`);
  }

  function failure(error: unknown): ConnectFailure {
    if (error instanceof Declined) return { kind: "rejected" };
    return {
      kind: "network",
      detail: "It is on mainnet and this app uses testnet. Switch networks in the wallet.",
      alternative: "vault",
    };
  }

  return (
    <Stack gap={3}>
      <Inline gap={3} align="center">
        <Button onPress={() => setOpen(true)}>Connect wallet</Button>
        <Text as="span" size="sm" color="muted">
          {connected() === undefined || connected() === "declined-once"
            ? "Not connected"
            : `Connected to ${connected() ?? ""}`}
        </Text>
      </Inline>
      <Text as="p" size="sm" color="muted">
        Orbit declines the first time, Summit is on the wrong network and offers the vault, the
        vault lists its accounts, Acme Mobile pairs by a code.
      </Text>
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        description="Choose how to sign in to Acme Exchange."
        wallets={found.map((wallet) => ({
          ...wallet,
          connected: connected()?.startsWith(wallet.name) === true,
        }))}
        connect={connect}
        createAccount={async () => {
          await wait(900);
          setConnected("In-app vault, new account");
        }}
        failure={failure}
        onCancel={() => stop?.()}
        pairing={pairing()}
        footer={
          <>
            <ShieldCheck aria-hidden="true" />
            Connecting shares your address. Nothing moves without your approval.
          </>
        }
      />
    </Stack>
  );
}
