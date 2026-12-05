import {
  type Child,
  For,
  Show,
  children,
  createEffect,
  createSignal,
  createUniqueId,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { announce } from "@barqjs/aria/live";
import { longPress } from "@barqjs/aria/interactions";
import { Ellipsis } from "@barqjs/lucide/icons/ellipsis";
import { FileText } from "@barqjs/lucide/icons/file-text";
import { MessageSquare } from "@barqjs/lucide/icons/message-square";
import { Pencil } from "@barqjs/lucide/icons/pencil";
import { Pin } from "@barqjs/lucide/icons/pin";
import { Plus } from "@barqjs/lucide/icons/plus";
import { SmilePlus } from "@barqjs/lucide/icons/smile-plus";
import { writeClipboard } from "@barqjs/primitives/clipboard";
import { ref as makeRef } from "@barqjs/primitives/refs";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@barqjs/ui/attachment";
import { Bubble, BubbleContent } from "@barqjs/ui/bubble";
import { Button } from "@barqjs/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@barqjs/ui/dropdown-menu";
import { Message, MessageAvatar, MessageContent, MessageHeader } from "@barqjs/ui/message";
import { Popover, PopoverContent, PopoverTrigger } from "@barqjs/ui/popover";
import { srOnly } from "@barqjs/ui/sr-only";
import { tokens } from "@barqjs/ui/theme/tokens";
import type { RenderPart } from "@barqjs/ui/slot";

import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, parts, rendered } from "@barqjs/arc";
import {
  control,
  edge,
  fg,
  focus,
  gap,
  interaction,
  layout,
  place,
  rounded,
  space,
  surface,
  target,
  type,
} from "@barqjs/arc/style";
import { AvatarStack } from "@barqjs/arc";
import { confirm } from "@barqjs/arc";

import { Bytes, FormattedDate, RelativeTime } from "@barqjs/arc";
import { Gallery } from "@barqjs/arc";
import { IconButton } from "@barqjs/arc";
import { MediaPlayer } from "@barqjs/arc";
import { useArcMessages } from "@barqjs/arc";
import { PersonAvatar } from "@barqjs/arc";
import { QUICK_REACTIONS, ReactionBar } from "@barqjs/arc";
import { ResponsiveOverlay } from "@barqjs/arc";
import { Toolbar, ToolbarSeparator } from "@barqjs/arc";
import { RichTextRenderer } from "@barqjs/arc-editor";
import { EmojiButton } from "./emoji-button.tsx";
import type { EmojiSource } from "./emoji-data.ts";
import { EmojiPicker } from "./emoji-picker.tsx";
import type { ChatAttachment, ChatMessage, MessageHandlers } from "./model.ts";
import * as english from "@barqjs/arc/english";

const WORDS = {
  deleteMessage: english.deleteMessage,
  delete: english.delete,
  deleteMessageHeading: english.deleteMessageHeading,
  deleteMessageDescription: english.deleteMessageDescription,
  copied: english.copied,
  moreActions: english.moreActions,
  edited: english.edited,
  pinned: english.pinned,
  attachments: english.attachments,
  addReaction: english.addReaction,
  emojiPicker: english.emojiPicker,
  replyCount: english.replyCount,
  lastReply: english.lastReply,
  sending: english.sending,
  notSent: english.notSent,
  retry: english.retry,
  discard: english.discard,
  messageActions: english.messageActions,
  replyInThread: english.replyInThread,
  editMessage: english.editMessage,
  copyLink: english.copyLink,
  unpinMessage: english.unpinMessage,
  pinMessage: english.pinMessage,
  downloadFile: english.downloadFile,
};

const singleImage = arc({ inlineSize: "100%", maxInlineSize: "18rem" });

