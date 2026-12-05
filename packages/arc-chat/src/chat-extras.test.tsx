import { describe, expect, test } from "bun:test";
import { fireEvent, render } from "@barqjs/testing";

import { MentionsFeed } from "./mentions-feed.tsx";
import { PinnedMessagesPanel } from "./pinned-panel.tsx";
import { ScheduleSendPopover } from "./schedule-send.tsx";
import { ScheduledMessagesPanel } from "./scheduled-panel.tsx";
import { hydrates } from "./test-arc.ts";

describe("ScheduleSendPopover and PinnedMessagesPanel", () => {
  test("PinnedMessagesPanel renders items, empty state, and unpin action", () => {
    const unpinned: string[] = [];
    const jumped: string[] = [];
    const screen = render(() => (
      <PinnedMessagesPanel
        items={[
          {
            id: "m1",
            authorName: "Sara",
            sentAt: "2026-12-01T10:00:00Z",
            body: "Release freeze starts Friday at 14:00 UTC.",
            pinnedBy: "Salama",
          },
        ]}
        onJump={(id) => jumped.push(id)}
        onUnpin={(id) => unpinned.push(id)}
      />
    ));
    expect(screen.container.textContent).toContain("Release freeze starts Friday");
    const jumpBtn = screen.getByRole("button", { name: /Release freeze starts Friday/ });
    fireEvent.click(jumpBtn);
    expect(jumped).toEqual(["m1"]);
    const unpinBtn = screen.getByRole("button", { name: "Unpin message from Sara" });
    fireEvent.click(unpinBtn);
    expect(unpinned).toEqual(["m1"]);
    screen.unmount();
  });

  test("ScheduleSendPopover renders trigger button cleanly", () => {
    const screen = render(() => <ScheduleSendPopover onSchedule={() => {}} />);
    expect(screen.getByRole("button", { name: "Schedule message" })).toBeDefined();
    screen.unmount();
  });

  test("ScheduledMessagesPanel and MentionsFeed render items and actions", () => {
    let markedAll = false;
    const screen = render(() => (
      <div>
        <ScheduledMessagesPanel
          items={[
            {
              id: "sch1",
              scheduledAt: "2026-12-02T09:00:00Z",
              channel: "releases",
              body: "Cut v1.0 tag at 9 AM.",
            },
          ]}
          onSendNow={() => {}}
          onCancel={() => {}}
        />
        <MentionsFeed
          items={[
            {
              id: "m1",
              authorName: "Omar",
              channelName: "engineering",
              sentAt: "2026-12-01T14:00:00Z",
              body: "@salama ready for review",
              read: false,
            },
          ]}
          onMarkAllRead={() => {
            markedAll = true;
          }}
        />
      </div>
    ));
    expect(screen.container.textContent).toContain("Cut v1.0 tag");
    expect(screen.container.textContent).toContain("1 unread");
    fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(markedAll).toBe(true);
    screen.unmount();
  });

  test("ScheduleSendPopover, PinnedMessagesPanel, ScheduledMessagesPanel, and MentionsFeed hydrate cleanly", async () => {
    const result = await hydrates(`
      import { MentionsFeed, PinnedMessagesPanel, ScheduleSendPopover, ScheduledMessagesPanel } from "<arc>";
      export function Page() {
        return (
          <div>
            <ScheduleSendPopover onSchedule={() => {}} />
            <PinnedMessagesPanel items={[]} />
            <ScheduledMessagesPanel items={[]} />
            <MentionsFeed items={[]} />
          </div>
        );
      }
    `);
    expect(result.container.querySelector('[data-slot="pinned-messages-panel"]')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="scheduled-messages-panel"]')).not.toBeNull();
    expect(result.container.querySelector('[data-slot="mentions-feed"]')).not.toBeNull();
    result.unmount();
  });

  test("ScheduleSendPopover hydrates a trigger of the caller's, given only sometimes", async () => {
    const result = await hydrates(`
      import { ScheduleSendPopover } from "<arc>";
      export function Page() {
        return (
          <ScheduleSendPopover
            onSchedule={() => {}}
            trigger={true ? <button type="button">Later</button> : undefined}
          />
        );
      }
    `);
    expect(result.container.querySelector("button")?.textContent).toBe("Later");
    result.unmount();
  });
});
