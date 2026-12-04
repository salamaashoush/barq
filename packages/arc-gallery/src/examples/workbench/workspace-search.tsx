import { WorkspaceSearch, virtualFs } from "@barqjs/arc-workbench";
import type { SourceLocation } from "@barqjs/arc";
import { Stack, Text } from "@barqjs/arc";
import { createSignal } from "@barqjs/core";
import { layer } from "@barqjs/css";
import { layout, surface } from "@barqjs/arc/style";

const frame = layer("demo")(surface.bordered, layout.clip, { height: "26rem", width: "22rem" });

export default function WorkspaceSearchExample() {
  const fs = virtualFs({
    "token.pact":
      '(defun transfer (from to amount)\n  (enforce (> amount 0.0) "positive")\n  (debit from amount)\n  (credit to amount))',
    tests: {
      "token.repl":
        '(token.transfer "alice" "bob" 1.0)\n(expect "alice paid" 9.0 (token.balance "alice"))',
    },
    "README.md": "Transfers move an amount from one account to another.",
  });
  const [opened, setOpened] = createSignal<SourceLocation | undefined>(undefined);
  return (
    <Stack gap={2}>
      <div class={frame}>
        <WorkspaceSearch fs={fs} onOpen={setOpened} />
      </div>
      <Text size="sm" color="muted">
        {opened() === undefined
          ? "Choose a match to open it."
          : `Opened ${opened()?.uri ?? ""} at ${String(opened()?.line)}:${String(opened()?.column)}`}
      </Text>
    </Stack>
  );
}
