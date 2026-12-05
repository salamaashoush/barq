import { type Child, Show, children, untrack } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { controllable } from "@barqjs/aria/utils";
import { Smile } from "@barqjs/lucide/icons/smile";
import type { ButtonVariant } from "@barqjs/ui/button";

import { IconButton, type IconButtonSize } from "@barqjs/arc";
import { useArcMessages } from "@barqjs/arc";
import { ResponsiveOverlay } from "@barqjs/arc";
import { arcLayer as arc, radius, space } from "@barqjs/arc/style";
import { type Customisable, parts } from "@barqjs/arc";
import type { EmojiEntry, EmojiSource } from "./emoji-data.ts";
import { EmojiPicker } from "./emoji-picker.tsx";
import * as english from "@barqjs/arc/english";

const WORDS = {
  emojiPicker: english.emojiPicker,
};

export const emojiButtonStyles = variants({
  slots: {
    root: arc({}),
    overlay: arc({
      '&[data-presentation="popover"]': {
        width: "min(21.5rem, calc(100vw - 2rem))",
        maxBlockSize: "min(32rem, calc(100dvh - 4rem))",
        padding: space.x3,
        borderRadius: radius.md,
        gap: "0px",
      },
    }),
    overlayHeader: arc({
      '&[data-slot="popover-header"]': {
        position: "absolute",
        width: "1px",
        height: "1px",
        padding: "0px",
        margin: "-1px",
        overflow: "hidden",
        clipPath: "inset(50%)",
        whiteSpace: "nowrap",
        borderWidth: "0px",
      },
    }),
    overlayBody: arc({ overflowY: "visible" }),
    picker: arc({}),
  },
});

type Slots = ReturnType<typeof emojiButtonStyles>;

export interface EmojiButtonProps extends Customisable<Slots> {
  /** An emoji was chosen; the picker has closed. */
  onSelect: (emoji: string, entry: EmojiEntry) => void;
  /** Names the button and the picker. @default arc's "Choose an emoji" */
  label?: string;
  /** The icon. @default a smiling face */
  children?: Child;
  /** Where the emoji come from. @default English, from emojibase */
  source?: EmojiSource;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** @default "sm" */
  size?: IconButtonSize;
  /** @default "ghost" */
  variant?: ButtonVariant;
  id?: string;
}

/**
 * An icon button that opens the `EmojiPicker`, a popover beside it on a wide
 * screen and a sheet under a finger, and closes once an emoji is chosen.
 *
 * ```tsx
 * <EmojiButton onSelect={(emoji) => insert(emoji)} />
 * <EmojiButton label="Add a reaction" onSelect={react}><SmilePlus /></EmojiButton>
 * ```
 *
 * The picker's search takes focus as it opens, and focus goes back to the
 * button as it closes.
 */
export function EmojiButton(props: EmojiButtonProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(emojiButtonStyles(), props.classes);
  }
  function label(): string {
    return props.label ?? messages().emojiPicker;
  }
  const icon = children(() => props.children);
  const [open, setOpen] = controllable<boolean>(
    () => props.open,
    () => untrack(() => props.defaultOpen) ?? false,
    (next) => props.onOpenChange?.(next),
  );
  return (
    <ResponsiveOverlay
      class={cls().overlay}
      classes={{ header: cls().overlayHeader, body: cls().overlayBody }}
      heading={label()}
      desktop="popover"
      open={open()}
      onOpenChange={setOpen}
      trigger={
        <IconButton
          id={props.id}
          class={arc(cls().root, props.class, props.className)}
          slot="emoji-button"
          label={label()}
          variant={props.variant ?? "ghost"}
          size={props.size ?? "sm"}
          tooltip={false}
        >
          <Show when={!icon.isEmpty()} fallback={<Smile aria-hidden="true" />}>
            {props.children}
          </Show>
        </IconButton>
      }
    >
      <EmojiPicker
        class={cls().picker}
        autoFocus
        source={props.source}
        onSelect={(emoji: string, entry: EmojiEntry) => {
          setOpen(false);
          props.onSelect(emoji, entry);
        }}
      />
    </ResponsiveOverlay>
  );
}
