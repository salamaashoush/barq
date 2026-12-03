import { createSignal } from "@barqjs/core";
import { EditingHold, Stack, Text, VersionCompare } from "@barqjs/arc";

export default function CollabConflictDemo() {
  const [compareOpen, setCompareOpen] = createSignal(false, { ownedWrite: true });
  const [status, setStatus] = createSignal("Watching collaborative lock state.", {
    ownedWrite: true,
  });

  return (
    <Stack gap={4}>
      <EditingHold
        state="held"
        holder="Nadia Hassan"
        since="10:14 AM"
        onTakeOver={() => setStatus("Took over editing lock from Nadia Hassan.")}
      />

      <EditingHold
        state="taken"
        holder="Omar Karim"
        since="2 minutes ago"
        unsaved={{
          onCopy: () => setStatus("Copied unsaved draft to clipboard."),
          onCompare: () => setCompareOpen(true),
        }}
        onTakeOver={() => setStatus("Reclaimed editing lock.")}
      />

      <Text size="sm" color="muted">
        {status()}
      </Text>

      <VersionCompare
        open={compareOpen()}
        onOpenChange={setCompareOpen}
        reason="taken"
        holder="Omar Karim"
        mine={
          <Stack gap={2}>
            <Text weight="medium">Q4 Incident Response Policy (Your draft)</Text>
            <Text size="sm" color="muted">
              Escalation threshold lowered to 5 minutes with automated PagerDuty failover.
            </Text>
          </Stack>
        }
        saved={
          <Stack gap={2}>
            <Text weight="medium">Q4 Incident Response Policy (Saved)</Text>
            <Text size="sm" color="muted">
              Escalation threshold remains 10 minutes; weekend schedules require manual handoff.
            </Text>
          </Stack>
        }
        onKeepMine={() => {
          setStatus("Saved your version over the server copy.");
          setCompareOpen(false);
        }}
        onKeepSaved={() => {
          setStatus("Kept the saved version and discarded local edits.");
          setCompareOpen(false);
        }}
      />
    </Stack>
  );
}
