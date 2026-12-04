import {
  Button,
  type ContextGroup,
  ContextPicker,
  Inline,
  Stack,
  Text,
  quickPick,
} from "@barqjs/arc";
import { StatusBar, StatusBarItem } from "@barqjs/arc-workbench";
import { createSignal } from "@barqjs/core";
import { Cpu } from "@barqjs/lucide/icons/cpu";
import { Plus } from "@barqjs/lucide/icons/plus";

const NETWORKS: readonly ContextGroup[] = [
  {
    id: "browser",
    label: "In the browser",
    options: [
      {
        id: "dev",
        label: "development",
        description: "2 chains · in this tab",
        tone: "success",
        tags: ["Local"],
      },
    ],
  },
  {
    id: "public",
    label: "Public networks",
    options: [
      {
        id: "testnet",
        label: "testnet06",
        description: "20 chains",
        tone: "warning",
        tags: ["Testnet"],
      },
      {
        id: "mainnet",
        label: "mainnet01",
        description: "20 chains",
        tone: "info",
        disabled: "No wallet here can sign for it.",
      },
    ],
  },
];

const CHAINS: ContextGroup = {
  id: "chains",
  label: "Chain",
  layout: "grid",
  options: Array.from({ length: 10 }, (_, at) => ({
    id: `chain:${String(at)}`,
    label: String(at),
  })),
};

export default function ContextPickersExample() {
  const [network, setNetwork] = createSignal("dev");
  const [chain, setChain] = createSignal("chain:0");
  function label() {
    return NETWORKS.flatMap((group) => group.options).find((one) => one.id === network());
  }
  async function chooseNetwork(): Promise<void> {
    const id = await quickPick({ title: "Choose network", groups: NETWORKS, value: network() });
    if (id !== undefined) setNetwork(id);
  }
  return (
    <Stack gap={4}>
      <Inline gap={2}>
        <ContextPicker
          label="Network"
          value={[network(), chain()]}
          groups={[...NETWORKS, CHAINS]}
          trigger={{
            label: label()?.label ?? "",
            tone: label()?.tone,
            meta: `Ch ${chain().slice(6)}`,
          }}
          onSelect={(id) => (id.startsWith("chain:") ? setChain(id) : setNetwork(id))}
          footer={
            <Button size="xs" variant="ghost">
              <Plus aria-hidden="true" />A node by its URL…
            </Button>
          }
        />
        <ContextPicker
          label="Compilation target"
          value="kadena"
          groups={[
            {
              id: "targets",
              label: "Target",
              options: [
                { id: "kadena", label: "Kadena", description: "Pact 5 on L1", icon: <Cpu /> },
              ],
            },
          ]}
          trigger={{ label: "Kadena", icon: <Cpu aria-hidden="true" /> }}
          onSelect={() => {}}
        />
        <Button variant="outline" size="sm" onPress={() => void chooseNetwork()}>
          Choose network…
        </Button>
      </Inline>
      <Text size="sm" color="muted">
        The picker and the palette's quick pick take the same groups; the status bar names the
        network with its tone.
      </Text>
      <StatusBar
        start={
          <StatusBarItem
            tone={label()?.tone}
            label={`Network ${label()?.label ?? ""}`}
            onPress={() => {}}
          >
            {`${label()?.label ?? ""} · chain ${chain().slice(6)}`}
          </StatusBarItem>
        }
      />
    </Stack>
  );
}
