import {
  type InspectedValue,
  Stack,
  Text,
  ValueInspector,
  inspectJson,
  inspectJsonText,
} from "@barqjs/arc";

const BEFORE = inspectJsonText(
  '{"round": 3, "owner": "alice", "ledger": {"spent": false, "supply": 1000000000000000000000}}',
);
const AFTER = inspectJsonText(
  '{"round": 4, "ledger": {"spent": true, "supply": 1000000000000000000001, "nonce": 7}}',
);

const SCRIPT = inspectJson({
  missing: undefined,
  id: Symbol("session"),
  checkout: function checkout(cart: unknown, card: unknown) {
    return [cart, card];
  },
  failure: new RangeError("Quantity out of range"),
  prices: new Map<unknown, unknown>([
    ["mug", 12.5],
    [{ sku: "tee" }, 17.5],
  ]),
  seen: new Set(["home", "cart"]),
  samples: new Float32Array([0.5, 0.25]),
});

/** A tree read a level at a time, as each row opens: a directory, a remote object. */
function folder(name: string, depth: number): InspectedValue {
  return {
    kind: "remote",
    preview: { kind: "object", tag: "Folder", entries: [], more: true },
    load: () =>
      new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              kind: "object",
              tag: "Folder",
              entries: [
                { key: "name", value: { kind: "string", value: name } },
                { key: "depth", value: { kind: "integer", value: BigInt(depth) } },
                { key: "inside", value: folder(`${name}/sub`, depth + 1) },
              ],
            }),
          300,
        ),
      ),
  };
}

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
      <Text size="sm">JavaScript's own values, and the same on one line:</Text>
      <ValueInspector aria-label="Script values" name="values" value={SCRIPT} />
      <ValueInspector inline value={SCRIPT} />
      <Text size="sm">Read as each row opens, as deep as the reader goes:</Text>
      <ValueInspector aria-label="Folders" name="root" value={folder("root", 0)} />
    </Stack>
  );
}
