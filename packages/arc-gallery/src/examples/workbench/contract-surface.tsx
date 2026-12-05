import { createSignal } from "@barqjs/core";
import { layer } from "@barqjs/css";
import {
  Button,
  type CallableSignature,
  DescriptionList,
  Inline,
  type InvokeArguments,
  InvokeForm,
  type InvokeOutcome,
  Stack,
  Text,
  inspectJson,
} from "@barqjs/arc";
import {
  type CatalogNode,
  CatalogView,
  Pane,
  PaneSection,
  type PipelineStep,
  PipelineSteps,
  type SymbolMember,
  SymbolPage,
} from "@barqjs/arc-workbench";
import { Box } from "@barqjs/lucide/icons/box";
import { Folder } from "@barqjs/lucide/icons/folder";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";

const demo = layer("demo");
const frame = demo({ height: "34rem" });
const sideBar = demo({
  width: "17.5rem",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  overflow: "hidden",
});

const KEYSET = {
  type: "object",
  title: "keyset",
  properties: {
    keys: { type: "array", items: { type: "string" } },
    pred: { type: "string", enum: ["keys-all", "keys-any", "keys-2"] },
  },
  required: ["keys", "pred"],
};

const FUNCTIONS: CallableSignature[] = [
  {
    id: "coin.details",
    name: "details",
    kind: "read",
    doc: "An account's balance and guard",
    params: [{ name: "account", schema: { type: "string" }, type: "string" }],
  },
  {
    id: "coin.transfer-create",
    name: "transfer-create",
    kind: "write",
    doc: "Moves coins to an account, creating it first",
    params: [
      { name: "sender", schema: { type: "string" }, type: "string" },
      {
        name: "receiver",
        schema: { type: "string", pattern: "^k:[0-9a-f]{6,64}$" },
        type: "string",
      },
      { name: "receiver-guard", schema: KEYSET, type: "guard" },
      { name: "amount", schema: { type: "number", exclusiveMinimum: 0 }, type: "decimal" },
    ],
  },
  {
    id: "coin.split",
    name: "split",
    kind: "write",
    doc: "Splits a payment across three accounts in a fixed order",
    params: [
      {
        name: "shares",
        schema: {
          type: "array",
          minItems: 3,
          maxItems: 3,
          items: { type: "integer", minimum: 0, maximum: 100 },
        },
        type: "[integer; 3]",
      },
      {
        name: "memo",
        schema: {
          type: "array",
          prefixItems: [{ type: "string", maxLength: 32 }, { type: "boolean" }],
          items: false,
          minItems: 2,
        },
        type: "(string, bool)",
      },
      {
        name: "tags",
        schema: { type: "array", maxItems: 2, items: { type: "string" } },
        type: "[string] (at most 2)",
      },
    ],
  },
];

const ACCOUNTS = [
  { label: "alice", value: "k:a1b2c3" },
  { label: "bob", value: "k:d4e5f6" },
];

const MODULES: CatalogNode[] = [
  {
    id: "ns:",
    label: "root namespace",
    icon: <Folder />,
    group: true,
    children: [
      { id: "coin", label: "coin", icon: <Box />, hasChildren: true },
      { id: "ns", label: "ns", icon: <Box />, hasChildren: true },
    ],
  },
  {
    id: "ns:free",
    label: "free",
    icon: <Folder />,
    group: true,
    children: [{ id: "free.token", label: "token", icon: <Box />, hasChildren: true }],
  },
];

function members(id: string): Promise<CatalogNode[]> {
  const names = id === "coin" ? ["details", "transfer-create", "split", "GAS"] : ["validate"];
  return Promise.resolve(names.map((name) => ({ id: `${id}#${name}`, label: name })));
}

function call(mode: string, args: InvokeArguments): Promise<InvokeOutcome> {
  const account = args["account"];
  const name =
    account !== undefined && "value" in account && typeof account.value === "string"
      ? account.value
      : "k:a1b2c3";
  return new Promise((resolve) =>
    setTimeout(
      () =>
        resolve(
          mode === "read"
            ? {
                ok: true,
                title: "Read",
                cost: "12 gas",
                value: inspectJson({
                  account: name,
                  balance: 1000.5,
                  guard: { keys: [name.slice(2)], pred: "keys-all" },
                }),
              }
            : {
                ok: true,
                title: mode === "send" ? "Sent, in block 42" : "Simulated",
                cost: "704 gas",
                value: { kind: "string", value: "Write succeeded" },
              },
        ),
      300,
    ),
  );
}

const SIDE_PLAN: PipelineStep[] = [
  {
    id: "namespace",
    name: "namespace",
    status: "success",
    outcome: "Defined",
    cost: "24,310 gas",
    detail: "free, on every chain",
  },
  {
    id: "keyset",
    name: "keyset admin",
    status: "success",
    outcome: "Defined",
    cost: "1,812 gas",
  },
  {
    id: "fund",
    name: "fund alice",
    status: "success",
    outcome: "Funded",
    cost: "2,104 gas",
    detail: "1,000.0 KDA from the faucet",
  },
  {
    id: "module",
    name: "free.token-registry-with-a-long-name.pact",
    status: "failed",
    outcome: "Refused",
    cost: "17,090 gas",
    targets: [
      { id: "0", label: "Chain 0", status: "success", outcome: "Installed", cost: "8,545 gas" },
      {
        id: "1",
        label: "Chain 1",
        status: "failed",
        outcome: "Refused",
        cost: "8,545 gas",
        detail: "Keyset failure (keys-all): free.token-admin",
        location: { uri: "token.pact", line: 36, column: 15 },
      },
    ],
  },
];

