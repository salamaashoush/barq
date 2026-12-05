import { For, createSignal, onSettled } from "@barqjs/core";
import {
  Inline,
  Stack,
  Text,
  emeraldTheme,
  indigoTheme,
  mountIsland,
  neutralTheme,
  zincTheme,
} from "@barqjs/arc";
import {
  AccountMenu,
  ConnectButton,
  ConnectDialog,
  type WalletTheme,
  walletIsland,
} from "@barqjs/arc-wallet";

import { ACCOUNTS, wallets } from "./data.tsx";

interface Look {
  name: string;
  theme: WalletTheme;
}

const LOOKS: Look[] = [
  { name: "Neutral, following the page", theme: { base: neutralTheme } },
  {
    name: "Dark indigo, tight corners",
    theme: {
      mode: "dark",
      base: zincTheme,
      accent: indigoTheme,
      radius: "md",
      tokens: { dark: { background: "#0a0c14", popover: "#101320", card: "#101320" } },
    },
  },
  {
    name: "Light emerald, round, a serif for figures",
    theme: {
      mode: "light",
      base: neutralTheme,
      accent: emeraldTheme,
      radius: "full",
      numericFontFamily: "ui-serif, Georgia, serif",
    },
  },
];

interface WidgetProps {
  theme: WalletTheme;
}

function Widget() {
  const [open, setOpen] = createSignal(false);
  const [connected, setConnected] = createSignal(true);
  const found = wallets();
  return (
    <>
      {connected() ? (
        <AccountMenu
          align="start"
          account={ACCOUNTS[0] ?? { id: "alice", name: "alice" }}
          wallet={{ name: found[0]?.name ?? "", icon: found[0]?.icon }}
          network="Testnet"
          balances={[{ id: "acme", label: "ACME", value: "1250.5" }]}
          accounts={ACCOUNTS}
          onSwitchWallet={() => setOpen(true)}
          onDisconnect={() => setConnected(false)}
        />
      ) : (
        <ConnectButton onPress={() => setOpen(true)} />
      )}
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        wallets={found}
        connect={async () => {
          await new Promise((resolve) => setTimeout(resolve, 900));
          setConnected(true);
        }}
      />
    </>
  );
}

function Island(props: Look) {
  let host: HTMLDivElement | undefined;
  // Mounted after this render settles: an island renders a tree of its own.
  onSettled(() => {
    let island: (() => void) | undefined;
    let gone = false;
    queueMicrotask(() => {
      if (gone || host === undefined) return;
      island = mountIsland<WidgetProps>(
        host,
        { theme: props.theme },
        () => <Widget />,
        walletIsland({ theme: (given) => given.theme }),
      );
    });
    return () => {
      gone = true;
      island?.();
    };
  });
  return (
    <Stack gap={2}>
      <Text as="span" size="xs" color="muted">
        {props.name}
      </Text>
      <div
        data-look={props.name}
        ref={(element: HTMLDivElement) => {
          host = element;
        }}
      />
    </Stack>
  );
}

export default function ThemesDemo() {
  return (
    <Inline gap={8} align="start" wrap>
      <For each={LOOKS}>{(look: Look) => <Island name={look.name} theme={look.theme} />}</For>
    </Inline>
  );
}
