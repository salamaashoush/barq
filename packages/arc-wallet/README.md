# @barqjs/arc-wallet

Wallet UI for `@barqjs/arc`: `ConnectButton`, `ConnectDialog`, `AccountMenu`, `AccountPanel`, `AccountRow`, `TokenAmount`, `AddressChip`, `WalletIcon`, `TransferSummary`, `ConnectNote`, and a themed shadow-root island for pages of any framework.

The parts know nothing of a chain. A wallet is a name, an icon and whether it is on this device; an account is a name, an address and what it holds. An SDK maps its registry onto them and adds its own words and logos, so two chains' wallet buttons are the same button.

## Installation

```bash
bun add @barqjs/arc-wallet
# or
npm install @barqjs/arc-wallet
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/aria @barqjs/core @barqjs/css @barqjs/lucide @barqjs/primitives @barqjs/ui @barqjs/web
```

## Quick Start

```tsx
import { Show, createSignal } from "@barqjs/core";
import { AccountMenu, ConnectButton, ConnectDialog, connectFailureKind } from "@barqjs/arc-wallet";

function Wallet() {
  const [open, setOpen] = createSignal(false);
  return (
    <>
      <Show when={session()} fallback={<ConnectButton onPress={() => setOpen(true)} />}>
        {(connected) => (
          <AccountMenu
            account={{ id: connected().address, name: connected().name, address: connected().address }}
            wallet={{ name: connected().wallet, icon: connected().icon }}
            network={connected().network}
            expectedNetwork="testnet"
            balances={[{ id: "coin", label: "COIN", value: connected().balance }]}
            onSwitchWallet={() => setOpen(true)}
            onDisconnect={disconnect}
          />
        )}
      </Show>
      <ConnectDialog
        open={open()}
        onOpenChange={setOpen}
        wallets={found()}
        connect={(id) => connect(id)}
        failure={(error) => ({ kind: connectFailureKind(error) })}
      />
    </>
  );
}
```

## What each part is

- **`ConnectDialog`** lists the wallets on this device, the one connected last time first, then the ones to get. Choosing one turns the dialog to that wallet: what to do in it, then the answer in the same place (connected, declined, wrong network, locked), each with Try again and, where the app names one, another wallet to use. A wallet that holds accounts lists them first, and one that pairs across devices shows its code to scan.
- **`ConnectButton`** is the button before a wallet is connected.
- **`AccountMenu`** is the connected account as a button, which opens **`AccountPanel`**: the account and where it signs, its balance large with the digits past the point quieter, things to do with it, what else it holds (one of them against a cap, as a gauge), its other addresses to copy, the wallet's other accounts, Switch wallet and Disconnect. On another network than the app's the button says so before it is opened. A popover on a wide screen, a sheet on a phone.
- **`TokenAmount`** writes a decimal's text exactly whatever its length, grouped by the reader's locale, with the exact amount as its title.
- **`AddressChip`** and **`shortAddress`** cut an address one way everywhere: its prefix whole (`k:`, `mn_addr_preprod1`), a few characters, an ellipsis, its last four. The chip copies the whole address when pressed.
- **`TransferSummary`** is the `hero` of `@barqjs/arc`'s `requestApproval`: the amount and who receives it.

## Theming

Every part reads arc's tokens, so it takes the theme of the page it is on. For a page that is not barq's, mount it in an island with a theme of its own:

```ts
import { mountIsland, zincTheme, indigoTheme } from "@barqjs/arc";
import { walletIsland } from "@barqjs/arc-wallet";

mountIsland(slot, props, view, walletIsland({
  styles: compiledCss,
  theme: () => ({ mode: "dark", base: zincTheme, accent: indigoTheme, radius: "lg" }),
}));
```

`WalletTheme` is the choices a brand makes: `mode`, `base`, `accent`, `accentColor`, `radius`, `density`, `fontFamily`, `monoFontFamily`, `numericFontFamily`, and any token by name under `tokens`. The page styles the island's `trigger`, `popover`, `dialog` and `footer` through `::part()`.

Each component also takes arc's customisation contract: `class`, a class per part in `classes`, a `data-slot` on every part, and its styles exported as a `variants` function.
