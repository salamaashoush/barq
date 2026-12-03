# @barqjs/arc-chat

Full-featured messaging, AI assistant chat, voice/video call chrome, Unicode emoji picker, rich chat composer, and message editing for `@barqjs/arc`.

An app that does not render conversations carries none of this package, and emoji datasets load lazily on first picker open. Rich message bodies render with `RichTextRenderer` from `@barqjs/arc-editor`, while `ChatComposer`, `MessageEditor`, `RichCommentComposer`, and `EmojiShortcuts` live directly in `@barqjs/arc-chat`.

## Installation

```bash
bun add @barqjs/arc-chat
# or
npm install @barqjs/arc-chat
```

### Peer Dependencies

```bash
bun add @barqjs/arc @barqjs/arc-editor @barqjs/aria @barqjs/core @barqjs/css @barqjs/lexical @barqjs/lucide @barqjs/primitives @barqjs/ui @barqjs/web
```

Optional peer dependency for `useMessageHistory` (live infinite query over a TanStack DB collection):

```bash
bun add @barqjs/db
```

## Quick Start

```tsx
import {
  ChatComposer,
  ConversationLayout,
  MessageList,
  TypingIndicator,
} from "@barqjs/arc-chat";

export function ChannelView(props: {
  messages: () => Parameters<typeof MessageList>[0]["messages"];
  currentUserId: string;
  onSend: (draft: Parameters<NonNullable<Parameters<typeof ChatComposer>[0]["onSend"]>>[0]) => void;
}) {
  return (
    <ConversationLayout
      title="#design"
      topic="Design system updates and reviews"
      typing={<TypingIndicator names={["Alex"]} />}
      composer={
        <ChatComposer
          label="Message #design"
          onSend={props.onSend}
        />
      }
    >
      <MessageList
        aria-label="#design"
        messages={props.messages()}
        currentUserId={props.currentUserId}
      />
    </ConversationLayout>
  );
}
```

## Components & Capabilities

### Conversations & Messages

