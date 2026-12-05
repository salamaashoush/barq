import { createSignal } from "@barqjs/core";
import { type SourceLocation, Stack, Text, documentName } from "@barqjs/arc";
import { CheckResults } from "@barqjs/arc-workbench";
import { CircleSlash } from "@barqjs/lucide/icons/circle-slash";

import { CHECKS } from "./data.ts";

export default function CheckResultsExample() {
  const [went, setWent] = createSignal<SourceLocation | undefined>(undefined);
  return (
    <Stack gap={3}>
      <CheckResults
        checks={CHECKS}
        defaultSelected={CHECKS.find((check) => check.verdict === "falsified")?.id ?? null}
        verdicts={{ vacuous: { label: "Vacuous", tone: "info", icon: CircleSlash } }}
        onSelect={(location) => setWent(location)}
      />
      <div role="status">
        <Text size="sm" color="muted">
          {went() === undefined
            ? "Press a check to show where it is written, or Enter to go there."
            : `Went to ${documentName(went()?.uri ?? "")}, line ${String(went()?.line ?? 1)}`}
        </Text>
      </div>
    </Stack>
  );
}
