import { For, Show, createSignal, onCleanup } from "@barqjs/core";
import { Button, Heading, Inline, Stack, Text } from "@barqjs/arc";
import { bg, edge, layout, space, surface } from "@barqjs/arc/style";
import {
  PREVIEW_BRIDGE_KEY,
  PREVIEW_COMPILER,
  type PreviewAdapter,
  PreviewConsoleView,
  PreviewFrame,
  previewConsole,
  previewServer,
} from "@barqjs/arc-playground";
import { virtualFs } from "@barqjs/arc-workbench";
import { layer } from "@barqjs/css";
import { NativeSelect, NativeSelectOption } from "@barqjs/ui/native-select";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@barqjs/ui/resizable";
import { isServer } from "@barqjs/web";

import { LEDGER } from "./ledger.ts";

const demo = layer("demo");
const frame = demo(bg.page, surface.bordered, layout.clip, { height: "44rem" });
const centred = demo(layout.centre, { height: "100%" });
const side = demo(layout.scrollBlock, edge.end, { height: "100%", padding: space.x3 });
const request = demo(surface.bordered, { padding: space.x2 });

const ORIGIN = import.meta.env.VITE_PREVIEW_ORIGIN ?? "";

const NETWORKS = [
  { id: "devnet", name: "Development network" },
  { id: "mainnet", name: "Main network" },
];

const BALANCES: Readonly<Record<string, number>> = { alice: 1200, bob: 40 };

/** What a wallet extension would inject: a wallet whose every call is a service of this page. */
const WALLET_PROVIDER = `const bridge = globalThis[Symbol.for(${JSON.stringify(PREVIEW_BRIDGE_KEY)})];

window.wallet = {
  accounts: () => bridge.call("wallet.accounts"),
  sign: (message: string) => bridge.call("wallet.sign", message),
};
`;

interface SignRequest {
  id: number;
  message: string;
  answer: (signature: string | undefined) => void;
}

function signatureOf(message: string): string {
  let hash = 0;
  for (const char of message) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `0x${hash.toString(16).padStart(8, "0")}`;
}

export default function WalletBridgeExample() {
  const [network, setNetwork] = createSignal(NETWORKS[0]!.id);
  const [requests, setRequests] = createSignal<readonly SignRequest[]>([]);
  const [routed, setRouted] = createSignal<readonly string[]>([]);
  let nextRequest = 0;

  const adapter: PreviewAdapter = {
    providers: ["virtual:playground/wallet"],
    env: () => ({
      "virtual:playground/wallet": WALLET_PROVIDER,
      "virtual:playground/network": `export const network = ${JSON.stringify(
        NETWORKS.find((one) => one.id === network()),
      )};\n`,
    }),
    services: {
      "wallet.accounts": () => Object.keys(BALANCES),
      "wallet.sign": (message) =>
        new Promise<string>((resolve, reject) => {
          const id = ++nextRequest;
          setRequests((list) => [
            ...list,
            {
              id,
              message: String(message),
              answer(signature) {
                setRequests((all) => all.filter((one) => one.id !== id));
                if (signature === undefined) reject(new Error("The user denied the signature."));
                else resolve(signature);
              },
            },
          ]);
        }),
    },
    routes: [
      {
        prefix: "/api/",
        handle(incoming) {
          const url = new URL(incoming.url);
          setRouted((list) => [`${incoming.method} ${url.pathname}${url.search}`, ...list]);
          const account = url.searchParams.get("account") ?? "";
          const amount = BALANCES[account];
          return amount === undefined
            ? new Response(`No account "${account}"`, { status: 404 })
            : Response.json({ amount });
        },
      },
    ],
  };

  const server =
    isServer || ORIGIN === ""
      ? undefined
      : previewServer({ fs: virtualFs(LEDGER), wasmURL: ORIGIN + PREVIEW_COMPILER, adapter });
  const log = server === undefined ? undefined : previewConsole({ server, origin: ORIGIN });
  onCleanup(() => {
    for (const one of requests()) one.answer(undefined);
    log?.dispose();
    server?.dispose();
  });

  return (
    <div class={frame}>
      <Show
        when={server !== undefined && log !== undefined}
        fallback={
          <div class={centred}>
            <Text color="muted">
              The preview runs on its own origin, which the gallery's dev server starts.
            </Text>
          </div>
        }
      >
        <ResizablePanelGroup autoSaveId="gallery-wallet-bridge">
          <ResizablePanel id="wallet-bridge-host" defaultSize={30} minSize="14rem">
            <div class={side}>
              <Stack gap={4}>
                <Stack gap={2}>
                  <Heading level={3} size="sm">
                    Network
                  </Heading>
                  <NativeSelect
                    size="sm"
                    aria-label="Network"
                    value={network()}
                    onChange={(event: Event) =>
                      setNetwork((event.currentTarget as HTMLSelectElement).value)
                    }
                  >
                    {NETWORKS.map((one) => (
                      <NativeSelectOption value={one.id}>{one.name}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Stack>
                <Stack gap={2}>
                  <Heading level={3} size="sm">
                    Signature requests
                  </Heading>
                  <For
                    each={requests()}
                    fallback={<Text color="muted">The app has asked for no signature.</Text>}
                  >
                    {(one) => (
                      <div class={request}>
                        <Stack gap={2}>
                          <Text>{one.message}</Text>
                          <Inline gap={2}>
                            <Button size="sm" onPress={() => one.answer(signatureOf(one.message))}>
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onPress={() => one.answer(undefined)}
                            >
                              Deny
                            </Button>
                          </Inline>
                        </Stack>
                      </div>
                    )}
                  </For>
                </Stack>
                <Stack gap={2}>
                  <Heading level={3} size="sm">
                    Routed requests
                  </Heading>
                  <For each={routed()} fallback={<Text color="muted">None yet.</Text>}>
                    {(line) => <Text mono>{line}</Text>}
                  </For>
                </Stack>
              </Stack>
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel id="wallet-bridge-page" defaultSize={70}>
            <ResizablePanelGroup autoSaveId="wallet-bridge-page" orientation="vertical">
              <ResizablePanel id="wallet-bridge-frame" defaultSize={64}>
                <PreviewFrame server={server!} origin={ORIGIN} console={log} />
              </ResizablePanel>
              <ResizableHandle withHandle />
              <ResizablePanel id="wallet-bridge-console" defaultSize={36}>
                <PreviewConsoleView console={log!} height="100%" flush />
              </ResizablePanel>
            </ResizablePanelGroup>
          </ResizablePanel>
        </ResizablePanelGroup>
      </Show>
    </div>
  );
}
