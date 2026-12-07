import { Show } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Button as AriaButton } from "@barqjs/aria/button";
import { Check } from "@barqjs/lucide/icons/check";
import { Copy } from "@barqjs/lucide/icons/copy";
import { clipboard } from "@barqjs/primitives/clipboard";
import { on } from "@barqjs/ui/conditions";
import { srOnly } from "@barqjs/ui/sr-only";

import { type Customisable, parts, useArcMessages } from "@barqjs/arc";
import * as english from "@barqjs/arc/english";
import { arcLayer as arc, fg, layout, rounded, space, tone, type } from "@barqjs/arc/style";

import { shortAddress } from "./short-address.ts";
import { kit } from "./style.ts";

const WORDS = {
  copied: english.copied,
  copyFailed: english.copyFailed,
  walletCopyAddress: english.walletCopyAddress,
};

export const addressChipStyles = variants({
  slots: {
    root: arc(layout.inlineRow, layout.minZero),
    button: arc(kit.plain, layout.inlineRow, layout.minZero, rounded.full, fg.muted, {
      gap: space.x1_5,
      maxInlineSize: "100%",
      [on.hover]: { "&[data-hovered]": { color: "var(--foreground)" } },
      "&[data-copied]": { color: "var(--arc-tone-foreground)" },
    }),
    text: arc(type.mono, type.xs, type.numeric, layout.nowrap, {
      overflow: "hidden",
      textOverflow: "ellipsis",
    }),
    icon: arc(layout.inlineCentre, layout.noShrink, {
      "& > svg": { inlineSize: "0.875em", blockSize: "0.875em" },
    }),
    status: srOnly,
    lines: arc(layout.column, layout.minZero, { gap: "1px" }),
    label: arc(type.sm, fg.default),
  },
  variants: {
    variant: {
      // A pill of its own: the address under an account's name.
      chip: {
        button: arc({
          paddingInline: space.x2,
          paddingBlock: "2px",
          backgroundColor: "color-mix(in oklab, var(--foreground) 5%, transparent)",
          [on.hover]: {
            "&[data-hovered]": {
              backgroundColor: "color-mix(in oklab, var(--foreground) 9%, transparent)",
            },
          },
        }),
      },
      // The address alone, in a row that already has an edge.
      text: {},
      // A row of its own under a name for it: the whole row copies, and the
      // address has the row's width, so a long prefix is not what gets cut.
      row: {
        root: arc(layout.row, layout.fill),
        button: arc(layout.row, layout.fill, rounded.none, {
          justifyContent: "space-between",
          gap: space.x3,
          textAlign: "start",
          [on.hover]: {
            "&[data-hovered]": {
              backgroundColor: "color-mix(in oklab, var(--foreground) 4%, transparent)",
            },
          },
          "&[data-pressed]": {
            backgroundColor: "color-mix(in oklab, var(--foreground) 7%, transparent)",
          },
        }),
        icon: arc({ fontSize: "1rem" }),
      },
    },
  },
  defaults: { variant: "chip" },
});

type Slots = ReturnType<typeof addressChipStyles>;

export interface AddressChipProps extends Customisable<Slots> {
  /** The whole address: what is copied, and the title. */
  address: string;
  /** Characters kept after the prefix. @default 6 */
  head?: number;
  /** Characters kept from the end. @default 4 */
  tail?: number;
  /** @default "chip" */
  variant?: "chip" | "text" | "row";
  /** What kind of address it is, over it in a `row`: "Shielded". */
  name?: string;
  /** What a screen reader calls the button. @default "Copy address" */
  label?: string;
  onCopy?: (address: string) => void;
}

/**
 * An address cut to what tells it apart, which copies the whole one when
 * pressed and says that it did: the copy icon turns to a check for a moment.
 * The whole chip is the button, so there is no small icon to aim at.
 *
 * ```tsx
 * <AddressChip address="k:3f9a1c0e8b7d6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0" />
 * ```
 */
export function AddressChip(props: AddressChipProps) {
  const messages = useArcMessages(WORDS);
  const copier = clipboard({ resetAfter: 1600 });
  function cls(): Slots {
    return parts(addressChipStyles({ variant: props.variant ?? "chip" }), props.classes);
  }
  function copy(): void {
    const address = props.address;
    copier.copy(address).then(
      () => props.onCopy?.(address),
      () => {},
    );
  }
  function said(): string {
    if (copier.copied()) return messages().copied;
    return copier.error() === undefined ? "" : messages().copyFailed;
  }
  return (
    <span class={arc(cls().root, props.class, props.className)} data-slot="address-chip-root">
      <AriaButton
        class={arc(cls().button, tone.success)}
        data-slot="address-chip"
        data-copied={copier.copied() ? "" : undefined}
        aria-label={`${props.label ?? messages().walletCopyAddress}: ${props.name ?? props.address}`}
        onPress={copy}
      >
        <span class={cls().lines}>
          <Show when={props.name !== undefined}>
            <span class={cls().label}>{props.name}</span>
          </Show>
          <span class={cls().text} dir="ltr" title={props.address}>
            {shortAddress(props.address, props.head, props.tail)}
          </span>
        </span>
        <span class={cls().icon} aria-hidden="true">
          <Show when={copier.copied()} fallback={<Copy />}>
            <Check />
          </Show>
        </span>
      </AriaButton>
      <span role="status" class={cls().status}>
        {said()}
      </span>
    </span>
  );
}
