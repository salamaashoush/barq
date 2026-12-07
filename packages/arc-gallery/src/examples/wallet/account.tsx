import { createSignal } from "@barqjs/core";
import { Inline, Stack, Text, toast } from "@barqjs/arc";
import { AccountMenu, ConnectButton } from "@barqjs/arc-wallet";
import { ArrowDownLeft } from "@barqjs/lucide/icons/arrow-down-left";
import { ArrowUpRight } from "@barqjs/lucide/icons/arrow-up-right";
import { ExternalLink } from "@barqjs/lucide/icons/external-link";
import { HandCoins } from "@barqjs/lucide/icons/hand-coins";

import type { WalletAccount } from "@barqjs/arc-wallet";

import { ACCOUNTS, wallets } from "./data.tsx";

export default function AccountDemo() {
  const [active, setActive] = createSignal("alice");
  const [pending, setPending] = createSignal(false);
  const [ORBIT, SUMMIT] = wallets();

  function account(): WalletAccount {
    return ACCOUNTS.find((one) => one.id === active()) ?? { id: "alice", name: "alice" };
  }

  return (
    <Stack gap={5}>
      <Stack gap={2}>
        <Text as="span" size="xs" color="muted">
          Before a wallet is connected, and while one is on its way
        </Text>
        <Inline gap={3} align="center">
          <ConnectButton
            pending={pending()}
            onPress={() => {
              setPending(true);
              setTimeout(() => setPending(false), 1800);
            }}
          />
          <ConnectButton variant="outline" size="sm" onPress={() => toast("Connect")}>
            Sign in
          </ConnectButton>
        </Inline>
      </Stack>

      <Stack gap={2}>
        <Text as="span" size="xs" color="muted">
          One token over many chains, with other accounts to switch to
        </Text>
        <Inline gap={3} align="center">
          <AccountMenu
            align="start"
            account={account()}
            wallet={{ name: ORBIT?.name ?? "", icon: ORBIT?.icon }}
            network="Testnet"
            expectedNetwork="Testnet"
            balances={[
              {
                id: "acme",
                label: "ACME",
                value: account().balance,
                detail: "Across 20 chains · 20.00 on chain 0",
              },
            ]}
            actions={[
              { id: "send", label: "Send", icon: <ArrowUpRight />, onPress: () => toast("Send") },
              {
                id: "receive",
                label: "Receive",
                icon: <ArrowDownLeft />,
                onPress: () => toast("Receive"),
              },
              { id: "fund", label: "Fund", icon: <HandCoins />, onPress: () => toast("Fund") },
              {
                id: "explorer",
                label: "Explorer",
                icon: <ExternalLink />,
                href: "https://example.com/explorer",
              },
            ]}
            accounts={ACCOUNTS}
            onSelectAccount={setActive}
            onSwitchWallet={() => toast("Switch wallet")}
            onDisconnect={() => toast("Disconnected")}
          />
        </Inline>
      </Stack>

      <Stack gap={2}>
        <Text as="span" size="xs" color="muted">
          Two tokens, one of them a gauge, and three addresses
        </Text>
        <Inline gap={3} align="center">
          <AccountMenu
            align="start"
            account={{
              id: "main",
              name: "Main account",
              address: "mn_addr_preprod1qx9f2m4k8s7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c930c1de65",
            }}
            wallet={{ name: SUMMIT?.name ?? "", icon: SUMMIT?.icon }}
            network="Preprod"
            balances={[
              { id: "night", label: "NIGHT", value: "1000000" },
              {
                id: "dust",
                label: "DUST",
                value: "7420.5",
                cap: "10000",
                detail: "Refilling",
                minimumFractionDigits: 2,
              },
              { id: "usdm", label: "USDM", tag: "Shielded", value: "250.75" },
            ]}
            addresses={[
              {
                id: "shielded",
                label: "Shielded",
                address:
                  "mn_shield-addr_preprod1q8f2m4k8s7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a79af2",
              },
              {
                id: "dust",
                label: "DUST",
                address: "mn_dust_preprod1w7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f677c0",
              },
            ]}
            onSwitchWallet={() => toast("Switch wallet")}
            onDisconnect={() => toast("Disconnected")}
          />
        </Inline>
      </Stack>

      <Stack gap={2}>
        <Text as="span" size="xs" color="muted">
          The wallet is on another network than the app
        </Text>
        <Inline gap={3} align="center">
          <AccountMenu
            align="start"
            account={ACCOUNTS[1] ?? { id: "bob", name: "bob" }}
            wallet={{ name: SUMMIT?.name ?? "", icon: SUMMIT?.icon }}
            network="Mainnet"
            expectedNetwork="Testnet"
            balances={[{ id: "acme", label: "ACME", value: "20" }]}
            onSwitchWallet={() => toast("Switch wallet")}
            onDisconnect={() => toast("Disconnected")}
          />
        </Inline>
      </Stack>
    </Stack>
  );
}
