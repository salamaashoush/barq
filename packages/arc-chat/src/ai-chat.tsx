import {
  type Child,
  For,
  Match,
  Show,
  Switch,
  children,
  createMemo,
  createSignal,
  createUniqueId,
} from "@barqjs/core";
import { keyframes, variants } from "@barqjs/css";
import { ArrowUp } from "@barqjs/lucide/icons/arrow-up";
import { Check } from "@barqjs/lucide/icons/check";
import { ChevronDown } from "@barqjs/lucide/icons/chevron-down";
import { CircleAlert } from "@barqjs/lucide/icons/circle-alert";
import { Hand } from "@barqjs/lucide/icons/hand";
import { RotateCcw } from "@barqjs/lucide/icons/rotate-ccw";
import { Square } from "@barqjs/lucide/icons/square";
import { Wrench } from "@barqjs/lucide/icons/wrench";
import { X } from "@barqjs/lucide/icons/x";
import { on } from "@barqjs/ui/conditions";
import { Button } from "@barqjs/ui/button";
import { Message, MessageContent } from "@barqjs/ui/message";
import { Bubble, BubbleContent } from "@barqjs/ui/bubble";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
} from "@barqjs/ui/message-scroller";
import { shimmer } from "@barqjs/ui/shimmer";
import { Spinner } from "@barqjs/ui/spinner";
import { Textarea } from "@barqjs/ui/textarea";

import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import {
  edge,
  fg,
  gap,
  glyph,
  layout,
  motion,
  place,
  plainList,
  rounded,
  space,
  surface,
  tone as tones,
  type,
} from "@barqjs/arc/style";
import { CopyButton } from "@barqjs/arc";
import { IconButton } from "@barqjs/arc";
import { useArcMessages } from "@barqjs/arc";
import { RichTextRenderer } from "@barqjs/arc-editor";
import { MessageAttachments } from "./message-item.tsx";
import type { ChatAttachment } from "./model.ts";
import * as english from "@barqjs/arc/english";

const WORDS = {
  assistant: english.assistant,
  suggestions: english.suggestions,
  jumpToLatest: english.jumpToLatest,
  you: english.you,
  generating: english.generating,
  replyFailed: english.replyFailed,
  stoppedGenerating: english.stoppedGenerating,
  sources: english.sources,
  regenerate: english.regenerate,
  toolState: english.toolState,
  showLess: english.showLess,
  showMore: english.showMore,
  toolInput: english.toolInput,
  toolOutput: english.toolOutput,
  approve: english.approve,
  reject: english.reject,
  messageAssistant: english.messageAssistant,
  send: english.send,
  stopGenerating: english.stopGenerating,
};

/** Where a tool the assistant called is. */
export type AIToolState =
  | "running"
  | "done"
  | "error"
  | "awaiting-approval"
  | "approved"
  | "rejected";

/** A tool the assistant called, or proposes to, in the transcript. */
export interface AIToolCall {
  id: string;
  /** What the tool is called, as the reader would say it: "search the docs". */
  name: string;
  state: AIToolState;
  /** What it was given, shown on request. */
  input?: unknown;
  /** What it answered, or a summary of the change it proposes. */
  output?: Child;
  error?: string;
}

/** Where something the assistant said came from. */
export interface AICitation {
  title: string;
  href: string;
  snippet?: string;
}

interface AITextPart {
  type: "text";
  text: string;
}

interface AIToolPart {
  type: "tool";
  call: AIToolCall;
}

export type AIPart = AITextPart | AIToolPart;

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  /** In order: markdown text and tool calls, as the reply arrives. */
  parts: readonly AIPart[];
  /** @default "done" */
  status?: "streaming" | "done" | "error" | "stopped";
  error?: string;
  citations?: readonly AICitation[];
  attachments?: readonly ChatAttachment[];
}

const streamPulse = keyframes`
  0%, 100% {
    opacity: 0.35;
  }
  50% {
    opacity: 1;
  }
`;

