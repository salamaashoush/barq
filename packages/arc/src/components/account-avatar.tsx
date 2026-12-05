import { Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Avatar, AvatarFallback, AvatarImage, type AvatarSize } from "@barqjs/ui/avatar";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";

export const accountAvatarStyles = variants({
  slots: {
    root: arc({}),
    image: arc({}),
    colours: arc({
      backgroundImage:
        "linear-gradient(var(--account-angle), oklch(0.74 0.15 var(--account-hue-a)), oklch(0.5 0.2 var(--account-hue-b)))",
    }),
  },
});

type Slots = ReturnType<typeof accountAvatarStyles>;

export interface AccountAvatarProps extends Customisable<Slots> {
  /** What the colours are drawn from, usually the address. One seed always draws one avatar. */
  seed: string;
  /** A picture the wallet holds for the account, drawn over the colours. */
  src?: string;
  /** @default "default" */
  size?: AvatarSize;
}

// FNV-1a: spread well enough that two addresses a character apart differ.
function hashOf(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index++) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** The angle and two hues an account's avatar is drawn with. */
export interface AccountColours {
  angle: number;
  hues: [number, number];
}

/** The colours an account's avatar is drawn with, from its seed. */
export function accountColours(seed: string): AccountColours {
  const hash = hashOf(seed);
  const first = hash % 360;
  return {
    angle: (hash >>> 9) % 360,
    hues: [first, (first + 40 + ((hash >>> 18) % 140)) % 360],
  };
}

/**
 * An account's avatar: two colours drawn from its address, so the same
 * account looks the same wherever it appears and two accounts look
 * different at a glance, or the picture its wallet holds. Decorative; the
 * account's name is read from the words beside it.
 */
export function AccountAvatar(props: AccountAvatarProps) {
  function cls(): Slots {
    return parts(accountAvatarStyles(), props.classes);
  }
  function style(): Record<string, string> {
    const { angle, hues } = accountColours(props.seed);
    return {
      "--account-angle": `${String(angle)}deg`,
      "--account-hue-a": String(hues[0]),
      "--account-hue-b": String(hues[1]),
    };
  }
  return (
    <Avatar
      class={arc(cls().root, props.class, props.className)}
      size={props.size}
      style={style()}
      data-slot="account-avatar"
    >
      <Show when={props.src !== undefined}>
        <AvatarImage class={cls().image} src={props.src} alt="" />
      </Show>
      <AvatarFallback class={cls().colours}>{""}</AvatarFallback>
    </Avatar>
  );
}