export const messageItemStyles = variants({
  slots: {
    root: arc(layout.relative, rounded.md, interaction.hover, focus.inset, {
      paddingInline: space.x4,
      paddingBlock: space.x1_5,
      outlineStyle: "none",
      "&:focus-within": { backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)" },
    }),
    message: arc({}),
    content: arc({}),
    avatar: arc({ backgroundColor: "transparent" }),
    gutter: arc(type.caption, fg.muted, type.numeric, layout.centre, {
      inlineSize: space.x8,
      opacity: "0",
      "[data-slot=message-item]:is(:hover, :focus-within) &": { opacity: "1" },
    }),
    header: arc(layout.row, layout.wrap, gap[2], { paddingInline: "0px" }),
    author: arc(type.label, fg.default),
    time: arc(type.caption, fg.muted),
    edited: arc(type.caption, fg.muted),
    pinned: arc(layout.inlineRow, gap[1], type.caption, fg.muted),
    body: arc(type.body, type.written),
    attachments: arc(layout.column, gap[2], { maxInlineSize: "32rem" }),
    file: arc({}),
    reactions: arc({}),
    thread: arc(
      control.bare,
      layout.row,
      gap[2],
      rounded.md,
      type.meta,
      focus.visible,
      target.size,
      {
        alignSelf: "flex-start",
        paddingInline: space.x1_5,
        "@media (hover: hover)": { ":hover": { backgroundColor: tokens.muted } },
      },
    ),
    threadCount: arc(fg.link, type.medium),
    threadAvatar: arc({ boxShadow: `0 0 0 2px ${tokens.card}` }),
    state: arc(layout.row, layout.wrap, gap[2], type.caption, fg.muted),
    error: arc(fg.danger),
    actions: arc(surface.elevated, rounded.full, place.passive, interaction.reveal, {
      insetBlockStart: `calc(${space.x5} * -1)`,
      insetInlineEnd: space.x3,
      padding: space.x1,
      zIndex: "1",
      "& button": { borderRadius: "9999px" },
      ":is(:hover, :focus-within) > &, &[data-open]": { pointerEvents: "auto" },
    }),
    actionsToolbar: arc(gap[0.5]),
    sheet: arc(layout.column, gap[1]),
    quick: arc(layout.row, layout.between, { paddingBlockEnd: space.x2 }),
    quickAction: arc(layout.inlineCentre, rounded.full, {
      width: "calc(var(--spacing) * 7)",
      height: "calc(var(--spacing) * 7)",
      padding: "0px",
      fontSize: "1rem",
      lineHeight: "1",
      transitionProperty: "transform, background-color",
      transitionDuration: "var(--duration-fast)",
      ":is(:hover, :focus-visible)": { transform: "scale(1.14)" },
    }),
    quickTray: arc(layout.row, gap[0.5], rounded.full, {
      width: "max-content",
      padding: space.x1,
      alignItems: "center",
    }),
    quickTrayExpanded: arc(rounded.md, {
      width: "min(21.5rem, calc(100vw - 2rem))",
      maxBlockSize: "min(32rem, calc(100dvh - 4rem))",
      padding: space.x3,
      gap: "0px",
    }),
    quickEmoji: arc(layout.inlineCentre, rounded.full, {
      width: "calc(var(--spacing) * 7)",
      height: "calc(var(--spacing) * 7)",
      padding: "0px",
      fontSize: "1rem",
      lineHeight: "1",
      transitionProperty: "transform, background-color",
      transitionDuration: "var(--duration-fast)",
      ":is(:hover, :focus-visible)": { transform: "scale(1.14)" },
    }),
    quickDivider: arc(edge.start, { blockSize: space.x4, marginInline: space.x0_5 }),
    quickMore: arc(layout.inlineCentre, rounded.full, fg.muted, {
      width: "calc(var(--spacing) * 7)",
      height: "calc(var(--spacing) * 7)",
      padding: "0px",
      ":is(:hover, :focus-visible)": { color: tokens.foreground },
    }),
  },
  variants: {
    state: {
      sent: {},
      pending: { body: arc({ opacity: "0.6" }) },
      failed: {},
    },
    appearance: {
      plain: {
        avatar: arc({ alignSelf: "flex-start", marginBlockStart: space.x0_5 }),
        content: arc({ gap: space.x1 }),
      },
      bubble: {},
    },
  },
  defaults: { state: "sent", appearance: "plain" },
});