- **`MessageList`**: Virtualized conversation feed (via `@barqjs/aria`'s list layout) that opens at the newest message (or `unreadFrom`), preserves scroll position when older pages or images load, renders SSR rows bottom-up (`serverRows`), groups consecutive messages by author and day, provides keyboard navigation (arrows, Page Up/Down, Home/End, Escape), exposes `controller` (`scrollToLatest`, `scrollToMessage`), and supports inline editing via `editingId` and `renderEditor`.
- **`MessageItem` & `MessageAttachments`**: Renders an individual message with author avatar, timestamp, edited/pinned badges, text or rich `content` (via `@barqjs/arc-editor`'s `RichTextRenderer`), media galleries/players/file attachments, `ReactionBar` with `EmojiPicker`, thread summary, hover/focus action toolbar (sheet on touch long-press), optimistic sending/error retry states, and `appearance="bubble"`.
- **`ThreadPanel`**: Dedicated reply thread view with parent message, reply count, `MessageList`, typing status, and composer—designed to dock inside `@barqjs/arc`'s `DockedPanels`.
- **`ConversationLayout`**: Full channel/DM page shell with header (`title`, `icon`, `topic`, `subtitle`, `actions`), optional `tabs` and `banner`, scrollable message area, `typing` slot, docked `composer`, and side `panels`.
- **`ConversationList`**: Grouped, collapsible list of channels (`#` / lock) and direct messages (avatar + presence) with unread counts, danger-toned mention badges, muted states, and draft markers.
- **`QuotedMessageCard`**: Renders a quoted message outside its original conversation (pinned items, bookmarks, search results) with source link, 3-line preview, note, and actions.
- **`PinnedMessagesPanel`, `ScheduledMessagesPanel`, & `MentionsFeed`**: Ready-made side panels and feeds for browsing/unpinning pinned messages, sending or cancelling scheduled messages, and reviewing unread `@mentions`.
- **`TypingIndicator`**: Locale-aware live status line (`"Alex and Sam are typing"`).
- **`CustomStatusDialog`**: `FormDialog` for setting a user's emoji, status text, presets, and expiry (`statusExpiry`).

### Composer & Editing

- **`ChatComposer`**: Compact Lexical composer that sends on Enter (`Shift+Enter` for newline; Enter stays inside lists, quotes, and code blocks), supports mentions, slash commands, emoji shortcuts (`:smile:`), an `EmojiPicker` button, file attachment uploads, optional formatting toolbar, `sendActions` (such as `ScheduleSendPopover`), and `mode="edit"`.
- **`MessageEditor`**: Pre-configured inline `ChatComposer` in edit mode for a `ChatMessage`, ready to pass into `MessageList`'s `renderEditor`.
- **`RichCommentComposer`**: Formatted comment composer with mention nodes, drop-in compatible with `@barqjs/arc`'s `CommentThreadList` (`composer` prop).
- **`ScheduleSendPopover`**: Preset and custom date/time picker popover (`defaultSchedulePresets`) for scheduling messages.
- **`EmojiShortcuts`**: Lexical `:shortcode:` typeahead plugin backed by the emoji dataset.

### Emoji Picker & Localized Data

- **`EmojiPicker` & `EmojiButton`**: Virtualized Unicode emoji picker with search by name/keyword, recents, persisted skin-tone selector (`withTone`), category jump bar, and popover/bottom-sheet presentation. Backed by `emojibase-data` (English by default) and custom loaders via `source`:

```tsx
import { EmojiPicker, arabicEmoji } from "@barqjs/arc-chat";

export function LocalizedPickers() {
  return (
    <div>
      <EmojiPicker
        source={(locale) =>
          import(`emojibase-data/${locale}/compact.json`).then((m) => m.default)
        }
      />
      <EmojiPicker source={arabicEmoji} />
    </div>
  );
}
```

`arabicEmoji` loads CLDR Arabic emoji annotations (Unicode License v3) on demand, folding common Arabic spelling variants during search (`أهلا` and `اهلا` match identically).

### Calls & Media Devices

- **`CallStage` & `ParticipantTile`**: Responsive participant grid and active-speaker/presenter stage that plays caller-provided `MediaStream` tracks (WebRTC transport stays in your app), mirrors the local camera, handles mute/speaking/poor-connection states, and offers per-tile pin, local mute, and fullscreen actions.
- **`CallControls`, `CallWindow`, `IncomingCall`, & `CallBanner`**: Microphone/camera/screen/device toolbar, draggable picture-in-picture floating call window, incoming call prompt, and active-call channel banner.
- **`useMediaDevices`**: Reactive hook tracking microphones, cameras, and speakers across hot-plugging, permissions, selection persistence, and `getUserMedia` constraints.

### AI Chat & History Sync

- **`AIChatPanel`**: Streaming markdown assistant interface with structured parts (`AIPart`), tool-call state/input/output cards (`AIToolCall`), approval/rejection prompts, source citations (`AICitation`), Stop, Regenerate, Copy, empty-state suggestions, and swappable `composer` (accepts `ChatComposer`).
- **`useMessageHistory`**: Live infinite message history over a `@barqjs/db` collection with optimistic `send`, error retry/discard, and WebSocket `receive` reconciliation.

## Exports & Subpaths

Entry point: `@barqjs/arc-chat`

| Category | Exports |
| --- | --- |
| Messaging & Layout | `ConversationLayout`, `ConversationList`, `MessageList`, `MessageItem`, `MessageAttachments`, `ThreadPanel`, `TypingIndicator`, `QuotedMessageCard`, `PinnedMessagesPanel`, `ScheduledMessagesPanel`, `MentionsFeed`, `CustomStatusDialog`, `statusExpiry` |
| Composer & Scheduling | `ChatComposer`, `MessageEditor`, `RichCommentComposer`, `EmojiShortcuts`, `ScheduleSendPopover`, `defaultSchedulePresets` |
| Emoji | `EmojiPicker`, `EmojiButton`, `arabicEmoji`, `englishEmoji`, `emojiDataset`, `loadEmoji`, `searchEmoji`, `withTone` |
| Calls | `CallStage`, `ParticipantTile`, `CallControls`, `CallWindow`, `IncomingCall`, `CallBanner`, `useMediaDevices` |
| AI & History | `AIChatPanel`, `useMessageHistory` |
| Slot Styles | `aiChatStyles`, `callStyles`, `callWindowStyles`, `chatComposerStyles`, `conversationLayoutStyles`, `conversationListStyles`, `customStatusStyles`, `emojiButtonStyles`, `emojiPickerStyles`, `mentionsFeedStyles`, `messageItemStyles`, `messageListStyles`, `pinnedPanelStyles`, `quotedMessageCardStyles`, `scheduleSendStyles`, `scheduledPanelStyles`, `threadPanelStyles`, `typingIndicatorStyles` |

## Documentation & Links

- **Docs**: https://salamaashoush.github.io/barq/
- **Arc Gallery**: https://salamaashoush.github.io/barq/arc/
- **Repository**: https://github.com/salamaashoush/barq
