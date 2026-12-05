import { createSignal } from "@barqjs/core";
import {
  AccountAvatar,
  Button,
  Checkbox,
  Code,
  Inline,
  Label,
  Stack,
  Text,
  ValueInspector,
  requestApproval,
} from "@barqjs/arc";
import { AddressChip, TransferSummary, WalletIcon, shortAddress } from "@barqjs/arc-wallet";

import { ACCOUNTS, wallets } from "./data.tsx";

const ALICE = ACCOUNTS[0]?.address ?? "";
const BOB = ACCOUNTS[1]?.address ?? "";

export default function ReviewDemo() {
  const [answer, setAnswer] = createSignal("");
  const [exchange] = wallets();

  function requester() {
    return {
      name: "Acme Exchange",
      origin: "exchange.example.com",
      icon: <WalletIcon name="Acme Exchange" icon={exchange?.icon} />,
    };
  }

  async function sign(): Promise<void> {
    const [quiet, setQuiet] = createSignal(false);
    const approved = await requestApproval({
      title: "Sign transaction",
      requester: requester(),
      hero: <TransferSummary amount="1.5" unit="ACME" to={{ name: "bob", address: BOB }} />,
      facts: [
        { id: "from", term: "From", details: <AddressChip address={ALICE} variant="text" /> },
        { id: "network", term: "Network", details: "Testnet · chain 0" },
        { id: "fee", term: "Max fee", details: "0.0003 ACME" },
      ],
      groups: [
        {
          id: "tx",
          title: "Permissions",
          subtitle: "What this signature allows",
          items: [
            { id: "gas", label: "Pay the fee", detail: "coin.GAS" },
            { id: "transfer", label: "Transfer 1.5 ACME to bob", detail: "coin.TRANSFER" },
          ],
          content: (
            <Stack gap={2}>
              <Code>{`(coin.transfer "alice" "bob" 1.5)`}</Code>
              <ValueInspector
                aria-label="Message data"
                name="data"
                value={{
                  kind: "object",
                  entries: [{ key: "memo", value: { kind: "string", value: "rent" } }],
                }}
              />
            </Stack>
          ),
        },
      ],
      get options() {
        return (
          <Label>
            <Checkbox isSelected={quiet()} onChange={setQuiet} />
            Do not ask again this session
          </Label>
        );
      },
      approveLabel: "Sign",
      denyLabel: "Reject",
    });
    setAnswer(approved ? "Signed" : "Rejected");
  }

  async function connect(): Promise<void> {
    const [shared, setShared] = createSignal<ReadonlySet<string>>(new Set(["alice", "bob"]));
    function share(id: string, on: boolean): void {
      const next = new Set(shared());
      if (on) next.add(id);
      else next.delete(id);
      setShared(next);
    }
    const approved = await requestApproval({
      title: "Connect to Acme Exchange",
      requester: requester(),
      summary:
        "It will see the accounts you share and can ask you to sign. Nothing moves without your approval.",
      facts: [{ id: "network", term: "Network", details: "Testnet" }],
      get groups() {
        return [
          {
            id: "accounts",
            title: "Accounts to share",
            subtitle: `${String(shared().size)} of ${String(ACCOUNTS.length)}`,
            items: ACCOUNTS.map((account) => ({
              id: account.id,
              label: account.name,
              detail: shortAddress(account.address ?? ""),
              media: <AccountAvatar seed={account.address ?? account.id} size="sm" />,
              selected: shared().has(account.id),
              onSelectedChange: (on: boolean) => share(account.id, on),
            })),
          },
        ];
      },
      get approveDisabled() {
        return shared().size === 0;
      },
      approveLabel: "Connect",
      denyLabel: "Cancel",
    });
    setAnswer(approved ? `Shared ${String(shared().size)} accounts` : "Not connected");
  }

  async function refused(): Promise<void> {
    const approved = await requestApproval({
      title: "Sign 2 transactions",
      requester: requester(),
      notice: {
        tone: "warning",
        title: "No funds for the fee on chain 2",
        body: "alice has no ACME on chain 2 to pay up to 0.0003 ACME.",
        actions: (
          <Button size="xs" variant="outline">
            Fund alice
          </Button>
        ),
      },
      groups: [
        {
          id: "one",
          title: "Transaction 1 of 2",
          subtitle: "Chain 0",
          selected: true,
          onSelectedChange: () => {},
          items: [{ id: "gas", label: "Pay the fee", detail: "coin.GAS" }],
          warning:
            "alice signs with no permission listed: the signature allows anything her key guards.",
        },
        {
          id: "two",
          title: "Transaction 2 of 2",
          subtitle: "Chain 2",
          refusal: "It names mainnet, which this wallet never signs.",
          items: [{ id: "gas", label: "Pay the fee", detail: "coin.GAS" }],
        },
      ],
      approveLabel: "Sign 1",
      denyLabel: "Reject",
    });
    setAnswer(approved ? "Signed one" : "Rejected");
  }

  return (
    <Stack gap={3}>
      <Inline gap={2} align="center">
        <Button onPress={() => void sign()}>Sign a transfer</Button>
        <Button variant="outline" onPress={() => void connect()}>
          Connection request
        </Button>
        <Button variant="outline" onPress={() => void refused()}>
          A batch with one refused
        </Button>
      </Inline>
      <Text as="p" size="sm" color="muted">
        {answer()}
      </Text>
    </Stack>
  );
}
