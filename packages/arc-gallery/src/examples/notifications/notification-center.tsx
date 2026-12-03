import { createEffect } from "@barqjs/core";
import { Inline, NotificationCenter, Status, Text, toast, useNotifications } from "@barqjs/arc";

import { recentNotifications } from "../../data/notifications.ts";
import { IS_STATIC, asset } from "../../gallery/asset.ts";

const DEMO_EVENTS = [
  {
    title: "Deploy finished",
    body: "api-gateway v2.4.1 is live in eu-west-1.",
    tone: "success" as const,
    source: "Deploys",
    actor: "Lina",
  },
  {
    title: "Invoice paid",
    body: "Acme Logistics paid invoice #1043, $4,200.00.",
    tone: "info" as const,
    source: "Billing",
    actor: "Omar",
  },
  {
    title: "Error rate above 2%",
    body: "checkout-service has failed 2.4% of requests for five minutes.",
    tone: "danger" as const,
    source: "Monitoring",
  },
  {
    title: "Salama mentioned you",
    body: '"Can you review the onboarding copy before Friday?"',
    tone: "neutral" as const,
    source: "Comments",
    actor: "Salama",
  },
  {
    title: "Certificate expires soon",
    body: "status.example.com renews in 7 days.",
    tone: "warning" as const,
    source: "Security",
  },
  {
    title: "New member joined",
    body: "Maya joined the Design team.",
    tone: "info" as const,
    source: "Workspace",
    actor: "Maya",
  },
] as const;

export default function NotificationCenterExample() {
  const feed = useNotifications({
    initial: recentNotifications(Date.now()).map((item) =>
      item.id === "n-1"
        ? {
            ...item,
            actions: [
              {
                id: "review",
                label: "Review",
                onAction: () => toast.info("Opening the pull request"),
              },
              {
                id: "decline",
                label: "Decline",
                tone: "danger" as const,
                onAction: (declined) => {
                  feed.remove(declined.id);
                  toast("Review declined", { description: "Lina will be told." });
                },
              },
            ],
          }
        : item,
    ),
    ...(IS_STATIC ? {} : { stream: { url: asset("/api/notifications") } }),
  });

  if (IS_STATIC) {
    createEffect(
      () => true,
      () => {
        let sent = 0;
        const timer = setInterval(() => {
          const event = DEMO_EVENTS[sent % DEMO_EVENTS.length]!;
          sent += 1;
          feed.append({
            id: `demo-${Date.now()}-${sent}`,
            title: event.title,
            body: event.body,
            tone: event.tone,
            source: event.source,
            createdAt: new Date().toISOString(),
            read: false,
            ...("actor" in event ? { actor: { name: event.actor } } : {}),
          });
        }, 6000);
        return () => clearInterval(timer);
      },
    );
  }

  function isOpen(): boolean {
    return IS_STATIC || feed.connection() === "open";
  }

  return (
    <Inline gap={4} align="center" wrap>
      <NotificationCenter
        items={feed.items()}
        onMarkRead={(ids, read) => feed.markRead(ids, read)}
        onMarkAllRead={feed.markAllRead}
        allHref="#notification-feed"
        preferencesHref="#notification-feed"
      />
      <Status tone={isOpen() ? "success" : "warning"} pulse={isOpen()}>
        {isOpen() ? "Live, a new one every 6 seconds" : "Connecting"}
      </Status>
      <Text size="sm" color="muted">
        {feed.unread()} unread of {feed.items().length}
      </Text>
    </Inline>
  );
}