const streamingDot = arc(rounded.full, {
  width: "0.375rem",
  height: "0.375rem",
  backgroundColor: "currentColor",
  animationName: streamPulse,
  animationDuration: "1.2s",
  animationTimingFunction: "ease-in-out",
  animationIterationCount: "infinite",
  [on.reducedMotion]: { animationName: "none", opacity: 0.7 },
  [on.reducedMotionRoot]: { animationName: "none", opacity: 0.7 },
});

const toolChevron = arc(motion.transform, {
  width: space.x3_5,
  height: space.x3_5,
  "&[data-open]": { rotate: "180deg" },
});

export const aiChatStyles = variants({
  slots: {
    root: arc(layout.column, layout.minZeroBlock, place.fill, gap[2]),
    transcript: arc(layout.grow, layout.minZeroBlock),
    content: arc({ paddingInline: space.x3, paddingBlock: space.x3 }),
    message: arc({}),
    text: arc({}),
    tool: arc(surface.bordered, rounded.md, layout.column, gap[1.5], {
      padding: space.x2,
      maxInlineSize: "100%",
    }),
    toolHeader: arc(layout.row, gap[2], type.label, glyph.md, fg.tone),
    toolToggle: arc(fg.muted, gap[1], { marginInlineStart: "auto" }),
    toolDetails: arc(type.meta, {
      "& pre": { overflowX: "auto", whiteSpace: "pre-wrap" },
    }),
    toolActions: arc(layout.row, gap[2]),
    status: arc(layout.row, gap[2], type.meta),
    streaming: arc(layout.inlineRow, gap[1.5], type.meta, { alignItems: "center" }),
    error: arc(layout.row, gap[1.5], type.meta, fg.danger, glyph.sm),
    sources: arc(layout.column, gap[1], type.meta),
    sourceList: arc(plainList, layout.column, gap[0.5], { counterReset: "source" }),
    actions: arc(layout.row, gap[1]),
    empty: arc(layout.column, layout.centre, gap[3], type.meta, { padding: space.x4 }),
    suggestions: arc(plainList, layout.row, layout.wrap, layout.centre, gap[2]),
    composer: arc(layout.row, gap[2], edge.top, {
      alignItems: "flex-end",
      paddingInline: space.x3,
      paddingBlock: space.x2,
    }),
    input: arc(layout.grow, layout.minZero, {
      minBlockSize: space.x9,
      maxBlockSize: "12rem",
      resize: "none",
    }),
    send: arc(rounded.full, layout.noShrink),
  },
});

type Slots = ReturnType<typeof aiChatStyles>;

export interface AIChatPanelProps extends Customisable<Slots> {
  messages: readonly AIMessage[];
  /** Names the panel. @default arc's "Assistant" */
  "aria-label"?: string;
  /** The reader sent a message, from the composer or a suggestion. */
  onSend: (text: string) => void;
  /** Stop the reply being written. Shown in place of Send while a reply streams. */
  onStop?: () => void;
  /** Write the last reply again. */
  onRegenerate?: (message: AIMessage) => void;
  onApprove?: (call: AIToolCall, message: AIMessage) => void;
  onReject?: (call: AIToolCall, message: AIMessage) => void;
  /** Offered while the conversation is empty. */
  suggestions?: readonly string[];
  /** Above the suggestions while the conversation is empty. */
  empty?: Child;
  /** In place of the built-in composer: `ChatComposer` from `@barqjs/arc-chat`. */
  composer?: Child;
  /** @default arc's "Message the assistant" */
  placeholder?: string;
}

/**
 * A conversation with an assistant, in a page or a `DockedPanel`: the reply
 * written out as markdown while it streams, the tools it calls as it calls
 * them, proposed changes to approve or reject, sources, Stop, Regenerate and
 * a copy of each reply.
 *
 * ```tsx
 * <AIChatPanel
 *   messages={chat.messages()}
 *   onSend={chat.send}
 *   onStop={chat.stop}
 *   onRegenerate={chat.regenerate}
 *   onApprove={(call) => chat.approve(call.id)}
 *   onReject={(call) => chat.reject(call.id)}
 *   suggestions={["Summarise this page", "What changed this week?"]}
 * />
 * ```
 *
 * The transcript is ui's `MessageScroller`: it follows the reply as it grows
 * until the reader scrolls up, and its log is busy while a reply streams so
 * a screen reader hears it once it is finished. Text is drawn by
 * `RichTextRenderer` from markdown, block by block as it arrives. Enter
 * sends and Shift+Enter starts a new line.
 */