function plan(sent: boolean): PipelineStep[] {
  return [
    {
      id: "namespace",
      name: "namespace free",
      status: "skipped",
      outcome: "Skipped",
      targets: [
        { id: "0", label: "Chain 0", status: "skipped", outcome: "Skipped" },
        { id: "1", label: "Chain 1", status: "skipped", outcome: "Skipped" },
      ],
    },
    {
      id: "token.pact",
      name: "token.pact",
      status: sent ? "failed" : "queued",
      outcome: sent ? "Refused" : "Planned",
      cost: "6,836 gas",
      targets: [
        {
          id: "0",
          label: "Chain 0",
          status: sent ? "success" : "queued",
          outcome: sent ? "Installed" : "Planned",
          cost: "3,418 gas",
        },
        {
          id: "1",
          label: "Chain 1",
          status: sent ? "failed" : "queued",
          outcome: sent ? "Refused" : "Planned",
          detail: sent ? "Keyset failure (keys-all): free.token-admin" : undefined,
          location: sent ? { uri: "token.pact", line: 36, column: 15 } : undefined,
        },
      ],
    },
  ];
}

export default function ContractSurface() {
  const [opened, setOpened] = createSignal("coin");
  const [sent, setSent] = createSignal(false);
  function member(signature: CallableSignature): SymbolMember {
    return {
      id: signature.name,
      name: signature.name,
      signature: `(${signature.params.map((p) => `${p.name}:${p.type ?? ""}`).join(" ")})`,
      doc: signature.doc,
      body: () => (
        <InvokeForm
          signature={signature}
          modes={
            signature.kind === "read"
              ? [{ id: "read", label: "Read" }]
              : [
                  { id: "send", label: "Send", tone: "primary" },
                  { id: "simulate", label: "Simulate" },
                ]
          }
          sources={(param) =>
            param.schema["x-guard"] === true || param.type === "guard"
              ? ACCOUNTS.map((one) => ({
                  label: `${one.label}'s keyset`,
                  value: { keys: [one.value.slice(2)], pred: "keys-all" },
                }))
              : ACCOUNTS
          }
          raw={{ label: "a Pact expression" }}
          invoke={call}
        />
      ),
    };
  }
  return (
    <Stack gap={4}>
      <div class={frame}>
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel id="catalog" defaultSize={28} minSize="12rem">
            <CatalogView
              title="Modules"
              scopes={[
                { id: "chain", label: "Chain 0" },
                { id: "all", label: "All chains" },
              ]}
              load={() => Promise.resolve(MODULES)}
              loadChildren={members}
              onOpen={(id) => setOpened(id.split("#")[0] ?? id)}
            />
          </ResizablePanel>
          <ResizableHandle />
          <ResizablePanel id="page" defaultSize={72}>
            <SymbolPage
              title={opened()}
              icon={<Box />}
              meta={["Module", "Chain 0", "free namespace"]}
              facts={[
                {
                  id: "hash",
                  term: "Hash",
                  details: "rE7DU8jlQL9x_MPYuniZJf5ICBTAEHAIFQCB4blofP4",
                },
                { id: "governance", term: "Governance", details: "Capability GOVERNANCE" },
              ]}
              sections={[
                { id: "functions", label: "Functions", members: FUNCTIONS.map(member) },
                {
                  id: "capabilities",
                  label: "Capabilities",
                  members: [{ id: "GAS", name: "GAS", signature: "()", description: "unmanaged" }],
                },
              ]}
              defaultSection="functions"
            />
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
      <div class={sideBar}>
        <Pane title="Deploy">
          <PaneSection title="Network" collapsible={false} divided={false} bodyPadding="padded">
            <DescriptionList
              aria-label="Network"
              layout="stacked"
              density="compact"
              items={[
                {
                  id: "indexer",
                  term: "Indexer",
                  details: (
                    <Text
                      as="span"
                      size="xs"
                      mono
                      lines={1}
                      title="https://indexer.testnet.example.com/api/v3/graphql"
                    >
                      https://indexer.testnet.example.com/api/v3/graphql
                    </Text>
                  ),
                },
                { id: "block", term: "Block", details: "5,214,882" },
              ]}
            />
          </PaneSection>
          <PaneSection title="Plan" count={SIDE_PLAN.length} bodyPadding="flush">
            <PipelineSteps flush steps={SIDE_PLAN} onOpenLocation={() => undefined} />
          </PaneSection>
        </Pane>
      </div>
      <PipelineSteps
        title="Deploy plan"
        steps={plan(sent())}
        busyAfter={200}
        onOpenLocation={() => setSent(false)}
      />
      <Inline>
        <Button size="sm" onPress={() => setSent(!sent())}>
          {sent() ? "Plan again" : "Deploy"}
        </Button>
      </Inline>
    </Stack>
  );
}
