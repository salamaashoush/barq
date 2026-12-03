import { Show, createSignal } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { LockKeyhole } from "@barqjs/lucide/icons/lock-keyhole";
import { Button } from "@barqjs/ui/button";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
  gap,
  glyph,
  layout,
  place,
  rounded,
  space,
  tone,
  type,
} from "../style/index.ts";
import { InlineAlert } from "./alert.tsx";
import { confirm } from "./confirm.tsx";
import { serverMessage } from "./server-message.ts";

export type EditingHoldState = "held" | "taken";

export interface EditingHoldUnsaved {
  onCopy: () => void;
  onCompare: () => void;
  copyLabel?: string;
  compareLabel?: string;
}

export const editingHoldStyles = variants({
  slots: {
    root: arc(
      tone.warning,
      bg.tone,
      edge.all,
      edge.tone,
      rounded.lg,
      layout.row,
      layout.wrap,
      gap[3],
      place.paddedBar,
      { paddingBlock: space.x3 },
    ),
    message: arc(layout.row, gap[2], layout.grow, layout.minZero, type.body, {
      flexBasis: "16rem",
      alignItems: "flex-start",
    }),
    icon: arc(fg.tone, glyph.md, layout.noShrink, { marginBlockStart: space.x0_5 }),
    actions: arc(layout.row, layout.wrap, gap[2], layout.noShrink),
  },
});

export type EditingHoldSlots = ReturnType<typeof editingHoldStyles>;

export interface EditingHoldProps extends Customisable<EditingHoldSlots> {
  /**
   * `"held"`: another person currently holds the edit lock (read-only mode).
   * `"taken"`: someone took the lock over while this user was editing.
   */
  state: EditingHoldState;
  /** Name of the current lock holder. */
  holder: string;
  /** Human-readable timestamp or relative duration since the hold started. */
  since: string;
  /** Requests taking over the lock (wrapped with a confirmation prompt). */
  onTakeOver?: () => unknown;
  taking?: boolean;
  /** Actions for unsaved local edits when `state === "taken"`. */
  unsaved?: EditingHoldUnsaved;
  takeOverLabel?: string;
  confirmTitle?: string;
  confirmDescription?: string;
  id?: string;
}

/**
 * Status banner displayed above a collaboratively edited document when another
 * person holds the editing lock or has taken it over. Offers a confirmed
 * "Take over" flow and copy/compare recovery when local changes weren't saved.
 */
export function EditingHold(props: EditingHoldProps) {
  const [error, setError] = createSignal<string | undefined>(undefined, { ownedWrite: true });

  function cls(): EditingHoldSlots {
    return parts(editingHoldStyles(), props.classes);
  }

  function summaryText(): string {
    if (props.state === "held") {
      return `${props.holder} has been editing this since ${props.since}. You are viewing a read-only copy.`;
    }
    const base = `${props.holder} took over editing ${props.since}.`;
    return props.unsaved !== undefined
      ? `${base} Your unsaved changes can still be copied or compared.`
      : base;
  }

  async function requestTakeOver(): Promise<void> {
    if (props.onTakeOver === undefined) return;
    setError(undefined);
    const ok = await confirm({
      title: props.confirmTitle ?? `Take over from ${props.holder}?`,
      description:
        props.confirmDescription ??
        `${props.holder} will lose editing control and any unsaved edits on their screen won't overwrite yours.`,
      confirmLabel: props.takeOverLabel ?? "Take over",
      tone: "default",
    });
    if (!ok) return;
    try {
      await props.onTakeOver();
    } catch (err) {
      setError(serverMessage(err, "Could not take over editing."));
    }
  }

  return (
    <div class={arc(layout.column, gap[2])}>
      <div
        id={props.id}
        role="status"
        class={arc(cls().root, props.class, props.className)}
        data-slot="editing-hold"
        data-state={props.state}
      >
        <p class={cls().message}>
          <span class={cls().icon} aria-hidden="true">
            <LockKeyhole />
          </span>
          <span>{summaryText()}</span>
        </p>
        <div class={cls().actions}>
          <Show when={props.state === "taken" && props.unsaved !== undefined}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onPress={() => props.unsaved?.onCopy()}
            >
              {props.unsaved?.copyLabel ?? "Copy changes"}
            </Button>
            <Button type="button" size="sm" onPress={() => props.unsaved?.onCompare()}>
              {props.unsaved?.compareLabel ?? "Compare"}
            </Button>
          </Show>
          <Show when={props.onTakeOver !== undefined}>
            <Button
              type="button"
              size="sm"
              variant={props.state === "taken" ? "outline" : "default"}
              disabled={props.taking === true}
              onPress={() => void requestTakeOver()}
            >
              {props.takeOverLabel ?? "Take over"}
            </Button>
          </Show>
        </div>
      </div>
      <Show when={error() !== undefined}>
        <InlineAlert tone="danger" title={error() ?? ""} />
      </Show>
    </div>
  );
}