type Slots = ReturnType<typeof messageItemStyles>;

export interface MessageItemRenders {
  body?: RenderPart<Child>;
}

export interface MessageItemProps extends MessageHandlers, Customisable<Slots> {
  message: ChatMessage;
  /** A run's later message: no avatar or name, its time beside it on hover. */
  grouped?: boolean;
  /** `bubble` draws the reader's own on the reading end, in a bubble. @default "plain" */
  appearance?: "plain" | "bubble";
  /**
   * In place of the body while the message is edited: `MessageEditor`, from
   * `@barqjs/arc-editor`. @default `renderEditor`'s, while `editingId` is this message
   */
  editor?: Child;
  /** The emoji offered at the top of the long-press sheet. @default 👍 ❤️ 🎉 😄 👀 */
  quickReactions?: readonly string[];
  /** Another element for the body, handed its attributes and the content. */
  renders?: MessageItemRenders;
  /** Set by a list that moves focus between messages. */
  tabIndex?: number;
  id?: string;
  "aria-posinset"?: number;
  "aria-setsize"?: number;
}

/**
 * One message in a conversation: the author's avatar, name and time, the
 * body, its attachments, its reactions and its thread, with the actions a
 * hover, focus or long press brings up. Rich `content` is drawn by
 * `RichTextRenderer` from `@barqjs/arc-editor`.
 *
 * ```tsx
 * <MessageItem
 *   message={message}
 *   currentUserId={me.id}
 *   onReact={(message, emoji, add) => react(message.id, emoji, add)}
 *   onReply={(message) => openThread(message.id)}
 *   onDelete={(message) => remove(message.id)}
 * />
 * ```
 *
 * An article named by its author and time, on ui's `Message`. Pictures sit
 * in a `Gallery` that opens the `Lightbox`, audio and video play in
 * `MediaPlayer`, and other files are ui's `Attachment` cards that download.
 * The actions are a toolbar Tab enters once: add a reaction from the
 * `EmojiPicker`, reply in a thread, edit, and a menu to copy the link, pin
 * and delete (asked first). Under a finger a long press opens the same
 * actions in a sheet. A message still sending is dimmed and says so; one
 * refused says why with Retry and Discard.
 */
