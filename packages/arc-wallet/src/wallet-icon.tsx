import { type Child, Show, children } from "@barqjs/core";
import { variants } from "@barqjs/css";

import { type Customisable, accountColours, parts } from "@barqjs/arc";
import { arcLayer as arc, layout, space } from "@barqjs/arc/style";

import { size } from "./style.ts";

export const walletIconStyles = variants({
  slots: {
    // An app's icon as a phone draws one: a rounded square, the logo to its
    // edges, and a hairline inside so a white logo keeps its shape on white.
    root: arc(layout.inlineCentre, layout.noShrink, layout.relative, {
      inlineSize: "var(--wallet-icon)",
      blockSize: "var(--wallet-icon)",
      borderRadius: "28%",
      overflow: "hidden",
      backgroundColor: "var(--muted)",
      "&::after": {
        content: '""',
        position: "absolute",
        inset: "0",
        borderRadius: "inherit",
        boxShadow: "inset 0 0 0 1px color-mix(in oklab, var(--foreground) 10%, transparent)",
        pointerEvents: "none",
      },
      "& > :is(img, svg)": { inlineSize: "100%", blockSize: "100%", objectFit: "cover" },
    }),
    initial: arc(layout.centre, {
      inlineSize: "100%",
      blockSize: "100%",
      color: "#ffffff",
      fontWeight: "var(--font-weight-semibold)",
      fontSize: "calc(var(--wallet-icon) * 0.42)",
      lineHeight: "1",
      backgroundImage:
        "linear-gradient(135deg, oklch(0.62 0.16 var(--wallet-hue)), oklch(0.44 0.17 calc(var(--wallet-hue) + 40)))",
    }),
  },
  variants: {
    size: {
      sm: { root: arc({ "--wallet-icon": size.markSmall }) },
      md: { root: arc({ "--wallet-icon": size.mark }) },
      lg: { root: arc({ "--wallet-icon": space.x12 }) },
      xl: { root: arc({ "--wallet-icon": size.stage }) },
    },
  },
  defaults: { size: "md" },
});

type Slots = ReturnType<typeof walletIconStyles>;

export type WalletIconSize = "sm" | "md" | "lg" | "xl";

export interface WalletIconProps extends Customisable<Slots> {
  /** The wallet's or the app's name: its first letter is drawn when there is no icon. */
  name: string;
  /** Its logo: an image's address, or an element drawn to the tile's edges. */
  icon?: Child;
  /** @default "md" */
  size?: WalletIconSize;
}

/**
 * A wallet's or an app's icon in a rounded square. With no logo it draws the
 * name's first letter on a colour taken from the name, so two wallets without
 * one still look different.
 *
 * ```tsx
 * <WalletIcon name="Acme Wallet" icon="https://example.com/icon.png" />
 * ```
 */
export function WalletIcon(props: WalletIconProps) {
  function cls(): Slots {
    return parts(walletIconStyles({ size: props.size ?? "md" }), props.classes);
  }
  const drawn = children(() => (typeof props.icon === "string" ? undefined : props.icon));
  function src(): string | undefined {
    return typeof props.icon === "string" ? props.icon : undefined;
  }
  return (
    <span
      class={arc(cls().root, props.class, props.className)}
      data-slot="wallet-icon"
      aria-hidden="true"
    >
      <Show
        when={src() !== undefined || !drawn.isEmpty()}
        fallback={
          <span
            class={cls().initial}
            style={{ "--wallet-hue": String(accountColours(props.name).hues[0]) }}
          >
            {props.name.trim().charAt(0).toUpperCase()}
          </span>
        }
      >
        <Show when={src()} fallback={drawn()}>
          {(address: () => string) => <img src={address()} alt="" />}
        </Show>
      </Show>
    </span>
  );
}