export function AIChatPanel(props: AIChatPanelProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(aiChatStyles(), props.classes);
  }
  function streaming(): boolean {
    return props.messages.some((one) => one.status === "streaming");
  }
  function lastAssistant(): AIMessage | undefined {
    return props.messages.findLast((one) => one.role === "assistant");
  }
  const composer = children(() => props.composer);
  return (
    <section
      class={arc(cls().root, props.class, props.className)}
      data-slot="ai-chat"
      aria-label={props["aria-label"] ?? messages().assistant}
    >
      <Show
        when={props.messages.length > 0}
        fallback={
          <div class={arc(cls().transcript, cls().empty)} data-slot="ai-chat-empty">
            {props.empty}
            <Show when={(props.suggestions?.length ?? 0) > 0}>
              <ul class={cls().suggestions} aria-label={messages().suggestions}>
                <For each={props.suggestions ?? []}>
                  {(suggestion: string) => (
                    <li>
                      <Button
                        variant="outline"
                        size="sm"
                        data-slot="ai-chat-suggestion"
                        onPress={() => props.onSend(suggestion)}
                      >
                        {suggestion}
                      </Button>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>
        }
      >
        <MessageScroller class={cls().transcript} data-slot="ai-chat-transcript">
          <MessageScrollerViewport aria-label={props["aria-label"] ?? messages().assistant}>
            <MessageScrollerContent class={cls().content} aria-busy={streaming()}>
              <For each={() => props.messages}>
                {(message: AIMessage) => (
                  <MessageScrollerItem
                    messageId={message.id}
                    scrollAnchor={message.role === "user"}
                  >
                    <Turn
                      message={message}
                      classes={cls()}
                      last={lastAssistant()?.id === message.id}
                      handlers={props}
                    />
                  </MessageScrollerItem>
                )}
              </For>
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton label={messages().jumpToLatest} />
        </MessageScroller>
      </Show>
      <Show when={composer.isEmpty()} fallback={composer()}>
        <Composer
          classes={cls()}
          streaming={streaming()}
          placeholder={props.placeholder}
          onSend={(text) => props.onSend(text)}
          onStop={props.onStop}
        />
      </Show>
    </section>
  );
}

interface OpenFence {
  char: string;
  len: number;
}

interface IncompleteLink {
  start: number;
  label: string;
}

function appendClosingBeforeSpace(text: string, closing: string): string {
  const trimmed = text.trimEnd();
  return `${trimmed}${closing}${text.slice(trimmed.length)}`;
}

function findMatchingBracket(text: string, openIndex: number): number {
  let codeTicks = 0;
  for (let i = openIndex + 1; i < text.length; i++) {
    const ch = text[i];
    if (codeTicks > 0) {
      if (ch === "`") {
        let count = 0;
        while (i + count < text.length && text[i + count] === "`") count++;
        if (count === codeTicks) codeTicks = 0;
        i += count - 1;
      }
      continue;
    }
    if (ch === "\\" && i + 1 < text.length) {
      i++;
      continue;
    }
    if (ch === "\n") return -1;
    if (ch === "`") {
      let count = 0;
      while (i + count < text.length && text[i + count] === "`") count++;
      codeTicks = count;
      i += count - 1;
      continue;
    }
    if (ch === "[") return -1;
    if (ch === "]") return i;
  }
  return -1;
}

function findMatchingParen(text: string, openIndex: number): number {
  let depth = 1;
  for (let i = openIndex + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i++;
      continue;
    }
    if (ch === "\n") return -1;
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function closeInlineMarkdown(input: string): string {
  let tail = input;
  let inCode = 0;
  let codeStart = -1;
  let boldOpen: number | null = null;
  let italicOpen: number | null = null;
  let danglingStarStart: number | null = null;
  let partialBoldClose = false;
  let incompleteLink: IncompleteLink | null = null;
  let lineStart = true;

  for (let i = 0; i < tail.length;) {
    const ch = tail[i];
    if (inCode > 0) {
      if (ch === "`") {
        let count = 0;
        while (i + count < tail.length && tail[i + count] === "`") count++;
        if (count === inCode) {
          inCode = 0;
          codeStart = -1;
        }
        i += count;
        continue;
      }
      i++;
      continue;
    }

    if (ch === "\\" && i + 1 < tail.length) {
      lineStart = false;
      i += 2;
      continue;
    }

    if (ch === "\n") {
      lineStart = true;
      i++;
      continue;
    }

    if (lineStart) {
      if (ch === " ") {
        i++;
        continue;
      }
      if (
        (ch === "*" || ch === "-" || ch === "+") &&
        (tail[i + 1] === " " || tail[i + 1] === "\t")
      ) {
        lineStart = false;
        i += 2;
        continue;
      }
      lineStart = false;
    }

    if (ch === "`") {
      let count = 0;
      while (i + count < tail.length && tail[i + count] === "`") count++;
      inCode = count;
      codeStart = i;
      i += count;
      continue;
    }

    if (ch === "[") {
      const closeBracket = findMatchingBracket(tail, i);
      if (closeBracket !== -1 && tail[closeBracket + 1] === "(") {
        const closeParen = findMatchingParen(tail, closeBracket + 1);
        if (closeParen !== -1) {
          i = closeParen + 1;
          continue;
        }
        incompleteLink = { start: i, label: tail.slice(i + 1, closeBracket) };
        break;
      }
      i++;
      continue;
    }

    if (ch === "*") {
      let run = 0;
      while (i + run < tail.length && tail[i + run] === "*") run++;
      const prevChar = i > 0 ? tail[i - 1]! : "";
      const nextChar = i + run < tail.length ? tail[i + run]! : "";
      const prevSpace = prevChar === "" || /\s/.test(prevChar);
      const nextSpace = nextChar === "" || /\s/.test(nextChar);
      const atEnd = i + run === tail.length;

      if (run >= 3) {
        if (boldOpen !== null && italicOpen !== null && !prevSpace) {
          boldOpen = null;
          italicOpen = null;
        } else if (boldOpen === null && italicOpen === null) {
          if (!nextSpace) {
            boldOpen = i;
            italicOpen = i + 2;
          } else if (atEnd) {
            danglingStarStart = i;
          }
        } else if (boldOpen !== null && !prevSpace) {
          boldOpen = null;
          if (!nextSpace) italicOpen = i + 2;
          else if (atEnd) danglingStarStart = i + 2;
        } else if (italicOpen !== null && !prevSpace) {
          italicOpen = null;
          if (!nextSpace) boldOpen = i + 1;
          else if (atEnd) danglingStarStart = i + 1;
        }
      } else if (run === 2) {
        if (boldOpen !== null && !prevSpace) {
          boldOpen = null;
        } else if (boldOpen === null) {
          if (!nextSpace) {
            boldOpen = i;
          } else if (atEnd) {
            danglingStarStart = i;
          }
        } else if (atEnd) {
          danglingStarStart = i;
        }
      } else {
        if (italicOpen !== null && !prevSpace) {
          italicOpen = null;
        } else if (boldOpen !== null && !prevSpace && atEnd) {
          partialBoldClose = true;
        } else if (italicOpen === null) {
          if (!nextSpace) {
            italicOpen = i;
          } else if (atEnd) {
            danglingStarStart = i;
          }
        } else if (atEnd) {
          danglingStarStart = i;
        }
      }

      i += run;
      continue;
    }

    i++;
  }

  if (incompleteLink !== null) {
    return closeInlineMarkdown(tail.slice(0, incompleteLink.start) + incompleteLink.label);
  }

  if (inCode > 0) {
    const inner = tail.slice(codeStart + inCode);
    tail = inner === "" ? tail.slice(0, codeStart) : `${tail}${"`".repeat(inCode)}`;
  }

  if (danglingStarStart !== null) {
    tail = tail.slice(0, danglingStarStart);
  }

  if (partialBoldClose) {
    return `${tail}*`;
  }

  if (boldOpen !== null && italicOpen !== null) {
    if (boldOpen < italicOpen) {
      if (tail.slice(italicOpen + 1).trim() === "") {
        tail = tail.slice(0, italicOpen);
        italicOpen = null;
      } else {
        return appendClosingBeforeSpace(tail, "***");
      }
    } else if (tail.slice(boldOpen + 2).trim() === "") {
      tail = tail.slice(0, boldOpen);
      boldOpen = null;
    } else {
      return appendClosingBeforeSpace(tail, "***");
    }
  }

  if (boldOpen !== null) {
    if (tail.slice(boldOpen + 2).trim() === "") {
      return tail.slice(0, boldOpen);
    }
    return appendClosingBeforeSpace(tail, "**");
  }

  if (italicOpen !== null) {
    if (tail.slice(italicOpen + 1).trim() === "") {
      return tail.slice(0, italicOpen);
    }
    return appendClosingBeforeSpace(tail, "*");
  }

  return tail;
}

/**
 * Auto-closes or strips incomplete trailing markdown tokens while an assistant
 * reply is streaming so raw delimiters never flash before their closing token
 * arrives.
 */
export function closeIncompleteMarkdown(text: string): string {
  if (text === "") return "";

  const lines = text.split("\n");
  let openFence: OpenFence | null = null;
  let offset = 0;
  let lastFenceEnd = 0;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const lineEnd = offset + line.length + (index < lines.length - 1 ? 1 : 0);
    if (openFence === null) {
      const open = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (open !== null) {
        const marker = open[1]!;
        const info = open[2] ?? "";
        if (marker[0] !== "`" || !info.includes("`")) {
          openFence = { char: marker[0]!, len: marker.length };
        }
      }
    } else {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (close !== null) {
        const marker = close[1]!;
        if (marker[0] === openFence.char && marker.length >= openFence.len) {
          openFence = null;
          lastFenceEnd = lineEnd;
        }
      }
    }
    offset = lineEnd;
  }

  if (openFence !== null) {
    const closing = openFence.char.repeat(openFence.len);
    const lastLine = lines.at(-1) ?? "";
    const partialClose = new RegExp(`^ {0,3}${openFence.char}{1,${openFence.len - 1}}\\s*$`);
    if (lines.length > 1 && partialClose.test(lastLine)) {
      lines[lines.length - 1] = closing;
      return lines.join("\n");
    }
    return text.endsWith("\n") ? `${text}${closing}` : `${text}\n${closing}`;
  }

  const afterFences = text.slice(lastFenceEnd);
  const paragraphBreak = afterFences.lastIndexOf("\n\n");
  const tailStart = paragraphBreak === -1 ? lastFenceEnd : lastFenceEnd + paragraphBreak + 2;
  const prefix = text.slice(0, tailStart);
  const tail = text.slice(tailStart);

  return prefix + closeInlineMarkdown(tail);
}

function textOf(message: AIMessage): string {
  return message.parts
    .filter((part): part is AITextPart => part.type === "text")
    .map((part) => part.text)
    .join("\n\n");
}

interface TurnProps {
  message: AIMessage;
  classes: Slots;
  last: boolean;
  handlers: AIChatPanelProps;
}

function Turn(props: TurnProps) {
  const messages = useArcMessages(WORDS);
  function message(): AIMessage {
    return props.message;
  }
  function mine(): boolean {
    return message().role === "user";
  }
  function streaming(): boolean {
    return message().status === "streaming";
  }
  return (
    <article
      class={props.classes.message}
      data-slot="ai-chat-message"
      data-role={message().role}
      data-status={message().status ?? "done"}
      aria-label={mine() ? messages().you : messages().assistant}
    >
      <Message align={mine() ? "end" : "start"}>
        <MessageContent>
          <Show when={(message().attachments?.length ?? 0) > 0}>
            <MessageAttachments attachments={message().attachments ?? []} />
          </Show>
          <For each={() => message().parts}>
            {(part: AIPart) => (
              <Switch>
                <Match when={part.type === "text" && mine()}>
                  <Bubble align="end" variant="secondary">
                    <BubbleContent
                      class={arc(props.classes.text, type.written)}
                      data-slot="ai-chat-text"
                    >
                      {(part as AITextPart).text}
                    </BubbleContent>
                  </Bubble>
                </Match>
                <Match when={part.type === "text"}>
                  <div class={props.classes.text} data-slot="ai-chat-text">
                    <RichTextRenderer
                      markdown={
                        streaming()
                          ? closeIncompleteMarkdown((part as AITextPart).text)
                          : (part as AITextPart).text
                      }
                      size="sm"
                    />
                  </div>
                </Match>
                <Match when={part.type === "tool"}>
                  <ToolCall
                    call={(part as AIToolPart).call}
                    message={message()}
                    classes={props.classes}
                    handlers={props.handlers}
                  />
                </Match>
              </Switch>
            )}
          </For>
          <Show when={streaming() && textOf(message()) === ""}>
            <p
              class={arc(props.classes.status, shimmer)}
              data-slot="ai-chat-generating"
              role="status"
            >
              {messages().generating}
            </p>
          </Show>
          <Show when={streaming() && textOf(message()) !== ""}>
            <span
              class={props.classes.streaming}
              data-slot="ai-chat-streaming"
              role="status"
              aria-label={messages().generating}
            >
              <span class={streamingDot} aria-hidden="true" />
            </span>
          </Show>
          <Show when={message().status === "error"}>
            <p class={props.classes.error} data-slot="ai-chat-error" role="alert">
              <CircleAlert aria-hidden="true" />
              {message().error ?? messages().replyFailed}
            </p>
          </Show>
          <Show when={message().status === "stopped"}>
            <p class={props.classes.status} data-slot="ai-chat-stopped">
              {messages().stoppedGenerating}
            </p>
          </Show>
          <Show when={(message().citations?.length ?? 0) > 0}>
            <section
              class={props.classes.sources}
              data-slot="ai-chat-sources"
              aria-label={messages().sources}
            >
              <span class={type.label}>{messages().sources}</span>
              <ol class={props.classes.sourceList}>
                <For each={() => message().citations ?? []}>
                  {(citation: AICitation) => (
                    <li>
                      <a href={citation.href} title={citation.snippet}>
                        {citation.title}
                      </a>
                    </li>
                  )}
                </For>
              </ol>
            </section>
          </Show>
          <Show when={!mine() && !streaming()}>
            <div class={props.classes.actions} data-slot="ai-chat-actions">
              <CopyButton value={textOf(message())} />
              <Show when={props.last && props.handlers.onRegenerate !== undefined}>
                <IconButton
                  label={messages().regenerate}
                  variant="ghost"
                  size="sm"
                  tooltip={false}
                  onPress={() => props.handlers.onRegenerate?.(message())}
                >
                  <RotateCcw aria-hidden="true" />
                </IconButton>
              </Show>
            </div>
          </Show>
        </MessageContent>
      </Message>
    </article>
  );
}

const TOOL_TONE: Record<AIToolState, "info" | "success" | "danger" | "warning" | "neutral"> = {
  running: "info",
  done: "success",
  error: "danger",
  "awaiting-approval": "warning",
  approved: "success",
  rejected: "neutral",
};

interface ToolCallProps {
  call: AIToolCall;
  message: AIMessage;
  classes: Slots;
  handlers: AIChatPanelProps;
}

function ToolCall(props: ToolCallProps) {
  const messages = useArcMessages(WORDS);
  const detailsId = createUniqueId();
  const [open, setOpen] = createSignal(false);
  function call(): AIToolCall {
    return props.call;
  }
  const input = createMemo((): string | undefined => {
    if (!open()) return undefined;
    const given = call().input;
    if (given === undefined) return undefined;
    return typeof given === "string" ? given : JSON.stringify(given, null, 2);
  });
  function hasDetails(): boolean {
    return call().input !== undefined || call().output !== undefined;
  }
  return (
    <div
      class={arc(tones[TOOL_TONE[call().state]], props.classes.tool)}
      data-slot="ai-chat-tool"
      data-state={call().state}
      role="group"
      aria-label={messages().toolState(call().name, call().state)}
    >
      <div class={props.classes.toolHeader} data-slot="ai-chat-tool-header">
        <Switch fallback={<Wrench aria-hidden="true" />}>
          <Match when={call().state === "running"}>
            <Spinner />
          </Match>
          <Match when={call().state === "done" || call().state === "approved"}>
            <Check aria-hidden="true" />
          </Match>
          <Match when={call().state === "error"}>
            <CircleAlert aria-hidden="true" />
          </Match>
          <Match when={call().state === "awaiting-approval"}>
            <Hand aria-hidden="true" />
          </Match>
          <Match when={call().state === "rejected"}>
            <X aria-hidden="true" />
          </Match>
        </Switch>
        <span role="status">{messages().toolState(call().name, call().state)}</span>
        <Show when={hasDetails()}>
          <Button
            variant="ghost"
            size="xs"
            class={props.classes.toolToggle}
            aria-expanded={open()}
            aria-controls={detailsId}
            onPress={() => {
              setOpen(!open());
            }}
          >
            {open() ? messages().showLess : messages().showMore}
            <ChevronDown
              class={toolChevron}
              data-open={open() ? "" : undefined}
              aria-hidden="true"
            />
          </Button>
        </Show>
      </div>
      <div
        id={detailsId}
        class={props.classes.toolDetails}
        hidden={!open()}
        data-slot="ai-chat-tool-details"
      >
        <Show when={open()}>
          <Show when={input() !== undefined}>
            <p>{messages().toolInput}</p>
            <pre>
              <code>{input()}</code>
            </pre>
          </Show>
          <Show when={call().output !== undefined}>
            <p>{messages().toolOutput}</p>
            <div>{call().output}</div>
          </Show>
        </Show>
      </div>
      <Show when={call().error !== undefined}>
        <p class={props.classes.error}>{call().error}</p>
      </Show>
      <Show when={call().state === "awaiting-approval"}>
        <div class={props.classes.toolActions} data-slot="ai-chat-tool-actions">
          <Button size="sm" onPress={() => props.handlers.onApprove?.(call(), props.message)}>
            {messages().approve}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onPress={() => props.handlers.onReject?.(call(), props.message)}
          >
            {messages().reject}
          </Button>
        </div>
      </Show>
    </div>
  );
}

interface ComposerProps {
  classes: Slots;
  streaming: boolean;
  placeholder: string | undefined;
  onSend: (text: string) => void;
  onStop: (() => void) | undefined;
}

function Composer(props: ComposerProps) {
  const messages = useArcMessages(WORDS);
  const [text, setText] = createSignal("");
  function send(): void {
    const value = text().trim();
    if (value === "" || props.streaming) return;
    props.onSend(value);
    setText("");
  }
  return (
    <form
      class={props.classes.composer}
      data-slot="ai-chat-composer"
      onSubmit={(event: SubmitEvent) => {
        event.preventDefault();
        send();
      }}
    >
      <Textarea
        class={props.classes.input}
        aria-label={messages().messageAssistant}
        placeholder={props.placeholder ?? messages().messageAssistant}
        value={text()}
        onInput={(event: Event) => setText((event.currentTarget as HTMLTextAreaElement).value)}
        onKeyDown={(event: KeyboardEvent) => {
          if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
          event.preventDefault();
          send();
        }}
      />
      <Show
        when={props.streaming && props.onStop !== undefined}
        fallback={
          <IconButton
            class={props.classes.send}
            label={messages().send}
            size="lg"
            variant={text().trim() === "" || props.streaming ? "outline" : "default"}
            tooltip={false}
            isDisabled={text().trim() === "" || props.streaming}
            onPress={send}
          >
            <ArrowUp aria-hidden="true" />
          </IconButton>
        }
      >
        <IconButton
          class={props.classes.send}
          label={messages().stopGenerating}
          size="lg"
          variant="secondary"
          tooltip={false}
          onPress={() => props.onStop?.()}
        >
          <Square aria-hidden="true" />
        </IconButton>
      </Show>
    </form>
  );
}
