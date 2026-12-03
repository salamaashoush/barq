import { createSignal } from "@barqjs/core";
import { Button, Stack, Text } from "@barqjs/arc";
import { type AIMessage, type AIToolCall, AIChatPanel } from "@barqjs/arc-chat";
import { edge, layout, space, surface } from "@barqjs/arc/style";
import { layer } from "@barqjs/css";

const demo = layer("demo");
const frame = demo(surface.card, layout.column, layout.clip, { height: "36rem" });
const header = demo(layout.row, layout.between, edge.bottom, {
  paddingInline: space.x3,
  paddingBlock: space.x2,
});
const panel = demo(layout.grow, layout.minZeroBlock);

const ANSWER = `Acme's **error budget** for checkout is 0.1% of requests a month. This month used **62%** of it, almost all in the incident on the 14th.

Three things would bring it down:

1. Roll back automatically when the error rate passes 2% for five minutes.
2. Add a canary stage in eu-west-1 before the full rollout.
3. Alert on the card processor's latency, not only on errors.

I've drafted the rollback rule for you to approve.`;

const SOURCES = [
  {
    title: "Checkout SLO",
    href: "https://example.com/slo/checkout",
    snippet: "99.9% of requests succeed, measured monthly.",
  },
  { title: "Incident 2041 postmortem", href: "https://example.com/incidents/2041" },
];

const INITIAL_MESSAGES: readonly AIMessage[] = [
  {
    id: "seed-user",
    role: "user",
    parts: [{ type: "text", text: "Why did p95 latency jump in eu-west?" }],
  },
  {
    id: "seed-assistant",
    role: "assistant",
    parts: [
      {
        type: "tool",
        call: {
          id: "seed-tool-metrics",
          name: "query_metrics",
          state: "done",
          input: { service: "checkout", region: "eu-west-1", window: "24h" },
          output: "p95: 192ms → 418ms (+118%) starting 14:02 UTC",
        },
      },
      {
        type: "text",
        text: "Checkout **p95 latency** in `eu-west-1` jumped from **192 ms** to **418 ms** at 14:02 UTC after `v3.8.3` enabled synchronous fraud checks on the primary DB.\n\nI've drafted a rollback rule below for you to approve.",
      },
      {
        type: "tool",
        call: {
          id: "seed-tool-rule",
          name: "create_rollback_rule",
          state: "awaiting-approval",
          input: { region: "eu-west-1", threshold: "2%", window: "5m" },
        },
      },
    ],
    status: "done",
    citations: SOURCES,
  },
];

/** A reply as a model streams it: a tool call, then the text a few characters at a time. */
function stream(
  onUpdate: (message: AIMessage) => void,
  isStopped: () => boolean,
  isCancelled: () => boolean,
): void {
  const id = `assistant-${Date.now()}`;
  const call: AIToolCall = {
    id: `${id}-tool`,
    name: "query_metrics",
    state: "running",
    input: { service: "checkout", window: "30d" },
  };
  onUpdate({ id, role: "assistant", parts: [{ type: "tool", call }], status: "streaming" });
  setTimeout(() => {
    if (isCancelled()) return;
    const done: AIToolCall = {
      ...call,
      state: "done",
      output: "errors: 41,208 of 66.4M requests (0.062%)",
    };
    let shown = 0;
    function tick(): void {
      if (isCancelled()) return;
      if (isStopped()) {
        onUpdate({
          id,
          role: "assistant",
          parts: [
            { type: "tool", call: done },
            { type: "text", text: ANSWER.slice(0, shown) },
          ],
          status: "stopped",
        });
        return;
      }
      shown = Math.min(ANSWER.length, shown + 6);
      const finished = shown === ANSWER.length;
      onUpdate({
        id,
        role: "assistant",
        parts: [
          { type: "tool", call: done },
          { type: "text", text: ANSWER.slice(0, shown) },
          ...(finished
            ? [
                {
                  type: "tool" as const,
                  call: {
                    id: `${id}-rule`,
                    name: "create_rollback_rule",
                    state: "awaiting-approval" as const,
                    input: { threshold: "2%", window: "5m" },
                  },
                },
              ]
            : []),
        ],
        status: finished ? "done" : "streaming",
        citations: finished ? SOURCES : undefined,
      });
      if (!finished) setTimeout(tick, 30);
    }
    tick();
  }, 900);
}

export default function AIChat() {
  const [messages, setMessages] = createSignal<readonly AIMessage[]>(INITIAL_MESSAGES);
  let stopped = false;
  let run = 0;

  function put(message: AIMessage): void {
    const others = messages().filter((one) => one.id !== message.id);
    setMessages(
      others.length === messages().length
        ? [...messages(), message]
        : messages().map((one) => (one.id === message.id ? message : one)),
    );
  }
  function startStream(): void {
    stopped = false;
    run += 1;
    const currentRun = run;
    stream(
      put,
      () => stopped,
      () => currentRun !== run,
    );
  }
  function ask(text: string): void {
    put({ id: `user-${Date.now()}`, role: "user", parts: [{ type: "text", text }] });
    startStream();
  }
  function clear(): void {
    stopped = true;
    run += 1;
    setMessages([]);
  }
  function settleTool(call: AIToolCall, message: AIMessage, state: "approved" | "rejected"): void {
    put({
      ...message,
      parts: message.parts.map((part) =>
        part.type === "tool" && part.call.id === call.id
          ? { type: "tool", call: { ...call, state } }
          : part,
      ),
    });
  }

  return (
    <div class={frame}>
      <div class={header}>
        <Text size="sm" weight="medium">
          Acme assistant
        </Text>
        <Button variant="ghost" size="sm" isDisabled={messages().length === 0} onPress={clear}>
          Clear
        </Button>
      </div>
      <div class={panel}>
        <AIChatPanel
          aria-label="Acme assistant"
          messages={messages()}
          placeholder="Ask about Acme's services"
          empty={
            <Stack gap={1} align="center">
              <Text size="sm" weight="medium">
                Ask Acme assistant
              </Text>
              <Text size="sm" color="muted">
                Inspect SLOs, recent deploys, and incident postmortems.
              </Text>
            </Stack>
          }
          suggestions={[
            "How much of the checkout error budget is left?",
            "Summarise yesterday's deploys",
          ]}
          onSend={ask}
          onStop={() => {
            stopped = true;
          }}
          onRegenerate={(message) => {
            setMessages(messages().filter((one) => one.id !== message.id));
            startStream();
          }}
          onApprove={(call, message) => settleTool(call, message, "approved")}
          onReject={(call, message) => settleTool(call, message, "rejected")}
        />
      </div>
    </div>
  );
}
