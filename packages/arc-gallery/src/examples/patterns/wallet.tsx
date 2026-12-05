import { createSignal } from "@barqjs/core";
import {
  AccountCard,
  Badge,
  Button,
  type ContextOption,
  ContextPicker,
  Inline,
  type ProviderOption,
  ProviderPicker,
  Stack,
  Text,
  ValueInspector,
  AccountAvatar,
  requestApproval,
  toast,
} from "@barqjs/arc";
import { LogOut } from "@barqjs/lucide/icons/log-out";
import { Send } from "@barqjs/lucide/icons/send";

const ACCOUNTS = [
  {
    name: "alice",
    address: "k:3f9a1c0e8b7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0",
    balance: "1250.5",
  },
  {
    name: "bob",
    address: "k:8c1e4b7a0d3f6c9e2b5a8d1f4c7e0b3a6d9f2c5e8b1a4d7f0c3e6b9a2d5f8c1e4",
    balance: "20",
  },
  {
    name: "treasury",
    address: "w:Ue7SSh2gfvDXsb2wPp5JTdW2PCo9bPbZk9vjYxPbeLEo:keys-all",
    balance: "98765432.125",
  },
];

const PROVIDERS: ProviderOption[] = [
  { id: "builtin", name: "Built-in wallet", description: "Signs in this page", available: true },
  {
    id: "vault",
    name: "In-app vault",
    description: "Keys sealed in this browser",
    available: true,
    newAccount: "New in-app wallet",
  },
  {
    id: "mobile",
    name: "Acme mobile",
    description: "Scan a code with the phone app",
    available: true,
  },
  {
    id: "extension",
    name: "Acme extension",
    description: "Browser extension",
    available: true,
    readyLabel: "Installed",
  },
  {
    id: "desktop",
    name: "Acme desktop",
    description: "Desktop app",
    available: false,
    installUrl: "https://example.com/desktop",
  },
];