export function MessageItem(props: MessageItemProps) {
  const messages = useArcMessages(WORDS);
  const nameId = createUniqueId();
  const timeId = createUniqueId();
  function message(): ChatMessage {
    return props.message;
  }
  function state(): "sent" | "pending" | "failed" {
    return message().state ?? "sent";
  }
  function cls(): Slots {
    return parts(
      messageItemStyles({ state: state(), appearance: props.appearance ?? "plain" }),
      props.classes,
    );
  }
  function own(): boolean {
    return (
      props.canModify?.(message()) ??
      (props.currentUserId !== undefined && props.currentUserId === message().author.id)
    );
  }
  function settled(): boolean {
    return state() === "sent";
  }
  function canEdit(): boolean {
    return own() && settled() && props.onEdit !== undefined;
  }
  function canDelete(): boolean {
    return own() && settled() && props.onDelete !== undefined;
  }
  function bubble(): boolean {
    return props.appearance === "bubble";
  }
  function align(): "start" | "end" {
    return bubble() && own() ? "end" : "start";
  }
  const [picking, setPicking] = createSignal(false);
  const [menu, setMenu] = createSignal(false);
  const [sheet, setSheet] = createSignal(false);

  function react(emoji: string, add: boolean): void {
    props.onReact?.(message(), emoji, add);
  }
  async function remove(): Promise<void> {
    const sure = await confirm({
      title: messages().deleteMessageHeading,
      description: messages().deleteMessageDescription,
      tone: "danger",
      confirmLabel: messages().delete,
    });
    if (sure) props.onDelete?.(message());
  }
  async function copyLink(): Promise<void> {
    const link = props.linkTo?.(message());
    if (link === undefined) return;
    await writeClipboard(link);
    announce(messages().copied, "polite");
  }
  function openThread(): void {
    (props.onOpenThread ?? props.onReply)?.(message());
  }
  function hasMenu(): boolean {
    return settled() && (props.linkTo !== undefined || props.onPin !== undefined || canDelete());
  }
  function hasActions(): boolean {
    return (
      settled() &&
      (props.onReact !== undefined || props.onReply !== undefined || canEdit() || hasMenu())
    );
  }

  const { longPressProps } = longPress({
    pointerType: "touch",
    isDisabled: () => !hasActions(),
    accessibilityDescription: () => messages().moreActions,
    onLongPress: () => setSheet(true),
  });

  const editor = children(() => props.editor);
  function editing(): boolean {
    return (
      !editor.isEmpty() || (props.renderEditor !== undefined && props.editingId === message().id)
    );
  }
  const article = makeRef<HTMLElement>();
  // Leaving the editor, by saving or by Escape, hands focus back to the
  // message rather than dropping it to the page.
  createEffect(editing, (now, was) => {
    const element = untrack(article);
    if (was !== true || now || element === null) return;
    const active = element.ownerDocument.activeElement;
    if (active === null || active === element.ownerDocument.body || element.contains(active)) {
      element.focus();
    }
  });

  function body(): Child {
    if (!editor.isEmpty()) return editor();
    if (editing()) return props.renderEditor?.(message());
    const stored = message().content;
    const content =
      props.renderBody?.(message()) ??
      (stored === undefined ? message().body : <RichTextRenderer value={stored} size="sm" />);
    if (content === undefined || content === "") return null;
    const attributes = { class: cls().body, "data-slot": "message-item-body" };
    if (props.renders?.body !== undefined) return rendered(props.renders.body, attributes, content);
    return bubble() ? (
      <Bubble align={align()} variant={own() ? "default" : "muted"}>
        <BubbleContent class={cls().body} data-slot="message-item-body">
          {content}
        </BubbleContent>
      </Bubble>
    ) : (
      <div class={cls().body} data-slot="message-item-body">
        {content}
      </div>
    );
  }

  return (
    <article
      ref={article.set}
      class={arc(cls().root, props.class, props.className)}
      id={props.id}
      data-slot="message-item"
      data-message-id={message().id}
      data-grouped={props.grouped === true ? "" : undefined}
      data-state={state()}
      data-editing={editing() ? "" : undefined}
      data-own={own() ? "" : undefined}
      aria-labelledby={`${nameId} ${timeId}`}
      aria-busy={state() === "pending" ? "true" : undefined}
      aria-posinset={props["aria-posinset"]}
      aria-setsize={props["aria-setsize"]}
      tabIndex={props.tabIndex}
      {...longPressProps}
    >
      <Message class={cls().message} align={align()}>
        <MessageAvatar class={cls().avatar} data-slot="message-item-avatar">
          <Show
            when={props.grouped !== true}
            fallback={
              <span class={cls().gutter} aria-hidden="true">
                <FormattedDate
                  value={message().createdAt}
                  timeZone={props.timeZone}
                  options={{ timeStyle: "short" }}
                />
              </span>
            }
          >
            <PersonAvatar person={message().author} size="default" />
          </Show>
        </MessageAvatar>
        <MessageContent class={cls().content}>
          <MessageHeader
            class={arc(cls().header, props.grouped === true ? srOnly : undefined)}
            data-slot="message-item-header"
          >
            <span id={nameId} class={cls().author} data-slot="message-item-author">
              {message().author.name}
            </span>
            <span id={timeId} class={cls().time} data-slot="message-item-time">
              <FormattedDate
                value={message().createdAt}
                timeZone={props.timeZone}
                options={{ dateStyle: "medium", timeStyle: "short" }}
              />
            </span>
            <Show when={message().editedAt !== undefined}>
              <span class={cls().edited} data-slot="message-item-edited">
                {messages().edited}
              </span>
            </Show>
            <Show when={message().pinned === true}>
              <span class={cls().pinned} data-slot="message-item-pinned">
                <Pin aria-hidden="true" size={12} />
                {messages().pinned}
              </span>
            </Show>
          </MessageHeader>
          {body()}
          <Show when={(message().attachments?.length ?? 0) > 0}>
            <MessageAttachments
              attachments={message().attachments ?? []}
              classes={cls()}
              label={messages().attachments}
            />
          </Show>
          <Show when={settled() && (message().reactions?.length ?? 0) > 0}>
            <ReactionBar
              class={cls().reactions}
              slot="message-item-reactions"
              reactions={message().reactions ?? []}
              onReact={props.onReact === undefined ? undefined : react}
              picker={(pick) => (
                <QuickReactionPicker
                  quick={props.quickReactions ?? QUICK_REACTIONS}
                  emojiSource={props.emojiSource}
                  label={messages().addReaction}
                  moreLabel={messages().emojiPicker}
                  classes={cls()}
                  onPick={pick}
                />
              )}
            />
          </Show>
          <Show when={(message().thread?.count ?? 0) > 0}>
            <button
              type="button"
              class={cls().thread}
              data-slot="message-item-thread"
              onClick={openThread}
            >
              <AvatarStack
                people={message().thread?.participants ?? []}
                max={3}
                size="sm"
                classes={{ avatar: cls().threadAvatar }}
                aria-label=""
              />
              <span class={cls().threadCount}>
                {messages().replyCount(message().thread?.count ?? 0)}
              </span>
              <Show when={message().thread?.lastReplyAt !== undefined}>
                <span>
                  {`${messages().lastReply} `}
                  <RelativeTime value={message().thread?.lastReplyAt ?? 0} now={props.now} />
                </span>
              </Show>
            </button>
          </Show>
          <Show when={state() !== "sent"}>
            <div class={cls().state} data-slot="message-item-state" role="status">
              <Show when={state() === "failed"} fallback={messages().sending}>
                <span class={cls().error}>{message().error ?? messages().notSent}</span>
                <Show when={props.onRetry !== undefined}>
                  <Button variant="outline" size="xs" onPress={() => props.onRetry?.(message())}>
                    {messages().retry}
                  </Button>
                </Show>
                <Show when={props.onDiscard !== undefined}>
                  <Button variant="ghost" size="xs" onPress={() => props.onDiscard?.(message())}>
                    {messages().discard}
                  </Button>
                </Show>
              </Show>
            </div>
          </Show>
        </MessageContent>
      </Message>
      <Show when={hasActions() && !editing()}>
        <div
          class={cls().actions}
          data-slot="message-item-actions"
          data-open={picking() || menu() ? "" : undefined}
        >
          <Toolbar
            class={cls().actionsToolbar}
            aria-label={messages().messageActions(message().author.name)}
          >
            <Show when={props.onReact !== undefined}>
              <For each={(props.quickReactions ?? QUICK_REACTIONS).slice(0, 3)}>
                {(emoji: string) => (
                  <IconButton
                    class={cls().quickAction}
                    label={emoji}
                    variant="ghost"
                    size="sm"
                    tooltip={false}
                    onPress={() => {
                      const held = message().reactions?.find((one) => one.emoji === emoji);
                      if (held?.reacted !== true) react(emoji, true);
                    }}
                  >
                    <span aria-hidden="true">{emoji}</span>
                  </IconButton>
                )}
              </For>
              <ToolbarSeparator />
              <EmojiButton
                label={messages().addReaction}
                source={props.emojiSource}
                open={picking()}
                onOpenChange={setPicking}
                onSelect={(emoji) => {
                  const held = message().reactions?.find((one) => one.emoji === emoji);
                  if (held?.reacted !== true) react(emoji, true);
                }}
              >
                <SmilePlus aria-hidden="true" />
              </EmojiButton>
            </Show>
            <Show when={props.onReply !== undefined}>
              <IconButton
                label={messages().replyInThread}
                variant="ghost"
                size="sm"
                tooltip={false}
                onPress={() => props.onReply?.(message())}
              >
                <MessageSquare aria-hidden="true" />
              </IconButton>
            </Show>
            <Show when={canEdit()}>
              <IconButton
                label={messages().editMessage}
                variant="ghost"
                size="sm"
                tooltip={false}
                onPress={() => props.onEdit?.(message())}
              >
                <Pencil aria-hidden="true" />
              </IconButton>
            </Show>
            <Show when={hasMenu()}>
              <DropdownMenu isOpen={menu()} onOpenChange={setMenu}>
                <DropdownMenuTrigger>
                  <IconButton
                    label={messages().moreActions}
                    variant="ghost"
                    size="sm"
                    tooltip={false}
                  >
                    <Ellipsis aria-hidden="true" />
                  </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent aria-label={messages().moreActions}>
                  <Show when={props.linkTo !== undefined}>
                    <DropdownMenuItem id="copy-link" onAction={() => void copyLink()}>
                      {messages().copyLink}
                    </DropdownMenuItem>
                  </Show>
                  <Show when={props.onPin !== undefined}>
                    <DropdownMenuItem
                      id="pin"
                      onAction={() => props.onPin?.(message(), message().pinned !== true)}
                    >
                      {message().pinned === true ? messages().unpinMessage : messages().pinMessage}
                    </DropdownMenuItem>
                  </Show>
                  <Show when={canDelete()}>
                    <DropdownMenuItem
                      id="delete"
                      variant="destructive"
                      onAction={() => void remove()}
                    >
                      {messages().deleteMessage}
                    </DropdownMenuItem>
                  </Show>
                </DropdownMenuContent>
              </DropdownMenu>
            </Show>
          </Toolbar>
        </div>
      </Show>
      <ResponsiveOverlay
        heading={messages().messageActions(message().author.name)}
        open={sheet()}
        onOpenChange={setSheet}
      >
        <div class={cls().sheet} data-slot="message-item-sheet">
          <Show when={props.onReact !== undefined}>
            <div class={cls().quick} role="group" aria-label={messages().addReaction}>
              <For each={props.quickReactions ?? QUICK_REACTIONS}>
                {(emoji: string) => (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={emoji}
                    onPress={() => {
                      setSheet(false);
                      const held = message().reactions?.find((one) => one.emoji === emoji);
                      if (held?.reacted !== true) react(emoji, true);
                    }}
                  >
                    {emoji}
                  </Button>
                )}
              </For>
            </div>
          </Show>
          <Show when={props.onReply !== undefined}>
            <Button
              variant="ghost"
              onPress={() => {
                setSheet(false);
                props.onReply?.(message());
              }}
            >
              <MessageSquare aria-hidden="true" />
              {messages().replyInThread}
            </Button>
          </Show>
          <Show when={canEdit()}>
            <Button
              variant="ghost"
              onPress={() => {
                setSheet(false);
                props.onEdit?.(message());
              }}
            >
              <Pencil aria-hidden="true" />
              {messages().editMessage}
            </Button>
          </Show>
          <Show when={props.linkTo !== undefined}>
            <Button
              variant="ghost"
              onPress={() => {
                setSheet(false);
                void copyLink();
              }}
            >
              {messages().copyLink}
            </Button>
          </Show>
          <Show when={props.onPin !== undefined}>
            <Button
              variant="ghost"
              onPress={() => {
                setSheet(false);
                props.onPin?.(message(), message().pinned !== true);
              }}
            >
              <Pin aria-hidden="true" />
              {message().pinned === true ? messages().unpinMessage : messages().pinMessage}
            </Button>
          </Show>
          <Show when={canDelete()}>
            <Button
              variant="destructive"
              onPress={() => {
                setSheet(false);
                void remove();
              }}
            >
              {messages().deleteMessage}
            </Button>
          </Show>
        </div>
      </ResponsiveOverlay>
    </article>
  );
}

