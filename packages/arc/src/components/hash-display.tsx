import { Show } from "@barqjs/core";
import { variants } from "@barqjs/css";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import { fg, focus, gap, layout, rounded, type } from "../style/index.ts";
import { CopyButton } from "./copy-button.tsx";

export type HashTruncateMode = "middle" | "prefix" | "none";

/**
 * Formats a long cryptographic hash, transaction ID, DID, address, or commit
 * SHA into a compact readable token without losing start/end identifiability.
 */
export function shortenHash(value: string, chars = 6, mode: HashTruncateMode = "middle"): string {
  if (mode === "none" || chars <= 0) return value;
  if (mode === "prefix") {
    return value.length > chars ? value.slice(0, chars) : value;
  }
  if (value.length <= chars * 2 + 1) return value;
  return `${value.slice(0, chars)}…${value.slice(-chars)}`;
}

export const hashDisplayStyles = variants({
  slots: {
    root: arc(layout.inlineRow, gap[1], layout.minZero),
    code: arc(type.mono, type.xs, type.numeric, fg.default, { whiteSpace: "nowrap" }),
    link: arc(type.mono, type.xs, type.numeric, fg.link, focus.visible, rounded.xs, {
      whiteSpace: "nowrap",
      textDecorationLine: "none",
      ":hover": { textDecorationLine: "underline" },
    }),
  },
});

/** A shortened hash is one token and never breaks at its `-` or `_`; a whole one may wrap anywhere. */
const whole = arc({ whiteSpace: "normal", overflowWrap: "anywhere" });

export type HashDisplaySlots = ReturnType<typeof hashDisplayStyles>;

export interface HashDisplayProps extends Customisable<HashDisplaySlots> {
  /** Full hash, address, commit SHA, DID, or identifier. */
  value: string;
  /** Number of leading (and trailing, for `"middle"`) characters kept. @default 6 */
  chars?: number;
  /** Truncation strategy (`"middle"`, `"prefix"` for git SHAs, or `"none"`). @default "middle" */
  mode?: HashTruncateMode;
  /** Optional link URL (e.g. block/transaction/commit detail route). */
  href?: string;
  /** Show a one-click copy button beside the hash. @default true */
  copyable?: boolean;
  copyLabel?: string;
  id?: string;
}

/**
 * Monospace cryptographic hash, wallet address, DID, or commit SHA display with
 * deterministic middle/prefix truncation, full-value hover title, optional link,
 * and integrated clipboard copy.
 */
export function HashDisplay(props: HashDisplayProps) {
  function cls(): HashDisplaySlots {
    return parts(hashDisplayStyles(), props.classes);
  }

  function display(): string {
    return shortenHash(props.value, props.chars ?? 6, props.mode ?? "middle");
  }

  return (
    <span
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="hash-display"
      dir="ltr"
    >
      <Show
        when={props.href !== undefined}
        fallback={
          <code
            class={arc(cls().code, props.mode === "none" ? whole : undefined)}
            title={props.value}
          >
            {display()}
          </code>
        }
      >
        <a
          href={props.href}
          class={arc(cls().link, props.mode === "none" ? whole : undefined)}
          title={props.value}
        >
          {display()}
        </a>
      </Show>
      <Show when={props.copyable !== false}>
        <CopyButton value={props.value} label={props.copyLabel ?? "Copy value"} />
      </Show>
    </span>
  );
}