export default function WalletDemo() {
  const [connecting, setConnecting] = createSignal(false);
  const [connected, setConnected] = createSignal<string | undefined>(undefined);
  const [active, setActive] = createSignal(ACCOUNTS[0]);
  const [answer, setAnswer] = createSignal<string>("");
  const [vault, setVault] = createSignal(["alice", "bob"]);
  const [pairing, setPairing] = createSignal<string | undefined>(undefined);
  let stopPairing: (() => void) | undefined;

  function providers(): ProviderOption[] {
    return PROVIDERS.map((provider) =>
      provider.id === "vault"
        ? {
            ...provider,
            accounts: vault().map((name) => ({
              id: name,
              name,
              address: ACCOUNTS.find((account) => account.name === name)?.address,
              description: "Not used yet",
              active: connected() === `In-app vault, ${name}`,
            })),
          }
        : provider,
    );
  }

  function options(): ContextOption[] {
    return ACCOUNTS.map((account) => ({
      id: account.name,
      label: account.name,
      description: `${account.address.slice(0, 10)}…${account.address.slice(-6)}`,
      icon: <AccountAvatar seed={account.address} size="sm" />,
      meta: `${account.balance} ACME`,
      keywords: [account.address],
    }));
  }

  async function sign(): Promise<void> {
    const [included, setIncluded] = createSignal(true);
    const approved = await requestApproval({
      title: "Sign a transaction",
      requester: { name: "Acme Exchange", origin: "https://exchange.example.com" },
      summary: "asks for your signature on the test network.",
      facts: [
        { id: "network", term: "Network", details: "testnet" },
        { id: "fee", term: "Most it can cost", details: "0.0003 ACME" },
      ],
      groups: [
        {
          id: "tx",
          title: "Transfer on chain 0",
          subtitle: "Hash 6Cq3…Xa9w",
          selected: included(),
          onSelectedChange: setIncluded,
          facts: [{ id: "sender", term: "Sender, who pays the fee", details: active()?.name }],
          items: [
            { id: "gas", label: "(acme.GAS)", mono: true, detail: active()?.name },
            {
              id: "transfer",
              label: `(acme.TRANSFER "${active()?.name ?? ""}" "bob" 1.0)`,
              mono: true,
              detail: active()?.name,
            },
          ],
          content: (
            <ValueInspector
              aria-label="Message data"
              name="data"
              value={{
                kind: "object",
                entries: [{ key: "memo", value: { kind: "string", value: "rent" } }],
              }}
            />
          ),
        },
      ],
      approveLabel: "Sign",
      denyLabel: "Reject",
    });
    setAnswer(approved ? "Signed" : "Rejected");
  }

  return (
    <Stack gap={6}>
      <Inline gap={3} align="center">
        <Button onPress={() => setConnecting(true)}>Connect a wallet</Button>
        <Text as="span" size="sm" color="muted">
          {connected() === undefined ? "Not connected" : `Connected to ${connected() ?? ""}`}
        </Text>
      </Inline>
      <ProviderPicker
        open={connecting()}
        onOpenChange={setConnecting}
        providers={providers()}
        description="Choose a wallet to sign on the test network."
        connect={async (id, account) => {
          if (id === "mobile") {
            setPairing("acme:pair?code=7Q4-K9D");
            await new Promise<void>((resolve, reject) => {
              const timer = setTimeout(resolve, 5000);
              stopPairing = () => {
                clearTimeout(timer);
                reject(new Error("Pairing was cancelled."));
              };
            });
            setPairing(undefined);
            setConnected("Acme mobile");
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 600));
          if (id === "extension") throw new Error("The extension is on another network.");
          const name = PROVIDERS.find((one) => one.id === id)?.name ?? id;
          setConnected(account === undefined ? name : `${name}, ${account}`);
        }}
        createAccount={async () => {
          await new Promise((resolve) => setTimeout(resolve, 600));
          const name = `account ${vault().length + 1}`;
          setVault([...vault(), name]);
          setConnected(`In-app vault, ${name}`);
        }}
        failure={(error, provider) => ({
          title: `Wrong network in ${provider.name}`,
          detail: error instanceof Error ? error.message : String(error),
          alternative: "builtin",
        })}
        onCancel={() => stopPairing?.()}
        detail={
          pairing() === undefined ? undefined : (
            <Stack gap={2}>
              <Text size="sm">Open Acme mobile and enter this code, or scan it.</Text>
              <Text as="span" size="lg" weight="strong">
                {pairing()?.split("=")[1]}
              </Text>
            </Stack>
          )
        }
        onBack={() => setPairing(undefined)}
        footer="Every signature is checked before it is used."
      />

      <ContextPicker
        label="Account"
        value={active()?.name}
        groups={[{ id: "accounts", label: "Accounts", options: options() }]}
        trigger={{
          label: active()?.name ?? "Account",
          icon: <AccountAvatar seed={active()?.address ?? ""} size="sm" />,
          meta: `${active()?.balance ?? ""} ACME`,
        }}
        onSelect={(name) => setActive(ACCOUNTS.find((account) => account.name === name))}
        header={
          <AccountCard
            name={active()?.name ?? ""}
            address={active()?.address}
            status={<Badge variant="secondary">testnet</Badge>}
            balance={active()?.balance}
            unit="ACME"
            detail="Chain 0 of 20"
          />
        }
        footer={
          <Button size="xs" variant="ghost" onPress={() => setConnected(undefined)}>
            <LogOut aria-hidden="true" />
            Disconnect
          </Button>
        }
      />

      <AccountCard
        name={active()?.name ?? ""}
        address={active()?.address}
        status={<Badge variant="outline">Unlocked</Badge>}
        balance={active()?.balance}
        unit="ACME"
        detail="Chain 0: 20 ACME · testnet"
        actions={
          <>
            <Button size="xs" variant="outline" onPress={() => void sign()}>
              <Send aria-hidden="true" />
              Send
            </Button>
            <Button size="xs" variant="outline" onPress={() => toast("Funded with 20 ACME")}>
              Fund
            </Button>
          </>
        }
      />
      <Text as="p" size="sm" color="muted">
        {answer()}
      </Text>
    </Stack>
  );
}