interface QuickReactionPickerProps {
  quick: readonly string[];
  emojiSource: EmojiSource | undefined;
  label: string;
  moreLabel: string;
  classes: Slots;
  onPick: (emoji: string) => void;
}

/** Slack-style quick reaction pill tray that expands into the full EmojiPicker on `+`. */
function QuickReactionPicker(props: QuickReactionPickerProps) {
  const [open, setOpen] = createSignal(false);
  const [expanded, setExpanded] = createSignal(false);
  function choose(emoji: string): void {
    setOpen(false);
    setExpanded(false);
    props.onPick(emoji);
  }
  return (
    <Popover
      isOpen={open()}
      onOpenChange={(next: boolean) => {
        setOpen(next);
        if (!next) setExpanded(false);
      }}
    >
      <PopoverTrigger>
        <IconButton label={props.label} variant="ghost" size="xs" tooltip={false}>
          <SmilePlus aria-hidden="true" />
        </IconButton>
      </PopoverTrigger>
      <PopoverContent
        placement="top start"
        aria-label={expanded() ? props.moreLabel : props.label}
        class={expanded() ? props.classes.quickTrayExpanded : props.classes.quickTray}
      >
        <Show
          when={expanded()}
          fallback={
            <>
              <For each={props.quick}>
                {(emoji: string) => (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    class={props.classes.quickEmoji}
                    aria-label={emoji}
                    onPress={() => choose(emoji)}
                  >
                    <span aria-hidden="true">{emoji}</span>
                  </Button>
                )}
              </For>
              <span class={props.classes.quickDivider} aria-hidden="true" />
              <IconButton
                class={props.classes.quickMore}
                label={props.moreLabel}
                variant="ghost"
                size="sm"
                tooltip={false}
                onPress={() => setExpanded(true)}
              >
                <Plus aria-hidden="true" />
              </IconButton>
            </>
          }
        >
          <EmojiPicker autoFocus source={props.emojiSource} onSelect={choose} />
        </Show>
      </PopoverContent>
    </Popover>
  );
}

