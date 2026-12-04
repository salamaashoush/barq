import { Stack, ValueInspector, inspectJson } from "@barqjs/arc";
import { type RunEntry, RunLog, TraceView, runLogStore } from "@barqjs/arc-workbench";
import { memoryKeyValueStore } from "@barqjs/primitives/storage";
import { createSignal } from "@barqjs/core";
import { layer } from "@barqjs/css";

const frame = layer("demo")({ height: "28rem" });

interface Call extends RunEntry {
  result: unknown;
}

const SEEDED: readonly Call[] = [
  {
    id: "1",
    time: Date.parse("2026-12-04T09:12:03Z"),
    kind: "local",
    title: '(coin.details "alice")',
    scope: "chain 0",
    status: "passed",
    cost: { label: "Gas", value: "12" },
    result: { account: "alice", balance: 1000.5, guard: { keys: ["a1b2"], pred: "keys-all" } },
  },
  {
    id: "2",
    time: Date.parse("2026-12-04T09:13:41Z"),
    kind: "send",
    title: '(coin.transfer "alice" "bob" 10.0)',
    scope: "chain 0",
    status: "passed",
    cost: { label: "Gas", value: "704" },
    reference: { label: "Request key", value: "pQ7dzKV3g1y8Wn2XhT0bQe5sLm9rJc4uAfEoIkGwY6M" },
    result: "Write succeeded",
  },
  {
    id: "3",
    time: Date.parse("2026-12-04T09:14:10Z"),
    kind: "send",
    title: '(coin.transfer "bob" "carol" 9000.0)',
    scope: "chain 1",
    status: "failed",
    cost: { label: "Gas", value: "311" },
    result: "Insufficient funds",
  },
];

export default function RunLogExample() {
  const log = runLogStore<Call>({ key: "gallery-run-log", store: memoryKeyValueStore() });
  for (const entry of SEEDED) log.record(entry);
  const [selected, setSelected] = createSignal<string | undefined>("2");
  return (
    <div class={frame}>
      <RunLog
        entries={log.entries()}
        selected={selected()}
        onSelect={setSelected}
        kinds={{ local: "Local", send: "Send" }}
        onRerun={(entry) =>
          log.record({ ...entry, id: String(Date.now()), time: Date.now(), status: "running" })
        }
        onClear={() => log.clear()}
        detail={(entry) => (
          <Stack gap={2}>
            <ValueInspector aria-label="Result" name="result" value={inspectJson(entry.result)} />
            <TraceView
              aria-label="Trace"
              kinds={{ call: { tone: "info" }, event: { tone: "success" } }}
              steps={[
                {
                  id: "call",
                  kind: "call",
                  text: entry.title,
                  detail: `${entry.cost?.value ?? "0"} gas`,
                  failed: entry.status === "failed",
                  children: [
                    { id: "debit", kind: "call", text: "coin.debit", detail: "180 gas" },
                    {
                      id: "credit",
                      kind: "call",
                      text: "coin.credit",
                      detail: "220 gas",
                      failed: entry.status === "failed",
                    },
                    {
                      id: "event",
                      kind: "event",
                      text: "coin.TRANSFER",
                      value: inspectJson(["alice", "bob", 10]),
                    },
                  ],
                },
              ]}
            />
          </Stack>
        )}
      />
    </div>
  );
}
