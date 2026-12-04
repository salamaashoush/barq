import { Stack, Text, ValueInspector, inspectJsonText } from "@barqjs/arc";

const BEFORE = inspectJsonText(
  '{"round": 3, "owner": "alice", "ledger": {"spent": false, "supply": 1000000000000000000000}}',
);
const AFTER = inspectJsonText(
  '{"round": 4, "ledger": {"spent": true, "supply": 1000000000000000000001, "nonce": 7}}',
);

export default function ValueInspectorExample() {
  const key = new Uint8Array(32).map((_, at) => (at * 37) & 255);
  return (
    <Stack gap={4}>
      <Text size="sm">Bytes as hex with their length, decoded beneath them:</Text>
      <ValueInspector
        aria-label="Public key"
        name="key"
        value={{ kind: "bytes", value: key, decoded: { kind: "string", value: "k:00254a6f…" } }}
      />
      <Text size="sm">Plain JSON with its integers and decimals exact:</Text>
      <ValueInspector
        aria-label="Response"
        name="response"
        value={inspectJsonText('{"balance": 1.10, "height": 9007199254740993}')}
      />
      <Text size="sm">A change of state, what was added, removed and changed marked:</Text>
      <ValueInspector aria-label="Ledger" name="state" value={AFTER} compare={BEFORE} />
    </Stack>
  );
}