export interface MessageAttachmentsProps {
  attachments: readonly ChatAttachment[];
  classes?: Slots;
  label?: string;
}

/**
 * The files sent with a message: pictures in a `Gallery` that opens the
 * `Lightbox`, audio and video in `MediaPlayer`, the rest as cards that
 * download.
 */
export function MessageAttachments(props: MessageAttachmentsProps) {
  function own(): Slots {
    return props.classes ?? messageItemStyles();
  }
  const messages = useArcMessages(WORDS);
  function images() {
    return props.attachments.filter((one) => one.kind === "image");
  }
  function players() {
    return props.attachments.filter((one) => one.kind === "video" || one.kind === "audio");
  }
  function files() {
    return props.attachments.filter((one) => one.kind === "file");
  }
  return (
    <div
      class={own().attachments}
      data-slot="message-item-attachments"
      role="group"
      aria-label={props.label ?? messages().attachments}
    >
      <Show when={images().length > 0}>
        <Gallery
          class={images().length === 1 ? singleImage : undefined}
          aria-label={props.label ?? messages().attachments}
          minItemWidth="7rem"
          aspectRatio={images().length === 1 ? 16 / 10 : undefined}
          images={images().map((one) => ({
            src: one.url,
            thumbnail: one.thumbnail,
            alt: one.alt ?? one.name,
          }))}
        />
      </Show>
      <For each={players}>
        {(one: ChatAttachment) => (
          <MediaPlayer
            kind={one.kind === "audio" ? "audio" : "video"}
            title={one.name}
            src={one.mimeType === undefined ? one.url : [{ src: one.url, type: one.mimeType }]}
            poster={one.thumbnail}
          />
        )}
      </For>
      <For each={files}>
        {(one: ChatAttachment) => (
          <Attachment class={own().file} data-slot="message-item-file">
            <AttachmentMedia>
              <FileText aria-hidden="true" />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>
                <a
                  href={one.url}
                  download={one.name}
                  aria-label={messages().downloadFile(one.name)}
                >
                  {one.name}
                </a>
              </AttachmentTitle>
              <Show when={one.size !== undefined}>
                <AttachmentDescription>
                  <Bytes value={one.size ?? 0} />
                </AttachmentDescription>
              </Show>
            </AttachmentContent>
          </Attachment>
        )}
      </For>
    </div>
  );
}
