import { createSignal } from "@barqjs/core";
import { HashDisplay, Inline, KeyValueEditor, type KeyValueEntry, Stack, Text } from "@barqjs/arc";
import {
  type MentionItem,
  MentionsFeed,
  type ScheduledMessageItem,
  ScheduledMessagesPanel,
} from "@barqjs/arc-chat";
import { PipelineSteps, StackTrace } from "@barqjs/arc-workbench";

export default function CiOpsActivityDemo() {
  const [envEntries, setEnvEntries] = createSignal<KeyValueEntry[]>(
    [
      {
        id: "e1",
        key: "DATABASE_URL",
        value: "postgres://db.internal:5432/runforge",
        secret: true,
      },
      { id: "e2", key: "RUST_LOG", value: "info,runforge=debug" },
      { id: "e3", key: "RUNNER_POOL", value: "eu-west-arm64" },
    ],
    { ownedWrite: true },
  );
  const [scheduled, setScheduled] = createSignal<ScheduledMessageItem[]>(
    [
      {
        id: "sc1",
        scheduledAt: "2026-12-02T09:00:00Z",
        channel: "deployments",
        body: "Canary rollout for RunForge v0.9 starts at 09:00 UTC.",
      },
    ],
    { ownedWrite: true },
  );
  const [mentions, setMentions] = createSignal<MentionItem[]>(
    [
      {
        id: "mn1",
        authorName: "Nadia Hassan",
        channelName: "engineering",
        sentAt: "2026-12-01T17:15:00Z",
        body: "@salama CI runner pool is green — ready to merge the Arc split PR.",
        read: false,
      },
      {
        id: "mn2",
        authorName: "Omar Karim",
        channelName: "incidents",
        sentAt: "2026-12-01T15:05:00Z",
        body: "@salama Verified the TLS renewal on edge-eu-2.",
        read: true,
      },
    ],
    { ownedWrite: true },
  );

  return (
    <Stack gap={6}>
      <Inline gap={4}>
        <Stack gap={0.5}>
          <Text size="xs" color="muted">
            Transaction hash
          </Text>
          <HashDisplay value="0x7a9f8c21d4e0b6a5319f8c21d4e0b6a5319f3e2b" href="#tx" />
        </Stack>
        <Stack gap={0.5}>
          <Text size="xs" color="muted">
            Commit SHA
          </Text>
          <HashDisplay value="a1b2c3d4e5f67890123456789abcdef0" chars={7} mode="prefix" />
        </Stack>
      </Inline>

      <KeyValueEditor
        title="Environment variables"
        entries={envEntries()}
        onChange={setEnvEntries}
      />

      <PipelineSteps
        title="Job: build-and-verify (arm64)"
        stream="live"
        steps={[
          {
            id: "checkout",
            name: "Checkout repository",
            status: "success",
            duration: "1.4s",
            logs: [
              "git fetch origin main --depth=1",
              "HEAD is now at a1b2c3d feat: split arc packages",
            ],
          },
          {
            id: "test",
            name: "Run integration tests",
            status: "failed",
            duration: "18.2s",
            logs: [
              "Running 48 suites...",
              "\x1b[32m✓\x1b[0m packages/arc-monaco (12 pass)",
              "\x1b[31m✗\x1b[0m test_proof_verifier panicked: assertion failed at src/prover.rs:142",
            ],
          },
          {
            id: "deploy",
            name: "Publish release artifacts",
            status: "skipped",
          },
        ]}
      />

      <StackTrace
        title="Error: InvalidProofError — witness mismatch"
        frames={[
          {
            fn: "verifyWitness",
            filename: "src/prover/witness.ts",
            lineno: 142,
            colno: 14,
            inApp: true,
            symbolicated: true,
            preContext: [
              "  const digest = hashTranscript(inputs);",
              "  const expected = circuit.publicOutput(witness);",
            ],
            contextLine: "  if (!timingSafeEqual(digest, expected)) throw new InvalidProofError();",
            postContext: ["  return { verified: true, digest };"],
          },
          {
            fn: "handleRpcRequest",
            filename: "node_modules/@barqjs/server/src/handler.ts",
            lineno: 89,
            colno: 7,
            inApp: false,
          },
        ]}
      />

      <ScheduledMessagesPanel
        items={scheduled()}
        onSendNow={(id) => setScheduled((prev) => prev.filter((m) => m.id !== id))}
        onCancel={(id) => setScheduled((prev) => prev.filter((m) => m.id !== id))}
      />

      <MentionsFeed
        items={mentions()}
        onSelect={(item) =>
          setMentions((prev) => prev.map((m) => (m.id === item.id ? { ...m, read: true } : m)))
        }
        onMarkAllRead={() => setMentions((prev) => prev.map((m) => ({ ...m, read: true })))}
      />
    </Stack>
  );
}
