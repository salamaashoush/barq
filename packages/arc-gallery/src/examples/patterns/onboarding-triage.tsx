import { createSignal } from "@barqjs/core";
import { AttentionList, Button, Code, DnsRecords, SetupGuide, Stack, Text } from "@barqjs/arc";

export default function OnboardingTriageDemo() {
  const [skipped, setSkipped] = createSignal(false, { ownedWrite: true });

  return (
    <Stack gap={6}>
      <SetupGuide
        title="Finish setting up Acme Cloud"
        defaultExpanded="monitor"
        steps={[
          {
            id: "project",
            title: "Create your first project",
            description: "Group monitors, environments, and alert routes by service.",
            done: true,
          },
          {
            id: "monitor",
            title: "Add an uptime monitor",
            description: "Check an HTTP endpoint or deploy a browser script from CLI.",
            done: false,
            action: (
              <Button size="sm" variant="default">
                Add monitor
              </Button>
            ),
            content: (
              <Stack gap={2}>
                <Text size="sm" color="muted">
                  Install the CLI and push your first check configuration:
                </Text>
                <Code>ferricheck init --url https://api.acme.dev/health && ferricheck deploy</Code>
              </Stack>
            ),
          },
          {
            id: "domain",
            title: "Connect a custom status domain",
            description: "Serve your public status page at status.acme.dev.",
            done: false,
            optional: true,
            skippable: true,
            skipped: skipped(),
          },
        ]}
        onSkip={(_id, skip) => setSkipped(skip)}
      />

      <AttentionList
        title="Needs attention"
        items={[
          {
            id: "ssl",
            tone: "warning",
            title: "TLS certificate expires in 6 days",
            detail: "api.acme.dev — renew before Dec 7 to avoid monitor failures.",
            action: (
              <Button size="sm" variant="outline">
                Inspect
              </Button>
            ),
          },
          {
            id: "webhook",
            tone: "danger",
            title: "PagerDuty delivery failing",
            detail: "Last 3 webhook deliveries returned HTTP 403.",
            action: (
              <Button size="sm" variant="destructive">
                Fix route
              </Button>
            ),
          },
          {
            id: "seats",
            tone: "info",
            title: "2 pending team invitations",
            detail: "Invitations expire automatically after 7 days.",
          },
        ]}
      />

      <DnsRecords
        records={[
          {
            type: "CNAME",
            name: "status.acme.dev",
            value: "edge.ferricheck.net",
            ttl: "300",
            status: { label: "Verified", tone: "success" },
          },
          {
            type: "TXT",
            name: "_barq-verify.acme.dev",
            value: "barq-domain-verification=8f2a9c41e0b7",
            ttl: "Auto",
            status: { label: "Pending", tone: "warning" },
          },
        ]}
      />
    </Stack>
  );
}
